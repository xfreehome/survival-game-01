// Sound, synthesised with WebAudio only — no audio files, no network. Every
// effect is a short oscillator or filtered-noise burst; the ambience is a
// quiet loop of filtered noise and slow waves. Created lazily on the first
// user gesture, so a silent screenshot run never touches audio.

export function createAudio() {
  let context = null;
  let muted = false;
  let ambience = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(now);
  }

  /** A wolf howl: a sine that rises, holds, and falls away. */
  function howl() {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(620, now + 0.5);
    osc.frequency.linearRampToValueAtTime(540, now + 1.1);
    osc.frequency.linearRampToValueAtTime(300, now + 1.6);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.12, now + 0.3);
    amp.gain.linearRampToValueAtTime(0.0001, now + 1.7);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.8);
  }

  function jingle(notes) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    notes.forEach((freq, index) => {
      window.setTimeout(() => tone(freq, 0.22, 'triangle', 0.14), index * 160);
    });
  }

  const sounds = {
    chop() { noise(0.09, 0.25, 900); tone(180, 0.08, 'square', 0.08, 90); },
    pickup() { tone(520, 0.12, 'sine', 0.14, 780); },
    build() { tone(220, 0.1, 'square', 0.1); window.setTimeout(() => tone(330, 0.12, 'square', 0.1), 90); },
    fail() { tone(140, 0.18, 'sawtooth', 0.08, 90); },
    swing() { noise(0.12, 0.12, 2400); },
    hit() { tone(200, 0.15, 'sawtooth', 0.12, 70); noise(0.08, 0.15, 700); },
    hurt() { tone(300, 0.25, 'sawtooth', 0.14, 120); },
    wolfDown() { tone(420, 0.12, 'triangle', 0.12, 180); },
    eat() { tone(440, 0.09, 'sine', 0.12, 660); window.setTimeout(() => tone(660, 0.09, 'sine', 0.1, 880), 90); },
    torch() { noise(0.25, 0.1, 1800); tone(880, 0.2, 'sine', 0.06, 1320); },
    howl() { howl(); },
    dawn() { tone(523, 0.2, 'triangle', 0.1); window.setTimeout(() => tone(659, 0.2, 'triangle', 0.1), 140); window.setTimeout(() => tone(784, 0.3, 'triangle', 0.1), 280); },
    win() { jingle([523, 659, 784, 1047, 784, 1047]); },
    lose() { jingle([392, 330, 262, 196]); },
  };

  function startAmbience() {
    const ctx = ensure();
    if (ctx === null || ambience !== null) return;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const amp = ctx.createGain();
    amp.gain.value = 0.035;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start();
    ambience = { source, amp };
  }

  return {
    /** Call from a user gesture so the browser allows audio. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
      startAmbience();
    },
    play(name) {
      if (sounds[name]) sounds[name]();
    },
    toggleMute() {
      muted = !muted;
      if (ambience !== null) ambience.amp.gain.value = muted ? 0 : 0.035;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
