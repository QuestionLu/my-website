'use strict';
/* ═════════ 骨架與姿勢 ═════════ 角色局部座標：+Z 前方、+X 左手邊、+Y 上；零件順序見 PARTS */
const PARTS = [['0', 0], ['1', 1], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6L', 6], ['4R', 4], ['5R', 5], ['6R', 6], ['7', 7], ['8', 8], ['9', 9], ['7R', 7], ['8R', 8], ['9R', 9]];
const PRAD = [.1, .16, .12, .15, .06, .05, .05, .06, .05, .05, .085, .06, .06, .085, .06, .06]; // 命中半徑
const PSEG = [[0, .03, 0, 0, .19, 0], [0, .05, 0, 0, .27, 0], [0, 0, 0, 0, .08, 0], [0, -.05, 0, 0, 0, 0], [0, 0, 0, 0, -.25, 0], [0, 0, 0, 0, -.22, 0], [0, -.03, 0, 0, -.1, .02], [0, 0, 0, 0, -.25, 0], [0, 0, 0, 0, -.22, 0], [0, -.03, 0, 0, -.1, .02], [0, 0, 0, 0, -.4, 0], [0, 0, 0, 0, -.4, 0], [0, -.03, -.03, 0, -.03, .14], [0, 0, 0, 0, -.4, 0], [0, 0, 0, 0, -.4, 0], [0, -.03, -.03, 0, -.03, .14]];
const Body = {
  aim(from, to, hint) { const y = V.norm(V.sub(from, to)); let z = V.sub(hint, V.mul(y, V.dot(hint, y))); if (V.len(z) < 1e-4) z = V.ortho(y); z = V.norm(z); return Q.fromBasis(V.cross(y, z), y, z); },
  ik(a, t, l1, l2, pole) { // 兩骨逆向運動學，回傳關節與實際末端
    let d = V.sub(t, a), L = V.len(d); const m = (l1 + l2) * .999, mn = Math.abs(l1 - l2) * 1.02 + .01; if (L > m) { d = V.mul(d, m / L); L = m; } if (L < mn) { d = V.mul(L > 1e-5 ? d : [0, -1, 0], mn / Math.max(L, 1e-5)); L = mn; } const u = V.mul(d, 1 / L), c = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(l1 * l1 - c * c, 0)); let p = V.sub(pole, V.mul(u, V.dot(pole, u))); p = V.len(p) < 1e-4 ? V.ortho(u) : V.norm(p); return [V.add(a, V.add(V.mul(u, c), V.mul(p, h))), V.add(a, d)];
  },
  /* o: {pos,yaw,hip:[x,y,z]偏移, lean, side, twist, head:[yaw,pitch], hL,hR:{p,q}(胸前座標系的世界軸), fL,fR:{p,pitch,yaw}, crouch} → 16 個 {p,q} */
  solve(o, out) {
    const B = BONE, Y = Q.axis([0, 1, 0], o.yaw || 0), W = p => V.add(Q.rot(Y, p), o.pos), T = (i, p, q) => { out[i] = { p: W(p), q: Q.mul(Y, q) }; };
    const hip = [o.hip[0], B.hip - .03 + o.hip[1], o.hip[2]], pq = Q.mul(Q.axis([0, 1, 0], (o.twist || 0) * .25), Q.mul(Q.axis([1, 0, 0], (o.lean || 0) * .35), Q.axis([0, 0, 1], (o.side || 0) * .5))); T(3, hip, pq);
    const sp = V.add(hip, Q.rot(pq, [0, .045, 0])), wq = Q.mul(Q.axis([0, 1, 0], (o.twist || 0) * .6), Q.mul(Q.axis([1, 0, 0], (o.lean || 0) * .7), Q.axis([0, 0, 1], (o.side || 0) * .8))); T(2, sp, wq);
    const cp = V.add(sp, Q.rot(wq, [0, B.chest - .015, 0])), cq = Q.mul(Q.axis([0, 1, 0], o.twist || 0), Q.mul(Q.axis([1, 0, 0], o.lean || 0), Q.axis([0, 0, 1], o.side || 0))); T(1, cp, cq);
    const np = V.add(cp, Q.rot(cq, [0, B.neck, -.012])), hq = Q.mul(Q.axis([0, 1, 0], o.head[0]), Q.mul(Q.axis([1, 0, 0], o.head[1]), Q.axis([0, 0, 1], (o.side || 0) * .4 + (o.tilt || 0)))); T(0, np, hq);
    for (const s of [0, 1]) { const sg = s ? -1 : 1, H = s ? o.hR : o.hL, i = s ? 7 : 4, sh = V.add(cp, Q.rot(cq, [B.shW * sg, B.shH, -.004])), [el, wr] = this.ik(sh, H.p, B.ua, B.fa, H.pole || [sg * .7, -.8, -.35]); const el2 = el; T(i, sh, this.aim(sh, el2, Q.rot(cq, [0, 0, 1]))); T(i + 1, el2, this.aim(el2, wr, H.q ? Q.rot(H.q, [0, 0, 1]) : Q.rot(cq, [-sg * .5, 0, 1]))); T(i + 2, wr, H.q || this.aim(el2, wr, Q.rot(cq, [-sg, 0, .3]))); }
    for (const s of [0, 1]) { const sg = s ? -1 : 1, F = s ? o.fR : o.fL, i = s ? 13 : 10, hp = V.add(hip, Q.rot(pq, [B.hipW * sg, -.045, 0])), an = [F.p[0], F.p[1] + B.foot, F.p[2]], [kn, ak] = this.ik(hp, an, B.th, B.sh, [Math.sin(F.yaw || 0) * .6 + sg * .12, .0, 1]); T(i, hp, this.aim(hp, kn, [sg * .1, 0, 1])); T(i + 1, kn, this.aim(kn, ak, [Math.sin(F.yaw || 0), 0, 1])); T(i + 2, ak, Q.mul(Q.axis([0, 1, 0], F.yaw || 0), Q.axis([1, 0, 0], F.pitch || 0))); }
    return out;
  },
  /* 槍的朝向（局部 -Z 為前）對應手的朝向：手握柄時指節朝前 */
  gripQ(aimQ) { return Q.mul(aimQ, Q.GR); }
};
