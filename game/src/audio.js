// Original WebAudio synthesised sound: the hush of a stone on the pebbled ice, the swish of the
// brushes, the knock of granite on granite, the side boards, the scoring chime and a short three
// note flourish for the champion. Everything is built from oscillators and filtered noise at run
// time, so no audio file ships with the game and nothing is fetched.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let slide = null;
  let sweep = null;
  let muted = false;

  function ensure() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      const seconds = 2;
      noise = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function noiseSource() {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    return src;
  }

  function makeLoop(filterType, frequency, q) {
    const ctxNow = ensure();
    if (!ctxNow) return null;
    const src = noiseSource();
    const filter = ctxNow.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctxNow.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start();
    return { src, filter, gain };
  }

  function ensureLoops() {
    if (!ensure()) return;
    if (!slide) slide = makeLoop('lowpass', 320, 0.7);
    if (!sweep) sweep = makeLoop('bandpass', 1500, 0.9);
  }

  function setSlide(active, speed) {
    if (!ctx || !slide) return;
    const now = ctx.currentTime;
    const level = active && !muted ? 0.05 + 0.05 * Math.min(1, speed / 3.5) : 0;
    slide.gain.gain.setTargetAtTime(level, now, 0.08);
    slide.filter.frequency.setTargetAtTime(220 + 90 * Math.min(3, speed), now, 0.1);
  }

  function setSweep(active) {
    if (!ctx || !sweep) return;
    const now = ctx.currentTime;
    const level = active && !muted ? 0.09 : 0;
    sweep.gain.gain.setTargetAtTime(level, now, 0.03);
    if (active) sweep.filter.frequency.setTargetAtTime(1300 + Math.random() * 700, now, 0.03);
  }

  function burst(frequency, duration, level, type = 'sine') {
    const ctxNow = ensure();
    if (!ctxNow || muted) return;
    const osc = ctxNow.createOscillator();
    const gain = ctxNow.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctxNow.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * 0.55), ctxNow.currentTime + duration);
    gain.gain.setValueAtTime(level, ctxNow.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctxNow.currentTime + duration);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(ctxNow.currentTime + duration + 0.02);
  }

  function clack(power) {
    const ctxNow = ensure();
    if (!ctxNow || muted) return;
    const level = Math.min(0.5, 0.12 + power * 0.06);
    burst(620 + Math.random() * 120, 0.09, level, 'triangle');
    burst(1500 + Math.random() * 300, 0.045, level * 0.5, 'square');
    if (!noise) return;
    const src = noiseSource();
    const filter = ctxNow.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2200;
    const gain = ctxNow.createGain();
    gain.gain.setValueAtTime(level * 0.6, ctxNow.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctxNow.currentTime + 0.06);
    src.connect(filter).connect(gain).connect(master);
    src.start();
    src.stop(ctxNow.currentTime + 0.08);
  }

  function board(power) {
    burst(120, 0.16, Math.min(0.35, 0.1 + power * 0.05), 'sine');
  }

  function release() {
    const ctxNow = ensure();
    if (!ctxNow || muted || !noise) return;
    const src = noiseSource();
    const filter = ctxNow.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, ctxNow.currentTime);
    filter.frequency.exponentialRampToValueAtTime(200, ctxNow.currentTime + 0.25);
    const gain = ctxNow.createGain();
    gain.gain.setValueAtTime(0.12, ctxNow.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctxNow.currentTime + 0.28);
    src.connect(filter).connect(gain).connect(master);
    src.start();
    src.stop(ctxNow.currentTime + 0.3);
  }

  function chime(high = false) {
    const notes = high ? [784, 988, 1175, 1568] : [880, 1320];
    notes.forEach((freq, index) => {
      const ctxNow = ensure();
      if (!ctxNow || muted) return;
      const start = ctxNow.currentTime + index * 0.09;
      const osc = ctxNow.createOscillator();
      const gain = ctxNow.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }

  function click() {
    burst(520, 0.05, 0.08, 'triangle');
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      if (slide) slide.gain.gain.value = 0;
      if (sweep) sweep.gain.gain.value = 0;
    }
    return muted;
  }

  return {
    unlock() {
      ensureLoops();
    },
    setSlide,
    setSweep,
    clack,
    board,
    release,
    chime,
    click,
    toggleMute,
    isMuted: () => muted,
  };
}
