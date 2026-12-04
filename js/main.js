import { createHost, joinGame } from './net.js';
import { Server, COLORS, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_PLAYERS, TURN_SECS } from './server.js';
import { MAX_OFF } from './physics.js';
import { World } from './scene.js';
import { t, setLang, applyStatic } from './i18n.js';
import * as SFX from './sound.js';
const tr = t; // alias for places where `t` is a local variable

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const LOCAL = params.get('local') === '1';
const ROOM = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const BROKER = Math.max(0, parseInt(params.get('b') || '0', 10) || 0); // which game server the host uses

// Stable id per device (per tab in local test mode so tabs differ)
const idStore = LOCAL ? sessionStorage : localStorage;
let myId = idStore.getItem('sb-id');
if (!myId) { myId = 'p' + Math.random().toString(36).slice(2, 10); idStore.setItem('sb-id', myId); }

const S = {
  isHost: false, code: '', server: null, conn: null,
  players: [], hostId: null, phase: 'home', turn: null, maxPlayers: DEFAULT_PLAYERS,
  lastHostMsg: Date.now(), throwing: false,
};
let world = null;
if (LOCAL) window.__sb = S; // test hook (local test mode only)

// ---------- screens ----------
function show(id) {
  document.querySelectorAll('.screen').forEach(e => e.classList.toggle('hidden', e.id !== id));
}
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), ms);
}
function errText(e) { return e && e.code ? t(e.code, e.vars || e) : (e && e.message) || String(e); }
function fail(msg) {
  S.phase = 'home';
  $('#home-error').textContent = msg;
  show('home');
  $('#hud').classList.add('hidden');
  setBusy(false);
}
function setBusy(b, label) {
  $('#btn-create').disabled = b;
  $('#btn-join').disabled = b;
  $('#home-status').textContent = b ? label : '';
}

// ---------- home ----------
const nameInput = $('#name');
nameInput.value = localStorage.getItem('sb-name') || '';
if (ROOM) {
  // Invite link: no name needed here, the invitee picks name + colour in the lobby.
  $('#join-box').classList.remove('hidden');
  $('#join-code').textContent = ROOM;
  $('#btn-create').classList.add('hidden');
  $('#join-box .or').classList.add('hidden');
  $('#name-box').classList.add('hidden');
  $('#invited').classList.remove('hidden');
}
function showInvited() { $('#invited').textContent = t('invited', { code: ROOM }); }
function getName() {
  const n = nameInput.value.trim().slice(0, 14);
  if (!n) { nameInput.focus(); $('#home-error').textContent = t('nameFirst'); return null; }
  localStorage.setItem('sb-name', n);
  $('#home-error').textContent = '';
  return n;
}

$('#btn-create').onclick = async () => {
  const name = getName(); if (!name) return;
  setBusy(true, t('creating'));
  try {
    let net = null, code = '';
    for (let i = 0; i < 4 && !net; i++) {
      code = makeCode();
      try { net = await createHost(code, LOCAL); } catch (e) { if (!e.taken) throw e; }
    }
    if (!net) throw Object.assign(new Error('errCreate'), { code: 'errCreate' });
    S.isHost = true; S.code = code; S.hostId = myId; S.broker = net.broker || 0;
    S.server = new Server(net, myId, onMessage);
    history.replaceState(null, '', buildLink(code, false));
    send({ t: 'join', id: myId, name });
    setBusy(false);
  } catch (e) { fail(errText(e)); }
};

$('#btn-join').onclick = async () => {
  const name = (localStorage.getItem('sb-name') || '').slice(0, 14);
  setBusy(true, t('joining', { code: ROOM }));
  try {
    const conn = await joinGame(ROOM, LOCAL, BROKER);
    S.broker = BROKER;
    S.conn = conn; S.code = ROOM; S.lastHostMsg = Date.now();
    conn.onData(m => { S.lastHostMsg = Date.now(); onMessage(m); });
    conn.onClose(() => hostLost());
    send({ t: 'join', id: myId, name });
    setBusy(false);
  } catch (e) { fail(errText(e)); }
};

function hostLost() {
  if (S.phase === 'home' || S.phase === 'lost') return;
  S.phase = 'lost';
  $('#hud').classList.add('hidden');
  $('#over-title').textContent = t('lost');
  $('#over-sub').textContent = t('lostSub');
  $('#btn-again').classList.add('hidden');
  $('#btn-home').classList.remove('hidden');
  show('over');
}
setInterval(() => {
  if (!S.isHost && S.conn && S.phase !== 'home' && S.phase !== 'lost') {
    const limit = S.phase === 'game' ? 25000 : 50000;
    if (Date.now() - S.lastHostMsg > limit) { S.conn.close(); hostLost(); }
  }
}, 3000);

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
function buildLink(code, absolute = true) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('room', code);
  if (S.broker) u.searchParams.set('b', S.broker);
  if (LOCAL) u.searchParams.set('local', '1');
  return absolute ? u.toString() : u.pathname + u.search;
}

function send(m) {
  if (S.isHost) queueMicrotask(() => S.server.handle(myId, m));
  else S.conn?.send(m);
}

// ---------- lobby ----------
function renderLobby() {
  $('#room-code').textContent = S.code;
  const list = $('#player-list');
  list.innerHTML = '';
  for (let i = 0; i < S.maxPlayers; i++) {
    const p = S.players[i];
    const li = document.createElement('li');
    if (p) {
      const sw = document.createElement('span'); sw.className = 'shirt'; sw.style.background = p.color;
      const nm = document.createElement('span'); nm.textContent = (p.ready && p.name ? p.name : (p.name || t('newPlayer'))) + (p.id === myId ? t('youTag') : '');
      const badge = document.createElement('span');
      badge.className = 'badge';
      if (p.id === S.hostId) badge.textContent = t('host');
      else if (p.ready) { badge.textContent = '✓'; badge.classList.add('ok'); }
      else { badge.textContent = t('choosing'); badge.classList.add('wait'); }
      li.append(sw, nm, badge);
    } else { li.className = 'empty'; li.textContent = t('waitingPlayer'); }
    list.append(li);
  }
  const me = S.players.find(p => p.id === myId);
  const pal = $('#palette');
  pal.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.background = c;
    b.setAttribute('aria-label', 'Shirt colour');
    const takenBy = S.players.find(p => p.color === c);
    if (me && me.color === c) b.classList.add('mine');
    else if (takenBy) b.disabled = true;
    b.onclick = () => send({ t: 'color', color: c });
    pal.append(b);
  }
  const n = S.players.length;
  const r = S.players.filter(p => p.ready).length;
  $('#lobby-status').textContent = S.phase === 'countdown'
    ? t('starting')
    : t('readyStatus', { r, max: S.maxPlayers });

  // Invitee: name + Ready button until they have pressed it
  const needReady = !!me && !me.ready && S.phase === 'lobby';
  $('#ready-box').classList.toggle('hidden', !needReady);
  $('#shirt-section').classList.toggle('hidden', needReady);
  (needReady ? $('#ready-palette') : $('#shirt-section')).appendChild(pal);
  $('.share-row').classList.toggle('hidden', !S.isHost);   // only the host sends invites
  $('#lobby .tip').classList.toggle('hidden', !S.isHost);
  // Open the instructions automatically for invitees the first time they see the lobby
  if (!S.isHost && !renderLobby.howOpened) { renderLobby.howOpened = true; $('#howto').open = true; }
  $('#ready-done').classList.toggle('hidden', !(me && me.ready && !S.isHost && S.phase === 'lobby'));
  if (needReady && !$('#lobby-name').dataset.filled) {
    $('#lobby-name').value = me.name || localStorage.getItem('sb-name') || '';
    $('#lobby-name').dataset.filled = '1';
  }

  // Player count: host picks 2–6, others just see it
  const picker = $('#size-picker');
  picker.innerHTML = '';
  picker.classList.toggle('hidden', !S.isHost);
  if (S.isHost) {
    for (let k = MIN_PLAYERS; k <= MAX_PLAYERS; k++) {
      const b = document.createElement('button');
      b.textContent = k;
      b.classList.toggle('on', k === S.maxPlayers);
      b.disabled = S.phase !== 'lobby' || k < n;
      b.onclick = () => send({ t: 'size', n: k });
      picker.append(b);
    }
  }
  $('#size-info').textContent = S.isHost
    ? (n > MIN_PLAYERS ? t('sizeMin', { n }) : t('sizeChoose'))
    : t('sizeGuest', { n: S.maxPlayers });
}

$('#btn-ready').onclick = () => {
  const name = $('#lobby-name').value.trim().slice(0, 14);
  if (!name) { $('#ready-error').textContent = t('nameFirst'); $('#lobby-name').focus(); return; }
  $('#ready-error').textContent = '';
  localStorage.setItem('sb-name', name);
  $('#lobby-name').blur();
  send({ t: 'ready', name });
};
$('#lobby-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('#btn-ready').click(); });

const inviteText = () => `${t('inviteText', { code: S.code })}: ${buildLink(S.code)}`;
$('#btn-whatsapp').onclick = () => {
  window.open('https://wa.me/?text=' + encodeURIComponent(inviteText()), '_blank');
};
$('#btn-share').onclick = async () => {
  const url = buildLink(S.code);
  if (navigator.share) {
    try { await navigator.share({ title: 'Snowball Showdown', text: t('inviteText', { code: S.code }), url }); } catch (e) { /* cancelled */ }
  } else copyLink();
};
$('#btn-copy').onclick = copyLink;
async function copyLink() {
  try { await navigator.clipboard.writeText(buildLink(S.code)); toast(t('copied')); }
  catch (e) { prompt(t('copyPrompt'), buildLink(S.code)); }
}

// ---------- messages from the host ----------
function onMessage(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'ping': if (!S.isHost) send({ t: 'pong' }); break;
    case 'error': if (!S.isHost) S.conn?.close(); fail(errText(m)); break;
    case 'lobby':
      S.players = m.players; S.hostId = m.hostId; S.maxPlayers = m.maxPlayers || DEFAULT_PLAYERS;
      if (S.phase !== 'lobby' && S.phase !== 'countdown') {
        $('#hud').classList.add('hidden');
        world?.overview();
        world?.setPlayers([], myId);
      }
      S.phase = m.phase === 'countdown' ? 'countdown' : 'lobby';
      show('lobby');
      renderLobby();
      break;
    case 'countdown': runCountdown(m.secs); break;
    case 'cancel':
      $('#countdown').classList.add('hidden');
      clearInterval(runCountdown.t);
      toast(t('playerLeft', { n: S.maxPlayers }));
      break;
    case 'start': startGame(m.players); break;
    case 'sync':
      startGame(m.players);
      if (m.phase === 'over') showOver(m.winner);
      else if (m.turn) onTurn(m.turn);
      break;
    case 'players':
      S.players = m.players;
      m.players.forEach(p => world?.updatePlayer(p));
      break;
    case 'turn': onTurn(m); break;
    case 'aim':
      if (m.id !== myId && world) world.setAim(m.id, m.off, m.power, m.drag);
      break;
    case 'throw': onThrow(m); break;
    case 'skip': {
      const p = S.players.find(x => x.id === m.id);
      toast(t(m.reason === 'left' ? 'skipLeft' : 'skipTime', { name: p?.name || t('player') }));
      endTurnUI();
      break;
    }
    case 'over': S.players = m.players; showOver(m.winner); break;
    case 'chat': onChat(m); break;
  }
}

function runCountdown(secs) {
  const el = $('#countdown');
  el.classList.remove('hidden');
  let n = secs;
  el.textContent = n;
  clearInterval(runCountdown.t);
  runCountdown.t = setInterval(() => {
    n--;
    if (n <= 0) { clearInterval(runCountdown.t); el.textContent = t('go'); setTimeout(() => el.classList.add('hidden'), 600); }
    else el.textContent = n;
  }, 1000);
}

// ---------- game ----------
function ensureWorld() {
  if (!world) world = new World($('#game'), $('#tags'));
  return world;
}

function startGame(players) {
  S.players = players;
  S.phase = 'game';
  S.turn = null;
  show('none');
  $('#hud').classList.remove('hidden');
  $('#turn-text').textContent = t('getReady');
  $('#wind').classList.add('hidden');
  $('#timer-fill').style.width = '0%';
  ensureWorld().setPlayers(players, myId);
  world.overview();
}

function onTurn(m) {
  S.turn = { playerId: m.playerId, wind: m.wind, endsAt: Date.now() + m.left * 1000, total: TURN_SECS };
  S.throwing = false;
  const p = S.players.find(x => x.id === m.playerId);
  const mine = m.playerId === myId;
  world.clearAimPose();
  world.focusPlayer(m.playerId);
  world.setAim(m.playerId, 0, 0, false);
  $('#turn-text').innerHTML = '';
  const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = p?.color || '#fff';
  const txt = document.createElement('span'); txt.textContent = mine ? t('yourTurn') : t('aiming', { name: p?.name || t('player') });
  $('#turn-text').append(dot, txt);
  $('#hud').classList.toggle('my-turn', mine);
  $('#hint').classList.toggle('hidden', !mine);
  const w = m.wind, strength = Math.hypot(w.x, w.z);
  $('#wind').classList.remove('hidden');
  $('#wind-label').textContent = t(strength < 0.6 ? 'calm' : strength < 1.6 ? 'light' : strength < 2.4 ? 'windy' : 'strong');
  $('#wind-arrow').style.opacity = strength < 0.3 ? 0.25 : 1;
  $('#wind-arrow').style.setProperty('--len', (0.6 + strength / 3 * 0.6).toFixed(2));
  if (mine) { SFX.playYourTurn(); if (navigator.vibrate) navigator.vibrate(80); }
}

function endTurnUI() {
  $('#hint').classList.add('hidden');
  $('#hud').classList.remove('my-turn');
  hideSling();
  if (S.turn) S.turn.endsAt = Date.now();
}

function onThrow(m) {
  endTurnUI();
  S.throwing = true;
  S.players = m.players;            // game state updates right away; visuals follow at impact
  const thrower = S.players.find(p => p.id === m.id);
  $('#turn-text').textContent = t('throws', { name: thrower?.name || t('player') });
  world.setAim(m.id, m.off, m.power, false);
  setTimeout(() => {
    SFX.playThrow();
    world.playThrow(m.id, m.path, m.hit, m.kind, () => {
      m.players.forEach(p => world.updatePlayer(p));
      if (m.hit) {
        SFX.playHit();
        if (!m.players.find(p => p.id === m.hit)?.alive) SFX.playOut();
        const t = m.players.find(p => p.id === m.hit);
        const me = t.id === myId;
        toast(tr(!t.alive ? (me ? 'youOut' : 'otherOut') : (me ? 'youHit' : 'otherHit'), { name: t.name }));
        if (t.id === myId && navigator.vibrate) navigator.vibrate([60, 40, 120]);
      } else { SFX.playMiss(); toast(tr(m.kind === 'obstacle' ? 'blocked' : 'missed'), 1500); }
    });
  }, 180);
}

function showOver(winnerId) {
  S.phase = 'over';
  endTurnUI();
  const w = S.players.find(p => p.id === winnerId);
  setTimeout(() => {
    if (S.phase !== 'over') return;
    $('#hud').classList.add('hidden');
    world?.overview();
    SFX.playWin();
    $('#over-title').textContent = w ? (w.id === myId ? t('youWin') : t('wins', { name: w.name })) : t('gameOver');
    $('#over-sub').textContent = w ? t('winSub') : '';
    $('#btn-again').classList.toggle('hidden', !S.isHost);
    $('#btn-home').classList.add('hidden');
    $('#over-wait').classList.toggle('hidden', S.isHost);
    show('over');
  }, 1800);
}
$('#btn-again').onclick = () => send({ t: 'again' });
$('#btn-home').onclick = () => { location.href = location.pathname; };

// timer bar + wind arrow follow the camera every frame
function hudLoop() {
  if (S.phase === 'game' && S.turn && world) {
    const left = Math.max(0, S.turn.endsAt - Date.now()) / 1000;
    $('#timer-fill').style.width = (left / S.turn.total * 100).toFixed(1) + '%';
    $('#timer-fill').classList.toggle('low', left < 5);
    $('#wind-arrow').style.transform = `rotate(${world.windAngle(S.turn.wind).toFixed(0)}deg) scaleY(var(--len))`;
  }
  requestAnimationFrame(hudLoop);
}
requestAnimationFrame(hudLoop);

// ---------- slingshot input ----------
const canvas = $('#game');
let drag = null, lastAimSent = 0;
function myTurnActive() {
  return S.phase === 'game' && S.turn && S.turn.playerId === myId && !S.throwing && Date.now() < S.turn.endsAt;
}
function aimFrom(e) {
  const w = window.innerWidth, h = window.innerHeight;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  const off = Math.max(-MAX_OFF, Math.min(MAX_OFF, (-dx / (w * 0.6)) * MAX_OFF)); // pull left -> aim right
  const power = Math.max(0, Math.min(1, dy / (h * 0.3)));                          // pull down -> stronger
  return { off, power, dx, dy };
}
canvas.addEventListener('pointerdown', e => {
  if (!myTurnActive()) return;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
  showSling(e.clientX, e.clientY, e.clientX, e.clientY, 0);
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!myTurnActive()) { drag = null; hideSling(); return; }
  const a = aimFrom(e);
  world.setAim(myId, a.off, a.power, true);
  showSling(drag.x, drag.y, e.clientX, e.clientY, a.power);
  const now = performance.now();
  if (now - lastAimSent > 90) { lastAimSent = now; send({ t: 'aim', off: a.off, power: a.power, drag: true }); }
});
const release = e => {
  if (!drag || e.pointerId !== drag.id) return;
  const a = aimFrom(e);
  drag = null;
  hideSling();
  if (!myTurnActive()) return;
  if (a.power < 0.08) {           // too weak = cancel
    world.setAim(myId, 0, 0, false);
    send({ t: 'aim', off: 0, power: 0, drag: false });
    return;
  }
  S.throwing = true;
  send({ t: 'throw', off: a.off, power: a.power });
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) { drag = null; hideSling(); world.setAim(myId, 0, 0, false); } });

function showSling(x0, y0, x1, y1, power) {
  const svg = $('#sling');
  svg.classList.remove('hidden');
  $('#sling-band').setAttribute('x1', x0); $('#sling-band').setAttribute('y1', y0);
  $('#sling-band').setAttribute('x2', x1); $('#sling-band').setAttribute('y2', y1);
  $('#sling-anchor').setAttribute('cx', x0); $('#sling-anchor').setAttribute('cy', y0);
  $('#sling-ball').setAttribute('cx', x1); $('#sling-ball').setAttribute('cy', y1);
  $('#power').classList.remove('hidden');
  $('#power-fill').style.height = Math.round(power * 100) + '%';
}
function hideSling() { $('#sling').classList.add('hidden'); $('#power').classList.add('hidden'); }

// Keep the screen from scrolling/zooming during play (but let the chat panel scroll)
document.addEventListener('touchmove', e => { if (S.phase === 'game' && !e.target.closest('#chat-panel')) e.preventDefault(); }, { passive: false });

// ---------- chat ----------
function onChat(m) {
  const p = S.players.find(x => x.id === m.id);
  const line = document.createElement('div');
  line.className = 'chat-line';
  const who = document.createElement('b');
  who.textContent = (p ? (p.id === myId ? t('you') : p.name) : t('player')) + ':';
  who.style.color = p?.color || '#fff';
  line.append(who, document.createTextNode(m.text));
  const feed = $('#chat-feed');
  feed.append(line);
  while (feed.children.length > 5) feed.firstChild.remove();
  setTimeout(() => line.classList.add('fade'), 7000);
  setTimeout(() => line.remove(), 7700);
  world?.showChat(m.id, m.text);
}
function sendChat(text) {
  text = text.trim();
  if (!text) return;
  send({ t: 'chat', text });
}
function closeChat() { $('#chat-panel').classList.add('hidden'); $('#chat-input').blur(); }
$('#btn-chat').onclick = () => {
  const open = $('#chat-panel').classList.toggle('hidden') === false;
  if (!open) $('#chat-input').blur();
};
$('#quick').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  sendChat(e.target.textContent);
  closeChat();
});
$('#chat-form').addEventListener('submit', e => {
  e.preventDefault();
  sendChat($('#chat-input').value);
  $('#chat-input').value = '';
  closeChat();
});
// Tapping the battlefield closes the chat so it never blocks a throw
canvas.addEventListener('pointerdown', () => { if (!$('#chat-panel').classList.contains('hidden')) closeChat(); }, true);

// ---------- PWA ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- sound on/off ----------
function soundIcon() { $('#btn-sound').textContent = SFX.isMuted() ? '🔇' : '🔊'; }
$('#btn-sound').onclick = () => { SFX.unlock(); SFX.setMuted(!SFX.isMuted()); soundIcon(); };
soundIcon();

// ---------- language ----------
document.querySelectorAll('.lang-btn').forEach(b => { b.onclick = () => { setLang(b.dataset.lang); $('#home-error').textContent = ''; if (ROOM) showInvited(); }; });
applyStatic();
if (ROOM) showInvited();

show('home');
if (ROOM) $('#btn-join').focus();
