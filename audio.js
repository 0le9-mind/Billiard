/* Звуковий рушій на Web Audio API: ефекти + генеративна лаунж-мелодія. Жодних аудіофайлів. */
(function () {
  const B = (window.B = window.B || {});
  let ctx = null, master, sfxBus, musicBus, reverb, noiseBuf;
  let musicTimer = null, nextTime = 0, step = 0, started = false;

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);

    // шум
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // простий реверб із згенерованого імпульсу
    reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    reverb.connect(wet); wet.connect(musicBus);
    return true;
  }

  const S = () => B.store.get();
  const noise = (t, dur, type, freq, q, gain, dest) => {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  };
  const tone = (t, freq, dur, type, gain, dest, slideTo) => {
    const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxBus); o.start(t); o.stop(t + dur + 0.03);
  };
  const ok = () => ctx && S().sfx && ctx.state !== 'closed';

  const A = (B.audio = {
    unlock() {
      if (!init()) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (!started) { started = true; A.applyMusic(); }
    },
    cue(p) { // p: 0..1
      if (!ok()) return; const t = ctx.currentTime, v = 0.25 + p * 0.75;
      noise(t, 0.05 + p * 0.04, 'bandpass', 1500 + p * 1800, 1.2, 0.9 * v);
      tone(t, 170 + p * 60, 0.09, 'sine', 0.6 * v, sfxBus, 90);
      tone(t, 2600, 0.03, 'triangle', 0.25 * v);
    },
    ball(v) { // v: 0..1 сила зіткнення
      if (!ok()) return; v = Math.min(1, Math.max(0.05, v)); const t = ctx.currentTime;
      const f = 2300 + Math.random() * 300;
      tone(t, f, 0.05 + v * 0.04, 'sine', 0.55 * v);
      tone(t, f * 1.52, 0.035, 'sine', 0.3 * v);
      tone(t, f * 2.4, 0.02, 'triangle', 0.15 * v);
      noise(t, 0.015, 'highpass', 4000, 1, 0.35 * v);
    },
    cushion(v) {
      if (!ok()) return; v = Math.min(1, Math.max(0.05, v)); const t = ctx.currentTime;
      noise(t, 0.09, 'lowpass', 380, 0.8, 0.7 * v);
      tone(t, 150, 0.11, 'sine', 0.5 * v, sfxBus, 95);
    },
    pocket() {
      if (!ok()) return; const t = ctx.currentTime;
      tone(t, 130, 0.16, 'sine', 0.6, sfxBus, 70);
      noise(t + 0.02, 0.12, 'lowpass', 500, 1, 0.5);
      for (let i = 0; i < 4; i++) tone(t + 0.12 + i * 0.07, 900 - i * 120, 0.05, 'triangle', 0.14 - i * 0.025);
      noise(t + 0.15, 0.35, 'bandpass', 700, 2, 0.12);
    },
    click() { if (!ok()) return; tone(ctx.currentTime, 1200, 0.04, 'triangle', 0.18); },
    foul() { if (!ok()) return; const t = ctx.currentTime; tone(t, 220, 0.18, 'sawtooth', 0.15); tone(t + 0.14, 165, 0.25, 'sawtooth', 0.15); },
    win() {
      if (!ok()) return; const t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(t + i * 0.11, f, 0.5, 'triangle', 0.28); tone(t + i * 0.11, f * 2, 0.35, 'sine', 0.1);
      });
    },
    lose() {
      if (!ok()) return; const t = ctx.currentTime;
      [440, 392, 349.23, 293.66].forEach((f, i) => tone(t + i * 0.22, f, 0.5, 'triangle', 0.22));
    },
    buy() {
      if (!ok()) return; const t = ctx.currentTime;
      tone(t, 1318.5, 0.18, 'sine', 0.3); tone(t + 0.09, 1975.5, 0.5, 'sine', 0.3);
      noise(t, 0.05, 'highpass', 6000, 1, 0.2);
    },

    /* ---------- Музика ---------- */
    applyMusic() {
      if (!ctx) return;
      const on = S().music;
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, on ? 1.2 : 0.2);
      if (on && !musicTimer) { nextTime = ctx.currentTime + 0.2; musicTimer = setInterval(schedule, 250); }
      if (!on && musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },
    pause(p) { // при згортанні додатка
      if (!ctx) return;
      if (p) ctx.suspend(); else if (started) ctx.resume();
    }
  });

  /* Лаунж: Cmaj9 – Am9 – Dm9 – G13, 68 BPM, м'яке електропіано + повільна мелодія */
  const BEAT = 60 / 68;
  const CHORDS = [
    { root: 48, notes: [52, 55, 59, 62] },       // Cmaj9 (C3 + E G B D)
    { root: 45, notes: [48, 52, 55, 59] },       // Am9
    { root: 50, notes: [53, 57, 60, 64] },       // Dm9
    { root: 43, notes: [53, 57, 59, 64] }        // G13
  ];
  const SCALE = [0, 2, 4, 7, 9];                  // пентатоніка C
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let melPos = 7, rng = 12345;
  const rnd = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);

  function epiano(t, midi, dur, gain, dest) {
    const f = mtof(midi);
    [[1, 'sine', 1], [2, 'sine', 0.22], [4, 'sine', 0.06]].forEach(([m, type, a]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * m;
      o.detune.value = (rnd() - 0.5) * 6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * a, t + 0.012);
      g.gain.exponentialRampToValueAtTime(gain * a * 0.4, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function pad(t, midi, dur, gain) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(musicBus); g.connect(reverb); o.start(t); o.stop(t + dur + 0.05);
  }

  function bar(t, chord) {
    const dry = musicBus;
    const send = ctx.createGain(); send.gain.value = 1; send.connect(dry); send.connect(reverb);
    // бас
    epiano(t, chord.root - 12, BEAT * 3.6, 0.22, send);
    epiano(t + BEAT * 2.5, chord.root - 12 + 7, BEAT * 1.3, 0.1, send);
    // арпеджіо акорду
    const order = [0, 1, 2, 3, 2, 1, 2, 3];
    order.forEach((n, i) => {
      if (i % 2 === 0 || rnd() > 0.45) epiano(t + i * BEAT * 0.5 + (rnd() - 0.5) * 0.015, chord.notes[n], BEAT * 1.6, 0.075, send);
    });
    pad(t, chord.notes[1], BEAT * 4.2, 0.05);
    pad(t, chord.notes[3], BEAT * 4.2, 0.035);
    // мелодія — повільний випадковий рух по пентатоніці
    let b = 0;
    while (b < 4) {
      if (rnd() < 0.62) {
        melPos = Math.max(3, Math.min(13, melPos + Math.round((rnd() - 0.5) * 4)));
        const deg = melPos, midi = 60 + 12 * Math.floor(deg / 5) + SCALE[deg % 5] - 12 + 12;
        const len = rnd() < 0.4 ? 2 : 1;
        epiano(t + b * BEAT, midi, BEAT * (len * 1.6 + 0.8), 0.11, send);
        b += len;
      } else b += 1;
    }
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running') { if (ctx) nextTime = Math.max(nextTime, ctx.currentTime); return; }
    while (nextTime < ctx.currentTime + 1.5) {
      bar(nextTime, CHORDS[step % 4]);
      nextTime += BEAT * 4; step++;
    }
  }

  document.addEventListener('visibilitychange', () => A.pause(document.hidden));
})();
