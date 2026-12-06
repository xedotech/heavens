/* ============================================================
   NEON CITY: AWAKENING — entities.js
   High-fidelity procedural humanoids (16-part articulated
   skeletons, tapered limbs, palettes, animation states),
   vehicles with physics + traffic AI, police/wanted system,
   weapons, particles, pickups, life-sim schedules, weather.
   ============================================================ */
'use strict';

const WEAPONS = {
  fists:   { name: 'FISTS',   dmg: 14, rate: 0.42, range: 2.1, mag: Infinity, melee: true },
  pistol:  { name: 'PISTOL',  dmg: 26, rate: 0.30, range: 95,  spread: 0.012, mag: 12, kick: 0.9, price: 250, ammoPrice: 60 },
  smg:     { name: 'SMG',     dmg: 13, rate: 0.085, range: 75, spread: 0.038, mag: 30, kick: 0.5, price: 900, ammoPrice: 120 },
  shotgun: { name: 'SHOTGUN', dmg: 9,  rate: 0.95, range: 30,  spread: 0.085, mag: 6, pellets: 7, kick: 2.2, price: 1400, ammoPrice: 90 },
};
const WEAPON_ORDER = ['fists', 'pistol', 'smg', 'shotgun'];

const SKIN = [[0.98, 0.80, 0.64], [0.87, 0.67, 0.51], [0.72, 0.52, 0.37], [0.55, 0.38, 0.26], [0.38, 0.26, 0.18], [0.93, 0.73, 0.60]];
const HAIRC = [[0.08, 0.07, 0.06], [0.25, 0.16, 0.10], [0.55, 0.40, 0.22], [0.85, 0.72, 0.45], [0.35, 0.35, 0.38], [0.85, 0.85, 0.88], [0.55, 0.1, 0.3]];
const SHIRTS = [[0.75, 0.25, 0.30], [0.25, 0.42, 0.72], [0.90, 0.85, 0.78], [0.25, 0.55, 0.40], [0.85, 0.60, 0.20], [0.55, 0.30, 0.65], [0.30, 0.30, 0.34], [0.70, 0.70, 0.72], [0.95, 0.45, 0.15], [0.16, 0.62, 0.72]];
const PANTS = [[0.20, 0.24, 0.34], [0.15, 0.15, 0.17], [0.45, 0.38, 0.30], [0.30, 0.30, 0.32], [0.12, 0.18, 0.15], [0.55, 0.5, 0.45]];
const FIRSTN = ['Ava', 'Neo', 'Mila', 'Rex', 'Zoe', 'Dex', 'Iris', 'Cole', 'Nova', 'Jax', 'Lux', 'Remy', 'Kai', 'Vera', 'Otto', 'Piper', 'Silas', 'Wren', 'Mace', 'Echo'];
const LASTN = ['Volt', 'Kade', 'Reyes', 'Stone', 'Wolfe', 'Cross', 'Lane', 'Vega', 'Marsh', 'Knox', 'Quinn', 'Frost', 'Blade', 'Rook', 'Vance', 'Hale'];
const JOBS = ['barista', 'coder', 'bouncer', 'chef', 'courier', 'dj', 'stock broker', 'street artist', 'nurse', 'cabbie', 'streamer', 'mechanic', 'tourist', 'street vendor', 'data clerk', 'dancer'];

const CAR_TYPES = {
  sedan:  { w: 2.0, l: 4.5, max: 30, accel: 13, grip: 6.0, hp: 100, colors: 1 },
  sport:  { w: 2.0, l: 4.3, max: 44, accel: 19, grip: 7.5, hp: 90, colors: 1 },
  taxi:   { w: 2.05, l: 4.6, max: 28, accel: 12, grip: 6.0, hp: 110, colors: 1 },
  van:    { w: 2.25, l: 5.2, max: 24, accel: 10, grip: 5.0, hp: 150, colors: 1 },
  police: { w: 2.05, l: 4.7, max: 39, accel: 17, grip: 7.0, hp: 120, colors: 1 },
};
const CAR_COLORS = [[0.75, 0.12, 0.14], [0.14, 0.32, 0.68], [0.85, 0.85, 0.87], [0.12, 0.12, 0.13], [0.80, 0.62, 0.15], [0.30, 0.62, 0.35], [0.55, 0.14, 0.45], [0.65, 0.68, 0.70], [0.16, 0.45, 0.55], [0.90, 0.45, 0.10]];

const E = {
  player: null,
  peds: [], cars: [], pickups: [], tracers: [],
  particles: [], partN: 0, PART_MAX: 1400,
  wanted: { heat: 0, stars: 0, evadeT: 0, seenT: 0 },
  busted: 0,
  timeH: 9.5,          // world clock (hours)
  weather: { rain: 0, target: 0, timer: 90, drops: null, SPLASH_T: 0 },
  inspect: null,       // ped under aim crosshair
  stats: { kills: 0, copKills: 0, headshots: 0, dist: 0, topSpeed: 0, shots: 0, hits: 0, carsJack: 0, maxStars: 0 },
  _id: 1,

  /* ================= lifecycle ================= */
  init() {
    this.particles.length = 0;
    for (let i = 0; i < this.PART_MAX; i++) {
      this.particles.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, size: 1, grow: 0, r: 1, g: 1, b: 1, a: 1, cell: 'glow', blend: 1, grav: 0, drag: 1 });
    }
    this.weather.drops = [];
    for (let i = 0; i < 240; i++) this.weather.drops.push({ x: 0, y: 0, z: 0, v: 0 });
  },

  reset() {
    this.peds.length = 0; this.cars.length = 0; this.pickups.length = 0; this.tracers.length = 0;
    this.wanted.heat = 0; this.wanted.stars = 0; this.wanted.evadeT = 0; this.busted = 0;
    this.inspect = null;
    this.stats = { kills: 0, copKills: 0, headshots: 0, dist: 0, topSpeed: 0, shots: 0, hits: 0, carsJack: 0, maxStars: 0 };
    this.timeH = 9.5;
    const door = City.doorPos('apartment');
    this.player = {
      id: 0, pos: V.make(door[0], 0, door[2]), vel: V.make(),
      yaw: 0, pitch: 0,
      hp: 100, armor: 0, cash: 350,
      weapons: { fists: { owned: true }, pistol: { owned: false, mag: 12, reserve: 48 }, smg: { owned: false, mag: 30, reserve: 90 }, shotgun: { owned: false, mag: 6, reserve: 24 } },
      cur: 'fists', reloading: 0, fireCd: 0, meleeT: 0,
      onGround: true, sprint: false, inCar: null, enterCd: 0, bustT: 0, hurtT: 0, dead: 0,
      aim: false, moveX: 0, moveZ: 0, speed: 0, phase: 0, stepT: 0,
      look: { skin: SKIN[1], hair: HAIRC[1], shirt: [0.10, 0.65, 0.72], pants: PANTS[0], trim: [0.16, 0.95, 1.0] },
      flinch: 0, visor: true, scale: 1.0, // body scale — peds get one in spawnPed; without it the player renders NaN-invisible
    };
  },

  /* ================= helpers ================= */
  nearestCar(pos, r) {
    let best = null, bd = r * r;
    for (const c of this.cars) {
      if (c.mode === 'wreck') continue;
      const d = (c.pos[0] - pos[0]) ** 2 + (c.pos[2] - pos[2]) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  },

  addWanted(n) {
    this.wanted.heat = Math.min(5.99, this.wanted.heat + n);
    const s = Math.min(5, Math.floor(this.wanted.heat) + (this.wanted.heat > 0.2 ? 1 : 0));
    if (s > this.wanted.stars) {
      this.wanted.stars = s; this.wanted.evadeT = 0;
      this.stats.maxStars = Math.max(this.stats.maxStars, s);
      UI.onWanted(s);
      Sound.sirenBlast();
    } else this.wanted.stars = s;
  },
  clearWanted() { this.wanted.heat = 0; this.wanted.stars = 0; this.wanted.evadeT = 0; },

  particle() {
    for (let i = 0; i < this.PART_MAX; i++) {
      const p = this.particles[(this._pi = ((this._pi || 0) + 1) % this.PART_MAX)];
      if (!p.alive) return p;
    }
    return null;
  },
  spawnP(x, y, z, vx, vy, vz, life, size, r, g, b, a, cell, blend, grav, drag, grow) {
    const p = this.particle(); if (!p) return;
    p.alive = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.t = 0; p.life = life; p.size = size; p.grow = grow || 0;
    p.r = r; p.g = g; p.b = b; p.a = a; p.cell = cell; p.blend = blend;
    p.grav = grav || 0; p.drag = drag || 1;
  },
  burst(pos, n, opt) {
    for (let i = 0; i < n; i++) {
      const sp = opt.sp || 4;
      this.spawnP(
        pos[0] + (Math.random() - .5) * (opt.spread || 0.4), pos[1] + (Math.random() - .5) * (opt.spread || 0.4), pos[2] + (Math.random() - .5) * (opt.spread || 0.4),
        (Math.random() - .5) * sp * 2, Math.random() * sp * (opt.up || 1), (Math.random() - .5) * sp * 2,
        opt.life || 0.6, opt.size || 0.25, opt.r, opt.g, opt.b, opt.a || 1,
        opt.cell || 'spark', opt.blend ?? 1, opt.grav ?? -9, opt.drag ?? 0.96, opt.grow || 0
      );
    }
  },
  tracer(x1, y1, z1, x2, y2, z2) {
    this.tracers.push({ x1, y1, z1, x2, y2, z2, t: 0, life: 0.07 });
  },

  /* ================= spawning ================= */
  _pedCount() { return this.peds.filter(p => !p.dead).length; },
  _carCount() { return this.cars.filter(c => c.mode === 'traffic').length; },
  density() {
    const h = this.timeH;
    if (h < 5) return 0.22;
    if (h < 9) return 0.35 + (h - 5) * 0.16;      // morning ramp
    if (h < 17) return 1.0;
    if (h < 20) return 0.85;
    if (h < 23) return 0.55;
    return 0.3;
  },

  spawnPed(x, z, kind) {
    kind = kind || 'ped';
    const h = {
      id: this._id++, kind,
      pos: V.make(x, 0, z), vel: V.make(), yaw: rand(TAU),
      hp: kind === 'cop' ? 60 : kind === 'boss' ? 900 : 40,
      state: 'walk', stateT: rand(2, 6), phase: rand(TAU), speed: 0,
      scale: 0.93 + rand() * 0.13,
      name: pick(FIRSTN) + ' ' + pick(LASTN), job: pick(JOBS),
      look: {
        skin: pick(SKIN), hair: pick(HAIRC),
        shirt: kind === 'cop' ? [0.12, 0.16, 0.32] : kind === 'gang' ? [0.35, 0.12, 0.45] : pick(SHIRTS),
        pants: kind === 'cop' ? [0.10, 0.12, 0.24] : pick(PANTS),
      },
      gun: kind === 'cop' || kind === 'gang' || kind === 'boss',
      shootT: rand(0.5, 1.5), panicT: 0, flinch: 0, deadT: 0, chatWith: null, gesture: 0,
      home: null,
    };
    if (kind === 'cop') h.look.hair = null, h.look.cap = [0.10, 0.12, 0.24];
    if (kind === 'boss') { h.look.shirt = [0.05, 0.05, 0.08]; h.look.trim = [1.0, 0.17, 0.84]; h.scale = 1.08; }
    const n = V.make(); const nn = V.make();
    City.resolveCircle(x, z, 0.5, n, nn);
    h.pos[0] = n[0]; h.pos[2] = n[1];
    this.peds.push(h);
    return h;
  },

  spawnCar(kind, x, z, yaw, mode) {
    const t = CAR_TYPES[kind] || CAR_TYPES.sedan;
    const c = {
      id: this._id++, type: kind, t,
      pos: V.make(x, 0, z), yaw: yaw || 0,
      vel: V.make(), speed: 0, steer: 0, wheelRoll: 0,
      hp: t.hp, mode: mode || 'traffic', // traffic | phys | parked | wreck | mission
      driver: mode === 'traffic' ? 'npc' : null,
      color: kind === 'police' ? [0.92, 0.93, 0.95] : kind === 'taxi' ? [0.95, 0.78, 0.10] : pick(CAR_COLORS),
      brake: false, siren: 0, burning: 0, boomT: 0,
      ai: null, ctrl: null, missionTag: null, honkT: rand(4, 20),
    };
    if (mode === 'traffic') {
      const axis = Math.abs(Math.sin(yaw)) < 0.5 ? 0 : 1; // yaw ~ 0 or PI => travel along z? reconcile below
      // derive traffic axis from yaw: yaw 0 => forward -z (axis 1); yaw PI/2 => forward -x (axis 0)
      const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
      c.ai = {
        axis: Math.abs(fwdX) > Math.abs(fwdZ) ? 0 : 1,
        dir: fwdX + fwdZ > 0 ? 1 : -1,
        line: axis === 0 ? c.pos[2] : c.pos[0],
        speed: rand(8, 12),
      };
    }
    this.cars.push(c);
    return c;
  },

  spawnTraffic() {
    const r = {};
    City.randomRoadPos(r);
    // spacing check
    for (const c of this.cars) {
      if (c.mode !== 'traffic') continue;
      if ((c.pos[0] - r.x) ** 2 + (c.pos[2] - r.z) ** 2 < 400) return;
    }
    const pd = this.player && !this.player.inCar ? V.distXZ(this.player.pos, [r.x, 0, r.z]) : 1e9;
    if (pd < 40) return; // don't pop in view
    const yaw = r.axis === 0 ? (r.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (r.dir > 0 ? Math.PI : 0);
    const kinds = ['sedan', 'sedan', 'sedan', 'taxi', 'sport', 'van'];
    this.spawnCar(pick(kinds), r.x, r.z, yaw, 'traffic');
  },

  spawnCopCar() {
    const r = {};
    City.randomRoadPos(r);
    const d = V.distXZ(this.player.pos, [r.x, 0, r.z]);
    if (d < 50 || d > 130) return false;
    const yaw = r.axis === 0 ? (r.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (r.dir > 0 ? Math.PI : 0);
    const c = this.spawnCar('police', r.x, r.z, yaw, 'phys');
    c.driver = 'cop'; c.siren = 1;
    return true;
  },

  spawnCopFoot() {
    const a = rand(TAU), d = rand(45, 70);
    const x = clamp(this.player.pos[0] + Math.cos(a) * d, -City.HALF + 4, City.HALF - 4);
    const z = clamp(this.player.pos[2] + Math.sin(a) * d, -City.HALF + 4, City.HALF - 4);
    if (City.isRoad(x, z) || true) { /* cops can spawn anywhere offscreen */ }
    const cop = this.spawnPed(x, z, 'cop');
    cop.gun = true;
    return cop;
  },

  spawnPickup(kind, x, z, val) {
    this.pickups.push({ kind, x, z, y: 0.9, val: val || 0, t: rand(TAU) });
  },

  /* ================= combat ================= */
  fireHitscan(ox, oy, oz, dx, dy, dz, wpnKey, isPlayer, shooter) {
    const w = WEAPONS[wpnKey];
    const pellets = w.pellets || 1;
    this.stats.shots += isPlayer ? 1 : 0;
    let anyHit = false;
    for (let pi = 0; pi < pellets; pi++) {
      let ddx = dx, ddy = dy, ddz = dz;
      if (w.spread) {
        const s = w.spread * (pi > 0 ? 2.2 : 1);
        ddx += (Math.random() - .5) * s * 2; ddy += (Math.random() - .5) * s * 2; ddz += (Math.random() - .5) * s * 2;
        const l = Math.hypot(ddx, ddy, ddz); ddx /= l; ddy /= l; ddz /= l;
      }
      const maxT = w.range;
      let bestT = maxT, hitPed = null, hitCar = null, headshot = false;

      // peds
      for (const h of this.peds) {
        if (h.dead || h === shooter) continue;
        if (isPlayer && h.kind === 'ped' && h.state === 'chat') { /* still hittable */ }
        const t1 = raySphere(ox, oy, oz, ddx, ddy, ddz, h.pos[0], h.pos[1] + 1.62 * h.scale, h.pos[2], 0.26, bestT);
        const t2 = raySphere(ox, oy, oz, ddx, ddy, ddz, h.pos[0], h.pos[1] + 0.95 * h.scale, h.pos[2], 0.52, bestT);
        if (t1 > 0 && t1 < bestT) { bestT = t1; hitPed = h; hitCar = null; headshot = true; }
        if (t2 > 0 && t2 < bestT) { bestT = t2; hitPed = h; hitCar = null; headshot = false; }
      }
      // player hit by npc
      if (!isPlayer && this.player && !this.player.dead && !this.player.inCar) {
        const pl = this.player;
        const t = raySphere(ox, oy, oz, ddx, ddy, ddz, pl.pos[0], pl.pos[1] + 1.1, pl.pos[2], 0.55, bestT);
        if (t > 0) { bestT = t; hitPed = 'player'; hitCar = null; }
      }
      // cars
      for (const c of this.cars) {
        if (shooter && shooter.inCar === c) continue;
        const t = raySphere(ox, oy, oz, ddx, ddy, ddz, c.pos[0], c.pos[1] + 0.8, c.pos[2], 2.1, bestT);
        if (t > 0) { bestT = t; hitCar = c; hitPed = null; }
      }
      // buildings
      const wallT = City.rayColliders(ox, oy, oz, ddx, ddy, ddz, bestT);
      if (wallT > 0 && wallT < bestT) { bestT = wallT; hitPed = null; hitCar = null; }

      const hx = ox + ddx * bestT, hy = oy + ddy * bestT, hz = oz + ddz * bestT;
      if (pi === 0 || pellets <= 2) this.tracer(ox, oy, oz, hx, hy, hz);
      if (hitPed || hitCar) anyHit = true;
      if (hitPed === 'player') {
        this.damagePlayer(w.dmg * (shooter && shooter.kind === 'cop' ? 0.75 : 1));
      } else if (hitPed) {
        const dmg = w.dmg * (headshot ? 2.5 : 1);
        this.burst([hx, hy, hz], 4, { r: 0.7, g: 0.05, b: 0.05, cell: 'spark', size: 0.18, life: 0.35, sp: 2.5, blend: 0 });
        this.damagePed(hitPed, dmg, shooter, isPlayer);
        if (isPlayer) this.stats.hits++;
      } else if (hitCar) {
        this.burst([hx, hy, hz], 3, { r: 1, g: 0.8, b: 0.3, cell: 'spark', size: 0.14, life: 0.3, sp: 4 });
        this.damageCar(hitCar, w.dmg * 0.8, isPlayer);
        if (isPlayer) this.stats.hits++;
        Sound.ric();
      } else if (bestT < maxT) {
        this.burst([hx, hy, hz], 3, { r: 0.9, g: 0.85, b: 0.7, cell: 'spark', size: 0.1, life: 0.25, sp: 3 });
      }
    }
    if (isPlayer && anyHit) UI.hitmark();
    // gunshot panic
    for (const h of this.peds) {
      if (h.dead || h.kind === 'cop') continue;
      if (V.distXZ(h.pos, [ox, 0, oz]) < 34) { h.state = 'flee'; h.panicT = rand(4, 7); h.fleeFrom = [ox, oz]; }
    }
    // witnesses to player crime
    if (isPlayer) {
      let seen = false;
      for (const h of this.peds) { if (!h.dead && V.distXZ(h.pos, this.player.pos) < 26) { seen = true; break; } }
      this.addWanted(seen ? 0.25 : 0.08);
    }
  },

  damagePed(h, dmg, shooter, isPlayer) {
    if (h.dead) return;
    h.hp -= dmg;
    h.flinch = 0.18;
    if (h.hp <= 0) {
      h.dead = true; h.deadT = 0; h.state = 'dead';
      this.burst([h.pos[0], h.pos[1] + 1, h.pos[2]], 8, { r: 0.6, g: 0.04, b: 0.04, cell: 'spark', size: 0.2, life: 0.5, sp: 3, blend: 0 });
      Sound.scream();
      if (isPlayer) {
        this.stats.kills++;
        if (h.kind === 'cop') { this.stats.copKills++; this.addWanted(2); }
        else this.addWanted(1);
        if (Math.random() < 0.4) this.spawnPickup('cash', h.pos[0] + rand(-1, 1), h.pos[2] + rand(-1, 1), randi(20, 80));
        if (h.kind === 'boss') Story.onBossDown();
      } else if (shooter && shooter.kind === 'gang' && h.kind === 'ped') { /* gang violence, no heat */ }
    } else {
      if (h.kind === 'cop' || h.kind === 'gang' || h.kind === 'boss') { h.state = 'attack'; h.target = shooter; }
      else { h.state = 'flee'; h.panicT = rand(4, 7); h.fleeFrom = shooter ? [shooter.pos[0], shooter.pos[2]] : [h.pos[0] + 1, h.pos[2]]; }
    }
  },

  damagePlayer(dmg) {
    const pl = this.player;
    if (pl.dead || G.godmode) return;
    if (pl.armor > 0) {
      const a = Math.min(pl.armor, dmg * 0.7);
      pl.armor -= a; dmg -= a;
    }
    pl.hp -= dmg;
    pl.hurtT = 0.35;
    Sound.hit();
    UI.hurtFlash();
    if (pl.hp <= 0) { pl.hp = 0; pl.dead = 1; G.onPlayerDeath('WASTED', 'the simulation rejects you'); }
  },

  damageCar(c, dmg, byPlayer) {
    if (c.mode === 'wreck') return;
    c.hp -= dmg;
    if (c.hp < 35 && !c.burning) { c.burning = 1; }
    if (c.hp <= 0) this.explodeCar(c, byPlayer);
  },

  explodeCar(c, byPlayer) {
    if (c.mode === 'wreck') return;
    c.mode = 'wreck'; c.burning = 1; c.boomT = 0; c.driver = null;
    Sound.explo(true);
    G.shake(0.8);
    this.burst(c.pos, 26, { r: 1, g: 0.5, b: 0.1, cell: 'flare', size: 1.2, life: 0.7, sp: 9, up: 1.4, grav: 2 });
    this.burst(c.pos, 18, { r: 0.15, g: 0.15, b: 0.15, cell: 'smoke', size: 2.2, life: 2.4, sp: 3, up: 1.5, grav: 1, a: 0.5, blend: 0, grow: 2.5 });
    this.burst(c.pos, 20, { r: 1, g: 0.85, b: 0.3, cell: 'spark', size: 0.2, life: 0.9, sp: 14, grav: -12 });
    // area damage
    for (const h of this.peds) {
      if (h.dead) continue;
      const d = V.distXZ(h.pos, c.pos);
      if (d < 7) this.damagePed(h, (7 - d) * 25, null, byPlayer);
    }
    if (!this.player.inCar && V.distXZ(this.player.pos, c.pos) < 7) this.damagePlayer((7 - V.distXZ(this.player.pos, c.pos)) * 18);
    for (const o of this.cars) {
      if (o === c || o.mode === 'wreck') continue;
      const d = V.distXZ(o.pos, c.pos);
      if (d < 8) setTimeout(() => this.damageCar(o, 70, byPlayer), randi(200, 700));
    }
    if (byPlayer) this.addWanted(1.5);
    if (this.player.inCar === c) { this.player.inCar = null; this.damagePlayer(65); }
  },

  /* ================= vehicles: enter/exit ================= */
  tryEnterVehicle() {
    const pl = this.player;
    if (pl.inCar || pl.enterCd > 0) return;
    const c = this.nearestCar(pl.pos, 3.6);
    if (!c) { UI.prompt('No vehicle nearby'); return; }
    if (c.mode === 'wreck') return;
    if (c.driver === 'npc') {
      // carjack: driver flees
      const d = this.spawnPed(c.pos[0] + 2, c.pos[2], 'ped');
      d.state = 'flee'; d.panicT = 8; d.fleeFrom = [pl.pos[0], pl.pos[2]];
      this.addWanted(c.type === 'police' ? 2 : 0.7);
      this.stats.carsJack++;
      UI.toast('VEHICLE JACKED', 'bad');
    } else if (c.driver === 'cop') {
      this.addWanted(2);
      UI.toast('POLICE CRUISER STOLEN', 'bad');
    }
    c.driver = 'player'; c.ctrl = 'player'; c.mode = 'phys'; c.ai = null; c.siren = c.type === 'police' ? 1 : 0;
    pl.inCar = c; pl.enterCd = 0.5;
    Sound.engineStart();
    UI.prompt(null);
  },
  exitVehicle() {
    const pl = this.player, c = pl.inCar;
    if (!c) return;
    if (Math.hypot(c.vel[0], c.vel[2]) > 14) { UI.toast('TOO FAST TO EXIT', 'bad'); return; }
    c.driver = null; c.ctrl = null;
    const n = V.make(), nn = V.make();
    City.resolveCircle(c.pos[0] + Math.cos(c.yaw) * 2.2, c.pos[2] - Math.sin(c.yaw) * 2.2, 0.5, n, nn);
    pl.pos[0] = n[0]; pl.pos[2] = n[1];
    pl.inCar = null; pl.enterCd = 0.5;
    Sound.engineStop();
  },

  /* ================= main update ================= */
  update(dt, inp, camYaw) {
    const pl = this.player;
    this.timeH = (this.timeH + dt / 60) % 24; // 1 game hour per real minute -> full day 24 min
    this._weather(dt);
    if (!pl.dead) this._player(dt, inp, camYaw);
    this._peds(dt);
    this._cars(dt);
    this._wanted(dt);
    this._population(dt);
    this._particles(dt);
    this._pickups(dt);
    this._tracers(dt);
    this._inspect();
  },

  _player(dt, inp, camYaw) {
    const pl = this.player;
    pl.fireCd = Math.max(-1, pl.fireCd - dt); pl.enterCd = Math.max(0, pl.enterCd - dt);
    pl.hurtT = Math.max(0, pl.hurtT - dt); pl.meleeT = Math.max(0, pl.meleeT - dt); pl.flinch = Math.max(0, pl.flinch - dt);
    if (pl.reloading > 0) {
      pl.reloading -= dt;
      if (pl.reloading <= 0) {
        const w = WEAPONS[pl.cur], wst = pl.weapons[pl.cur];
        const need = w.mag - wst.mag;
        const take = Math.min(need, wst.reserve);
        wst.mag += take; wst.reserve -= take;
      }
    }

    if (pl.inCar) { this._drivePlayer(dt, inp); return; }

    // ---- on foot movement
    const mx = inp.moveX, mz = inp.moveZ;
    const mag = Math.hypot(mx, mz);
    pl.sprint = inp.sprint && mag > 0.1 && !pl.aim && !pl.swim;
    const maxSp = pl.swim ? 2.6 : pl.sprint ? 8.2 : (pl.aim ? 2.4 : 4.6);
    let wishX = 0, wishZ = 0;
    if (mag > 0.05) {
      // camera-relative
      const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
      wishX = (mx * cy - mz * sy);
      wishZ = (-mx * sy - mz * cy);
      const l = Math.hypot(wishX, wishZ); wishX /= l; wishZ /= l;
      const target = Math.min(1, mag);
      pl.vel[0] = damp(pl.vel[0], wishX * maxSp * target, 12, dt);
      pl.vel[2] = damp(pl.vel[2], wishZ * maxSp * target, 12, dt);
      const targetYaw = Math.atan2(-wishX, -wishZ);
      pl.yaw = angLerp(pl.yaw, pl.aim ? camYaw : targetYaw, 1 - Math.exp(-(pl.aim ? 20 : 12) * dt));
    } else {
      pl.vel[0] = damp(pl.vel[0], 0, 14, dt);
      pl.vel[2] = damp(pl.vel[2], 0, 14, dt);
      if (pl.aim) pl.yaw = angLerp(pl.yaw, camYaw, 1 - Math.exp(-20 * dt));
    }
    pl.speed = Math.hypot(pl.vel[0], pl.vel[2]);

    // jump / gravity
    if (inp.jump && pl.onGround && !pl.swim) { pl.vel[1] = 7.8; pl.onGround = false; Sound.jump(); }
    pl.vel[1] -= (G._lowGrav ? 7 : 21) * dt;
    pl.pos[1] += pl.vel[1] * dt;

    // collide & move (height-aware so decks/roofs are walkable, arches pass under)
    const n = V.make(), nn = V.make();
    const nx = pl.pos[0] + pl.vel[0] * dt, nz = pl.pos[2] + pl.vel[2] * dt;
    const hit = City.resolveCircle(nx, nz, 0.42, n, nn, pl.pos[1]);
    if (hit && pl.speed > 5) { /* wall scrape */ }
    pl.pos[0] = n[0]; pl.pos[2] = n[1];
    this.stats.dist += pl.speed * dt;

    // ground support: terrain, decks, roofs, steps (0.55m step-up)
    const support = City.topAt(pl.pos[0], pl.pos[2], pl.pos[1] + 0.55);
    const inWater = City.isWater(pl.pos[0], pl.pos[2]);
    if (inWater && support === 0) {
      // swimming: float at the surface, slow, no jump
      pl.swim = true;
      pl.pos[1] = damp(pl.pos[1], -0.35 + Math.sin(post_time * 2.1) * 0.08, 6, dt);
      pl.vel[1] = 0; pl.onGround = true;
    } else {
      pl.swim = false;
      if (pl.pos[1] <= support + 0.02 && pl.vel[1] <= 0) {
        if (!pl.onGround && pl.vel[1] < -6) Sound.land();
        pl.pos[1] = support; pl.vel[1] = 0; pl.onGround = true;
      } else if (pl.pos[1] > support + 0.05) pl.onGround = false;
    }

    // footsteps
    if (pl.onGround && pl.speed > 0.6) {
      pl.stepT -= dt * pl.speed;
      pl.phase += dt * pl.speed * 2.4;
      if (pl.stepT <= 0) { pl.stepT = 3.4; Sound.step(pl.sprint); }
    } else pl.phase = damp(pl.phase, 0, 8, dt) ;

    // fire / melee / reload
    const wst = pl.weapons[pl.cur], w = WEAPONS[pl.cur];
    if (inp.reload && wst.mag !== undefined && wst.mag < w.mag && wst.reserve > 0 && pl.reloading <= 0) {
      pl.reloading = 1.4; Sound.ui();
    }
    if (inp.fire && pl.fireCd <= 0 && pl.reloading <= 0) {
      if (w.melee) { this._melee(); pl.fireCd = w.rate; }
      else if (wst.mag > 0) {
        wst.mag--;
        pl.fireCd = w.rate;
        const fwd = G.aimDir();
        const mp = this._muzzlePos();
        this.fireHitscan(mp[0], mp[1], mp[2], fwd[0], fwd[1], fwd[2], pl.cur, true, null);
        Sound.shot(pl.cur);
        G.shake(w.kick * 0.06);
        this.spawnP(mp[0], mp[1], mp[2], 0, 0, 0, 0.05, 0.8, 1, 0.85, 0.4, 0.9, 'flare', 1, 0, 1, 0);
        if (wst.mag === 0 && wst.reserve > 0) pl.reloading = 1.4;
      } else if (wst.reserve > 0) { pl.reloading = 1.4; }
      else { Sound.ui(); pl.fireCd = 0.3; }
    }
    pl.aim = inp.aim;
  },

  _melee() {
    const pl = this.player;
    pl.meleeT = 0.3;
    Sound.step(true);
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    let hitAny = false;
    for (const h of this.peds) {
      if (h.dead) continue;
      const dx = h.pos[0] - pl.pos[0], dz = h.pos[2] - pl.pos[2];
      const d = Math.hypot(dx, dz);
      if (d < 2.2 && (dx * fx + dz * fz) / (d || 1) > 0.5) {
        this.damagePed(h, WEAPONS.fists.dmg, { pos: pl.pos, kind: 'player' }, true);
        h.vel ? 0 : 0;
        h.pos[0] += fx * 0.5; h.pos[2] += fz * 0.5;
        hitAny = true;
      }
    }
    const c = this.nearestCar(pl.pos, 3);
    if (c && (fx * (c.pos[0] - pl.pos[0]) + fz * (c.pos[2] - pl.pos[2])) > 0) {
      this.damageCar(c, 4, true); hitAny = true;
    }
    if (hitAny) { UI.hitmark(); Sound.hit(); }
  },

  _muzzlePos() {
    const pl = this.player;
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    return [pl.pos[0] + fx * 0.5, pl.pos[1] + 1.42, pl.pos[2] + fz * 0.5];
  },

  _drivePlayer(dt, inp) {
    const pl = this.player, c = pl.inCar;
    const t = c.t;
    const throttle = inp.moveZ; // forward = up = +1
    const steerIn = inp.moveX;
    const fwd = [-Math.sin(c.yaw), -Math.cos(c.yaw)];
    let speed = c.vel[0] * fwd[0] + c.vel[2] * fwd[1];
    const lat = c.vel[0] * -fwd[1] + c.vel[2] * fwd[0];

    // engine
    const handbrake = inp.jump;
    if (throttle > 0.05) speed += t.accel * throttle * dt * (speed < 0 ? 2.2 : 1);
    else if (throttle < -0.05) speed += t.accel * throttle * dt * (speed > 0 ? 2.0 : 0.55);
    else speed *= (1 - 0.5 * dt);
    if (handbrake) speed *= (1 - 2.4 * dt);
    speed = clamp(speed, -t.max * 0.4, t.max);
    c.brake = (throttle < -0.05 && speed > 1) || handbrake;

    // steering
    const sf = clamp(Math.abs(speed) / 8, 0, 1) * (speed < 0 ? -1 : 1);
    c.steer = damp(c.steer, steerIn * 0.55, 10, dt);
    c.yaw -= c.steer * sf * dt * (2.6 - clamp(Math.abs(speed) / t.max, 0, 1) * 1.1);

    // grip: rebuild velocity from fwd speed + damped lateral
    const grip = handbrake ? 1.2 : 6.5;
    const newLat = lat * Math.max(0, 1 - grip * dt);
    c.vel[0] = fwd[0] * speed + -fwd[1] * newLat;
    c.vel[2] = fwd[1] * speed + fwd[0] * newLat;

    this._carPhysics(c, dt, true);
    c.wheelRoll += speed * dt * 2.2;

    this.stats.dist += Math.abs(speed) * dt;
    this.stats.topSpeed = Math.max(this.stats.topSpeed, Math.abs(speed));
    Sound.engineUpdate(speed, throttle, true);

    // drive-by
    if (inp.fire && pl.fireCd <= 0 && pl.reloading <= 0) {
      const wst = pl.weapons[pl.cur], w = WEAPONS[pl.cur];
      if (!w.melee && wst.mag > 0) {
        wst.mag--; pl.fireCd = Math.max(w.rate, 0.16);
        const fwd2 = G.aimDir();
        this.fireHitscan(pl.pos[0], pl.pos[1] + 1.3, pl.pos[2], fwd2[0], fwd2[1], fwd2[2], pl.cur, true, null);
        Sound.shot(pl.cur);
        if (wst.mag === 0 && wst.reserve > 0) pl.reloading = 1.4;
      }
    }
    if (inp.horn) Sound.horn();
    // run over peds
    const sp = Math.hypot(c.vel[0], c.vel[2]);
    if (sp > 5) {
      for (const h of this.peds) {
        if (h.dead) continue;
        if (V.distXZ(h.pos, c.pos) < 2.4) {
          this.damagePed(h, sp * 12, null, true);
          h.pos[0] += c.vel[0] * 0.25; h.pos[2] += c.vel[2] * 0.25;
          Sound.crash(sp);
        }
      }
    }
  },

  _carPhysics(c, dt, isPlayer) {
    // integrate + collide as circle
    const n = V.make(), nn = V.make();
    const nx = c.pos[0] + c.vel[0] * dt, nz = c.pos[2] + c.vel[2] * dt;
    const before = Math.hypot(c.vel[0], c.vel[2]);
    const hit = City.resolveCircle(nx, nz, 1.7, n, nn);
    c.pos[0] = n[0]; c.pos[2] = n[1];
    if (hit) {
      const impact = before;
      if (impact > 6) {
        Sound.crash(impact);
        this.damageCar(c, impact * (isPlayer ? 1.4 : 2.5), isPlayer);
        if (isPlayer) G.shake(clamp(impact * 0.03, 0.1, 0.5));
        this.burst([c.pos[0], 0.7, c.pos[2]], 4, { r: 1, g: 0.9, b: 0.5, cell: 'spark', size: 0.12, life: 0.3, sp: 4 });
      }
      // bounce: reflect velocity along normal
      const nxn = nn[0], nzn = nn[1];
      const l = Math.hypot(nxn, nzn) || 1;
      const dot = (c.vel[0] * nxn + c.vel[2] * nzn) / l;
      c.vel[0] -= 1.6 * dot * nxn / l;
      c.vel[2] -= 1.6 * dot * nzn / l;
      c.vel[0] *= 0.55; c.vel[2] *= 0.55;
      if (c.driver === 'npc' && c.mode === 'traffic') { this._trafficToPhys(c); }
    }
    // car-vs-car push
    for (const o of this.cars) {
      if (o === c) continue;
      const dx = o.pos[0] - c.pos[0], dz = o.pos[2] - c.pos[2];
      const d2 = dx * dx + dz * dz;
      const rr = 2.6;
      if (d2 < rr * rr && d2 > 0.001) {
        const d = Math.sqrt(d2);
        const push = (rr - d) / 2;
        const ux = dx / d, uz = dz / d;
        c.pos[0] -= ux * push; c.pos[2] -= uz * push;
        o.pos[0] += ux * push; o.pos[2] += uz * push;
        const rel = Math.abs((c.vel[0] - o.vel[0]) * ux + (c.vel[2] - o.vel[2]) * uz);
        if (rel > 7) {
          Sound.crash(rel);
          this.damageCar(o, rel * 1.2, c.driver === 'player');
          this.damageCar(c, rel * 0.8, false);
          if (c.driver === 'player') G.shake(0.2);
          if (o.driver === 'npc') this._trafficToPhys(o);
          o.vel[0] += ux * rel * 0.4; o.vel[2] += uz * rel * 0.4;
          c.vel[0] *= 0.7; c.vel[2] *= 0.7;
        }
      }
    }
    // water check
    if (City.isWater(c.pos[0], c.pos[2])) {
      Sound.splash();
      this.damageCar(c, 999, false);
    }
  },

  _trafficToPhys(c) {
    c.mode = 'phys';
    c.driver = null;
    // panicking driver
    const d = this.spawnPed(c.pos[0] + 2, c.pos[2], 'ped');
    d.state = 'flee'; d.panicT = 7; d.fleeFrom = [c.pos[0], c.pos[2]];
  },

  /* ================= pedestrians ================= */
  _peds(dt) {
    const pl = this.player;
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const h = this.peds[i];
      h.flinch -= dt; h.gesture -= dt;
      if (h.dead) {
        h.deadT += dt;
        if (h.deadT > 8 && V.distXZ(h.pos, pl.pos) > 30) { this.peds.splice(i, 1); }
        continue;
      }
      const dToP = V.distXZ(h.pos, pl.pos);

      switch (h.state) {
        case 'walk': {
          h.stateT -= dt;
          const spd = 1.5 + (h.id % 5) * 0.12;
          // waypoint follow: sidewalk-ish wander
          if (h.stateT <= 0 || !h.wp) {
            const w = {};
            City.randomSidewalkPos(w);
            h.wp = [w.x, w.z];
            h.stateT = rand(8, 16);
          }
          const dx = h.wp[0] - h.pos[0], dz = h.wp[1] - h.pos[2];
          const d = Math.hypot(dx, dz);
          if (d < 1.5) { h.state = 'idle'; h.stateT = rand(1.5, 5); break; }
          const ty = Math.atan2(-dx, -dz);
          h.yaw = angLerp(h.yaw, ty, 1 - Math.exp(-6 * dt));
          h.vel[0] = damp(h.vel[0], -Math.sin(h.yaw) * spd, 6, dt);
          h.vel[2] = damp(h.vel[2], -Math.cos(h.yaw) * spd, 6, dt);
          h.speed = spd;
          break;
        }
        case 'idle': {
          h.vel[0] = damp(h.vel[0], 0, 8, dt); h.vel[2] = damp(h.vel[2], 0, 8, dt);
          h.speed = 0;
          h.stateT -= dt;
          if (h.chatWith && !h.chatWith.dead) {
            h.yaw = angLerp(h.yaw, Math.atan2(-(h.chatWith.pos[0] - h.pos[0]), -(h.chatWith.pos[2] - h.pos[2])), 1 - Math.exp(-4 * dt));
            if (h.gesture <= 0) { h.gesture = rand(2, 6); }
          } else if (h.stateT <= 0) {
            // maybe chat with nearby idle ped
            let partner = null;
            for (const o of this.peds) {
              if (o !== h && !o.dead && o.state === 'idle' && !o.chatWith && V.distXZ(o.pos, h.pos) < 4) { partner = o; break; }
            }
            if (partner && Math.random() < 0.5) { h.chatWith = partner; partner.chatWith = h; h.stateT = rand(6, 14); partner.stateT = h.stateT; }
            else { h.state = 'walk'; h.stateT = rand(8, 16); h.wp = null; }
          }
          break;
        }
        case 'flee': {
          h.panicT -= dt;
          const src = h.fleeFrom || [pl.pos[0], pl.pos[2]];
          const dx = h.pos[0] - src[0], dz = h.pos[2] - src[2];
          const d = Math.hypot(dx, dz) || 1;
          h.yaw = angLerp(h.yaw, Math.atan2(-dx / d, -dz / d), 1 - Math.exp(-8 * dt));
          const spd = 5.2;
          h.vel[0] = damp(h.vel[0], -Math.sin(h.yaw) * spd, 8, dt);
          h.vel[2] = damp(h.vel[2], -Math.cos(h.yaw) * spd, 8, dt);
          h.speed = spd;
          if (h.panicT <= 0) { h.state = 'walk'; h.wp = null; h.stateT = 0; }
          break;
        }
        case 'attack': {
          const tgt = h.target || pl;
          const dx = tgt.pos[0] - h.pos[0], dz = tgt.pos[2] - h.pos[2];
          const d = Math.hypot(dx, dz);
          h.yaw = angLerp(h.yaw, Math.atan2(-dx, -dz), 1 - Math.exp(-8 * dt));
          if (h.kind === 'cop' || h.kind === 'gang' || h.kind === 'boss') {
            const want = h.kind === 'boss' ? 10 : 13;
            if (d > want) {
              h.vel[0] = damp(h.vel[0], dx / d * 4.6, 6, dt);
              h.vel[2] = damp(h.vel[2], dz / d * 4.6, 6, dt);
              h.speed = 4.6;
            } else {
              h.vel[0] = damp(h.vel[0], 0, 8, dt); h.vel[2] = damp(h.vel[2], 0, 8, dt);
              h.speed = 0;
            }
            h.shootT -= dt;
            if (h.shootT <= 0 && d < 42) {
              h.shootT = h.kind === 'boss' ? 0.35 : rand(0.9, 1.6);
              const oy = h.pos[1] + 1.4;
              const dist = d;
              const acc = clamp(0.14 - dist * 0.002, 0.03, 0.14) * (h.kind === 'boss' ? 0.6 : 1);
              const tx = tgt.pos[0] - h.pos[0], ty = (tgt.pos[1] + 1.2) - oy, tz = tgt.pos[2] - h.pos[2];
              const l = Math.hypot(tx, ty, tz) || 1;
              this.fireHitscan(h.pos[0], oy, h.pos[2], tx / l + (Math.random() - .5) * acc * 2, ty / l + (Math.random() - .5) * acc * 2, tz / l + (Math.random() - .5) * acc * 2, 'pistol', false, h);
              const dp = V.dist(this.pos ? h.pos : h.pos, pl.pos);
              Sound.shot(dp > 40 ? 'far' : 'pistol');
              this.spawnP(h.pos[0] - Math.sin(h.yaw) * 0.5, oy, h.pos[2] - Math.cos(h.yaw) * 0.5, 0, 0, 0, 0.05, 0.6, 1, 0.85, 0.4, 0.9, 'flare', 1, 0, 1, 0);
            }
          }
          // lose interest
          if (h.kind === 'gang' && d > 60) { h.state = 'walk'; }
          break;
        }
      }

      // integrate + collide
      if (h.speed > 0.01 || Math.abs(h.vel[0]) > 0.01) {
        const n = V.make(), nn = V.make();
        const hit = City.resolveCircle(h.pos[0] + h.vel[0] * dt, h.pos[2] + h.vel[2] * dt, 0.4, n, nn);
        h.pos[0] = n[0]; h.pos[2] = n[1];
        if (hit && (h.state === 'walk' || h.state === 'flee')) { h.stateT = 0; h.wp = null; }
        h.phase += dt * h.speed * 2.2;
      }
    }
  },

  /* ================= cars ================= */
  _cars(dt) {
    const pl = this.player;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.mode === 'wreck') {
        c.boomT += dt;
        if (c.burning && Math.random() < 0.4) {
          this.spawnP(c.pos[0] + rand(-0.8, 0.8), 1.2, c.pos[2] + rand(-0.8, 0.8), rand(-0.3, 0.3), rand(1, 2.2), rand(-0.3, 0.3), 1.2, rand(0.8, 1.6), 0.1, 0.1, 0.1, 0.4, 'smoke', 0, 1.5, 0.98, 1.8);
          if (c.boomT < 2 && Math.random() < 0.5) this.spawnP(c.pos[0], 0.9, c.pos[2], rand(-0.5, .5), rand(1, 3), rand(-0.5, .5), 0.4, rand(0.5, 1), 1, rand(0.3, 0.6), 0.1, 0.9, 'glow', 1, 0, 1, 0);
        }
        if (c.boomT > 22 && V.distXZ(c.pos, pl.pos) > 45) this.cars.splice(i, 1);
        continue;
      }
      if (c.mode === 'traffic') {
        this._trafficAI(c, dt);
      } else if (c.driver === 'cop') {
        this._copCarAI(c, dt);
      } else if (c.driver === null && c.mode === 'phys') {
        // free-rolling: friction
        const f = Math.exp(-1.2 * dt);
        c.vel[0] *= f; c.vel[2] *= f;
        this._carPhysics(c, dt, false);
      } else if (c.mode === 'phys' && c.driver !== 'player') {
        this._carPhysics(c, dt, false);
      }
      // honk flavor
      c.honkT -= dt;
      if (c.honkT <= 0) { c.honkT = rand(8, 30); if (V.distXZ(c.pos, pl.pos) < 45 && Math.random() < 0.3) Sound.horn(); }
    }
  },

  _trafficAI(c, dt) {
    const ai = c.ai;
    const pl = this.player;
    // desired speed
    let want = ai.speed;
    // red lights: near intersection
    const line = ai.axis === 0 ? c.pos[2] : c.pos[0];
    const crossLine = ai.axis === 0 ? c.pos[0] : c.pos[2];
    const toCenter = -ai.dir * crossLine; // distance sign to next boundary
    const m = ((crossLine + City.HALF) % City.CELL + City.CELL) % City.CELL;
    const distToBoundary = ai.dir > 0 ? (City.CELL - m) % City.CELL : m;
    const green = ai.axis === 0 ? !City.tlGreenNS(G.worldTime()) : City.tlGreenNS(G.worldTime());
    if (!green && distToBoundary < 10 && distToBoundary > 3.5) want = 0;
    // obstacle ahead
    const fx = ai.axis === 0 ? ai.dir : 0, fz = ai.axis === 1 ? ai.dir : 0;
    for (const o of this.cars) {
      if (o === c) continue;
      const dx = o.pos[0] - c.pos[0], dz = o.pos[2] - c.pos[2];
      const ahead = dx * fx + dz * fz;
      const side = Math.abs(dx * fz - dz * fx);
      if (ahead > 0 && ahead < 9 && side < 2.2) { want = Math.min(want, Math.max(0, ahead - 4) * 1.4); }
    }
    if (!pl.inCar) {
      const dx = pl.pos[0] - c.pos[0], dz = pl.pos[2] - c.pos[2];
      const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (ahead > 0 && ahead < 9 && side < 2.4) want = 0;
    }
    const curSpeed = (ai.axis === 0 ? c.vel[0] : c.vel[2]) * ai.dir;
    const newSpeed = damp(curSpeed, want, want > curSpeed ? 1.6 : 6, dt);
    c.brake = want < curSpeed - 1;
    const vx = ai.axis === 0 ? ai.dir * newSpeed : 0;
    const vz = ai.axis === 1 ? ai.dir * newSpeed : 0;
    c.vel[0] = vx; c.vel[2] = vz;
    c.yaw = ai.axis === 0 ? (ai.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (ai.dir > 0 ? Math.PI : 0);
    c.wheelRoll += newSpeed * dt * 2.2;

    // move along lane
    const n = V.make(), nn = V.make();
    let nx = c.pos[0] + vx * dt, nz = c.pos[2] + vz * dt;
    // hold lane
    const laneTarget = ai.line + 3.5 * ai.dir * (ai.axis === 0 ? 1 : -1);
    if (ai.axis === 0) nz = damp(nz, laneTarget, 4, dt); else nx = damp(nx, laneTarget, 4, dt);
    // world edge turn-around
    if (Math.abs(nx) > City.HALF - 6 || Math.abs(nz) > City.HALF - 6) { ai.dir *= -1; ai.line = -ai.line; return; }
    // intersection turn choice
    const m2 = ((ai.axis === 0 ? nx : nz) + City.HALF) % City.CELL;
    const atBoundary = ai.dir > 0 ? m2 < 0.9 : m2 > City.CELL - 0.9;
    if (atBoundary && Math.random() < 0.25) {
      // turn: swap axis
      const newDir = Math.random() < 0.5 ? 1 : -1;
      ai.axis = 1 - ai.axis;
      ai.dir = newDir;
      ai.line = (ai.axis === 0 ? c.pos[2] : c.pos[0]);
      // snap onto the boundary road line
      const snapped = Math.round(((ai.axis === 0 ? c.pos[2] : c.pos[0]) + City.HALF) / City.CELL) * City.CELL - City.HALF;
      ai.line = snapped;
      if (ai.axis === 0) { c.pos[0] = ((Math.round((c.pos[0] + City.HALF) / City.CELL) * City.CELL) - City.HALF) + 3.5 * newDir; }
      else { c.pos[2] = ((Math.round((c.pos[2] + City.HALF) / City.CELL) * City.CELL) - City.HALF) - 3.5 * newDir; }
    }
    c.pos[0] = nx; c.pos[2] = nz;
    // despawn far
    if (V.distXZ(c.pos, pl.pos) > 170) {
      this.cars.splice(this.cars.indexOf(c), 1);
    }
  },

  _copCarAI(c, dt) {
    const pl = this.player;
    const tx = pl.inCar ? pl.inCar.pos[0] : pl.pos[0];
    const tz = pl.inCar ? pl.inCar.pos[2] : pl.pos[2];
    const dx = tx - c.pos[0], dz = tz - c.pos[2];
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(-dx, -dz);
    c.yaw += clamp(angDiff(c.yaw, want), -1, 1) * dt * 2.2;
    const fwd = [-Math.sin(c.yaw), -Math.cos(c.yaw)];
    const align = fwd[0] * dx / (d || 1) + fwd[1] * dz / (d || 1);
    let target = c.t.max * clamp(align, 0.2, 1) * clamp(d / 30, 0.3, 1);
    if (d < 12) target = Math.min(target, 6);
    const cur = c.vel[0] * fwd[0] + c.vel[2] * fwd[1];
    const ns = damp(cur, target, 1.8, dt);
    c.vel[0] = fwd[0] * ns; c.vel[2] = fwd[1] * ns;
    c.wheelRoll += ns * dt * 2.2;
    this._carPhysics(c, dt, false);
    // deploy foot cops
    if (d < 14 && Math.hypot(c.vel[0], c.vel[2]) < 5 && !c.deployed) {
      c.deployed = true;
      for (let k = 0; k < 2; k++) {
        const cop = this.spawnPed(c.pos[0] + rand(-2, 2), c.pos[2] + rand(-2, 2), 'cop');
        cop.state = 'attack'; cop.target = pl;
      }
    }
    if (this.wanted.stars === 0) { c.driver = null; c.mode = 'parked'; c.siren = 0; }
  },

  /* ================= wanted / police ================= */
  _wanted(dt) {
    const w = this.wanted, pl = this.player;
    if (w.stars === 0) { Sound.sirenUpdate(0); return; }
    // decay heat when unseen
    let seen = false;
    for (const h of this.peds) {
      if (h.kind === 'cop' && !h.dead && V.distXZ(h.pos, pl.pos) < 40) {
        const dx = pl.pos[0] - h.pos[0], dz = pl.pos[2] - h.pos[2];
        const d = Math.hypot(dx, dz);
        const wallT = City.rayColliders(h.pos[0], h.pos[1] + 1.6, h.pos[2], dx / d, 0, dz / d, d);
        if (wallT < 0 || wallT > d - 1) { seen = true; break; }
      }
    }
    for (const c of this.cars) {
      if (c.driver === 'cop' && V.distXZ(c.pos, pl.pos) < 55) { seen = true; break; }
    }
    if (seen) w.evadeT = 0;
    else {
      w.evadeT += dt;
      const need = 10 + w.stars * 4;
      if (w.evadeT > need) {
        w.heat = Math.max(0, w.heat - dt * 0.35);
        if (w.heat < w.stars - 1) { w.stars = Math.max(0, Math.ceil(w.heat)); UI.onWanted(w.stars); }
        if (w.heat <= 0) { this.clearWanted(); UI.toast('WANTED LEVEL CLEARED'); Sound.jingle(false); }
      }
    }
    // spawn police
    const copFoots = this.peds.filter(h => h.kind === 'cop' && !h.dead).length;
    const copCars = this.cars.filter(cc => cc.driver === 'cop').length;
    if (copFoots < w.stars * 2 - 1 && Math.random() < dt * 0.8) this.spawnCopFoot();
    if (w.stars >= 2 && copCars < Math.min(w.stars - 1, 3) && Math.random() < dt * 0.5) this.spawnCopCar();
    Sound.sirenUpdate(copCars > 0 ? clamp(1 - V.distXZ(pl.pos, (this.cars.find(cc => cc.driver === 'cop') || { pos: pl.pos }).pos) / 80, 0.1, 1) : 0);

    // busted check
    if (!pl.inCar && !pl.dead) {
      let close = 0;
      for (const h of this.peds) {
        if (h.kind === 'cop' && !h.dead && V.distXZ(h.pos, pl.pos) < 2.6) close++;
      }
      if (close >= 1 && pl.speed < 1.2) {
        pl.bustT += dt;
        if (pl.bustT > 1.6) { pl.dead = 1; G.onPlayerDeath('BUSTED', 'the simulation rebrands you'); }
      } else pl.bustT = Math.max(0, pl.bustT - dt * 2);
    }
  },

  /* ================= population (life sim) ================= */
  _population(dt) {
    const dens = this.density();
    const pl = this.player;
    const wantPeds = Math.floor(90 * dens * (G.perfLevel || 1));
    const wantCars = Math.floor(34 * dens * (G.perfLevel || 1));
    let spawns = 0;
    let tries = 0;
    // spawn just outside view (70m) but inside the despawn radius (140m) so peds don't pop in or insta-despawn
    while (this._pedCount() < wantPeds && spawns < 2 && tries < 8) {
      tries++;
      const w = {};
      City.randomSidewalkPos(w);
      const d = V.distXZ(pl.pos, [w.x, 0, w.z]);
      if (d > 70 && d < 140) { this.spawnPed(w.x, w.z, 'ped'); spawns++; }
    }
    let cspawns = 0;
    while (this._carCount() < wantCars && cspawns < 2) {
      this.spawnTraffic(); cspawns++;
      if (cspawns > 4) break;
    }
    // despawn far peds
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const h = this.peds[i];
      if (h.kind === 'boss') continue;
      const d = V.distXZ(h.pos, pl.pos);
      if ((h.dead && h.deadT > 8) || (d > 150 && h.kind !== 'cop')) this.peds.splice(i, 1);
      else if (h.kind === 'cop' && d > 150 && this.wanted.stars === 0) this.peds.splice(i, 1);
    }
    if (this.cars.length > 80) {
      for (let i = this.cars.length - 1; i >= 0 && this.cars.length > 70; i--) {
        const c = this.cars[i];
        if (c.driver !== 'player' && c.mode === 'traffic' && V.distXZ(c.pos, pl.pos) > 150) this.cars.splice(i, 1);
      }
    }
  },

  /* ================= particles / tracers / pickups ================= */
  _particles(dt) {
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.t += dt;
      if (p.t >= p.life) { p.alive = false; continue; }
      p.vy += p.grav * dt;
      const dr = Math.pow(p.drag, dt * 60);
      p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && p.grav < 0) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
    }
  },
  _tracers(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].t += dt;
      if (this.tracers[i].t > this.tracers[i].life) this.tracers.splice(i, 1);
    }
  },
  _pickups(dt) {
    const pl = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.t += dt;
      if (V.distXZ(pk, pl.pos) < (pl.inCar ? 3.4 : 1.7)) {
        this._collect(pk);
        this.pickups.splice(i, 1);
      }
    }
    // shards
    if (City.shards) {
      for (const s of City.shards) {
        if (s.taken) continue;
        if (V.distXZ(s, pl.pos) < 1.8) {
          s.taken = true;
          G.onShard();
        }
      }
    }
  },
  _collect(pk) {
    const pl = this.player;
    switch (pk.kind) {
      case 'cash': pl.cash += pk.val; Sound.cash(); UI.toast(`+${fmt$(pk.val)}`, 'gold'); break;
      case 'health': pl.hp = Math.min(100, pl.hp + 50); Sound.pickup(); UI.toast('HEALTH +50'); break;
      case 'armor': pl.armor = Math.min(100, pl.armor + 50); Sound.pickup(); UI.toast('ARMOR +50'); break;
    }
  },

  _inspect() {
    const pl = this.player;
    this.inspect = null;
    if (!pl.aim || pl.inCar) return;
    const fwd = G.aimDir();
    const o = [pl.pos[0], pl.pos[1] + 1.5, pl.pos[2]];
    let bestT = 40, best = null;
    for (const h of this.peds) {
      if (h.dead) continue;
      const t = raySphere(o[0], o[1], o[2], fwd[0], fwd[1], fwd[2], h.pos[0], h.pos[1] + 1, h.pos[2], 0.7, bestT);
      if (t > 0) { bestT = t; best = h; }
    }
    this.inspect = best;
  },

  _weather(dt) {
    const w = this.weather;
    w.timer -= dt;
    if (w.timer <= 0) {
      w.target = Math.random() < 0.3 ? 1 : 0;
      w.timer = rand(100, 240);
      if (w.target) UI.toast('RAIN INCOMING');
    }
    w.rain = damp(w.rain, w.target, 0.4, dt);
    Sound.rainSet(w.rain > 0.15, w.rain);
    if (w.rain > 0.1) {
      const pl = this.player;
      for (const d of this.weather.drops) {
        d.y -= d.v * dt;
        if (d.y < 0) {
          d.x = pl.pos[0] + rand(-28, 28); d.z = pl.pos[2] + rand(-28, 28);
          d.y = rand(16, 30); d.v = rand(26, 34);
        }
      }
    }
  },

  /* ================= DRAW ================= */
  draw() {
    const env = Renderer.env;
    this._drawHumans(env);
    this._drawCars(env);
    this._drawParticles(env);
    this._drawPickups(env);
    this._drawTracers(env);
    this._drawWeather(env);
  },

  _drawHumans(env) {
    const night = env.night;
    // player
    const pl = this.player;
    if (!pl.inCar && !pl.dead) this._humanDraw(pl, pl, 0);
    for (const h of this.peds) {
      if (h.dead && h.deadT > 8) continue;
      const d = V.distXZ(h.pos, pl.pos);
      if (d > 150) continue;
      // blob shadow
      Renderer.quad('dark', h.pos[0], 0.02, h.pos[2], h.yaw, -Math.PI / 2, 0, 1.15, 1.15, 1, 0, 0, 0, 0.32 * (1 - (h.dead ? Math.min(1, h.deadT / 8) : 0)), null);
      this._humanDraw(h, pl, d);
    }
    if (!pl.inCar && !pl.dead) {
      Renderer.quad('dark', pl.pos[0], 0.021, pl.pos[2], pl.yaw, -Math.PI / 2, 0, 1.2, 1.2, 1, 0, 0, 0, 0.34, null);
    }
  },

  _humanDraw(h, ref, dist) {
    const L = h.look, s = h.scale;
    const night = Renderer.env.night;
    const pos = h.pos;
    let yaw = h.yaw, phase = h.phase;
    const moving = h.speed > 0.3;
    const run = h.speed > 4.2;
    const amp = moving ? (run ? 0.85 : 0.55) : 0.05;
    const ph = phase;
    const dead = h.dead;
    const t = Renderer ? post_time : 0;

    // death: fall over
    let bodyPitch = 0, bodyY = 0, bodyRoll = 0;
    if (dead) {
      const k = Math.min(1, h.deadT / 0.4);
      bodyPitch = -k * Math.PI / 2 * 0.94;
      bodyY = -k * 0.1;
    }
    const flinchR = h.flinch > 0 ? 0.25 : 0;
    const lean = moving ? (run ? 0.14 : 0.06) : 0;
    const breathe = (!moving && !dead) ? Math.sin(t * 1.7 + h.id) * 0.02 : 0;
    const bodyYaw = yaw;

    // leg angles
    let thighL = Math.sin(ph) * amp, thighR = Math.sin(ph + Math.PI) * amp;
    let shinL = Math.max(0, Math.sin(ph - 1.2)) * amp * 1.3, shinR = Math.max(0, Math.sin(ph + Math.PI - 1.2)) * amp * 1.3;
    if (dead) { thighL = 0.3; thighR = -0.2; shinL = 0.5; shinR = 0.4; }
    // arm angles
    const armed = h.gun && (h.state === 'attack' || (h === this.player && (h.aim || h.fireCd > -0.4 && this.player.cur !== 'fists')));
    const isPlayerAiming = h === this.player && ((h.aim || (h.fireCd > -0.35 && h.cur !== 'fists')) && !h.inCar);
    let armL = Math.sin(ph + Math.PI) * amp * 0.8, armR = Math.sin(ph) * amp * 0.8;
    let foreL = -0.25 - Math.max(0, Math.sin(ph + Math.PI)) * 0.3, foreR = -0.25 - Math.max(0, Math.sin(ph)) * 0.3;
    let armLPitchExtra = 0;
    if (armed || isPlayerAiming) {
      // aim pose: both arms forward
      const aimPitch = h === this.player ? clamp(h.pitch, -1, 1) : 0;
      armR = -Math.PI / 2 + aimPitch * 0.9 + 0.1;
      foreR = -0.08;
      armL = -Math.PI / 2 + aimPitch * 0.9;
      foreL = -0.5; // support hand
      armLPitchExtra = 0.35;
    } else if (dead) { armL = 0.4; armR = -0.6; foreL = -0.3; foreR = -0.9; }
    else if (h.gesture > 0 && h.state === 'idle') { armR = -2.4 + Math.sin(t * 5) * 0.15; foreR = -0.5; }
    const meleeK = h === this.player && h.meleeT > 0 ? h.meleeT / 0.3 : 0;
    if (meleeK > 0) { armR = -1.4 - Math.sin(meleeK * Math.PI) * 1.6; foreR = -0.2; }

    const bob = moving ? Math.abs(Math.sin(ph)) * (run ? 0.07 : 0.045) : 0;
    const sway = moving ? Math.sin(ph) * (run ? 0.08 : 0.04) : 0;
    const rootY = pos[1] + bodyY + bob * s;

    // LOD parts
    const full = dist < 70;
    const mid = dist < 120;

    // --- helper: draw part
    const drawPart = (lx, ly, lz, rx, cx, cy, cz, sx, sy, sz, r, g, b, e, tp) => {
      // world offset = Ry(bodyYaw) * (pivot + Rx(rx) * center)
      const c = Math.cos(bodyYaw), sn = Math.sin(bodyYaw);
      const cr = Math.cos(rx), sr = Math.sin(rx);
      // rotate center by rx around X
      const cxr = cx, cyr = cy * cr - cz * sr, czr = cy * sr + cz * cr;
      const px = lx + cxr, py = ly + cyr, pz = lz + czr;
      // rotate by yaw
      const wx = px * c + pz * sn, wz = -px * sn + pz * c;
      Renderer.box(pos[0] + wx, rootY + py, pos[2] + wz, bodyYaw, rx, 0, sx, sy, sz, r, g, b, e, 0, 0, 1, null, tp ?? 1);
    };

    // legs (pivot at hips)
    const hipY = 0.92 * s;
    drawPart(-0.10 * s, hipY, 0, thighL, 0, -0.21 * s, 0, 0.145 * s, 0.44 * s, 0.155 * s, L.pants[0], L.pants[1], L.pants[2], 0, 0.8); // thigh L
    drawPart(0.10 * s, hipY, 0, thighR, 0, -0.21 * s, 0, 0.145 * s, 0.44 * s, 0.155 * s, L.pants[0], L.pants[1], L.pants[2], 0, 0.8);
    // shins
    drawPart(-0.10 * s, hipY, 0, thighL + shinL, 0, -0.62 * s, 0, 0.125 * s, 0.42 * s, 0.135 * s, L.pants[0] * 0.85, L.pants[1] * 0.85, L.pants[2] * 0.85, 0, 0.82);
    drawPart(0.10 * s, hipY, 0, thighR + shinR, 0, -0.62 * s, 0, 0.125 * s, 0.42 * s, 0.135 * s, L.pants[0] * 0.85, L.pants[1] * 0.85, L.pants[2] * 0.85, 0, 0.82);
    if (full && !dead) {
      // shoes
      drawPart(-0.10 * s, hipY, 0, thighL + shinL, 0, -0.85 * s, -0.035 * s, 0.13 * s, 0.09 * s, 0.24 * s, 0.09, 0.09, 0.1, 0, 1);
      drawPart(0.10 * s, hipY, 0, thighR + shinR, 0, -0.85 * s, -0.035 * s, 0.13 * s, 0.09 * s, 0.24 * s, 0.09, 0.09, 0.1, 0, 1);
    }

    // pelvis
    drawPart(0, 0.98 * s + bob * 0, 0, sway * 0.3, 0, 0, 0, 0.31 * s, 0.22 * s, 0.20 * s, L.pants[0], L.pants[1], L.pants[2], 0, 1);
    // torso (pivot chest lean)
    const torsoLean = lean + flinchR + breathe;
    drawPart(0, 1.08 * s, 0, torsoLean, 0, 0.30 * s, 0, 0.37 * s, 0.55 * s, 0.235 * s, L.shirt[0], L.shirt[1], L.shirt[2], 0, 1.12);
    if (L.trim) { // neon jacket trim (player/boss)
      drawPart(0, 1.08 * s, 0, torsoLean, 0, 0.52 * s, -0.115 * s, 0.30 * s, 0.045 * s, 0.02 * s, L.trim[0], L.trim[1], L.trim[2], 1.6, 1);
    }
    // head (look-at)
    let headYaw = 0, headPitch = -torsoLean * 0.5;
    if (h.chatWith && !h.chatWith.dead) {
      headYaw = clamp(angDiff(bodyYaw, Math.atan2(-(h.chatWith.pos[0] - pos[0]), -(h.chatWith.pos[2] - pos[2]))), -1, 1);
    } else if (h === this.player) {
      headYaw = 0; headPitch = clamp(h.pitch * 0.7, -0.6, 0.6);
    } else if (!dead) {
      headYaw = Math.sin(t * 0.6 + h.id * 2.7) * 0.35;
    }
    const neckY = 1.62 * s;
    // head drawn with combined yaw: approximate by adding headYaw to part yaw — drawPart doesn't support per-part yaw, so special-case:
    {
      const c = Math.cos(bodyYaw + headYaw), sn = Math.sin(bodyYaw + headYaw);
      const hy = rootY + neckY + 0.13 * s;
      const wob = dead ? 0.1 : 0;
      Renderer.box(pos[0] + 0, hy, pos[2] + 0, bodyYaw + headYaw, headPitch, wob, 0.235 * s, 0.27 * s, 0.245 * s, L.skin[0], L.skin[1], L.skin[2], 0, 0, 0, 1, null, 0.94);
      if (full) {
        if (L.cap) {
          Renderer.box(pos[0], hy + 0.16 * s, pos[2], bodyYaw + headYaw, headPitch, 0, 0.26 * s, 0.09 * s, 0.27 * s, L.cap[0], L.cap[1], L.cap[2], 0.2, 0, 0, 1, null, 1);
          Renderer.box(pos[0] - Math.sin(bodyYaw + headYaw) * 0.13 * s, hy + 0.13 * s, pos[2] - Math.cos(bodyYaw + headYaw) * 0.13 * s, bodyYaw + headYaw, headPitch, 0, 0.24 * s, 0.03 * s, 0.10 * s, L.cap[0], L.cap[1], L.cap[2], 0.2, 0, 0, 1, null, 1);
        } else {
          Renderer.box(pos[0], hy + 0.15 * s, pos[2], bodyYaw + headYaw, headPitch, 0, 0.26 * s, 0.10 * s, 0.26 * s, L.hair[0], L.hair[1], L.hair[2], 0, 0, 0, 1, null, 1.08);
        }
        // eyes
        if (L.trim || dist < 30) {
          const ex = pos[0] - Math.sin(bodyYaw + headYaw) * 0.12 * s;
          const ez = pos[2] - Math.cos(bodyYaw + headYaw) * 0.12 * s;
          const ec = (h === this.player || h.kind === 'boss') ? L.trim || [0.16, 0.95, 1] : [0.75, 0.85, 0.95];
          const ey = hy + 0.02 * s;
          const rgtX = Math.cos(bodyYaw + headYaw) * 0.052 * s, rgtZ = -Math.sin(bodyYaw + headYaw) * 0.052 * s;
          Renderer.box(ex + rgtX, ey, ez + rgtZ, bodyYaw + headYaw, headPitch, 0, 0.045 * s, 0.02 * s, 0.02 * s, ec[0], ec[1], ec[2], 1.4, 0, 0, 1, null, 1);
          Renderer.box(ex - rgtX, ey, ez - rgtZ, bodyYaw + headYaw, headPitch, 0, 0.045 * s, 0.02 * s, 0.02 * s, ec[0], ec[1], ec[2], 1.4, 0, 0, 1, null, 1);
        }
      }
    }

    // arms
    const shY = 1.52 * s;
    drawPart(-0.245 * s, shY, 0, armL + armLPitchExtra, 0, -0.17 * s, 0, 0.105 * s, 0.36 * s, 0.115 * s, L.shirt[0], L.shirt[1], L.shirt[2], 0, 0.82);
    drawPart(0.245 * s, shY, 0, armR, 0, -0.17 * s, 0, 0.105 * s, 0.36 * s, 0.115 * s, L.shirt[0], L.shirt[1], L.shirt[2], 0, 0.82);
    drawPart(-0.245 * s, shY, 0, armL + armLPitchExtra + foreL, 0, -0.50 * s, 0, 0.088 * s, 0.32 * s, 0.095 * s, L.skin[0], L.skin[1], L.skin[2], 0, 0.85);
    drawPart(0.245 * s, shY, 0, armR + foreR, 0, -0.50 * s, 0, 0.088 * s, 0.32 * s, 0.095 * s, L.skin[0], L.skin[1], L.skin[2], 0, 0.85);
    if (full && !dead) {
      drawPart(-0.245 * s, shY, 0, armL + armLPitchExtra + foreL, 0, -0.70 * s, 0, 0.09 * s, 0.10 * s, 0.10 * s, L.skin[0], L.skin[1], L.skin[2], 0, 1);
      drawPart(0.245 * s, shY, 0, armR + foreR, 0, -0.70 * s, 0, 0.09 * s, 0.10 * s, 0.10 * s, L.skin[0], L.skin[1], L.skin[2], 0, 1);
    }

    // weapon in hand
    if (armed || isPlayerAiming) {
      const totalPitch = armR + foreR;
      const cr = Math.cos(totalPitch), sr = Math.sin(totalPitch);
      const hx = 0.245 * s, hy2 = shY, hz = 0;
      const cxr = 0, cyr = -0.82 * s * cr, czr = -0.82 * s * sr;
      const c = Math.cos(bodyYaw), sn = Math.sin(bodyYaw);
      const px = hx + cxr, py = cyr + cyr * 0 + (0) , pz2 = hz + czr;
      const gx = px * c + pz2 * sn, gz = -px * sn + pz2 * c;
      const gunKey = h === this.player ? this.player.cur : 'pistol';
      const gl = gunKey === 'shotgun' ? 0.5 : gunKey === 'smg' ? 0.38 : 0.26;
      Renderer.box(pos[0] + gx, rootY + hy2 + cyr, pos[2] + gz, bodyYaw, totalPitch, 0, 0.06 * s, 0.11 * s, gl, 0.07, 0.07, 0.08, 0, 0, 0, 1, null, 1);
    }
  },

  _drawCars(env) {
    const night = env.night;
    const pl = this.player;
    for (const c of this.cars) {
      const d = V.distXZ(c.pos, pl.pos);
      if (d > 190) continue;
      const t = c.t;
      const wreck = c.mode === 'wreck';
      const col = wreck ? [0.08, 0.08, 0.08] : c.color;
      // shadow
      Renderer.quad('dark', c.pos[0], 0.02, c.pos[2], c.yaw, -Math.PI / 2, 0, t.l * 0.62, t.w * 0.75, 1, 0, 0, 0, 0.4, null);
      // body + cabin
      Renderer.box(c.pos[0], 0.52, c.pos[2], c.yaw, 0, 0, t.w, 0.62, t.l, col[0], col[1], col[2], wreck ? 0 : 0.12, 0, 0, 1, null, 0.96);
      Renderer.box(c.pos[0], 1.06, c.pos[2], c.yaw, 0, 0, t.w * 0.86, 0.5, t.l * 0.52, col[0] * 0.9, col[1] * 0.9, col[2] * 0.95, 0.1, 0, 0, 1, null, 0.9);
      // glass (dark band)
      Renderer.box(c.pos[0], 1.12, c.pos[2], c.yaw, 0, 0, t.w * 0.87, 0.34, t.l * 0.47, 0.06, 0.08, 0.11, night * 0.25, 0, 0, 1, null, 0.88);
      if (d < 90) {
        // wheels
        const fx = [-Math.sin(c.yaw), -Math.cos(c.yaw)];
        const rx = [Math.cos(c.yaw), -Math.sin(c.yaw)];
        const steer = c.steer || 0;
        for (const [wx, wz, front] of [[-0.5, -0.32, 1], [0.5, -0.32, 1], [-0.5, 0.34, 0], [0.5, 0.34, 0]]) {
          const px = c.pos[0] + rx[0] * t.w * wx + fx[0] * t.l * wz;
          const pz = c.pos[2] + rx[1] * t.w * wx + fx[1] * t.l * wz;
          Renderer.box(px, 0.3, pz, c.yaw + (front ? steer : 0), c.wheelRoll, 0, 0.28, 0.6, 0.6, 0.05, 0.05, 0.06, 0, 0, 0, 1, null, 0.55);
        }
        // lights
        const hlx = c.pos[0] + fx[0] * t.l * 0.49, hlz = c.pos[2] + fx[1] * t.l * 0.49;
        const on = night > 0.3 || wreck === false && (c.mode !== 'parked');
        const lum = wreck ? 0 : (night > 0.3 ? 1.4 : 0.3);
        const rgt = [rx[0] * t.w * 0.34, rx[1] * t.w * 0.34];
        Renderer.box(hlx + rgt[0], 0.62, hlz + rgt[1], c.yaw, 0, 0, 0.32, 0.12, 0.06, 1, 0.97, 0.85, lum, 0, 0, 1, null, 1);
        Renderer.box(hlx - rgt[0], 0.62, hlz - rgt[1], c.yaw, 0, 0, 0.32, 0.12, 0.06, 1, 0.97, 0.85, lum, 0, 0, 1, null, 1);
        const tlx = c.pos[0] - fx[0] * t.l * 0.49, tlz = c.pos[2] - fx[1] * t.l * 0.49;
        const bl = c.brake ? 2.2 : night * 0.8;
        Renderer.box(tlx + rgt[0], 0.62, tlz + rgt[1], c.yaw, 0, 0, 0.3, 0.1, 0.06, 1, 0.1, 0.08, bl, 0, 0, 1, null, 1);
        Renderer.box(tlx - rgt[0], 0.62, tlz - rgt[1], c.yaw, 0, 0, 0.3, 0.1, 0.06, 1, 0.1, 0.08, bl, 0, 0, 1, null, 1);
      }
      // taxi sign / police lightbar
      if (c.type === 'taxi' && !wreck) {
        Renderer.box(c.pos[0], 1.42, c.pos[2], c.yaw, 0, 0, 0.7, 0.18, 0.32, 0.95, 0.78, 0.1, 0.9, 0, 0, 1, null, 1);
      }
      if (c.type === 'police' && !wreck) {
        const fl = Math.sin(post_time * 14) > 0;
        Renderer.box(c.pos[0], 1.44, c.pos[2], c.yaw, 0, 0, 0.9, 0.14, 0.34, 0.08, 0.08, 0.1, 0, 0, 0, 1, null, 1);
        const rgt = [Math.cos(c.yaw) * 0.22, -Math.sin(c.yaw) * 0.22];
        Renderer.box(c.pos[0] + rgt[0], 1.5, c.pos[2] + rgt[1], c.yaw, 0, 0, 0.36, 0.16, 0.3, 1, 0.08, 0.08, c.siren && fl ? 3 : 0.15, 0, 0, 1, null, 1);
        Renderer.box(c.pos[0] - rgt[0], 1.5, c.pos[2] - rgt[1], c.yaw, 0, 0, 0.36, 0.16, 0.3, 0.1, 0.2, 1, c.siren && !fl ? 3 : 0.15, 0, 0, 1, null, 1);
      }
      // headlight ground cones at night
      if (night > 0.35 && !wreck && (c.mode !== 'parked' || c.hp > 0)) {
        const fx = [-Math.sin(c.yaw), -Math.cos(c.yaw)];
        Renderer.quad('add', c.pos[0] + fx[0] * 6.5, 0.04, c.pos[2] + fx[1] * 6.5, c.yaw, -Math.PI / 2, 0, 11, 5.5, 1, 1, 0.95, 0.75, 0.10 * night, 'glow');
      }
      // burning smoke handled in update
    }
  },

  _drawParticles(env) {
    for (const p of this.particles) {
      if (!p.alive) continue;
      const k = 1 - p.t / p.life;
      const size = p.size * (1 + p.grow * (p.t / p.life));
      Renderer.billboard(p.blend ? 'add' : 'alpha', p.x, p.y, p.z, size, p.r, p.g, p.b, p.a * k, p.cell);
    }
  },

  _drawPickups(env) {
    const t = post_time;
    for (const pk of this.pickups) {
      const bobY = pk.y + Math.sin(t * 2.4 + pk.t) * 0.12;
      if (pk.kind === 'cash') {
        Renderer.billboard('add', pk.x, bobY, pk.z, 0.7, 0.4, 1, 0.35, 0.9, 'dollar');
      } else if (pk.kind === 'health') {
        Renderer.billboard('add', pk.x, bobY, pk.z, 0.8, 0.3, 1, 0.55, 0.9, 'cross');
      } else if (pk.kind === 'armor') {
        Renderer.billboard('add', pk.x, bobY, pk.z, 0.8, 0.35, 0.7, 1, 0.9, 'shield');
      }
      Renderer.billboard('add', pk.x, bobY, pk.z, 2.2, 0.5, 0.9, 0.6, 0.16, 'glow');
    }
    // shards
    for (const s of City.shards) {
      if (s.taken) continue;
      if (V.distXZ(s, this.player.pos) > 160) continue;
      Renderer.box(s.x, 1.1 + Math.sin(t * 2 + s.x) * 0.15, s.z, t * 1.5, 0.4, 0, 0.36, 0.5, 0.36, 0.7, 0.16, 1, 1.2, 0, 0, 1, null, 0.6);
      Renderer.billboard('add', s.x, 1.1, s.z, 2.6, 0.7, 0.16, 1, 0.22 + Math.sin(t * 3) * 0.08, 'glow');
    }
  },

  _drawTracers(env) {
    for (const tr of this.tracers) {
      const a = 1 - tr.t / tr.life;
      Renderer.line(tr.x1, tr.y1, tr.z1, tr.x2, tr.y2, tr.z2, 1, 0.85, 0.45, a * 0.85);
    }
  },

  _drawWeather(env) {
    const w = this.weather;
    if (w.rain < 0.1) return;
    const pl = this.player;
    const n = Math.floor(this.weather.drops.length * w.rain);
    for (let i = 0; i < n; i++) {
      const d = this.weather.drops[i];
      Renderer.line(d.x, d.y, d.z, d.x + 0.1, d.y + 0.55, d.z + 0.06, 0.6, 0.7, 0.9, 0.22 * w.rain);
    }
  },
};
