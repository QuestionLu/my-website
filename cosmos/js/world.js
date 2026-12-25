'use strict';
/* ═════════ 宇宙生成：同一顆種子永遠得到同一個宇宙 ═════════ 距離 km，銀河座標 光年 */
const LY = 9.4607e12, HOLE_M = 4e5;
const NA = '瀾玄穹霽澹曜縈朔蒼璇汐冥昭岑霜燼翊渺翳澄寰嵐皎溟', NB = '樞衡墟津極垣淵闕央渡嶼樓野歧川庭塘霄';
const PN = {}; for (const [k, a, b] of [['terra', '青蒼潤碧初雲', '嶼原野澤汀夢'], ['exo', '緋紫琉霓丹翡', '林汐壤穹荇霞'], ['desert', '赤流枯鏽灼黃', '磧砂海原丘漠'], ['ice', '霜凝白寒雪冰', '闕淵寂晶庭崖'], ['lava', '燼熔焚赤炎灼', '土心原淵窟嶺'], ['moon', '孤靜殘素蝕寂', '石灰環塵影岩'], ['giant', '巨疊重玄永長', '嵐雲霄濤颸旋']]) PN[k] = [...a].flatMap(x => [...b].map(y => x + y));
const KIND = { terra: '海洋與森林', exo: '異色植被', desert: '沙漠與峽谷', ice: '冰封世界', lava: '熔岩世界', moon: '無大氣岩石', giant: '氣態巨行星', star: '恆星', hole: '自旋黑洞' };

function makeUniverse(seed) {
  const r = RNG(seed), u = { seed, systems: [] }, used = new Set();
  const arms = r() < .7 ? 2 : 3;
  u.gal = [arms, r.range(3.1, 4.6), r.range(1.0, 1.7), r() * 6.28];
  u.gc1 = r.pick([[.45, .68, 1.25], [.4, .78, 1.15], [.62, .62, 1.3]]); u.gc2 = r.pick([[1.3, .24, .42], [1.2, .3, .3], [1.15, .22, .62]]);
  const nm = (l) => { let n; for (let i = 0; i < 40; i++) { n = r.pick(l); if (!used.has(n)) break; } used.add(n); return n; };
  const sysName = () => { let n; do n = r.pick([...NA]) + r.pick([...NB]); while (used.has(n)); used.add(n); return n; };
  const armPos = (R, off, y) => { const th = (off * 6.28318 / arms) + Math.log(R / 1000) * u.gal[1] - u.gal[3]; return [R * Math.cos(th), y, R * Math.sin(th)]; };

  const rocky = (type, R, pos, o = {}) => {
    const s = (r() * 1e9) | 0, b = { kind: 'rock', type, R, pos, seed: s, name: nm(PN[type]), day: r.range(2600, 4200), phase: r() * 6.28, tilt: Q.axis(V.norm([r.range(-1, 1), 0, r.range(-1, 1)]), r.range(.05, .45)), sea: false, civ: 0, ...o };
    const N = v => v.map(x => x * 1e-3);
    if (type === 'terra') Object.assign(b, { sea: true, shape: [r.range(-.06, .06), r.range(1.7, 2.4), 0, 0], pal: [[.06, .095, .024], [1, .97, .92], [.006, .034, .07]], civ: r() < .65 ? 1 : 0, cloud: { cover: r.range(.06, .18), h: [2.1, 7.2], dens: 1 },
      atm: { H: 72, ray: N([4.9, 11.2, 27]), oz: N([.65, 1.88, .085]), mie: .0042, hr: 8, hm: 1.3, g: .8, mieT: [1, 1, 1] } });
    if (type === 'exo') { const v = r.int(4), P = [[.17, .028, .075], [.02, .115, .12], [.24, .12, .02], [.1, .05, .2]][v]; Object.assign(b, { sea: true, shape: [r.range(-.1, .1), r.range(1.9, 2.8), 0, 0], pal: [P, r.pick([[1.1, .82, .75], [.8, .9, 1.1], [1, .9, .7]]), r.pick([[.02, .07, .06], [.05, .03, .09], [.012, .06, .1]])], cloud: { cover: r.range(-.02, .12), h: [2.4, 7.6], dens: 1 },
      atm: { H: 76, ray: N(r.pick([[12, 14, 26], [18, 11, 20], [5, 17, 22]])), oz: N([.9, 1.2, .3]), mie: .005, hr: 8.5, hm: 1.6, g: .78, mieT: [1, .93, .86] } }); }
    if (type === 'desert') Object.assign(b, { shape: [r.range(-.05, .2), r.range(1.4, 2.2), 0, 0], pal: r.pick([[[.23, .085, .045], [.46, .21, .1], [.6, .36, .18]], [[.27, .17, .1], [.5, .36, .2], [.62, .5, .31]]]),
      atm: { H: 62, ray: N([2.2, 3.1, 5.2]), oz: [0, 0, 0], mie: .011, hr: 9, hm: 4.5, g: .74, mieT: [1, .76, .52] } });
    if (type === 'ice') Object.assign(b, { shape: [r.range(-.1, .1), r.range(1.5, 2.6), 0, 0], pal: [[.05, .25, .4], [.2, .23, .29], [.1, .2, .3]],
      atm: { H: 55, ray: N([2.6, 6.2, 15]), oz: N([.3, .5, 0]), mie: .0022, hr: 7, hm: 1.5, g: .8, mieT: [1, 1, 1] } });
    if (type === 'lava') Object.assign(b, { shape: [r.range(-.14, -.02), r.range(1.8, 3), 0, 0], pal: [[.05, .04, .04], [.075, .06, .055], [.2, .1, .05]],
      atm: { H: 50, ray: N([1.5, 1.1, 1.0]), oz: [0, 0, 0], mie: .0022, hr: 7, hm: 3, g: .7, mieT: [1, .66, .45] } });
    if (type === 'moon') Object.assign(b, { shape: [0, 0, 0, 0], pal: r.pick([[[.075, .072, .07], [.2, .19, .175], [0, 0, 0]], [[.1, .08, .06], [.24, .2, .16], [0, 0, 0]]]), atm: null });
    b.reach = b.R * 1.02; return b;
  };
  const giant = (R, pos, ring) => {
    const tilt = Q.axis(V.norm([r.range(-1, 1), 0, r.range(-1, 1)]), r.range(.2, .5)), P = r.pick([[[.5, .33, .19], [.78, .66, .5], [.62, .3, .16]], [[.12, .27, .43], [.4, .62, .72], [.75, .8, .8]], [[.55, .4, .2], [.85, .72, .46], [.42, .22, .16]], [[.42, .33, .42], [.68, .59, .6], [.86, .7, .55]]]);
    return { kind: 'giant', type: 'giant', R, pos, seed: (r() * 1e9) | 0, name: nm(PN.giant), day: 5200, phase: 0, tilt, pal: P, ring: ring ? { a: r.range(1.32, 1.5), b: r.range(2.2, 2.7), c: r.pick([[.86, .7, .52], [.66, .72, .84], [.9, .62, .46]]), s: r() * 50 } : null, atm: null };
  };
  const star = (T, R) => ({ kind: 'star', type: 'star', R, pos: [0, 0, 0], temp: T, name: '', day: 1e9, phase: 0, tilt: [0, 0, 0, 1], seed: (r() * 1e9) | 0 });
  const at = (d, y = .03) => { const t = r() * 6.283; return [d * Math.cos(t), d * r.range(-y, y), d * Math.sin(t)]; };
  const near = (c, d, y = .25) => V.add(c, V.mul(V.norm([r.range(-1, 1), r.range(-y, y), r.range(-1, 1)]), d));
  const finish = (s, name) => { s.name = name; s.bodies.forEach(b => { b.sys = s; if (!b.name) b.name = name; }); s.primary = s.bodies[0]; u.systems.push(s); return s; };

  // 起始星系：一定有藍色行星與帶環巨行星
  { const T = r.range(5200, 6100), R = 3.6e5, p = at(4.6e7), g = at(1.3e8), G = armPos(r.range(12500, 15500), 0, r.range(-60, 60)), gi = giant(r.range(26000, 34000), g, true);
    const n = V.norm(Q.rot(gi.tilt, [0, 1, 0])), e = V.norm(V.cross(n, V.norm(g))), sunward = V.norm(V.mul(g, -1));
    // 衛星放在巨行星的向陽側上方，天空中會看到被照亮的環
    const md = V.norm(V.add(V.add(V.mul(e, .75), V.mul(sunward, .6)), V.mul(n, .32)));
    finish({ G, temp: T, bodies: [star(T, R), rocky('terra', r.range(2300, 2900), p), rocky('moon', r.range(620, 820), near(p, 4.2e4)), gi, rocky(r() < .6 ? 'exo' : 'ice', r.range(1300, 1900), V.mad(g, md, gi.R * r.range(4.2, 5))), rocky('desert', r.range(1700, 2300), at(7.6e7))] }, sysName()); }
  // 黑洞：懸在銀河盤面上方，可俯瞰整座銀河
  { const a = r() * 6.28, R = r.range(9000, 11500), dB = HOLE_M * r.range(50, 60), th = r() * 6.28;
    const h = { kind: 'hole', type: 'hole', R: HOLE_M * 1.34, pos: [0, 0, 0], name: '', temp: 0, day: 1e9, phase: 0, tilt: [0, 0, 0, 1], seed: 1, disk: [2.4, r.range(15, 19)], td: r.range(5200, 7200) };
    const p = rocky('exo', r.range(2100, 2600), [dB * Math.cos(th), dB * r.range(.10, .15), dB * Math.sin(th)]); p.shape[0] = -.06; p.cloud.cover = -.16; const ip = rocky('ice', r.range(1500, 1900), [dB * 1.7 * Math.cos(th + 2), -dB * .2, dB * 1.7 * Math.sin(th + 2)]);
    finish({ G: [R * Math.cos(a), r.range(3200, 4300), R * Math.sin(a)], temp: 0, hole: true, bodies: [h, p, ip] }, sysName()); }
  // 熔岩星系：紅色恆星
  { const T = r.range(3300, 3900), p = at(1.9e7), q = at(4.4e7); finish({ G: armPos(r.range(8500, 11500), 1, r.range(-80, 80)), temp: T, bodies: [star(T, 1.9e5), rocky('lava', r.range(1700, 2300), p), rocky('ice', r.range(1700, 2300), q), rocky('moon', r.range(500, 700), near(q, 3e4))] }, sysName()); }
  for (let i = 0; i < 17; i++) {
    const T = r.pick([3400, 4300, 5000, 5800, 6500, 8200, 11500]), R = clamp((T / 5600) ** 1.2, .5, 2.4) * 3.6e5, bs = [star(T, R)], n = 2 + r.int(3); let d = R * r.range(95, 130);
    for (let k = 0; k < n; k++) {
      const p = at(d, .06), x = r();
      if (k >= 1 && x < .42) { const g = giant(r.range(20000, 38000), p, r() < .6); bs.push(g); const e = V.norm(V.add(V.mul(V.norm(p), -.6), V.mul(V.norm([-p[2], 0, p[0]]), .8))); bs.push(rocky(r.pick(['exo', 'ice', 'moon', 'desert']), r.range(1100, 1900), V.mad(p, e, g.R * r.range(3.9, 5)))); }
      else { const ty = k === 0 ? r.pick(['lava', 'desert', 'moon', 'exo']) : r.pick(['terra', 'exo', 'desert', 'ice', 'moon']); bs.push(rocky(ty, r.range(1500, 3000), p)); if (r() < .35) bs.push(rocky('moon', r.range(400, 750), near(p, r.range(2.6e4, 5e4)))); }
      d *= r.range(1.6, 2.3);
    }
    finish({ G: i < 6 ? V.add(u.systems[0].G, V.mul(r.dir(), r.range(6, 90))) : armPos(r.range(5000, 19000), r.int(arms) + r.range(-.12, .12), r.range(-150, 150)), temp: T, bodies: bs }, sysName());
  }
  return u;
}
const bodyQ = (b, t) => b.kind === 'rock' || b.kind === 'giant' ? Q.mul(b.tilt, Q.axis([0, 1, 0], b.phase + t * 6.2831853 / b.day)) : [0, 0, 0, 1];
const sunC = s => { // 照度色
  const T = s.hole ? 5600 : s.temp, t = T / 100; let c = [1, clamp(.39 * Math.log(t) - .632, 0, 1) ** 2.2, t <= 19 ? 0 : clamp(.5432 * Math.log(t - 10) - 1.196, 0, 1) ** 2.2];
  if (T > 6600) c = [clamp(1.293 * (t - 60) ** -.1332, 0, 1) ** 2.2, clamp(1.13 * (t - 60) ** -.0755, 0, 1) ** 2.2, 1];
  c = V.lerp(c, [1, 1, 1], .52); const l = c[0] * .21 + c[1] * .72 + c[2] * .07; return c.map(v => v / l * 10);
};
