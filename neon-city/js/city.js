/* ============================================================
   HEAVEN'S GATE — city.js
   Procedural open city: districts, buildings, roads, props,
   special locations, collision spatial hash, ground data.
   ============================================================ */
'use strict';

const City = {
  N: 13,            // blocks per side
  CELL: 64,         // meters per block cell (block + road)
  ROAD_W: 16,       // road width
  HALF: 0,          // world half extent
  SEED: 20260827,

  blocks: null,     // [i][j] = {type, bld:[...], district}
  statics: [],      // static render instances {x,y,z,sx,sy,sz,yaw,r,g,b,mode,seed,emB,emN,neon:[r,g,b]|null}
  signs: [],        // text sign quads {x,y,z,yaw,w,h,cell,r,g,b,bright}
  colliders: [],    // AABBs [minx,miny,minz,maxx,maxy,maxz]
  hashCell: 32,
  hash: new Map(),  // "cx,cz" -> [colliderIdx...]
  lamps: [],        // {x,z} lamp head positions (for night glow)
  tlights: [],      // {x,z} intersection controllers
  trees: [],
  specials: {},     // kind -> {x,z,door:[x,z],name,sign}
  districts: ['DOWNTOWN', 'NEON STRIP', 'OLD TOWN', 'PALM HEIGHTS', 'THE DOCKS', 'GREENWAY'],
  shards: [],       // collectible positions
  beachX: 0,        // east of this = sand, then water
  stats: {},

  init(seed) {
    srand(seed ?? this.SEED);
    this.HALF = this.N * this.CELL / 2;
    this.beachX = this.HALF - this.CELL * 0.5;
    this.blocks = [];
    this.statics = []; this.signs = []; this.colliders = [];
    this.hash = new Map(); this.lamps = []; this.tlights = []; this.trees = [];
    this.parkCenters = [];
    this.shards = [];

    this._genBlocks();
    this._genBuildings();
    this._genProps();
    this._genSpecials();
    this._genShards();
    this._genLandmarks();
    this._buildHash();
    this._collectStats();
  },

  /* ---------------- layout ---------------- */
  _districtOf(i, j) {
    const c = (this.N - 1) / 2;
    const dx = i - c, dz = j - c;
    const r = Math.max(Math.abs(dx), Math.abs(dz));
    if (i >= this.N - 2) return 'THE DOCKS';
    if (r <= 1) return 'DOWNTOWN';
    if (j < c - 2) return 'OLD TOWN';
    if (j > c + 2) return 'PALM HEIGHTS';
    if (dx < 0) return 'NEON STRIP';
    return 'GREENWAY';
  },

  _genBlocks() {
    for (let i = 0; i < this.N; i++) {
      this.blocks[i] = [];
      for (let j = 0; j < this.N; j++) {
        const district = this._districtOf(i, j);
        let type = 'buildings';
        const r = hash2(i * 7 + 13, j * 11 + 71);
        if (district !== 'DOWNTOWN' && r < 0.12) type = 'park';
        else if (district === 'THE DOCKS' && r < 0.3) type = 'warehouses';
        this.blocks[i][j] = { type, district, bld: [] };
      }
    }
    // guarantee a central park
    const c = (this.N - 1) / 2 | 0;
    this.blocks[c + 2][c].type = 'park';
    this.blocks[c - 2][c - 3].type = 'park';
  },

  _blockRect(i, j) {
    const x0 = -this.HALF + i * this.CELL + this.ROAD_W / 2;
    const z0 = -this.HALF + j * this.CELL + this.ROAD_W / 2;
    const size = this.CELL - this.ROAD_W; // 48
    return { x0, z0, x1: x0 + size, z1: z0 + size, size };
  },

  _genBuildings() {
    const H = 1; // buildings sit on ground
    for (let i = 0; i < this.N; i++) for (let j = 0; j < this.N; j++) {
      const blk = this.blocks[i][j];
      const R = this._blockRect(i, j);
      if (blk.type === 'park') { this._genPark(i, j, R); continue; }
      if (blk.type === 'warehouses') { this._genWarehouses(i, j, R); continue; }

      const d = blk.district;
      let lots;
      if (d === 'DOWNTOWN') lots = (hash2(i, j) < 0.5) ? [R] : this._splitLots(R, 2);
      else lots = this._splitLots(R, hash2(i * 3, j * 5) < 0.6 ? 2 : 3);

      for (const lot of lots) {
        const m = 2.5; // margin
        const w = lot.x1 - lot.x0 - m * 2, dp = lot.z1 - lot.z0 - m * 2;
        if (w < 6 || dp < 6) continue;
        const bw = w * (0.72 + hash2(lot.x0 | 0, lot.z0 | 0) * 0.25);
        const bd = dp * (0.72 + hash2(lot.x0 | 0, (lot.z0 | 0) + 9) * 0.25);
        const cx = (lot.x0 + lot.x1) / 2, cz = (lot.z0 + lot.z1) / 2;

        let floors, base, hue;
        if (d === 'DOWNTOWN') {
          // Manhattan-style cluster: mostly 20-45F with rare supertalls
          const r2 = hash2(cx | 0, (cz | 0) + 4);
          floors = r2 < 0.1 ? 52 + (hash2(cx | 0, cz | 0) * 34 | 0) : 16 + (hash2(cx | 0, cz | 0) * 26 | 0);
          base = [0.14, 0.17, 0.24]; hue = [0.55, 0.78, 1.0]; // steel & glass
        }
        else if (d === 'NEON STRIP') { floors = 6 + (hash2(cx | 0, cz | 0) * 12 | 0); base = [0.20, 0.17, 0.26]; hue = [1.0, 0.8, 0.95]; }
        else if (d === 'OLD TOWN') { floors = 2 + (hash2(cx | 0, cz | 0) * 4 | 0); base = [0.32, 0.20, 0.16]; hue = [1.0, 0.82, 0.68]; } // brick brownstones
        else if (d === 'PALM HEIGHTS') { floors = 3 + (hash2(cx | 0, cz | 0) * 6 | 0); base = [0.30, 0.29, 0.26]; hue = [1.0, 0.98, 0.92]; } // cream villas
        else if (d === 'THE DOCKS') { floors = 1 + (hash2(cx | 0, cz | 0) * 2 | 0); base = [0.24, 0.24, 0.23]; hue = [0.85, 0.85, 0.8]; }
        else { floors = 5 + (hash2(cx | 0, cz | 0) * 9 | 0); base = [0.22, 0.24, 0.26]; hue = [0.85, 0.9, 0.95]; }

        const h = floors * 3.1;
        const col = [base[0] * hue[0], base[1] * hue[1], base[2] * hue[2]];
        // slight per-building tint jitter
        const jit = 0.85 + hash2((cx * 7) | 0, (cz * 3) | 0) * 0.3;
        col[0] *= jit; col[1] *= jit; col[2] *= jit;

        const seed = (hash2((cx * 13) | 0, (cz * 7) | 0) * 65535) | 0;
        // neon sign?
        let neon = null;
        if ((d === 'NEON STRIP' && hash2(seed, 3) < 0.55) || hash2(seed, 5) < 0.12) {
          neon = this._neonColor(seed);
        }
        this._addBuilding(cx, cz, bw, bd, h, col, seed, neon, d);
        blk.bld.push({ cx, cz, bw, bd, h });
      }
    }
  },

  _splitLots(R, n) {
    if (n === 1) return [R];
    const lots = [];
    if (n === 2) {
      if (hash2(R.x0 | 0, R.z0 | 0) < 0.5) {
        lots.push({ x0: R.x0, z0: R.z0, x1: R.x0 + R.size / 2, z1: R.z1 });
        lots.push({ x0: R.x0 + R.size / 2, z0: R.z0, x1: R.x1, z1: R.z1 });
      } else {
        lots.push({ x0: R.x0, z0: R.z0, x1: R.x1, z1: R.z0 + R.size / 2 });
        lots.push({ x0: R.x0, z0: R.z0 + R.size / 2, x1: R.x1, z1: R.z1 });
      }
    } else {
      const s = R.size / 2;
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        if (a === 1 && b === 1 && hash2(R.x0 | 0, R.z1 | 0) < 0.5) continue; // occasional plaza
        lots.push({ x0: R.x0 + a * s, z0: R.z0 + b * s, x1: R.x0 + (a + 1) * s, z1: R.z0 + (b + 1) * s });
      }
    }
    return lots;
  },

  _addBuilding(cx, cz, w, d, h, col, seed, neon, district) {
    // main body
    this.statics.push({
      x: cx, y: h / 2, z: cz, sx: w, sy: h, sz: d, yaw: 0,
      r: col[0], g: col[1], b: col[2], mode: 1, seed, emB: 0, emN: 0.06, neon,
    });
    this.addCollider([cx - w / 2, 0, cz - d / 2, cx + w / 2, h, cz + d / 2]);
    // roof cap (slightly inset, darker)
    this.statics.push({
      x: cx, y: h + 0.35, z: cz, sx: w * 0.94, sy: 0.7, sz: d * 0.94, yaw: 0,
      r: col[0] * 0.7, g: col[1] * 0.7, b: col[2] * 0.75, mode: 0, seed: 0, emB: 0, emN: 0, neon: null,
    });
    // rooftop details on taller buildings
    if (h > 40 && hash2(seed, 9) < 0.7) {
      this.statics.push({
        x: cx + (hash2(seed, 1) - 0.5) * w * 0.4, y: h + 3.2, z: cz + (hash2(seed, 2) - 0.5) * d * 0.4,
        sx: 2.2, sy: 5.2, sz: 2.2, yaw: 0,
        r: 0.12, g: 0.13, b: 0.16, mode: 0, seed: 0, emB: 0, emN: 0.3, neon: null,
      });
    }
    // neon sign quad on facade facing nearest road
    if (neon) {
      const side = (hash2(seed, 4) * 4) | 0; // 0:+z 1:-z 2:+x 3:-x
      const wy = Math.min(6 + (h - 6) * 0.4, h - 3);
      let sx = cx, sz = cz, yaw = 0;
      if (side === 0) { sz = cz + d / 2 + 0.15; yaw = 0; }
      else if (side === 1) { sz = cz - d / 2 - 0.15; yaw = Math.PI; }
      else if (side === 2) { sx = cx + w / 2 + 0.15; yaw = Math.PI / 2; }
      else { sx = cx - w / 2 - 0.15; yaw = -Math.PI / 2; }
      const words = 16;
      const cellI = (hash2(seed, 8) * words) | 0;
      this.signs.push({
        x: sx, y: wy, z: sz, yaw, w: Math.min(w * 0.8, 10), h: 1.9,
        cell: cellI, r: neon[0], g: neon[1], b: neon[2], bright: 1,
      });
    }
  },

  _neonColor(seed) {
    const palette = [[0.16, 0.95, 1.0], [1.0, 0.17, 0.84], [1.0, 0.62, 0.11], [0.62, 1.0, 0.17], [0.48, 0.17, 1.0]];
    return palette[(hash2(seed, 77) * palette.length) | 0];
  },

  _genPark(i, j, R) {
    const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
    if (!this.parkCenters) this.parkCenters = [];
    this.parkCenters.push({ x: cx, z: cz, block: [i, j] });
    for (let k = 0; k < 9; k++) {
      const tx = R.x0 + 4 + hash2(i * 31 + k, j) * (R.size - 8);
      const tz = R.z0 + 4 + hash2(i, j * 17 + k) * (R.size - 8);
      const palm = this._districtOf(i, j) === 'PALM HEIGHTS';
      this._addTree(tx, tz, palm);
    }
    // fountain
    this.statics.push({ x: cx, y: 0.6, z: cz, sx: 6, sy: 1.2, sz: 6, yaw: 0, r: 0.35, g: 0.36, b: 0.4, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
    this.statics.push({ x: cx, y: 1.7, z: cz, sx: 1.2, sy: 2.2, sz: 1.2, yaw: 0, r: 0.4, g: 0.42, b: 0.46, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
    this.addCollider([cx - 3.2, 0, cz - 3.2, cx + 3.2, 1.4, cz + 3.2]);
  },

  _genWarehouses(i, j, R) {
    const n = 2;
    for (let k = 0; k < n; k++) {
      const w = 14 + hash2(i + k, j) * 14, d = 10 + hash2(i, j + k * 3) * 8, h = 5 + hash2(k, i * j + 1) * 4;
      const cx = R.x0 + 4 + w / 2 + (k === 0 ? 0 : R.size - w - 8);
      const cz = R.z0 + 6 + d / 2 + hash2(i * k + 3, j) * (R.size - d - 14);
      const col = [0.28, 0.27, 0.25];
      this.statics.push({ x: cx, y: h / 2, z: cz, sx: w, sy: h, sz: d, yaw: 0, r: col[0], g: col[1], b: col[2], mode: 1, seed: (hash2(cx | 0, cz | 0) * 65535) | 0, emB: 0, emN: 0.05, neon: null });
      this.addCollider([cx - w / 2, 0, cz - d / 2, cx + w / 2, h, cz + d / 2]);
      // crates
      for (let c = 0; c < 3; c++) {
        const px = cx + (hash2(c, k) - 0.5) * (w + 6), pz = cz + (hash2(k, c + 9) - 0.5) * (d + 6);
        if (this.isRoad(px, pz)) continue;
        const s = 1.2 + hash2(c * 3, k) * 1.2;
        this.statics.push({ x: px, y: s / 2, z: pz, sx: s, sy: s, sz: s, yaw: hash2(c, k) * TAU, r: 0.45, g: 0.33, b: 0.2, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
        this.addCollider([px - s / 2, 0, pz - s / 2, px + s / 2, s, pz + s / 2]);
      }
    }
  },

  _addTree(x, z, palm) {
    if (this.isRoad(x, z)) return;
    if (palm) {
      this.statics.push({ x, y: 3.4, z, sx: 0.35, sy: 6.8, sz: 0.35, yaw: 0, r: 0.4, g: 0.3, b: 0.22, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * TAU;
        this.statics.push({
          x: x + Math.cos(a) * 1.3, y: 6.9, z: z + Math.sin(a) * 1.3,
          sx: 2.6, sy: 0.22, sz: 0.6, yaw: -a,
          r: 0.16, g: 0.5, b: 0.2, mode: 0, seed: 0, emB: 0, emN: 0, neon: null,
        });
      }
    } else {
      this.statics.push({ x, y: 1.6, z, sx: 0.5, sy: 3.2, sz: 0.5, yaw: 0, r: 0.35, g: 0.26, b: 0.2, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
      this.statics.push({ x, y: 4.1, z, sx: 3.4, sy: 2.6, sz: 3.4, yaw: hash2(x | 0, z | 0) * TAU, r: 0.13, g: 0.42, b: 0.17, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
      this.statics.push({ x, y: 5.6, z, sx: 2.2, sy: 1.4, sz: 2.2, yaw: hash2(x | 0, z | 0) * TAU, r: 0.16, g: 0.5, b: 0.2, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
    }
    this.trees.push({ x, z });
    const r = palm ? 0.5 : 1.8;
    this.addCollider([x - r, 0, z - r, x + r, 3, z + r]);
  },

  _genProps() {
    const lampSpacing = 32;
    // street lamps along every road line, both sides
    for (let k = 0; k <= this.N; k++) {
      const line = -this.HALF + k * this.CELL;
      for (let t = -this.HALF + lampSpacing / 2; t < this.HALF; t += lampSpacing) {
        if (this._nearIntersection(t)) continue;
        this._addLamp(line + this.ROAD_W / 2 - 0.7, t, Math.PI);      // east side of NS road
        this._addLamp(line - this.ROAD_W / 2 + 0.7, t + 16, 0);       // west side
        this._addLamp(t, line + this.ROAD_W / 2 - 0.7, Math.PI / 2);  // south side of EW road
        this._addLamp(t + 16, line - this.ROAD_W / 2 + 0.7, -Math.PI / 2);
      }
    }
    // traffic light poles at each intersection
    for (let a = 0; a <= this.N; a++) for (let b = 0; b <= this.N; b++) {
      this.tlights.push({ x: -this.HALF + a * this.CELL, z: -this.HALF + b * this.CELL });
    }
    // hydrants + benches on sidewalks
    for (let i = 0; i < this.N; i++) for (let j = 0; j < this.N; j++) {
      const R = this._blockRect(i, j);
      for (let k = 0; k < 2; k++) {
        const side = (hash2(i * 5 + k, j * 3) * 4) | 0;
        const t = 0.2 + hash2(i + k, j * 7) * 0.6;
        let px, pz;
        if (side === 0) { px = R.x0 + R.size * t; pz = R.z0 + 1.5; }
        else if (side === 1) { px = R.x0 + R.size * t; pz = R.z1 - 1.5; }
        else if (side === 2) { px = R.x0 + 1.5; pz = R.z0 + R.size * t; }
        else { px = R.x1 - 1.5; pz = R.z0 + R.size * t; }
        if (hash2(px | 0, pz | 0) < 0.5) {
          this.statics.push({ x: px, y: 0.35, z: pz, sx: 0.3, sy: 0.7, sz: 0.3, yaw: 0, r: 0.7, g: 0.12, b: 0.1, mode: 0, seed: 0, emB: 0, emN: 0.1, neon: null });
        } else {
          this.statics.push({ x: px, y: 0.45, z: pz, sx: 1.8, sy: 0.5, sz: 0.55, yaw: side < 2 ? 0 : Math.PI / 2, r: 0.25, g: 0.2, b: 0.18, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
        }
      }
    }
  },

  _addLamp(x, z, yaw) {
    if (Math.abs(x) > this.HALF || Math.abs(z) > this.HALF) return;
    if (this.isWater(x, z) || this.isSand(x, z)) return; // no lamps in the ocean
    this.statics.push({ x, y: 3.4, z, sx: 0.22, sy: 6.8, sz: 0.22, yaw, r: 0.2, g: 0.21, b: 0.24, mode: 0, seed: 0, emB: 0, emN: 0, neon: null });
    this.lamps.push({ x: x + Math.cos(yaw + Math.PI / 2) * 1.4, z: z + Math.sin(yaw + Math.PI / 2) * -1.4, yaw });
  },

  _nearIntersection(t) {
    const m = ((t + this.HALF) % this.CELL + this.CELL) % this.CELL;
    return m < 14 || m > this.CELL - 14;
  },

  /* ---------------- special locations ---------------- */
  _genSpecials() {
    const c = (this.N - 1) / 2;
    const place = (kind, i, j, name, signCell, color) => {
      const R = this._blockRect(i, j);
      const door = [R.x0 + R.size / 2, R.z1 + 1.2]; // door on south sidewalk
      // replace one lot with the special building
      const w = 18, d = 14, h = kind === 'bank' ? 26 : kind === 'hideout' ? 8 : 12;
      // dark neutral body — the neon color belongs to the stripe, windows and sign
      this.statics.push({
        x: R.x0 + R.size / 2, y: h / 2, z: R.z0 + R.size / 2, sx: w, sy: h, sz: d, yaw: 0,
        r: 0.21, g: 0.22, b: 0.25, mode: 2, seed: (hash2(i, j * 3) * 65535) | 0,
        emB: 0.03, emN: 0.07, neon: color,
      });
      this.addCollider([R.x0 + R.size / 2 - w / 2, 0, R.z0 + R.size / 2 - d / 2, R.x0 + R.size / 2 + w / 2, h, R.z0 + R.size / 2 + d / 2]);
      this.signs.push({
        x: R.x0 + R.size / 2, y: 5.4, z: R.z0 + R.size / 2 + d / 2 + 0.15, yaw: 0,
        w: Math.min(w * 0.85, 11), h: 2.1, cell: signCell, r: color[0], g: color[1], b: color[2], bright: 1,
      });
      this.specials[kind] = {
        x: R.x0 + R.size / 2, z: R.z0 + R.size / 2,
        door: [door[0], door[1]], name, district: this._districtOf(i, j),
      };
      if (!this._ensureNoOverlap) { /* colliders may overlap lot buildings slightly; acceptable */ }
    };
    place('apartment', c, c + 1, 'YOUR APARTMENT', 1, [1.0, 0.62, 0.11]);
    place('gunshop', c - 3, c - 1, 'AMMU-NATION', 5, [1.0, 0.17, 0.84]);
    place('gunshop2', c + 3, c + 2, 'AMMU-NATION WEST', 5, [1.0, 0.17, 0.84]);
    place('hospital', c - 2, c + 3, 'ST. MARIA MEDICAL', 15, [0.62, 1.0, 0.17]);
    place('hospital2', c + 2, c - 3, 'NEON CLINIC', 15, [0.62, 1.0, 0.17]);
    place('garage', c + 4, c - 2, 'RESPRAY GARAGE', 14, [0.16, 0.95, 1.0]);
    place('garage2', c - 4, c + 2, 'RESPRAY GARAGE E', 14, [0.16, 0.95, 1.0]);
    place('bank', c, c - 2, 'ANGEL CITY BANK', 4, [1.0, 0.85, 0.2]);
    place('club', c - 1, c - 4, 'CLUB VOLT', 2, [0.48, 0.17, 1.0]);
    place('hideout', c + 2, c + 4, 'THE HIDEOUT', 3, [0.62, 1.0, 0.17]);
    place('devroom', c + 1, c + 1, '???', 11, [0.16, 0.95, 1.0]);
  },

  _genShards() {
    // 20 collectibles hidden around the city: on sidewalks, parks, rooftops (low), docks
    let placed = 0, guard = 0;
    while (placed < 20 && guard++ < 500) {
      const i = randi(0, this.N - 1), j = randi(0, this.N - 1);
      const R = this._blockRect(i, j);
      const x = R.x0 + 2 + rand() * (R.size - 4);
      const z = R.z0 + 2 + rand() * (R.size - 4);
      if (this.isRoad(x, z)) continue;
      let ok = true;
      for (const b of this.blocks[i][j].bld) {
        if (Math.abs(x - b.cx) < b.bw / 2 + 2 && Math.abs(z - b.cz) < b.bd / 2 + 2) { ok = false; break; }
      }
      if (!ok) continue;
      this.shards.push({ x, y: 1.2, z, taken: false });
      placed++;
    }
  },

  /* ---------------- landmarks: the skyline a real city has ---------------- */
  _genLandmarks() {
    this.landmark = {};
    const S = (o) => this.statics.push(Object.assign({ yaw: 0, mode: 0, seed: 0, emB: 0, emN: 0, neon: null }, o));

    // ---- SANTA PIER: boardwalk over the east beach with a ferris wheel at the end.
    // Aligned with the EW street at z=-96 so no lot buildings intrude into the corridor.
    const pz = -96;
    const x0 = this.beachX - 6, x1 = this.HALF + 18;
    const deckY = 2.7;
    // access steps (0.45m rise each — walkable via step-up)
    for (let s = 0; s < 6; s++) {
      const sx = x0 + 2 + s * 1.6;
      S({ x: sx + 0.8, y: 0.45 * (s + 1) / 2, z: pz, sx: 1.6, sy: 0.45 * (s + 1), sz: 8 });
      this.addCollider([sx, 0, pz - 4, sx + 1.6, 0.45 * (s + 1), pz + 4]);
    }
    // deck segments + pilings + rails
    const segs = Math.ceil((x1 - (x0 + 10.4)) / 8);
    for (let k = 0; k < segs; k++) {
      const sx = x0 + 10.4 + k * 8, sw = Math.min(8, x1 - sx);
      if (sw <= 0.5) break;
      S({ x: sx + sw / 2, y: deckY - 0.25, z: pz, sx: sw, sy: 0.5, sz: 9, r: 0.42, g: 0.3, b: 0.2 });
      this.addCollider([sx, deckY - 0.5, pz - 4.5, sx + sw, deckY, pz + 4.5]);
      for (const dz of [-4, 4]) S({ x: sx + sw / 2, y: deckY / 2 - 0.6, z: pz + dz, sx: 0.5, sy: deckY - 0.7, sz: 0.5, r: 0.25, g: 0.18, b: 0.13 });
      for (const dz of [-4.3, 4.3]) S({ x: sx + sw / 2, y: deckY + 0.55, z: pz + dz, sx: sw, sy: 0.12, sz: 0.12, r: 0.5, g: 0.36, b: 0.25 });
    }
    // wheel metadata (drawn per-frame with rotation by the renderer)
    const wx = Math.min(x1 - 10, this.HALF + 8);
    this.landmark.wheel = { x: wx, y: 17, z: pz, r: 12 };
    for (const dz of [-1.6, 1.6]) this.addCollider([wx - 6, 0, pz + dz - 0.8, wx + 6, 2.4, pz + dz + 0.8]);

    // ---- DOWNTOWN OBELISK plaza
    {
      const c = ((this.N - 1) / 2) | 0;
      const R = this._blockRect(c, c);
      const ox = (R.x0 + R.x1) / 2, oz = (R.z0 + R.z1) / 2;
      S({ x: ox, y: 0.5, z: oz, sx: 14, sy: 1, sz: 14, r: 0.62, g: 0.6, b: 0.56 });          // plaza base
      S({ x: ox, y: 1.4, z: oz, sx: 6, sy: 1.8, sz: 6, r: 0.7, g: 0.68, b: 0.64 });          // plinth
      S({ x: ox, y: 16, z: oz, sx: 2.4, sy: 28, sz: 2.4, r: 0.78, g: 0.76, b: 0.72 });       // shaft
      S({ x: ox, y: 31, z: oz, sx: 1.4, sy: 3, sz: 1.4, r: 0.82, g: 0.8, b: 0.76 });         // pyramidion
      this.addCollider([ox - 1.2, 0, oz - 1.2, ox + 1.2, 32, oz + 1.2]);
      this.landmark.obelisk = { x: ox, z: oz };
    }

    // ---- OLD TOWN clock tower
    {
      const R = this._blockRect(2, ((this.N - 1) / 2) | 0);
      const tx = (R.x0 + R.x1) / 2, tz = (R.z0 + R.z1) / 2;
      S({ x: tx, y: 11, z: tz, sx: 6, sy: 22, sz: 6, r: 0.36, g: 0.24, b: 0.18 });
      S({ x: tx, y: 23.2, z: tz, sx: 7, sy: 1.6, sz: 7, r: 0.3, g: 0.2, b: 0.15 });
      S({ x: tx, y: 25.4, z: tz, sx: 5.2, sy: 3.4, sz: 5.2, r: 0.42, g: 0.3, b: 0.22 });
      S({ x: tx, y: 27.9, z: tz, sx: 2.2, sy: 2.6, sz: 2.2, r: 0.85, g: 0.78, b: 0.5 });     // spire
      this.addCollider([tx - 3, 0, tz - 3, tx + 3, 22, tz + 3]);
      this.landmark.clock = { x: tx, z: tz };
    }

    // ---- GREENWAY park pond (in the guaranteed central park)
    if (this.parkCenters && this.parkCenters[0]) {
      const p = this.parkCenters[0];
      S({ x: p.x, y: 0.06, z: p.z, sx: 18, sy: 0.12, sz: 13, r: 0.12, g: 0.3, b: 0.45, emB: 0.05, emN: 0.1 });
      // rim stones
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * Math.PI * 2;
        S({ x: p.x + Math.cos(a) * 9.5, y: 0.35, z: p.z + Math.sin(a) * 7, sx: 1.4, sy: 0.7, sz: 1.1, r: 0.45, g: 0.44, b: 0.42 });
      }
      this.landmark.pond = { x: p.x, z: p.z };
    }

    // ---- DOCKS: container stacks + two gantry cranes
    const contCols = [[0.55, 0.16, 0.12], [0.14, 0.3, 0.5], [0.5, 0.42, 0.12], [0.2, 0.38, 0.22], [0.45, 0.45, 0.46]];
    let ci = 0;
    for (let i = this.N - 2; i < this.N; i++) {
      for (let j = 0; j < this.N; j += 3) {
        const R = this._blockRect(i, j);
        for (let k = 0; k < 3; k++) {
          const cx = R.x0 + 6 + k * 14, cz = R.z0 + 8 + hash2(i + k, j) * (R.size - 18);
          if (this.isRoad(cx, cz)) continue;
          const stack = 1 + ((hash2(k, i * 7 + j) * 3) | 0);
          for (let s = 0; s < stack; s++) {
            const col = contCols[(ci + k + s) % contCols.length];
            S({ x: cx, y: 1.3 + s * 2.6, z: cz, sx: 9, sy: 2.6, sz: 3.2, yaw: hash2(k, s) < 0.3 ? Math.PI / 2 : 0, r: col[0], g: col[1], b: col[2] });
          }
          ci++;
        }
      }
    }
    for (const [i, j] of [[this.N - 1, 1], [this.N - 2, this.N - 3]]) {
      const R = this._blockRect(i, j);
      const gx = (R.x0 + R.x1) / 2, gz = (R.z0 + R.z1) / 2;
      for (const [lx, lz] of [[-8, -3], [8, -3], [-8, 3], [8, 3]]) S({ x: gx + lx, y: 9, z: gz + lz, sx: 1.2, sy: 18, sz: 1.2, r: 0.75, g: 0.45, b: 0.1 });
      S({ x: gx, y: 18.8, z: gz, sx: 20, sy: 1.6, sz: 8, r: 0.78, g: 0.47, b: 0.11 });       // top beam
      S({ x: gx, y: 17.4, z: gz, sx: 1, sy: 1.6, sz: 9, r: 0.2, g: 0.2, b: 0.22 });          // trolley
      for (const [lx, lz] of [[-8, -3], [8, -3], [-8, 3], [8, 3]]) this.addCollider([gx + lx - 0.8, 0, gz + lz - 0.8, gx + lx + 0.8, 18, gz + lz + 0.8]);
    }
  },

  /* ---------------- collision ---------------- */
  addCollider(box) {
    this.colliders.push(box);
  },
  _buildHash() {
    this.hash.clear();
    const cs = this.hashCell;
    for (let idx = 0; idx < this.colliders.length; idx++) {
      const b = this.colliders[idx];
      const x0 = Math.floor(b[0] / cs), x1 = Math.floor(b[3] / cs);
      const z0 = Math.floor(b[2] / cs), z1 = Math.floor(b[5] / cs);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const key = cx + ',' + cz;
        let arr = this.hash.get(key);
        if (!arr) { arr = []; this.hash.set(key, arr); }
        arr.push(idx);
      }
    }
  },
  _qResult: [],
  queryColliders(minx, minz, maxx, maxz) {
    const cs = this.hashCell;
    const res = this._qResult; res.length = 0;
    const seen = new Set();
    for (let cx = Math.floor(minx / cs); cx <= Math.floor(maxx / cs); cx++) {
      for (let cz = Math.floor(minz / cs); cz <= Math.floor(maxz / cs); cz++) {
        const arr = this.hash.get(cx + ',' + cz);
        if (!arr) continue;
        for (const idx of arr) {
          if (!seen.has(idx)) { seen.add(idx); res.push(this.colliders[idx]); }
        }
      }
    }
    return res;
  },

  /* highest walkable surface below maxY at (x,z) — decks, roofs, steps (0 = terrain) */
  topAt(x, z, maxY, r = 0.35) {
    let top = 0;
    const boxes = this.queryColliders(x - r, z - r, x + r, z + r);
    for (const b of boxes) {
      if (b[1] > maxY) continue;
      if (b[4] <= top) continue;
      if (x < b[0] - r || x > b[3] + r || z < b[2] - r || z > b[5] + r) continue;
      top = b[4];
    }
    return top;
  },

  /* circle vs static colliders; resolves position, returns hit normal & impact.
     feetY makes it height-aware: colliders at/below foot level are walkable, head-high bases are pass-under. */
  resolveCircle(px, pz, r, outPos, outN, feetY = 0) {
    let hit = false;
    outN[0] = 0; outN[1] = 0;
    const boxes = this.queryColliders(px - r - 1, pz - r - 1, px + r + 1, pz + r + 1);
    for (const b of boxes) {
      if (b[4] < feetY + 0.45) continue; // at/below foot level: walkable surface, not a wall
      if (b[1] > feetY + 1.8) continue;  // base well above the head: pass under (piers, arches)
      const cx = clamp(px, b[0], b[3]);
      const cz = clamp(pz, b[2], b[5]);
      const dx = px - cx, dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        hit = true;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const nx = dx / d, nz = dz / d;
          px = cx + nx * r; pz = cz + nz * r;
          outN[0] += nx; outN[1] += nz;
        } else {
          // center inside box: push out along smallest penetration axis
          const pushL = px - b[0] + r, pushR = b[3] - px + r;
          const pushB = pz - b[2] + r, pushT = b[5] - pz + r;
          const m = Math.min(pushL, pushR, pushB, pushT);
          if (m === pushL) { px = b[0] - r; outN[0] -= 1; }
          else if (m === pushR) { px = b[3] + r; outN[0] += 1; }
          else if (m === pushB) { pz = b[2] - r; outN[1] -= 1; }
          else { pz = b[5] + r; outN[1] += 1; }
        }
      }
    }
    // world bounds (water acts as wall for simplicity of gameplay)
    const lim = this.HALF + 26;
    if (px < -lim) { px = -lim; outN[0] += 1; hit = true; }
    if (px > lim) { px = lim; outN[0] -= 1; hit = true; }
    if (pz < -lim) { pz = -lim; outN[1] += 1; hit = true; }
    if (pz > lim) { pz = lim; outN[1] -= 1; hit = true; }
    outPos[0] = px; outPos[1] = pz;
    return hit;
  },

  /* ray march through spatial hash, slab-test boxes; returns min t or -1 */
  rayColliders(ox, oy, oz, dx, dy, dz, maxT) {
    const cs = this.hashCell;
    let best = -1;
    const step = cs * 0.9;
    const seen = new Set();
    for (let t = 0; t <= maxT + step; t += step) {
      const px = ox + dx * Math.min(t, maxT), pz = oz + dz * Math.min(t, maxT);
      const cx = Math.floor(px / cs), cz = Math.floor(pz / cs);
      for (let ax = -1; ax <= 1; ax++) for (let az = -1; az <= 1; az++) {
        const arr = this.hash.get((cx + ax) + ',' + (cz + az));
        if (!arr) continue;
        for (const idx of arr) {
          if (seen.has(idx)) continue;
          seen.add(idx);
          const b = this.colliders[idx];
          if (b[4] < 0.5) continue;
          const hit = rayAABB(ox, oy, oz, dx, dy, dz, b, maxT);
          if (hit >= 0 && (best < 0 || hit < best)) best = hit;
        }
      }
      if (best >= 0 && best < t) break; // already found closer hit
    }
    return best;
  },

  /* ---------------- queries ---------------- */
  isRoad(x, z) {
    const fx = ((x + this.HALF) % this.CELL + this.CELL) % this.CELL;
    const fz = ((z + this.HALF) % this.CELL + this.CELL) % this.CELL;
    const hw = this.ROAD_W / 2;
    return fx < hw || fx > this.CELL - hw || fz < hw || fz > this.CELL - hw;
  },
  isWater(x, z) {
    return x > this.beachX + 22 || Math.abs(x) > this.HALF + 22 || Math.abs(z) > this.HALF + 22;
  },
  isSand(x, z) {
    return x > this.beachX && !this.isWater(x, z);
  },
  districtAt(x, z) {
    if (this.isSand(x, z) || this.isWater(x, z)) return 'SUNSET BEACH';
    const i = clamp(Math.floor((x + this.HALF) / this.CELL), 0, this.N - 1);
    const j = clamp(Math.floor((z + this.HALF) / this.CELL), 0, this.N - 1);
    return this.blocks[i][j].district;
  },
  randomRoadPos(out) {
    const axis = rand() < 0.5 ? 0 : 1; // 0: travels along x, 1: along z
    const line = -this.HALF + randi(1, this.N - 1) * this.CELL; // avoid outermost
    const lane = (this.ROAD_W / 2) - 3.5; // right-hand lane offset sign applied by dir
    const t = rand(-this.HALF + 20, this.HALF - 20);
    const dir = rand() < 0.5 ? 1 : -1;
    const laneOff = 3.5 * dir;
    out.axis = axis; out.dir = dir; out.t = t; out.line = line; out.laneOff = laneOff;
    if (axis === 0) { out.x = t; out.z = line + laneOff; }
    else { out.z = t; out.x = line - laneOff; }
    return out;
  },
  randomSidewalkPos(out) {
    const i = randi(0, this.N - 1), j = randi(0, this.N - 1);
    const R = this._blockRect(i, j);
    const side = randi(0, 3), t = rand(0.15, 0.85);
    if (side === 0) { out.x = R.x0 + R.size * t; out.z = R.z0 + 1.2; }
    else if (side === 1) { out.x = R.x0 + R.size * t; out.z = R.z1 - 1.2; }
    else if (side === 2) { out.x = R.x0 + 1.2; out.z = R.z0 + R.size * t; }
    else { out.x = R.x1 - 1.2; out.z = R.z0 + R.size * t; }
    return out;
  },
  // world pos of a door marker (slightly outside building, on sidewalk)
  doorPos(kind) {
    const s = this.specials[kind];
    return s ? [s.door[0], 0, s.door[1]] : [0, 0, 0]; // 3-vector: safe for distXZ
  },

  /* traffic light state: cycle 12s — 0-5: NS green, 5-6 all red, 6-11: EW green, 11-12 all red */
  tlGreenNS(t) {
    const m = t % 12;
    return m < 5;
  },

  _collectStats() {
    let bld = 0;
    for (const row of this.blocks) for (const b of row) bld += b.bld.length;
    this.stats = {
      buildings: bld, statics: this.statics.length, signs: this.signs.length,
      colliders: this.colliders.length, lamps: this.lamps.length,
      tlights: this.tlights.length, trees: this.trees.length, shards: this.shards.length,
      areaKm2: ((this.N * this.CELL + 100) / 1000) ** 2,
    };
  },

  /* ground type texture for renderer (1 texel per block) */
  makeGroundTexture() {
    const S = 64, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const img = g.createImageData(S, S);
    // channel R encodes block type: 0=lot(concrete), 153=grass, 120=sand, 200=water
    for (let i = 0; i < this.N; i++) for (let j = 0; j < this.N; j++) {
      const blk = this.blocks[i][j];
      let t = 0;
      if (blk.type === 'park') t = 153;
      const px = i * 4, py = j * 4;
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
        const o = ((py + b) * S + (px + a)) * 4;
        img.data[o] = t; img.data[o + 1] = 0; img.data[o + 2] = 0; img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  },
};
