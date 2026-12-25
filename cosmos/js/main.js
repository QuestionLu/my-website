'use strict';
/* ═════════ 主迴圈與介面 ═════════ */
const $ = s => document.querySelector(s);
const HALT = Array.from({ length: 8 }, (_, i) => { const h = (n, b) => { let f = 1, r = 0; while (n) { f /= b; r += f * (n % b); n = n / b | 0; } return r; }; return [h(i + 1, 2) - .5, h(i + 1, 3) - .5]; });
const App = {
  frame: 0, rt: 0, dk: 0, scale: .8, cap: 1, chg: 0, qual: 1, ms: 16, auto: true, ui: true, started: false, k: 1,
  async boot() {
    this.cv = $('#view'); if (!initGL(this.cv)) { $('#load').textContent = '這個瀏覽器或裝置不支援 WebGL2 浮點繪圖，無法顯示。請改用較新的桌面版 Chrome、Edge 或 Firefox。'; return; }
    const mobile = matchMedia('(pointer:coarse)').matches; if (mobile) { Terrain.LAYERS = 300; Terrain.K = 1.35; Terrain.budget = 3; Terrain.dens = .45; Terrain.SH = 768; Cosmos.CUBE = 1024; this.scale = .6; } this.mobile = mobile;
    const bar = $('#bar i'), step = (v, s) => { bar.style.width = v * 100 + '%'; $('#load span').textContent = s; };
    PROGS.forEach(p => p.start()); let n = 0; const tick = () => new Promise(r => window.__TEST ? setTimeout(r, 0) : requestAnimationFrame(r));
    for (const p of PROGS) { while (!p.ready()) { step(n / PROGS.length * .8, `編譯著色器 ${n}/${PROGS.length}`); await tick(); } p.finish(); n++; }
    step(.82, '生成體積噪聲'); Sky.init(); while (!Sky.noiseStep(8)) { step(.82 + .16 * Sky.z / 128, '生成體積噪聲'); await tick(); }
    Terrain.init(); Cosmos.init();
    let seed = (Math.random() * 1e6) | 0; const h = location.hash.slice(1); if (/^seed-\d+$/.test(h)) seed = +h.slice(5);
    this.newUniverse(seed); this.bind(); step(1, '');
    $('#load').hidden = true; $('#title').hidden = false; document.body.classList.add('ready');
    this.last = performance.now(); if (!window.__TEST) requestAnimationFrame(t => this.loop(t));
  },
  newUniverse(seed) {
    const old = Fl.sys; if (old) old.bodies.forEach(b => { if (b.roots) Terrain.release(b); Sky.free(b); });
    const u = makeUniverse(seed); this.u = Fl.u = u; Fl.sys = null; Fl.ref = u.systems[0].primary; Fl.prev = null; Fl.t = 0; Fl.setSys(u.systems[0]);
    this.galaxyView(); $('#seed').value = seed; if (Snd.ctx) Snd.seed(seed); this.list();
  },
  galaxyView() { Fl.setRef(Fl.sys.primary); const c = V.mul(Fl.sys.G, -LY), d = V.norm([.55, .42, .72]); Fl.pos = V.add(c, V.mul(d, 4.6e4 * LY)); Fl.q = Q.mul(Q.look(V.mul(d, -1), [0, 1, 0]), Q.axis([0, 0, 1], .22)); Fl.mode = 'title'; Fl.vel = [0, 0, 0]; Fl.prev = null; this.snap = 3; },
  reborn() { const s = (Math.imul(this.u.seed + 1, 48271) >>> 0) % 1000000; const t = !!Fl.tour; this.newUniverse(s); Fl.fadeW = 1; this.say(`另一個宇宙，種子 ${s}`); if (t) { Fl.startTour(); Fl.tour.t = 0; const g = Fl.tour.steps[0][0]; Fl.tour.steps.unshift([() => { }, 'title', 7]); } else setTimeout(() => { if (Fl.mode === 'title') Fl.mode = 'free'; }, 100); this.modeUI(); },
  onSystem(s, o) { if (o) o.bodies.forEach(b => { if (b.roots) Terrain.release(b); Sky.free(b); }); s.bodies.forEach(b => { if (b.kind === 'rock') { Terrain.attach(b); Sky.build(b); } }); this.shKey = null; this.list(); },
  prep() { },

  /* ── 每幀繪製 ── */
  render(dt, streamOnly) {
    const W = this.cv.width, H = this.cv.height, w = Math.max(64, Math.round(W * this.scale)), h = Math.max(64, Math.round(H * this.scale)); Post.resize(w, h);
    this.rt += dt; this.dk += dt * 1.6 * Math.max(Fl.tScale, 0); const f = this.frame++, sys = Fl.sys, ref = Fl.ref, u = this.u, tanY = Math.tan(Fl.fov * Math.PI / 360) * (H > W ? 1.25 : 1), asp = w / h, tan = [tanY * asp, tanY], pix = 2 * tanY / h;
    const [jx, jy] = HALT[f % 8].map((v, i) => v * 2 / (i ? h : w)); Terrain.frame = f;
    const jp = M4.proj(tanY, asp, jx, jy), camOf = q => { const m = Q.mat3(q); for (let i = 0; i < 3; i++) m[6 + i] += m[i] * jx * tan[0] + m[3 + i] * jy * tan[1]; return m; };
    const qRef = bodyQ(ref, Fl.t), qW = Q.mul(qRef, Fl.q), posW = Fl.toWorld(), camW = camOf(qW), G = V.mad(sys.G, posW, 1 / LY), vpW = M4.mul(jp, M4.view(qW)), dP = V.len(posW), I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const SC = sunC(sys), prim = sys.primary;
    // 每個天體在自己的座標系中描述相機
    const list = sys.bodies.filter(b => b !== prim).map(b => {
      const qb = b === ref ? qRef : bodyQ(b, Fl.t), cq = Q.conj(qb), pos = b === ref ? Fl.pos : Q.rot(cq, V.sub(posW, b.pos)), q = b === ref ? Fl.q : Q.mul(cq, qW), d = V.len(pos), px = b.R / d / pix;
      return { b, pos, q, d, alt: d - b.R, px, sun: V.norm(Q.rot(cq, V.mul(b.pos, -1))), up: V.mul(pos, 1 / d), cam: camOf(q), vp: M4.mul(jp, M4.view(q)), near: d / b.R };
    });
    const near = list.filter(o => o.b.kind === 'rock').sort((a, b) => a.near - b.near)[0], isNear = near && near.near < 40;
    gl.bindVertexArray(GLX.vao); gl.disable(gl.CULL_FACE);
    if (list.some(o => o.b.cloud && !o.b.lut)) list.forEach(o => Sky.build(o.b));

    // 1. 地形串流：選塊、生成
    const wants = []; Terrain.q = this.qual;
    for (const o of list) if (o.b.kind === 'rock' && o.px > .4) {
      const m = M4.view(o.q), nx = [Math.cos(Math.atan(tan[0])), Math.sin(Math.atan(tan[0]))], ny = [Math.cos(Math.atan(tan[1])), Math.sin(Math.atan(tan[1]))];
      const fr = (c, r) => { const x = m[0] * c[0] + m[4] * c[1] + m[8] * c[2], y = m[1] * c[0] + m[5] * c[1] + m[9] * c[2], z = -(m[2] * c[0] + m[6] * c[1] + m[10] * c[2]); return z > -r && Math.abs(x) * nx[0] - z * nx[1] < r && Math.abs(y) * ny[0] - z * ny[1] < r; };
      o.sel = Terrain.select(o.b, o.pos, fr, this.qual); for (const k of o.sel.want) { k.body = o.b; k.p += o === near ? 0 : 3; wants.push(k); }
    }
    if (near && near.b === ref && near.near < 3) this.probe(ref, Fl.pos, f); // 地面高度探針：正下方與前方輪流
    this.pending = wants.length; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); if (wants.length) Terrain.produce(wants); if (streamOnly) return;

    // 2. 天空底圖
    const inSys = dP < .01 * LY; let cubeOK = Cosmos.cubeKey === sys && Cosmos.face >= 30; if (inSys && !cubeOK) cubeOK = Cosmos.cubeStep(u, sys, window.__TEST);
    const useCube = inSys && cubeOK, hole = prim.kind === 'hole' && useCube, holeR = dP / HOLE_M;
    if (hole) {
      const X = V.mul(posW, 1 / HOLE_M), toBH = [1, 0, 0, 0, 0, 1, 0, -1, 0]; // 世界 y → 自旋 z
      Post.A2.bind(); P_hole.use({ uCam: camW, uTan: tan, uToBH: toBH, uToG: I3, uX: [X[0], -X[2], X[1]], uCube: Cosmos.cube, uN3: Sky.n3, uTime: this.dk % 9500, uFrame: f % 64, uLum: 2.4, uTd: prim.td, uDk: prim.disk, uPix: pix, uSteps: this.qual > .8 ? 190 : 140 }); drawTri();
    } else if (useCube) { Post.A2.bind(); P_sky.use({ uCube: Cosmos.cube, uCam: camW, uTan: tan, uK: this.dim(near) }); drawTri(); }
    else {
      const gi = mix(.16, 1, sstep(1, 4.3, Math.log10(dP / LY + 1)));
      Post.gal.bind(); P_galaxy.use({ ...Cosmos.gal(u), uCam: camW, uTan: tan, uG: V.mul(G, .001), uFrame: f % 64, uPix: pix * 2, uI: gi, uSteps: this.qual > .8 ? 72 : 48 }); drawTri();
      Post.A2.bind(); P_skylive.use({ uT: Post.gal.colors[0] }); drawTri(); Post.Ac.bind(); Cosmos.starsPass(u, G, vpW, I3, h / 1000, mix(.55, 1, gi), inSys ? sys : null, gi);
    }

    // 3. 不透明天體
    Post.A.bind(); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    const base = o => { const b = o.b, L = Sky.luts(b), P = b.pal || [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; const cq = this.cloudRot(b), rg = b.ring;
      return { ...Sky.params(b), uTr: L.tr, uMs: L.ms, uIr: L.ir, uCov: L.cov || Sky.blackCube, uCovOn: b.cloud ? 1 : 0, uCovH: b.cloud ? 3.5 : 0, uCovM: cq, uSun: o.sun, uSunC: SC, uAlt: Math.max(o.alt, .001), uUp: o.up, uCam: o.cam, uTan: tan, uVP: o.vp, uPix: pix, uFrame: f % 64, uTime: this.rt % 4000, uPalA: P[0], uPalB: P[1], uPalC: P[2], uCiv: b.civ || 0, uAmb: b.atm ? [.004, .005, .008] : [.012, .013, .016],
        uRing: rg ? [rg.a, rg.b, 0, 0] : [0, 0, 0, 0], uRingN: [0, 1, 0], uRingC: rg ? rg.c : [0, 0, 0], uRingS: rg ? rg.s : 0, uSeedF: b.seed % 97 + .37 }; };
    for (const o of list) o.U = base(o);
    if (isNear && near.b.atm) { // 天空視圖
      const o = near, sx = V.norm(V.sub(o.sun, V.mul(o.up, V.dot(o.sun, o.up)))), sz = V.cross(o.up, sx); Object.assign(o.U, { uSx: sx, uSz: sz, uSv: Sky.sv.colors[0] });
      gl.disable(gl.DEPTH_TEST); Sky.sv.bind(); P_skyview.use(o.U); drawTri();
    }
    if (isNear && near.sel) Terrain.shadows(near.b, near.pos, near.sel, near.sun, near.alt - Math.max(near.b.ground || 0, 0), near.q); else Terrain.shOn = false;
    Post.A.bind(); gl.enable(gl.DEPTH_TEST);
    for (const o of list) {
      if (o.b.kind === 'giant' && o.px > .3) { gl.bindVertexArray(GLX.vao); P_giant.use(o.U); drawTri(); }
      if (o.sel && o.sel.draw.length) { const nr = o === near; if (!o.U.uSv) Object.assign(o.U, { uSv: Sky.black, uSx: [1, 0, 0], uSz: [0, 0, 1] }); Terrain.draw(o.b, o.sel, { ...o.U, ...Terrain.shadowU(o.pos), ...(nr ? {} : { uShOn: 0 }) }, nr && o.alt < 40); }
    }
    gl.bindVertexArray(GLX.vao);
    // 恆星（加法混合，受深度遮擋）
    if (prim.kind === 'star' && prim.R / dP / pix > 1e-4) {
      const fb = this.starFbo(); fb.bind(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); P_star.use({ uCam: camW, uTan: tan, uPos: V.mul(posW, -1), uRs: prim.R, uTemp: prim.temp, uTime: this.rt % 4000, uPix: pix, uLum: 900 }); drawTri(); gl.disable(gl.BLEND);
    }
    gl.disable(gl.DEPTH_TEST);

    // 4. 大氣、雲與環，由遠到近
    let src = Post.cA, dst = Post.B, sd = Post.dA; const comp = list.filter(o => (o.b.atm || o.b.ring) && o.px > .6).sort((a, b) => b.d - a.d);
    for (const o of comp) {
      const b = o.b, cl = b.cloud && Sky.z >= 128 && o.px > 6; let U = o.U;
      if (cl) {
        const inv = V.mul(o.pos, 1), sc = 1 / 26, se = 1 / 4.1, wnd = Fl.t * .012, off = s => inv.map((v, i) => fract(v * s + (i === 0 ? wnd * s : 0)));
        U = { ...U, uN3: Sky.n3, uCo: off(sc), uCd: off(se), uCs: sc, uCe: se, uCh: b.cloud.h, uDens: b.cloud.dens, uDist: sd, uSteps: o === near ? (this.qual > .8 ? 128 : 80) : 28 };
        Post.cl.bind(); P_cloud.use(U); drawTri();
      }
      dst.bind(); P_comp.use(U); P_comp.set({ uCol: src, uDist: sd, uClOn: cl ? 1 : 0, uClC: Post.cl.colors[0], uClT: Post.cl.colors[1], uSteps: o === near ? 22 : 10 }); drawTri();
      if (dst === Post.B) { src = Post.cB; sd = Post.dB; dst = Post.A2; } else { src = Post.cA; sd = Post.dA; dst = Post.B; }
    }

    // 5. 後製
    const vp = M4.mul(M4.proj(tanY, asp), M4.view(Fl.q)), pv = Fl.prev, prevVP = pv ? M4.mul(M4.proj(pv.tan, asp), M4.view(pv.q)) : vp, mv = pv ? V.sub(Fl.pos, pv.pos) : [0, 0, 0];
    const deep = !inSys, day = isNear ? 1 - sstep(.1, 2, near.near - 1) : 0, night = day * (1 - sstep(-.15, .12, V.dot(near ? near.sun : [0, 1, 0], near ? near.up : [0, 1, 0])));
    const sunNear = prim.kind === 'star' ? (1 - sstep(3, 26, dP / prim.R)) * sstep(-.1, .55, V.dot(Q.rot(qW, [0, 0, -1]), V.mul(posW, -1 / dP))) : 0; const hi = mix(1, .0016, sunNear) * mix(deep ? 2.5 : near && near.near < 7 ? 1.5 : 1.15, mix(3, 6, night), day);
    Post.run({ src, dist: sd, cam: Q.mat3(Fl.q), tan, prevVP, move: mv, dt, frame: f, k: .5, fadeW: Fl.fadeW, fadeB: Fl.fadeB, expo: 1, con: this.con = (this.con || 1.4) + ((mix(near && near.near < 9 ? 2.15 : 1.42, 1.28, day)) - (this.con || 1.4)) * (this.snap > 0 ? 1 : 1 - Math.exp(-dt)), lim: [.0008, hi], snap: this.snap > 0, W, H }); if (this.snap > 0) this.snap--;
    Fl.prev = { pos: Fl.pos.slice(), q: Fl.q.slice(), tan: tanY };
    this.view = { qW, posW, tan, G }; this.near = near;
  },
  dim(o) { if (!o || !o.b.atm) return 1; const d = sstep(-.12, .05, V.dot(o.sun, o.up)); return 1 - .985 * (1 - sstep(.2, 1.3, o.alt / o.b.atm.H)) * d; }, // 白天看不見星星
  starFbo() { if (this.sf && this.sfT === Post.cA) return this.sf; if (this.sf) this.sf.free(); this.sfT = Post.cA; return this.sf = mkFbo([Post.cA], Post.depth); },
  cloudRot(b) { return Q.mat3(Q.axis([0, 1, 0], -Fl.t * 2.2e-5)); },
  probe(b, pos, f) { // 交替讀正下方 / 行進方向前方
    const ahead = Fl.mode === 'cruise' && (this.pf = !this.pf); Terrain.probe(b, ahead ? V.mad(pos, Fl.cr.F, Fl.cr.v * 3.2) : pos, ahead);
  },

  loop(t) {
    requestAnimationFrame(x => this.loop(x)); const raw = t - this.last; this.last = t; const dt = clamp(raw / 1000, 0, .066); if (document.hidden) return;
    this.resize(); this.stepJump(dt); Fl.update(dt); this.render(dt); this.hud(dt);
    // 依實際幀時間調整解析度
    this.ms += (Math.min(raw, 200) - this.ms) * (raw > 60 ? .2 : .06);
    if (this.auto && this.started && t - this.chg > 1400) {
      const s0 = this.scale; let s = s0; if (this.ms > 40) s *= .74; else if (this.ms > 25) s *= .88; else if (this.ms < 18.2) s *= 1.09;
      if (s < s0) { this.cap = s0 * .96; this.capT = t; } else if (t - (this.capT || 0) > 25000) this.cap = 1;
      s = clamp(s, .4, Math.max(.4, this.cap)); this.qual = s < .5 && this.ms > 25 ? .7 : s > .65 ? 1 : this.qual; if (Math.abs(s - s0) / s0 > .035) { this.scale = s; this.chg = t; }
    }
    if (this.after && Fl.mode === 'orbit' && Fl.ref === this.after) { const b = this.after; this.after = null; Fl.land(b); }
  },
  resize() { const r = Math.min(devicePixelRatio || 1, 1.5), w = Math.max(2, Math.round(innerWidth * r)), h = Math.max(2, Math.round(innerHeight * r)); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } },

  /* ── 介面 ── */
  say(s) { const e = $('#cap'); if (e.textContent !== s) e.textContent = s; e.classList.add('on'); clearTimeout(this.sayT); this.sayT = setTimeout(() => e.classList.remove('on'), 7500); }, // 已顯示時只換字，不重播淡入
  dist(km) { return km >= .1 * LY ? (km / LY).toLocaleString('zh-TW', { maximumFractionDigits: km > 100 * LY ? 0 : 1 }) + ' 光年' : km >= 1e8 ? (km / 1e8).toFixed(2) + ' 億公里' : km >= 1e4 ? (km / 1e4).toLocaleString('zh-TW', { maximumFractionDigits: 1 }) + ' 萬公里' : km >= 10 ? Math.round(km).toLocaleString('zh-TW') + ' 公里' : km >= 1 ? km.toFixed(1) + ' 公里' : Math.round(km * 1000) + ' 公尺'; },
  big(n) { const f = v => v.toLocaleString('zh-TW', { maximumFractionDigits: v < 10 ? 1 : 0 }); return n >= 1e12 ? f(n / 1e12) + ' 兆' : n >= 1e8 ? f(n / 1e8) + ' 億' : n >= 1e4 ? f(n / 1e4) + ' 萬' : f(n); },
  put(sel, t) { const e = $(sel); if (e.textContent !== t) e.textContent = t; }, // 內容沒變就不碰版面
  hud(dt) {
    this.tags(); this.hudT = (this.hudT || 0) + dt; if (this.hudT < .25 && !this.hudNow) return; this.hudT = 0; this.hudNow = false;
    const b = Fl.ref, d = V.len(Fl.pos), far = V.len(Fl.toWorld()) > .05 * LY;
    if (this.started) {
      this.put('#where', far ? '星際空間' : b.name); this.put('#what', far ? `往「${Fl.sys.name}」` : b.kind === 'rock' || b.kind === 'giant' ? `${KIND[b.type]}，${Fl.sys.name}星系` : KIND[b.kind]);
      this.put('#alt', b.kind === 'rock' && d < b.R * 3 ? '高度 ' + this.dist(Math.max(d - b.R - (b.ground || 0), 0)) : '距離 ' + this.dist(Math.max(d - (b.kind === 'hole' ? 0 : b.R), 0)));
      const c = Fl.speed / 299792; this.put('#spd', '速度每秒 ' + this.dist(Fl.speed)); this.put('#lig', c > 1 ? `光速的 ${this.big(c)}倍` : '');
    }
    const at = b.kind === 'rock' && b.atm ? Math.exp(-Math.max(0, d - b.R) / 9) : 0; Snd.update({ air: at, speed: clamp(Math.log10(Fl.speed * 1000 + 1) / 4, 0, 1), hole: b.kind === 'hole' ? clamp(1.2 - Math.log10(d / HOLE_M) / 2.2, 0, 1) : 0, space: 1 - at });
  },
  /* 天體標籤：每個天體固定一個元素、每幀跟著畫面移動；取捨每 0.25 秒才判斷一次，已顯示的優先保留，避免忽隱忽現 */
  tags() {
    const V0 = this.view, L = $('#tags'), M = this.tagM || (this.tagM = new Map()), show = this.ui && this.started && !Fl.tour && (Fl.mode === 'free' || Fl.mode === 'orbit') && V0;
    if (L.hidden === !!show) L.hidden = !show; if (!show) return;
    const now = performance.now(), judge = now - (this.tagT || 0) > 250, far = V.len(Fl.toWorld()) > .05 * LY, cq = Q.conj(V0.qW), it = []; if (judge) this.tagT = now;
    const add = (o, rel, nm) => {
      const v = Q.rot(cq, rel), on = v[2] < 0, x = on ? v[0] / -v[2] / V0.tan[0] : 9, y = on ? v[1] / -v[2] / V0.tan[1] : 9; let t = M.get(o);
      if (!t) { const e = document.createElement('button'); e.append(document.createElement('b'), document.createElement('span')); e.onclick = () => this.go(o); L.append(e); t = { e, vis: false }; M.set(o, t); e.firstChild.textContent = nm; }
      t.stamp = this.frame; t.x = (x * .5 + .5) * innerWidth; t.y = (.5 - y * .5) * innerHeight; t.d = V.len(rel); t.in = Math.abs(x) < (t.vis ? .99 : .95) && Math.abs(y) < (t.vis ? .95 : .9);
      if (on) t.e.style.transform = `translate3d(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px,0)`; it.push(t);
    };
    if (!far) for (const o of Fl.sys.bodies) { if (o === Fl.ref && V.len(Fl.pos) < o.R * 6) continue; add(o, V.sub(o.pos, V0.posW), o.name); } else for (const s of this.u.systems) add(s.primary, V.mul(V.sub(s.G, V0.G), LY), s.name);
    if (!judge) { for (const t of it) if (t.vis && !t.in) this.tagVis(t, false); return; }
    it.sort((a, c) => (c.vis - a.vis) || a.d - c.d); const put = [];
    for (const t of it) { const k = t.vis ? .8 : 1.15, ok = t.in && put.length < 12 && !put.some(p => Math.abs(p.x - t.x) < 116 * k && Math.abs(p.y - t.y) < 38 * k); if (ok) put.push(t); this.tagVis(t, ok); if (ok) { const s = this.dist(t.d); if (t.e.lastChild.textContent !== s) t.e.lastChild.textContent = s; } }
    for (const [o, t] of M) if (t.stamp !== this.frame) { t.e.remove(); M.delete(o); }
  },
  tagVis(t, v) { if (t.vis !== v) { t.vis = v; t.e.classList.toggle('on', v); t.e.tabIndex = v ? 0 : -1; } },
  go(b, landing) { Fl.tour = null; this.after = null; this.say(`前往「${b.name}」`); if (landing && b.kind === 'rock') { if (Fl.ref === b) Fl.land(b); else { Fl.travel(b); this.after = b; } } else Fl.travel(b); this.modeUI(); $('#dest').hidden = true; $('#bDest').setAttribute('aria-expanded', 'false'); },
  list() {
    const s = Fl.sys, L = $('#dest'); if (!s) return; const G = s.G; const row = (b, sub) => { const li = document.createElement('li'), g = document.createElement('button'), n = document.createElement('b'), k = document.createElement('span'); n.textContent = b.name; k.textContent = sub; g.append(n, k); g.onclick = () => this.go(b); li.append(g); if (b.kind === 'rock' && b.sys === s) { const l = document.createElement('button'); l.className = 'land'; l.textContent = '降落'; l.onclick = () => this.go(b, true); li.append(l); } return li; };
    $('#here').replaceChildren(...s.bodies.map(b => row(b, KIND[b.type]))); $('#hereT').textContent = s.name + '星系';
    $('#other').replaceChildren(...this.u.systems.filter(x => x !== s).map(x => [x, V.len(V.sub(x.G, G))]).sort((a, b) => (b[0].hole ? 1 : 0) - (a[0].hole ? 1 : 0) || a[1] - b[1]).map(([x, d]) => row(x.primary, (x.hole ? '自旋黑洞，' : '') + Math.round(d).toLocaleString('zh-TW') + ' 光年')));
  },
  /* ── 重來 ── */
  toTitle(seed) { this.menu(false); this.info(false); this.jp = null; Fl.tour = null; this.after = null; Fl.keys = {}; Fl.fadeW = Fl.fadeB = 0; this.newUniverse(seed); this.started = false; $('#cap').classList.remove('on'); $('#hud').hidden = true; $('#dest').hidden = true; $('#title').hidden = false; document.body.classList.remove('fly'); this.hide(false); $('#go').focus({ preventScroll: true }); },
  restartTour() { this.menu(false); this.jp = null; this.after = null; Fl.fadeW = Fl.fadeB = 0; this.newUniverse(this.u.seed); Fl.startTour(); this.modeUI(); },
  /* 隨機挑一顆能降落的星球 */
  jump() { const all = this.u.systems.flatMap(s => s.bodies.filter(b => b.kind === 'rock' && b !== Fl.ref && b !== this.lastJ)); this.warp(this.lastJ = all[Math.random() * all.length | 0], 'land'); },
  /* 轉場：先轉暗、換場、等地形與天空備妥再亮起。how: land 降落 / orbit 繞行 / night 夜面 / fall 墜落 */
  warp(b, how) { this.menu(false); this.info(false); if (!this.started) { this.reseed(); this.begin(false); } Fl.tour = null; this.after = null; Fl.keys = {}; Fl.fadeW = 0; Fl.mode = 'wait'; this.jp = { b, how, t: 0, s: 0 }; this.modeUI(); $('#dest').hidden = true; },
  stepJump(dt) {
    const j = this.jp; if (!j) return; j.t += dt; const b = j.b, how = j.how;
    if (j.s === 0) {
      Fl.fadeB = Math.min(1, j.t / .45); if (Fl.fadeB < 1) return; Fl.setSys(b.sys); Fl.setRef(b);
      let d = Fl.viewDir(b, V.norm([1, .2, .4])), r = how === 'land' ? b.R * 1.9 : how === 'fall' ? HOLE_M * 17 : how === 'night' ? b.R * 1.75 : Fl.viewR(b);
      if (how === 'night') { const s = Fl.sunDir(b); d = V.norm(V.add(V.mul(s, -.6), V.mul(V.ortho(s), .85))); }
      Fl.pos = V.mul(d, r); Fl.q = Fl.compose(b, Q.look(V.mul(d, -1), Fl.upFor(b, d)), r, 1); Fl.vel = [0, 0, 0]; Fl.prev = null; this.snap = 20; j.s = 1; j.t = 0;
    } else if (j.s === 1) {
      this.snap = 3; if (!((!this.pending && Cosmos.cubeKey === b.sys && Cosmos.face >= 30 && j.t > .3) || j.t > 4)) return; j.s = 2; j.t = 0;
      this.say(`${b.name}，${KIND[b.type]}` + (b.name === b.sys.name ? '' : `，屬於「${b.sys.name}」星系`));
      if (how === 'fall') Fl.fall(); else if (how === 'land' && b.roots.every(t => t.layer >= 0)) Fl.land(b, { T: 13 }); else Fl.orbit(b);
    } else { Fl.fadeB = Math.max(0, 1 - j.t / .8); if (Fl.fadeB <= 0) this.jp = null; }
  },
  /* ── 說明面板與「去看看」 ── */
  see(k) { // 目前星系優先，其次找最近的星系
    const G = Fl.sys.G, L = [...this.u.systems].sort((a, b) => V.len(V.sub(a.G, G)) - V.len(V.sub(b.G, G))).flatMap(s => s.bodies), T = { hole: b => b.kind === 'hole', fall: b => b.kind === 'hole', star: b => b.kind === 'star', sea: b => b.type === 'terra', giant: b => b.ring, lava: b => b.type === 'lava', ice: b => b.type === 'ice', desert: b => b.type === 'desert', city: b => b.civ }; return T[k] && L.find(T[k]);
  },
  visit(k) {
    if (k === 'galaxy') { this.info(false); if (!this.started) { this.reseed(); this.begin(false); } this.jp = null; this.after = null; Fl.tour = null; Fl.fadeW = Fl.fadeB = 0; this.galaxyView(); this.say('整座銀河，拖曳畫面就能自由飛行'); this.modeUI(); return; }
    const b = this.see(k); if (b) this.warp(b, k === 'fall' ? 'fall' : k === 'city' ? 'night' : k === 'hole' || k === 'star' || k === 'giant' ? 'orbit' : 'land');
  },
  info(v) {
    const p = $('#info'), was = !p.hidden; if (was === v) return; p.hidden = !v; $('#bInfo').setAttribute('aria-expanded', v);
    if (v) { this.menu(false); $('#dest').hidden = true; $('#bDest').setAttribute('aria-expanded', 'false'); Fl.keys = {}; for (const b of p.querySelectorAll('[data-see]')) b.closest('li').hidden = b.dataset.see !== 'galaxy' && !this.see(b.dataset.see); p.scrollTop = 0; p.focus({ preventScroll: true }); } else if (p.contains(document.activeElement)) $('#bInfo').focus({ preventScroll: true });
  },
  menu(v) { if (v) this.info(false); const m = $('#again'); m.hidden = !v; $('#bAgain').setAttribute('aria-expanded', v); if (v) { $('#dest').hidden = true; $('#bDest').setAttribute('aria-expanded', 'false'); } },
  help() { return this.mobile ? '拖曳畫面轉向，按住「前進」移動' : '滑鼠拖曳轉向，W A S D 移動，滾輪調整速度'; },
  modeUI() { const t = !!Fl.tour; $('#bTour').setAttribute('aria-pressed', t); $('#bTour').textContent = t ? '自由飛行' : '自動導覽'; },
  begin(tour) { this.hudNow = true; this.info(false); try { history.replaceState(null, '', '#seed-' + this.u.seed); } catch { } $('#title').hidden = true; $('#hud').hidden = false; this.started = true; document.body.classList.add('fly'); if (tour) Fl.startTour(); else { Fl.stop(); this.say(this.help()); } this.modeUI(); },
  bind() {
    $('#go').onclick = () => { this.reseed(); Snd.start(this.u.seed); this.sndUI(); this.begin(true); }; $('#free').onclick = () => { this.reseed(); Snd.start(this.u.seed); this.sndUI(); this.begin(false); };
    $('#seed').onchange = () => this.reseed();
    $('#dice').onclick = () => { $('#seed').value = (Math.random() * 1e6) | 0; this.reseed(); };
    $('#bTour').onclick = () => { if (Fl.tour) { Fl.stop(); this.say(this.help()); } else { Fl.startTour(); } this.modeUI(); };
    $('#bInfo').onclick = () => this.info($('#info').hidden); $('#infoX').onclick = () => this.info(false); $('#info').onclick = e => { const k = e.target.closest('[data-see]'); if (k) { if (!Snd.ctx) { Snd.start(this.u.seed); this.sndUI(); } this.visit(k.dataset.see); } };
    $('#bAgain').onclick = () => this.menu($('#again').hidden); $('#aJump').onclick = () => this.jump(); $('#aTour').onclick = () => this.restartTour(); $('#aNew').onclick = () => this.toTitle((Math.random() * 1e6) | 0);
    $('#bDest').onclick = e => { this.menu(false); this.info(false); const d = $('#dest'); d.hidden = !d.hidden; e.currentTarget.setAttribute('aria-expanded', !d.hidden); };
    $('#bSnd').onclick = () => { if (!Snd.ctx) Snd.start(this.u.seed); else Snd.toggle(); this.sndUI(); }; $('#bHide').onclick = () => this.hide(true);
    $('#time').oninput = e => { const v = +e.target.value; Fl.tScale = v === 0 ? 0 : v < 0 ? -(10 ** (-v / 33)) : v <= 1 ? 1 : 10 ** (v / 40); $('#timeV').textContent = v === 0 ? '暫停' : `${Math.round(Fl.tScale)} 倍`; };
    const c = this.cv; let id = null, x = 0, y = 0; const pts = new Map();
    c.addEventListener('pointerdown', e => { if (!this.started) return; if (!this.ui) this.hide(false); pts.set(e.pointerId, 1); if (pts.size >= 2) Fl.touch = 1; id = e.pointerId; x = e.clientX; y = e.clientY; try { c.setPointerCapture(id); } catch { } $('#dest').hidden = true; this.menu(false); this.info(false); });
    c.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const k = this.view ? this.view.tan[1] * 2 / innerHeight : .002, dx = e.clientX - x, dy = e.clientY - y; if (Math.abs(dx) + Math.abs(dy) < 3 && Fl.mode !== 'free') return; x = e.clientX; y = e.clientY; if (Fl.mode !== 'free') Fl.stop(); Fl.look[0] += dx * k; Fl.look[1] += dy * k; });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) Fl.touch = 0; if (e.pointerId === id) id = null; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); Fl.thr = clamp(Fl.thr * Math.exp(-e.deltaY * .0012), .02, 30); if (Fl.mode === 'free') this.say(`油門 ${Fl.thr < 1 ? Fl.thr.toFixed(2) : Fl.thr.toFixed(1)} 倍`); }, { passive: false });
    const FLY = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    addEventListener('keydown', e => { if (!$('#info').hidden) { if (e.code === 'Escape') this.info(false); return; } if (!this.started || /INPUT/.test(e.target.tagName) && e.target.type !== 'range' || e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return; if (e.code === 'KeyH') this.hide(this.ui); else if (e.code === 'KeyR') this.jump(); else if (e.code === 'KeyT') $('#bTour').click(); else if (e.code === 'KeyM') $('#bSnd').click(); else if (e.code === 'Escape') { this.hide(false); $('#dest').hidden = true; this.menu(false); } else if (FLY.has(e.code)) { if (e.target.tagName === 'BUTTON' || e.target.type === 'range') e.target.blur(); if (Fl.mode !== 'free') Fl.stop(); e.preventDefault(); } Fl.keys[e.code] = true; });
    addEventListener('keyup', e => { Fl.keys[e.code] = false; }); addEventListener('blur', () => { Fl.keys = {}; });
    const th = $('#thrust'); const s = v => e => { e.preventDefault(); Fl.touch = v; if (v && Fl.mode !== 'free') Fl.stop(); }; th.addEventListener('pointerdown', s(1)); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) th.addEventListener(k, s(0));
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.say('顯示卡重置了連線，請重新整理頁面'); });
  },
  reseed() { const v = ($('#seed').value.trim() || '0'), n = /^\d{1,9}$/.test(v) ? +v : hashStr(v) % 1000000; if (n !== this.u.seed) this.newUniverse(n); },
  sndUI() { $('#bSnd').setAttribute('aria-pressed', Snd.on); $('#bSnd').textContent = Snd.on ? '聲音開' : '聲音關'; },
  hide(v) { this.ui = !v; document.body.classList.toggle('clean', v); }
};
App.boot().catch(e => { console.error(e); const l = $('#load'); l.hidden = false; l.querySelector('span').textContent = '啟動失敗：' + String(e.message).slice(0, 400); });
