'use strict';
/* ═════════ 看得懂 ═════════ 可撿物品的輪廓、命中處跳出的加分、第一次遇到時的說明 */
const MK = { gun: [1, .80, .34], pot: [.46, .92, 1], jar: [1, .27, .12], none: [.80, .78, .74], ok: [.30, 1, .38], see: [1, .97, .90], foe: [1, .42, .26] };
Object.assign(G, {
  hls: [],
  /* 要描邊的東西：武器金色、瓷器青色、火藥罈紅色。準星指到的最亮 */
  marks() {
    if (this.state !== 'play' || Save.d.ol === 0 || Pl.dead) return null; const L = [], E = Pl.eye(), tg = Pl.target(), hand = !!Pl.w, pu = .5 + .5 * Math.sin(this.rt * 5);
    for (const i of this.items) {
      if (i.held || i.gone || i.ret) continue; const p = i.p(), d = V.len(V.sub(p, E)), on = i === tg, air = i.body && i.body.awake && p[1] > Pl.pos[1] + .45 && i.body.age > .08; let c, a; if (i.wp) { const full = i.n > 0 || i.type === 'blade'; c = full ? MK.gun : MK.none; a = full ? .80 : .34; if (!full && d > 7 && !on) continue; } else { const R0 = i.boom ? 16 : hand && !this.learn ? 4.2 : 8.5; if (d > R0 && !on) continue; c = i.boom ? MK.jar : MK.pot; a = (i.boom ? .80 : .62) * (1 - sstep(R0 * .7, R0, d)); }
      if (air) a = Math.max(a, .7 + .3 * pu); if (Pl.reach(i)) { c = MK.ok; a = Math.max(a, .80); } if (on) a = 1; if (a < .03) continue; for (const w of i.wp ? i.d : [i.d]) if (w) L.push({ geo: w.geo, base: w.base, c: on ? V.lerp(c, [1, 1, 1], .45) : c, a });
    }
    if (!tg && !Pl.w) { const r = Ph.ray(E, Pl.dir(), 2.3, true), f = r && r.c.fi !== undefined && this.furns[r.c.fi]; if (f && f.k === 'table' && !f.gone) L.push({ geo: f.draw.geo, base: f.id, c: MK.see, a: .85 }); }
    for (const e of this.en) if (e.alive && e.w === 'bomb' && e.st !== 'asm' && e.wd[0]) L.push({ geo: e.wd[0].geo, base: e.wd[0].base, c: MK.jar, a: .85 });
    this.hls = this.hls.filter(h => h.t > this.rt && (h.e ? h.e.alive : true)); const foe = (e, c, a) => { if (e.alive && e.st !== 'asm') { for (const d of e.dr) L.push({ geo: d.geo, base: d.base, c, a }); if (e.ar && e.ar.d) L.push({ geo: e.ar.d.geo, base: e.ar.d.base, c, a }); } }; for (const h of this.hls) foe(h.e, MK.see, .75 * Math.min(1, h.t - this.rt)); if (this.learn) Learn.marks(L, foe, pu); return L;
  }
});
/* ── 命中處的加分 ── */
const UIX = {
  proj(p) { const c = R.ctx; if (!c) return null; const m = c.vpn, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(x / w * .5 + .5) * innerWidth, (.5 - y / w * .5) * innerHeight, w]; },
  pps: [], pop(p, names, pts, cls = '') { const e = el('div', 'pp ' + cls); if (names.length) e.append(el('b', '', names.slice(0, 3).join('　'))); if (pts || !names.length) e.append(el('i', '', '+' + pts)); $('#pops').append(e); this.pps.push({ e, p: p.slice(), t: 0, T: cls ? 1.7 : 1.05, dx: 0 }); if (this.pps.length > 7) this.pps.shift().e.remove(); this.popTick(0); },
  popTick(rdt) { if (!this.pps.length) return; const pl = []; for (const q of this.pps.slice().reverse()) { q.t += rdt; const u = q.t / q.T, s = this.proj([q.p[0], q.p[1] + .22 + .28 * Math.min(1, q.t * 1.4), q.p[2]]); if (u >= 1 || !s) { q.e.remove(); q.dead = 1; continue; } const ok = s[2] > .1; q.e.style.opacity = ok ? (u < .7 ? 1 : (1 - u) / .3).toFixed(2) : 0; if (!ok) continue; const w = q.e.firstChild === q.e.lastChild ? 46 : 30 + 26 * q.e.firstChild.textContent.length, x = clamp(s[0], 90, innerWidth - 90); let y = clamp(s[1], 90, innerHeight - 60); for (let n = 0; n < 6; n++) { const o = pl.find(o => Math.abs(o[0] - x) < (o[2] + w) * .55 && Math.abs(o[1] - y) < 58); if (!o) break; y = o[1] - 59; } pl.push([x, y, w]); q.y = q.y === undefined ? y : q.y + (y - q.y) * Math.min(1, rdt * 14); q.e.style.transform = `translate(${x.toFixed(1)}px,${q.y.toFixed(1)}px)`; } this.pps = this.pps.filter(q => !q.dead); }, popClear() { this.pps.forEach(q => q.e.remove()); this.pps = []; },
  xhead() { const x = $('#xh'); x.classList.remove('hd'); void x.offsetWidth; x.classList.add('hd'); }
};
/* ── 第一次遇到 ── */
const FOE = {
  iron: ['鐵胎', '身體硬化過，要打兩槍。瞄準白色的頭，一槍就碎。'], bell: ['金鐘人', '身體刀槍不入，只有紅色的頭會碎。瞄頭打。'], mend: ['修補匠', '他不打人，但會把碎掉的同伴黏回來。先解決他。'], swift: ['燕子', '會閃開飛來的子彈。靠近再打，或趁他剛閃完補一槍。'],
  shield: ['盾兵', '瓷盤擋得住子彈。丟東西砸破它，連打兩槍，或繞到側面。'], jar: ['大甕', '會直直衝過來，別站在他正前方。引他撞牆，甕就會裂。'], glass: ['琉璃人', '時間停住時幾乎看不見。動一動，他就現形。'], snipe: ['狙擊手', '金線瞄著你。線一變亮就要開槍，趕快離開那條線。'], bomb: ['擲罈手', '會丟火藥罈。罈子在半空接得住，丟回去就好。'], twin: ['子母瓷', '打碎之後會變成兩個小的。'], mini: ['小瓷人', '跑得快，一碰就碎。'], gold: ['金繕人', '碎了會自己黏回來一次，要打碎兩遍。'], blade: ['刀客', '近身才打得到你。退後開槍，或用刀跟他對砍。'], rifle: ['連射手', '一次連射好幾發，躲到桌子後面。'], shotgun: ['散彈手', '一次飛來六顆，離遠一點才有縫可以鑽。'], xbow: ['弩手', '箭又快又直，能穿過桌子。'], mortar: ['砲手', '砲彈會拋過來爆炸，看到就走開。']
};
const ARM = { pistol: ['銅雀', '六發，一槍一個。打完按右鍵丟出去。'], shotgun: ['並蒂', '兩發，近距離一轟就碎一片。'], rifle: ['驟雨', '按住左鍵連射，子彈多。'], blade: ['環首刀', '左鍵揮刀。能劈開飛來的子彈，也能丟出去。'], xbow: ['穿雲弩', '一箭能連穿好幾個人，盾也擋不住。'], mortar: ['霹靂筒', '砲彈會拋出去，落地爆炸。離自己太近會炸到自己。'], jar: ['火藥罈', '一摔就炸。站遠一點再丟。'], pot: ['瓷器', '丟出去砸人，對方會鬆手掉槍。'] };
const Hint = {
  q: [], t: 0, seen(k) { const S = Save.d.seen || (Save.d.seen = {}); if (S[k]) return true; S[k] = 1; Save.put(); return false; },
  foe(e) { if (G.learn || G.state !== 'play' || e.boss2) return; for (const k of [e.gold ? 'gold' : '', e.type, !e.type && e.w && e.w !== 'pistol' ? e.w : '']) if (k && FOE[k] && !this.seen('e_' + k)) { this.q.push([...FOE[k], 1]); G.hls.push({ e, t: G.rt + 6 }); return; } },
  arm(k) { if (G.learn || !ARM[k] || this.seen('w_' + k)) return; this.q.push([...ARM[k], 0]); }, clear() { this.q = []; this.t = 0; },
  tick(rdt) { this.t -= rdt; if (this.t <= 0 && this.q.length) { const n = this.q.shift(); UI.note(n[0], n[1], n[2] ? 'foe' : ''); this.t = 5.2; } }
};
