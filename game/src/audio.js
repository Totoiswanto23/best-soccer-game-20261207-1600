// Synthesised sound only (WebAudio, no audio files): a kick thump, a pass tick, the
// referee's whistle, the crowd's cheer and a UI click. The context is created on the
// first user gesture; everything is a no-op while muted or before that.

export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      const length = Math.floor(context.sampleRate * 1.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  /** Resume a suspended context (browsers start it suspended until a gesture). */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freqFrom, freqTo, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t0 + seconds);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, filterFreq, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted || !noiseBuffer) return;
    const t0 = ctx.currentTime + when;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainValue, t0 + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
    source.stop(t0 + seconds + 0.05);
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    /** A boot to the ball: pitch drops with the power (0..1). */
    kick(power = 0.5) { tone(190 + 120 * power, 55, 0.12, 'sine', 0.5); noise(0.06, 900, 0.12); },
    /** A short pass tick. */
    pass() { tone(320, 180, 0.06, 'triangle', 0.22); },
    /** The keeper's glove: a dull thud. */
    save() { tone(140, 60, 0.14, 'sine', 0.5); noise(0.1, 500, 0.2); },
    /** The post's metallic ping. */
    post() { tone(1180, 900, 0.18, 'square', 0.12); },
    click() { tone(660, 520, 0.05, 'triangle', 0.16); },
    /** One blast (kickoff) or three long blasts (full time). */
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i += 1) {
        tone(2350, 2150, 0.28, 'square', 0.1, i * 0.38);
        tone(2450, 2250, 0.28, 'square', 0.06, i * 0.38);
      }
    },
    /** The crowd swells, holds, then fades. */
    cheer() { noise(2.2, 750, 0.5); noise(1.6, 1400, 0.22, 0.15); },
  };
}
