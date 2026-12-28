// All sound is made here, nothing is loaded. It starts with the first key or tap and stops with the switch or when the game pauses.
export function makeSound() {
  let ac, out, music, eng, on = true, beat = 0, next = 0, timer = 0, fast = 1, want = false;
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + a + d); };
  function tone(f, t, d, v, type = 'square', to = 0, dest = out) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); env(g, t, .004, d, v); o.connect(g).connect(dest); o.start(t); o.stop(t + d + .05); }
  let hiss; function noise(t, d, v, f, to = f, dest = out) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; s.loop = true; b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d); env(g, t, .004, d, v); s.connect(b).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + d + .05); }
  function wake() {
    if (!ac) {
      const K = window.AudioContext || window.webkitAudioContext; if (!K) return; ac = new K(); out = ac.createGain(); out.gain.value = on ? .5 : 0; const lim = ac.createDynamicsCompressor(); out.connect(lim).connect(ac.destination);
      hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      music = ac.createGain(); music.gain.value = .5; music.connect(out);
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), s = ac.createBufferSource(), sf = ac.createBiquadFilter(), sg = ac.createGain();
      o.type = 'square'; o2.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(out); s.buffer = hiss; s.loop = true; sf.type = 'bandpass'; sf.frequency.value = 1500; sg.gain.value = 0; s.connect(sf).connect(sg).connect(out); o.start(); o2.start(); s.start(); eng = { o, o2, f, g, sg, sf };
    }
    if (ac.state !== 'running') ac.resume();
  }
  // four bars, D minor, 150 beats a minute, written for this game
  const BASS = [38, 38, 34, 36], LEAD = [62, 65, 69, 72, 69, 65, 74, 72, 62, 65, 69, 76, 74, 72, 69, 65, 58, 62, 65, 70, 74, 70, 65, 62, 60, 64, 67, 72, 76, 72, 79, 76];
  function plan() { if (!ac || !want) return; const st = 60 / 150 / 4 / fast; while (next < ac.currentTime + .15) { const s = beat % 64, bar = s >> 4, q = s & 15; if (next < ac.currentTime) next = ac.currentTime + .02;
    if (q % 2 === 0) tone(hz(BASS[bar] + (q % 8 === 6 ? 12 : 0)), next, .11, .2, 'triangle', 0, music); if (s % 2 === 0) tone(hz(LEAD[s >> 1]), next, .09, .055, 'square', 0, music); if (q % 8 === 0) tone(130, next, .1, .3, 'sine', 42, music); if (q % 8 === 4) noise(next, .09, .16, 1800, 1200, music); if (q % 4 === 2) noise(next, .03, .09, 7000, 7000, music); next += st; beat++; } }
  const FX = {
    pick: t => { [72, 76, 79, 84].forEach((n, i) => tone(hz(n), t + i * .045, .07, .13)); }, hop: t => tone(260, t, .07, .1, 'square', 480), boost: t => { noise(t, .5, .4, 500, 3600); tone(180, t, .4, .12, 'sawtooth', 900); },
    charge1: t => tone(880, t, .09, .12), charge2: t => { tone(1175, t, .07, .13); tone(1568, t + .06, .12, .13); }, hit: t => { noise(t, .35, .5, 900, 200); tone(520, t, .6, .16, 'square', 90); }, wall: t => { noise(t, .12, .4, 400, 160); tone(110, t, .12, .2, 'square', 60); }, bump: t => tone(170, t, .08, .16, 'square', 90),
    fire: t => { tone(1400, t, .3, .13, 'square', 260); noise(t, .2, .2, 3000, 900); }, count: t => tone(hz(69), t, .2, .2), go: t => { tone(hz(81), t, .5, .2); tone(hz(76), t, .5, .1); }, lap: t => [76, 81].forEach((n, i) => tone(hz(n), t + i * .1, .14, .14)), last: t => [76, 76, 81, 88].forEach((n, i) => tone(hz(n), t + i * .09, .12, .14)), finish: t => [69, 74, 78, 81, 86].forEach((n, i) => tone(hz(n), t + i * .11, i === 4 ? .6 : .13, .15)),
  };
  return { wake, get on() { return on; }, set(v) { on = v; if (out) out.gain.setTargetAtTime(v ? .5 : 0, ac.currentTime, .01); },
    play(n) { if (ac && on && ac.state === 'running') FX[n]?.(ac.currentTime + .002); },
    music(v, speed = 1) { fast = speed; if (v === want) return; want = v; if (v) { beat = 0; next = 0; clearInterval(timer); timer = setInterval(plan, 40); } else clearInterval(timer); },
    engine(v, gas, drift) { if (!eng) return; const t = ac.currentTime, a = Math.abs(v); eng.o.frequency.setTargetAtTime(46 + a * 5.2, t, .04); eng.o2.frequency.setTargetAtTime(92.6 + a * 10.5, t, .04); eng.f.frequency.setTargetAtTime(260 + a * 34 + (gas ? 240 : 0), t, .05); eng.g.gain.setTargetAtTime(v === null ? 0 : .035 + (gas ? .03 : 0), t, .05); eng.sg.gain.setTargetAtTime(drift ? .1 : 0, t, .04); },
    sleep() { if (ac && ac.state === 'running') ac.suspend(); }, get state() { return ac ? ac.state : 'none'; } };
}
