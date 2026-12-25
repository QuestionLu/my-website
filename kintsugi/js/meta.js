'use strict';
/* ═════════ 存檔、印章、釉色 ═════════ */
const LVK = ['kiln', 'tea', 'gallery', 'alley', 'snow', 'train', 'opera', 'roof', 'heart', 'mirror'];
const PLACE = { kiln: '窯', tea: '茶樓', gallery: '琉璃廳', alley: '雨巷', snow: '雪庭', train: '夜車', opera: '戲園', roof: '月脊', heart: '窯心', mirror: '鏡湖', dock: '渡口', bamboo: '竹林', market: '市集', library: '書庫', pond: '荷塘', bell: '鐘樓', gate: '城門', hill: '龍窯', learn: '工坊', pagoda: '塔', bridge: '霧橋' };
const CHAP = [['一', '碎'], ['二', '尋'], ['三', '繕']];
/* 三十個名字連起來，就是一個故事。[代號, 場景, 名字, 變體] */
LEVELS.length = 0; LEVELS.push(...[
  ['kiln', 'kiln', '我生在一場火裡'], ['tea', 'tea', '被捧上午後的桌'], ['gallery', 'gallery', '隔著玻璃，有人說我完美'], ['alley', 'alley', '後來下了一場雨'], ['snow', 'snow', '雪落在第一道裂縫上'],
  ['train', 'train', '我被裝進木箱，送往遠方'], ['opera', 'opera', '滿堂喝采，蓋過碎掉的聲音'], ['roof', 'roof', '我從最高的地方掉下來'], ['heart', 'heart', '他們用別人的碎片補我'], ['mirror', 'mirror', '水裡那張臉，我不認得'],
  ['dock', 'dock', '天還沒亮，我出門找自己'], ['bamboo', 'bamboo', '竹子問我，斷了疼不疼'], ['market', 'market', '市集上，我的一角賣三文錢'], ['library', 'library', '書裡寫著，碎了就該丟'], ['pond', 'pond', '荷葉托著我的一小片影子'],
  ['tea2', 'tea', '舊桌子還留著我的位置', 1], ['snow2', 'snow', '那棵梅樹，也斷過一枝', 1], ['bell', 'bell', '鐘一響，每塊碎片都在應'], ['gallery2', 'gallery', '玻璃後面，換了新的一只', 1], ['gate', 'gate', '守門的說，不完整的不能過'],
  ['hill', 'hill', '我抱著碎片，走山路回去'], ['alley2', 'alley', '雨停了，巷口有人點燈', 1], ['train2', 'train', '回程的窗外，全是光', 1], ['pagoda', 'pagoda', '一層一層，想起自己的形狀'], ['opera2', 'opera', '這一次，我為自己鼓掌', 1],
  ['roof2', 'roof', '同一片屋頂，我站穩了', 1], ['shop', 'learn', '老師傅調好了漆和金粉', 1], ['bridge', 'bridge', '他說別急，要等它慢慢乾'], ['heart2', 'heart', '最後一次，走進火裡', 1], ['mirror2', 'mirror', '醒來時，滿身都是金色的路', 1]
].map(([id, k, name, v]) => ({ id, k, name, v, sub: PLACE[k] })));
/* 0 起算的序號 → 中文數字 */
const num = i => { const n = i + 1, t = n / 10 | 0, u = n % 10; return (t ? (t > 1 ? NUM[t - 1] : '') + '十' : '') + (u ? NUM[u - 1] : ''); };
/* 每關三枚印章：過關、限時、絕活 */
const SEAL = {
  kiln: [48, '擲', '不開任何一槍過關', () => G.fired === 0], tea: [70, '掀', '掀翻三張桌子', () => (Style.n.flip || 0) >= 3], gallery: [80, '璃', '打破二十片玻璃', () => G.pbk >= 20], alley: [80, '避', '擦身閃過四顆子彈', () => (Style.n.graze || 0) >= 4], snow: [80, '刀', '每個敵人都用刀斬', () => G.cutk >= G.kills],
  train: [80, '拳', '徒手打碎兩個', () => (Style.n.fist || 0) >= 2], opera: [105, '燈', '用燈籠燒碎一個', () => (Style.n.fire || 0) >= 1], roof: [105, '全', '一次都沒被打中', () => Style.hits === 0], heart: [120, '卸', '把百衲的頭和四肢全打下來', () => { const b = G.en.find(e => e.boss2); return b && Object.values(b.lh).every(x => x <= 0); }], mirror: [130, '歸', '用萬片歸宗打碎三個', () => (Style.n.stormk || 0) >= 3],
  dock: [110, '接', '半空接住兩把武器', () => (Style.n.snag || 0) >= 2], bamboo: [110, '竹', '打斷十五根竹子', () => G.bmb >= 15], market: [120, '罈', '用火藥炸碎三個', () => (Style.n.boom || 0) + (Style.n.back || 0) >= 3], library: [120, '寂', '開槍不超過八次', () => G.fired <= 8], pond: [120, '穩', '不中彈，也不落水', () => Style.hits === 0],
  tea2: [110, '盞', '丟東西砸中兩次頭', () => (Style.n.brow || 0) >= 2], snow2: [120, '首', '揮刀砍中三次脖子', () => (Style.n.behead || 0) >= 3], bell: [130, '鐘', '敲響大鐘三次', () => G.rung >= 3], gallery2: [120, '穿', '隔著玻璃打碎三個', () => (Style.n.glass || 0) >= 3], gate: [170, '卸', '從門神身上打下六塊', () => (Style.n.armor || 0) >= 6],
  hill: [130, '遠', '從十一公尺外打碎三個', () => (Style.n.long || 0) >= 3], alley2: [120, '擦', '擦身閃過六顆子彈', () => (Style.n.graze || 0) >= 6], train2: [120, '奪', '奪槍反擊兩次', () => (Style.n.steal || 0) >= 2], pagoda: [150, '空', '跳在空中打碎三個', () => (Style.n.air || 0) >= 3], opera2: [130, '連', '一秒內打碎三個', () => !!(Style.n.triple || Style.n.multi)],
  roof2: [140, '全', '一次都沒被打中', () => Style.hits === 0], shop: [120, '拳', '徒手打碎三個', () => (Style.n.fist || 0) >= 3], bridge: [150, '劈', '揮刀劈開三顆子彈', () => (Style.n.cleave || 0) >= 3], heart2: [180, '卸', '把百衲的頭和四肢全打下來', () => { const b = G.en.find(e => e.boss2); return b && Object.values(b.lh).every(x => x <= 0); }], mirror2: [170, '齊', '用出十種不同的招式', () => Object.keys(Style.n).filter(k => FEAT[k]).length >= 10]
};
const GLAZE = [
  { i: 4, n: '素胎', d: '什麼都還沒發生', p: 0 }, { i: 1, n: '青瓷', d: '刻花積釉，雨後的山', p: 120 }, { i: 0, n: '青花', d: '蘇麻離青，纏枝蓮', p: 180 }, { i: 5, n: '汝窯', d: '天青色，蟬翼紋', p: 320 }, { i: 3, n: '鈞窯', d: '入窯一色，出窯萬彩', p: 420 }, { i: 6, n: '霽紅', d: '千窯一寶', p: 520 }, { i: 2, n: '天目', d: '兔毫黑釉', p: 520 },
  { i: 8, n: '琺瑯彩', d: '黃地開光', p: 680 }, { i: 12, n: '霽藍描金', d: '夜裡的金線', p: 820 }, { i: 11, n: '墨地描金', d: '把光藏進黑裡', p: 1000 }, { i: 7, n: '曜變', d: '碗中宇宙', p: 0, un: () => Save.d.run && Save.d.run.wins > 0, how: '打贏入窯' }, { i: 10, n: '金身', d: '全身都是修補過的地方', p: 0, un: () => Save.seals() >= 30, how: '三十枚印章' }, { i: 13, n: '鐵胎', d: '硬化過的身體', p: 0, un: () => Save.trials() >= 5, how: '過五個挑戰' }, { i: 14, n: '青銅', d: '刀槍不入', p: 0, un: () => Save.trials() >= 10, how: '過十個挑戰' }
];
const Save = {
  d: { v: 2, un: 0, best: {}, end: {}, deaths: 0, sens: 1, sfx: .8, mus: .6, q: 'auto', gold: 0, glaze: 4, own: [4], seal: {}, grade: {}, feats: {}, run: null, trial: {} },
  load() { try { const o = JSON.parse(localStorage.getItem('kintsugi') || '{}'); if (o.un !== undefined && !o.v) { const old = ['kiln', 'tea', 'gallery', 'alley', 'snow', 'train', 'opera', 'roof', 'mirror'], b = {}; for (const k in o.best || {}) if (old[k]) b[old[k]] = o.best[k]; o.best = b; if (o.fin) o.un = 9; o.seal = {}; for (const k in b) o.seal[k] = [1, b[k] <= SEAL[k][0] ? 1 : 0, 0]; o.gold = Object.values(o.seal).reduce((a, s) => a + s[0] * 30 + s[1] * 40, 0); o.v = 2; } Object.assign(this.d, o); if (this.d.fin && this.d.un === 9 && !this.d.v3) this.d.un = 10; this.d.v3 = 1; } catch (e) { } },
  put() { try { localStorage.setItem('kintsugi', JSON.stringify(this.d)); } catch (e) { } }, gold(n) { this.d.gold = Math.max(0, Math.round(this.d.gold + n)); }, seals() { let n = 0; for (const k in this.d.seal) n += this.d.seal[k].reduce((a, b) => a + (b ? 1 : 0), 0); return n; },
  feats() { for (const k in Style.n) if (FEAT[k]) this.d.feats[k] = (this.d.feats[k] || 0) + Style.n[k]; },
  /* 測試模式：只解鎖下一關，不給印章與金子 */
  sham(all, best, real) { return { rec: false, g: Style.grade(G.kills).g, now: [0, 0, 0], fresh: [0, 0, 0], all: all || [0, 0, 0], pay: 0, score: Style.score, combo: Style.best, best: best || real, sham: 1 }; },
  trials() { return Object.values(this.d.trial).filter(t => t.seal && t.seal[0]).length; },
  trial(j, real) { if (G.cheat) { const T = this.d.trial[j] || {}; return this.sham(T.seal, T.best, real); } const X = TRIAL[j], T = this.d.trial[j] || (this.d.trial[j] = { seal: [0, 0, 0], grade: -1 }), old = T.seal.slice(), now = [1, real <= X.t ? 1 : 0, Style.hits === 0 ? 1 : 0], rec = !T.best || real < T.best; if (rec) T.best = +real.toFixed(2); const g = Style.grade(G.kills), og = T.grade; T.grade = Math.max(og, g.g); const fresh = now.map((x, i) => x && !old[i] ? 1 : 0); T.seal = old.map((x, i) => x || now[i] ? 1 : 0); const pay = Math.round(Style.score / 60 + fresh.reduce((a, x, i) => a + x * [90, 60, 120][i], 0) + Math.max(0, g.g - Math.max(og, 0)) * 20); this.gold(pay); this.feats(); this.put(); return { rec, g: g.g, now, fresh, all: T.seal, pay, score: Style.score, combo: Style.best, best: T.best }; },
  /* 結算一關 */
  level(i, real) { const k = LEVELS[i].id; if (G.cheat) { this.d.un = Math.max(this.d.un, Math.min(i + 1, LEVELS.length - 1)); if (i >= 9) this.d.fin = 1; if (i === LEVELS.length - 1) this.d.story = 1; this.put(); return this.sham(this.d.seal[k], this.d.best[k], real); } const S = SEAL[k], b = this.d.best[k], old = this.d.seal[k] || [0, 0, 0], now = [1, real <= S[0] ? 1 : 0, S[3]() ? 1 : 0], rec = !b || real < b; if (rec) this.d.best[k] = +real.toFixed(2); const g = Style.grade(G.kills), og = this.d.grade[k] ?? -1; this.d.grade[k] = Math.max(og, g.g); const fresh = now.map((x, j) => x && !old[j] ? 1 : 0); this.d.seal[k] = old.map((x, j) => x || now[j] ? 1 : 0); const pay = Math.round(Style.score / 70 + fresh.reduce((a, x, j) => a + x * [30, 40, 60][j], 0) + Math.max(0, g.g - Math.max(og, 0)) * 15); this.gold(pay); this.feats(); const u0 = this.d.un; this.d.un = Math.max(this.d.un, Math.min(i + 1, LEVELS.length - 1)); if (i >= 9) this.d.fin = 1; if (i === LEVELS.length - 1) this.d.story = 1; this.put(); return { rec, g: g.g, now, fresh, all: this.d.seal[k], pay, score: Style.score, combo: Style.best, best: this.d.best[k] }; }
};
