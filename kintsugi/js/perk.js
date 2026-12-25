'use strict';
/* ═════════ 釉方 ═════════ 入窯與無盡裡三選一的能力。c 是牌面大字，r 稀有度 0 凡 1 良 2 絕 */
const PERK = {
  chain: { n: '開片', c: '裂', r: 0, m: 2, d: ['敵人碎裂時，碎片會打傷兩公尺內的其他敵人', '範圍更大，而且一碎就碎一片'] },
  feed: { n: '連珠', c: '珠', r: 0, m: 2, d: ['每碎一個敵人，手上的槍多一發', '每碎一個敵人，手上的槍多兩發'] },
  load: { n: '滿膛', c: '滿', r: 0, m: 2, d: ['拿到的槍，子彈多一半', '拿到的槍，子彈多一倍'] },
  heavy: { n: '重手', c: '重', r: 0, m: 1, d: ['不管丟什麼，砸中就碎'] },
  fist: { n: '鐵拳', c: '拳', r: 0, m: 1, d: ['一拳就碎，盾和甕也擋不住'] },
  slow: { n: '遲火', c: '遲', r: 0, m: 2, d: ['敵人的子彈慢兩成', '敵人的子彈再慢兩成'] },
  still: { n: '入定', c: '定', r: 0, m: 2, d: ['站著不動時，時間幾乎完全停住', '連轉頭都不太花時間'] },
  light: { n: '輕功', c: '輕', r: 0, m: 1, d: ['跑得更快，還能在空中再跳一次'] },
  mag: { n: '吸鐵', c: '吸', r: 0, m: 1, d: ['空手時，附近的武器會自己飛到手上'] },
  gain: { n: '聚氣', c: '氣', r: 0, m: 2, d: ['金線漲得快一半', '金線漲得快一倍'] },
  heal: { n: '補胎', c: '補', r: 0, m: 9, d: ['補回兩條命'], need: () => G.run && G.run.hp < G.run.max },
  arm: { n: '帶刀', c: '刀', r: 1, m: 1, d: ['每間房開場就握著一把環首刀'], need: () => G.run },
  bomb: { n: '炸胎', c: '炸', r: 1, m: 1, d: ['丟出去的瓷器會炸開'] },
  bounce: { n: '回彈', c: '彈', r: 1, m: 2, d: ['子彈打到牆會彈向最近的敵人', '可以彈兩次'] },
  pierce: { n: '穿胎', c: '穿', r: 1, m: 1, d: ['子彈能連穿兩個敵人，也能穿盾'] },
  home: { n: '牽絲', c: '牽', r: 1, m: 2, d: ['子彈會往敵人身上偏', '子彈會明顯轉彎追人'] },
  guard: { n: '護身片', c: '護', r: 1, m: 2, d: ['身邊繞著兩片碎瓷，各擋一顆子彈；每碎三個敵人補一片', '碎瓷增加到四片'] },
  thick: { n: '厚胎', c: '厚', r: 1, m: 3, d: ['多一條命，並立刻補滿一條'] },
  ret: { n: '回手', c: '回', r: 1, m: 1, d: ['丟出去的武器會自己飛回手中，回程也會傷人'] },
  quake: { n: '金剛', c: '剛', r: 1, m: 1, d: ['中彈補起來的瞬間，震碎三公尺內所有敵人'] },
  dash: { n: '縮地', c: '縮', r: 2, m: 1, d: ['按 Shift 瞬間閃身，可以穿過子彈'] },
  wave: { n: '劍氣', c: '斬', r: 2, m: 1, d: ['揮刀放出一道刀氣，一路斬到底'] },
  twin: { n: '雙響', c: '雙', r: 2, m: 1, d: ['每次開槍多射一發'] },
  reply: { n: '回敬', c: '敬', r: 2, m: 1, d: ['擦身而過的子彈會掉頭，打回開槍的人身上'] },
  storm: { n: '萬片', c: '萬', r: 2, m: 1, d: ['萬片歸宗一次能打六個敵人'] }
};
const RAR = ['凡', '良', '絕'];
const Perk = {
  own: {}, reset() { this.own = {}; this.sync(); },
  sync() { G.pk = { ...this.own }; G.eSpd = Math.pow(.8, G.pk.slow || 0); if (G.pk.pierce) G.pk.pierce = 1; },
  add(id) { this.own[id] = (this.own[id] || 0) + 1; this.sync(); const R1 = G.run; if (R1) { if (id === 'heal') { delete this.own.heal; this.sync(); R1.hp = Math.min(R1.max, R1.hp + 2); } if (id === 'thick') { R1.max++; R1.hp = Math.min(R1.max, R1.hp + 1); } } if (id === 'guard') G.gn = 2 * this.own.guard; UI.perks(); },
  /* 抽三張：越後面越容易出稀有 */
  draw(room, n = 3) { const out = [], w = [1, .42 + room * .05, .08 + room * .035], pool = Object.keys(PERK).filter(k => (this.own[k] || 0) < PERK[k].m && (!PERK[k].need || PERK[k].need()) && !(k === 'thick' && !G.run)); while (out.length < n && pool.length) { const ws = pool.map(k => w[PERK[k].r] * (this.own[k] ? 1.15 : 1) * (k === 'heal' ? 1.6 : 1)), s = ws.reduce((a, b) => a + b, 0); let x = Math.random() * s, i = 0; while (i < pool.length - 1 && (x -= ws[i]) > 0) i++; out.push(pool[i]); pool.splice(i, 1); } return out; }
};
Object.assign(G, {
  gn: 0, gk: 0, cres: [],
  onKill(e, p, d, from) {
    const K = this.pk; if (K.chain) { const r = 1.9 + .6 * (K.chain - 1), c0 = e.chest(); Fx.rings(c0, [0, 1, 0], r * .5, .35); for (const o of this.en) if (o !== e && o.alive && o.st !== 'asm') { const v = V.sub(o.chest(), c0), L = V.len(v); if (L < r + .3 * o.sc) this.later(.07 + L * .05, () => { if (o.alive && o.st !== 'asm') { const dd = V.norm(V.add(v, [0, .2, 0])); if (o.ar) o.armor(1, o.chest(), dd); else if (!this.hurt(o, K.chain > 1 ? 9 : 2, 1, o.chest(), dd, 5, 'chain')) { o.stagger(dd, .5); Fx.shatter(o.chest(), dd, .4, this.dustC(o.style)); } } }); } }
    if (K.feed && Pl.w && GUN[Pl.w.type] && Pl.w.type !== 'blade') Pl.w.n = Math.min(Pl.w.n + K.feed, GUN[Pl.w.type].n * 2); if (K.guard && ++this.gk % 3 === 0) this.gn = Math.min(2 * K.guard, this.gn + 1);
  },
  after(it) { if (this.pk.ret && it.mine && it.wp && it.body && (it.type === 'blade' || it.n > 0)) { it.body.ret = { t: 0 }; it.ret = true; it.body.thrown = false; it.body.onMove = null; } },
  /* 子彈轉向：結束舊尾跡，開新的一段 */
  bend(b, v) { b.shot.t1 = W.t; const s = { ...b.shot, t0: W.t, t1: 1e9, p: b.p.slice(), v: v.slice(), nr: true }; W.shots.push(s); b.shot = s; b.v = v; b.q = Q.look(v, [0, 1, 0]); },
  steer(b, dt) { b.hc = (b.hc || 0) + dt; if (b.hc < .024) return; const d = V.norm(b.v); if (!b.ht || !b.ht.alive) { let bs = .86; b.ht = null; for (const e of this.en) if (e.alive && e.st !== 'asm' && !(b.hs && b.hs.has(e))) { const v = V.sub(e.chest(), b.p), c = V.dot(v, d) / V.len(v); if (c > bs) { bs = c; b.ht = e; } } if (!b.ht) return; } const u = V.norm(V.sub(b.ht.chest(), b.p)), a = Math.acos(clamp(V.dot(u, d), -1, 1)), m = (1.3 + 2.4 * (b.home - 1)) * b.hc; b.hc = 0; if (a < .004 || a > 1.4) return; const nv = V.norm(V.lerp(d, u, Math.min(1, m / a))); this.bend(b, V.mul(nv, V.len(b.v))); },
  ricochet(b, p, n) { b.bounce--; let t = null, bd = 16; const q = V.mad(p, n, .05); for (const e of this.en) if (e.alive && e.st !== 'asm') { const c = e.chest(), L = V.len(V.sub(c, q)); if (L < bd && Ph.los(q, c)) { bd = L; t = c; } } const d = V.norm(b.v), r = t ? V.norm(V.sub(t, q)) : V.sub(d, V.mul(n, 2 * V.dot(d, n))); b.p = q; this.bend(b, V.mul(r, V.len(b.v))); Fx.gold(p, n, .5); Snd.play('parry', { p, v: .4, r: 1.5 }); },
  /* 繞身碎瓷 */
  stepGuard(dt) { const n = this.pk.guard ? 4 : 0; if (!n) return; if (this.gid === undefined || this.gid0 !== this.bids) { this.gid0 = this.bids; this.gid = W.next + 4 < MAXDYN - 8 ? (W.next += 4) - 4 : -1; if (this.gid < 0) return; for (let i = 0; i < 4; i++) { W.par(this.gid + i, 1, 0, 5, false); W.par(this.gid + i, 1, 3, .5, false); W.draw(Models.g.guard, this.gid + i); } } this.ga = (this.ga || 0) + dt * 2.6; const E = Pl.eye(); for (let i = 0; i < 4; i++) { const on = i < this.gn, a = this.ga + i * 6.2832 / Math.max(this.gn, 1), p = [E[0] + Math.cos(a) * .85, E[1] - .34 + .12 * Math.sin(a * 2 + i), E[2] + Math.sin(a) * .85]; W.set(this.gid + i, p, Q.mul(Q.axis([0, 1, 0], -a), Q.axis([0, 0, 1], .3 * Math.sin(a * 1.7))), on ? 1 : 0); } },
  guardHit(p, d) { if (!this.pk.guard || this.gn <= 0) return false; this.gn--; Fx.shatter(p, V.mul(d, -1), .8, this.dustC(5)); Fx.gold(p, V.mul(d, -1), .8); Fx.rings(p, d, .5, .4); Snd.play('break', { p, v: .8, r: 1.3 }); Pl.shake = Math.max(Pl.shake, .4); return true; },
  /* 刀氣 */
  crescent(sd) { const d = Pl.dir(), c = { p: V.mad(Pl.eye(), d, .6), d, sd, n: V.norm(V.cross(d, sd)), t: 0, seen: new Set() }; this.cres.push(c); W.evs.push({ ty: 15, t0: W.t, life: .62, p: c.p.slice(), d, sd }); Snd.play('wave', { v: .8 }); },
  stepCres(dt) {
    for (const c of this.cres) { c.t += dt; const a = c.p, z = V.mad(a, c.d, 17 * dt); c.p = z; if (c.t > .6) { c.gone = 1; continue; } const w = Ph.ray(a, c.d, 17 * dt + .3, true); if (w) { if (w.c.fi !== undefined) { const f = this.furns[w.c.fi]; if (f && !f.gone) this.breakFurn(f, z, V.mul(c.d, 3), 3); } else { c.gone = 1; Fx.wall(V.mad(a, c.d, w.t), w.n); } }
      const near = (q, r) => { const v = V.sub(q, a), s = V.dot(v, c.d); return s > -.4 && s < 17 * dt + .5 && Math.abs(V.dot(v, c.sd)) < 1.15 + r && Math.abs(V.dot(v, c.n)) < .35 + r; };
      for (const e of this.en) if (e.alive && e.st !== 'asm' && !c.seen.has(e) && near(e.chest(), .5 * e.sc)) { c.seen.add(e); const nn = c.n[1] < 0 ? V.mul(c.n, -1) : c.n; if (e.ar) { e.armor(9, e.chest(), c.d); continue; } Snd.play('slice', { p: e.chest(), v: .8 }); this.hit(e, -1, e.chest(), c.d, 3.4, 'p', { n: nn, d: V.dot(nn, z) }); }
      for (const b of this.bul) if (!b.gone && b.from === 'e' && near(b.p, .15)) { this.endBullet(b, 1); Fx.gold(b.p, c.d, .7); Style.feat('cleave'); } for (const it of this.allProps.slice()) if (!it.gone && !it.held && near(it.p(), it.r)) this.breakProp(it, it.p(), V.mul(c.d, 3)); for (const P of this.panes) if (!P.dead) { const t = this.segBox(a, z, P.col); if (t !== null) this.breakPane(P, V.lerp(a, z, t), c.d, 3.5); } }
    this.cres = this.cres.filter(c => !c.gone);
  },
  /* 吸鐵與回手 */
  stepMag(dt) {
    if (this.pk.mag && !Pl.w && !Pl.dead) { let b = null, bd = 4.4; const E = Pl.eye(); for (const i of this.items) if (i.wp && !i.held && !i.ret && (i.n > 0 || i.type === 'blade') && i.body && i.body.age > .25 && !(i.mine && i.body.age < .7)) { const L = V.len(V.sub(i.p(), E)); if (L < bd && Ph.los(i.p(), E)) { bd = L; b = i; } } if (b) { b.body.ret = { t: 0 }; b.ret = true; } }
  },
  retSub(b, h) { const r = b.ret, E = V.add(Pl.eye(), [0, -.25, 0]), d = V.sub(E, b.p), L = V.len(d), sp = Math.min(20, 5 + r.t * 40), k = 1 - Math.exp(-h * 10); r.t += h; for (let i = 0; i < 3; i++) { b.v[i] += (d[i] / (L + 1e-6) * sp - b.v[i]) * k; } const a = b.p.slice(); for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * h; b.age += h; b.q = Q.norm(Q.mul(Q.axis([1, 0, 0], 18 * h), b.q)); const it = b.item; if (it.mine && it.type === 'blade') for (const e of this.en) if (e.alive && e.st !== 'asm' && r.t > .12) { const q = segseg(a, b.p, V.add(e.pos, [0, .4, 0]), V.add(e.pos, [0, 1.5 * e.sc, 0])); if (q[0] < .34 * e.sc) this.hit(e, 1, q[2], V.norm(b.v), 6, 'throw'); } if (Pl.dead || r.t > 3) { b.ret = null; it.ret = false; } else if (L < .55 + sp * h) { b.ret = null; it.ret = false; if (!Pl.w && !it.gone) { this.take(it); Pl.w = { type: it.type, n: it.n }; Pl.up = .5; Pl.cool = .08; Snd.play('grab', { v: .8 }); } } }
});
