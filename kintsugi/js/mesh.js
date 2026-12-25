'use strict';
/* ═════════ 建模工具 ═════════
   所有模型都由這裡的函式生成：倒角方塊、擠出、旋轉體、管線、SDF 雕塑，以及瓷殼碎裂。
   頂點：pos, nrm, uv, mat(材質), a(色票/部位), b(裂縫距離 0..255), c(裂縫亂數), raw(1=胎土斷面), sh(碎片編號) */
const MAT = { wall: 0, lacq: 1, wood: 2, floor: 3, bronze: 4, gold: 5, paper: 6, porc: 7, clay: 8, glass: 9, cloth: 10, stone: 11, lamp: 12, tile: 13, black: 14, leaf: 15, scroll: 16, steel: 17, metal: 18, ground: 19 };
class Mesh {
  constructor() { this.p = []; this.n = []; this.t = []; this.m = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, n, u = 0, v = 0, mat = 0, a = 0, b = 255, c = 0, raw = 0, sh = 0) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(u, v); this.m.push(mat, a, b, c, raw, sh); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /* 多邊形面（平面法線）；uv 用公尺 */
  face(ps, mat, a = 0) {
    const n = V.norm(V.cross(V.sub(ps[1], ps[0]), V.sub(ps[2], ps[0]))), ax = V.norm(V.sub(ps[1], ps[0])), ay = V.cross(n, ax), s = this.count;
    for (const q of ps) { const d = V.sub(q, ps[0]); this.v(q, n, V.dot(d, ax), V.dot(d, ay), mat, a); } for (let k = 1; k < ps.length - 1; k++) this.i.push(s, s + k, s + k + 1); return this;
  }
  add(o, M) { // M: {p,q,s} 剛體變換
    const s = this.count, q = M && M.q || [0, 0, 0, 1], t = M && M.p || [0, 0, 0], k = M && M.s || 1, K = Array.isArray(k) ? k : [k, k, k], flip = K[0] * K[1] * K[2] < 0;
    for (let i = 0; i < o.p.length; i += 3) {
      const p = V.add(Q.rot(q, [o.p[i] * K[0], o.p[i + 1] * K[1], o.p[i + 2] * K[2]]), t), n = V.norm(Q.rot(q, [o.n[i] / K[0], o.n[i + 1] / K[1], o.n[i + 2] / K[2]])); this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]);
    }
    for (const x of o.t) this.t.push(x); for (const x of o.m) this.m.push(x);
    for (let i = 0; i < o.i.length; i += 3) flip ? this.i.push(s + o.i[i], s + o.i[i + 2], s + o.i[i + 1]) : this.i.push(s + o.i[i], s + o.i[i + 1], s + o.i[i + 2]); return this;
  }
  setMat(mat, a) { for (let i = 0; i < this.m.length; i += 6) { this.m[i] = mat; if (a !== undefined) this.m[i + 1] = a; } return this; }
  bounds() { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < this.p.length; i++) { const k = i % 3; if (this.p[i] < a[k]) a[k] = this.p[i]; if (this.p[i] > b[k]) b[k] = this.p[i]; } return [a, b]; }
}
const G3 = {
  /* 倒角方塊：中心 c、尺寸 s、倒角 r。三組面 + 十二條斜邊 + 八個角 */
  box(c, s, mat = 0, a = 0, r = .012) {
    const m = new Mesh(), h = [s[0] / 2, s[1] / 2, s[2] / 2]; r = Math.min(r, h[0] * .9, h[1] * .9, h[2] * .9); const P = (x, y, z) => [c[0] + x, c[1] + y, c[2] + z];
    if (r < 1e-4) { const q = (ax, sg) => { const u = (ax + 1) % 3, v = (ax + 2) % 3, f = (a1, b1) => { const o = [0, 0, 0]; o[ax] = sg * h[ax]; o[u] = a1 * h[u]; o[v] = b1 * h[v]; return P(...o); }; m.face(sg > 0 ? [f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)] : [f(-1, -1), f(-1, 1), f(1, 1), f(1, -1)], mat, a); }; for (let ax = 0; ax < 3; ax++) { q(ax, 1); q(ax, -1); } G3.boxUV(m); return m; }
    const corner = (sx, sy, sz, ax) => { const o = [sx * h[0], sy * h[1], sz * h[2]]; for (let k = 0; k < 3; k++) if (k !== ax) o[k] -= [sx, sy, sz][k] * r; return P(...o); };
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, f = (a1, b1) => { const s3 = [0, 0, 0]; s3[ax] = sg; s3[u] = a1; s3[v] = b1; return corner(...s3, ax); }; m.face(sg > 0 ? [f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)] : [f(-1, -1), f(-1, 1), f(1, 1), f(1, -1)], mat, a); }
    for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const su of [1, -1]) for (const sv of [1, -1]) { const f = (e, on) => { const s3 = [0, 0, 0]; s3[ax] = e; s3[u] = su; s3[v] = sv; return corner(...s3, on); }; const A = f(-1, u), B = f(1, u), C = f(1, v), D = f(-1, v); m.face(su * sv > 0 ? [A, B, C, D].reverse() : [A, B, C, D], mat, a); } }
    for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) { const A = corner(x, y, z, 0), B = corner(x, y, z, 1), C = corner(x, y, z, 2); m.face(x * y * z > 0 ? [A, B, C] : [A, C, B], mat, a); }
    // 倒角面法線往外校正
    for (let i = 0; i < m.p.length; i += 3) { const d = (m.p[i] - c[0]) * m.n[i] + (m.p[i + 1] - c[1]) * m.n[i + 1] + (m.p[i + 2] - c[2]) * m.n[i + 2]; if (d < 0) { m.n[i] *= -1; m.n[i + 1] *= -1; m.n[i + 2] *= -1; } }
    for (let i = 0; i < m.i.length; i += 3) { const [a1, b1, c1] = [m.i[i], m.i[i + 1], m.i[i + 2]].map(k => [m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]]), n = V.cross(V.sub(b1, a1), V.sub(c1, a1)), k = m.i[i] * 3; if (n[0] * m.n[k] + n[1] * m.n[k + 1] + n[2] * m.n[k + 2] < 0) [m.i[i + 1], m.i[i + 2]] = [m.i[i + 2], m.i[i + 1]]; }
    return G3.boxUV(m);
  },
  /* 依主要法線方向給世界尺度 uv */
  boxUV(m) { for (let i = 0; i < m.count; i++) { const n = [Math.abs(m.n[i * 3]), Math.abs(m.n[i * 3 + 1]), Math.abs(m.n[i * 3 + 2])], p = [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]]; const [u, v] = n[1] > n[0] && n[1] > n[2] ? [p[0], p[2]] : n[0] > n[2] ? [p[2], p[1]] : [p[0], p[1]]; m.t[i * 2] = u; m.t[i * 2 + 1] = v; } return m; },
  /* 旋轉體：輪廓 [[r,y],...]，法線由輪廓切線平滑；crease 指定的點保留銳邊 */
  lathe(prof, seg = 28, mat = 0, a = 0, sharp = .5) {
    const m = new Mesh(), n = prof.length, nr = []; for (let i = 0; i < n; i++) { const t = (p, q) => { const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; }; const A = i > 0 ? t(prof[i - 1], prof[i]) : null, B = i < n - 1 ? t(prof[i], prof[i + 1]) : null; nr.push([A || B, B || A]); }
    let len = 0; for (let i = 0; i < n - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], sg = [0, 0].map((_, k) => { const [x, y] = nr[i + k]; const d = x[0] * y[0] + x[1] * y[1]; const own = k ? x : y; if (d < sharp) return own; const s = [x[0] + y[0], x[1] + y[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; }), l1 = len + Math.hypot(r1 - r0, y1 - y0), b = m.count;
      for (let j = 0; j <= seg; j++) { const t = j / seg * 6.2831853, c = Math.cos(t), s = Math.sin(t); m.v([r0 * c, y0, r0 * s], [sg[0][0] * c, sg[0][1], sg[0][0] * s], j / seg, y0, mat, a); m.v([r1 * c, y1, r1 * s], [sg[1][0] * c, sg[1][1], sg[1][0] * s], j / seg, y1, mat, a); }
      for (let j = 0; j < seg; j++) { const k = b + j * 2; if (r0 > 1e-6) m.tri(k, k + 1, k + 2); if (r1 > 1e-6) m.tri(k + 1, k + 3, k + 2); } len = l1;
    } return m;
  },
  cyl(p0, p1, r0, r1 = r0, seg = 16, mat = 0, a = 0, bev = .15) { const d = V.sub(p1, p0), L = V.len(d), b = Math.min(r0, r1) * bev, m = G3.lathe([[0, 0], [r0 - b, 0], [r0, b], [r1, L - b], [r1 - b, L], [0, L]], seg, mat, a); return new Mesh().add(m, { p: p0, q: G3.yTo(V.norm(d)) }); },
  yTo(d) { const c = d[1]; if (c < -.99999) return [1, 0, 0, 0]; const a = V.cross([0, 1, 0], d); return Q.norm([a[0], a[1], a[2], 1 + c]); },
  /* 沿折線掃出圓管（平行移動標架） */
  tube(pts, r, seg = 10, mat = 0, a = 0, closed = false, cap = true) {
    const m = new Mesh(), n = pts.length, R = i => Array.isArray(r) ? r[Math.min(i, r.length - 1)] : r; let nx = null, L = 0; const T = i => V.norm(V.sub(pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)])), N1 = closed ? n + 1 : n;
    for (let k = 0; k < N1; k++) { const i = k % n, t = T(i); if (!nx) nx = V.ortho(t); nx = V.norm(V.sub(nx, V.mul(t, V.dot(nx, t)))); const by = V.cross(t, nx); if (k) L += V.len(V.sub(pts[i], pts[(k - 1) % n])); for (let j = 0; j <= seg; j++) { const w = j / seg * 6.2831853, d = V.add(V.mul(nx, Math.cos(w)), V.mul(by, Math.sin(w))); m.v(V.mad(pts[i], d, R(i)), d, j / seg, L, mat, a); } }
    for (let k = 0; k < N1 - 1; k++) for (let j = 0; j < seg; j++) { const p = k * (seg + 1) + j, q = p + seg + 1; m.quad(p, p + 1, q + 1, q); }
    if (cap && !closed) for (const [k, sg] of [[0, -1], [n - 1, 1]]) { const t = V.mul(T(k), sg), c = m.v(pts[k], t, 0, 0, mat, a), b = m.count; for (let j = 0; j <= seg; j++) { const q = (k * (seg + 1) + j) * 3; m.v([m.p[q], m.p[q + 1], m.p[q + 2]], t, 0, 0, mat, a); } for (let j = 0; j < seg; j++) sg > 0 ? m.tri(c, b + j, b + j + 1) : m.tri(c, b + j + 1, b + j); } return m;
  },
  /* 2D 輪廓（逆時針，xy 平面）沿 z 擠出並倒角 */
  extrude(poly, d, mat = 0, a = 0, bev = .003) {
    const m = new Mesh(), n = poly.length, off = poly.map((p, i) => { const q = poly[(i + n - 1) % n], r = poly[(i + 1) % n], e = (u, v) => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; }, A = e(q, p), B = e(p, r), s = [A[0] + B[0], A[1] + B[1]], k = bev / Math.max(.35, 1 + A[0] * B[0] + A[1] * B[1]); return [p[0] - s[0] * k, p[1] - s[1] * k]; }), h = d / 2;
    const cap = (z, ps, up) => { const id = G3.ear(ps), s = m.count; for (const q of ps) m.v([q[0], q[1], z], [0, 0, up], q[0], q[1], mat, a); for (let i = 0; i < id.length; i += 3) up > 0 ? m.tri(s + id[i], s + id[i + 1], s + id[i + 2]) : m.tri(s + id[i], s + id[i + 2], s + id[i + 1]); };
    cap(h, off, 1); cap(-h, off, -1);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.face([[poly[i][0], poly[i][1], -h + bev], [poly[j][0], poly[j][1], -h + bev], [poly[j][0], poly[j][1], h - bev], [poly[i][0], poly[i][1], h - bev]], mat, a); m.face([[poly[i][0], poly[i][1], h - bev], [poly[j][0], poly[j][1], h - bev], [off[j][0], off[j][1], h], [off[i][0], off[i][1], h]], mat, a); m.face([[off[i][0], off[i][1], -h], [off[j][0], off[j][1], -h], [poly[j][0], poly[j][1], -h + bev], [poly[i][0], poly[i][1], -h + bev]], mat, a); } return m;
  },
  ear(P) { // 耳切三角化
    const id = P.map((_, i) => i), o = [], ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let g = 0;
    while (id.length > 3 && g++ < 2000) { let ok = false; for (let i = 0; i < id.length; i++) { const a = id[(i + id.length - 1) % id.length], b = id[i], c = id[(i + 1) % id.length]; if (ar(P[a], P[b], P[c]) <= 1e-12) continue; if (id.some(k => k !== a && k !== b && k !== c && ar(P[a], P[b], P[k]) >= 0 && ar(P[b], P[c], P[k]) >= 0 && ar(P[c], P[a], P[k]) >= 0)) continue; o.push(a, b, c); id.splice(i, 1); ok = true; break; } if (!ok) { o.push(id[0], id[1], id[2]); id.splice(1, 1); } } o.push(...id); return o;
  },
  arc(cx, cy, r, a0, a1, n) { return Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }); }
};

/* ───────── SDF 雕塑 ───────── */
const D = {
  ell: (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z), g = Math.hypot(x / r[0], y / r[1], z / r[2]); return g < 1e-9 ? -Math.min(...r) : k * (k - 1) / g; },
  sph: (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r,
  /* 圓錐膠囊 */
  cone: (p, a, b, r0, r1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r0 + (r1 - r0) * t); },
  box: (p, c, h, r = 0) => { const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; },
  tor: (p, y, R, r, sx = 1, sz = 1, cz = 0) => Math.hypot((Math.hypot(p[0] / sx, (p[2] - cz) / sz) - R), p[1] - y) - r,
  u: (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); },
  sub: (a, b, k) => { const h = clamp(.5 - .5 * (a + b) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h); },
  rx: (p, c, t) => { const s = Math.sin(t), k = Math.cos(t), y = p[1] - c[1], z = p[2] - c[2]; return [p[0], c[1] + y * k - z * s, c[2] + y * s + z * k]; },
  rz: (p, c, t) => { const s = Math.sin(t), k = Math.cos(t), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * k - y * s, c[1] + x * s + y * k, p[2]]; }
};
/* 樸素表面網格（surface nets）＋牛頓投影，法線取 SDF 梯度 */
function sdfMesh(f, lo, hi, cell, mat, part, uvf) {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, g = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), m = new Mesh(), I = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[I(i, j, k)] = f([lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell]);
  const e = 5e-4, grad = p => V.norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0, s = [0, 0, 0], c = 0; const q = []; for (let b = 0; b < 8; b++) { const v = g[I(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))]; q.push(v); if (v < 0) mask |= 1 << b; } if (mask === 0 || mask === 255) continue;
    for (let a = 0; a < 8; a++) for (const d of [1, 2, 4]) if (!(a & d)) { const b = a | d; if ((q[a] < 0) !== (q[b] < 0)) { const t = q[a] / (q[a] - q[b]); s[0] += (a & 1) + (d === 1 ? t : 0); s[1] += (a >> 1 & 1) + (d === 2 ? t : 0); s[2] += (a >> 2) + (d === 4 ? t : 0); c++; } }
    let p = [lo[0] + (i + s[0] / c) * cell, lo[1] + (j + s[1] / c) * cell, lo[2] + (k + s[2] / c) * cell]; for (let z = 0; z < 2; z++) p = V.mad(p, grad(p), -clamp(f(p), -cell * .6, cell * .6)); const n = grad(p), uv = uvf ? uvf(p, n) : [Math.atan2(p[2], p[0]) / 6.2831853, p[1]]; id[I(i, j, k)] = m.v(p, n, uv[0], uv[1], mat, part);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? m.quad(a, b, c, d) : m.quad(a, d, c, b); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v = g[I(i, j, k)] < 0; if (v !== g[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], v); if (v !== g[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)], v); if (v !== g[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], v); }
  return seamUV(m);
}
/* 圓柱 uv 在接縫處複製頂點 */
function seamUV(m) { for (let i = 0; i < m.i.length; i += 3) { const u = [0, 1, 2].map(k => m.t[m.i[i + k] * 2]); if (Math.max(...u) - Math.min(...u) > .5) for (let k = 0; k < 3; k++) if (u[k] < 0) { const o = m.i[i + k]; m.i[i + k] = m.v([m.p[o * 3], m.p[o * 3 + 1], m.p[o * 3 + 2]], [m.n[o * 3], m.n[o * 3 + 1], m.n[o * 3 + 2]], m.t[o * 2] + 1, m.t[o * 2 + 1], ...m.m.slice(o * 6, o * 6 + 6)); } } return m; }

/* ───────── 瓷殼碎裂 ─────────
   以 Voronoi 種子切開外表面三角形；每塊沿法線往內補出厚度、內壁與斷面，因此碎片是真正的弧形瓷片。
   回傳合併網格（頂點相對各自質心）與每片的物理資訊 */
function fracture(src, seeds, thick, o = {}) {
  const S = seeds.length, out = Array.from({ length: S }, () => []), P = src.p, NN = src.n, T = src.t;
  // 每個種子只和鄰近種子比
  const near = seeds.map((s, i) => seeds.map((q, j) => [V.len(V.sub(q, s)), j]).filter(x => x[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 18).map(x => { const q = seeds[x[1]], n = V.norm(V.sub(q, s)); return { j: x[1], n, d: V.dot(n, V.mul(V.add(q, s), .5)), h: ((Math.min(i, x[1]) * 73 + Math.max(i, x[1]) * 151) % 251) + 2 }; }));
  const vtx = k => ({ p: [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], n: [NN[k * 3], NN[k * 3 + 1], NN[k * 3 + 2]], u: T[k * 2], v: T[k * 2 + 1], c: -1 });
  const lerp = (a, b, t) => ({ p: V.lerp(a.p, b.p, t), n: V.norm(V.lerp(a.n, b.n, t)), u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t, c: -1 });
  for (let i = 0; i < src.i.length; i += 3) {
    const tr = [vtx(src.i[i]), vtx(src.i[i + 1]), vtx(src.i[i + 2])], ctr = V.mul(V.add(V.add(tr[0].p, tr[1].p), tr[2].p), 1 / 3), rad = Math.max(...tr.map(x => V.len(V.sub(x.p, ctr))));
    const ds = seeds.map((s, k) => [V.len(V.sub(s, ctr)), k]); let dm = 1e9; for (const x of ds) if (x[0] < dm) dm = x[0];
    for (const [d, k] of ds) {
      if (d > dm + 2 * rad) continue; let poly = tr.map(x => ({ ...x }));  // Sutherland–Hodgman，c 記錄此邊由哪個平面切出
      for (const pl of near[k]) {
        const q = []; let any = false; for (let a = 0; a < poly.length; a++) { const A = poly[a], B = poly[(a + 1) % poly.length], da = V.dot(pl.n, A.p) - pl.d, db = V.dot(pl.n, B.p) - pl.d; if (da <= 0) { q.push(A); if (db > 0) { const x = lerp(A, B, da / (da - db)); x.c = pl.j; x.h = pl.h; q.push(x); any = true; } } else { any = true; if (db <= 0) { const x = lerp(A, B, da / (da - db)); x.c = A.c; x.h = A.h; q.push(x); } } }
        if (any) poly = q; if (poly.length < 3) break;
      }
      if (poly.length >= 3) out[k].push(poly);
    }
  }
  const m = new Mesh(), info = [], mat = src.m[0], part = src.m[1]; let id = 0;
  for (let k = 0; k < S; k++) {
    if (!out[k].length) continue; let c = [0, 0, 0], w = 0; for (const pl of out[k]) for (let a = 1; a < pl.length - 1; a++) { const ar = V.len(V.cross(V.sub(pl[a].p, pl[0].p), V.sub(pl[a + 1].p, pl[0].p))) + 1e-12; c = V.add(c, V.mul(V.add(V.add(pl[0].p, pl[a].p), pl[a + 1].p), ar / 3)); w += ar; } c = V.mul(c, 1 / w); if (w < 1e-7) continue;
    let r = 0; const pts = [], bd = q => { let d = 1, h = 0; for (const pl of near[k]) { const e = pl.d - V.dot(pl.n, q); if (e < d) { d = e; h = pl.h; } } return [clamp(d / .04 * 255, 0, 255) | 0, h]; };
    for (const pl of out[k]) {
      const b = m.count, rel = pl.map(x => V.sub(x.p, c)), inn = pl.map((x, i) => V.mad(rel[i], x.n, -thick)); pl.forEach((x, i) => { const [d, h] = bd(x.p); m.v(rel[i], x.n, x.u, x.v, mat, part, d, h, 0, id); r = Math.max(r, V.len(rel[i])); pts.push(rel[i]); });
      for (let a = 1; a < pl.length - 1; a++) m.tri(b, b + a, b + a + 1); const e = m.count; pl.forEach((x, i) => m.v(inn[i], V.mul(x.n, -1), x.u, x.v, MAT.clay, part, 255, 0, 1, id)); for (let a = 1; a < pl.length - 1; a++) m.tri(e, e + a + 1, e + a);
      for (let a = 0; a < pl.length; a++) { const x = pl[a]; if (x.c < 0) continue; const a2 = (a + 1) % pl.length, n = V.norm(V.cross(V.sub(rel[a2], rel[a]), V.sub(inn[a], rel[a]))); if (V.len(V.sub(rel[a2], rel[a])) < 1e-6) continue; const nn = V.mul(n, -1), s = m.count; m.v(rel[a], nn, 0, 0, MAT.clay, part, 0, x.h || 0, 1, id); m.v(rel[a2], nn, 1, 0, MAT.clay, part, 0, x.h || 0, 1, id); m.v(inn[a2], nn, 1, 1, MAT.clay, part, 0, x.h || 0, 1, id); m.v(inn[a], nn, 0, 1, MAT.clay, part, 0, x.h || 0, 1, id); m.quad(s, s + 3, s + 2, s + 1); }
    }
    // 物理取樣點：六個方向的極值
    const ext = []; for (const d of [[1, .1, 0], [-1, 0, .1], [.1, 1, 0], [0, -1, .1], [0, .1, 1], [.1, 0, -1]]) { let bm = -9, bp = pts[0]; for (const q of pts) { const e = V.dot(q, d); if (e > bm) { bm = e; bp = q; } } ext.push(bp); }
    info.push({ c, r, area: w / 2, ext }); id++;
  }
  m.shards = info; return m;
}
/* 在表面撒種子；focus 附近較密 */
function surfSeeds(m, n, r, focus, fr = .1) {
  const S = [], nt = m.i.length / 3, cum = []; let s = 0; for (let i = 0; i < nt; i++) { const [a, b, c] = [0, 1, 2].map(k => { const q = m.i[i * 3 + k] * 3; return [m.p[q], m.p[q + 1], m.p[q + 2]]; }); let w = V.len(V.cross(V.sub(b, a), V.sub(c, a))); if (focus) { const d = V.len(V.sub(a, focus)); w *= .15 + 6 * Math.exp(-d * d / (fr * fr)); } s += w; cum.push(s); }
  for (let k = 0; k < n; k++) { let best = null, bd = -1; for (let t = 0; t < 5; t++) { const x = r() * s; let lo = 0, hi = nt - 1; while (lo < hi) { const q = lo + hi >> 1; cum[q] < x ? lo = q + 1 : hi = q; } const [a, b, c] = [0, 1, 2].map(z => { const q = m.i[lo * 3 + z] * 3; return [m.p[q], m.p[q + 1], m.p[q + 2]]; }); let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const p = V.add(a, V.add(V.mul(V.sub(b, a), u), V.mul(V.sub(c, a), v))); let d = 9; for (const q of S) d = Math.min(d, V.len(V.sub(p, q))); if (focus) d /= .25 + V.len(V.sub(p, focus)) / fr; if (d > bd) { bd = d; best = p; } } S.push(best); } return S;
}
/* 以平面切成兩半（刀）：回傳 [上, 下]，各為帶厚度的殼 */
function sliceMesh(src, n, d, thick) { return fracture(src, [V.mul(n, d - .5), V.mul(n, d + .5)], thick); }

/* ───────── 上傳 GPU ───────── */
const VS_STRIDE = 32;
function packMesh(m) {
  const n = m.count, b = new ArrayBuffer(n * VS_STRIDE), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b), u16 = new Uint16Array(b);
  for (let i = 0; i < n; i++) { const o = i * 8, q = i * 32; f[o] = m.p[i * 3]; f[o + 1] = m.p[i * 3 + 1]; f[o + 2] = m.p[i * 3 + 2]; for (let k = 0; k < 3; k++) i8[q + 12 + k] = Math.round(clamp(m.n[i * 3 + k], -1, 1) * 127); i8[q + 15] = m.m[i * 6 + 4] ? 127 : 0; f[o + 4] = m.t[i * 2]; f[o + 5] = m.t[i * 2 + 1]; for (let k = 0; k < 4; k++) u8[q + 24 + k] = m.m[i * 6 + k]; u16[i * 16 + 14] = m.m[i * 6 + 5]; } return b;
}
class Geo { // 一個 VAO；dyn 用同一格式
  constructor(m, dynamic) { this.v = gl.createVertexArray(); gl.bindVertexArray(this.v); this.vb = gl.createBuffer(); this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, packMesh(m), gl.STATIC_DRAW); const big = m.count > 65535; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(m.i) : new Uint16Array(m.i), gl.STATIC_DRAW); this.ty = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; this.n = m.i.length; const S = VS_STRIDE; [0, 1, 2].forEach(l => gl.enableVertexAttribArray(l)); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, S, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, S, 16); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, S, 24); gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_SHORT, S, 28); gl.bindVertexArray(GLX.vao); this.shards = m.shards; this.bounds = m.bounds(); }
  draw() { gl.bindVertexArray(this.v); gl.drawElements(gl.TRIANGLES, this.n, this.ty, 0); }
  free() { gl.deleteBuffer(this.vb); gl.deleteBuffer(this.ib); gl.deleteVertexArray(this.v); }
}
