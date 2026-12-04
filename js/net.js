// Networking. All players of a game talk through one "room channel":
//  - online: a topic on a public MQTT broker over secure WebSocket (works on mobile data,
//    behind any router, no peer-to-peer connection needed)
//  - ?local=1: a BroadcastChannel, for testing with several tabs on one computer.
// The host is the referee; guests only talk to the host.

const MQTT_URL = 'https://cdn.jsdelivr.net/npm/mqtt@5/dist/mqtt.min.js';
export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
const TOPIC = 'snowball-showdown/v2/room/';

// Errors carry a translation key; the UI turns them into text.
function codeErr(code, vars = {}) { return Object.assign(new Error(code), { code, vars }); }

function loadMqtt() {
  if (window.mqtt) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = MQTT_URL;
    s.onload = () => (window.mqtt ? res() : rej(codeErr('errLib')));
    s.onerror = () => rej(codeErr('errLib'));
    document.head.appendChild(s);
  });
}

// ---------- buses ----------
function mqttBus(brokerIdx, code) {
  return new Promise((res, rej) => {
    const topic = TOPIC + code;
    const client = window.mqtt.connect(BROKERS[brokerIdx], {
      clientId: 'sb_' + Math.random().toString(36).slice(2, 12),
      clean: true, keepalive: 30, connectTimeout: 7000, reconnectPeriod: 2000,
    });
    const bus = { onmessage: null, post(o) { client.publish(topic, JSON.stringify(o), { qos: 0 }); }, close() { client.end(true); } };
    let first = true;
    const timer = setTimeout(() => { if (first) { first = false; client.end(true); rej(codeErr('errServer')); } }, 8000);
    client.on('connect', () => {
      client.subscribe(topic, { qos: 0 }, err => {
        if (!first) return;
        first = false; clearTimeout(timer);
        if (err) { client.end(true); rej(codeErr('errServer')); } else res(bus);
      });
    });
    client.on('message', (_t, payload) => {
      let o; try { o = JSON.parse(payload.toString()); } catch (e) { return; }
      bus.onmessage && bus.onmessage(o);
    });
    client.on('error', () => { /* mqtt.js keeps reconnecting by itself */ });
  });
}

function localBus(code) {
  const ch = new BroadcastChannel('snowball-local-' + code);
  const bus = { onmessage: null, post(o) { ch.postMessage(o); }, close() { ch.close(); } };
  ch.onmessage = ({ data }) => bus.onmessage && bus.onmessage(data);
  return Promise.resolve(bus);
}

// ---------- host / guest on top of a bus ----------
function hostOn(bus) {
  const conns = new Map();
  const listeners = [];
  return new Promise((res, rej) => {
    let claimed = false;
    bus.onmessage = d => {
      if (d.k === 'probe' && claimed) { bus.post({ k: 'taken', to: d.from }); return; }
      if (d.k === 'taken' && d.to === 'host-probe' && !claimed) { claimed = true; rej(Object.assign(new Error('taken'), { taken: true })); return; }
      if (d.to !== 'host') return;
      if (d.k === 'hello') {
        if (!conns.has(d.from)) {
          const c = makeConn(bus, 'host', d.from, () => conns.delete(d.from));
          conns.set(d.from, c);
          listeners.forEach(f => f(c.api));
        }
        bus.post({ k: 'welcome', from: 'host', to: d.from });   // also answers repeated hellos
      } else if (d.k === 'data') conns.get(d.from)?.emitData(d.m);
      else if (d.k === 'bye') conns.get(d.from)?.emitClose();
    };
    // Make sure nobody else is hosting this code right now.
    bus.post({ k: 'probe', from: 'host-probe' });
    setTimeout(() => {
      if (claimed) return;
      claimed = true;
      res({ onConnection(f) { listeners.push(f); }, close() { bus.close(); } });
    }, 900);
  });
}

function joinOn(bus) {
  const me = 'g' + Math.random().toString(36).slice(2, 10);
  return new Promise((res, rej) => {
    let c = null;
    bus.onmessage = d => {
      if (d.to !== me) return;
      if (d.k === 'welcome' && !c) { c = makeConn(bus, me, 'host'); res(c.api); }
      else if (d.k === 'data') c?.emitData(d.m);
      else if (d.k === 'bye') c?.emitClose();
    };
    // Keep knocking for a while: the host may be in WhatsApp sharing the link.
    const start = Date.now();
    const knock = () => {
      if (c) return;
      if (Date.now() - start > 30000) { bus.close(); rej(codeErr('errNotFound')); return; }
      bus.post({ k: 'hello', from: me, to: 'host' });
      setTimeout(knock, 2000);
    };
    knock();
  });
}

function makeConn(bus, from, to, onGone) {
  const dataL = [], closeL = [];
  let closed = false;
  const self = {
    emitData(m) { if (!closed) dataL.forEach(f => f(m)); },
    emitClose() { if (!closed) { closed = true; onGone && onGone(); closeL.forEach(f => f()); } },
    api: {
      send(m) { if (!closed) bus.post({ k: 'data', from, to, m }); },
      onData(f) { dataL.push(f); },
      onClose(f) { closeL.push(f); },
      close() {
        if (closed) return;
        closed = true; onGone && onGone();
        bus.post({ k: 'bye', from, to });
        if (from !== 'host') setTimeout(() => bus.close(), 300);
      },
    },
  };
  return self;
}

// Host: try brokers in order and report which one is used (it goes into the invite link).
export async function createHost(code, local) {
  if (local) { const h = await hostOn(await localBus(code)); h.broker = 0; return h; }
  await loadMqtt();
  let lastErr = codeErr('errServer');
  for (let i = 0; i < BROKERS.length; i++) {
    let bus;
    try { bus = await mqttBus(i, code); } catch (e) { lastErr = e; continue; }
    try { const h = await hostOn(bus); h.broker = i; return h; }
    catch (e) { bus.close(); throw e; }       // code taken -> caller picks a new code
  }
  throw lastErr;
}

export async function joinGame(code, local, brokerIdx = 0) {
  if (local) return joinOn(await localBus(code));
  await loadMqtt();
  const i = BROKERS[brokerIdx] ? brokerIdx : 0;
  return joinOn(await mqttBus(i, code));
}
