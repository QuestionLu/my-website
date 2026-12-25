'use strict';
/* ═════════ 招式、韻律、金線 ═════════
   打得漂亮 → 招式名與分數 → 韻律加乘 → 金線注滿。一格金線可以補自己一次，或放一次「萬片歸宗」。 */
const FEAT = { // 名稱、分數、金線、怎麼做
  graze: ['擦身', 40, .06, '讓子彈貼著身體飛過去'], snag: ['接槍', 60, .09, '在半空接住飛來的武器'], cleave: ['劈彈', 80, .10, '揮刀劈開迎面的子彈'], clash: ['針尖', 200, .30, '用你的子彈打中敵人的子彈'],
  friendly: ['借刀', 100, .12, '讓敵人打碎敵人'], double: ['雙碎', 90, .10, '一秒內打碎兩個'], triple: ['三碎', 180, .18, '一秒內打碎三個'], multi: ['連碎', 260, .25, '一秒內打碎四個以上'], pair: ['貫珠', 160, .15, '同一發打碎兩個'],
  far: ['遠擲', 80, .08, '從六公尺外丟中敵人'], air: ['凌空', 60, .07, '跳在空中時打碎敵人'], point: ['貼面', 50, .06, '貼到一公尺半內開槍'], glass: ['穿璃', 60, .07, '隔著玻璃打碎敵人'], last: ['末彈', 50, .06, '用最後一發打碎敵人'],
  sever: ['斷流', 45, .05, '一刀兩斷'], fist: ['空拳', 90, .10, '徒手打碎敵人'], boom: ['火藥', 60, .07, '用爆炸炸碎敵人'], fire: ['墜燈', 130, .15, '把燈籠打下來燒碎敵人'], jug: ['接罈', 120, .15, '在半空接住火藥罈'], back: ['奉還', 200, .22, '把接住的火藥罈丟回去炸碎敵人'],
  head: ['爆頭', 150, .15, '子彈、拳頭或丟出去的東西打碎頭。手槍有三分之一、步槍有五分之一的機會還你子彈'], heads: ['連爆', 180, .16, '連續兩個都爆頭'], brow: ['正中', 60, .07, '丟東西砸中頭，傷害多一點'], behead: ['梟首', 130, .13, '揮刀砍在脖子上'], backs: ['背刺', 120, .12, '從背後打碎敵人'], steal: ['奪槍', 140, .14, '接住敵人飛出來的槍，馬上用它打碎敵人'], long: ['百步', 90, .10, '從十一公尺外開槍打碎敵人'], brink: ['千鈞', 130, .14, '子彈離你不到一公尺時，打碎敵人'], airb: ['空爆', 110, .12, '在半空打爆火藥罈'], skeet: ['飛碟', 70, .08, '開槍打碎飛在半空的瓷器'],
  lit: ['引爆', 140, .14, '打爆敵人手上的火藥罈'], flip: ['掀桌', 40, .05, '空手對著桌子按右鍵'], armor: ['破甲', 40, .05, '打破瓷盾或大甕'], chain: ['開片', 50, .04, '讓碎片打碎旁邊的敵人'], dash: ['穿影', 70, .06, '閃身穿過子彈']
};
const GRADES = [['粗陶', '#b39b7a', 0], ['細陶', '#cfa676', 2.0], ['青瓷', '#a6d1b8', 3.2], ['官窯', '#b7d3e6', 4.6], ['天青', '#8fe0e6', 6.4]];
const Style = {
  g: 0, max: 2, score: 0, combo: 0, ct: 0, best: 0, last: [], n: {}, kt: [], shown: 0,
  reset(keep) { this.score = 0; this.combo = 0; this.ct = 0; this.best = 0; this.last = []; this.n = {}; this.kt = []; this.hc = 0; this.heads = 0; this.grp = null; this.hv = -1; this.mends = 0; this.storms = 0; this.hits = 0; if (!keep) this.g = 0; this.kills = 0; UI.gauge(this.g); },
  gain(v) { const a = Math.floor(this.g + 1e-6); this.g = Math.min(this.max, this.g + v * (1 + (G.pk.gain || 0) * .5) * (G.run ? .8 : 1) * (G.mod.gain || 1)); if (Math.floor(this.g + 1e-6) > a) { Snd.play('full', { v: .6 }); UI.full(); } UI.gauge(this.g); },
  mult() { return 1 + Math.min(this.combo, 12) * .15; },
  add(pts, id) { this.combo++; this.best = Math.max(this.best, this.combo); this.ct = 3.4; const p = Math.round(pts * this.mult()); this.score += p; UI.combo(this.combo, this.mult()); return p; },
  feat(id) { const F = FEAT[id]; if (!F || G.state !== 'play' || Pl.dead) return; const rep = this.last.filter(x => x === id).length; this.last.push(id); if (this.last.length > 4) this.last.shift(); this.n[id] = (this.n[id] || 0) + 1; const p = this.add(F[1] * [1, .7, .5, .35, .25][rep], id); this.gain(F[2] * [1, .8, .6, .45, .35][rep]); if (this.grp) this.grp.push([F[0], p, id]); else UI.feat(F[0], p); if (F[1] >= 80) Snd.play('chime', { v: .32, r: Math.pow(2, [0, 3, 5, 7, 10, 12, 15, 17][Math.min(7, this.combo >> 1)] / 12) }); },
  /* 打碎一個敵人 */
  /* 砸中頭但沒碎 */
  brow(p) { this.grp = []; this.feat('brow'); const g = this.grp; this.grp = null; if (g.length) UI.pop(p, [g[0][0]], g[0][1], 'hd2'); },
  kill(e, from, p, cut, part, d) {
    this.grp = []; const s0 = this.score, h = this.special(e, from, p, cut, part, d); try { this.kill0(e, from, p, cut); } finally { const g = this.grp; this.grp = null; if (from !== 'e' || g.length) { g.sort((a, b) => (FEAT[b[2]][1]) - (FEAT[a[2]][1])); if (h.head) g.sort((a, b) => (b[2] === 'head') - (a[2] === 'head')); const top = p[1] > e.pos[1] + 1.2 * e.sc ? p : e.chest(); UI.pop(top, g.map(x => x[0]).concat(h.back ? ['還一發'] : []).slice(0, h.back ? 4 : 3), this.score - s0, h.head ? 'hs' : g.length ? 'sp' : ''); } }
  },
  /* 爆頭與其他特殊打法 */
  special(e, from, p, cut, part, d) {
    const o = {}, b = G.hb && G.hb.from === 'p' ? G.hb : null, mine = from === 'p' || from === 'throw' || from === 'fist'; if (!mine) return o; const E = Pl.eye(); if (part === 0 && !cut) { o.head = true; this.hc = (this.hc || 0) + 1; this.heads = (this.heads || 0) + 1; this.feat('head'); if (this.hc >= 2) this.feat('heads'); Fx.gold(p, V.norm(V.add(d, [0, 1, 0])), 2.2); Fx.rings(p, d, 1.0, .5); Snd.play('crit', { p, v: 1 }); G.hs = Math.max(G.hs, .10); UI.xhead(); if (b && Pl.w && Pl.w.type === b.gun && Pl.w.n < GUN[b.gun].n && this.hv !== b.vol) { this.hv = b.vol; const near = V.len(V.sub(p, E)) < 2.1; if (b.gun === 'shotgun' ? near : Math.random() < ({ pistol: 1 / 3, rifle: .2, xbow: .2 }[b.gun] || 0)) { Pl.w.n++; o.back = true; } } } else this.hc = 0;
    if (cut && from === 'p' && Math.abs(cut.n[1]) > .2) { const y = (cut.d - cut.n[0] * e.pos[0] - cut.n[2] * e.pos[2]) / cut.n[1], r = (y - e.pos[1]) / e.sc; if (r > 1.36 && r < 1.72) { this.feat('behead'); Snd.play('crit', { p, v: .8, r: .8 }); o.head = true; this.heads = (this.heads || 0) + 1; UI.xhead(); } }
    if (d[0] * Math.sin(e.yaw) + d[2] * Math.cos(e.yaw) > .55) this.feat('backs'); if ((b && b.sn) || (cut && Pl.w && W.t - (Pl.w.sn ?? -9) < 2.5)) this.feat('steal'); if (b && V.len(V.sub(p, E)) > 11) this.feat('long'); for (const q of G.bul) if (!q.gone && q.from === 'e') { const v = V.sub(q.p, E); if (V.len(v) < 1.15 && V.dot(v, q.v) < 0) { this.feat('brink'); break; } } return o;
  },
  kill0(e, from, p, cut) {
    this.kills++; if (cut) G.cutk++; if (from === 'storm') this.n.stormk = (this.n.stormk || 0) + 1; this.add(100); this.gain(.10); const b = G.hb; if (from === 'e') this.feat('friendly'); else { if (from === 'chain') this.feat('chain'); if (from === 'fist') this.feat('fist'); if (from === 'boom') this.feat('boom'); if (from === 'back') this.feat('back'); if (from === 'fire') this.feat('fire'); if (cut && from === 'p') this.feat('sever'); if (from !== 'storm' && !Pl.gnd && Pl.pos[1] - Ph.ground(Pl.pos[0], Pl.pos[2], Pl.pos[1], .17) > .12) this.feat('air'); if (b && b.from === 'p') { if (b.gls) this.feat('glass'); if (b.last && b.gun !== 'shotgun') this.feat('last'); if (V.len(V.sub(p, Pl.eye())) < 1.6) this.feat('point'); b.kc = (b.kc || 0) + 1; if (b.vol !== undefined) { this.vk = this.vv === b.vol ? this.vk + 1 : 1; this.vv = b.vol; if (this.vk === 2) this.feat('pair'); } } }
    this.kt = this.kt.filter(t => W.t - t < 1); this.kt.push(W.t); const n = this.kt.length; if (n === 2) this.feat('double'); else if (n === 3) this.feat('triple'); else if (n >= 4) this.feat('multi');
  },
  tick(dt) { if (this.combo > 0) { this.ct -= dt; UI.cbar(Math.max(0, this.ct / 3.4)); if (this.ct <= 0) { this.combo = 0; this.last = []; UI.combo(0); } } if (Pl.inv > 0) Pl.inv -= dt; },
  grade(total) { const r = this.score / (100 * Math.max(total, 1)) - this.mends * .25; let g = 0; GRADES.forEach((x, i) => { if (r >= x[2]) g = i; }); return { g, r }; }
};
Object.assign(G, {
  /* 中槍時：有金線就補起來 */
  save(p, d) {
    if (Style.g >= 1) { Style.g -= 1; UI.gauge(Style.g); } else if (this.run && this.run.hp > 1) { this.run.hp--; UI.hp(); } else { if (this.run) { this.run.hp = 0; UI.hp(); } return false; }
    Style.mends++; Style.hits++; Pl.inv = 1.0; this.hs = .12; this.glowIn = .72; Pl.shake = 1.6; Pl.kv[1] += 2.5; Save.d.deaths++; this.wave(p, 4.2, this.pk.quake ? 3.2 : 0); Snd.play('mend', { v: 1 }); Snd.play('break', { v: .8, r: .7 }); UI.crack(); return true;
  },
  /* 金色氣浪：抹去子彈、震退敵人；r2 內直接震碎 */
  wave(p, r, r2) { const E = Pl.eye(), c = V.mad(E, Pl.dir(), .5); Fx.gold(c, [0, 1, 0], 3); Fx.ev('gold', Pl.pos, [0, 1, 0], { n0: 90, life: 1.1, sz: .012, spd: 9, c: [9, 4.6, 1.2] }); for (const n of [[0, 1, 0], Pl.dir()]) Fx.rings(V.sub(E, [0, .4, 0]), n, 1.5, .55); for (const b of this.bul) if (!b.gone && b.from === 'e' && V.len(V.sub(b.p, E)) < r + 1.5) { Fx.gold(b.p, V.mul(V.norm(b.v), -1), .5); this.endBullet(b, 1); } this.bul = this.bul.filter(b => !b.gone); for (const e of this.en) { if (!e.alive || e.st === 'asm') continue; const v = V.sub(e.pos, Pl.pos), L = V.len(v); if (L < r2) this.hit(e, 1, e.chest(), V.norm([v[0], .5, v[2]]), 7, 'boom'); else if (L < r) { e.unbeam(); e.stagger(V.norm([v[0], 0, v[2]]), 1); } } Ph.blast(Pl.pos, r, 5); },
  /* 炸胎：丟出去的瓷器爆開 */
  burst(p, r) { Fx.ev('fire', p, [0, 1, 0], { n0: 14, life: .45, sz: r * .13, spd: r * 6, c: [.8, .8, .8] }); Fx.shatter(p, [0, 1, 0], 2, [.95, .9, .8]); Fx.gold(p, [0, 1, 0], 2); W.evs.push({ ty: 14, t0: W.t, p: p.slice(), life: .3, r: r * .6 }); Snd.play('boom', { p, v: .55, r: 1.5 }); Ph.blast(p, r * 1.4, 6); for (const e of this.en) if (e.alive && e.st !== 'asm') { const v = V.sub(e.chest(), p), L = V.len(v); if (L < r * (e.sc > 1 ? 1.15 : 1)) this.hit(e, 1, e.chest(), V.norm(V.add(v, [0, .4, 0])), 6, 'boom'); } },
  /* 萬片歸宗：吸起附近的碎瓷，化成一道洪流 */
  storm() {
    if (this.state !== 'play' || Pl.dead || this.won) return; if (Style.g < 1) { UI.nog(); Snd.play('tink', { v: .3, r: .5 }); return; } const E = Pl.eye(), D0 = Pl.dir(), vis = [], cand = this.en.filter(e => e.alive && e.st !== 'asm').map(e => { const v = V.sub(e.chest(), E), L = V.len(v); return { e, L, c: V.dot(v, D0) / L }; }).filter(x => x.L < 26); let T1 = cand.filter(x => x.c > .35).sort((a, b) => (b.c - b.L * .012) - (a.c - a.L * .012)); if (!T1.length) T1 = cand.sort((a, b) => a.L - b.L); if (!T1.length) { UI.nog('沒有目標'); return; }
    const mt = 3 + (this.pk.storm || 0) * 3, tg = T1.slice(0, mt).map(x => x.e); Style.g -= 1; Style.storms++; UI.gauge(Style.g); const cap = 150 + mt * 14; let S = Ph.bodies.filter(b => b.kind === 'shard' && !b.dead && b.r * b.s > .018 && b.s > 0 && V.len(V.sub(b.p, Pl.pos)) < 10).sort((a, b) => V.len(V.sub(a.p, Pl.pos)) - V.len(V.sub(b.p, Pl.pos))).slice(0, cap);
    if (S.length < 54) { const n0 = Ph.bodies.length; for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; this.fragGeo(null, V.add(Pl.pos, [Math.cos(a) * .7, .1, Math.sin(a) * .7]), Q.axis(V.dirR(), a), [0, 2, 0], Pl.pos, 3, 4, 0, 1.2, Models.prop.bowl.frag); } S = S.concat(Ph.bodies.slice(n0)); }
    S.forEach((b, i) => { b.awake = true; b.fly = { t: 0, tl: .34 + i / S.length * .42, e: tg[i % tg.length], a: Math.random() * 6.283, r: .85 + Math.random() * 1.0, h: (Math.random() - .42) * 1.7, tg, off: V.mul(V.dirR(), .22) }; W.par(b.dyn, 1, 2, .5); }); tg.forEach(e => { e.sth = 0; }); for (const b of this.bul) if (!b.gone && b.from === 'e' && V.len(V.sub(b.p, E)) < 7) { Fx.gold(b.p, [0, 1, 0], .5); this.endBullet(b, 1); } this.bul = this.bul.filter(b => !b.gone); this.pulse(1.25); this.stormT = 1.2; Pl.inv = Math.max(Pl.inv || 0, .9); Pl.sw = { t: 0, k: 0, ty: 'cast', T: 1.1 }; Fx.rings(V.sub(E, [0, .5, 0]), [0, 1, 0], 1.4, .6); Fx.ev('gold', Pl.pos, [0, 1, 0], { n0: 60, life: 1.2, sz: .011, spd: 6, c: [9, 4.6, 1.2] }); Snd.play('storm', { v: 1 }); UI.big('萬片歸宗', 'st');
  },
  flySub(b, h) {
    const f = b.fly, p = b.p, v = b.v; f.t += h; const E = Pl.eye(); if (f.t < f.tl) { const a = f.a + f.t * 9, c = V.mad([E[0], E[1] - .15 + f.h * .6, E[2]], Pl.dir(), 1.35), tp = [c[0] + Math.cos(a) * f.r, c[1] + Math.sin(a * .7 + f.a) * .3, c[2] + Math.sin(a) * f.r], k = 1 - Math.exp(-h * 11); for (let i = 0; i < 3; i++) v[i] += ((tp[i] - p[i]) * 9 - v[i]) * k; }
    else { if (!f.e || !f.e.alive || f.e.st === 'asm') f.e = f.tg.find(e => e.alive && e.st !== 'asm') || null; if (!f.e || f.t > 3.2) { b.fly = null; W.par(b.dyn, 1, 2, 0); return; } const c = V.add(f.e.chest(), V.mul(f.off, f.e.sc)), d = V.sub(c, p), L = V.len(d), sp = Math.min(27, 9 + (f.t - f.tl) * 60), k = 1 - Math.exp(-h * 12); for (let i = 0; i < 3; i++) v[i] += (d[i] / (L + 1e-6) * sp - v[i]) * k;
      if (L < .36 * f.e.sc + sp * h) { const e = f.e, dir = V.norm(v); b.fly = null; W.par(b.dyn, 1, 2, 0); b.v = V.add(V.mul(dir, -2.5), [Math.random() * 4 - 2, 1 + Math.random() * 3, Math.random() * 4 - 2]); b.age = 0; e.sth = (e.sth || 0) + 1; e.hv[0] += (Math.random() - .5) * 2; if (e.sth % 3 === 1) { Snd.play('tink', { p, v: .5 }); Fx.ev('chip', p, V.mul(dir, -1), { n0: 6, life: .7, sz: .007, spd: 4, c: G.dustC(e.style) }); } if (e.boss2) { if (e.sth >= 9) { e.sth = 0; G.hurt(e, 1, 1, p, dir, 5, 'storm'); } } else if (e.ar && e.sth === 5) e.armor(9, p, dir); else if (e.sth >= (e.ar ? 8 : 6)) G.hit(e, 1, p, dir, 7.5, 'storm'); return; } }
    b.age += h; p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h; const wl = 14; b.q = Q.norm(Q.mul(Q.axis(V.norm([Math.sin(f.a * 3), Math.cos(f.a * 5), .4]), wl * h), b.q));
  }
});
