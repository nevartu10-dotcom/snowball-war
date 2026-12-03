// 3D world: low-poly winter arena, characters, snowball flight, camera.
import * as THREE from 'three';
import { seat, aimDir, obstacles, preview, MAX_HITS } from './physics.js';
import { t } from './i18n.js';

export class World {
  constructor(canvas, tagLayer) {
    this.canvas = canvas;
    this.tagLayer = tagLayer;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color('#bfdcf2');
    scene.fog = new THREE.Fog('#bfdcf2', 30, 75);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    this.camera.position.set(0, 22, 26);
    this.camLook = new THREE.Vector3(0, 0, 0);
    this.camTargetPos = this.camera.position.clone();
    this.camTargetLook = this.camLook.clone();
    this.camMode = 'overview';

    scene.add(new THREE.HemisphereLight('#ffffff', '#9fb6cc', 1.4));
    const sun = new THREE.DirectionalLight('#fff6e8', 2.2);
    sun.position.set(15, 25, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.far = 80;
    scene.add(sun);

    this.buildArena();
    this.buildSnowfall();

    // Aim preview dots
    const dotGeo = new THREE.SphereGeometry(0.06, 6, 4);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
    this.dots = [];
    for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(dotGeo, dotMat); d.visible = false; scene.add(d); this.dots.push(d); }

    // Flying snowball
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }));
    this.ball.castShadow = true;
    this.ball.visible = false;
    scene.add(this.ball);

    this.particles = [];
    this.chars = new Map();
    this.flight = null;
    this.clock = new THREE.Clock();
    this.time = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }

  buildArena() {
    const s = this.scene;
    const snow = new THREE.MeshStandardMaterial({ color: '#f4f8fc', roughness: 1 });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48), snow);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    s.add(ground);

    // Little snow mounds for texture
    const moundGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = 5 + Math.random() * 30;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (r > 9 && r < 15) continue; // keep the ring where players stand clear
      const m = new THREE.Mesh(moundGeo, snow);
      m.position.set(x, 0, z);
      m.scale.set(0.6 + Math.random() * 1.4, 0.15 + Math.random() * 0.3, 0.6 + Math.random() * 1.4);
      m.receiveShadow = true;
      s.add(m);
    }

    // Pine trees around the arena
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6d4c41', roughness: 1 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#2e6b4a', roughness: 1, flatShading: true });
    const capMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + Math.random() * 0.1, r = 22 + Math.random() * 14;
      const t = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.2, 6), trunkMat);
      trunk.position.y = 0.6; t.add(trunk);
      const sz = 1 + Math.random() * 0.8;
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.8 - k * 0.45, 1.9, 7), pineMat);
        cone.position.y = 1.6 + k * 1.1; cone.castShadow = true; t.add(cone);
      }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.7, 7), capMat);
      cap.position.y = 4.55; t.add(cap);
      t.scale.setScalar(sz);
      t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      s.add(t);
    }

    // Snowman in the middle (forts are built per game, see buildForts)
    this.fortMat = new THREE.MeshStandardMaterial({ color: '#e8f1f8', roughness: 0.95, flatShading: true });
    this.forts = new THREE.Group();
    s.add(this.forts);
    for (const o of obstacles(4)) {
      if (o.type === 'snowman') {
        const sm = new THREE.Group();
        const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
        [[0.9, 0.8], [0.65, 1.85], [0.45, 2.6]].forEach(([r, y]) => {
          const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), white);
          b.position.y = y; b.castShadow = true; sm.add(b);
        });
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 8), new THREE.MeshStandardMaterial({ color: '#ff7a1a' }));
        nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.6, 0.55); sm.add(nose);
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 14), new THREE.MeshStandardMaterial({ color: '#222' }));
        hat.position.y = 3.15; sm.add(hat);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 16), hat.material);
        brim.position.y = 2.92; sm.add(brim);
        s.add(sm);
        this.snowman = sm;
      }
    }
  }

  // One snow fort in front of each player (same shapes as physics.js)
  buildForts(n) {
    while (this.forts.children.length) this.forts.remove(this.forts.children[0]);
    for (const o of obstacles(n)) {
      if (o.type !== 'fort') continue;
      const g = new THREE.Group();
      for (let k = -2; k <= 2; k++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, o.hd * 2), this.fortMat);
        b.position.set(k * 0.42, 0.21, 0); b.castShadow = b.receiveShadow = true; g.add(b);
        if (k > -2) { const b2 = b.clone(); b2.position.set(k * 0.42 - 0.21, 0.63, 0); g.add(b2); }
      }
      g.position.set(o.cx, 0, o.cz);
      g.rotation.y = Math.atan2(o.dir.x, o.dir.z);
      this.forts.add(g);
    }
  }

  buildSnowfall() {
    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 70; pos[i * 3 + 1] = Math.random() * 25; pos[i * 3 + 2] = (Math.random() - 0.5) * 70; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snowfall = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, transparent: true, opacity: 0.85 }));
    this.scene.add(this.snowfall);
  }

  // ---------- characters ----------
  setPlayers(players, myId) {
    for (const [, c] of this.chars) { this.scene.remove(c.group); c.tag.remove(); }
    this.chars.clear();
    this.n = players.length;
    if (players.length) this.buildForts(players.length);
    for (const p of players) {
      if (p.slot < 0) continue;
      const c = this.makeChar(p.color);
      const s = seat(p.slot, this.n);
      c.group.position.set(s.x, 0, s.z);
      c.baseYaw = Math.atan2(s.dir.x, s.dir.z);
      c.group.rotation.y = c.baseYaw;
      c.slot = p.slot;
      c.id = p.id;
      c.tag = document.createElement('div');
      c.tag.className = 'tag';
      this.tagLayer.appendChild(c.tag);
      c.name = p.name + (p.id === myId ? t('youTag') : '');
      this.scene.add(c.group);
      this.chars.set(p.id, c);
      this.updatePlayer(p);
    }
  }

  makeChar(color) {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ'; // yaw first, then tip over in the character's own frame
    const shirt = new THREE.MeshStandardMaterial({ color, roughness: 0.8, emissive: '#000000' });
    const pants = new THREE.MeshStandardMaterial({ color: '#2b3442', roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: '#f1c7a5', roughness: 0.8 });
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh; };
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.8, 8), pants), 0.13, 0.4, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.8, 8), pants), -0.13, 0.4, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.78, 10), shirt), 0, 1.18, 0);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), skin), 0, 1.79, 0);
    add(new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.32, 12), white), 0, 2.02, 0);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color }), ), 0, 2.2, 0);
    const scarf = add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 14), white), 0, 1.57, 0);
    scarf.rotation.x = Math.PI / 2;
    // eyes so you can tell which way they face
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1b1b1b' });
    add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), eyeMat), 0.08, 1.83, 0.2);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), eyeMat), -0.08, 1.83, 0.2);

    const arm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 1.48, 0);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.58, 8), shirt);
      a.position.y = -0.29; a.castShadow = true; pivot.add(a);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), skin);
      hand.position.y = -0.6; pivot.add(hand);
      g.add(pivot);
      return pivot;
    };
    const leftArm = arm(1), rightArm = arm(-1); // character's right hand is local -X
    leftArm.rotation.z = 0.15; rightArm.rotation.z = -0.15;
    const held = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), white);
    held.position.y = -0.72; held.visible = false; rightArm.add(held);
    return { group: g, shirt, rightArm, held, armTarget: 0, hitT: 0, out: false, fall: 0, aimYaw: 0 };
  }

  updatePlayer(p) {
    const c = this.chars.get(p.id);
    if (!c) return;
    const lives = Math.max(0, MAX_HITS - p.hits);
    c.tag.innerHTML = '';
    const nm = document.createElement('div');
    nm.className = 'tag-name';
    nm.textContent = c.name;
    nm.style.borderColor = p.color;
    const hp = document.createElement('div');
    hp.className = 'tag-hp';
    hp.textContent = p.alive ? '❤'.repeat(lives) + '♡'.repeat(MAX_HITS - lives) : t('out');
    nm.dataset.away = t('away');
    c.tag.append(c.bubble || (c.bubble = Object.assign(document.createElement('div'), { className: 'bubble hidden' })), nm, hp);
    c.tag.classList.toggle('away', !p.connected);
    if (!p.alive && !c.out) { c.out = true; }
  }

  // Chat speech bubble above a player's name tag
  showChat(id, text) {
    const c = this.chars.get(id);
    if (!c || !c.bubble) return;
    c.bubble.textContent = text;
    c.bubble.classList.remove('hidden');
    clearTimeout(c.bubbleT);
    c.bubbleT = setTimeout(() => c.bubble.classList.add('hidden'), 5000);
  }

  // Aim pose + dotted arc (off/power from the slingshot)
  setAim(id, off, power, show) {
    const c = this.chars.get(id);
    if (!c) return;
    c.aimYaw = off;
    c.held.visible = true;
    c.armTarget = show ? 2.4 + power * 0.5 : 0.4;
    this.aiming = { id, off, power };
    if (show && power > 0.05) {
      const pts = preview(c.slot, this.n, off, power);
      this.dots.forEach((d, i) => { d.visible = true; d.position.set(pts[i].x, pts[i].y, pts[i].z); });
    } else this.hideDots();
  }
  hideDots() { this.dots.forEach(d => { d.visible = false; }); }

  clearAimPose() {
    for (const [, c] of this.chars) { c.held.visible = false; c.armTarget = 0; }
    this.aiming = null;
    this.hideDots();
  }

  // ---------- camera ----------
  focusPlayer(id) {
    this.camMode = 'turn';
    this.focusId = id;
  }
  overview() { this.camMode = 'overview'; this.focusId = null; }

  // ---------- throw ----------
  playThrow(id, path, hitId, kind, onImpact) {
    // If a previous flight never finished (tab was in background), resolve it now.
    if (this.flight && !this.flight.done) { this.flight.done = true; this.flight.onImpact && this.flight.onImpact(); }
    const c = this.chars.get(id);
    this.hideDots();
    if (c) { c.armTarget = -1.3; c.held.visible = false; }
    this.flight = { path, t: 0, hitId, kind, onImpact, done: false };
    this.ball.visible = true;
    this.camMode = 'ball';
  }

  splash(x, y, z, big) {
    const n = big ? 26 : 14;
    const geo = new THREE.SphereGeometry(0.06, 5, 4);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, Math.max(0.05, y), z);
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * (big ? 4 : 2.5);
      m.userData.v = new THREE.Vector3(Math.cos(a) * sp, 1.5 + Math.random() * 3, Math.sin(a) * sp);
      m.userData.life = 1.2;
      this.scene.add(m);
      this.particles.push(m);
    }
  }

  // ---------- loop ----------
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    // snowfall
    const arr = this.snowfall.geometry.attributes.position.array;
    for (let i = 1; i < arr.length; i += 3) { arr[i] -= dt * 1.2; if (arr[i] < 0) arr[i] = 25; }
    this.snowfall.geometry.attributes.position.needsUpdate = true;

    // characters
    for (const [, c] of this.chars) {
      const g = c.group;
      if (c.out) {
        c.fall = Math.min(1, c.fall + dt * 1.8);
        g.rotation.x = -c.fall * Math.PI / 2 * 0.95;
        g.position.y = c.fall * 0.25;
        c.shirt.color.lerp(new THREE.Color('#9aa3ad'), dt * 0.6);
      } else {
        g.rotation.y = c.baseYaw - c.aimYaw;   // positive off = aim to the right
        g.position.y = Math.abs(Math.sin(this.time * 2 + c.slot)) * 0.03;
      }
      c.rightArm.rotation.x += (c.armTarget - c.rightArm.rotation.x) * Math.min(1, dt * 14);
      if (c.hitT > 0) {
        c.hitT -= dt;
        c.shirt.emissive.setRGB(c.hitT > 0 ? 0.6 * c.hitT : 0, c.hitT > 0 ? 0.6 * c.hitT : 0, c.hitT > 0 ? 0.6 * c.hitT : 0);
        g.position.x = c.homeX + Math.sin(this.time * 60) * 0.06 * Math.max(0, c.hitT);
      }
    }

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const m = this.particles[i];
      m.userData.v.y -= 9.8 * dt;
      m.position.addScaledVector(m.userData.v, dt);
      if (m.position.y < 0.03) { m.position.y = 0.03; m.userData.v.set(0, 0, 0); }
      m.userData.life -= dt;
      if (m.userData.life <= 0) { this.scene.remove(m); this.particles.splice(i, 1); }
    }

    // flight
    if (this.flight && !this.flight.done) {
      const f = this.flight;
      f.t += dt;
      const idx = f.t * 60;
      const i0 = Math.min(f.path.length - 1, Math.floor(idx));
      const i1 = Math.min(f.path.length - 1, i0 + 1);
      const k = idx - Math.floor(idx);
      const a = f.path[i0], b = f.path[i1];
      this.ball.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
      this.ball.rotation.x += dt * 8;
      if (i0 >= f.path.length - 1) {
        f.done = true;
        this.ball.visible = false;
        const p = f.path[f.path.length - 1];
        this.splash(p[0], p[1], p[2], !!f.hitId);
        if (f.hitId) {
          const c = this.chars.get(f.hitId);
          if (c) { c.homeX = c.group.position.x; c.hitT = 0.6; }
        }
        this.impactPoint = new THREE.Vector3(p[0], p[1], p[2]);
        this.camMode = 'impact';
        f.onImpact && f.onImpact();
      }
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.updateTags();
  }

  updateCamera(dt) {
    const T = this.camTargetPos, L = this.camTargetLook;
    if (this.camMode === 'overview') {
      const a = this.time * 0.08;
      T.set(Math.sin(a) * 24, 18, Math.cos(a) * 24);
      L.set(0, 0.5, 0);
    } else if (this.camMode === 'turn' && this.chars.get(this.focusId)) {
      const c = this.chars.get(this.focusId);
      const s = seat(c.slot, this.n);
      const d = aimDir(c.slot, this.n, c.aimYaw * 0.6);
      const rx = -d.z, rz = d.x;
      T.set(s.x - d.x * 4.2 + rx * 1.2, 2.7, s.z - d.z * 4.2 + rz * 1.2);
      L.set(s.x + d.x * 10, 1.0, s.z + d.z * 10);
    } else if (this.camMode === 'ball' && this.flight) {
      const p = this.ball.position;
      const f = this.flight;
      const first = f.path[0], last = f.path[f.path.length - 1];
      let hx = last[0] - first[0], hz = last[2] - first[2];
      const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
      T.set(p.x - hx * 5, p.y + 1.8, p.z - hz * 5);
      L.copy(p);
    } else if (this.camMode === 'impact' && this.impactPoint) {
      L.copy(this.impactPoint);
    }
    const k = 1 - Math.exp(-dt * (this.camMode === 'ball' ? 7 : 3.5));
    this.camera.position.lerp(T, k);
    this.camLook.lerp(L, k);
    this.camera.lookAt(this.camLook);
  }

  updateTags() {
    const w = window.innerWidth, h = window.innerHeight;
    const v = this._v || (this._v = new THREE.Vector3());
    for (const [, c] of this.chars) {
      v.set(c.group.position.x, c.out ? 0.9 : 2.55, c.group.position.z);
      v.project(this.camera);
      const visible = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      c.tag.style.display = visible ? '' : 'none';
      if (visible) c.tag.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
    }
  }

  // Wind arrow angle relative to the camera view (degrees, 0 = away from camera)
  windAngle(wind) {
    const f = new THREE.Vector3();
    this.camera.getWorldDirection(f);
    f.y = 0; f.normalize();
    const rx = -f.z, rz = f.x;
    const fw = wind.x * f.x + wind.z * f.z;
    const sd = wind.x * rx + wind.z * rz;
    return Math.atan2(sd, fw) * 180 / Math.PI;
  }
}
