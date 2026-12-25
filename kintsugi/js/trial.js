'use strict';
/* ═════════ 淬火：挑戰模式 ═════════ 同樣的場景，換一條規則，人更多、子彈更快 */
const P_ = (w, o = {}) => ({ w, ...o }), T_ = (type, o = {}) => ({ type, ...o });
const TRIAL = [
  { k: 'kiln', n: '不破之身', r: '全是金鐘人，只有打頭才會碎', t: 75, arm: 'pistol', w: [[T_('bell', { w: null }), T_('bell')], [T_('bell'), T_('bell', { w: null })], [T_('bell'), T_('bell'), T_('bell', { w: 'blade' })], [T_('bell', { w: 'shotgun' }), T_('bell'), T_('bell', { w: null })]] },
  { k: 'tea', v: 1, n: '赤手空拳', r: '敵人的槍一脫手就碎，只能用瓷器、桌子和拳頭', t: 160, mod: { nogun: 1, pots: 6 }, w: [[P_('pistol'), P_(null)], [P_('pistol'), P_('blade'), P_(null)], [P_('shotgun'), P_('pistol'), T_('mini')], [T_('iron', { w: null }), P_('pistol'), T_('mini')], [P_('shotgun'), T_('swift'), P_('blade'), P_('pistol')]] },
  { k: 'gallery', v: 1, n: '看不見的客人', r: '全是琉璃人，時間一停就隱形', t: 110, arm: 'shotgun', w: [[T_('glass', { w: 'pistol' }), T_('glass', { w: 'blade' })], [T_('glass', { w: 'pistol' }), T_('glass', { w: 'pistol' }), T_('glass', { w: 'blade' })], [T_('glass', { w: 'rifle' }), T_('glass', { w: 'blade' }), T_('glass', { w: 'blade' })], [T_('glass', { w: 'shotgun' }), T_('glass', { w: 'xbow' }), T_('glass', { w: 'pistol' }), T_('glass', { w: 'blade' })]] },
  { k: 'alley', v: 1, n: '滿巷金線', r: '每一波都有狙擊手瞄著你', t: 120, arm: 'pistol', w: [[T_('snipe'), P_('pistol')], [T_('snipe'), T_('snipe'), P_('blade')], [T_('snipe'), T_('iron'), T_('bomb')], [T_('snipe'), T_('snipe'), T_('swift'), P_('shotgun')], [T_('snipe'), T_('snipe'), T_('bell'), T_('bomb')]] },
  { k: 'snow', v: 1, n: '一刀到底', r: '只有一把刀，撿不到槍', t: 130, arm: 'blade', mod: { nogun: 1 }, w: [[P_('pistol'), P_('pistol')], [P_('pistol'), P_('blade'), P_('pistol')], [P_('rifle'), P_('blade'), T_('mini'), T_('mini')], [P_('shotgun'), P_('pistol'), T_('iron')], [P_('rifle'), P_('pistol'), T_('bell', { w: 'blade' }), P_('blade')]] },
  { k: 'train', v: 1, n: '火藥專車', r: '車廂裡全是火藥罈，敵人也會丟', t: 110, arm: 'pistol', jars: 9, w: [[T_('bomb'), P_('pistol')], [T_('bomb'), P_('shotgun'), P_(null)], [T_('bomb'), T_('bomb'), T_('iron')], [T_('bomb'), T_('jar'), P_('rifle')], [T_('bomb'), T_('bomb'), T_('shield'), P_('mortar')]] },
  { k: 'opera', v: 1, n: '停不下來', r: '你站著不動，時間也會走', t: 110, arm: 'rifle', mod: { live: .34 }, slow: 1, w: [[P_('pistol'), P_(null)], [P_('pistol'), P_('blade'), T_('mini')], [P_('shotgun'), P_('pistol'), T_('shield')], [P_('rifle'), T_('iron'), P_('blade')], [P_('pistol'), P_('shotgun'), T_('twin'), T_('jar')]] },
  { k: 'roof', v: 1, n: '碎了又回來', r: '每一波都有修補匠，不先解決他就打不完', t: 150, arm: 'xbow', w: [[T_('mend'), P_('pistol'), P_('blade')], [T_('mend'), P_('rifle'), P_('pistol')], [T_('mend'), T_('swift'), P_('blade', { gold: true })], [T_('mend'), T_('mend'), T_('iron'), P_('shotgun'), P_('pistol')]] },
  { k: 'heart', n: '發狂的百衲', r: '一開場就發狂，子彈更快', t: 170, mod: { espd: 1.2, rage: 1 }, slow: 1 },
  { k: 'mirror', v: 1, n: '百鬼夜行', r: '二十四個敵人，什麼都有', t: 180, arm: 'rifle', w: [[P_('pistol'), P_('blade'), T_('mini'), T_('mini')], [T_('shield'), T_('swift'), P_('shotgun'), P_('blade')], [T_('snipe'), T_('iron'), T_('bomb'), P_('blade', { gold: true })], [T_('bell'), T_('glass', { w: 'blade' }), T_('jar'), T_('mend')], [T_('swift'), T_('swift'), T_('iron', { w: 'rifle' }), P_('blade', { gold: true })], [T_('bell', { w: 'blade' }), T_('snipe'), P_('mortar'), T_('iron', { w: 'shotgun' })]] }
];
const Trial = {
  /* 換掉波次與開場武器 */
  build(L, j) {
    const X = TRIAL[j]; L.tips = [[0, X.n, X.r, () => G.kills > 1 || G.real > 9]]; if (!X.w) return L; const s = L.start, d = [-Math.sin(s.yaw), -Math.cos(s.yaw)]; s.w = undefined;
    L.waves = X.w.map((en, i) => ({ t: .25, left: i ? (en.length > 3 ? 1 : 0) : undefined, en: en.map((e, n) => ({ ...e, auto: 1, dl: n * .4 + (n > 2 ? .7 : 0) })) }));
    L.arms = X.arm ? [{ type: X.arm, p: [s.p[0] + d[0] * 1.4, s.p[1] + .04, s.p[2] + d[1] * 1.4], yaw: 1, q: X.arm === 'blade' ? Q.axis([0, 0, 1], -Math.PI / 2) : undefined }] : []; L.jars = X.jars || 0; return L;
  },
  mod(j) { const X = TRIAL[j]; return { espd: X.slow ? 1 : 1.18, gain: .75, ...(X.mod || {}) }; },
  /* 赤手空拳：瓷器不夠時從天而降 */
  pots(dt) { G.potT = (G.potT ?? 2) - dt; if (G.potT > 0) return; G.potT = 2.2; const n = G.items.filter(i => !i.wp && !i.held && !i.gone && V.len(V.sub(i.p(), Pl.pos)) < 9).length; if (n >= G.mod.pots) return; const p = Nav.rand(Pl.pos[0], Pl.pos[2], 1.6, 4.5); if (!p) return; const y = Nav.y[Nav.near(...p)], q = [p[0], y + 1.1, p[1]]; Fx.gold(q, [0, 1, 0], 1.4); const it = G.addProp({ k: ['mei', 'jar', 'yuhu'][Math.random() * 3 | 0], style: Math.random() * 4 | 0, s: 1.05, p: [p[0], y, p[1]] }); if (it) Snd.play('clink', { p: q, v: .7 }); },
  seals(j) { const X = TRIAL[j], h = (Save.d.trial[j] || {}).seal || [0, 0, 0]; return [['淬', '過關', h[0]], ['疾', X.t + ' 秒內過關', h[1]], ['全', '一次都沒被打中', h[2]]]; },
  open(j) { return Save.d.un >= 9 || Save.d.fin || j <= Object.keys(Save.d.seal).length - 1; }
};
