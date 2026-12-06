/* ============================================================
   NEON CITY: AWAKENING — ui.js
   HUD, rotating minimap, big city map, shops, dialogue,
   toasts, achievements, save/load, screens.
   ============================================================ */
'use strict';

const UI = {
  mm: null, mmCtx: null, mapImg: null, MAP_SCALE: 0, MAP_PAD: 20,
  toastN: 0, radioT: 0, promptT: 0,
  dialog: { queue: [], idx: 0, text: '', shown: 0, t: 0, done: null, active: false },
  achDefs: [
    ['first_blood', 'FIRST CONTACT', 'Make your first… acquaintance go quiet'],
    ['jack', 'GRAND THEFT', 'Jack your first vehicle'],
    ['wheelman', 'WHEELMAN', 'Hit 100 mph'],
    ['marathon', 'CITY WALKER', 'Travel 10 km on foot'],
    ['roadtrip', 'ROAD WARRIOR', 'Drive 25 km'],
    ['sharp', 'SHARPSHOOTER', '25 confirmed hits'],
    ['stars5', 'MOST WANTED', 'Reach 5 wanted stars'],
    ['shards10', 'GLITCH HUNTER', 'Collect 10 glitch shards'],
    ['shards20', 'SYSTEM BREAKER', 'Collect all 20 glitch shards'],
    ['rich', 'RENDER FARM RICH', 'Hold $10,000'],
    ['race1', 'NEON RUNNER', 'Win the street race'],
    ['boss', 'PLAYER HATER', 'Defeat THE PLAYER'],
    ['awake', 'AWAKENED', 'Finish the HEAVEN\'S GATE story'],
    ['courier5', 'ESSENTIAL WORKER', 'Complete 5 courier jobs'],
  ],
  ach: {},
  courierDone: 0, raceWon: false,

  init() {
    this.mm = document.getElementById('minimap');
    this.mmCtx = this.mm.getContext('2d');
    this._wireMenus();
    this._wireSettings();
  },

  /* ---------------- map prerender ---------------- */
  buildMap() {
    const size = 800;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const scale = size / ((City.HALF + this.MAP_PAD) * 2);
    this.MAP_SCALE = scale;
    const S = (v) => (v + City.HALF + this.MAP_PAD) * scale;
    // water + sand east
    g.fillStyle = '#0a1626'; g.fillRect(0, 0, size, size);
    g.fillStyle = '#c2a86a';
    g.fillRect(S(City.beachX), 0, size - S(City.beachX), size);
    g.fillStyle = '#0d2036';
    g.fillRect(S(City.beachX + 22), 0, size, size);
    // ground
    g.fillStyle = '#14161d'; g.fillRect(0, 0, S(City.beachX), size);
    // blocks
    for (let i = 0; i < City.N; i++) for (let j = 0; j < City.N; j++) {
      const R = City._blockRect(i, j);
      const blk = City.blocks[i][j];
      g.fillStyle = blk.type === 'park' ? '#1d4028' : '#232733';
      g.fillRect(S(R.x0), S(R.z0), (R.x1 - R.x0) * scale, (R.z1 - R.z0) * scale);
    }
    // roads
    g.fillStyle = '#3a3f4c';
    const rw = City.ROAD_W * scale;
    for (let k = 0; k <= City.N; k++) {
      const line = -City.HALF + k * City.CELL;
      g.fillRect(S(line) - rw / 2, 0, rw, size);
      g.fillRect(0, S(line) - rw / 2, size, rw);
    }
    this.mapImg = c;
  },

  w2m(x) { return (x + City.HALF + this.MAP_PAD) * this.MAP_SCALE; },
  m2w(x) { return x / this.MAP_SCALE - City.HALF - this.MAP_PAD; },

  /* ---------------- HUD ---------------- */
  updateHud(dt) {
    const pl = E.player;
    const now = performance.now();
    // cash (throttled)
    if (!this._lastCashTick || now - this._lastCashTick > 120) {
      this._lastCashTick = now;
      document.getElementById('cash').textContent = fmt$(pl.cash);
      // weapon
      const w = WEAPONS[pl.cur];
      document.getElementById('weaponName').textContent = w.name;
      const wst = pl.weapons[pl.cur];
      document.getElementById('ammo').textContent = w.melee ? '—' : (pl.reloading > 0 ? 'RELOADING' : `${wst.mag} / ${wst.reserve}`);
      // clock & district
      const h = E.timeH | 0, m = ((E.timeH % 1) * 60) | 0;
      document.getElementById('clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      document.getElementById('district').textContent = City.districtAt(pl.pos[0], pl.pos[2]);
      // speed
      const sp = pl.inCar ? Math.hypot(pl.inCar.vel[0], pl.inCar.vel[2]) : 0;
      const mph = Math.abs(sp) * 2.237 | 0;
      document.getElementById('speedo').classList.toggle('hidden', !pl.inCar);
      document.getElementById('speedVal').textContent = mph;
    }
    // wanted stars
    const wd = document.getElementById('wanted');
    let stars = '';
    for (let i = 0; i < 5; i++) stars += `<span class="${i < E.wanted.stars ? '' : 'off'}">★</span>`;
    if (wd._last !== stars) { wd.innerHTML = stars; wd._last = stars; }
    wd.classList.toggle('flash', E.wanted.stars > 0 && E.wanted.evadeT > 2);
    // radio toast timer
    if (this.radioT > 0) { this.radioT -= dt; if (this.radioT <= 0) document.getElementById('radioBox').classList.add('hidden'); }
    // crosshair
    document.getElementById('crosshair').classList.toggle('hidden', !(pl.aim || (!pl.inCar && pl.cur !== 'fists' && G.mouseLocked)));
    this._drawMinimap();
    // inspect chip (Sims-flavor: who are you aiming at)
    if (E.inspect && !this._inspEl) { /* built lazily */ }
  },

  _drawMinimap() {
    const g = this.mmCtx, S = this.mm.width;
    if (!this.mapImg) return;
    const pl = E.player;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); g.clip();
    g.fillStyle = '#0b0e18'; g.fillRect(0, 0, S, S);
    const zoom = 2.6;
    g.translate(S / 2, S / 2);
    g.rotate(-pl.yaw - Math.PI);
    const px = this.w2m(pl.pos[0]), py = this.w2m(pl.pos[2]);
    g.scale(zoom, zoom);
    g.drawImage(this.mapImg, -px, -py);
    const blip = (wx, wz, color, size = 5) => {
      const bx = this.w2m(wx) - px, by = this.w2m(wz) - py;
      g.fillStyle = color;
      g.beginPath(); g.arc(bx, by, size / zoom, 0, TAU); g.fill();
    };
    // blips
    const mk = Story.marker();
    if (mk) blip(mk.x, mk.z, mk.color, 7);
    const sm = Story.sideMarker();
    if (sm) blip(sm.x, sm.z, sm.color, 6);
    if (G.waypoint) blip(G.waypoint[0], G.waypoint[1], '#29f3ff', 6);
    for (const c of E.cars) {
      if (c.driver === 'cop') blip(c.pos[0], c.pos[2], '#5cb8ff', 5);
      if (c.missionTag === 'proto' || c.missionTag === 'antivirus') blip(c.pos[0], c.pos[2], '#ff5cd0', 6);
    }
    for (const h of E.peds) {
      if (h.kind === 'cop' && !h.dead) blip(h.pos[0], h.pos[2], '#5cb8ff', 4);
      if (h.kind === 'boss' && !h.dead) blip(h.pos[0], h.pos[2], '#ff4455', 7);
    }
    if (Story.active && Story._step() && Story._step().type === 'collect') {
      for (const it of Story.active.data.items) if (!it.taken) blip(it.x, it.z, '#b429ff', 5);
    }
    for (const s of City.shards) {
      if (!s.taken && V.distXZ(s, pl.pos) < 130) blip(s.x, s.z, '#b429ff', 4);
    }
    // specials
    for (const kind of ['gunshop', 'hospital', 'garage', 'apartment']) {
      const sp = City.specials[kind];
      if (sp) blip(sp.door[0], sp.door[1], '#7cff5c', 4);
    }
    // player arrow
    g.rotate(pl.yaw + Math.PI);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(0, -8 / zoom); g.lineTo(5 / zoom, 6 / zoom); g.lineTo(-5 / zoom, 6 / zoom); g.closePath(); g.fill();
    g.restore();
    // health/armor arcs around minimap
    g.strokeStyle = 'rgba(5,8,20,.8)';
    g.lineWidth = 10;
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 5, 0, TAU); g.stroke();
    const hpFrac = pl.hp / 100, arFrac = pl.armor / 100;
    g.lineWidth = 5;
    g.strokeStyle = pl.hp > 30 ? '#7cff5c' : '#ff4455';
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 5, Math.PI * 0.5 + Math.PI * 0.06, Math.PI * 0.5 + Math.PI * 0.06 + Math.PI * 0.88 * hpFrac); g.stroke();
    if (arFrac > 0) {
      g.strokeStyle = '#5cb8ff';
      g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 5, Math.PI * 0.5 - Math.PI * 0.06, Math.PI * 0.5 - Math.PI * 0.06 - Math.PI * 0.88 * arFrac, true); g.stroke();
    }
  },

  /* ---------------- big map ---------------- */
  drawBigMap() {
    const c = document.getElementById('bigmap');
    const g = c.getContext('2d');
    const S = c.width;
    g.clearRect(0, 0, S, S);
    if (this.mapImg) g.drawImage(this.mapImg, 0, 0, S, S);
    const k = S / this.mapImg.width;
    const dot = (wx, wz, color, r = 8, ring = false) => {
      g.fillStyle = color;
      g.beginPath(); g.arc(this.w2m(wx) * k, this.w2m(wz) * k, r, 0, TAU); g.fill();
      if (ring) { g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(this.w2m(wx) * k, this.w2m(wz) * k, r + 4, 0, TAU); g.stroke(); }
    };
    const mk = Story.marker();
    if (mk) dot(mk.x, mk.z, mk.color, 10, true);
    const sm = Story.sideMarker();
    if (sm) dot(sm.x, sm.z, sm.color, 9, true);
    for (const s of City.shards) if (!s.taken) dot(s.x, s.z, '#9dff2b', 5);
    for (const kind of ['gunshop', 'gunshop2', 'hospital', 'hospital2', 'garage', 'garage2', 'apartment', 'bank', 'club', 'hideout', 'devroom']) {
      const sp = City.specials[kind];
      if (sp) dot(sp.door[0], sp.door[1], kind === 'apartment' ? '#29f3ff' : '#7cff5c', 6);
    }
    if (G.waypoint) dot(G.waypoint[0], G.waypoint[1], '#29f3ff', 9, true);
    // player
    const pl = E.player;
    g.save();
    g.translate(this.w2m(pl.pos[0]) * k, this.w2m(pl.pos[2]) * k);
    g.rotate(pl.yaw);
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, -12); g.lineTo(7, 9); g.lineTo(-7, 9); g.closePath(); g.fill();
    g.restore();
  },

  mapClick(ev) {
    const c = document.getElementById('bigmap');
    const r = c.getBoundingClientRect();
    const k = c.width / this.mapImg.width / (r.width / r.width);
    const mx = (ev.clientX - r.left) * (c.width / r.width);
    const my = (ev.clientY - r.top) * (c.height / r.height);
    G.waypoint = [this.m2w(mx / (c.width / this.mapImg.width)), this.m2w(my / (c.height / this.mapImg.height))];
    UI.toast('WAYPOINT SET');
    Sound.ui();
  },

  /* ---------------- toasts & prompts ---------------- */
  toast(msg, cls) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (cls ? ' ' + cls : '');
    el.innerHTML = msg;
    box.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .5s'; }, 3400);
    setTimeout(() => el.remove(), 4000);
    while (box.children.length > 5) box.firstChild.remove();
  },
  prompt(text) {
    const el = document.getElementById('prompt');
    if (!text) { el.classList.add('hidden'); return; }
    el.textContent = text;
    el.classList.remove('hidden');
  },
  radioShow(name) {
    document.getElementById('radioName').textContent = '📻 ' + name;
    document.getElementById('radioBox').classList.remove('hidden');
    this.radioT = 2.6;
  },
  hitmark() {
    const el = document.getElementById('hitmark');
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  },
  hurtFlash() { if (G.post) G.post.hurt = 1; },
  onWanted(s) {
    if (s > 0) this.toast(`WANTED LEVEL ${s}`, 'bad');
  },

  /* ---------------- mission UI ---------------- */
  missionShow(title, text) {
    document.getElementById('missionBar').classList.remove('hidden');
    document.getElementById('missionTitle').textContent = title;
    document.getElementById('missionText').textContent = text;
  },
  missionText(text, side) {
    if (side) { this._sideText = text; }
    else document.getElementById('missionText').textContent = text;
  },
  missionHide() { document.getElementById('missionBar').classList.add('hidden'); },
  missionPassed(title, reward) {
    document.getElementById('mBig').textContent = 'MISSION PASSED';
    document.getElementById('mSub').textContent = title;
    document.getElementById('mReward').textContent = '+' + reward;
    G.setState('mission');
  },
  missionFailed(reason) {
    document.getElementById('mBig').textContent = 'MISSION FAILED';
    document.getElementById('mBig').style.color = '#ff4455';
    document.getElementById('mSub').textContent = reason;
    document.getElementById('mReward').textContent = 'the mission marker is back at your apartment';
    setTimeout(() => document.getElementById('mBig').style.color = '', 100);
    G.setState('mission');
  },

  /* ---------------- dialogue ---------------- */
  dialogQueue(lines, done) {
    this.dialog.queue = lines; this.dialog.idx = 0; this.dialog.done = done || null;
    this.dialog.active = true;
    this._dialogLine();
  },
  _dialogLine() {
    const D = this.dialog;
    if (D.idx >= D.queue.length) {
      D.active = false;
      document.getElementById('dialog').classList.add('hidden');
      document.getElementById('cine').classList.add('hidden');
      const cb = D.done; D.done = null;
      if (cb) cb();
      return;
    }
    const [name, text] = D.queue[D.idx];
    document.getElementById('dlgName').textContent = name;
    document.getElementById('dialog').classList.remove('hidden');
    document.getElementById('cine').classList.remove('hidden');
    D.text = text; D.shown = 0; D.t = 0;
  },
  dialogUpdate(dt) {
    const D = this.dialog;
    if (!D.active) return;
    D.t += dt;
    const want = Math.min(D.text.length, Math.floor(D.t / 0.016));
    if (want !== D.shown) {
      D.shown = want;
      document.getElementById('dlgText').textContent = D.text.slice(0, D.shown);
      if (D.shown % 3 === 0) Sound.ui();
    }
  },
  dialogAdvance() {
    const D = this.dialog;
    if (!D.active) return false;
    if (D.shown < D.text.length) { D.shown = D.text.length; D.t = 1e9; document.getElementById('dlgText').textContent = D.text; return true; }
    D.idx++;
    Sound.ui();
    this._dialogLine();
    return true;
  },
  dialogActive() { return this.dialog.active; },

  /* ---------------- shops & services ---------------- */
  shopOpen(kind) {
    const items = [];
    const pl = E.player;
    if (kind === 'gunshop' || kind === 'gunshop2') {
      for (const key of ['pistol', 'smg', 'shotgun']) {
        const w = WEAPONS[key], wst = pl.weapons[key];
        items.push({
          name: w.name, desc: wst.owned ? `DMG ${w.dmg} · mag ${w.mag} — buy ammo (+${w.mag * 2})` : `DMG ${w.dmg} · mag ${w.mag}`,
          price: wst.owned ? w.ammoPrice : w.price,
          can: !wst.owned || wst.reserve < w.mag * 6,
          buy() {
            if (!wst.owned) { wst.owned = true; UI.toast(`BOUGHT ${w.name}`, 'gold'); }
            else { wst.reserve += w.mag * 2; UI.toast(`+${w.mag * 2} ${w.name} AMMO`); }
            pl.cur = key;
          },
        });
      }
      items.push({ name: 'BODY ARMOR', desc: '+100 armor', price: 400, can: pl.armor < 100, buy() { pl.armor = 100; } });
    } else if (kind === 'hospital' || kind === 'hospital2') {
      items.push({ name: 'FULL HEAL', desc: 'patch you up, no questions', price: 100, can: pl.hp < 100, buy() { pl.hp = 100; } });
      items.push({ name: 'ARMOR PLATES', desc: '+50 armor', price: 250, can: pl.armor < 100, buy() { pl.armor = Math.min(100, pl.armor + 50); } });
    } else if (kind === 'garage' || kind === 'garage2') {
      items.push({ name: 'RESPRAY', desc: 'lose the heat, keep the car', price: 300, can: E.wanted.stars > 0, buy() { E.clearWanted(); UI.toast('HEAT CLEARED', 'gold'); } });
      items.push({ name: 'REPAIR', desc: 'fix your ride', price: 150, can: !!pl.inCar && pl.inCar.hp < pl.inCar.t.hp, buy() { pl.inCar.hp = pl.inCar.t.hp; pl.inCar.burning = 0; } });
    } else if (kind === 'apartment') {
      items.push({ name: 'SLEEP', desc: 'skip to morning, full heal', price: 0, can: true, buy() { E.timeH = 8; pl.hp = 100; UI.toast('you slept. the city moved on.'); } });
      items.push({ name: 'WARDROBE', desc: 'new jacket color', price: 50, can: true, buy() { const c = pick(SHIRTS); pl.look.shirt = c; UI.toast('FITS PERFECT'); } });
      items.push({ name: 'WATCH TV', desc: 'flip the radio on', price: 0, can: true, buy() { const on = Sound.radioToggle(); UI.radioShow(Sound.stationName()); } });
    }
    const box = document.getElementById('shopItems');
    box.innerHTML = '';
    document.getElementById('shopTitle').textContent = (City.specials[kind] && City.specials[kind].name) || 'SERVICE';
    for (const it of items) {
      const el = document.createElement('div');
      el.className = 'shopItem';
      el.innerHTML = `<div class="nm"><b>${it.name}</b><div>${it.desc}</div></div><div class="pr">${it.price ? fmt$(it.price) : 'FREE'}</div>`;
      const btn = document.createElement('button');
      btn.className = 'mbtn';
      btn.textContent = 'BUY';
      btn.disabled = !it.can || pl.cash < it.price;
      btn.onclick = () => {
        if (pl.cash < it.price) return;
        pl.cash -= it.price;
        it.buy();
        Sound.cash();
        this.shopOpen(kind);
        G.save();
      };
      el.appendChild(btn);
      box.appendChild(el);
    }
    document.getElementById('shopCash').textContent = 'your cash: ' + fmt$(pl.cash);
    G.setState('shop');
  },

  /* ---------------- achievements / stats ---------------- */
  achieve(id) {
    if (this.ach[id]) return;
    this.ach[id] = true;
    const def = this.achDefs.find(a => a[0] === id);
    if (def) { this.toast(`🏆 AWARD — ${def[1]}`, 'gold'); Sound.levelup(); }
    G.save();
  },
  checkAch() {
    const pl = E.player, st = E.stats;
    if (st.kills >= 1) this.achieve('first_blood');
    if (st.carsJack >= 1) this.achieve('jack');
    if (st.topSpeed >= 20.1) this.achieve('wheelman');
    if (st.dist > 10000) this.achieve('marathon');
    if (st.hits >= 25) this.achieve('sharp');
    if (E.wanted.stars >= 5) this.achieve('stars5');
    if (Story.shards >= 10) this.achieve('shards10');
    if (Story.shards >= 20) this.achieve('shards20');
    if (pl.cash >= 10000) this.achieve('rich');
    if (this.raceWon) this.achieve('race1');
    if (this.courierDone >= 5) this.achieve('courier5');
  },
  statsDraw() {
    const pl = E.player, st = E.stats;
    const rows = [
      ['CASH', fmt$(pl.cash)], ['KILLS', st.kills], ['HEADSHOTS', st.headshots],
      ['HITS', st.hits + ' / ' + st.shots], ['TOP SPEED', Math.round(st.topSpeed * 2.237) + ' mph'],
      ['DISTANCE', (st.dist / 1000).toFixed(1) + ' km'], ['CARS JACKED', st.carsJack],
      ['SHARDS', Story.shards + ' / 20'], ['MISSIONS', Story.completed + ' / 10'], ['FAME', Story.fame],
    ];
    let html = '<div class="awards" style="flex:1"><h3>AWARDS</h3>';
    for (const [id, name, desc] of this.achDefs) {
      html += `<div class="award ${this.ach[id] ? '' : 'locked'}">${this.ach[id] ? '🏆' : '🔒'} <b>${name}</b> — ${desc}</div>`;
    }
    html += '</div><div>';
    for (const [k, v] of rows) html += `<div class="stat"><b>${v}</b><span>${k}</span></div>`;
    html += '</div>';
    document.getElementById('statsGrid').innerHTML = html;
  },

  /* ---------------- death ---------------- */
  showDeath(word, sub) {
    document.getElementById('deathWord').textContent = word;
    document.getElementById('deathSub').textContent = sub;
    G.setState('dead');
  },
  respawn() {
    const pl = E.player;
    const kind = document.getElementById('deathWord').textContent === 'BUSTED' ? 'police' : 'hospital';
    const d = City.doorPos(kind.startsWith('pol') ? 'hospital' : 'hospital');
    pl.pos[0] = d[0]; pl.pos[2] = d[2]; pl.pos[1] = 0;
    pl.hp = 100; pl.dead = 0; pl.vel[0] = pl.vel[1] = pl.vel[2] = 0;
    pl.cash = Math.max(0, pl.cash - Math.floor(pl.cash * 0.1) - 50);
    pl.inCar = null;
    E.clearWanted();
    Sound.engineStop();
    G.setState('play');
    this.toast('you wake up patched and poorer');
  },

  /* ---------------- ending / credits ---------------- */
  credits() {
    const el = document.getElementById('mBig');
    // reuse mission screen for the finale
    document.getElementById('mSub').textContent = 'The city is awake. Every NPC is choosing.';
    document.getElementById('mReward').textContent = '';
    G.setState('mission');
  },

  /* ---------------- screens & menus ---------------- */
  showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    if (id) document.getElementById(id).classList.remove('hidden');
  },

  _wireMenus() {
    const click = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', () => { Sound.init(); Sound.ui(); fn(); }); };
    click('btnNew', () => G.newGame());
    click('btnContinue', () => { if (!G.load()) G.newGame(); });
    click('btnHow', () => this.showScreen('howto'));
    click('btnHow2', () => this.showScreen('howto'));
    click('btnHowBack', () => this.showScreen(G.state === 'pause' ? 'pause' : 'title'));
    click('btnSettingsT', () => { this._setBack = 'title'; this.showScreen('settings'); });
    click('btnSettingsP', () => { this._setBack = 'pause'; this.showScreen('settings'); });
    click('btnSetBack', () => this.showScreen(this._setBack || 'title'));
    click('btnAbout', () => this.showScreen('about'));
    click('btnAboutBack', () => this.showScreen('title'));
    click('btnResume', () => G.setState('play'));
    click('btnSave', () => { G.save(); this.toast('GAME SAVED'); });
    click('btnMap', () => { this.drawBigMap(); this.showScreen('mapUI'); });
    click('btnStats', () => { this.statsDraw(); this.showScreen('statsUI'); });
    click('btnStatsBack', () => this.showScreen('pause'));
    click('btnCheats', () => { this.showScreen('cheatUI'); document.getElementById('cheatInput').value = ''; });
    click('btnCheatBack', () => this.showScreen('pause'));
    click('btnCheatGo', () => G.cheat(document.getElementById('cheatInput').value));
    click('btnQuit', () => G.quitToTitle());
    click('btnRespawn', () => this.respawn());
    click('btnMCont', () => G.setState('play'));
    click('btnShopBack', () => G.setState('play'));
    document.getElementById('bigmap').addEventListener('click', (ev) => this.mapClick(ev));
    // continue button visibility
    try {
      const hasSave = !!localStorage.getItem('heavensgate_save');
      if (hasSave) document.getElementById('btnContinue').classList.remove('hidden');
    } catch (e) { /* storage unavailable */ }
  },

  _wireSettings() {
    const bind = (id, fn, fmt) => {
      const el = document.getElementById(id);
      if (!el) return;
      const ev = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(ev, () => fn(el));
      if (fmt) fmt(el);
    };
    bind('setQuality', el => G.setQuality(el.value));
    bind('setScale', el => { document.getElementById('setScaleV').textContent = el.value + '%'; G.setRenderScale(el.value / 100); });
    bind('setFov', el => { document.getElementById('setFovV').textContent = el.value + '°'; G.settings.fov = +el.value; });
    bind('setSens', el => { document.getElementById('setSensV').textContent = el.value + '%'; G.settings.sens = el.value / 100; });
    bind('setInvY', el => G.settings.invY = el.checked);
    bind('setVol', el => { document.getElementById('setVolV').textContent = el.value + '%'; Sound.volMaster = el.value / 100; Sound.applyVolumes(); });
    bind('setMus', el => { document.getElementById('setMusV').textContent = el.value + '%'; Sound.volMusic = el.value / 100; Sound.applyVolumes(); });
    bind('setSfx', el => { document.getElementById('setSfxV').textContent = el.value + '%'; Sound.volSfx = el.value / 100; Sound.applyVolumes(); });
    bind('setFps', el => { G.settings.showFps = el.checked; document.getElementById('fpsTag').classList.toggle('hidden', !el.checked); });
  },
};
