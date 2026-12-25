'use strict';
/* ═════════ 相機、飛行、自動駕駛與導覽 ═════════
   相機永遠存在「參考天體」的自轉座標系裡（雙精度 km），所以貼地時不會有任何抖動。 */
const Fl = {
  pos: [0, 0, 1e9], q: [0, 0, 0, 1], ref: null, sys: null, u: null, t: 0, tScale: 1, tEase: 1, fov: 58, mode: 'free', speed: 0, thr: 1, vel: [0, 0, 0], keys: {}, look: [0, 0], g: 0, ga: 0, prev: null, touch: 0, tour: null, fadeW: 0, fadeB: 0,
  /* 座標系轉換 */
  toWorld(p = this.pos) { return V.add(Q.rot(bodyQ(this.ref, this.t), p), this.ref.pos); },
  setRef(b) {
    if (b === this.ref) return; const qa = bodyQ(this.ref, this.t), qb = Q.conj(bodyQ(b, this.t)), rel = Q.mul(qb, qa), off = V.sub(this.ref.pos, b.pos);
    const f = p => V.add(Q.rot(rel, p), Q.rot(qb, off));
    this.pos = f(this.pos); this.q = Q.norm(Q.mul(rel, this.q)); this.vel = Q.rot(rel, this.vel);
    if (this.prev) { this.prev.pos = f(this.prev.pos); this.prev.q = Q.norm(Q.mul(rel, this.prev.q)); }
    this.ref = b; this.g = b.ground || 0; this.ga = this.g;
  },
  setSys(s) { // 換到另一個星系的座標原點
    if (s === this.sys) return; const o = this.sys;
    if (o) { this.setRef(o.primary); const d = V.mul(V.sub(o.G, s.G), LY); this.pos = V.add(this.pos, d); if (this.prev) this.prev.pos = V.add(this.prev.pos, d); }
    this.ref = s.primary; this.sys = s; App.onSystem(s, o);
  },
  sunDir(b) { return V.norm(Q.rot(Q.conj(bodyQ(b, this.t)), V.mul(b.pos, -1))); },
  dirTo(b, o) { return V.norm(Q.rot(Q.conj(bodyQ(b, this.t)), V.sub(o.pos, b.pos))); }, // 在 b 座標系看 o 的方向
  alt() { return V.len(this.pos) - this.ref.R; },
  fwd() { return Q.rot(this.q, [0, 0, -1]); },

  /* ── 遠航：離開時距離指數增長、抵達時指數縮減，從公尺到光年都平滑 ── */
  travel(b, o = {}) {
    const s = b.sys; this.mode = 'travel';
    const p0 = this.pos, r1 = o.r || this.viewR(b), same = this.ref === b;
    if (same) return this.glide(o.dir || this.viewDir(b, V.norm(p0)), r1 - b.R, o);
    const a0 = Math.max(.05, this.ref.kind === 'rock' ? this.alt() - this.ref.ground : V.len(p0) * .3);
    const qr = Q.conj(bodyQ(this.ref, this.t));
    let toT = V.sub(b.pos, this.toWorld()); if (s !== this.sys) toT = V.add(toT, V.mul(V.sub(s.G, this.sys.G), LY));
    const D = V.len(toT), dW = V.mul(toT, 1 / D), la = Math.log(D / 2 / a0 + 1), lb = Math.log(Math.max(D / 2 / r1, 1.01));
    const inter = s !== this.sys, ln = Math.log, M = ln(30 * LY);
    // 星際航程：在有東西可看的兩端與銀河尺度多停留，中間的黑暗快速帶過
    const cA = inter ? curve([0, .5, .68, 1], [0, ln(1e6 / a0), Math.max(ln(30 * LY / a0), ln(1e6 / a0) + 1), la]) : null, cB = inter ? curve([0, .34, .56, 1], [lb, Math.min(M - ln(r1), lb - 1), ln(90), 0]) : null;
    this.tv = { cA, cB, b, s, D, dW, dA: Q.rot(qr, dW), p0, q0: this.q, a0, r1, la, lb, um: inter ? .46 : la / (la + lb), u: 0, T: o.T || clamp(5 + .42 * (la + lb), 8, 26), B: false, R0: V.len(p0), o };
    if (App.prep) App.prep(b);
  },
  viewR(b) { return b.kind === 'star' ? b.R * 3.4 : b.kind === 'hole' ? HOLE_M * 36 : b.ring ? b.R * 4.1 : b.kind === 'giant' ? b.R * 3 : b.R * 2.55; },
  viewDir(b, from) { // 選一個光線好看的抵達方位
    if (b.kind === 'star') return V.norm([from[0], from[1] * .4 + .1, from[2]]);
    if (b.kind === 'hole') { const g = b.sys.G, h = Math.hypot(g[0], g[2]); return V.norm([g[0] / h, .115, g[2] / h]); } // 讓銀河核心落在黑洞後方
    const s = this.sunDir(b); let p = V.sub(from, V.mul(s, V.dot(from, s))); if (V.len(p) < .05) p = V.ortho(s); p = V.norm(p);
    if (b.ring) { let d = V.add(V.mul(s, .55), V.mul(p, .83)); d[1] = .17 * (d[1] < 0 ? -1 : 1); return V.norm(d); }
    const d = V.add(V.mul(s, .5), V.mul(p, .86)); d[1] *= .6; return V.norm(d);
  },
  stepTravel(dt) {
    const v = this.tv; v.u = Math.min(1, v.u + dt / v.T * sstep(0, .06, v.u + .012)); const u = v.u;
    if (!v.B && u >= v.um) { // 換手到目的地座標系
      v.B = true; if (v.s !== this.sys) this.setSys(v.s); this.setRef(v.b);
      v.d0 = V.norm(Q.rot(Q.conj(bodyQ(v.b, this.t)), V.mul(v.dW, -1))); v.d1 = v.o.dir || this.viewDir(v.b, v.d0); v.q0 = null;
    }
    if (!v.B) {
      const s = v.a0 * (Math.exp(v.cA ? v.cA(u / v.um) : v.la * u / v.um) - 1); let p = V.mad(v.p0, v.dA, s), r = V.len(p);
      const lift = Math.min(this.ref.R * 1.35, v.R0 + s * .8); if (this.ref.kind !== 'star' && r < lift) p = V.mul(p, lift / r); // 避開出發的天體
      this.pos = p; const up = V.dot(V.norm(p), v.dA) > .98 ? Q.rot(this.q, [0, 1, 0]) : V.norm(p);
      this.q = Q.slerp(v.q0, Q.look(v.dA, up), sstep(0, .42, u / v.um));
    } else {
      const w = (u - v.um) / (1 - v.um), e = 1 - (1 - w) ** 1.35, r = v.r1 * Math.exp(v.cB ? v.cB(w) : v.lb * (1 - e)), k = v.cB ? sstep(.5, 1, w) : sstep(.3, 1, w);
      const d = V.slerp(v.d0, v.d1, k); this.pos = V.mul(d, r);
      const L = Q.look(V.mul(d, -1), this.upFor(v.b, d)); if (!v.qb) v.qb = this.q; this.q = Q.slerp(v.qb, this.compose(v.b, L, r, k), sstep(0, .35, w));
      if (w >= 1) { this.g = this.ga = v.b.ground || 0; this.orbit(v.b, v.o.w); }
    }
  },
  upFor(b, d) { const y = [0, 1, 0]; return Math.abs(V.dot(d, y)) > .97 ? V.ortho(d) : y; },
  compose(b, L, r, k) { // 主體略偏離中心
    const a = Math.min(b.R / r, .5) * (b.kind === 'hole' ? 3 : b.ring ? .55 : .5) * k; return Q.mul(L, Q.mul(Q.axis([0, 1, 0], a * .55), Q.axis([1, 0, 0], b.kind === 'hole' ? a * .1 : a * .22)));
  },
  orbit(b, w = .012) { this.mode = 'orbit'; this.or = { b, w, t: 0, r: V.len(this.pos) }; },
  stepOrbit(dt) { const o = this.or; o.t += dt; const a = o.w * sstep(0, 3, o.t) * dt, q = Q.axis(o.b.kind === 'rock' ? V.norm(V.add([0, 1, 0], V.mul(V.ortho(V.norm(this.pos)), .2))) : [0, 1, 0], a); this.pos = Q.rot(q, this.pos); this.q = Q.norm(Q.mul(q, this.q)); if (o.dr) this.pos = V.mul(this.pos, Math.exp(o.dr * dt)); },

  /* ── 下降 / 上升：高度走對數，水平位移與高度成正比 ── */
  glide(dir, alt, o = {}) {
    const n0 = V.norm(this.pos), b = this.ref, a0 = Math.max(this.alt() - (b.ground || 0), .003); this.mode = 'glide';
    this.gl = { b, n0, dir: V.norm(dir), a0, a1: Math.max(alt, .003), q0: this.q, cv: a0 > 100 * LY ? curve([0, .5, .7, 1], [Math.log(a0), Math.log(220 * LY), Math.log(60 * b.R), Math.log(alt)]) : null, u: 0, T: o.T || clamp(7 + 1.5 * Math.abs(Math.log(a0 / alt)), 8, 24), o }; this.g = this.ga = b.ground || 0;
  },
  stepGlide(dt) {
    const v = this.gl, b = v.b; v.u = Math.min(1, v.u + dt / v.T); const e = v.u * v.u * (3 - 2 * v.u), a = Math.exp(v.cv ? v.cv(v.u) : mix(Math.log(v.a0), Math.log(v.a1), e));
    const f = x => Math.pow(x, .55), k = Math.abs(v.a0 / v.a1 - 1) < .2 ? e : clamp((f(v.a0) - f(a)) / (f(v.a0) - f(v.a1)), 0, 1);
    const n = V.slerp(v.n0, v.dir, k); this.follow(dt, .8); this.pos = V.mul(n, b.R + Math.max(this.g + a, (b.kind === 'rock' ? b.ground || 0 : 0) + Math.min(a, .08)));
    const h = v.o.head ? v.o.head : V.sub(v.dir, v.n0), tan = V.sub(h, V.mul(n, V.dot(h, n))), F = V.norm(V.len(tan) < 1e-6 ? V.ortho(n) : tan);
    const low = 1 - sstep(3, 900, a), pit = v.o.head ? mix(-.95, v.o.pitch ?? -.1, low) : -1.1; const L = v.o.head ? Q.look(V.add(V.mul(F, Math.cos(pit)), V.mul(n, Math.sin(pit))), n) : this.compose(b, Q.look(V.mul(n, -1), this.upFor(b, n)), V.len(this.pos), 1);
    this.q = Q.slerp(v.q0, L, sstep(0, .45, v.u)); if (v.u >= 1) { if (v.o.head) this.cruise(F, v.o); else this.orbit(b); }
  },
  follow(dt, k) { const b = this.ref; if (b.kind !== 'rock') { this.g = 0; return; } const t = Math.max(b.ground || 0, this.mode === 'cruise' ? (b.groundA ?? -99) : -99); this.g += (t - this.g) * (1 - Math.exp(-dt * k * (t > this.g ? 2.6 : 1))); },
  cruise(F, o = {}) { this.mode = 'cruise'; this.cr = { F, v: o.v || .26, a: o.alt || .6, pitch: o.pitch ?? -.1, t: 0, q0: this.q, sway: o.sway ?? .16 }; },
  stepCruise(dt) {
    const c = this.cr, b = this.ref; c.t += dt; let n = V.norm(this.pos); this.follow(dt, .75); const v = c.v * sstep(0, 4, c.t), r = b.R + this.g;
    n = V.norm(V.mad(n, c.F, v * dt / r)); c.F = V.norm(V.sub(c.F, V.mul(n, V.dot(c.F, n)))); const floor = (b.ground || 0) + .09, h = Math.max(this.g + c.a, floor); if (h === floor) this.g = floor - c.a; this.pos = V.mul(n, b.R + h);
    const yaw = Math.sin(c.t * .13) * c.sway, S = V.cross(c.F, n), f = V.add(V.mul(c.F, Math.cos(yaw)), V.mul(S, Math.sin(yaw))), p = c.pitch + .02 * Math.sin(c.t * .21);
    const roll = -Math.cos(c.t * .13) * c.sway * .35; this.q = Q.slerp(c.q0, Q.mul(Q.look(V.add(V.mul(f, Math.cos(p)), V.mul(n, Math.sin(p))), n), Q.axis([0, 0, 1], roll)), sstep(0, 5, c.t));
  },
  /* ── 墜入黑洞 ── */
  fall() { this.mode = 'fall'; const r = V.len(this.pos) / HOLE_M; this.fa = { r0: r, t: 0, T: 30, n: V.norm(this.pos), q0: this.q }; },
  stepFall(dt) {
    const f = this.fa; f.t += dt; const u = f.t / f.T, r = .99 + (f.r0 - .99) * Math.max(0, 1 - u) ** 2.1; const az = 2.6 * u * u + 3.2 * u ** 6; let n = Q.rot(Q.axis([0, 1, 0], az), f.n); const y = mix(f.n[1], .3, sstep(.35, .9, u)); const h = Math.hypot(n[0], n[2]) || 1; n = V.norm([n[0] / h, y / Math.sqrt(1 - Math.min(y * y, .9)), n[2] / h]);
    this.pos = V.mul(n, r * HOLE_M); const tan = V.norm(V.cross([0, 1, 0], n)), back = sstep(.5, .76, u);
    let d = V.norm(V.add(V.mul(n, -1), V.mul(tan, .45 * u))); d = V.slerp(d, V.norm(V.add(n, V.mul(tan, .35))), back); this.q = Q.slerp(f.q0, Q.look(d, [0, 1, 0]), sstep(0, .2, u)); this.fadeW = sstep(.93, 1, u); return u >= 1.02;
  },

  /* ── 手動飛行 ── */
  stepFree(dt) {
    const b = this.nearest(); if (b !== this.ref) this.setRef(b); const K = this.keys, n = V.norm(this.pos), al = this.alt(), low = b.kind === 'rock' && al < b.R * .35;
    let yaw = this.look[0], pit = this.look[1]; this.look = [0, 0]; yaw += ((K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0)) * dt * .9; pit += ((K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0)) * dt * .7;
    const up = low ? n : Q.rot(this.q, [0, 1, 0]); if (yaw) this.q = Q.mul(Q.axis(up, yaw), this.q);
    if (pit) { const q2 = Q.mul(this.q, Q.axis([1, 0, 0], pit)); if (!low || Math.abs(V.dot(Q.rot(q2, [0, 0, -1]), n)) < .995) this.q = q2; }
    const rl = (K.KeyQ ? 1 : 0) - (K.KeyE ? 1 : 0); if (rl) this.q = Q.mul(this.q, Q.axis([0, 0, 1], rl * dt * .9));
    if (low) { const f = this.fwd(); if (Math.abs(V.dot(f, n)) < .97) this.q = Q.slerp(this.q, Q.look(f, n), 1 - Math.exp(-dt * 2.2 * (1 - sstep(.1, .35, al / b.R)))); }
    this.q = Q.norm(this.q);
    let m = [(K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), (K.Space ? 1 : 0) - (K.KeyC || K.ControlLeft ? 1 : 0), (K.KeyS ? 1 : 0) - (K.KeyW || this.touch ? 1 : 0)];
    let d = Infinity; for (const o of this.sys.bodies) { const w = this.rel(o); d = Math.min(d, Math.max(V.len(w) - o.R - (o === b ? (b.ground || 0) : 0), .0015)); }
    if (b.kind === 'hole') d = Math.max(V.len(this.pos) * .5, HOLE_M * .1);
    const sp = Math.max(d * .75, .012) * this.thr * (K.ShiftLeft || K.ShiftRight ? 3 : 1); let tv = V.mul(Q.rot(this.q, m), V.len(m) ? sp / V.len(m) : 0);
    this.vel = V.lerp(this.vel, tv, 1 - Math.exp(-dt * (V.len(m) ? 2.6 : 2.2))); const vl = V.len(this.vel); if (vl > sp * 1.05 && vl > 0) this.vel = V.mul(this.vel, mix(sp / vl, 1, Math.exp(-dt * 8)));
    let p = V.mad(this.pos, this.vel, dt), r = V.len(p); const mn = b.kind === 'rock' ? b.R + Math.max(b.ground || 0, b.sea ? 0 : -99) + .0022 : b.kind === 'hole' ? 0 : b.R * 1.02; if (r < mn) { p = V.mul(p, mn / r); }
    this.pos = p; if (b.kind === 'hole' && V.len(p) < HOLE_M * .25) { this.fadeW = Math.min(1, this.fadeW + dt * 1.5); if (this.fadeW >= 1) App.reborn(); }
    // 星際空間：換到最近的恆星系
    if (V.len(this.toWorld()) > .2 * LY) { const G = this.galPos(); let bs = this.sys, bd = 1e99; for (const s of this.u.systems) { const e = V.len(V.sub(s.G, G)); if (e < bd) { bd = e; bs = s; } } if (bs !== this.sys && bd < .7 * V.len(V.sub(this.sys.G, G))) this.setSys(bs); }
  },
  rel(o) { return V.sub(Q.rot(Q.conj(bodyQ(this.ref, this.t)), V.sub(o.pos, this.ref.pos)), this.pos); },
  galPos() { return V.mad(this.sys.G, this.toWorld(), 1 / LY); },
  nearest() { let m = 1e99, r = this.sys.primary; for (const b of this.sys.bodies) { if (b === this.sys.primary) continue; const d = V.len(this.rel(b)) / b.R * (b === this.ref ? .8 : 1); if (d < 14 && d < m) { m = d; r = b; } } return r; },

  /* ── 挑景點：讀回粗略高度圖，找低角度陽光、靠海又近山的地方 ── */
  scenic(b, want) {
    const s = this.sunDir(b), H = b.roots.map(t => t.layer >= 0 ? Terrain.readTile(t) : null), r = RNG(b.seed + 5); let best = null, bs = -1e9;
    const wd = want ? this.dirTo(b, want) : null, cov = b.cloud && b.lut ? Sky.readCover(b) : null;
    for (let i = 0; i < 2600; i++) {
      const f = r.int(6), x = 8 + r.int(113), y = 8 + r.int(113), h = H[f]; if (!h) continue; const g = (a, c) => h[(y + c) * TN + x + a], c = g(0, 0); const [F, U, W] = FACES[f], n = V.norm(V.add(F, V.add(V.mul(U, x / 64 - 1), V.mul(W, y / 64 - 1)))), se = V.dot(n, s);
      let sc = -Math.abs(se - (b.type === 'lava' ? .1 : .27)) * 9 - Math.max(0, Math.abs(n[1]) - .55) * 8; if (se < .05) continue;
      let sea = 0, mt = -99, lo = 99, md = null; for (let j = 0; j < 12; j++) { const a = j / 12 * 6.283, d = 1 + j % 3; const e = g(Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)); if (e < (b.type === 'lava' ? -.13 : -.02)) sea++; lo = Math.min(lo, e); if (e > mt) { mt = e; md = [Math.cos(a), Math.sin(a)]; } }
      if (b.sea) sc += (c > .02 && c < .8 ? 2 : -3) + (sea >= 2 && sea <= 7 ? 1.6 : 0) + Math.min(mt, 3.5) * 1.7; else { sc += Math.min(mt - lo, 3.5) * 1.6; if (b.type === 'lava') sc += (sea >= 2 && sea <= 9 && c > -.1 && c < .5 ? 5 : 0) - (c < -.12 ? 5 : 0); }
      if (wd) {
        const e = V.dot(n, wd); sc -= Math.abs(e - (want.kind === 'hole' ? .24 : .3)) * 16;
        if (b.sea) { const T = V.norm(V.sub(U, V.mul(n, V.dot(U, n)))), B = V.cross(n, T), a = V.dot(wd, T), o = V.dot(wd, B), l = Math.hypot(a, o); for (const q of [1, 2, 4]) sc += g(Math.round(a / l * q), Math.round(o / l * q)) < -.01 ? 1.5 : 0; if (c > .4) sc -= 2; }
      }
      if (cov) { const q = cov(n); sc -= Math.abs(q - .3) * 6 + (q > .5 ? 3 : 0); }
      if (sc > bs) { bs = sc; const T = V.norm(V.sub(U, V.mul(n, V.dot(U, n)))), B = V.cross(n, T); let hd = md ? V.add(V.mul(T, md[0]), V.mul(B, md[1])) : T; const st = V.norm(V.sub(s, V.mul(n, se))); if (V.dot(hd, st) > .75 || V.dot(hd, st) < -.6) hd = V.add(V.mul(hd, .3), V.cross(n, st)); hd = V.norm(V.add(hd, V.mul(st, .35))); if (wd) hd = V.norm(V.sub(wd, V.mul(n, V.dot(wd, n)))); best = { n, hd }; }
    }
    if (!best) return { n: V.norm(V.add(s, V.mul(V.ortho(s), 1.6))), hd: V.ortho(s) };
    // 第二階段：在 70 公里見方的細圖裡，找眼前視野最有起伏的立足點與方向
    const L = Math.max(2, Math.round(Math.log2(2 * b.R / 80))), P = Terrain.patch(b, best.n, L); if (!P) return best;
    const { t, h } = P, [, U, W] = FACES[t.face], km = t.S * b.R / 128, G = (x, y) => h[clamp(Math.round(y), 0, 128) * TN + clamp(Math.round(x), 0, 128)], sz = t.size; bs = -1e9; let out = best;
    for (let i = 0; i < 900; i++) {
      const x = 14 + r() * 100, y = 14 + r() * 100, c = G(x, y); if (b.sea && c < .008) continue; if (b.type === 'lava' && c < -.13) continue;
      const n = V.norm(V.add(t.q0, V.add(V.mul(U, (x / 128 - .5) * sz), V.mul(W, (y / 128 - .5) * sz)))), T = V.norm(V.sub(U, V.mul(n, V.dot(U, n)))), B = V.cross(n, T), se = V.dot(n, s), sa = Math.atan2(V.dot(s, B), V.dot(s, T));
      for (let j = 0; j < (wd ? 1 : 8); j++) {
        const a = wd ? Math.atan2(V.dot(wd, B), V.dot(wd, T)) : j / 8 * 6.283, cs = Math.cos(a), sn = Math.sin(a); let wet = 0, nr = 0, far = -99, lo = 99, rough = 0, pr = c;
        for (const q of [.7, 1.4, 2.4, 3.6, 5, 7, 10, 14, 19, 25]) { const e = G(x + cs * q / km, y + sn * q / km); if (q < 8) { if (e < (b.type === 'lava' ? -.13 : 0)) wet++; nr = Math.max(nr, e - c); lo = Math.min(lo, e); } else far = Math.max(far, e); rough += Math.abs(e - pr); pr = e; }
        const da = Math.cos(a - sa); let sc = Math.min(rough, 3) * 1.1 + clamp(c - Math.max(lo, b.sea ? 0 : -99), 0, .9) * 2.2 + clamp(far, 0, 3) * .9 - Math.max(0, nr - .25) * 5;
        if (b.sea || b.type === 'lava') sc += wet >= 1 && wet <= 5 ? 2.6 : wet > 5 ? 1.2 : 0; if (b.sea && c > .9) sc -= (c - .9) * 6; if (!wd) sc += da > -.35 && da < .8 ? 1.1 : 0; if (sc > bs) { bs = sc; out = { n, hd: V.add(V.mul(T, cs), V.mul(B, sn)) }; }
      }
    }
    return out;
  },
  land(b, o = {}) { const s = this.scenic(b, o.want); this.glide(s.n, o.alt || .55, { head: s.hd, pitch: o.pitch ?? -.1, v: o.v || .26, alt: o.alt || .55, T: o.T, sway: o.sway }); },

  /* ── 導覽腳本 ── */
  startTour() {
    const u = this.u, A = u.systems[0], H = u.systems[1], L = u.systems[2], [st, te, mo, gi, sa] = A.bodies, lv = L.bodies[1], hl = H.bodies[0], wp = H.bodies[1]; const say = App.say.bind(App);
    this.tour = { i: -1, t: 0, steps: [
      [() => { say(`這座銀河由種子 ${u.seed} 生成，前往「${A.name}」`); this.travel(st, { T: 17 }); }, 'orbit', 6],
      [() => { say(`${te.name}，${KIND[te.type]}`); this.travel(te); }, 'orbit', 8],
      [() => { say('穿過大氣層。山稜、溪溝與海岸線都是現在才算出來的'); this.land(te, { alt: .62, v: .34, pitch: -.13 }); }, 'cruise', 30],
      [() => { say(`${gi.name}，環的厚度與陰影由光線決定`); this.travel(gi, { T: 17 }); }, 'orbit', 10],
      [() => { say(`${sa.name}，天空裡掛著它的母星`); this.travel(sa); }, 'orbit', 3],
      [() => { this.land(sa, { want: gi, pitch: .07, alt: .4, v: .22, sway: .1 }); }, 'cruise', 20],
      [() => { say(`跨越 ${Math.round(V.len(V.sub(L.G, A.G))).toLocaleString()} 光年，前往紅色恆星「${L.name}」`); this.travel(lv, { T: 20 }); }, 'orbit', 5],
      [() => { say(`${lv.name}，${KIND.lava}`); this.land(lv, { alt: .45, v: .24, pitch: -.12 }); }, 'cruise', 16],
      [() => { say(`離開銀河盤面，前往自旋黑洞「${H.name}」`); this.travel(hl, { T: 20 }); }, 'orbit', 13],
      [() => { say('每個像素都沿克爾時空的測地線往回追光'); this.or.dr = -.09; }, 'orbit', 13],
      [() => { say(`${wp.name}，在黑洞的光裡`); this.travel(wp, { T: 13 }); }, 'orbit', 3],
      [() => { this.land(wp, { want: hl, pitch: .1, alt: .35, v: .2, sway: .08 }); }, 'cruise', 18],
      [() => { say('回到黑洞，越過事件視界'); this.travel(hl, { r: HOLE_M * 17, T: 12 }); }, 'orbit', 2],
      [() => { this.fall(); }, 'never', 0]] };
  },
  stepTour(dt) { const T = this.tour; if (T.i < 0) { T.i = 0; T.t = 0; T.steps[0][0](); return; } const [, md, hold] = T.steps[T.i]; if (this.mode === md) { T.t += dt; if (T.t >= hold) { if (T.steps[T.i + 1]) { T.i++; T.t = 0; T.steps[T.i][0](); } } } },
  stop() { if (this.mode !== 'free' || this.tour) { this.tour = null; this.mode = 'free'; this.vel = [0, 0, 0]; this.fadeW = 0; App.after = null; App.modeUI(); } },

  update(dt) {
    const moving = this.mode === 'travel' || this.mode === 'glide'; this.tEase += ((moving ? 0 : 1) - this.tEase) * (1 - Math.exp(-dt * 3)); if (moving && this.tEase < .02) this.tEase = 0;
    this.t += dt * this.tScale * this.tEase; const before = this.pos, rb = this.ref;
    if (this.tour) this.stepTour(dt);
    if (this.mode === 'travel') this.stepTravel(dt); else if (this.mode === 'orbit') this.stepOrbit(dt); else if (this.mode === 'glide') this.stepGlide(dt); else if (this.mode === 'cruise') this.stepCruise(dt); else if (this.mode === 'fall') { if (this.stepFall(dt)) App.reborn(); }
    else if (this.mode === 'wait') { }
    else if (this.mode === 'title') { const a = dt * .008, q = Q.axis([0, 1, 0], a), c = V.mul(V.mul(this.sys.G, -1), LY); this.pos = V.add(c, Q.rot(q, V.sub(this.pos, c))); this.q = Q.norm(Q.mul(q, this.q)); }
    else this.stepFree(dt);
    if (this.mode !== 'fall' && this.fadeW > 0 && !(this.ref.kind === 'hole' && V.len(this.pos) < HOLE_M * .25)) this.fadeW = Math.max(0, this.fadeW - dt * .5);
    if (rb === this.ref && dt > 0) { const s = V.len(V.sub(this.pos, before)) / dt; this.speed += (s - this.speed) * (1 - Math.exp(-dt * 6)); }
  }
};
