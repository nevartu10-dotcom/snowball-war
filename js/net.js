// Networking: PeerJS (WebRTC, works across phones) or a local BroadcastChannel
// transport (?local=1) for testing with several tabs on one computer.

const PEER_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'snowball-showdown-v1-';

// Errors carry a translation key; the UI turns them into text.
function codeErr(code, vars = {}) { return Object.assign(new Error(code), { code, vars }); }

function loadPeerLib() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PEER_URL;
    s.onload = res;
    s.onerror = () => rej(codeErr('errLib'));
    document.head.appendChild(s);
  });
}

function wrapPeerConn(c) {
  return {
    send(m) { if (c.open) { try { c.send(m); } catch (e) { /* ignore */ } } },
    onData(f) { c.on('data', f); },
    onClose(f) { c.on('close', f); c.on('error', f); },
    close() { try { c.close(); } catch (e) { /* ignore */ } },
  };
}

// ---------- PeerJS ----------
async function peerHost(code) {
  await loadPeerLib();
  return new Promise((res, rej) => {
    const peer = new window.Peer(PREFIX + code, { debug: 0 });
    let opened = false;
    const listeners = [];
    peer.on('open', () => {
      opened = true;
      res({
        onConnection(f) { listeners.push(f); },
        close() { peer.destroy(); },
      });
    });
    peer.on('connection', c => {
      c.on('open', () => listeners.forEach(f => f(wrapPeerConn(c))));
    });
    // Phone went to background / network blip: re-register with the signalling server.
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 1000); });
    peer.on('error', e => {
      if (!opened) rej(e.type === 'unavailable-id' ? Object.assign(new Error('code taken'), { taken: true }) : e);
    });
  });
}

async function peerJoin(code) {
  await loadPeerLib();
  const deadline = Date.now() + 25000; // host may be briefly away (e.g. sharing in WhatsApp)
  return new Promise((res, rej) => {
    const peer = new window.Peer({ debug: 0 });
    let done = false;
    const attempt = () => {
      if (done) return;
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      c.on('open', () => {
        if (done) return;
        done = true;
        const w = wrapPeerConn(c);
        w.close = () => { try { c.close(); peer.destroy(); } catch (e) {} };
        res(w);
      });
    };
    peer.on('open', attempt);
    peer.on('error', e => {
      if (done) return;
      if (e.type === 'peer-unavailable' && Date.now() < deadline) { setTimeout(attempt, 2000); return; }
      done = true;
      peer.destroy();
      rej(e.type === 'peer-unavailable' ? codeErr('errNotFound') : codeErr('errConn', { type: e.type }));
    });
    setTimeout(() => { if (!done) { done = true; peer.destroy(); rej(codeErr('errReach')); } }, 30000);
  });
}

// ---------- Local (BroadcastChannel) ----------
function localHost(code) {
  const ch = new BroadcastChannel('snowball-local-' + code);
  const conns = new Map();
  const listeners = [];
  ch.onmessage = ({ data }) => {
    if (data.to !== 'host') return;
    if (data.k === 'hello') {
      const c = makeLocalConn(ch, 'host', data.from);
      conns.set(data.from, c);
      ch.postMessage({ k: 'welcome', from: 'host', to: data.from });
      listeners.forEach(f => f(c.api));
    } else if (data.k === 'data') conns.get(data.from)?.emitData(data.m);
    else if (data.k === 'bye') { conns.get(data.from)?.emitClose(); conns.delete(data.from); }
  };
  return Promise.resolve({ onConnection(f) { listeners.push(f); }, close() { ch.close(); } });
}

function localJoin(code) {
  const ch = new BroadcastChannel('snowball-local-' + code);
  const me = 'g' + Math.random().toString(36).slice(2, 9);
  return new Promise((res, rej) => {
    let c = null;
    ch.onmessage = ({ data }) => {
      if (data.to !== me) return;
      if (data.k === 'welcome' && !c) { c = makeLocalConn(ch, me, 'host'); res(c.api); }
      else if (data.k === 'data') c?.emitData(data.m);
      else if (data.k === 'bye') c?.emitClose();
    };
    ch.postMessage({ k: 'hello', from: me, to: 'host' });
    setTimeout(() => { if (!c) rej(codeErr('errNotFound')); }, 3000);
  });
}

function makeLocalConn(ch, from, to) {
  const dataL = [], closeL = [];
  let closed = false;
  return {
    emitData(m) { dataL.forEach(f => f(m)); },
    emitClose() { if (!closed) { closed = true; closeL.forEach(f => f()); } },
    api: {
      send(m) { if (!closed) ch.postMessage({ k: 'data', from, to, m }); },
      onData(f) { dataL.push(f); },
      onClose(f) { closeL.push(f); },
      close() { if (!closed) { closed = true; ch.postMessage({ k: 'bye', from, to }); } },
    },
  };
}

export function createHost(code, local) { return local ? localHost(code) : peerHost(code); }
export function joinGame(code, local) { return local ? localJoin(code) : peerJoin(code); }
