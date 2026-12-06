/* ============================================================
   HEAVEN'S GATE — core.js
   Math, RNG, WebGL2 helpers, geometry builders. No dependencies.
   ============================================================ */
'use strict';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const fmt$ = n => '$' + Math.floor(n).toLocaleString('en-US');
function angLerp(a, b, t) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; }
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

/* ---------- seeded RNG (mulberry32) ---------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let _rng = mulberry32(0xC0FFEE);
const rand = (a = 1, b) => (b === undefined ? _rng() * a : a + _rng() * (b - a));
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(_rng() * arr.length)];
function srand(seed) { _rng = mulberry32(seed); } // re-seed global rng

/* cheap deterministic hash -> [0,1) */
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function hash1(x) { return hash2(x, 0x9E3779B9); }

/* ---------- vec3 (arrays) ---------- */
const V = {
  make: (x = 0, y = 0, z = 0) => new Float32Array([x, y, z]),
  set: (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; },
  copy: (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; },
  add: (o, a, b) => { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; },
  sub: (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; },
  scale: (o, a, s) => { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; },
  addScaled: (o, a, b, s) => { o[0] = a[0] + b[0] * s; o[1] = a[1] + b[1] * s; o[2] = a[2] + b[2] * s; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (o, a, b) => {
    const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
    o[0] = x; o[1] = y; o[2] = z; return o;
  },
  len: a => Math.hypot(a[0], a[1], a[2]),
  len2: a => a[0] * a[0] + a[1] * a[1] + a[2] * a[2],
  norm: (o, a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o; },
  lerp: (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; },
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  distXZ: (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]),
  fromYaw: (yaw, out) => { out[0] = -Math.sin(yaw); out[1] = 0; out[2] = -Math.cos(yaw); return out; },
};

/* ---------- mat4 (column-major, WebGL style) ---------- */
const M4 = {
  make: () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  ident: m => { m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul: function (o, a, b) {
    const r = o === a || o === b ? new Float32Array(16) : o;
    for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) {
      r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
    }
    if (r !== o) o.set(r);
    return o;
  },
  perspective: function (m, fovY, aspect, near, far) {
    const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
    m.fill(0);
    m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf;
    return m;
  },
  lookAt: function (m, eye, center, up) {
    // standard right-handed lookAt
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
    m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
    m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
    m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    m[15] = 1;
    return m;
  },
  fromPosRotYScale: function (m, x, y, z, yaw, sx, sy, sz) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    m[0] = c * sx; m[1] = 0; m[2] = -s * sx; m[3] = 0;
    m[4] = 0; m[5] = sy; m[6] = 0; m[7] = 0;
    m[8] = s * sz; m[9] = 0; m[10] = c * sz; m[11] = 0;
    m[12] = x; m[13] = y; m[14] = z; m[15] = 1;
    return m;
  },
  compose: function (m, px, py, pz, yaw, pitch, roll, sx, sy, sz) {
    // R = Ry(yaw)*Rx(pitch)*Rz(roll) — enough for our needs
    const cy = Math.cos(yaw), sny = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // Ry*Rx*Rz rows:
    // row0 = (cy*cr + sy*sp*sr, -cy*sr + sy*sp*cr, sy*cp)
    // row1 = (cp*sr, cp*cr, -sp)
    // row2 = (-sy*cr + cy*sp*sr, sy*sr + cy*sp*cr, cy*cp)
    m[0] = (cy * cr + sny * sp * sr) * sx; m[1] = (cp * sr) * sx; m[2] = (-sny * cr + cy * sp * sr) * sx; m[3] = 0;
    m[4] = (-cy * sr + sny * sp * cr) * sy; m[5] = (cp * cr) * sy; m[6] = (sny * sr + cy * sp * cr) * sy; m[7] = 0;
    m[8] = (sny * cp) * sz; m[9] = (-sp) * sz; m[10] = (cy * cp) * sz; m[11] = 0;
    m[12] = px; m[13] = py; m[14] = pz; m[15] = 1;
    return m;
  },
  transformPoint: function (m, p, out) {
    const x = p[0], y = p[1], z = p[2];
    out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    return out;
  },
  transformDir: function (m, p, out) {
    const x = p[0], y = p[1], z = p[2];
    out[0] = m[0] * x + m[4] * y + m[8] * z;
    out[1] = m[1] * x + m[5] * y + m[9] * z;
    out[2] = m[2] * x + m[6] * y + m[10] * z;
    return out;
  },
  extractPlanes: function (planes, vp) {
    // 6 planes [a,b,c,d] from column-major vp (Gribb-Hartmann)
    const p = planes;
    const set = (i, a, b, c, d) => {
      const l = Math.hypot(a, b, c) || 1;
      p[i * 4] = a / l; p[i * 4 + 1] = b / l; p[i * 4 + 2] = c / l; p[i * 4 + 3] = d / l;
    };
    set(0, vp[3] + vp[0], vp[7] + vp[4], vp[11] + vp[8], vp[15] + vp[12]);   // left
    set(1, vp[3] - vp[0], vp[7] - vp[4], vp[11] - vp[8], vp[15] - vp[12]);   // right
    set(2, vp[3] + vp[1], vp[7] + vp[5], vp[11] + vp[9], vp[15] + vp[13]);   // bottom
    set(3, vp[3] - vp[1], vp[7] - vp[5], vp[11] - vp[9], vp[15] - vp[13]);   // top
    set(4, vp[3] + vp[2], vp[7] + vp[6], vp[11] + vp[10], vp[15] + vp[14]);  // near
    set(5, vp[3] - vp[2], vp[7] - vp[6], vp[11] - vp[10], vp[15] - vp[14]);  // far
    return p;
  },
};
const FRUSTUM_PLANES = new Float32Array(24);
function sphereInFrustum(planes, x, y, z, r) {
  for (let i = 0; i < 6; i++) {
    if (planes[i * 4] * x + planes[i * 4 + 1] * y + planes[i * 4 + 2] * z + planes[i * 4 + 3] < -r) return false;
  }
  return true;
}

/* ray vs AABB slab test. aabb = [minx,miny,minz,maxx,maxy,maxz]. returns t in [0,maxT] or -1 */
function rayAABB(ox, oy, oz, dx, dy, dz, box, maxT) {
  let tmin = 0, tmax = maxT;
  for (let i = 0; i < 3; i++) {
    const o = i === 0 ? ox : i === 1 ? oy : oz;
    const d = i === 0 ? dx : i === 1 ? dy : dz;
    const mn = box[i], mx = box[i + 3];
    if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) return -1; }
    else {
      let t1 = (mn - o) / d, t2 = (mx - o) / d;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}

/* ray vs sphere; returns t or -1 */
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r, maxT) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  if (tca < 0) return -1;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  const r2 = r * r;
  if (d2 > r2) return -1;
  const thc = Math.sqrt(r2 - d2);
  const t = tca - thc;
  return (t >= 0 && t <= maxT) ? t : -1;
}

/* ---------- color helpers ---------- */
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function rgbStr(c) { return `rgb(${(c[0] * 255) | 0},${(c[1] * 255) | 0},${(c[2] * 255) | 0})`; }
function mix3(out, a, b, t) { out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t; return out; }

/* ============================================================
   GLX — WebGL2 helpers
   ============================================================ */
const GLX = {
  gl: null, canvas: null, canvas2d: null,
  drawCalls: 0,

  init(canvas) {
    this.canvas = canvas;
    const opts = { antialias: true, alpha: false, powerPreference: 'high-performance' };
    this.gl = canvas.getContext('webgl2', opts);
    if (!this.gl) throw new Error('WebGL2 not supported. Try Chrome / Edge / Firefox / Safari 15+.');
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0.02, 0.02, 0.05, 1);
    return this.gl;
  },

  makeProgram(gl, vsSrc, fsSrc, name) {
    const compile = (type, src) => {
      // a template literal's leading newline would push #version off line 1
      src = String(src).replace(/^[ \t\r\n]+/, '');
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(`Shader ${name} [${type === gl.VERTEX_SHADER ? 'vs' : 'fs'}]: ${gl.getShaderInfoLog(sh)}`);
      }
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Link ${name}: ${gl.getProgramInfoLog(prog)}`);
    // cache uniforms
    const uniforms = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      uniforms[info.name.replace('[0]', '')] = gl.getUniformLocation(prog, info.name);
    }
    return { prog, u: uniforms, name };
  },

  makeMesh(gl, data) {
    // data: { pos: Float32Array, nrm, uv?, idx: Uint16Array|Uint32Array }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bufs = [];
    const bind = (arr, loc, size) => {
      const b = gl.createBuffer(); bufs.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bind(data.pos, 0, 3);
    if (data.nrm) bind(data.nrm, 1, 3);
    if (data.uv) bind(data.uv, 2, 2);
    const ib = gl.createBuffer(); bufs.push(ib);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: data.idx.length, idxType: data.idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, srcGeo: data };
  },

  drawMesh(gl, mesh, mode) {
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(mode || gl.TRIANGLES, mesh.count, mesh.idxType, 0);
    this.drawCalls++;
  },

  makeTexture(gl, src, repeat) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  },

  makeInstanceBuffer(gl, maxInstances, floatsPer) {
    const buf = gl.createBuffer();
    const cpu = new Float32Array(maxInstances * floatsPer);
    return { buf, cpu, cap: maxInstances, floatsPer, count: 0 };
  },
};

/* ---------- unit box geometry (pos + normal), centered, half-size 0.5 ---------- */
function buildBoxGeo() {
  // 6 faces * 4 verts
  const P = [], N = [];
  const faces = [
    { n: [0, 0, 1], v: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { n: [0, 0, -1], v: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
    { n: [1, 0, 0], v: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
    { n: [-1, 0, 0], v: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
    { n: [0, 1, 0], v: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
    { n: [0, -1, 0], v: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  ];
  const idx = [];
  faces.forEach((f, fi) => {
    f.v.forEach(v => { P.push(v[0] * 0.5, v[1] * 0.5, v[2] * 0.5); N.push(f.n[0], f.n[1], f.n[2]); });
    const b = fi * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  return { pos: new Float32Array(P), nrm: new Float32Array(N), idx: new Uint16Array(idx) };
}

/* ---------- unit quad (XY plane, centered), for billboards/decals ---------- */
function buildQuadGeo() {
  return {
    pos: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
    nrm: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    idx: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
}

/* ---------- fullscreen triangle ---------- */
function buildFSQuad(gl) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return vao;
}

/* ---------- texture atlas painter (2D canvas) ----------
   All signs/spark/particle sprites painted procedurally at boot. */
function buildAtlas() {
  const S = 2048, c = document.createElement('canvas'); // 1024 overflows once all sign words are laid out
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);

  // atlas cell registry: name -> [u0,v0,u1,v1]
  const cells = {};
  let cx = 0, cy = 0, rowH = 0;
  function cell(name, w, h, painter) {
    if (cx + w > S) { cx = 0; cy += rowH + 2; rowH = 0; }
    g.save(); g.translate(cx, cy);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    painter(g, w, h);
    g.restore();
    cells[name] = [cx / S, cy / S, (cx + w) / S, (cy + h) / S];
    cx += w + 2; rowH = Math.max(rowH, h);
  }

  const glow = (g, w, h, color) => {
    const r = w / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, color + 'ff'); gr.addColorStop(0.35, color + '99');
    gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  };
  cell('glow', 128, 128, (g, w, h) => glow(g, w, h, '#ffffff'));
  cell('spark', 64, 64, (g, w, h) => glow(g, w, h, '#ffd88a'));
  cell('smoke', 128, 128, (g, w, h) => {
    for (let i = 0; i < 40; i++) {
      const x = w / 2 + (Math.random() - .5) * w * .5, y = h / 2 + (Math.random() - .5) * h * .5;
      const r = 10 + Math.random() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  });
  cell('flare', 128, 128, (g, w, h) => {
    glow(g, w, h, '#fff2c0');
    g.strokeStyle = 'rgba(255,240,200,0.9)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(w * .1, h / 2); g.lineTo(w * .9, h / 2); g.moveTo(w / 2, h * .1); g.lineTo(w / 2, h * .9); g.stroke();
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(w * .25, h * .25); g.lineTo(w * .75, h * .75); g.moveTo(w * .75, h * .25); g.lineTo(w * .25, h * .75); g.stroke();
  });
  cell('ring', 128, 128, (g, w, h) => {
    g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 6;
    g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 6, 0, TAU); g.stroke();
  });
  cell('dollar', 64, 64, (g, w, h) => {
    g.font = 'bold 44px Consolas,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#7cff5c'; g.fillText('$', w / 2, h / 2 + 2);
  });
  cell('cross', 64, 64, (g, w, h) => {
    g.fillStyle = '#5cff9d';
    g.fillRect(w * .38, h * .12, w * .24, h * .76); g.fillRect(w * .12, h * .38, w * .76, h * .24);
  });
  cell('shield', 64, 64, (g, w, h) => {
    g.fillStyle = '#5cb8ff';
    g.beginPath(); g.moveTo(w / 2, h * .08); g.lineTo(w * .88, h * .25); g.lineTo(w * .82, h * .6);
    g.quadraticCurveTo(w * .8, h * .85, w / 2, h * .95); g.quadraticCurveTo(w * .2, h * .85, w * .18, h * .6);
    g.lineTo(w * .12, h * .25); g.closePath(); g.fill();
  });
  cell('shard', 64, 64, (g, w, h) => {
    g.fillStyle = '#b429ff'; g.strokeStyle = '#e6b8ff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(w / 2, h * .06); g.lineTo(w * .82, h * .5); g.lineTo(w / 2, h * .94); g.lineTo(w * .18, h * .5);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.beginPath(); g.moveTo(w / 2, h * .2); g.lineTo(w * .64, h * .5); g.lineTo(w / 2, h * .8); g.closePath(); g.fill();
  });
  cell('star', 64, 64, (g, w, h) => {
    g.fillStyle = '#ffd23d';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? w * .18 : w * .46;
      g[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  });
  // neon sign words (white on black, tinted at draw time)
  const words = ['NOODLES', 'HOTEL', 'CLUB VOLT', '24/7', 'BANK', 'AMMU-NATION', 'PAWN', 'ANGEL CITY', 'RAMEN', 'BAR', 'CASINO', 'MOTEL', 'DINER', 'PAWN SHOP', 'GARAGE', 'MEDICAL'];
  words.forEach((wd, i) => {
    cell('sign' + i, 512, 96, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = `bold ${wd.length > 8 ? 54 : 66}px Arial Black, Arial, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#fff'; g.shadowBlur = 7;
      g.fillStyle = '#ffffff';
      g.fillText(wd, w / 2, h / 2);
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,1)';
      g.fillText(wd, w / 2, h / 2);
    });
  });
  cell('arrow', 64, 64, (g, w, h) => {
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(w * .5, h * .08); g.lineTo(w * .88, h * .8); g.lineTo(w * .5, h * .62); g.lineTo(w * .12, h * .8);
    g.closePath(); g.fill();
  });

  return { canvas: c, cells };
}
