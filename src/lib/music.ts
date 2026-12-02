/**
 * Background music, made live with the Web Audio API: a slow, warm synthwave loop (pads, a soft bass and a
 * delayed arpeggio over a four-chord progression in A minor). Nothing is downloaded, so there's no licence
 * to worry about. Volume is low by design; the player in the sidebar (src/lib/player.ts) starts and stops it.
 */
const BPM = 84;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

// Two bars per chord. MIDI notes: pad voicing, bass root, arpeggio tones.
const CHORDS: { pad: number[]; bass: number; arp: number[] }[] = [
  { pad: [57, 60, 64, 67, 71], bass: 45, arp: [69, 72, 76, 79, 76, 72] }, // Am9
  { pad: [53, 57, 60, 64, 67], bass: 41, arp: [65, 69, 72, 76, 72, 69] }, // Fmaj9
  { pad: [48, 55, 59, 62, 64], bass: 48, arp: [67, 71, 74, 79, 74, 71] }, // Cmaj9
  { pad: [55, 59, 62, 64, 69], bass: 43, arp: [67, 71, 74, 76, 74, 71] }, // G6/9
];

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private padBus: AudioNode | null = null;
  private arpBus: AudioNode | null = null;
  private timer: number | null = null;
  private nextBar = 0;
  private bar = 0;
  playing = false;
  /** 0 to 1, set from the player's volume slider. */
  volume = 1;

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (!this.ctx || !this.master || !this.playing) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0.5 * this.volume, t + 0.15);
  }

  private build() {
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);

    // A soft room: a convolver fed with decaying noise.
    const verb = ctx.createConvolver();
    const len = ctx.sampleRate * 3.2;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    verb.buffer = ir;
    const verbGain = ctx.createGain();
    verbGain.gain.value = 0.55;
    verb.connect(verbGain).connect(master);

    // Pads: warm, filtered, breathing slowly.
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 900;
    padFilter.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    const lfoAmt = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoAmt.gain.value = 380;
    lfo.connect(lfoAmt).connect(padFilter.frequency);
    lfo.start();
    padFilter.connect(master);
    padFilter.connect(verb);

    // Arpeggio: a dotted-eighth echo, darker and quieter.
    const arpFilter = ctx.createBiquadFilter();
    arpFilter.type = 'lowpass';
    arpFilter.frequency.value = 2400;
    const delay = ctx.createDelay(2);
    delay.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    arpFilter.connect(master);
    arpFilter.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(verb);
    delay.connect(master);

    this.ctx = ctx;
    this.master = master;
    this.padBus = padFilter;
    this.arpBus = arpFilter;
  }

  private voice(type: OscillatorType, freq: number, t: number, dur: number, peak: number, attack: number, release: number, dest: AudioNode, detune = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, dur - release));
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private scheduleBar(t: number) {
    const chord = CHORDS[Math.floor(this.bar / 2) % CHORDS.length];
    const first = this.bar % 2 === 0;
    if (first) {
      for (const n of chord.pad)
        for (const d of [-7, 7]) this.voice('sawtooth', hz(n), t, BAR * 2, 0.018, 1.6, 2.2, this.padBus!, d);
    }
    // Bass on beats 1 and 3.
    for (const b of [0, 2]) this.voice('triangle', hz(chord.bass), t + b * BEAT, BEAT * 1.6, 0.12, 0.02, 0.5, this.master!);
    // Arpeggio in eighths, with the odd rest so it breathes.
    for (let i = 0; i < 8; i++) {
      if (Math.random() < 0.18) continue;
      const note = chord.arp[(i + (first ? 0 : 3)) % chord.arp.length];
      this.voice('triangle', hz(note), t + i * (BEAT / 2), BEAT * 0.45, 0.045, 0.01, 0.2, this.arpBus!);
    }
    this.bar++;
  }

  private tick = () => {
    const ctx = this.ctx!;
    while (this.nextBar < ctx.currentTime + 0.6) {
      this.scheduleBar(this.nextBar);
      this.nextBar += BAR;
    }
  };

  async start() {
    if (this.playing) return;
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    await ctx.resume();
    this.playing = true;
    this.nextBar = ctx.currentTime + 0.1;
    this.tick();
    this.timer = window.setInterval(this.tick, 200);
    this.master!.gain.cancelScheduledValues(ctx.currentTime);
    this.master!.gain.setValueAtTime(this.master!.gain.value, ctx.currentTime);
    this.master!.gain.linearRampToValueAtTime(0.5 * this.volume, ctx.currentTime + 2.5);
  }

  stop() {
    if (!this.playing || !this.ctx) return;
    this.playing = false;
    const ctx = this.ctx;
    this.master!.gain.cancelScheduledValues(ctx.currentTime);
    this.master!.gain.setValueAtTime(this.master!.gain.value, ctx.currentTime);
    this.master!.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
    if (this.timer) window.clearInterval(this.timer);
    this.timer = null;
    window.setTimeout(() => {
      if (!this.playing) void ctx.suspend();
    }, 900);
  }
}

export const music = new Music();

const KEY = 'sidesave-music';
export const musicWanted = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};
export const setMusicWanted = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* private mode */
  }
};
