// Pure game geometry + snowball physics (no Three.js), shared by host and clients.

export const ARENA_R = 12;          // distance of each player from the centre
export const GRAVITY = -9.81;
export const PITCH = 30 * Math.PI / 180; // fixed launch angle
export const V_MIN = 7;
export const V_MAX = 22;
export const MAX_OFF = 75 * Math.PI / 180; // max left/right aim
export const HAND_H = 1.75;
export const BALL_R = 0.12;
export const MAX_HITS = 3;

// Seat positions: n players evenly around a circle, everyone faces the centre.
export function seat(slot, n) {
  const a = slot * (Math.PI * 2 / n) + Math.PI / 4;
  const x = ARENA_R * Math.cos(a), z = ARENA_R * Math.sin(a);
  const len = Math.hypot(x, z);
  const dir = { x: -x / len, z: -z / len };   // towards centre
  const right = { x: -dir.z, z: dir.x };        // dir x up
  return { x, z, dir, right };
}

export function aimDir(slot, n, off) {
  const s = seat(slot, n);
  const c = Math.cos(off), sn = Math.sin(off);
  return { x: s.dir.x * c + s.right.x * sn, z: s.dir.z * c + s.right.z * sn };
}

// Obstacles: a low snow fort in front of each seat + the big snowman in the middle.
export function obstacles(n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const s = seat(i, n);
    list.push({
      type: 'fort',
      cx: s.x + s.dir.x * 1.4, cz: s.z + s.dir.z * 1.4,
      dir: s.dir, right: s.right,
      hw: 1.0, hd: 0.3, h: 0.85,
    });
  }
  list.push({ type: 'snowman', cx: 0, cz: 0, r: 0.9, h: 2.5 });
  return list;
}
const obstCache = new Map();
function obstFor(n) { if (!obstCache.has(n)) obstCache.set(n, obstacles(n)); return obstCache.get(n); }

function insideObstacle(p, n) {
  for (const o of obstFor(n)) {
    if (o.type === 'fort') {
      const dx = p.x - o.cx, dz = p.z - o.cz;
      const along = dx * o.dir.x + dz * o.dir.z;
      const side = dx * o.right.x + dz * o.right.z;
      if (Math.abs(along) < o.hd + BALL_R && Math.abs(side) < o.hw + BALL_R && p.y < o.h + BALL_R) return o;
    } else {
      if (Math.hypot(p.x - o.cx, p.z - o.cz) < o.r + BALL_R && p.y < o.h) return o;
    }
  }
  return null;
}

export function launch(slot, n, off, power) {
  const s = seat(slot, n);
  const d = aimDir(slot, n, off);
  const v = V_MIN + Math.max(0, Math.min(1, power)) * (V_MAX - V_MIN);
  const hv = v * Math.cos(PITCH);
  return {
    pos: { x: s.x + d.x * 0.4 + s.right.x * 0.3, y: HAND_H, z: s.z + d.z * 0.4 + s.right.z * 0.3 },
    vel: { x: d.x * hv, y: v * Math.sin(PITCH), z: d.z * hv },
  };
}

// Full simulation. players: [{id, slot, alive}]. Returns path sampled at 60 fps.
export function simulate(players, throwerId, off, power, wind) {
  const n = players.length;
  const thrower = players.find(p => p.id === throwerId);
  const { pos, vel } = launch(thrower.slot, n, off, power);
  const dt = 1 / 120;
  const path = [[r2(pos.x), r2(pos.y), r2(pos.z)]];
  let hit = null, kind = 'ground';
  for (let step = 1; step <= 1200; step++) {
    vel.x += wind.x * dt; vel.z += wind.z * dt; vel.y += GRAVITY * dt;
    pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
    if (step % 2 === 0) path.push([r2(pos.x), r2(pos.y), r2(pos.z)]);
    // players
    for (const p of players) {
      if (!p.alive || p.id === throwerId) continue;
      const s = seat(p.slot, n);
      if (Math.hypot(pos.x - s.x, pos.z - s.z) < 0.45 + BALL_R && pos.y > 0 && pos.y < 1.95) { hit = p.id; kind = 'player'; break; }
    }
    if (hit) break;
    if (insideObstacle(pos, n)) { kind = 'obstacle'; break; }
    if (pos.y <= 0) { pos.y = 0; kind = 'ground'; break; }
    if (Math.abs(pos.x) > 45 || Math.abs(pos.z) > 45) { kind = 'out'; break; }
  }
  const last = [r2(pos.x), r2(Math.max(0, pos.y)), r2(pos.z)];
  path.push(last);
  return { path, hit, kind, point: last };
}

// Short aiming preview (no wind) for the dotted arc.
export function preview(slot, n, off, power, count = 14, every = 0.045) {
  const { pos, vel } = launch(slot, n, off, power);
  const pts = [];
  for (let i = 1; i <= count; i++) {
    const t = i * every;
    pts.push({ x: pos.x + vel.x * t, y: pos.y + vel.y * t + 0.5 * GRAVITY * t * t, z: pos.z + vel.z * t });
  }
  return pts;
}

export function randomWind() {
  const a = Math.random() * Math.PI * 2;
  const s = Math.random() * 3;
  return { x: r2(Math.cos(a) * s), z: r2(Math.sin(a) * s) };
}

function r2(v) { return Math.round(v * 100) / 100; }
