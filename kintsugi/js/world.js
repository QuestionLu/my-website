'use strict';
/* ═════════ 世界狀態、碎片物理、時間紀錄 ═════════
   畫面上會動的東西都是「剛體實例」。每 1/30 遊戲秒記錄一次有變動的實例（含變動前後），所以能倒帶、也能重播。 */
const W = {
  t: 0, next: 0, draws: [], dirty: new Uint8Array(MAXDYN), dl: [], rec: [], snap: 0, tmpGeo: [], pars: [], evs: [], shots: [], cams: [], beams: [],
  reset() { this.t = 0; this.next = 0; this.draws = []; this.dirty.fill(0); this.dl = []; this.rec = []; this.snap = 0; this.tl.length = this.tp.length = 0; this.tmpGeo.forEach(g => g.free()); this.tmpGeo = []; this.pars = []; this.evs = []; this.shots = []; this.beams = []; this.cams = []; this.snds = []; this.kills = []; this.ring = null; this.old = new Float32Array(MAXDYN * 8); R.dynA.fill(0); Ph.reset(); },
  /* 無盡模式：小物件循環使用同一段編號 */
  free(i, n) { for (let k = i; k < i + n; k++) this.set(k, [0, -50, 0], [0, 0, 0, 1], 0); for (const b of Ph.bodies) if (b.dyn >= i && b.dyn < i + n) b.dead = true; this.draws = this.draws.filter(d => { const x = d.base >= i && d.base < i + n; if (x && d.tmp) { d.geo.free(); this.tmpGeo = this.tmpGeo.filter(g => g !== d.geo); } return !x; }); for (const it of G.items) if (it.wp && it.dyn >= i && it.dyn < i + n) it.gone = true; G.items = G.items.filter(x => !x.gone); },
  alloc(n) { if (this.ring && n <= 2) { const q = this.ring; if (q.i + n > q.n) q.i = 0; const k = q.base + q.i; q.i += n; this.free(k, n); return k; } if (this.next + n > MAXDYN - 4) return -1; const i = this.next; this.next += n; return i; },
  o: i => ((i / DYN_PER | 0) * DYN_W + (i % DYN_PER) * 5) * 4,
  fid: 1, stamp: new Uint32Array(MAXDYN), tl: [], tp: [],
  /* 這一幀沒有更新的實例，速度歸零 */
  settle() { for (const i of this.tp) if (this.stamp[i] !== this.fid) this.still(i); [this.tl, this.tp] = [this.tp, this.tl]; this.tl.length = 0; this.fid++; },
  set(i, p, q, s = 1) { if (this.stamp[i] !== this.fid) { this.stamp[i] = this.fid; this.tl.push(i); } const a = R.dynA, o = this.o(i); a[o + 8] = a[o]; a[o + 9] = a[o + 1]; a[o + 10] = a[o + 2]; a[o + 11] = a[o + 3]; a[o + 12] = a[o + 4]; a[o + 13] = a[o + 5]; a[o + 14] = a[o + 6]; a[o + 15] = a[o + 7]; a[o] = p[0]; a[o + 1] = p[1]; a[o + 2] = p[2]; a[o + 3] = s; a[o + 4] = q[0]; a[o + 5] = q[1]; a[o + 6] = q[2]; a[o + 7] = q[3]; if (!this.dirty[i]) { this.dirty[i] = 1; this.dl.push(i); } },
  /* 剛出現的實例：前一幀位置等於現在，避免拉出殘影 */
  put(i, p, q, s = 1) { this.set(i, p, q, s); this.still(i); }, still(i) { const a = R.dynA, o = this.o(i); a.copyWithin(o + 8, o, o + 8); },
  par(i, n, k, v, log = true) { const a = R.dynA; for (let j = i; j < i + n; j++) { const o = this.o(j) + 16 + k; if (log && a[o] !== v) this.pars.push([this.t, o, a[o], v]); a[o] = v; } },
  draw(geo, base, o = {}) { const d = { geo, base, t0: this.t, t1: 1e9, ...o }; this.draws.push(d); return d; }, end(d) { if (d && d.t1 > this.t) d.t1 = this.t; },
  live(t = this.t) { return this.draws.filter(d => d.t0 <= t && t < d.t1); },
  record(force) {
    if (G.endless || G.run || G.learn) { for (const i of this.dl) this.dirty[i] = 0; this.dl.length = 0; return; }
    if (this.t < this.snap && !force) return; this.snap = this.t + 1 / 30; const n = this.dl.length, id = new Uint16Array(n), b = new Float32Array(n * 16), a = R.dynA;
    for (let k = 0; k < n; k++) { const i = this.dl[k], o = this.o(i); id[k] = i; for (let j = 0; j < 8; j++) { b[k * 16 + j] = this.old[i * 8 + j]; b[k * 16 + 8 + j] = this.old[i * 8 + j] = a[o + j]; } this.dirty[i] = 0; } this.dl.length = 0; this.rec.push({ t: this.t, id, b }); this.cams.push({ t: this.t, ...Pl.camState() });
  },
  /* 重播游標：在第 k 與 k+1 個快照間內插 */
  seek(c, t) { // c:{k}
    const R1 = this.rec, a = R.dynA; const mk = i => { if (this.stamp[i] !== this.fid) { this.stamp[i] = this.fid; this.tl.push(i); } }, ap = (r, u) => { for (let n = 0; n < r.id.length; n++) { mk(r.id[n]); const o = this.o(r.id[n]), s = n * 16, B = r.b; a.copyWithin(o + 8, o, o + 8); const s0 = B[s + 3]; if (s0 === 0 || u >= 1) for (let j = 0; j < 8; j++) a[o + j] = B[s + 8 + j]; else { let d = 0; for (let j = 0; j < 4; j++) { a[o + j] = B[s + j] + (B[s + 8 + j] - B[s + j]) * u; d += B[s + 4 + j] * B[s + 12 + j]; } const sg = d < 0 ? -1 : 1; let l = 0; for (let j = 4; j < 8; j++) { const v = B[s + j] + (B[s + 8 + j] * sg - B[s + j]) * u; a[o + j] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let j = 4; j < 8; j++) a[o + j] *= l; } } }, back = r => { for (let n = 0; n < r.id.length; n++) { mk(r.id[n]); const o = this.o(r.id[n]); a.copyWithin(o + 8, o, o + 8); for (let j = 0; j < 8; j++) a[o + j] = r.b[n * 16 + j]; } };
    while (c.k + 1 < R1.length && R1[c.k + 1].t <= t) { c.k++; ap(R1[c.k], 1); } while (c.k >= 0 && R1[c.k].t > t) { if (R1[c.k + 1]) back(R1[c.k + 1]); back(R1[c.k]); c.k--; }
    if (R1[c.k + 1]) { const t0 = c.k >= 0 ? R1[c.k].t : 0; ap(R1[c.k + 1], clamp((t - t0) / Math.max(R1[c.k + 1].t - t0, 1e-4), 0, 1)); }
    if (c.pi === undefined) c.pi = this.pars.length; while (c.pi > 0 && this.pars[c.pi - 1][0] > t) { const q = this.pars[--c.pi]; a[q[1]] = q[2]; } while (c.pi < this.pars.length && this.pars[c.pi][0] <= t) { const q = this.pars[c.pi++]; a[q[1]] = q[3]; }
  },
  camAt(t) { const C = this.cams; if (!C.length) return null; let lo = 0, hi = C.length - 1; while (lo < hi) { const m = lo + hi + 1 >> 1; C[m].t <= t ? lo = m : hi = m - 1; } const a = C[lo], b = C[Math.min(lo + 1, C.length - 1)], u = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0; return { ...a, p: V.lerp(a.p, b.p, u), q: Q.slerp(a.q, b.q, u), pos: V.lerp(a.pos, b.pos, u), yaw: a.yaw + (((b.yaw - a.yaw + Math.PI) % 6.2831853 + 6.2831853) % 6.2831853 - Math.PI) * u, pitch: mix(a.pitch, b.pitch, u) }; }
};

/* ── 剛體 ── */
const Ph = {
  cap: 6000, bodies: [], grid: new Map(), G: 9.8,
  reset() { this.bodies = []; }, setCol(col) { this.col = col.slice(); this.grid = new Map(); col.forEach((c, i) => { for (let x = Math.floor(c.a[0] - .4); x <= Math.floor(c.b[0] + .4); x++) for (let z = Math.floor(c.a[2] - .4); z <= Math.floor(c.b[2] + .4); z++) { const k = x * 4096 + z; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(c); } }); },
  near(x, z) { return this.grid.get(Math.floor(x) * 4096 + Math.floor(z)) || []; },
  add(b) { // {dyn,p,q,v,w,r,ext,s,kind,...}
    b.awake = true; b.rest = 0; b.age = 0; b.e = b.e ?? .28; b.f = b.f ?? .55; b.s = b.s ?? 1; b.q = b.q.slice(); b.p = b.p.slice(); b.v = b.v.slice(); b.w = b.w.slice(); this.bodies.push(b); return b;
  },
  wake(b) { b.awake = true; b.rest = 0; }, wakeBox(a, b) { for (const o of this.bodies) if (!o.awake && o.p[0] > a[0] && o.p[0] < b[0] && o.p[1] > a[1] && o.p[1] < b[1] && o.p[2] > a[2] && o.p[2] < b[2]) this.wake(o); },
  addCol(c) { this.col.push(c); for (let x = Math.floor(c.a[0] - .4); x <= Math.floor(c.b[0] + .4); x++) for (let z = Math.floor(c.a[2] - .4); z <= Math.floor(c.b[2] + .4); z++) { const k = x * 4096 + z; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(c); } return c; },
  /* 爆風：推動附近的碎片（最多 520 件） */
  blast(p, r, k) { let n = 0; for (const b of this.bodies) { const d = V.sub(b.p, p), l = V.len(d); if (l > r || n > 520) continue; n++; this.wake(b); const f = k * (1 - l / r) * (.6 + Math.random() * .6) / (.35 + l); b.v = V.add(b.v, V.add(V.mul(d, f), [0, k * .28 * (1 - l / r) * (.5 + Math.random()), 0])); b.w = V.add(b.w, V.mul(V.dirR(), 12 * (1 - l / r))); b.age = Math.min(b.age, .5); } },
  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 100)), h = dt / n, B = this.bodies; for (const b of B) { if (!b.awake) continue; for (let k = 0; k < n && b.awake; k++) this.sub(b, h); if (b.dead) continue; if (b.awake) { W.set(b.dyn, b.p, b.q, b.s); b.syn = 0; } else if (!b.syn) { W.set(b.dyn, b.p, b.q, b.s); W.still(b.dyn); b.syn = 1; } } if (B.some(b => b.dead)) this.bodies = B.filter(b => !b.dead);
  },
  sub(b, h) {
    if (b.fly) { G.flySub(b, h); return; } if (b.ret) { G.retSub(b, h); return; }
    const p = b.p, v = b.v, w = b.w; b.age += h; v[1] -= (b.g ?? 1) * this.G * h; const dr = Math.max(0, 1 - h * (b.drag ?? .12)); v[0] *= dr; v[1] *= dr; v[2] *= dr; const pp = b.kind === 'item' && b.thrown ? p.slice() : null; p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    const wl = Math.hypot(w[0], w[1], w[2]); if (wl > 1e-4) b.q = Q.norm(Q.mul(Q.axis([w[0] / wl, w[1] / wl, w[2] / wl], wl * h), b.q)); if (pp && b.onMove && b.onMove(b, pp, p)) return;
    const C = this.near(p[0], p[2]); let hit = false, r = b.r * b.s;
    for (const c of C) { const A = c.a, Z = c.b; if (p[0] + r < A[0] || p[0] - r > Z[0] || p[1] + r < A[1] || p[1] - r > Z[1] || p[2] + r < A[2] || p[2] - r > Z[2]) continue; if (c.off) continue;
      for (const e of b.ext) {
        const o = Q.rot(b.q, e), x = p[0] + o[0] * b.s, y = p[1] + o[1] * b.s, z = p[2] + o[2] * b.s; if (x <= A[0] || x >= Z[0] || y <= A[1] || y >= Z[1] || z <= A[2] || z >= Z[2]) continue;
        const d = [x - A[0], Z[0] - x, y - A[1], Z[1] - y, z - A[2], Z[2] - z]; let m = 3; for (let i = 0; i < 6; i++) if (d[i] < d[m] - (m === 3 ? .02 : 0)) m = i; const ax = m >> 1, sg = m & 1 ? 1 : -1, n = [0, 0, 0]; n[ax] = sg; const pen = d[m]; if (pen > .5) continue; p[ax] += sg * pen;
        const cv = V.add(v, V.cross(w, o)), vn = cv[ax] * sg; hit = true; if (vn < 0) {
          const I = .4 * r * r + 1e-6, rn = V.cross(o, n), j = -(1 + (vn < -.7 ? b.e : 0)) * vn / (1 + V.dot(rn, rn) / I); v[ax] += j * sg; const dw = V.mul(rn, j / I); w[0] += dw[0]; w[1] += dw[1]; w[2] += dw[2];
          const tv = V.sub(cv, V.mul(n, vn * sg * sg)); tv[ax] = 0; const tl = V.len(tv); if (tl > 1e-3) { const td = V.mul(tv, -1 / tl), rt = V.cross(o, td), jt = Math.min(tl / (1 + V.dot(rt, rt) / I), b.f * j + .002); v[0] += td[0] * jt; v[1] += td[1] * jt; v[2] += td[2] * jt; const dq = V.mul(rt, jt / I); w[0] += dq[0]; w[1] += dq[1]; w[2] += dq[2]; }
          if (vn < -1.1 && b.onHit) { b.onHit(b, -vn, n, [x, y, z]); if (b.dead) return; }
        }
      } }
    if (hit) { const old = b.age > 2.2, k = Math.max(0, 1 - h * (old ? 14 : 5)); if (old) { v[0] *= k; v[2] *= k; } w[0] *= k; w[1] *= k; w[2] *= k; if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) < .16 + this.G * h * 1.5 && Math.hypot(...w) < (old ? 4 : 1.4)) { b.rest += h; if (b.rest > .16) { b.awake = false; v.fill(0); w.fill(0); } } else b.rest = Math.max(0, b.rest - h); }
    if (p[1] < -8) { b.awake = false; if (b.kind !== 'item') { b.s = 0; } }
    const wm = 40; if (wl > wm) for (let i = 0; i < 3; i++) w[i] *= wm / wl;
  },
  /* 射線：回傳 {t,n,c} */
  ray(o, d, L, skipThin) {
    let best = null, bt = L; const seen = new Set(), n = Math.ceil(L * (Math.abs(d[0]) + Math.abs(d[2])) * 1.5) + 2; for (let i = 0; i <= n; i++) { const s = L * i / n; if (s > bt + 1) break; const k = Math.floor(o[0] + d[0] * s) * 4096 + Math.floor(o[2] + d[2] * s); if (seen.has(k)) continue; seen.add(k); for (const c of this.grid.get(k) || []) { if (c.off || (skipThin && c.thin)) continue; let t0 = 0, t1 = bt, ax = 1, sg = 1, ok = true; for (let a = 0; a < 3; a++) { if (Math.abs(d[a]) < 1e-9) { if (o[a] < c.a[a] || o[a] > c.b[a]) { ok = false; break; } continue; } let u = (c.a[a] - o[a]) / d[a], v = (c.b[a] - o[a]) / d[a], g = -1; if (u > v) { [u, v] = [v, u]; g = 1; } if (u > t0) { t0 = u; ax = a; sg = g; } if (v < t1) t1 = v; if (t0 > t1) { ok = false; break; } } if (ok && t0 < bt && t0 > 0) { bt = t0; const nn = [0, 0, 0]; nn[ax] = sg; best = { t: t0, n: nn, c }; } } } return best;
  },
  los(a, b) { const d = V.sub(b, a), L = V.len(d); return !this.ray(a, V.mul(d, 1 / L), L, true); },
  /* 圓柱角色移動（含上階） */
  move(pos, dx, dz, r, h, step = .38) {
    let x = pos[0] + dx, z = pos[2] + dz, y = pos[1]; for (let it = 0; it < 3; it++) for (const c of this.around(x, z)) { if (c.off || y + h < c.a[1] || y + step >= c.b[1]) continue; const nx = clamp(x, c.a[0], c.b[0]), nz = clamp(z, c.a[2], c.b[2]); let ex = x - nx, ez = z - nz, d = Math.hypot(ex, ez); if (d >= r) continue; if (d < 1e-6) { const q = [x - c.a[0], c.b[0] - x, z - c.a[2], c.b[2] - z], m = q.indexOf(Math.min(...q)); if (m === 0) x = c.a[0] - r; else if (m === 1) x = c.b[0] + r; else if (m === 2) z = c.a[2] - r; else z = c.b[2] + r; } else { x = nx + ex / d * r; z = nz + ez / d * r; } } pos[0] = x; pos[2] = z;
  },
  around(x, z) { const s = new Set(); for (const [a, b] of [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]]) for (const c of this.near(x + a, z + b)) s.add(c); return s; },
  ground(x, z, y, r = .16, step = .4) { let g = -99; for (const c of this.around(x, z)) if (!c.off && c.b[1] <= y + step && c.b[1] > g && x + r > c.a[0] && x - r < c.b[0] && z + r > c.a[2] && z - r < c.b[2]) g = c.b[1]; return g; }
};

/* ═════════ 特效：無狀態粒子 ═════════ 位置是「經過時間」的函數，因此慢動作、倒帶都成立 */
const FXT = { dust: 0, chip: 1, spark: 2, muzzle: 3, gold: 4, ring: 5, smoke: 6, glint: 7, trail: 8, splash: 9, petal: 10, fire: 12, flame: 13 };
const P_fx = new Program('fx', `
#include hash
uniform mat4 uVP;uniform vec3 uEye,uRt,uUp,uP,uN,uC;uniform float uAge,uLife,uSz,uSpd;uniform int uTy,uSd;uniform vec2 uRes;out vec2 vQ;out vec4 vC;flat out int vK;flat out vec3 vS;out float vZ;
void main(){int c=gl_VertexID;vec2 q=vec2(c==1||c==2||c==4?1.:-1.,c==2||c==4||c==5?1.:-1.);vec3 r=h33(ivec3(gl_InstanceID,uSd,1)),s=h33(ivec3(gl_InstanceID,uSd,2)),w=h33(ivec3(gl_InstanceID,uSd,3));float a=uAge,L=uLife*(.45+.55*s.x);vec3 T=normalize(abs(uN.y)<.9?cross(uN,vec3(0,1,0)):cross(uN,vec3(1,0,0))),B=cross(uN,T);
  float th=r.x*6.2832,z=r.y;vec3 dir;if(uTy==0||uTy==6)dir=normalize(uN*(.3+z)+(T*cos(th)+B*sin(th))*(.4+.6*r.z));else dir=normalize(uN*(.15+z*1.4)+(T*cos(th)+B*sin(th))*(.2+.8*r.z));
  float sp=uSpd*(.25+1.1*w.x*w.x),k=uTy==0||uTy==6?4.5:uTy==1?1.2:uTy==4?1.:2.2;float e=(1.-exp(-k*a))/k;vec3 p=uP+dir*sp*e;float g=uTy==0?.25:uTy==6?-.5:uTy==2?4.:uTy==10?.6:9.;p.y-=g*(a-e)/k*1.;float u=clamp(a/L,0.,1.);
  float z0=uSz*(.4+.9*w.y);vec4 col=vec4(uC,1.);vec3 X=uRt,Y=uUp;vQ=q;vK=uTy;
  if(uTy==0){z0*=.35+2.4*sqrt(u);col.a=.17*(1.-u)*(1.-u)*smoothstep(0.,.03,a);}else if(uTy==6){z0*=.6+3.*u;col.a=.13*(1.-u)*(1.-u)*smoothstep(0.,.05,a);}
  else if(uTy==1||uTy==10){float an=w.z*40.*a+r.z*6.;X=uRt*cos(an)+uUp*sin(an);Y=(uUp*cos(an)-uRt*sin(an))*abs(cos(an*.7+r.x*9.));if(p.y<.01)p.y=.01;col.a=1.-smoothstep(.8,1.,u);}
  else if(uTy==2||uTy==4||uTy==9){vec3 v=dir*sp*exp(-k*a)-vec3(0,g*e,0);vec3 d=normalize(v+1e-4),sd=normalize(cross(d,p-uEye));float l=uTy==4?.018:.012*length(v)+.006;X=d*l/z0;Y=sd*(uTy==4?.5:.22);if(p.y<.008)p.y=.008;col.rgb*=mix(1.,.15,u);col.a=1.-u*u;}
  else if(uTy==3){float an=r.x*6.28;X=uRt*cos(an)+uUp*sin(an);Y=uUp*cos(an)-uRt*sin(an);p=uP+uN*uSz*.4*r.y;z0=uSz*(.6+.8*r.z)*(1.+u*2.);col.a=(1.-u)*(1.-u);}
  else if(uTy==7){p=uP;z0=uSz*(1.-u*.4);col.a=1.-u;}
  else if(uTy==12){k=5.;e=(1.-exp(-k*a))/k;p=uP+dir*sp*e+vec3(0,.9*a,0);z0=uSz*(.5+.7*w.y)*(.35+1.9*sqrt(u));{float an=r.z*6.28+a*(r.y-.5)*2.;X=uRt*cos(an)+uUp*sin(an);Y=uUp*cos(an)-uRt*sin(an);}col.rgb=uC;col.a=u;}
  else if(uTy==13){float T0=.55;float ph=fract(uAge/T0+r.x);a=ph*T0;L=uLife;u=clamp(uAge/uLife,0.,1.);float cyc=floor(uAge/T0+r.x);vec3 h=h33(ivec3(gl_InstanceID,uSd,int(cyc)+7));p=uP+vec3(h.x-.5,0.,h.y-.5)*uSz*3.4*(1.-ph*.6)+vec3(0,ph*(.35+.6*h.z)*uSpd,0);z0=uSz*(1.-ph*.75)*(.6+.6*h.z);Y=uUp*1.7;col.rgb=uC*(1.-smoothstep(.55,1.,u));col.a=ph;if(uAge>uLife)a=-1.;}
  if(a<0.||a>L)z0=0.;vec3 P=p+(X*q.x+Y*q.y)*z0;vC=col;vS=r;gl_Position=uVP*vec4(P,1.);vZ=gl_Position.w;}`, `
#include hash
in vec2 vQ;in vec4 vC;flat in int vK;flat in vec3 vS;in float vZ;out vec4 o;uniform sampler2D uD,uNz;uniform vec2 uZ;uniform float uAmb;
float lz(float d){d=d<.02?d/.02:d;float z=d*2.-1.;return 2.*uZ.x*uZ.y/(uZ.y+uZ.x-z*(uZ.y-uZ.x));}
void main(){float r=length(vQ),zd=lz(texelFetch(uD,ivec2(gl_FragCoord.xy),0).r)-vZ;if(zd<0.)discard;float so=clamp(zd*9.,0.,1.);
  if(vK==0||vK==6){float a=exp(-r*r*3.)*vC.a*so*(1.-smoothstep(.7,1.,r));o=vec4(vC.rgb*uAmb*a,a);}
  else if(vK==1||vK==10){if(abs(vQ.x)+abs(vQ.y)*.8>1.)discard;o=vec4(vC.rgb*uAmb*(.6+.5*vQ.y),1.)*vC.a;}
  else if(vK==2||vK==4||vK==9){float a=smoothstep(1.,.2,abs(vQ.y))*smoothstep(1.,.5,abs(vQ.x))*vC.a;o=vec4(vC.rgb*a,vK==9?a*.3:a*.7);}
  else if(vK==3){float st=pow(max(1.-abs(vQ.x*vQ.y)*14.,0.),2.)*exp(-r*2.6)+exp(-r*r*9.)*1.6;o=vec4(vC.rgb*st*vC.a,min(1.,st*vC.a)*.6);}
  else if(vK==12||vK==13){float n=texture(uNz,vQ*.13+vS.xy).r*.6+texture(uNz,vQ*.34+vS.yz).g*.4;float e=(1.-r*r)*.85+(n-.5)*1.9-vC.a*1.05;float a=smoothstep(.0,.30,e)*(1.-smoothstep(.8,1.,r))*so;float h=clamp(e*1.35-vC.a*.55,0.,1.);vec3 f=mix(vec3(.55,.045,.004),vec3(3.6,.95,.11),smoothstep(.0,.42,h));f=mix(f,vec3(11.,7.2,2.7),smoothstep(.42,.95,h));f*=1.-.85*smoothstep(.45,1.,vC.a);o=vec4(f*vC.rgb*a,a*(vK==12?.72:.4));}
  else{float st=exp(-abs(vQ.x)*26.)*exp(-abs(vQ.y)*3.)+exp(-abs(vQ.y)*26.)*exp(-abs(vQ.x)*3.)+exp(-r*r*40.);o=vec4(vC.rgb*st*vC.a*(1.-smoothstep(.7,1.,r)),0.);}}`);
/* 子彈尾跡（發光帶）與空氣渦環（折射） */
const P_trail = new Program('trail', `uniform mat4 uVP;uniform vec3 uEye,uA,uB;uniform float uW;out vec2 vQ;void main(){int c=gl_VertexID;float u=c==1||c==2||c==4?1.:0.,s=c==2||c==4||c==5?1.:-1.;vec3 d=normalize(uB-uA),p=mix(uA,uB,u),sd=normalize(cross(d,p-uEye));vQ=vec2(u,s);gl_Position=uVP*vec4(p+sd*s*uW*(.25+.75*u),1.);}`,
  `in vec2 vQ;uniform vec3 uC;uniform float uAl;out vec4 o;void main(){float a=pow(vQ.x,2.2)*exp(-vQ.y*vQ.y*7.);float core=pow(vQ.x,5.)*exp(-vQ.y*vQ.y*40.);o=vec4((uC*a*.62+vec3(1.,.62,.24)*core*3.2)*uAl,min(1.,a*1.6)*uAl*.8);}`);
/* 刀光 */
const P_arc = new Program('arc', `uniform mat4 uVP;uniform vec3 uPt[32];out vec2 vQ;void main(){int i=gl_VertexID;vQ=vec2(float(i/2)/15.,float(i&1));gl_Position=uVP*vec4(uPt[i],1.);}`,
  `in vec2 vQ;uniform float uA,uT,uK;out vec4 o;void main(){float b=uA-vQ.x*uT;if(uK>0.){float s=smoothstep(0.,.35,vQ.x)*smoothstep(1.,.65,vQ.x),ed=exp(-vQ.y*9.),st=.55+.45*sin(vQ.x*46.+vQ.y*5.);float k=uK*s*(ed*1.5+pow(1.-vQ.y,1.6)*(.45+.4*st));o=vec4(mix(vec3(2.4,1.5,.75),vec3(9.,5.2,2.),ed)*k,min(.92,k*.8));return;}if(b<0.)discard;float f=exp(-b*11.)*(1.-smoothstep(.2,.42,b));float e=pow(1.-vQ.y,2.6);float a=f*(e*.85+exp(-vQ.y*26.)*1.3)*smoothstep(0.,.12,vQ.x)*smoothstep(1.,.9,vQ.x);o=vec4(mix(vec3(.95,.92,.86),vec3(4.,2.4,.9),exp(-vQ.y*20.))*a,min(1.,a*.75));}`);
const P_ring = new Program('ring', `uniform mat4 uVP;uniform vec3 uP,uX,uY;uniform float uS;out vec2 vQ;out float vZ;void main(){int c=gl_VertexID;vQ=vec2(c==1||c==2||c==4?1.:-1.,c==2||c==4||c==5?1.:-1.);gl_Position=uVP*vec4(uP+(uX*vQ.x+uY*vQ.y)*uS,1.);vZ=gl_Position.w;}`,
  `in vec2 vQ;in float vZ;uniform float uK,uWd;uniform sampler2D uD;uniform vec2 uZ;out vec4 o;void main(){float d0=texelFetch(uD,ivec2(gl_FragCoord.xy)*2,0).r;d0=d0<.02?d0/.02:d0;d0=d0*2.-1.;if(2.*uZ.x*uZ.y/(uZ.y+uZ.x-d0*(uZ.y-uZ.x))<vZ)discard;float r=length(vQ);float e=(r-(1.-uWd))/uWd;float a=(1.-smoothstep(.6,1.,abs(e)))*uK;vec2 g=normalize(vec2(dFdx(r),dFdy(r))+1e-6);o=vec4(g*a*sin(e*3.14159),0.,0.);}`);
/* 玻璃（完整與碎片） */
const P_glass = new Program('glass', VS_GEO, `
in vec3 vP,vO,vN;in vec2 vT;flat in uvec4 vM;flat in vec4 vA;in vec2 vB;in vec4 vCu,vPr;uniform vec3 uEye,uKD,uKC,uTintG;uniform float uVis;uniform samplerCube uR0;out vec4 o;
void main(){vec3 N=normalize(vN),V=normalize(uEye-vP);if(dot(N,V)<0.)N=-N;float f=.04+.96*pow(1.-max(dot(N,V),0.),5.);vec3 r=textureLod(uR0,reflect(-V,N),.5).rgb;vec3 H=normalize(V+uKD);float s=pow(max(dot(N,H),0.),700.)*24.;float e=vB.y>.5?1.:0.;vec3 c=r*f*1.5+uKC*s*.12+uTintG*(e*.5+.02);float al=mix(f*.6+.05,.55,e);if(vM.x==7u||vM.x==8u){float k=pow(1.-max(dot(N,V),0.),2.2);vec3 tn=vA.x>.5?vec3(.60,.20,.05):vec3(.05,.42,.36);c=(c+tn*(.10+1.5*k)+uKC*s*.3)*mix(.30,1.,uVis);al=mix(.05,.16+.5*k,uVis);if(e>.5)al=.6*uVis+.1;}o=vec4(c,al);}`, '#define DYN');
const Fx = {
  ev(ty, p, n, o) { W.evs.push({ ty: FXT[ty], t0: W.t, p: p.slice(), n: n.slice(), n0: 10, life: 1, sz: .02, spd: 3, c: [1, 1, 1], sd: Math.random() * 65535 | 0, ...o }); },
  shatter(p, n, k = 1, col = [.9, .92, .95]) { this.ev('dust', p, n, { n0: 18 * k | 0, life: 1.4, sz: .095 * Math.sqrt(k), spd: 2.6, c: V.mul(col, .9) }); this.ev('chip', p, n, { n0: 60 * k | 0, life: 1.6, sz: .0075, spd: 6.5, c: col }); this.ev('chip', p, n, { n0: 26 * k | 0, life: 2, sz: .014, spd: 4.4, c: [.8, .72, .62] }); },
  wood(p, n, k = 1) { this.ev('dust', p, n, { n0: 10 * k | 0, life: 1.2, sz: .08, spd: 1.8, c: [.55, .42, .28] }); this.ev('chip', p, n, { n0: 34 * k | 0, life: 1.5, sz: .012, spd: 5, c: [.62, .40, .20] }); },
  boom(p, r) { const u = [0, 1, 0]; this.ev('fire', p, u, { n0: 46, life: .75, sz: r * .19, spd: r * 7.5, c: [1, 1, 1] }); this.ev('spark', p, u, { n0: 90, life: .9, sz: .016, spd: r * 6, c: [9, 4.6, 1.2] }); this.ev('smoke', p, u, { n0: 34, life: 2.8, sz: r * .13, spd: r * 2.4, c: [.20, .18, .17] }); this.ev('dust', p, u, { n0: 30, life: 1.8, sz: r * .11, spd: r * 3.2, c: [.6, .54, .46] }); this.ev('chip', p, u, { n0: 60, life: 1.8, sz: .012, spd: r * 4, c: [.4, .3, .22] }); this.rings(p, [0, 1, 0], r * .8, .5); this.rings(p, V.norm(V.sub(Pl.eye(), p)), r * .7, .45); W.evs.push({ ty: 14, t0: W.t, p: p.slice(), life: .45, r }); },
  gold(p, n, k = 1) { this.ev('gold', p, n, { n0: 26 * k | 0, life: 1.1, sz: .011, spd: 5, c: [9, 4.6, 1.2] }); this.ev('glint', p, n, { n0: 1, life: .2, sz: .30, c: [4.5, 2.5, .9] }); },
  wall(p, n) { this.ev('dust', p, n, { n0: 9, life: 1.1, sz: .09, spd: 1.8, c: [.7, .66, .6] }); this.ev('chip', p, n, { n0: 14, life: 1, sz: .008, spd: 3.6, c: [.5, .46, .42] }); this.ev('gold', p, n, { n0: 14, life: .7, sz: .009, spd: 4.4, c: [9, 4.6, 1.2] }); },
  muzzle(p, d) { this.ev('muzzle', p, d, { n0: 4, life: .07, sz: .115, c: [7, 3.9, 1.3] }); this.ev('smoke', p, d, { n0: 12, life: .8, sz: .034, spd: 2.8, c: [.62, .58, .52] }); this.ev('spark', p, d, { n0: 12, life: .25, sz: .012, spd: 9, c: [9, 5, 1.5] }); this.rings(p, d, .10, .30); },
  rings(p, d, s, life) { W.evs.push({ ty: 5, t0: W.t, p: p.slice(), n: d.slice(), life, sz: s }); },
  draw(c, t) {
    gl.bindVertexArray(GLX.vao); P_fx.use({ uVP: c.vp, uEye: c.eye, uRt: c.right, uUp: c.up, uRes: c.res, uD: R.dep, uZ: c.rec.uZ, uAmb: R.env.fxAmb || 1.1, uNz: R.nz }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); let n = 0;
    for (let i = W.evs.length - 1; i >= 0 && n < 90; i--) { const e = W.evs[i], a = t - e.t0; if (e.ty === 5 || e.ty === 11 || e.ty === 14 || e.ty === 15 || a < 0 || a > e.life) continue; n++; P_fx.set({ uP: e.p, uN: e.n, uC: e.c, uAge: a, uLife: e.life, uSz: e.sz, uSpd: e.spd, uTy: e.ty, uSd: e.sd }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, e.n0); }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  },
  trails(c, t) {
    gl.bindVertexArray(GLX.vao); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); for (let i = W.evs.length - 1; i >= 0 && i > W.evs.length - 200; i--) { const e = W.evs[i]; if (t < e.t0 || t > e.t0 + e.life) continue; if (e.ty === 15) { const a = t - e.t0, u = a / e.life, C = V.mad(e.p, e.d, a * 17 - .5), pt = new Float32Array(96); let nn = V.norm(V.cross(e.d, e.sd)); if (nn[1] < 0) nn = V.mul(nn, -1); for (let i = 0; i < 16; i++) { const w = -1.45 + 2.9 * i / 15, cw = Math.cos(w), sw = Math.sin(w), q = V.add(C, V.add(V.add(V.mul(e.d, cw * .75), V.mul(e.sd, sw * 1.3)), V.mul(nn, cw * .62 - .28))), r = V.add(C, V.add(V.add(V.mul(e.d, cw * .3), V.mul(e.sd, sw * 1.24)), V.mul(nn, cw * .22 - .28))); pt.set(q, i * 6); pt.set(r, i * 6 + 3); } { P_arc.use({ uVP: c.vp, uPt: pt, uA: 0, uT: 0, uK: Math.pow(1 - u, .7) }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 32); } continue; } if (e.ty !== 11) continue; P_arc.use({ uVP: c.vp, uPt: e.pt, uA: t - e.t0, uT: e.T, uK: 0 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 32); }
    P_trail.use({ uVP: c.vp, uEye: c.eye }); for (const b of W.beams) { if (t < b.t0 || t > b.t1) continue; const S = b.s; let lo = 0, hi = S.length - 1; if (hi < 0) continue; while (lo < hi) { const m = lo + hi + 1 >> 1; S[m][0] <= t ? lo = m : hi = m - 1; } const q = S[lo], al = q[3]; for (const [A, B] of [[q[1], q[2]], [q[2], q[1]]]) { P_trail.set({ uA: A, uB: B, uW: .0035 + .006 * al * al, uC: [6, .9, .25], uAl: .25 + .75 * al }); gl.drawArrays(gl.TRIANGLES, 0, 6); } } for (const s of W.shots) { if (t < s.t0) continue; const age = t - s.t0, end = Math.min(age, s.t1 - s.t0), a0 = Math.max(0, age - s.tl), al = s.t1 < t ? 1 - (t - s.t1) / s.tl : 1; if (a0 >= end || al <= 0) continue; P_trail.set({ uA: V.mad(s.p, s.v, a0), uB: V.mad(s.p, s.v, end), uW: s.w, uC: s.c, uAl: al }); gl.drawArrays(gl.TRIANGLES, 0, 6); }
  },
  dist(c, t) {
    gl.bindVertexArray(GLX.vao); P_ring.use({ uVP: c.vp, uD: R.dep, uZ: c.rec.uZ }); const f = Q.rot; const put = (p, n, s, k, w) => { const x = V.ortho(n), y = V.cross(n, x); P_ring.set({ uP: p, uX: x, uY: y, uS: s, uK: k, uWd: w }); gl.drawArrays(gl.TRIANGLES, 0, 6); };
    for (let i = W.evs.length - 1; i >= 0; i--) { const e = W.evs[i], a = t - e.t0; if (e.ty !== 5 || a < 0 || a > e.life) continue; const u = a / e.life; put(e.p, e.n, e.sz * (.2 + 2.2 * Math.sqrt(u)), .013 * (1 - u) * (1 - u), .30); }
    for (const s of W.shots) { if (t < s.t0 || s.nr) continue; const d = V.norm(s.v), sp = V.len(s.v), age = t - s.t0, end = Math.min(age, s.t1 - s.t0), gap = .32; for (let k = Math.floor(end * sp / gap), m = 0; k > 0 && m < 9; k--, m++) { const r = age - k * gap / sp; if (r > .5) break; const u = r / .5, smooth = x => Math.min(1, x * 5); put(V.mad(s.p, d, k * gap), d, .02 + .10 * Math.sqrt(u), .0042 * (1 - u) * smooth(u), .5); } }
  }
};
