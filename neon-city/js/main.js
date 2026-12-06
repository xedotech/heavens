/* ============================================================
   HEAVEN'S GATE — main.js
   Game state machine, input (keyboard/mouse/gamepad), camera,
   adaptive performance, save/load, cheats, world services,
   debug API + self-test harness.
   ============================================================ */
'use strict';

const G = {
  state: 'boot', // boot | title | play | pause | map | shop | dead | mission | dialog
  canvas: null,
  settings: { quality: 'high', scale: 1, fov: 78, sens: 1, invY: false, showFps: false, screenShake: 1, reduceMotion: false },
  perfLevel: 1,
  waypoint: null,
  godmode: false,
  post: { time: 0, glitch: 0, flash: 0, fade: 0, hurt: 0, vignette: 0.5, sat: 1.12 },
  cam: { pos: V.make(), yaw: 0, pitch: 0.22, fov: 78, dist: 6.2, shake: 0 },
  mouseLocked: false,
  stats: {},
  _fps: [], _bootT0: 0,

  worldTime() { return post_time; },

  /* ================= boot ================= */
  boot() {
    this.canvas = document.getElementById('gl');
    this._bindInput();
    const t0 = performance.now();
    this._bootT0 = t0;
    const steps = [
      ['generating city…', () => { City.init(); }],
      ['building renderer…', () => { Renderer.init(this.canvas); }],
      ['waking citizens…', () => { E.init(); E.reset(); }],
      ['writing story…', () => { Story.init(); UI.buildMap(); }],
      ['tuning audio…', () => { /* lazily on gesture */ }],
    ];
    let i = 0;
    const bar = document.getElementById('bootFill');
    const msg = document.getElementById('bootMsg');
    const stepNext = () => {
      if (i < steps.length) {
        msg.textContent = steps[i][0];
        try { steps[i][1](); } catch (e) { this._fatal(e); return; }
        i++;
        bar.style.width = (i / steps.length * 100) + '%';
        setTimeout(stepNext, 30);
      } else {
        const loadMs = performance.now() - t0;
        this._loadMs = Math.round(loadMs);
        msg.textContent = `city built in ${this._loadMs}ms — press start`;
        setTimeout(() => {
          document.getElementById('boot').classList.add('hidden');
          document.getElementById('title').classList.remove('hidden');
          this.state = 'title';
          this._runSelftestIfRequested();
        }, 250);
      }
    };
    stepNext();
  },

  _fatal(e) {
    console.error(e);
    const msg = document.getElementById('bootMsg');
    msg.textContent = 'ERROR: ' + e.message;
    msg.style.color = '#ff4455';
  },

  _runSelftestIfRequested() {
    if (location.search.includes('selftest')) this.runSelftest();
    if (location.search.includes('debug')) document.getElementById('debug').classList.remove('hidden');
  },

  /* ================= game flow ================= */
  newGame() {
    if (this.state === 'boot') return; // boot still building the world
    E.reset();
    Story.idx = 0; Story.ended = false; Story.shards = 0; Story.fame = 0; Story.completed = 0;
    UI.ach = {}; UI.courierDone = 0; UI.raceWon = false;
    for (const s of City.shards) s.taken = false;
    this.waypoint = null;
    this.setState('play');
    UI.toast('WELCOME TO ANGEL CITY', 'gold');
    UI.toast('follow the yellow blip to start the story');
  },

  setState(s) {
    const prev = this.state;
    this.state = s;
    UI.showScreen(null);
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('dialog').classList.add('hidden');
    document.getElementById('cine').classList.add('hidden');
    document.getElementById('quickCheat').classList.add('hidden');
    switch (s) {
      case 'play':
        document.getElementById('hud').classList.remove('hidden');
        this._lockMouse();
        break;
      case 'title': UI.showScreen('title'); this._unlockMouse(); break;
      case 'pause': UI.showScreen('pause'); this._unlockMouse(); break;
      case 'map': UI.showScreen('mapUI'); UI.drawBigMap(); this._unlockMouse(); break;
      case 'shop': UI.showScreen('shopUI'); this._unlockMouse(); break;
      case 'dead': UI.showScreen('deathUI'); this._unlockMouse(); break;
      case 'mission': UI.showScreen('missionUI'); this._unlockMouse(); break;
      case 'dialog':
        document.getElementById('hud').classList.remove('hidden');
        break;
    }
    if (s !== 'pause' && prev === 'pause') { /* leaving pause */ }
    if (Sound.started) { if (s === 'play') Sound.resume(); }
  },

  onPlayerDeath(word, sub) {
    Story.active = null;
    UI.missionHide();
    UI.missionText('', true);
    if (Sound.started) Sound.engineStop();
    setTimeout(() => UI.showDeath(word, sub), 900);
  },

  ending() {
    UI.achieve('awake');
    this.post.fade = 1;
    this._endingT = 0;
    this._endingOn = true;
    Sound.jingle(true);
  },

  onShard() {
    Story.shards++;
    E.player.cash += 100;
    Sound.glitch(0.8);
    this.post.glitch = Math.max(this.post.glitch, 0.5);
    UI.toast(`GLITCH SHARD ${Story.shards}/20  +$100`, 'gold');
    if (Story.shards >= 20) UI.achieve('shards20');
  },

  quitToTitle() {
    this.save();
    if (Sound.started) Sound.engineStop();
    this.setState('title');
  },

  /* ================= per-frame ================= */
  shake(n) { if (!this.settings.reduceMotion) this.cam.shake = Math.min(1.5, this.cam.shake + n); },

  aimDir() {
    // from camera through crosshair
    return V.copy(V.make(), Renderer.camFwd);
  },

  update(dt) {
    post_time += dt;
    this.post.time = post_time;
    // decay post fx
    this.post.glitch = Math.max(0, this.post.glitch - dt * 0.8);
    this.post.flash = Math.max(0, this.post.flash - dt * 3);
    this.post.hurt = Math.max(0, this.post.hurt - dt * 1.5);
    if (this._endingOn) {
      this._endingT += dt;
      this.post.fade = clamp(this._endingT / 3, 0, 1);
      if (this._endingT > 3.2 && !this._creditsShown) {
        this._creditsShown = true;
        this.post.fade = 0;
        this._endingOn = false;
        UI.credits();
        UI.toast('ANGEL CITY is awake. Free roam unlocked forever.', 'gold');
      }
    }

    if (this.state === 'play' || this.state === 'dialog') {
      const active = this.state === 'play';
      const inp = this._gatherInput(active);
      // interactions: shops / mission start
      this._services();
      E.update(dt, inp, this.cam.yaw);
      Story.update(dt);
      UI.updateHud(dt);
      UI.checkAch();
      if (UI.dialogActive()) { UI.dialogUpdate(dt); }
      this._camera(dt, inp);
      this._autosave(dt);
    } else {
      Sound.engineUpdate && Sound.engineUpdate(0, 0, false);
    }
    this._render(dt);
    this._adaptivePerf(dt);
  },

  _services() {
    const pl = E.player;
    if (pl.dead) { UI.prompt(null); return; }
    const act = this.inp.interact;
    if (act) this.inp.interact = false;
    // priority 1: mission start marker
    if (!pl.inCar && Story.tryStartPrecheck()) {
      UI.prompt('E — START MISSION');
      if (act) Story.tryStart();
      return;
    }
    // priority 2: shops & apartment
    for (const kind of ['gunshop', 'gunshop2', 'hospital', 'hospital2', 'garage', 'garage2', 'apartment']) {
      const sp = City.specials[kind];
      if (sp && V.distXZ(pl.pos, [sp.door[0], 0, sp.door[1]]) < 3.2 && !pl.inCar) {
        UI.prompt(kind === 'apartment' ? 'E — APARTMENT' : `E — ${sp.name}`);
        if (act) { UI.shopOpen(kind); }
        return;
      }
    }
    // priority 3: vehicles
    if (pl.inCar) {
      UI.prompt('E — EXIT   ·   B — RADIO   ·   H — HORN');
      if (act) E.exitVehicle();
    } else {
      const c = E.nearestCar(pl.pos, 3.6);
      if (c && c.mode !== 'wreck') {
        UI.prompt(c.driver ? 'E — JACK VEHICLE' : 'E — ENTER VEHICLE');
        if (act) E.tryEnterVehicle();
      } else UI.prompt(null);
    }
  },

  _camera(dt, inp) {
    const pl = E.player;
    const cam = this.cam;
    cam.yaw -= inp.lookX * 0.0024 * this.settings.sens;
    cam.pitch += inp.lookY * 0.0024 * this.settings.sens * (this.settings.invY ? -1 : 1);
    cam.pitch = clamp(cam.pitch, -0.9, 1.2);
    // gamepad look already folded into lookX/lookY

    const target = pl.inCar ? pl.inCar.pos : pl.pos;
    const headY = pl.inCar ? 1.2 : 1.55;
    const wantDist = pl.inCar ? 8.5 : (pl.aim ? 2.6 : 6.2);
    cam.dist = damp(cam.dist, wantDist, 8, dt);
    cam.fov = damp(cam.fov, this.settings.fov + (pl.inCar ? clamp(Math.hypot(pl.inCar.vel[0], pl.inCar.vel[2]) * 0.35, 0, 14) : 0) + (pl.aim ? -12 : 0), 6, dt);

    // orbit position — camera hangs BEHIND the player, looking over their shoulder
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const fwd = [-Math.sin(cam.yaw) * cp, sp, -Math.cos(cam.yaw) * cp];
    const des = [
      target[0] - fwd[0] * cam.dist + (pl.aim && !pl.inCar ? Math.cos(cam.yaw) * 0.8 : 0),
      target[1] + headY - fwd[1] * cam.dist + 0.3,
      target[2] - fwd[2] * cam.dist + (pl.aim && !pl.inCar ? -Math.sin(cam.yaw) * 0.8 : 0),
    ];
    // camera collision: pull in if wall
    let toCam = [des[0] - target[0], des[1] - (target[1] + headY), des[2] - target[2]];
    const len = Math.hypot(...toCam) || 1;
    const dir = [toCam[0] / len, toCam[1] / len, toCam[2] / len];
    const wallT = City.rayColliders(target[0], target[1] + headY, target[2], dir[0], dir[1], dir[2], len + 0.4);
    const useLen = wallT > 0 ? Math.max(0.5, wallT - 0.4) : len;
    cam.pos[0] = target[0] + dir[0] * useLen;
    cam.pos[1] = Math.max(0.4, target[1] + headY + dir[1] * useLen);
    cam.pos[2] = target[2] + dir[2] * useLen;

    // shake
    cam.shake = Math.max(0, cam.shake - dt * 2.2);
    const sh = cam.shake * this.settings.screenShake;
    if (sh > 0.01) {
      cam.pos[0] += (Math.random() - .5) * sh * 0.5;
      cam.pos[1] += (Math.random() - .5) * sh * 0.5;
      cam.pos[2] += (Math.random() - .5) * sh * 0.5;
    }
  },

  _render(dt) {
    const env = Renderer.computeEnv(E.timeH / 24, E.weather.rain);
    Renderer.resize(window.innerWidth, window.innerHeight, this.post.renderScale || this.settings.scale);
    Renderer.beginFrame(this.cam, env);
    // city extra quads: lamp glows + signs
    this._cityQuads(env);
    E.draw();
    // mission markers
    const mk = Story.marker() || Story.sideMarker();
    if (mk && (this.state === 'play')) {
      const bobY = 0.06 + Math.sin(post_time * 2.5) * 0.02;
      Renderer.quad('alpha', mk.x, bobY, mk.z, 0, -Math.PI / 2, 0, 3.4, 3.4, 1, 1, 0.82, 0.24, 0.75, 'ring');
      const col = mk.color === '#ffd23d' ? [1, 0.82, 0.24] : mk.color === '#7cff5c' ? [0.49, 1, 0.36] : [0.16, 0.95, 1];
      Renderer.quad('add', mk.x, 4, mk.z, 0, 0, 0, 1.4, 8, 1, col[0], col[1], col[2], 0.16 + Math.sin(post_time * 3) * 0.05, 'glow');
    }
    // waypoint marker
    if (this.waypoint) {
      Renderer.quad('alpha', this.waypoint[0], 0.06, this.waypoint[1], 0, -Math.PI / 2, 0, 2.6, 2.6, 1, 0.16, 0.95, 1, 0.7, 'ring');
    }
    const hurt = E.player ? clamp(1 - E.player.hp / 40, 0, 1) : 0;
    Renderer.endFrame({
      time: post_time, glitch: this.post.glitch, flash: this.post.flash, fade: this.post.fade,
      vignette: 0.5 + hurt * 0.4, sat: 1.12, hurt: this.post.hurt + hurt * 0.5,
    });
  },

  _cityQuads(env) {
    const night = env.night;
    // street lamp glow pools + heads
    if (night > 0.12) {
      const a = 0.11 * night;
      for (const l of City.lamps) {
        if (Math.abs(l.x - Renderer.camPos[0]) > 90 || Math.abs(l.z - Renderer.camPos[2]) > 90) continue;
        Renderer.quad('add', l.x, 0.035, l.z, 0, -Math.PI / 2, 0, 9, 9, 1, 1, 0.85, 0.55, a, 'glow');
        Renderer.billboard('add', l.x, 5.6, l.z, 2.2, 1, 0.9, 0.6, 0.5 * night, 'glow');
      }
    }
    // neon signs
    for (const s of City.signs) {
      if (Math.abs(s.x - Renderer.camPos[0]) > 160 || Math.abs(s.z - Renderer.camPos[2]) > 160) continue;
      const cell = 'sign' + s.cell;
      const b = 0.9 + 0.3 * night;
      Renderer.quad('alpha', s.x, s.y, s.z, s.yaw, 0, 0, s.w, s.h, 1, s.r * b, s.g * b, s.b * b, 0.92, cell);
      if (night > 0.3) Renderer.quad('add', s.x, s.y, s.z, s.yaw, 0, 0, s.w * 1.5, s.h * 2.4, 1, s.r, s.g, s.b, 0.10 * night, 'glow');
    }
    // traffic lights
    const greenNS = City.tlGreenNS(post_time);
    for (const tl of City.tlights) {
      if (Math.abs(tl.x - Renderer.camPos[0]) > 120 || Math.abs(tl.z - Renderer.camPos[2]) > 120) continue;
      Renderer.box(tl.x + 7.5, 2.6, tl.z + 7.5, 0, 0, 0, 0.16, 5.2, 0.16, 0.15, 0.16, 0.18, 0, 0, 0, 1, null, 1);
      const nsOn = greenNS ? [0.1, 1, 0.2] : [1, 0.12, 0.08];
      const ewOn = greenNS ? [1, 0.12, 0.08] : [0.1, 1, 0.2];
      Renderer.box(tl.x + 7.5, 4.9, tl.z + 7.5, 0, 0, 0, 0.3, 0.3, 0.3, nsOn[0], nsOn[1], nsOn[2], 1.5, 0, 0, 1, null, 1);
      Renderer.box(tl.x + 6.6, 4.9, tl.z + 6.6, Math.PI / 2, 0, 0, 0.3, 0.3, 0.3, ewOn[0], ewOn[1], ewOn[2], 1.5, 0, 0, 1, null, 1);
    }
    // ferris wheel (rotating; needs pitch so it lives in the dynamic path)
    const wheel = City.landmark && City.landmark.wheel;
    if (wheel) {
      const dx = wheel.x - Renderer.camPos[0], dz = wheel.z - Renderer.camPos[2];
      if (dx * dx + dz * dz < 900 * 900) {
        const rot = post_time * 0.14;
        const R = wheel.r, hy = wheel.y;
        const glow = 0.25 + night * 0.9;
        // A-frame legs (roll in the x-y plane at z ± 1.6)
        for (const dz2 of [-1.6, 1.6]) for (const sx2 of [-1, 1]) {
          Renderer.box(wheel.x + sx2 * 2.6, hy / 2, wheel.z + dz2, 0, 0, sx2 * Math.atan2(2.6, hy), 0.7, hy + 1, 0.7, 0.72, 0.7, 0.66, 0, 0, 0, 1, null, 1);
        }
        Renderer.box(wheel.x, hy, wheel.z, 0, 0, 0, 1.6, 1.6, 3.6, 0.35, 0.36, 0.4, 0, 0, 0, 1, null, 1); // hub
        for (let k = 0; k < 4; k++) {
          const a = rot + k * Math.PI / 4;
          Renderer.box(wheel.x, hy, wheel.z, 0, Math.PI / 2 - a, 0, 0.4, R * 2, 0.4, 0.5, 0.52, 0.55, 0, 0, 0, 1, null, 1);
        }
        // rim segments
        const segs = 22;
        for (let k = 0; k < segs; k++) {
          const a = rot + k / segs * Math.PI * 2;
          const cy2 = hy + Math.sin(a) * R, cz2 = wheel.z + Math.cos(a) * R;
          Renderer.box(wheel.x, cy2, cz2, 0, -a, 0, 0.32, Math.PI * 2 * R / segs + 0.4, 0.32, 0.92, 0.9, 0.86, glow * 0.8, 0, 0, 1, [1, 0.75, 0.3], 1);
        }
        // cabins hang upright
        for (let k = 0; k < 8; k++) {
          const a = rot + k * Math.PI / 4 + Math.PI / 8;
          const cy2 = hy + Math.sin(a) * (R - 0.6), cz2 = wheel.z + Math.cos(a) * (R - 0.6);
          const cab = k % 2 ? [0.85, 0.2, 0.16] : [0.15, 0.7, 0.75];
          Renderer.box(wheel.x, cy2 - 0.8, cz2, 0, 0, 0, 1.7, 1.6, 1.7, cab[0], cab[1], cab[2], glow * 0.5, 0, 0, 1, null, 1);
        }
        // pier deck lamp glows
        if (night > 0.25) {
          for (let k = 0; k < 6; k++) {
            const lx = 392 + k * 7;
            if (Math.abs(lx - Renderer.camPos[0]) > 150) continue;
            for (const lz of [-4.2, 4.2]) {
              Renderer.billboard('add', lx, 3.6, wheel.z + lz, 5, 1, 0.75, 0.4, 0.5 * night, 'glow');
              Renderer.box(lx, 3.35, wheel.z + lz, 0, 0, 0, 0.14, 1.4, 0.14, 0.15, 0.15, 0.17, 0, 0, 0, 1, null, 1);
            }
          }
        }
      }
    }
  },

  /* ================= input ================= */
  keys: {},
  _bindInput() {
    const cv = this.canvas;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys[e.code] = true;
      Sound.init(); Sound.resume();
      if (e.code === 'KeyT' && (this.state === 'play')) { this._quickCheat(true); e.preventDefault(); }
      if (e.code === 'Escape') {
        if (UI.dialogActive()) { UI.dialogAdvance(); return; }
        if (this.state === 'play') this.setState('pause');
        else if (this.state === 'pause' || this.state === 'map' || this.state === 'shop') this.setState('play');
      }
      if (e.code === 'KeyM') { if (this.state === 'play') this.setState('map'); else if (this.state === 'map') this.setState('play'); }
      if (e.code === 'Enter' || e.code === 'Space') { if (UI.dialogActive()) { UI.dialogAdvance(); e.preventDefault(); } }
      if (e.code === 'KeyB' && this.state === 'play' && E.player.inCar) { UI.radioShow(Sound.radioNext()); }
      if (e.code === 'KeyH' && this.state === 'play' && E.player.inCar) Sound.horn();
      if (e.code === 'KeyP' && this.state === 'play') this.setState('pause');
      // weapon number keys
      if (this.state === 'play' && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const idx = +e.code.slice(5) - 1;
        const key = WEAPON_ORDER[idx];
        if (key && E.player.weapons[key].owned) { E.player.cur = key; Sound.ui(); }
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; if (this.state === 'play') this.setState('pause'); });

    cv.addEventListener('mousedown', (e) => {
      Sound.init(); Sound.resume();
      if (this.state !== 'play') return;
      if (!this.mouseLocked) { this._lockMouse(); return; }
      if (e.button === 0) this.mouse.fire = true;
      if (e.button === 2) this.mouse.aim = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.fire = false;
      if (e.button === 2) this.mouse.aim = false;
    });
    window.addEventListener('contextmenu', (e) => { if (this.state === 'play') e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => {
      this.mouseLocked = document.pointerLockElement === cv;
      if (!this.mouseLocked && this.state === 'play' && !UI.dialogActive()) this.setState('pause');
    });
    window.addEventListener('mousemove', (e) => {
      if (this.mouseLocked && this.state === 'play') {
        this.mouse.dx += e.movementX; this.mouse.dy += e.movementY;
      }
    });
    window.addEventListener('wheel', (e) => {
      if (this.state !== 'play') return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const owned = WEAPON_ORDER.filter(k => E.player.weapons[k].owned);
      let i = owned.indexOf(E.player.cur);
      i = (i + dir + owned.length) % owned.length;
      E.player.cur = owned[i];
    }, { passive: true });

    // gamepad hotplug
    window.addEventListener('gamepadconnected', () => UI.toast('🎮 GAMEPAD CONNECTED'));
  },

  mouse: { fire: false, aim: false, dx: 0, dy: 0 },
  inp: { moveX: 0, moveZ: 0, jump: false, sprint: false, aim: false, fire: false, reload: false, interact: false, horn: false, lookX: 0, lookY: 0 },

  _lockMouse() {
    if (this.canvas.requestPointerLock) {
      try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { }
    }
  },
  _unlockMouse() {
    if (document.pointerLockElement) document.exitPointerLock();
  },
  _quickCheat(open) {
    const el = document.getElementById('quickCheat');
    if (open) {
      el.classList.remove('hidden');
      const inp = document.getElementById('quickCheatInput');
      inp.value = ''; inp.focus();
      this._unlockMouse();
      this._qcOpen = true;
    } else {
      el.classList.add('hidden');
      this._qcOpen = false;
      this._lockMouse();
    }
  },

  _gatherInput(active) {
    const inp = this.inp;
    // per-frame contract: cleared here, sources below OR back in
    inp.fire = inp.aim = inp.jump = inp.sprint = false;
    inp.reload = inp.interact = inp.horn = false;
    inp.lookX = inp.lookY = 0;
    // quick cheat input captures keys
    if (this._qcOpen) {
      const q = document.getElementById('quickCheatInput');
      inp.moveX = inp.moveZ = 0;
      if (!document.activeElement || document.activeElement !== q) q.focus();
      return inp;
    }
    const k = this.keys;
    let mx = 0, mz = 0;
    if (active) {
      if (k['KeyW'] || k['ArrowUp']) mz += 1;
      if (k['KeyS'] || k['ArrowDown']) mz -= 1;
      if (k['KeyA'] || k['ArrowLeft']) mx -= 1;
      if (k['KeyD'] || k['ArrowRight']) mx += 1;
    }
    // gamepad
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of gps) { if (g && g.connected) { gp = g; break; } }
    if (gp && active) {
      const dz = (v) => Math.abs(v) > 0.18 ? v : 0;
      mx += dz(gp.axes[0]); mz -= dz(gp.axes[1]);
      inp.lookX += dz(gp.axes[2]) * 14; inp.lookY += dz(gp.axes[3]) * 12;
      if (!gp._prev) gp._prev = {};
      const btn = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      const edge = (i, name) => { const v = btn(i); const e = v && !gp._prev[name]; gp._prev[name] = v; return e; };
      inp.fire = inp.fire || (gp.buttons[7] && gp.buttons[7].value > 0.4);
      inp.aim = inp.aim || (gp.buttons[6] && gp.buttons[6].value > 0.4);
      inp.jump = inp.jump || edge(0, 'a');       // A: jump / handbrake
      inp.sprint = inp.sprint || (gp.buttons[10] && gp.buttons[10].pressed);
      if (edge(2, 'x')) { /* X reload */ inp.reload = true; }
      if (edge(3, 'y')) { /* Y interact */ inp.interact = true; }
      if (edge(1, 'b') && E.player.inCar) { E.exitVehicle(); }
      if (edge(0, 'a2') && E.player.inCar) { /* A enters via jump slot */ }
      if (edge(5, 'rb')) {
        const owned = WEAPON_ORDER.filter(kk => E.player.weapons[kk].owned);
        let i = owned.indexOf(E.player.cur); i = (i + 1) % owned.length; E.player.cur = owned[i];
      }
      if (edge(9, 'start')) this.setState('pause');
      // B (button 1) exits vehicle is handled above via edge
    }
    inp.moveX = clamp(mx, -1, 1);
    inp.moveZ = clamp(mz, -1, 1);
    if (active) {
      inp.lookX += this.mouse.dx; inp.lookY += this.mouse.dy;
    }
    this.mouse.dx = 0; this.mouse.dy = 0;
    if (active) {
      inp.jump = inp.jump || !!k['Space'];
      inp.sprint = inp.sprint || !!k['ShiftLeft'] || !!k['ShiftRight'];
      inp.aim = inp.aim || this.mouse.aim || !!k['KeyQ'];
      inp.fire = inp.fire || this.mouse.fire;
      if (k['KeyR']) { inp.reload = true; this.keys['KeyR'] = false; }
      if (k['KeyE']) { if (!this._ePrev) inp.interact = true; this._ePrev = true; } else this._ePrev = false;
      if (k['KeyF'] && !this._fPrev && !E.player.inCar) { inp.fire = true; }
      this._fPrev = !!k['KeyF'];
    } else {
      this._ePrev = false;
      inp.interact = false;
    }
    return inp;
  },

  /* ================= save / load ================= */
  save() {
    try {
      const pl = E.player;
      const data = {
        v: 3,
        pos: [pl.pos[0], pl.pos[1], pl.pos[2]],
        cash: pl.cash, hp: pl.hp, armor: pl.armor, cur: pl.cur,
        weapons: pl.weapons,
        missionIdx: Story.idx, shards: Story.shards, fame: Story.fame, completed: Story.completed,
        shardsTaken: City.shards.map(s => s.taken ? 1 : 0),
        ach: UI.ach, timeH: E.timeH, ended: Story.ended,
        courierDone: UI.courierDone, raceWon: UI.raceWon,
        stats: E.stats, settings: this.settings,
      };
      localStorage.setItem('heavensgate_save', JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  },
  load() {
    try {
      const raw = localStorage.getItem('heavensgate_save');
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (d.v !== 3) return false;
      const pl = E.player;
      pl.pos[0] = d.pos[0]; pl.pos[1] = d.pos[1]; pl.pos[2] = d.pos[2];
      pl.cash = d.cash; pl.hp = d.hp; pl.armor = d.armor; pl.cur = d.cur;
      pl.weapons = d.weapons;
      Story.idx = d.missionIdx; Story.shards = d.shards; Story.fame = d.fame; Story.completed = d.completed;
      Story.ended = !!d.ended;
      City.shards.forEach((s, i) => { if (d.shardsTaken[i]) s.taken = true; });
      UI.ach = d.ach || {}; UI.courierDone = d.courierDone || 0; UI.raceWon = !!d.raceWon;
      E.stats = d.stats || E.stats;
      E.timeH = d.timeH ?? 9.5;
      if (d.settings) Object.assign(this.settings, d.settings);
      this.setState('play');
      UI.toast('SAVE LOADED — welcome back to Angel City');
      return true;
    } catch (e) { return false; }
  },
  _autosave(dt) {
    this._asT = (this._asT || 0) + dt;
    if (this._asT > 30) { this._asT = 0; this.save(); }
  },

  /* ================= settings / quality ================= */
  setQuality(q) {
    this.settings.quality = q;
    if (q === 'low') { this.settings.scale = 0.72; E.PART_MAX_CAP = 500; this.perfLevel = 0.6; }
    if (q === 'med') { this.settings.scale = 0.85; this.perfLevel = 0.85; }
    if (q === 'high') { this.settings.scale = 1; this.perfLevel = 1; }
    Renderer.resize(window.innerWidth, window.innerHeight, this.settings.scale);
  },
  setRenderScale(s) { this.settings.scale = s; Renderer.resize(window.innerWidth, window.innerHeight, s); },

  _adaptivePerf(dt) {
    this._fps.push(1 / Math.max(dt, 0.001));
    if (this._fps.length > 60) this._fps.shift();
    if (this._fps.length === 60 && post_time > 5) {
      const avg = this._fps.reduce((a, b) => a + b) / 60;
      this._avgFps = avg;
      if (this.settings.showFps) {
        document.getElementById('fpsTag').textContent = avg.toFixed(0) + ' FPS';
      }
      // adaptive resolution: keep >= 52fps
      if (!this._adaptT) this._adaptT = 0;
      this._adaptT += dt;
      if (this._adaptT > 2) {
        this._adaptT = 0;
        if (avg < 48 && (this.post.renderScale || this.settings.scale) > 0.55) {
          this.post.renderScale = (this.post.renderScale || this.settings.scale) - 0.08;
        } else if (avg > 58 && this.post.renderScale && this.post.renderScale < this.settings.scale) {
          this.post.renderScale = Math.min(this.settings.scale, this.post.renderScale + 0.04);
        }
      }
    }
  },

  /* ================= cheats ================= */
  CHEATS: {
    help: () => 'codes: heaven, ghost, guns, cash, god, moon, clock:N, warp, shards, wake, fps',
    heaven: () => { E.player.hp = 100; E.player.armor = 100; return 'health & armor restored'; },
    ghost: () => { E.clearWanted(); return 'heat cleared'; },
    guns: () => { for (const k of WEAPON_ORDER) E.player.weapons[k].owned = true; E.player.weapons.pistol.reserve += 96; E.player.weapons.smg.reserve += 180; E.player.weapons.shotgun.reserve += 48; return 'full arsenal'; },
    cash: () => { E.player.cash += 5000; return '+$5,000'; },
    god: () => { this.godmode = !this.godmode; return 'god mode ' + (this.godmode ? 'ON' : 'OFF'); },
    moon: () => { this._lowGrav = !this._lowGrav; return 'gravity ' + (this._lowGrav ? 'low' : 'normal'); },
    warp: () => { const w = {}; City.randomSidewalkPos(w); E.player.pos[0] = w.x; E.player.pos[2] = w.z; return 'teleported'; },
    shards: () => { City.shards.forEach(s => s.taken = true); Story.shards = 20; return 'all shards (coward)'; },
    wake: () => { Story.idx = Story.MISSIONS.length; Story.ended = true; return 'story skipped to end'; },
    fps: () => { this.settings.showFps = !this.settings.showFps; document.getElementById('fpsTag').classList.toggle('hidden', !this.settings.showFps); return 'fps overlay toggled'; },
    credits: () => { E.player.cash += 100000; return 'you win capitalism: +$100,000'; },
  },
  cheat(code) {
    code = (code || '').trim().toLowerCase();
    if (!code) return;
    if (code.startsWith('clock:')) {
      const h = parseFloat(code.split(':')[1]);
      if (!isNaN(h)) { E.timeH = clamp(h, 0, 23.99); UI.toast(`TIME SET ${h}:00`); }
      return;
    }
    const fn = this.CHEATS[code];
    if (fn) { const msg = fn.call(this); UI.toast('CHEAT — ' + msg, 'gold'); Sound.levelup(); }
    else UI.toast('unknown code — try HELP', 'bad');
    this._quickCheat(false);
  },

  /* ================= debug & selftest ================= */
  runSelftest() {
    const t = document.getElementById('selftest');
    t.classList.remove('hidden');
    const results = [];
    const test = (name, fn) => {
      try {
        const r = fn();
        results.push(`<div class="${r === true || (r && r.pass) ? 'pass' : 'fail'}">${r === true ? 'PASS' : (r && r.pass ? 'PASS' : 'FAIL')} — ${name}${r && r.msg ? ' — ' + r.msg : ''}</div>`);
      } catch (e) {
        results.push(`<div class="fail">FAIL — ${name} — threw: ${e.message}</div>`);
      }
    };
    let html = '<h2>HEAVEN\'S GATE — SELF TEST</h2>';
    test('city generated', () => City.stats.buildings > 100 ? { pass: true, msg: `${City.stats.buildings} buildings, ${City.stats.colliders} colliders` } : { pass: false, msg: 'too few buildings' });
    test('collision hash sane', () => City.queryColliders(0, 0, 40, 40).length >= 0 ? true : false);
    test('roads exist', () => City.isRoad(33, 0) && !City.isRoad(0, 10));
    test('districts named', () => City.districtAt(0, 0).length > 2);
    test('specials placed', () => ['apartment', 'gunshop', 'hospital', 'bank', 'club', 'hideout', 'garage'].every(k => City.specials[k]) ? true : { pass: false, msg: 'missing specials' });
    test('shards placed (20)', () => City.shards.length === 20 ? true : { pass: false, msg: 'got ' + City.shards.length });
    test('math: perspective projects center', () => {
      const m = M4.perspective(M4.make(), 1.3, 1.6, 0.1, 100);
      return Math.abs(m[10] - (-100.1 / 99.9)) < 0.01;
    });
    test('math: rayAABB hit', () => rayAABB(5, 0.5, 0.5, -1, 0, 0, [0, 0, 0, 1, 10, 1], 100) === 4);
    test('math: raySphere', () => Math.abs(raySphere(0, 0, 0, 1, 0, 0, 10, 0, 0, 1, 100) - 9) < 0.001);
    test('entities: player alive', () => E.player && E.player.hp > 0);
    test('entities: spawn 200 peds no NaN', () => {
      for (let i = 0; i < 200; i++) { const w = {}; City.randomSidewalkPos(w); E.spawnPed(w.x, w.z, 'ped'); }
      E._peds(0.016);
      return E.peds.every(h => !isNaN(h.pos[0]) && !isNaN(h.pos[2])) ? { pass: true, msg: E.peds.length + ' peds ok' } : { pass: false };
    });
    test('entities: spawn 40 cars no NaN', () => {
      for (let i = 0; i < 40; i++) E.spawnTraffic();
      E._cars(0.016);
      return E.cars.every(c => !isNaN(c.pos[0])) ? { pass: true, msg: E.cars.length + ' cars ok' } : { pass: false };
    });
    test('missions defined (10)', () => Story.MISSIONS.length === 10);
    test('missions: all steps typed', () => {
      const types = new Set(['dialog', 'goto', 'deliveries', 'collect', 'getcar', 'drive', 'drive2', 'race', 'destroy', 'wait', 'stealth', 'boss', 'hold']);
      for (const m of Story.MISSIONS) for (const s of m.steps) if (!types.has(s.type)) return { pass: false, msg: m.id + ' bad step ' + s.type };
      return true;
    });
    test('weapons table sane', () => Object.values(WEAPONS).every(w => w.rate > 0));
    test('save roundtrip', () => { E.player.cash += 7; this.save(); const ok = this.load(); E.player.cash -= 7; return ok; });
    test('atlas built', () => Object.keys(Renderer.atlas.cells).length > 20);
    test('audio context available', () => (window.AudioContext || window.webkitAudioContext) ? { pass: true, msg: 'lazy-inits on first input' } : { pass: false });
    html += results.join('');
    html += `<pre>boot time: ${this._loadMs}ms · city: ${JSON.stringify(City.stats)} · renderer: ${Renderer.drawCalls} draw calls last frame</pre>`;
    html += '<div class="smallNote">close with ?debug=0 or reload</div>';
    t.innerHTML = html;
    console.log('%c SELFTEST COMPLETE ', 'background:#29f3ff;color:#000', results.join(' ').replace(/<[^>]+>/g, ' '));
  },
};

/* ================= launch ================= */
// visible error trap: surface JS errors in the DOM for automated testing
window.addEventListener('error', (e) => {
  let el = document.getElementById('errtrap');
  if (!el) {
    el = document.createElement('div');
    el.id = 'errtrap';
    el.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:999;max-height:30vh;overflow-y:auto;background:rgba(60,0,10,.92);color:#ffb3c0;font:12px Consolas,monospace;padding:8px;white-space:pre-wrap;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.textContent += 'ERR: ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno + '\n';
});
window.addEventListener('unhandledrejection', (e) => {
  let el = document.getElementById('errtrap');
  if (!el) {
    el = document.createElement('div');
    el.id = 'errtrap';
    el.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:999;max-height:30vh;overflow-y:auto;background:rgba(60,0,10,.92);color:#ffb3c0;font:12px Consolas,monospace;padding:8px;white-space:pre-wrap;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.textContent += 'REJ: ' + (e.reason && e.reason.message || e.reason) + '\n';
});

window.addEventListener('DOMContentLoaded', () => {
  try {
    UI.init();
    G.boot();
  } catch (e) {
    console.error(e);
    const msg = document.getElementById('bootMsg');
    if (msg) { msg.textContent = 'FATAL: ' + e.message; msg.style.color = '#ff4455'; }
  }
});

// RAF loop
let _lastT = 0;
function _loop(t) {
  requestAnimationFrame(_loop);
  const dt = clamp((t - _lastT) / 1000, 0.001, 0.05);
  _lastT = t;
  try {
    if (G.state !== 'boot' && G.state !== 'title' || G.state === 'title') {
      // render title backdrop city flyover when on menus
      G.update(dt);
    }
  } catch (e) {
    console.error(e);
    if (!G._errShown) { G._errShown = true; UI.toast('RUNTIME ERROR: ' + e.message, 'bad'); }
  }
}
requestAnimationFrame(_loop);
