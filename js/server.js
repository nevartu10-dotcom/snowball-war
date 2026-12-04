// Runs only on the host's phone. It is the referee: lobby, turns, hits, winner.
import { simulate, randomWind, MAX_HITS } from './physics.js';

export const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#fb8c00', '#8e24aa', '#ec407a', '#00acc1'];
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const DEFAULT_PLAYERS = 4;
export const TURN_SECS = 15;

export class Server {
  constructor(net, hostId, deliverLocal) {
    this.hostId = hostId;
    this.deliverLocal = deliverLocal;   // host's own client
    this.players = [];                  // {id,name,color,slot,hits,alive,connected}
    this.conns = new Map();             // id -> conn
    this.lastSeen = new Map();
    this.phase = 'lobby';               // lobby | countdown | game | over
    this.turn = null;
    this.lastSlot = -1;
    this.timers = new Set();
    this.maxPlayers = DEFAULT_PLAYERS;    // chosen by the host (2–6)
    this.lastChat = new Map();

    net.onConnection(conn => {
      let pid = null;
      conn.onData(m => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'join') {
          pid = String(m.id || '').slice(0, 40);
          if (!pid) return;
          const old = this.conns.get(pid);
          if (old && old !== conn) old.close();
          this.conns.set(pid, conn);
        }
        if (!pid) return;
        this.lastSeen.set(pid, Date.now());
        this.handle(pid, m);
      });
      conn.onClose(() => { if (pid && this.conns.get(pid) === conn) this.drop(pid); });
    });

    this.hb = setInterval(() => this.heartbeat(), 2500);
  }

  later(f, ms) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); return t; }
  clearAll() { this.timers.forEach(clearTimeout); this.timers.clear(); }

  sendTo(id, m) {
    if (id === this.hostId) queueMicrotask(() => this.deliverLocal(m));
    else this.conns.get(id)?.send(m);
  }
  broadcast(m) {
    for (const [, c] of this.conns) c.send(m);
    queueMicrotask(() => this.deliverLocal(m));
  }
  pub() { return this.players.map(({ id, name, color, slot, hits, alive, connected, ready }) => ({ id, name, color, slot, hits, alive, connected, ready })); }

  // Start only when the lobby is full and every invitee has pressed "Ready".
  checkStart() {
    if (this.phase === 'lobby' && this.players.length === this.maxPlayers && this.players.every(p => p.ready)) this.startCountdown();
  }

  heartbeat() {
    const now = Date.now();
    const limit = this.phase === 'game' ? 20000 : 45000;
    for (const [id, c] of this.conns) {
      c.send({ t: 'ping' });
      if (now - (this.lastSeen.get(id) || now) > limit) { c.close(); this.drop(id); }
    }
  }

  handle(pid, m) {
    switch (m.t) {
      case 'join': return this.onJoin(pid, m);
      case 'color': {
        const p = this.players.find(x => x.id === pid);
        if (p && (this.phase === 'lobby' || this.phase === 'countdown') && COLORS.includes(m.color) &&
            !this.players.some(x => x.color === m.color)) { p.color = m.color; this.broadcastLobby(); }
        return;
      }
      case 'aim':
        if (this.phase === 'game' && this.turn && this.turn.playerId === pid && !this.turn.thrown)
          this.broadcast({ t: 'aim', id: pid, off: +m.off || 0, power: +m.power || 0, drag: !!m.drag });
        return;
      case 'throw': return this.onThrow(pid, m);
      case 'size': {
        const n = Math.round(+m.n);
        if (pid !== this.hostId || this.phase !== 'lobby') return;
        if (!(n >= MIN_PLAYERS && n <= MAX_PLAYERS) || n < this.players.length) return;
        this.maxPlayers = n;
        this.broadcastLobby();
        this.checkStart();
        return;
      }
      case 'ready': {
        const p = this.players.find(x => x.id === pid);
        const name = String(m.name || '').trim().slice(0, 14);
        if (!p || this.phase !== 'lobby' || !name) return;
        p.name = name;
        p.ready = true;
        this.broadcastLobby();
        this.checkStart();
        return;
      }
      case 'chat': {
        const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        const now = Date.now();
        if (!text || now - (this.lastChat.get(pid) || 0) < 800) return;
        if (!this.players.some(p => p.id === pid)) return;
        this.lastChat.set(pid, now);
        this.broadcast({ t: 'chat', id: pid, text });
        return;
      }
      case 'again':
        if (pid === this.hostId && this.phase === 'over') this.backToLobby();
        return;
      default: return; // pong etc.
    }
  }

  onJoin(pid, m) {
    const name = String(m.name || '').trim().slice(0, 14);
    const existing = this.players.find(p => p.id === pid);
    if (existing) {                       // reconnect
      existing.connected = true;
      if (name && !existing.ready) existing.name = name;
      if (this.phase === 'game' || this.phase === 'over') {
        this.sendTo(pid, { t: 'sync', players: this.pub(), phase: this.phase, turn: this.turnPub(), winner: this.winner ?? null });
        this.broadcast({ t: 'players', players: this.pub() });
      } else this.broadcastLobby();
      return;
    }
    if (this.players.length >= this.maxPlayers) return this.reject(pid, { code: 'errFull', n: this.maxPlayers });
    if (this.phase !== 'lobby') return this.reject(pid, { code: 'errStarted' });
    const color = COLORS.find(c => !this.players.some(p => p.color === c));
    // The host is ready straight away; invitees first pick a name and colour, then press Ready.
    this.players.push({ id: pid, name, color, slot: -1, hits: 0, alive: true, connected: true, ready: pid === this.hostId });
    this.broadcastLobby();
    this.checkStart();
  }

  reject(pid, err) {
    this.sendTo(pid, { t: 'error', ...err });
    const c = this.conns.get(pid);
    this.conns.delete(pid);
    setTimeout(() => c?.close(), 500);
  }

  broadcastLobby() { this.broadcast({ t: 'lobby', players: this.pub(), hostId: this.hostId, phase: this.phase, maxPlayers: this.maxPlayers }); }

  drop(pid) {
    this.conns.delete(pid);
    const p = this.players.find(x => x.id === pid);
    if (!p) return;
    if (this.phase === 'lobby' || this.phase === 'countdown') {
      this.players = this.players.filter(x => x.id !== pid);
      if (this.phase === 'countdown') { this.clearAll(); this.phase = 'lobby'; this.broadcast({ t: 'cancel' }); }
      this.broadcastLobby();
    } else {
      p.connected = false;
      this.broadcast({ t: 'players', players: this.pub() });
      if (this.phase === 'game' && this.turn && this.turn.playerId === pid && !this.turn.thrown) {
        this.clearAll();
        this.broadcast({ t: 'skip', id: pid, reason: 'left' });
        this.later(() => this.nextTurn(), 1200);
      }
    }
  }

  startCountdown() {
    this.phase = 'countdown';
    this.broadcastLobby();
    this.broadcast({ t: 'countdown', secs: 3 });
    this.later(() => this.startGame(), 3200);
  }

  startGame() {
    this.players.forEach((p, i) => { p.slot = i; p.hits = 0; p.alive = true; });
    this.phase = 'game';
    this.winner = undefined;
    this.lastSlot = Math.floor(Math.random() * this.players.length) - 1;
    this.broadcast({ t: 'start', players: this.pub() });
    this.later(() => this.nextTurn(), 2500);
  }

  turnPub() {
    if (!this.turn) return null;
    return { playerId: this.turn.playerId, wind: this.turn.wind, left: Math.max(0, (this.turn.endsAt - Date.now()) / 1000) };
  }

  nextTurn() {
    const alive = this.players.filter(p => p.alive);
    if (alive.length <= 1) return this.gameOver(alive[0]?.id ?? null);
    const order = [...alive].sort((a, b) => a.slot - b.slot);
    // Prefer connected players; if nobody is connected just continue in order.
    const pickFrom = order.some(p => p.connected) ? order.filter(p => p.connected) : order;
    const next = pickFrom.find(p => p.slot > this.lastSlot) || pickFrom[0];
    this.lastSlot = next.slot;
    this.turn = { playerId: next.id, wind: randomWind(), thrown: false, endsAt: Date.now() + TURN_SECS * 1000 };
    this.broadcast({ t: 'turn', ...this.turnPub() });
    this.later(() => {
      if (this.turn && this.turn.playerId === next.id && !this.turn.thrown) {
        this.turn.thrown = true;
        this.broadcast({ t: 'skip', id: next.id, reason: 'time' });
        this.later(() => this.nextTurn(), 1500);
      }
    }, TURN_SECS * 1000 + 600);
  }

  onThrow(pid, m) {
    if (this.phase !== 'game' || !this.turn || this.turn.playerId !== pid || this.turn.thrown) return;
    this.turn.thrown = true;
    this.clearAll();
    const off = Math.max(-1.2, Math.min(1.2, +m.off || 0));
    const power = Math.max(0, Math.min(1, +m.power || 0));
    const res = simulate(this.players, pid, off, power, this.turn.wind);
    if (res.hit) {
      const t = this.players.find(p => p.id === res.hit);
      t.hits++;
      if (t.hits >= MAX_HITS) t.alive = false;
    }
    this.broadcast({ t: 'throw', id: pid, off, power, path: res.path, hit: res.hit, kind: res.kind, players: this.pub() });
    const flightMs = res.path.length * (1000 / 60);
    this.later(() => this.nextTurn(), flightMs + 2300);
  }

  gameOver(winnerId) {
    this.phase = 'over';
    this.turn = null;
    this.winner = winnerId;
    this.broadcast({ t: 'over', winner: winnerId, players: this.pub() });
  }

  backToLobby() {
    this.clearAll();
    // Remove players who are gone; keep the rest with their colours.
    this.players = this.players.filter(p => p.connected);
    this.players.forEach(p => { p.hits = 0; p.alive = true; p.slot = -1; });
    this.phase = 'lobby';
    this.turn = null;
    this.broadcastLobby();
    this.checkStart();
  }
}
