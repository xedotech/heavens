/* ============================================================
   NEON CITY: AWAKENING — render.js
   Custom WebGL2 forward renderer.
   Pipelines: sky, ground, instanced boxes (static+dynamic),
   instanced quads (decals/billboards/signs, 3 blend groups),
   lines, post-processing FBO. Day/night environment system.
   ============================================================ */
'use strict';

const Renderer = {
  gl: null, canvas: null,
  W: 0, H: 0, scale: 1,
  drawCalls: 0, instancesDrawn: 0,

  /* pools of per-frame records (reused, zero GC) */
  _dyn: [], _dynN: 0, _dynCap: 4096,
  _qDark: [], _qDarkN: 0,
  _qAlpha: [], _qAlphaN: 0,
  _qAdd: [], _qAddN: 0,
  _quadCap: 4096,
  _lineData: null, _lineN: 0, _lineCap: 8192,

  VP: M4.make(), P: M4.make(), Vm: M4.make(),
  camPos: V.make(), camYaw: 0, camPitch: 0, camFov: 78,
  camRight: V.make(), camUp: V.make(), camFwd: V.make(),

  env: null,

  /* ------------------------------------------------ init */
  init(canvas) {
    this.canvas = canvas;
    const gl = GLX.init(canvas);
    this.gl = gl;

    const boxGeo = buildBoxGeo();
    this.boxMesh = GLX.makeMesh(gl, boxGeo);
    const quadGeo = buildQuadGeo();
    this.quadMesh = GLX.makeMesh(gl, quadGeo);
    this.fsTri = buildFSQuad(gl);

    // atlas
    this.atlas = buildAtlas();
    this.atlasTex = GLX.makeTexture(gl, this.atlas.canvas, false);

    // ---- box program
    this.boxProg = GLX.makeProgram(gl, `
      #version 300 es
      layout(location=0) in vec3 aPos;
      layout(location=1) in vec3 aNrm;
      layout(location=2) in vec4 iM0;
      layout(location=3) in vec4 iM1;
      layout(location=4) in vec4 iM2;
      layout(location=5) in vec4 iM3;
      layout(location=6) in vec4 iColor;
      layout(location=7) in vec4 iParams;
      layout(location=8) in vec4 iNeon;
      uniform mat4 uVP;
      out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vP; out vec4 vNeon;
      void main(){
        mat4 M = mat4(iM0, iM1, iM2, iM3);
        // tapered limbs: iParams.w = top-width factor (1 = plain box)
        float tp = mix(1.0, iParams.w, aPos.y + 0.5);
        vec3 p = vec3(aPos.x * tp, aPos.y, aPos.z * tp);
        vec4 w = M * vec4(p, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(M) * aNrm);
        vC = iColor; vP = iParams; vNeon = iNeon;
        gl_Position = uVP * w;
      }`, `
      #version 300 es
      precision highp float;
      in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vP; in vec4 vNeon;
      uniform vec3 uSunDir, uSunCol, uAmbSky, uAmbGnd, uFogCol, uCamPos;
      uniform float uFogDen, uNight, uTime;
      out vec4 frag;
      float hash(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
      void main(){
        vec3 n = normalize(vN);
        vec3 col = vC.rgb;
        float emiss = vC.w;
        float mode = vP.x, seed = vP.y;
        vec3 emisCol = vec3(1.0);
        if (mode > 0.5 && abs(n.y) < 0.5) {
          float u = (abs(n.x) > abs(n.z)) ? vW.z : vW.x;
          float v = vW.y;
          float cw = u / 3.0, fl = v / 3.1;
          vec2 cell = floor(vec2(cw, fl));
          vec2 f = fract(vec2(cw, fl));
          // glass curtain-wall towers (strong blue-relative base) get near-continuous glazing
          float glass = step(col.r * 1.35, col.b);
          float wx0 = mix(0.22, 0.05, glass), wx1 = mix(0.78, 0.95, glass);
          float wy0 = mix(0.28, 0.08, glass), wy1 = mix(0.76, 0.96, glass);
          float win = step(wx0, f.x) * step(f.x, wx1) * step(wy0, f.y) * step(f.y, wy1) * step(3.3, v);
          float h1 = hash(cell + seed * 13.7);
          float lit = step(h1, mix(0.05, 0.28, uNight));
          vec3 wCol = mix(vec3(1.0, 0.82, 0.5), vec3(0.55, 0.8, 1.0), step(0.55, hash(cell + seed * 7.1)));
          // by day glass reflects the sky, by night it goes dark until lit
          vec3 winCol = mix(col * 0.5, vec3(0.32, 0.44, 0.55), glass * (1.0 - uNight) * 0.85);
          col = mix(col, winCol, win);
          if (win * lit > 0.5) { emiss = max(emiss, 0.55 + 0.45 * uNight); emisCol = wCol; }
          if (v < 3.3) {
            col *= 1.35;
            float stripe = step(2.5, v) * step(v, 3.15);
            if (vNeon.a > 0.5) {
              emiss = max(emiss, stripe * (0.5 + 0.7 * uNight));
              emisCol = vNeon.rgb;
              col = mix(col, vNeon.rgb, stripe * 0.55);
            } else {
              emiss = max(emiss, stripe * 0.25 * uNight);
            }
          }
        } else if (abs(n.y) > 0.5) {
          col *= 0.62;
        }
        float ndl = max(dot(n, uSunDir), 0.0);
        vec3 amb = mix(uAmbGnd, uAmbSky, n.y * 0.5 + 0.5);
        vec3 lit3 = col * (amb + uSunCol * ndl) + emisCol * emiss * 2.0;
        float d = length(uCamPos - vW);
        float fog = 1.0 - exp(-pow(d * uFogDen, 2.0));
        vec3 outc = mix(lit3, uFogCol, clamp(fog, 0.0, 1.0));
        frag = vec4(outc, vP.z);
      }`, 'box');

    // ---- ground program (procedural roads / sidewalks / lots / beach / water)
    const worldHalf = City.HALF + 240;
    this.groundMesh = GLX.makeMesh(gl, {
      pos: new Float32Array([-worldHalf, 0, -worldHalf, worldHalf, 0, -worldHalf, worldHalf, 0, worldHalf, -worldHalf, 0, worldHalf]),
      nrm: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      idx: new Uint16Array([0, 2, 1, 0, 3, 2]),
    });
    this.groundTex = GLX.makeTexture(gl, City.makeGroundTexture(), false);
    this.groundProg = GLX.makeProgram(gl, `
      #version 300 es
      layout(location=0) in vec3 aPos;
      uniform mat4 uVP;
      out vec3 vW;
      void main(){ vW = aPos; gl_Position = uVP * vec4(aPos, 1.0); }`, `
      #version 300 es
      precision highp float;
      in vec3 vW;
      uniform vec3 uSunDir, uSunCol, uAmbSky, uAmbGnd, uFogCol, uCamPos;
      uniform float uFogDen, uNight, uTime, uHalf, uCell, uRoadW, uBeachX, uWet;
      uniform sampler2D uBlocks;
      out vec4 frag;
      float hash(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main(){
        vec2 w = vW.xz;
        vec3 col;
        vec2 g = (w + uHalf) / uCell;
        vec2 f = fract(g);
        vec2 dLine = min(f, 1.0 - f) * uCell;
        float hw = uRoadW * 0.5;
        bool roadX = dLine.x < hw;
        bool roadZ = dLine.y < hw;
        bool isRoad = roadX || roadZ;
        bool intersection = roadX && roadZ;
        if (w.x > uBeachX + 22.0) {
          float wav = sin(w.x * 0.5 + uTime * 1.4) * 0.5 + sin(w.y * 0.33 - uTime) * 0.5;
          col = vec3(0.03, 0.12, 0.22) + wav * 0.02 + uNight * vec3(0.02, 0.03, 0.06);
        } else if (w.x > uBeachX) {
          col = vec3(0.62, 0.52, 0.34) * (0.85 + 0.3 * noise(w * 0.7)) * (0.35 + 0.65 * max(uSunCol.r, 0.12) + uNight * 0.08);
        } else if (abs(w.x) > uHalf || abs(w.y) > uHalf) {
          col = vec3(0.10, 0.11, 0.13) * (0.8 + 0.4 * noise(w * 0.3));
        } else if (isRoad) {
          col = vec3(0.10, 0.105, 0.12) * (0.8 + 0.4 * noise(w * 0.23));
          if (!intersection) {
            if (roadX) { if (dLine.x < 0.28 && fract(w.x / 5.0) < 0.5) col = vec3(0.65, 0.6, 0.25); }
            else { if (dLine.y < 0.28 && fract(w.y / 5.0) < 0.5) col = vec3(0.65, 0.6, 0.25); }
          }
          if (roadX && abs(dLine.x - hw * 0.5) < 0.12) col = vec3(0.5, 0.5, 0.48);
          if (roadZ && abs(dLine.y - hw * 0.5) < 0.12) col = vec3(0.5, 0.5, 0.48);
          float cwz = 0.0;
          if (roadX && dLine.y > hw + 0.6 && dLine.y < hw + 2.6) cwz = step(0.5, fract(w.x / 1.4));
          if (roadZ && dLine.x > hw + 0.6 && dLine.x < hw + 2.6) cwz = step(0.5, fract(w.y / 1.4));
          col = mix(col, vec3(0.55), cwz * 0.85);
        } else {
          float d = min(dLine.x, dLine.y);
          if (d < hw + 3.0) {
            col = vec3(0.30, 0.31, 0.34) * (0.85 + 0.25 * noise(w * 0.5));
            vec2 tile = fract(w / 2.0);
            if (tile.x < 0.06 || tile.y < 0.06) col *= 0.8;
          } else {
            vec2 bi = floor(g);
            float t = texture(uBlocks, (bi + 0.5) / ${City.N}.0).r;
            if (t > 0.5 && t < 0.7) { // grass (encoded 153)
              col = vec3(0.10, 0.28, 0.12) * (0.75 + 0.5 * noise(w * 0.6));
            } else if (t > 0.42 && t < 0.52) { // sand (encoded 120)
              col = vec3(0.62, 0.52, 0.34) * (0.85 + 0.3 * noise(w * 0.7));
            } else {
              col = vec3(0.20, 0.21, 0.23) * (0.85 + 0.3 * noise(w * 0.35));
            }
          }
        }
        vec3 amb = mix(uAmbGnd, uAmbSky, 1.0);
        vec3 lit3 = col * (amb + uSunCol * max(uSunDir.y, 0.0) * 0.9);
        lit3 += vec3(0.02, 0.05, 0.09) * uWet;
        float dcam = length(uCamPos - vW);
        float fog = 1.0 - exp(-pow(dcam * uFogDen, 2.0));
        frag = vec4(mix(lit3, uFogCol, clamp(fog, 0.0, 1.0)), 1.0);
      }`, 'ground2');

    // ---- quad program (billboards / decals / signs)
    this.quadProg = GLX.makeProgram(gl, `
      #version 300 es
      layout(location=0) in vec3 aPos;
      layout(location=2) in vec4 iM0;
      layout(location=3) in vec4 iM1;
      layout(location=4) in vec4 iM2;
      layout(location=5) in vec4 iM3;
      layout(location=6) in vec4 iColor;
      layout(location=7) in vec4 iUVR;   // u0, v0, u1, v1
      layout(location=8) in vec4 iParam; // x = textured flag
      uniform mat4 uVP;
      out vec2 vUV; out vec4 vC; out vec4 vUVR; out vec4 vP;
      void main(){
        mat4 M = mat4(iM0, iM1, iM2, iM3);
        vUV = vec2(aPos.x + 0.5, aPos.y + 0.5);
        vC = iColor; vUVR = iUVR; vP = iParam;
        gl_Position = uVP * M * vec4(aPos, 1.0);
      }`, `
      #version 300 es
      precision highp float;
      in vec2 vUV; in vec4 vC; in vec4 vUVR; in vec4 vP;
      uniform sampler2D uAtlas;
      out vec4 frag;
      void main(){
        vec2 uv = vec2(vUVR.x + vUV.x * (vUVR.z - vUVR.x), vUVR.y + vUV.y * (vUVR.w - vUVR.y));
        vec4 tex = texture(uAtlas, uv);
        // atlas is painted on black: use brightness as alpha for soft sprites
        float lum = max(tex.r, max(tex.g, tex.b));
        vec4 c = mix(vC, vec4(vC.rgb * tex.rgb * 1.6, lum * vC.a), step(0.5, vP.x));
        if (c.a < 0.012) discard;
        frag = c;
      }`, 'quad');

    // ---- line program
    this.lineProg = GLX.makeProgram(gl, `
      #version 300 es
      layout(location=0) in vec3 aPos;
      layout(location=1) in vec4 aCol;
      uniform mat4 uVP;
      out vec4 vC;
      void main(){ vC = aCol; gl_Position = uVP * vec4(aPos, 1.0); }`, `
      #version 300 es
      precision highp float;
      in vec4 vC; out vec4 frag;
      void main(){ frag = vC; }`, 'line');

    // ---- sky program
    this.skyProg = GLX.makeProgram(gl, `
      #version 300 es
      layout(location=0) in vec2 aPos;
      out vec2 vP;
      void main(){ vP = aPos; gl_Position = vec4(aPos, 0.9999, 1.0); }`, `
      #version 300 es
      precision highp float;
      in vec2 vP;
      uniform vec3 uRight, uUp, uFwd, uSunDir, uZen, uHor, uSunCol;
      uniform float uTanF, uAspect, uNight, uTime;
      out vec4 frag;
      float hash3(vec3 p){ p = fract(p * 443.8975); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
      void main(){
        vec3 dir = normalize(uFwd + uRight * vP.x * uTanF * uAspect + uUp * vP.y * uTanF);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHor, uZen, pow(max(dir.y, 0.0), 0.55));
        // sun / moon disc
        float sd = dot(dir, uSunDir);
        col += uSunCol * (smoothstep(0.9986, 0.9994, sd) * 3.0 + pow(max(sd, 0.0), 180.0) * 0.5);
        float md = dot(dir, -uSunDir);
        col += vec3(0.7, 0.75, 0.9) * smoothstep(0.9995, 0.9998, md) * uNight * 2.0;
        // stars
        if (uNight > 0.05 && dir.y > 0.0) {
          vec3 sp = floor(dir * 260.0);
          float s = hash3(sp);
          if (s > 0.9975) {
            float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 90.0);
            col += vec3(0.9, 0.95, 1.0) * (s - 0.9975) * 400.0 * uNight * tw * max(dir.y, 0.0);
          }
        }
        // horizon city glow at night
        col += vec3(0.16, 0.07, 0.22) * uNight * exp(-abs(dir.y) * 9.0);
        // ufo easter egg
        float ufo = smoothstep(0.9985, 0.999, dot(dir, normalize(vec3(cos(uTime * 0.11) * 0.7, 0.62, sin(uTime * 0.11) * 0.7))));
        if (uNight > 0.5) col += vec3(0.2, 1.0, 0.4) * ufo * 1.4;
        frag = vec4(col, 1.0);
      }`, 'sky');

    // ---- post program
    this.postProg = GLX.makeProgram(gl, `
      #version 300 es
      layout(location=0) in vec2 aPos;
      out vec2 vUV;
      void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`, `
      #version 300 es
      precision highp float;
      in vec2 vUV;
      uniform sampler2D uTex;
      uniform float uTime, uGlitch, uFlash, uFade, uVig, uSat, uHurt;
      out vec4 frag;
      vec3 aces(vec3 x){
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }
      float hash(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
      void main(){
        vec2 uv = vUV;
        if (uGlitch > 0.001) {
          float row = floor(uv.y * 28.0);
          float t = floor(uTime * 18.0);
          float off = (hash(vec2(row, t)) - 0.5) * uGlitch * 0.12;
          uv.x += off * step(0.72, hash(vec2(row * 3.1, t)));
          float sh = uGlitch * 0.012;
          frag.r = texture(uTex, uv + vec2(sh, 0)).r;
          frag.g = texture(uTex, uv).g;
          frag.b = texture(uTex, uv - vec2(sh, 0)).b;
        } else {
          frag.rgb = texture(uTex, uv).rgb;
        }
        vec3 c = aces(frag.rgb * 1.15);
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, uSat);
        vec2 d = vUV - 0.5;
        c *= 1.0 - dot(d, d) * uVig;
        c *= 1.0 + (hash(vUV * vec2(1234.5, 987.6) + uTime) - 0.5) * 0.055; // grain
        c = mix(c, vec3(1.0, 0.1, 0.1), uFlash);
        c = mix(c, vec3(0.6, 0.85, 1.0), uHurt * 0.15);
        c = mix(c, vec3(0.0), uFade);
        frag = vec4(c, 1.0);
      }`, 'post');

    // instance buffers
    this.boxInst = GLX.makeInstanceBuffer(gl, 9000, 28);
    this._setupBoxVAO();
    this.quadInstDark = GLX.makeInstanceBuffer(gl, 2048, 28);
    this.quadInstAlpha = GLX.makeInstanceBuffer(gl, 2048, 28);
    this.quadInstAdd = GLX.makeInstanceBuffer(gl, 4096, 28);
    this._setupQuadVAO(this.quadInstDark); this._setupQuadVAO(this.quadInstAlpha); this._setupQuadVAO(this.quadInstAdd);
    this.lineBuf = gl.createBuffer();
    this._lineData = new Float32Array(this._lineCap * 7);

    // FBO
    this.fbo = null;
    this._initFBO();

    // record pools — one fresh record per pool slot (shared objects would clobber each other)
    for (let i = 0; i < this._dynCap; i++) this._dyn.push({ m: M4.make(), r: 1, g: 1, b: 1, e: 0, mode: 0, seed: 0, a: 1, tp: 1, nr: 0, ng: 0, nb: 0, na: 0 });
    for (const pool of [this._qDark, this._qAlpha, this._qAdd])
      for (let i = 0; i < this._quadCap; i++) pool.push({ m: M4.make(), r: 1, g: 1, b: 1, a: 1, u0: 0, v0: 0, u1: 1, v1: 1, tex: 1 });
  },

  _setupBoxVAO() {
    const inst = this.boxInst, mesh = this.boxMesh;
    this._boxVAO = this._makeInstancedVAO(mesh, inst);
  },

  _makeInstancedVAO(mesh, inst) {
    const gl = this.gl;
    const g = mesh.srcGeo;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, g.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nb);
    gl.bufferData(gl.ARRAY_BUFFER, g.nrm, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
    // instance buffer: mat4 (locs 2-5) @0, color @64, params @80, neon @96
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    const stride = inst.floatsPer * 4;
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(2 + k);
      gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, stride, k * 16);
      gl.vertexAttribDivisor(2 + k, 1);
    }
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 4, gl.FLOAT, false, stride, 64);
    gl.vertexAttribDivisor(6, 1);
    gl.enableVertexAttribArray(7);
    gl.vertexAttribPointer(7, 4, gl.FLOAT, false, stride, 80);
    gl.vertexAttribDivisor(7, 1);
    gl.enableVertexAttribArray(8);
    gl.vertexAttribPointer(8, 4, gl.FLOAT, false, stride, 96);
    gl.vertexAttribDivisor(8, 1);
    gl.bindVertexArray(null);
    return { vao, inst, idxCount: g.idx.length, idxType: g.idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
  },

  _setupQuadVAO(inst) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, buildQuadGeo().pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, buildQuadGeo().idx, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    const stride = inst.floatsPer * 4;
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(2 + k);
      gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, stride, k * 16);
      gl.vertexAttribDivisor(2 + k, 1);
    }
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 4, gl.FLOAT, false, stride, 64);
    gl.vertexAttribDivisor(6, 1);
    gl.enableVertexAttribArray(7);
    gl.vertexAttribPointer(7, 4, gl.FLOAT, false, stride, 80);
    gl.vertexAttribDivisor(7, 1);
    gl.enableVertexAttribArray(8);
    gl.vertexAttribPointer(8, 4, gl.FLOAT, false, stride, 96);
    gl.vertexAttribDivisor(8, 1);
    gl.bindVertexArray(null);
    inst.vao = vao;
    inst.idxCount = 6;
  },

  _initFBO() {
    const gl = this.gl;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo.fb); gl.deleteTexture(this.fbo.tex); gl.deleteRenderbuffer(this.fbo.rb); }
    const w = Math.max(2, Math.floor(this.canvas.width * this.scale)), h = Math.max(2, Math.floor(this.canvas.height * this.scale));
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = { fb, tex, rb, w, h };
  },

  resize(w, h, scale) {
    this.W = w; this.H = h;
    this.scale = scale ?? this.scale;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const cw = Math.floor(w * dpr), ch = Math.floor(h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw; this.canvas.height = ch;
    }
    // only rebuild FBO when its size actually changes (called every frame)
    const fw = Math.max(2, Math.floor(cw * this.scale)), fh = Math.max(2, Math.floor(ch * this.scale));
    if (!this.fbo || this.fbo.w !== fw || this.fbo.h !== fh) this._initFBO();
  },

  /* ------------------------------------------------ env (day/night) */
  computeEnv(timeOfDay, rain) {
    const t = ((timeOfDay % 1) + 1) % 1;
    const elevAng = (t - 0.25) * TAU;
    const az = t * TAU;
    const sun = V.norm(V.make(), [Math.cos(az) * 0.55, Math.sin(elevAng), 0.42]);
    const elev = sun[1];
    const night = clamp(-elev * 3.2 + 0.12, 0, 1);
    const dayF = clamp(elev * 3.2, 0, 1);
    const duskF = clamp(1 - Math.abs(elev) * 5.0, 0, 1);

    // palettes: day, dusk, night
    const zenD = [0.28, 0.52, 0.92], zenK = [0.10, 0.06, 0.22], zenN = [0.012, 0.016, 0.05];
    const horD = [0.72, 0.82, 0.94], horK = [0.98, 0.42, 0.22], horN = [0.09, 0.06, 0.16];
    const sunD = [1.0, 0.97, 0.88], sunK = [1.0, 0.45, 0.18], sunN = [0.16, 0.2, 0.34];
    const ambSD = [0.42, 0.5, 0.62], ambSK = [0.3, 0.22, 0.3], ambSN = [0.14, 0.17, 0.28];
    const ambGD = [0.3, 0.28, 0.26], ambGK = [0.24, 0.16, 0.14], ambGN = [0.09, 0.09, 0.13];

    const mix3 = (day, dusk, nite) => {
      const out = [0, 0, 0];
      for (let i = 0; i < 3; i++) out[i] = lerp(lerp(day[i], dusk[i], duskF), nite[i], night);
      return out;
    };
    const zen = mix3(zenD, zenK, zenN);
    const hor = mix3(horD, horK, horN);
    const sunc = mix3(sunD, sunK, sunN);
    const ambS = mix3(ambSD, ambSK, ambSN);
    const ambG = mix3(ambGD, ambGK, ambGN);
    if (rain > 0) { for (let i = 0; i < 3; i++) { zen[i] *= 0.55; hor[i] *= 0.6; ambS[i] *= 0.8; } }

    return {
      sun, sunc, zen, hor, ambS, ambG, night, rain,
      fogDen: (0.0022 + rain * 0.0035 + night * 0.0009),
      fogCol: hor,
      clockH: Math.floor(t * 24), clockM: Math.floor((t * 24 % 1) * 60),
    };
  },

  /* ------------------------------------------------ per-frame API */
  beginFrame(cam, env) {
    this.env = env;
    this.drawCalls = 0; this.instancesDrawn = 0;
    this._dynN = 0; this._qDarkN = 0; this._qAlphaN = 0; this._qAddN = 0; this._lineN = 0;
    V.copy(this.camPos, cam.pos);
    this.camYaw = cam.yaw; this.camPitch = cam.pitch; this.camFov = cam.fov;
    const aspect = this.W / Math.max(1, this.H);
    M4.perspective(this.P, cam.fov * Math.PI / 180, aspect, 0.3, 900);
    // basis from yaw/pitch (yaw 0 => looking -z)
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    V.set(this.camFwd, -sy * cp, sp, -cy * cp);
    V.set(this.camRight, cy, 0, -sy);
    V.cross(this.camUp, this.camRight, this.camFwd);
    const target = V.addScaled(V.make(), cam.pos, this.camFwd, 1);
    M4.lookAt(this.Vm, cam.pos, target, [0, 1, 0]);
    M4.mul(this.VP, this.P, this.Vm);
    M4.extractPlanes(FRUSTUM_PLANES, this.VP);

    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.fb);
    gl.viewport(0, 0, this.fbo.w, this.fbo.h);
    gl.clearColor(env.fogCol[0], env.fogCol[1], env.fogCol[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  },

  /* record a dynamic box instance */
  box(px, py, pz, yaw, pitch, roll, sx, sy, sz, r, g, b, emissive = 0, mode = 0, seed = 0, alpha = 1, neon = null, taper = 1) {
    if (this._dynN >= this._dynCap) return;
    const rec = this._dyn[this._dynN++];
    M4.compose(rec.m, px, py, pz, yaw, pitch, roll, sx, sy, sz);
    rec.r = r; rec.g = g; rec.b = b; rec.e = emissive; rec.mode = mode; rec.seed = seed; rec.a = alpha; rec.tp = taper;
    if (neon) { rec.nr = neon[0]; rec.ng = neon[1]; rec.nb = neon[2]; rec.na = 1; } else rec.na = 0;
  },

  /* record a quad. kind: 'dark' | 'alpha' | 'add'. Cell from atlas.cells */
  quad(kind, px, py, pz, yaw, pitch, roll, sx, sy, sz, r, g, b, a, cellName) {
    const list = kind === 'dark' ? this._qDark : kind === 'alpha' ? this._qAlpha : this._qAdd;
    const n = kind === 'dark' ? this._qDarkN : kind === 'alpha' ? this._qAlphaN : this._qAddN;
    if (n >= this._quadCap) return;
    const rec = list[n];
    if (kind === 'dark') this._qDarkN++; else if (kind === 'alpha') this._qAlphaN++; else this._qAddN++;
    M4.compose(rec.m, px, py, pz, yaw, pitch, roll, sx, sy, sz);
    rec.r = r; rec.g = g; rec.b = b; rec.a = a;
    if (cellName && this.atlas.cells[cellName]) {
      const c = this.atlas.cells[cellName];
      rec.u0 = c[0]; rec.v0 = c[1]; rec.u1 = c[2]; rec.v1 = c[3]; rec.tex = 1;
    } else rec.tex = 0;
  },

  billboard(kind, px, py, pz, size, r, g, b, a, cellName) {
    const dx = this.camPos[0] - px, dz = this.camPos[2] - pz;
    const yaw = Math.atan2(dx, dz);
    this.quad(kind, px, py, pz, yaw, 0, 0, size, size, size, r, g, b, a, cellName);
  },

  line(x1, y1, z1, x2, y2, z2, r, g, b, a) {
    if (this._lineN * 14 + 14 > this._lineData.length) return;
    const d = this._lineData; let o = this._lineN * 14;
    d[o++] = x1; d[o++] = y1; d[o++] = z1; d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = a;
    d[o++] = x2; d[o++] = y2; d[o++] = z2; d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = a;
    this._lineN += 2;
  },

  /* ------------------------------------------------ flush */
  endFrame(post) {
    const gl = this.gl;
    const env = this.env;

    this._drawSky();
    this._drawGround();
    this._drawBoxes();
    this._drawQuads();
    this._drawLines();

    // post to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    const p = this.postProg;
    gl.useProgram(p.prog);
    gl.bindVertexArray(this.fsTri);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbo.tex);
    gl.uniform1i(p.u.uTex, 0);
    gl.uniform1f(p.u.uTime, post.time);
    gl.uniform1f(p.u.uGlitch, post.glitch);
    gl.uniform1f(p.u.uFlash, post.flash);
    gl.uniform1f(p.u.uFade, post.fade);
    gl.uniform1f(p.u.uVig, post.vignette ?? 0.55);
    gl.uniform1f(p.u.uSat, post.sat ?? 1.12);
    gl.uniform1f(p.u.uHurt, post.hurt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  },

  _setEnvUniforms(u) {
    const gl = this.gl, env = this.env;
    gl.uniform3fv(u.uSunDir, env.sun);
    gl.uniform3fv(u.uSunCol, env.sunc);
    gl.uniform3fv(u.uAmbSky, env.ambS);
    gl.uniform3fv(u.uAmbGnd, env.ambG);
    gl.uniform3fv(u.uFogCol, env.fogCol);
    gl.uniform3fv(u.uCamPos, this.camPos);
    gl.uniform1f(u.uFogDen, env.fogDen);
    gl.uniform1f(u.uNight, env.night);
    gl.uniform1f(u.uTime, post_time);
    gl.uniform1f(u.uWet, env.rain);
  },

  _drawSky() {
    const gl = this.gl, env = this.env;
    const p = this.skyProg;
    gl.useProgram(p.prog);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.fsTri);
    const tanF = Math.tan(this.camFov * Math.PI / 360);
    gl.uniform3fv(p.u.uRight, this.camRight);
    gl.uniform3fv(p.u.uUp, this.camUp);
    gl.uniform3fv(p.u.uFwd, this.camFwd);
    gl.uniform3fv(p.u.uSunDir, env.sun);
    gl.uniform3fv(p.u.uZen, env.zen);
    gl.uniform3fv(p.u.uHor, env.hor);
    gl.uniform3fv(p.u.uSunCol, env.sunc);
    gl.uniform1f(p.u.uTanF, tanF);
    gl.uniform1f(p.u.uAspect, this.W / Math.max(1, this.H));
    gl.uniform1f(p.u.uNight, env.night);
    gl.uniform1f(p.u.uTime, post_time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  },

  _drawGround() {
    const gl = this.gl, env = this.env;
    const p = this.groundProg;
    gl.useProgram(p.prog);
    gl.bindVertexArray(this.groundMesh.vao);
    gl.uniformMatrix4fv(p.u.uVP, false, this.VP);
    this._setEnvUniforms(p.u);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.groundTex);
    gl.uniform1i(p.u.uBlocks, 0);
    gl.uniform1f(p.u.uHalf, City.HALF);
    gl.uniform1f(p.u.uCell, City.CELL);
    gl.uniform1f(p.u.uRoadW, City.ROAD_W);
    gl.uniform1f(p.u.uBeachX, City.beachX);
    gl.drawElements(gl.TRIANGLES, this.groundMesh.count, gl.UNSIGNED_SHORT, 0);
    this.drawCalls++;
    gl.bindVertexArray(null);
  },

  _writeBoxInst(rec, o, arr) {
    const m = rec.m;
    for (let k = 0; k < 16; k++) arr[o + k] = m[k];
    let o2 = o + 16;
    arr[o2] = rec.r; arr[o2 + 1] = rec.g; arr[o2 + 2] = rec.b; arr[o2 + 3] = rec.e;
    o2 += 4;
    arr[o2] = rec.mode; arr[o2 + 1] = rec.seed; arr[o2 + 2] = rec.a; arr[o2 + 3] = rec.tp ?? 1;
    o2 += 4;
    arr[o2] = rec.nr; arr[o2 + 1] = rec.ng; arr[o2 + 2] = rec.nb; arr[o2 + 3] = rec.na;
  },

  _drawBoxes() {
    const gl = this.gl, env = this.env;
    const inst = this.boxInst, arr = inst.cpu;
    const night = env.night;
    const camX = this.camPos[0], camZ = this.camPos[2];
    const far = 1 / Math.max(0.0005, env.fogDen) * 1.35;
    let n = 0;
    const F = inst.floatsPer;

    // static city instances (cull + night adjust)
    const statics = City.statics;
    for (let i = 0; i < statics.length && n < inst.cap; i++) {
      const s = statics[i];
      const dx = s.x - camX, dz = s.z - camZ;
      const rad = Math.max(s.sx, s.sy, s.sz) * 0.75;
      if (dx * dx + dz * dz > (far + rad) * (far + rad)) continue;
      if (!sphereInFrustum(FRUSTUM_PLANES, s.x, s.y, s.z, rad * 1.2 + 4)) continue;
      const o = n * F;
      // compose: axis aligned pos+scale (yaw supported)
      const c = Math.cos(s.yaw || 0), sn = Math.sin(s.yaw || 0);
      arr[o] = c * s.sx; arr[o + 1] = 0; arr[o + 2] = -sn * s.sx; arr[o + 3] = 0;
      arr[o + 4] = 0; arr[o + 5] = s.sy; arr[o + 6] = 0; arr[o + 7] = 0;
      arr[o + 8] = sn * s.sz; arr[o + 9] = 0; arr[o + 10] = c * s.sz; arr[o + 11] = 0;
      arr[o + 12] = s.x; arr[o + 13] = s.y; arr[o + 14] = s.z; arr[o + 15] = 1;
      let e = s.emB * (1 - night) + s.emN * night;
      if (s.mode === 1) e = Math.max(e, 0.06);
      arr[o + 16] = s.r; arr[o + 17] = s.g; arr[o + 18] = s.b; arr[o + 19] = e;
      arr[o + 20] = s.mode; arr[o + 21] = s.seed; arr[o + 22] = 1; arr[o + 23] = 1;
      if (s.neon) { arr[o + 24] = s.neon[0]; arr[o + 25] = s.neon[1]; arr[o + 26] = s.neon[2]; arr[o + 27] = 1; }
      else { arr[o + 24] = 0; arr[o + 25] = 0; arr[o + 26] = 0; arr[o + 27] = 0; }
      n++;
    }
    // dynamic
    for (let i = 0; i < this._dynN && n < inst.cap; i++) {
      const rec = this._dyn[i];
      const o = n * F;
      this._writeBoxInst(rec, o, arr);
      n++;
    }

    if (n === 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, n * F), gl.DYNAMIC_DRAW);
    const p = this.boxProg;
    gl.useProgram(p.prog);
    gl.bindVertexArray(this._boxVAO.vao);
    gl.uniformMatrix4fv(p.u.uVP, false, this.VP);
    this._setEnvUniforms(p.u);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElementsInstanced(gl.TRIANGLES, this._boxVAO.idxCount, gl.UNSIGNED_SHORT, 0, n);
    this.drawCalls++; this.instancesDrawn += n;
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  },

  _flushQuadGroup(inst, count) {
    const gl = this.gl;
    if (count === 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferData(gl.ARRAY_BUFFER, inst.cpu.subarray(0, count * inst.floatsPer), gl.DYNAMIC_DRAW);
    gl.useProgram(this.quadProg.prog);
    gl.bindVertexArray(inst.vao);
    gl.uniformMatrix4fv(this.quadProg.u.uVP, false, this.VP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.quadProg.u.uAtlas, 0);
    gl.drawElementsInstanced(gl.TRIANGLES, inst.idxCount, gl.UNSIGNED_SHORT, 0, count);
    this.drawCalls++;
    gl.bindVertexArray(null);
  },

  _writeQuad(list, count, arr, F) {
    for (let i = 0; i < count; i++) {
      const rec = list[i];
      const o = i * F;
      const m = rec.m;
      for (let k = 0; k < 16; k++) arr[o + k] = m[k];
      arr[o + 16] = rec.r; arr[o + 17] = rec.g; arr[o + 18] = rec.b; arr[o + 19] = rec.a;
      arr[o + 20] = rec.u0; arr[o + 21] = rec.v0; arr[o + 22] = rec.u1; arr[o + 23] = rec.v1;
      arr[o + 24] = rec.tex; arr[o + 25] = 0; arr[o + 26] = 0; arr[o + 27] = 0;
    }
  },

  _drawQuads() {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    const F = 28;

    // 1. darkening decals (blob shadows)
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    this._writeQuad(this._qDark, this._qDarkN, this.quadInstDark.cpu, F);
    this._flushQuadGroup(this.quadInstDark, this._qDarkN);

    // 2. alpha decals (signs etc)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this._writeQuad(this._qAlpha, this._qAlphaN, this.quadInstAlpha.cpu, F);
    this._flushQuadGroup(this.quadInstAlpha, this._qAlphaN);

    // 3. additive glow (light pools, particles, flares)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    this._writeQuad(this._qAdd, this._qAddN, this.quadInstAdd.cpu, F);
    this._flushQuadGroup(this.quadInstAdd, this._qAddN);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  },

  _drawLines() {
    const gl = this.gl;
    if (this._lineN === 0) return;
    gl.useProgram(this.lineProg.prog);
    gl.bindVertexArray(null);
    const vao = this._lineVAO || (this._lineVAO = this._makeLineVAO());
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this._lineData.subarray(0, this._lineN * 7), gl.DYNAMIC_DRAW);
    gl.uniformMatrix4fv(this.lineProg.u.uVP, false, this.VP);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.drawArrays(gl.LINES, 0, this._lineN);
    this.drawCalls++;
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  },
  _makeLineVAO() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
    return vao;
  },
};

let post_time = 0; // shared shader time, set by main loop
