'use strict';
/* ───────── 數學：全部以 JS 雙精度計算，只在送進 GPU 前降為相對於相機的單精度 ───────── */
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  // 垂直於 n 的任意單位向量
  dirR: () => { const z = Math.random() * 2 - 1, a = Math.random() * 6.2831853, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; },
  ortho: n => V.norm(Math.abs(n[1]) < 0.9 ? V.cross([0, 1, 0], n) : V.cross([1, 0, 0], n)),
  slerp(a, b, t) {
    const d = clamp(V.dot(a, b), -1, 1), o = Math.acos(d);
    if (o < 1e-5) return V.norm(V.lerp(a, b, t));
    if (o > 3.1410) { const p = V.ortho(a); return V.norm(V.add(V.mul(a, Math.cos(o * t)), V.mul(p, Math.sin(o * t)))); }
    const s = Math.sin(o);
    return V.add(V.mul(a, Math.sin((1 - t) * o) / s), V.mul(b, Math.sin(t * o) / s));
  }
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* 單調三次內插（Fritsch–Carlson）：用來安排飛行節奏 */
function curve(xs, ys) {
  const n = xs.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = 0; m[n - 1] = 0; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return x => { let i = 0; while (i < n - 2 && x > xs[i + 1]) i++; const h = xs[i + 1] - xs[i], t = clamp((x - xs[i]) / h, 0, 1), a = t * t, b = a * t; return (2 * b - 3 * a + 1) * ys[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * ys[i + 1] + (b - a) * h * m[i + 1]; };
}
const fract = x => x - Math.floor(x);

/* 四元數 [x,y,z,w] */
const Q = {
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  axis: (ax, t) => { const s = Math.sin(t / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(t / 2)]; },
  conj: q => [-q[0], -q[1], -q[2], q[3]],
  norm: q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); },
  rot: (q, v) => { const u = [q[0], q[1], q[2]], c = V.mul(V.cross(u, v), 2); return V.add(V.add(v, V.mul(c, q[3])), V.cross(u, c)); },
  slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map(v => -v); d = -d; }
    if (d > 0.9999) return Q.norm(a.map((v, i) => v + (b[i] - v) * t));
    const o = Math.acos(d), s = Math.sin(o), p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s;
    return a.map((v, i) => v * p + b[i] * q);
  },
  // 相機座標：-z 為前方，y 為上方
  look(f, up) {
    const z = V.mul(V.norm(f), -1);
    let x = V.cross(up, z); if (V.len(x) < 1e-6) x = V.ortho(z); x = V.norm(x);
    return Q.fromBasis(x, V.cross(z, x), z);
  },
  fromBasis(x, y, z) {
    const t = x[0] + y[1] + z[2]; let q;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
    else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
    return Q.norm(q);
  },
  mat3: q => [...Q.rot(q, [1, 0, 0]), ...Q.rot(q, [0, 1, 0]), ...Q.rot(q, [0, 0, 1])]
};
/* 4×4 欄優先 */
const M4 = {
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  // 只有旋轉的觀察矩陣（世界座標皆已相對於相機）
  view(q) { const x = Q.rot(q, [1, 0, 0]), y = Q.rot(q, [0, 1, 0]), z = Q.rot(q, [0, 0, 1]); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1]; },
  persp(tanY, asp, n, f) { return [1 / (tanY * asp), 0, 0, 0, 0, 1 / tanY, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]; },
  look(eye, at, up) { const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]; },
  ortho(r, t, n, f) { return [1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]; },
  apply(m, v) { const w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]; return [(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) / w, (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) / w, (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]) / w, w]; },
  inv(m) { // 高斯消去
    const a = [], n = 4; for (let r = 0; r < n; r++) { a.push([]); for (let c = 0; c < n; c++) a[r].push(m[c * 4 + r]); for (let c = 0; c < n; c++) a[r].push(r === c ? 1 : 0); }
    for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;[a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d; for (let r = 0; r < n; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; } }
    const o = []; for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) o.push(a[r][4 + c]); return o;
  }
};

/* 可重現的亂數 */
function RNG(seed) {
  let a = (seed >>> 0) || 1;
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.int = n => Math.floor(r() * n);
  r.dir = () => { const z = r() * 2 - 1, t = r() * 6.2831853, s = Math.sqrt(1 - z * z); return [s * Math.cos(t), z, s * Math.sin(t)]; };
  return r;
}
const hashStr = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/* ───────── WebGL2 封裝 ───────── */
let gl, GLX = {};
const GLSL = {};           // 可 #include 的片段
const PROGS = [];          // 所有著色器，供平行編譯與進度
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;
precision highp samplerCube;precision highp sampler2DArray;precision highp sampler2DShadow;precision highp sampler2DArrayShadow;
`;
const FSQ = `out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__TEST });
  if (!gl) return false;
  GLX.cbf = gl.getExtension('EXT_color_buffer_float');
  GLX.fl = gl.getExtension('OES_texture_float_linear');
  GLX.par = gl.getExtension('KHR_parallel_shader_compile');
  GLX.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  GLX.vao = gl.createVertexArray(); gl.bindVertexArray(GLX.vao);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  return !!GLX.cbf;
}

class Program {
  constructor(name, vs, fs, defs = '') {
    this.name = name; this.vsrc = vs; this.fsrc = fs; this.defs = defs; PROGS.push(this);
  }
  static expand(s) { return s.replace(/#include (\w+)/g, (_, n) => { if (!GLSL[n]) throw Error('no chunk ' + n); return Program.expand(GLSL[n]); }); }
  start() {
    const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, HEAD + this.defs + '\n' + Program.expand(s)); gl.compileShader(o); return o; };
    this.v = mk(gl.VERTEX_SHADER, this.vsrc); this.f = mk(gl.FRAGMENT_SHADER, this.fsrc);
    const p = this.p = gl.createProgram(); gl.attachShader(p, this.v); gl.attachShader(p, this.f); gl.linkProgram(p);
  }
  ready() { return !GLX.par || gl.getProgramParameter(this.p, GLX.par.COMPLETION_STATUS_KHR); }
  finish() {
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
      const log = [this.v, this.f].map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(this.p);
      throw Error('著色器 ' + this.name + '：' + log);
    }
    this.u = {}; let unit = 0; gl.useProgram(this.p);
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(this.p, i), nm = a.name.replace(/\[0\]$/, ''), l = gl.getUniformLocation(this.p, a.name), arr = a.size > 1;
      let set;
      switch (a.type) {
        case gl.FLOAT: set = arr ? v => gl.uniform1fv(l, v) : v => gl.uniform1f(l, v); break;
        case gl.INT: case gl.BOOL: set = arr ? v => gl.uniform1iv(l, v) : v => gl.uniform1i(l, v); break;
        case gl.FLOAT_VEC2: set = v => gl.uniform2fv(l, v); break;
        case gl.FLOAT_VEC3: set = v => gl.uniform3fv(l, v); break;
        case gl.FLOAT_VEC4: set = v => gl.uniform4fv(l, v); break;
        case gl.INT_VEC2: set = v => gl.uniform2iv(l, v); break;
        case gl.INT_VEC4: set = v => gl.uniform4iv(l, v); break;
        case gl.INT_VEC3: set = v => gl.uniform3iv(l, v); break;
        case gl.FLOAT_MAT3: set = v => gl.uniformMatrix3fv(l, false, v); break;
        case gl.FLOAT_MAT4: set = v => gl.uniformMatrix4fv(l, false, v); break;
        default: { // 貼圖：每個 sampler 固定一個單元
          const k = unit++; gl.uniform1i(l, k);
          set = t => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(t.target, t.t); };
        }
      }
      this.u[nm] = set;
    }
  }
  use(o) { gl.useProgram(this.p); if (o) this.set(o); return this; }
  set(o) { for (const k in o) { const s = this.u[k]; if (s) { if (o[k] === undefined || o[k] === null) throw Error(this.name + '.' + k + ' 未定義'); s(o[k]); } } return this; }
}
const FULL = (name, fs, defs) => new Program(name, FSQ, 'in vec2 vUv;\n' + fs, defs);
const drawTri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

const FMT = {
  rgba16f: () => [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg11b10: () => [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
  r32f: () => [gl.R32F, gl.RED, gl.FLOAT], rgba16fN: () => [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: () => [gl.RGBA32F, gl.RGBA, gl.FLOAT], r16f: () => [gl.R16F, gl.RED, gl.HALF_FLOAT],
  rgba8: () => [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rg8: () => [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], r8: () => [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
  depth: () => [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT], d24: () => [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT]
};
function mkTex({ w, h = w, d = 0, fmt = 'rgba16f', filter = 'linear', wrap = 'clamp', mips = 1, kind = '2d', shadow = false }) {
  const target = { '2d': gl.TEXTURE_2D, '3d': gl.TEXTURE_3D, cube: gl.TEXTURE_CUBE_MAP, array: gl.TEXTURE_2D_ARRAY }[kind];
  const t = gl.createTexture(), [ifmt] = FMT[fmt](); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(target, t);
  if (mips === 'all') mips = Math.floor(Math.log2(Math.max(w, h, kind === '3d' ? d : 1))) + 1;
  if (kind === '3d' || kind === 'array') gl.texStorage3D(target, mips, ifmt, w, h, d); else gl.texStorage2D(target, mips, ifmt, w, h);
  const F = filter === 'linear' ? gl.LINEAR : gl.NEAREST, W = wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, F);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : F);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, W); gl.texParameteri(target, gl.TEXTURE_WRAP_T, W); gl.texParameteri(target, gl.TEXTURE_WRAP_R, W);
  if (shadow) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  return { t, target, w, h, d, mips, kind, free() { gl.deleteTexture(t); }, genMips() { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(target, t); gl.generateMipmap(target); } };
}
/* 任意貼圖切片組成的繪製目標 */
function mkFbo(colors, depth) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  const att = (pt, a) => {
    const { tex = a, layer = 0, level = 0 } = a.tex ? a : { tex: a };
    if (tex.kind === '3d' || tex.kind === 'array') gl.framebufferTextureLayer(gl.FRAMEBUFFER, pt, tex.t, level, layer);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, pt, tex.kind === 'cube' ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + layer : gl.TEXTURE_2D, tex.t, level);
    return tex;
  };
  let ref; colors.forEach((c, i) => { ref = att(gl.COLOR_ATTACHMENT0 + i, c); ref = { w: ref.w >> (c.level || 0), h: ref.h >> (c.level || 0) }; });
  if (depth) { const r = att(gl.DEPTH_ATTACHMENT, depth); ref = ref || r; }
  gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
  return { f, w: ref.w, h: ref.h, colors, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, ref.w, ref.h); return this; }, free() { gl.deleteFramebuffer(f); } };
}
