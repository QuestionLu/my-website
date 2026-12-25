'use strict';
/* ═════════ 會壞的場景 ═════════ 桌椅、燈籠、火藥罈、爆炸、掀桌 */
Object.assign(Models, {
  furn: {},
  /* 木頭順紋裂開：先沿 x 壓扁再切，還原後碎片自然變長 */
  splinter(m, n, seed, thick, kx = .36) { const a = new Mesh().add(m, { s: [kx, 1, 1] }), f = fracture(a, surfSeeds(a, n, RNG(seed)), thick), o = new Mesh(); o.add(f, { s: [1 / kx, 1, 1] }); for (let i = 0; i < o.count; i++) if (o.m[i * 6 + 4]) { o.m[i * 6] = MAT.wood; o.m[i * 6 + 1] = 6; } o.shards = f.shards.map(s => { const u = v => [v[0] / kx, v[1], v[2]], ext = s.ext.map(u); return { c: u(s.c), r: Math.max(...ext.map(V.len)), area: s.area, ext }; }); return o; },
  getFurn(f) { let g = this.furn[f.key]; if (!g) { const m = f.mesh, n = f.k === 'table' ? 34 : f.k === 'bamboo' ? 13 : 24; g = this.furn[f.key] = { geo: new Geo(m), frag: new Geo(this.splinter(m, n, hashStr(f.key), f.k === 'table' ? .019 : f.k === 'bamboo' ? .008 : .011, f.k === 'bamboo' ? 1 : .36)) }; } return g; },
  getLan(l) { let g = this.furn[l.key]; if (!g) g = this.furn[l.key] = { geo: new Geo(l.mesh), frag: new Geo(fracture(l.mesh, surfSeeds(l.mesh, 16, RNG(hashStr(l.key))), .002)) }; return g; }
});
Object.assign(G, {
  tm: [], furns: [], lans: [],
  later(t, f) { this.tm.push({ t, f }); }, runTm(dt) { if (!this.tm.length) return; const L = this.tm; this.tm = []; for (const x of L) { x.t -= dt; x.t <= 0 ? x.f() : this.tm.push(x); } },
  startFurn(L) {
    this.furns = L.furn.map((f, i) => { const g = Models.getFurn(f), id = W.alloc(1), q = Q.axis([0, 1, 0], f.yaw); W.par(id, 1, 0, 0, false); W.par(id, 1, 3, -1, false); W.put(id, f.p, q); return { ...f, i, g, id, q, p: f.p.slice(), cols: L.col.slice(f.c0, f.c1), draw: W.draw(g.geo, id) }; });
    this.lans = L.lan.map(l => { const g = Models.getLan(l), id = W.alloc(1), q = [0, 0, 0, 1]; W.par(id, 1, 3, -1, false); W.put(id, l.p, q); if (L.col[l.ci]) L.col[l.ci].off = false; return { ...l, g, id, p: l.p.slice(), draw: W.draw(g.geo, id), off: null }; });
  },
  lampLights(t) { const o = []; this.L.lights.forEach((l, i) => { const k = this.lans.find(x => x.li === i); if (k && k.off !== null && t >= k.off) return; o.push({ ...l }); }); return o; },
  woodTick(b, s, n, at) { if (s > 1.2 && Math.random() < .5) Snd.play('woodtick', { p: at, v: clamp(s * .07, .04, .4), r: .8 + Math.random() * .6 }); },
  /* 桌椅受損與碎裂 */
  hurtFurn(i, p, d, k) { const f = this.furns[i]; if (!f || f.gone) return; f.hp -= k; Fx.wood(p, V.mul(d, -1), .8); Snd.play('woodhit', { p, v: .8, r: .9 + Math.random() * .25 }); if (f.hp <= 0) this.breakFurn(f, p, V.mul(d, 2.2), 4); },
  breakFurn(f, at, v, k = 4) {
    if (f.gone) return; f.gone = true; if (f.k === 'bamboo') this.bmb++; W.end(f.draw); for (const c of f.cols) c.off = true; this.navDirty = true; const r = Math.max(f.w, f.d) * .75, a = [f.p[0] - r, f.p[1] - .1, f.p[2] - r], b = [f.p[0] + r, f.p[1] + f.h + .5, f.p[2] + r]; Nav.patch(a[0], a[2], b[0], b[2]); const Tq = f.tr || { p: f.p, q: f.q };
    this.fragGeo(null, Tq.p, Tq.q, v, at, k, 0, 0, 1, f.g.frag, { rim: -1, kind: 'wood', e: .22, onHit: G.woodTick }); this.dropTop(f, v); Ph.wakeBox(a, b); Fx.wood(at, V.norm(V.add(v, [0, 1.5, 0])), 1.6); Snd.play('woodbreak', { p: at, v: f.k === 'table' ? 1 : .8, r: f.k === 'table' ? .9 : f.k === 'bamboo' ? 1.5 : 1.15 });
  },
  /* 桌上的器物落下（或被掀飛） */
  dropTop(f, v, thrown) { const y = f.p[1] + f.h; for (const it of this.allProps.slice()) { if (it.gone || it.held || it.body) continue; const dx = Math.abs(it.pos[0] - f.p[0]), dz = Math.abs(it.pos[2] - f.p[2]); if (dx > f.w / 2 + .08 || dz > f.d / 2 + .08 || Math.abs(it.pos[1] - y) > .14) continue; W.end(it.d); const u = thrown ? V.add(v, [(Math.random() - .5) * 1.6, Math.random() * 1.6, (Math.random() - .5) * 1.6]) : [v[0] * .25 + Math.random() - .5, .9 + Math.random() * .8, v[2] * .25 + Math.random() - .5]; this.release(it, it.pos, it.q, u, [Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4], !!thrown); } },
  /* 掀桌：桌面立起來變成掩體，桌上的東西飛出去 */
  flip(f, d) {
    const ax = Math.abs(d[0]) > Math.abs(d[2]) ? 0 : 2, sg = Math.sign(d[ax]) || 1, dv = [0, 0, 0]; dv[ax] = sg; const w = ax === 0 ? f.w : f.d, span = ax === 0 ? f.d : f.w, o = [f.p[0], f.p[1] + .4, f.p[2]]; for (const c of f.cols) c.off = true; const hit = Ph.ray(o, dv, w / 2 + f.h + .1, true); const room = hit ? hit.t : 9, back = clamp(w / 2 + f.h + .05 - room, f.h * .45, f.h + w / 2);
    f.fl = { t: 0, T: .30, ax, sg, w, span, back, dv }; f.k = 'flip'; this.navDirty = true; this.dropTop(f, V.add(V.mul(dv, 6.4), [0, 2.4, 0]), true); Ph.wakeBox([f.p[0] - .8, f.p[1], f.p[2] - .8], [f.p[0] + .8, f.p[1] + 1.2, f.p[2] + .8]); Snd.play('heave', { p: f.p, v: 1 }); this.pulse(.16); Pl.kv[1] += 1.5; Pl.sw = { t: 0, k: 1, ty: 'throw', T: .3 }; Pl.cool = .25; Style.feat('flip');
    for (const e of this.en) if (e.alive && e.st !== 'asm') { const v = V.sub(e.pos, f.p); if (V.dot(v, dv) > 0 && V.dot(v, dv) < w / 2 + f.h + .5 && Math.abs(v[2 - ax]) < span / 2 + .3) e.stagger(dv, 1.2); }
  },
  stepFurn(dt) { for (const f of this.furns) { const F = f.fl; if (!F || F.done || f.gone) continue; F.t = Math.min(1, F.t + dt / F.T); const u = F.t * F.t * (3 - 2 * F.t), an = u * Math.PI / 2, axis = F.ax === 0 ? [0, 0, -F.sg] : [F.sg, 0, 0], pv = V.add(f.p, V.mul(F.dv, F.w / 2)), qr = Q.axis(axis, an), q = Q.mul(qr, f.q), p = V.add(V.add(pv, Q.rot(qr, V.sub(f.p, pv))), V.mul(F.dv, -F.back * u)); W.set(f.id, p, q); f.tr = { p, q }; if (F.t >= 1) { F.done = true; const x = pv[F.ax] + F.sg * (f.h - F.back), t = .06, a = [0, f.p[1], 0], b = [0, f.p[1] + F.w, 0]; a[F.ax] = Math.min(x, x - F.sg * t); b[F.ax] = Math.max(x, x - F.sg * t); a[2 - F.ax] = f.p[2 - F.ax] - F.span / 2; b[2 - F.ax] = f.p[2 - F.ax] + F.span / 2; const c = Ph.addCol({ a, b, fi: f.i }); f.cols = [c]; f.hp = 4; Nav.patch(f.p[0] - 1.8, f.p[2] - 1.8, f.p[0] + 1.8, f.p[2] + 1.8); Snd.play('woodbreak', { p, v: .5, r: .7 }); Pl.shake = Math.max(Pl.shake, .5); } } },
  /* 燈籠：打下來，落地起火 */
  dropLan(l, d) {
    if (l.gone) return; l.gone = true; l.off = W.t; W.par(l.id, 1, 1, .75); if (this.L.col[l.ci]) this.L.col[l.ci].off = true; Fx.gold(l.p, V.mul(d, -1), .8); Snd.play('woodhit', { p: l.p, v: .8, r: 1.4 }); const me = this;
    Ph.add({ dyn: l.id, p: l.p, q: [0, 0, 0, 1], v: V.add(V.mul(d, 1.2), [0, .3, 0]), w: [Math.random() * 3, 1, Math.random() * 3], r: Math.max(l.r, l.h / 2), ext: [[l.r * .7, 0, 0], [-l.r * .7, 0, 0], [0, -l.h / 2, 0], [0, l.h / 2, 0], [0, 0, l.r * .7], [0, 0, -l.r * .7]], kind: 'chunk', e: .1, onHit(b, s, n, at) { if (s < 1) return; b.dead = true; W.end(l.draw); me.fragGeo(null, b.p, b.q, [0, 1, 0], at, 3, 0, 0, 1, l.g.frag, { rim: -1, off: 1, kind: 'wood', onHit: me.woodTick }); me.fire(at, 1.25 + l.r * 1.6); }, onMove: null, lan: l });
  },
  /* 火：燈籠或油引燃，燒碎下方的敵人 */
  fire(p, r) { Fx.ev('fire', p, [0, 1, 0], { n0: 26, life: .6, sz: r * .17, spd: r * 6, c: [1, 1, 1] }); Fx.ev('spark', p, [0, 1, 0], { n0: 50, life: .8, sz: .014, spd: 7, c: [9, 4.6, 1.2] }); W.evs.push({ ty: 14, t0: W.t, p: p.slice(), life: .3, r: r * .7 }); Fx.ev('flame', V.add(p, [0, .02, 0]), [0, 1, 0], { n0: 26, life: 5.5, sz: .085 * r, spd: .9, c: [.6, .6, .6] }); Snd.play('fire', { p, v: .9 }); for (const e of this.en) if (e.alive && e.st !== 'asm' && V.len(V.sub(V.add(e.pos, [0, .7, 0]), p)) < r + .35) this.hit(e, 1, e.chest(), V.norm(V.add(V.sub(e.pos, p), [0, .6, 0])), 4, 'fire'); for (const it of this.allProps) if (!it.gone && !it.held && it.boom && V.len(V.sub(it.p(), p)) < r + .4) this.breakProp(it, it.p(), [0, 1, 0]); },
  /* 爆炸 */
  boom(p, r, o = {}) {
    Fx.boom(p, r); Snd.play('boom', { p, v: 1, r: .92 + Math.random() * .16 }); this.hs = Math.max(this.hs, .06); const E = Pl.eye(), dp = V.len(V.sub(E, p)); Pl.shake = Math.max(Pl.shake, clamp(2.6 - dp * .22, .3, 2.2)); Pl.fovP = Math.max(Pl.fovP, .06); const up = V.add(p, [0, .35, 0]);
    let n = 0; for (const e of this.en) { if (!e.alive || e.st === 'asm') continue; const c = V.add(e.pos, [0, .9 * (e.sc || 1), 0]), d = V.sub(c, p), l = V.len(d); if (l > r || (l > .9 && !Ph.los(up, c))) continue; n++; this.hit(e, 1, V.mad(c, V.norm(d), -.15), V.norm(V.add(d, [0, .5, 0])), 7.5, o.from || 'boom'); }
    for (const f of this.furns) if (!f.gone) { const c = [f.p[0], f.p[1] + f.h * .6, f.p[2]], d = V.sub(c, p), l = V.len(d); if (l < r * .85) this.breakFurn(f, V.mad(c, V.norm(d), -.3), V.mul(V.norm(V.add(d, [0, .8, 0])), 5.5 * (1 - l / r) + 2), 6); }
    for (const it of this.allProps.slice()) if (!it.gone && !it.held) { const c = it.p(), d = V.sub(c, p), l = V.len(d); if (l < r * .95) it.boom ? this.later(.06 + l * .05, () => { if (!it.gone && !it.held) this.breakProp(it, it.p(), [0, 1, 0]); }) : this.breakProp(it, c, V.mul(V.norm(V.add(d, [0, .6, 0])), 5 * (1 - l / r) + 1.5)); }
    for (const P of this.panes) if (!P.dead) { const c = P.col, q = [0, 1, 2].map(i => clamp(p[i], c.a[i], c.b[i])), d = V.sub(q, p), l = V.len(d); if (l < r * 1.15) this.breakPane(P, q, V.norm(l > .01 ? d : [0, 1, 0]), 5); }
    for (const l of this.lans) if (!l.gone && V.len(V.sub(l.p, p)) < r) this.dropLan(l, V.norm(V.sub(l.p, p))); Ph.blast(p, r * 1.7, 9);
    if (!Pl.dead && (V.len(V.sub([Pl.pos[0], Pl.pos[1] + .8, Pl.pos[2]], p)) < r * .58) && Ph.los(up, [E[0], E[1] - .3, E[2]])) this.die(V.mad(E, V.norm(V.sub(p, E)), .3), V.norm(V.sub(E, p))); return n;
  }
});
