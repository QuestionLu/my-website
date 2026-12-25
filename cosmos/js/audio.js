'use strict';
/* ═════════ 生成式配樂：和聲、鐘聲、風與低鳴全由振盪器與雜訊即時合成 ═════════ */
const Snd = {
  on: false, ctx: null,
  start(seed) {
    if (this.ctx) { this.toggle(true); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C(), r = this.r = RNG(seed);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 6 | 0, ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.9 - .75 * t); d[i] = lp * (1 - t) ** 3.2; } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 1.1; this.rev.connect(rg).connect(this.master);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 700; this.lp.Q.value = .6; this.pad = c.createGain(); this.pad.gain.value = 1.25; this.lp.connect(this.pad); this.pad.connect(this.master); this.pad.connect(this.rev);
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0); let p = 0; for (let i = 0; i < nd.length; i++) { p = p * .97 + (Math.random() * 2 - 1) * .12; nd[i] = p; } for (let i = 0; i < 4000; i++) { const k = i / 4000; nd[nd.length - 4000 + i] = nd[nd.length - 4000 + i] * (1 - k) + nd[i] * k; }
    const w = c.createBufferSource(); w.buffer = nb; w.loop = true; w.loopStart = 4000 / c.sampleRate; this.wf = c.createBiquadFilter(); this.wf.type = 'bandpass'; this.wf.frequency.value = 400; this.wf.Q.value = .7; this.wind = c.createGain(); this.wind.gain.value = 0; w.connect(this.wf).connect(this.wind).connect(this.master); this.wind.connect(this.rev); w.start();
    this.sub = c.createGain(); this.sub.gain.value = 0; const sf = c.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 150; for (const f of [36.7, 36.95, 55.1, 73.7]) { const o = c.createOscillator(); o.type = f > 50 ? 'sine' : 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = f > 50 ? .3 : .4; o.connect(g).connect(sf); o.start(); } sf.connect(this.sub).connect(this.master); this.sub.connect(this.rev);
    this.seed(seed); this.toggle(true); this.next = c.currentTime + .1; this.nb = c.currentTime + 5; this.k = 0;
  },
  seed(s) { const r = this.r = RNG(s); this.root = r.pick([43, 45, 46, 48, 50]); this.prog = r.pick([[[0, 7, 14, 16], [-4, 8, 12, 19], [-7, 5, 12, 17], [-2, 5, 10, 17]], [[0, 7, 12, 19], [-3, 9, 12, 16], [-7, 5, 9, 16], [-5, 7, 11, 14]], [[0, 7, 15, 22], [-4, 8, 15, 19], [3, 10, 14, 22], [-2, 10, 14, 17]]]); this.sc = r.pick([[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 7, 9, 11]]); },
  toggle(v = !this.on) { this.on = v; if (this.ctx) { if (v) this.ctx.resume(); this.master.gain.setTargetAtTime(v ? .55 : 0, this.ctx.currentTime, .6); } },
  hz: m => 440 * 2 ** ((m - 69) / 12),
  chord(t) {
    const c = this.ctx, ch = this.prog[this.k++ % this.prog.length], D = 15; for (const [i, n] of ch.entries()) for (const dt of [-5, 6]) {
      const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = i ? 'sawtooth' : 'triangle'; o.frequency.value = this.hz(this.root + n); o.detune.value = dt + this.r() * 3; p.pan.value = (i / 3 - .5) * 1.1 * Math.sign(dt);
      const v = i ? .035 : .1; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 5 + i); g.gain.setValueAtTime(v, t + D - 3); g.gain.linearRampToValueAtTime(0, t + D + 4); o.connect(g).connect(p).connect(this.lp); o.start(t); o.stop(t + D + 4.2);
    } return D;
  },
  bell(t) {
    const c = this.ctx, r = this.r, f = this.hz(this.root + 24 + r.pick(this.sc) + 12 * r.int(3)), o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain(), p = c.createStereoPanner(); m.frequency.value = f * r.pick([2, 3.01, 1.41]); mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.4); m.connect(mg).connect(o.frequency); o.frequency.value = f; p.pan.value = r() * 1.6 - .8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.085 * (.4 + r()), t + .015); g.gain.exponentialRampToValueAtTime(1e-4, t + 4.5); o.connect(g).connect(p); p.connect(this.rev); const dry = c.createGain(); dry.gain.value = .3; p.connect(dry).connect(this.master); o.start(t); m.start(t); o.stop(t + 4.6); m.stop(t + 4.6);
  },
  update(s) { // s: {air, speed, hole, space}
    if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime; while (this.next < t + .5) this.next += this.chord(Math.max(this.next, t + .02)); while (this.nb < t + .3) { this.bell(Math.max(this.nb, t + .02)); this.nb += this.r() < .35 ? .28 : 1.2 + this.r() * (s.hole > .4 ? 8 : 4.5); }
    const S = (p, v) => p.setTargetAtTime(v, t, .8); S(this.wind.gain, s.air * (.12 + .5 * s.speed)); S(this.wf.frequency, 240 + 700 * s.speed + 130 * Math.sin(t * .37) + 90 * Math.sin(t * .83)); S(this.sub.gain, s.hole * .3 + s.space * .03); S(this.lp.frequency, 380 + 900 * (1 - s.hole) * (.55 + .45 * Math.sin(t * .11)));
  }
};
