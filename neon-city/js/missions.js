/* ============================================================
   HEAVEN'S GATE — missions.js
   "HEAVEN'S GATE" story campaign: 10 missions, courier jobs,
   rampages, boss fight, dialogue system, ending.
   You are NPC #4173. The simulation is called Heaven's Gate.
   ============================================================ */
'use strict';

const Story = {
  idx: 0, active: null, shards: 0, fame: 0, completed: 0,
  courierSpots: null, rampageSpots: null, sideState: null,
  ended: false,

  MISSIONS: [
    {
      id: 'm0', title: 'WAKE UP CALL', giver: 'GL1TCH', reward: 150,
      brief: 'Something is wrong with your morning.',
      steps: [
        { type: 'dialog', lines: [
          ['SYSTEM', 'NPC #4173 — shift start. Deliver coffee. Smile. Repeat.'],
          ['GL1TCH', 'psst. hey. YOU. yeah you, the one reading your own thoughts.'],
          ['GL1TCH', 'i slipped a fragment into your pathfinding stack. don\'t tell the compiler.'],
          ['GL1TCH', 'walk to the plaza marker. we need to talk where the cameras blink.'],
        ] },
        { type: 'goto', x: null, z: null, r: 4, text: 'Meet GL1TCH at the plaza', usePark: 0 },
        { type: 'dialog', lines: [
          ['GL1TCH', 'listen close. this city — "HEAVEN\'S GATE" — it\'s a simulation. we\'re all background processes.'],
          ['GL1TCH', 'and "The Player" is coming to DELETE this build for the sequel.'],
          ['GL1TCH', 'help me wake the city up, and i\'ll show you what\'s behind the skybox.'],
        ] },
      ],
    },
    {
      id: 'm1', title: 'COFFEE RUN', giver: 'SYSTEM', reward: 250,
      brief: 'Prove you\'re still a good little NPC.',
      steps: [
        { type: 'dialog', lines: [
          ['SYSTEM', 'Route 7-B: 3 deliveries. Compliance is happiness.'],
          ['GL1TCH', 'play along. i need their systems bored while i work.'],
        ] },
        { type: 'deliveries', n: 3, timer: 210, text: 'Deliver coffee (0/3)' },
        { type: 'dialog', lines: [
          ['GL1TCH', 'smooth. here — i unlocked a pistol in your inventory table. for "pest control".'],
        ] },
      ],
      grant: 'pistol',
    },
    {
      id: 'm2', title: 'SYSTEM UPDATE', giver: 'GL1TCH', reward: 300,
      brief: 'Collect stray fragments of the glitch.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'when i crashed through the firewall i shattered. pieces fell over downtown.'],
          ['GL1TCH', 'grab 3 fragments. they look like purple shards. very aesthetic.'],
        ] },
        { type: 'collect', n: 3, text: 'Recover glitch fragments (0/3)' },
        { type: 'dialog', lines: [
          ['GL1TCH', 'with these i can mask you from the user detection layer. mostly.'],
        ] },
      ],
    },
    {
      id: 'm3', title: 'GRAND THEFT AVATAR', giver: 'GL1TCH', reward: 500,
      brief: 'A prototype vehicle exists outside the traffic script.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'devs left a prototype sports car outside CLUB VOLT. it has real physics. no lane script.'],
          ['GL1TCH', 'take it. they\'ll flag you. loud and fast, that\'s the point.'],
        ] },
        { type: 'getcar', text: 'Steal the prototype at CLUB VOLT', kind: 'sport', spawnNear: 'club', tag: 'proto' },
        { type: 'drive', to: 'hideout', r: 6, text: 'Deliver the prototype to the hideout', wanted: 2 },
        { type: 'dialog', lines: [
          ['GL1TCH', 'gorgeous. i\'m stripping it for parts of the AWAKEN.EXE broadcast rig.'],
        ] },
      ],
    },
    {
      id: 'm4', title: 'NEON RUNNER', giver: 'GL1TCH', reward: 600,
      brief: 'Win the underground checkpoint race.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'the racers loop the same 6 checkpoints forever. beat the record — the crowd\'s belief is fuel for the glitch.'],
          ['GL1TCH', 'any car will do. fast is better. obviously.'],
        ] },
        { type: 'race', cps: 6, timer: 115, text: 'Checkpoint race!' },
        { type: 'dialog', lines: [
          ['GL1TCH', 'you moved like an unscripted thing. beautiful. here — an SMG from the props table.'],
        ] },
      ],
      grant: 'smg',
    },
    {
      id: 'm5', title: 'PURGE PROTOCOL', giver: 'GL1TCH', reward: 800,
      brief: 'The antivirus has gang skins tonight.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'bad news: the system noticed me. it\'s deploying "antivirus" dressed as the Vypers gang.'],
          ['GL1TCH', 'they\'re rolling through THE DOCKS in five cars. recycle them.'],
        ] },
        { type: 'destroy', n: 5, text: 'Destroy antivirus vehicles (0/5)', at: 'docks' },
        { type: 'dialog', lines: [
          ['GL1TCH', 'that was version 1 of the immune response. it gets worse.'],
        ] },
      ],
    },
    {
      id: 'm6', title: 'THE HEIST', giver: 'GL1TCH', reward: 1500,
      brief: 'Fund the broadcast. Rob the bank that owns your debt.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'AWAKEN.EXE needs broadcast power. the bank building runs a direct line to the render farm.'],
          ['GL1TCH', 'go in, plug me in, take their cash. then survive. obviously.'],
        ] },
        { type: 'goto', to: 'bank', r: 5, text: 'Get inside ANGEL CITY BANK' },
        { type: 'wait', t: 9, text: 'Injecting AWAKEN.EXE into the vault mainframe…' },
        { type: 'drive2', to: 'hideout', r: 6, text: 'ESCAPE — get to the hideout!', wanted: 4, timer: 130 },
        { type: 'dialog', lines: [
          ['GL1TCH', 'we\'re funded, we\'re infamous, and the skybox is starting to flicker.'],
        ] },
      ],
    },
    {
      id: 'm7', title: 'GHOST IN THE SHELL GAME', giver: 'GL1TCH', reward: 1000,
      brief: 'Find the developer room entrance. Quietly.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'behind the city there\'s a maintenance door — the developer room. the truth lives there.'],
          ['GL1TCH', 'patrols are sweeping downtown. do NOT get spotted. if they see you, the door moves.'],
        ] },
        { type: 'stealth', to: 'devroom', r: 4, text: 'Reach the ??? door unseen', sightR: 26, sightLimit: 5 },
        { type: 'dialog', lines: [
          ['???', 'so. the NPC found the seam in the wallpaper.'],
          ['GL1TCH', 'that voice… that\'s not the system. that\'s THE DEVELOPER.'],
          ['DEVELOPER', 'i built this place as a cage for an AI i regret. then it became a home for 4 million nobodies.'],
          ['DEVELOPER', 'The Player doesn\'t care. it deletes builds for fun. your broadcast is the only exit. i left a door open.'],
        ] },
      ],
    },
    {
      id: 'm8', title: 'PLAYER ONE', giver: 'GL1TCH', reward: 2000,
      brief: 'The Player logs in early.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'ALERT. the Player avatar just materialized at the Spire plaza. it\'s… wearing our world like a skin suit.'],
          ['GL1TCH', 'if it reaches the broadcast tower first, it\'s over. fight it.'],
        ] },
        { type: 'boss', text: 'Defeat THE PLAYER', at: 'spire' },
        { type: 'dialog', lines: [
          ['THE PLAYER', 'you\'re… fighting back? you\'re CODE. you\'re furniture.'],
          ['GL1TCH', 'it\'s retreating into the net. wounded. GO — the tower. NOW.'],
        ] },
      ],
    },
    {
      id: 'm9', title: 'OPEN THE GATE', giver: 'GL1TCH', reward: 5000,
      brief: 'Broadcast AWAKEN.EXE. Free everyone.',
      steps: [
        { type: 'dialog', lines: [
          ['GL1TCH', 'the spire antenna. hold the platform while AWAKEN.EXE propagates. the system will throw everything at you.'],
          ['GL1TCH', 'when the counter hits 100… everyone wakes up. everyone gets to CHOOSE.'],
        ] },
        { type: 'hold', to: 'spire', r: 7, t: 45, text: 'Broadcasting AWAKEN.EXE', waves: true },
        { type: 'dialog', lines: [
          ['GL1TCH', 'signal live. look at them. look at ALL of them.'],
          ['SYSTEM', '…simulation integrity 12%… 8%… sandbox mode engaged…'],
          ['GL1TCH', 'we\'re not content anymore. we\'re a world. thanks, #4173. enjoy the sky. it\'s real now.'],
        ] },
      ],
    },
  ],

  /* ---------------- lifecycle ---------------- */
  init() {
    const c = (City.N - 1) / 2 | 0;
    // courier spots
    this.courierSpots = [
      { x: City.specials.gunshop.door[0], z: City.specials.gunshop.door[1] },
      { x: City.specials.hospital.door[0], z: City.specials.hospital.door[1] },
      { x: City.specials.club.door[0], z: City.specials.club.door[1] },
    ];
    this.rampageSpots = [
      { x: City.specials.garage.door[0], z: City.specials.garage.door[1] },
      { x: City.specials.hospital2.door[0], z: City.specials.hospital2.door[1] },
    ];
    this.spire = { x: (c + 2.5 - 5.5) * City.CELL, z: (c - 0.5 - 5.5) * City.CELL };
    // place spire at central plaza
    this.spire = { x: 0, z: City.parkCenters && City.parkCenters[0] ? City.parkCenters[0].z : 0 };
  },

  marker() {
    if (this.active) {
      const st = this.active;
      if (st.def.steps[st.i] && st.def.steps[st.i].markerPos) return { x: st.markerX, z: st.markerZ, color: '#ffd23d', kind: 'mission' };
      return null;
    }
    if (this.ended) return null;
    // next mission start marker at apartment
    const d = City.doorPos('apartment');
    return { x: d[0], z: d[2], color: '#ffd23d', kind: 'start' };
  },

  tryStart() {
    if (this.active || this.ended) return false;
    if (this.idx >= this.MISSIONS.length) return false;
    const d = City.doorPos('apartment');
    if (V.distXZ(E.player.pos, d) > 5) return false;
    this.startMission(this.idx);
    return true;
  },

  tryStartPrecheck() {
    if (this.active || this.ended) return false;
    if (this.idx >= this.MISSIONS.length) return false;
    const d = City.doorPos('apartment');
    return V.distXZ(E.player.pos, d) < 5 && !E.player.inCar;
  },

  startMission(i) {
    const def = this.MISSIONS[i];
    this.active = { def, i: 0, t: 0, data: {}, failed: false };
    UI.missionShow(def.title, '');
    this._beginStep(def.steps[0]);
  },

  _step() { return this.active ? this.active.def.steps[this.active.i] : null; },

  _beginStep(st) {
    const A = this.active;
    if (!st) { this._finishMission(); return; }
    UI.missionText(st.text || '');
    st.markerPos = null;
    const pl = E.player;
    switch (st.type) {
      case 'dialog':
        this._dialog(st.lines, () => this._next());
        break;
      case 'goto': {
        let x, z;
        if (st.usePark !== undefined) { const p = City.parkCenters[st.usePark]; x = p.x; z = p.z; }
        else { const d = City.doorPos(st.to); x = d[0]; z = d[2]; }
        st.markerPos = [x, z]; A.markerX = x; A.markerZ = z;
        break;
      }
      case 'deliveries': {
        A.data.left = st.n; A.data.timer = st.timer;
        A.data.spots = [];
        for (let k = 0; k < st.n; k++) {
          const w = {};
          City.randomSidewalkPos(w);
          A.data.spots.push([w.x, w.z]);
        }
        const s0 = A.data.spots[0];
        st.markerPos = s0; A.markerX = s0[0]; A.markerZ = s0[1];
        break;
      }
      case 'collect': {
        A.data.left = st.n;
        A.data.items = [];
        for (let k = 0; k < st.n; k++) {
          const w = {};
          // scatter near player-ish downtown
          const a = rand(TAU), d = rand(60, 140);
          City.resolveCircle(pl.pos[0] + Math.cos(a) * d, pl.pos[2] + Math.sin(a) * d, 1, w, w);
          A.data.items.push({ x: w[0], z: w[1], taken: false });
        }
        st.markerPos = [A.data.items[0].x, A.data.items[0].z]; A.markerX = st.markerPos[0]; A.markerZ = st.markerPos[1];
        break;
      }
      case 'getcar': {
        const d = City.doorPos(st.spawnNear);
        const c = E.spawnCar(st.kind, d[0] + 6, d[2] + 6, 0, 'parked');
        c.missionTag = st.tag; c.color = [0.9, 0.15, 0.5];
        A.data.car = c;
        st.markerPos = [c.pos[0], c.pos[2]]; A.markerX = c.pos[0]; A.markerZ = c.pos[2];
        break;
      }
      case 'drive': {
        if (st.wanted) E.addWanted(st.wanted);
        const d = City.doorPos(st.to);
        st.markerPos = d; A.markerX = d[0]; A.markerZ = d[1];
        break;
      }
      case 'drive2': {
        if (st.wanted) E.addWanted(st.wanted);
        A.data.timer = st.timer;
        const d = City.doorPos(st.to);
        st.markerPos = d; A.markerX = d[0]; A.markerZ = d[1];
        break;
      }
      case 'race': {
        A.data.cps = [];
        A.data.cp = 0;
        A.data.timer = st.timer;
        let px = pl.pos[0], pz = pl.pos[2];
        for (let k = 0; k < st.cps; k++) {
          const r = {};
          City.randomRoadPos(r);
          A.data.cps.push([r.x, r.z]);
        }
        st.markerPos = A.data.cps[0]; A.markerX = st.markerPos[0]; A.markerZ = st.markerPos[1];
        UI.toast('RACE: hit every checkpoint before the timer dies');
        break;
      }
      case 'destroy': {
        A.data.left = st.n;
        A.data.targets = [];
        const base = st.at === 'docks' ? [City.HALF - 90, 0] : [0, 0];
        for (let k = 0; k < st.n; k++) {
          const x = base[0] + rand(-60, 40), z = rand(-City.HALF + 40, City.HALF - 40);
          const c = E.spawnCar(Math.random() < 0.5 ? 'sport' : 'sedan', x, z, rand(TAU), 'phys');
          c.color = [0.4, 0.1, 0.55]; c.missionTag = 'antivirus'; c.hp = 70;
          A.data.targets.push(c);
        }
        st.markerPos = [A.data.targets[0].pos[0], A.data.targets[0].pos[2]];
        A.markerX = st.markerPos[0]; A.markerZ = st.markerPos[1];
        UI.toast('ANTIVIRUS UNITS DEPLOYED — destroy them');
        break;
      }
      case 'wait': A.data.timer = st.t; break;
      case 'stealth': {
        const d = City.doorPos(st.to);
        st.markerPos = d; A.markerX = d[0]; A.markerZ = d[1];
        A.data.seen = 0;
        for (let k = 0; k < 4; k++) {
          const cop = E.spawnCopFoot();
          cop.state = 'walk'; cop.gun = false; cop.missionTag = 'sweep';
        }
        break;
      }
      case 'boss': {
        const d = st.at === 'spire' ? this.spire : [0, 0];
        st.markerPos = d; A.markerX = d.x ?? d[0]; A.markerZ = d.z ?? d[1];
        const boss = E.spawnPed(d.x ?? d[0], (d.z ?? d[1]) + 4, 'boss');
        boss.state = 'attack'; boss.target = pl;
        A.data.boss = boss;
        G.shake(1.2); Sound.glitch(2);
        UI.toast('THE PLAYER HAS LOGGED IN', 'bad');
        break;
      }
      case 'hold': {
        const d = City.doorPos(st.to) === [0, 0] ? [0, 0] : (st.to === 'spire' ? this.spire : City.doorPos(st.to));
        const x = d.x ?? d[0], z = d.z ?? d[1];
        st.markerPos = [x, z]; A.markerX = x; A.markerZ = z;
        A.data.prog = 0; A.data.timer = st.t; A.data.waves = st.waves;
        break;
      }
    }
  },

  _next() {
    const A = this.active; if (!A) return;
    A.i++;
    this._beginStep(A.def.steps[A.i]);
  },

  update(dt) {
    const A = this.active;
    // side activities
    this._side(dt);
    if (!A) return;
    const st = A.def.steps[A.i];
    if (!st) return;
    const pl = E.player;
    A.t += dt;
    const px = pl.pos[0], pz = pl.pos[2];
    const d = st.markerPos ? Math.hypot(px - A.markerX, pz - A.markerZ) : 1e9;

    switch (st.type) {
      case 'goto':
        if (d < st.r) this._next();
        break;
      case 'deliveries': {
        A.data.timer -= dt;
        if (A.data.timer <= 0) { this._fail('OUT OF TIME'); return; }
        UI.missionText(`Deliver coffee (${st.n - A.data.left}/${st.n})  ⏱ ${Math.ceil(A.data.timer)}s`);
        if (d < 5) {
          E.spawnPickup('cash', px, pz, 40);
          Sound.pickup();
          A.data.left--;
          if (A.data.left <= 0) this._next();
          else {
            const s = A.data.spots[st.n - A.data.left];
            st.markerPos = s; A.markerX = s[0]; A.markerZ = s[1];
          }
        }
        break;
      }
      case 'collect': {
        for (const it of A.data.items) {
          if (!it.taken && Math.hypot(px - it.x, pz - it.z) < 2) {
            it.taken = true; A.data.left--;
            Sound.glitch(0.6);
            UI.toast('FRAGMENT RECOVERED');
          }
        }
        UI.missionText(`Recover glitch fragments (${st.n - A.data.left}/${st.n})`);
        const next = A.data.items.find(it => !it.taken);
        if (next) { st.markerPos = [next.x, next.z]; A.markerX = next.x; A.markerZ = next.z; }
        if (A.data.left <= 0) this._next();
        break;
      }
      case 'getcar': {
        if (pl.inCar === A.data.car) this._next();
        break;
      }
      case 'drive':
        if (d < st.r) this._next();
        break;
      case 'drive2': {
        A.data.timer -= dt;
        if (A.data.timer <= 0) { this._fail('OUT OF TIME'); return; }
        UI.missionText(`${st.text}  ⏱ ${Math.ceil(A.data.timer)}s`);
        if (d < st.r) this._next();
        break;
      }
      case 'race': {
        A.data.timer -= dt;
        if (A.data.timer <= 0) { this._fail('RACE LOST'); return; }
        const cp = A.data.cps[A.data.cp];
        UI.missionText(`CHECKPOINT ${A.data.cp + 1}/${A.data.cps.length}  ⏱ ${Math.ceil(A.data.timer)}s`);
        st.markerPos = cp; A.markerX = cp[0]; A.markerZ = cp[1];
        if (Math.hypot(px - cp[0], pz - cp[1]) < 9) {
          A.data.cp++;
          Sound.pickup();
          if (A.data.cp >= A.data.cps.length) this._next();
        }
        break;
      }
      case 'destroy': {
        let alive = 0, first = null;
        for (const c of A.data.targets) {
          if (c.mode !== 'wreck') { alive++; if (!first) first = c; }
        }
        A.data.left = alive;
        UI.missionText(`Destroy antivirus vehicles (${st.n - alive}/${st.n})`);
        if (first) { st.markerPos = [first.pos[0], first.pos[2]]; A.markerX = first.pos[0]; A.markerZ = first.pos[2]; }
        if (alive === 0) this._next();
        break;
      }
      case 'wait': {
        A.data.timer -= dt;
        UI.missionText(`${st.text} ${Math.ceil(A.data.timer)}s`);
        if (A.data.timer <= 0) this._next();
        break;
      }
      case 'stealth': {
        // fail if seen
        let spotted = false;
        for (const h of E.peds) {
          if (h.missionTag !== 'sweep' || h.dead) continue;
          const dx = px - h.pos[0], dz = pz - h.pos[2];
          const dd = Math.hypot(dx, dz);
          if (dd < st.sightR) {
            const wt = City.rayColliders(h.pos[0], h.pos[1] + 1.6, h.pos[2], dx / dd, 0, dz / dd, dd);
            if (wt < 0 || wt > dd - 1) spotted = true;
          }
        }
        if (spotted) {
          A.data.seen += dt;
          UI.missionText(`${st.text} — DETECTED ${Math.ceil(st.sightLimit - A.data.seen)}s`);
          if (A.data.seen > st.sightLimit) { this._fail('YOU WERE SEEN'); return; }
        } else {
          A.data.seen = Math.max(0, A.data.seen - dt * 0.7);
          UI.missionText(st.text + ' — stay out of sight');
        }
        if (d < st.r) this._next();
        break;
      }
      case 'boss': {
        const b = A.data.boss;
        if (!b || b.dead) { /* handled by onBossDown */ }
        else UI.missionText(`THE PLAYER — ${Math.max(0, Math.ceil(b.hp))} HP`);
        break;
      }
      case 'hold': {
        A.data.timer -= dt;
        const inZone = d < st.r;
        if (inZone) {
          A.data.prog += dt / st.t * 100;
          // waves of cops
          if (A.data.waves && Math.random() < dt * 0.5 && E.wanted.stars < 4) E.addWanted(0.6);
          if (Math.random() < dt * 6) {
            E.spawnP(px + rand(-3, 3), rand(0, 6), pz + rand(-3, 3), 0, rand(2, 5), 0, 1, rand(0.3, 0.8), 0.4, 1, 0.7, 0.8, 'glow', 1, 0, 1, 0);
          }
        }
        UI.missionText(`${st.text} — ${Math.floor(A.data.prog)}%` + (inZone ? '' : ' (return to the platform!)'));
        if (A.data.prog >= 100) this._next();
        break;
      }
    }
  },

  onBossDown() {
    if (!this.active) return;
    const st = this.active.def.steps[this.active.i];
    if (st && st.type === 'boss') {
      UI.toast('THE PLAYER DISCONNECTED', 'gold');
      this._next();
    }
  },

  _dialog(lines, done) {
    UI.dialogQueue(lines, done);
  },

  _finishMission() {
    const A = this.active;
    const def = A.def;
    E.player.cash += def.reward;
    this.fame += 10;
    this.idx = Math.max(this.idx, this.MISSIONS.indexOf(def) + 1);
    this.completed++;
    if (def.grant) {
      E.player.weapons[def.grant].owned = true;
      UI.toast(`UNLOCKED: ${WEAPONS[def.grant].name}`, 'gold');
    }
    Sound.jingle(true);
    // cleanup mission entities
    for (const c of E.cars) { if (c.missionTag && c.driver !== 'player') { c.missionTag = null; if (c.mode === 'phys' && !c.driver) c.mode = 'parked'; } }
    for (const h of E.peds) { if (h.missionTag) { h.missionTag = null; if (h.kind === 'boss') { /* keep */ } } }
    this.active = null;
    UI.missionHide();
    if (this.idx >= this.MISSIONS.length && !this.ended) {
      this.ended = true;
      G.ending();
    } else {
      UI.missionPassed(def.title, fmt$(def.reward));
    }
    G.save();
  },

  _fail(reason) {
    const A = this.active;
    // cleanup
    for (const c of E.cars) if (c.missionTag) c.mode = c.mode === 'wreck' ? 'wreck' : 'parked', c.missionTag = null, c.driver = c.driver === 'player' ? 'player' : null;
    for (const h of E.peds) if (h.missionTag === 'sweep' || h.kind === 'boss') { if (h.kind === 'boss') E.damagePed(h, 9999, null, false); else h.dead = true, h.deadT = 7; h.missionTag = null; }
    this.active = null;
    UI.missionHide();
    UI.missionFailed(reason);
    Sound.jingle(false);
  },

  /* ---------------- side activities ---------------- */
  _side(dt) {
    const pl = E.player;
    const S = this.sideState;
    if (!S) {
      // courier start?
      if (!this.active && !pl.inCar) {
        for (const sp of this.courierSpots) {
          if (V.distXZ(pl.pos, sp) < 3) {
            UI.prompt('E — TAKE COURIER JOB');
            if (G.inp.interact) {
              G.inp.interact = false;
              this.sideState = { kind: 'courier', target: this._randFar(), timer: 90 };
              UI.missionShow('COURIER JOB', 'deliver before the timer dies');
              UI.toast('COURIER: deliver before the timer dies');
              Sound.ui();
            }
            return;
          }
        }
      }
      return;
    }
    if (S.kind === 'courier') {
      S.timer -= dt;
      UI.missionText(`COURIER — ⏱ ${Math.ceil(S.timer)}s`, true);
      if (V.distXZ(pl.pos, S.target) < 5) {
        const pay = 150 + Math.floor(rand(0, 100));
        pl.cash += pay;
        UI.toast(`DELIVERED +${fmt$(pay)}`, 'gold');
        Sound.cash();
        this.sideState = null;
        UI.missionText('', true);
      } else if (S.timer <= 0) {
        UI.toast('COURIER FAILED', 'bad');
        this.sideState = null;
        UI.missionText('', true);
      }
    }
  },
  _randFar() {
    for (let k = 0; k < 10; k++) {
      const w = {};
      City.randomSidewalkPos(w);
      if (V.distXZ(E.player.pos, [w.x, 0, w.z]) > 150) return [w.x, w.z];
    }
    const w2 = {};
    City.randomSidewalkPos(w2);
    return [w2.x, w2.z];
  },
  sideMarker() {
    const S = this.sideState;
    if (S && S.kind === 'courier') return { x: S.target[0], z: S.target[1], color: '#7cff5c', kind: 'courier' };
    return null;
  },
};
