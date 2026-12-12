// audio.js — procedural WebAudio chimes: no sound files, no network.
// A tiny pentatonic synth voices footsteps, pickups, gates and fanfares.

const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class PrismAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.stepCount = 0;
  }

  /** Create/resume the context; must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** One bell-like tone with a soft decay. */
  tone(freq, { at = 0, dur = 0.22, gain = 0.12, type = 'sine' } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** Footsteps climb the scale gently, then wrap — walking sounds musical. */
  step() {
    const note = SCALE[this.stepCount++ % SCALE.length];
    this.tone(note / 2, { dur: 0.12, gain: 0.045, type: 'triangle' });
  }
  bump() { this.tone(130, { dur: 0.1, gain: 0.06, type: 'triangle' }); }
  shard() { this.tone(1567.98, { dur: 0.3, gain: 0.1 }); this.tone(2093, { at: 0.06, dur: 0.34, gain: 0.07 }); }
  key() { [880, 1108.73, 1318.51].forEach((f, i) => this.tone(f, { at: i * 0.07, dur: 0.3, gain: 0.1 })); }
  gate() {
    this.tone(196, { dur: 0.5, gain: 0.14, type: 'sawtooth' });
    this.tone(392, { at: 0.12, dur: 0.45, gain: 0.09, type: 'triangle' });
    this.tone(783.99, { at: 0.3, dur: 0.4, gain: 0.09 });
  }
  dash() { this.tone(659.25, { dur: 0.18, gain: 0.08, type: 'triangle' }); this.tone(1318.51, { at: 0.05, dur: 0.2, gain: 0.06 }); }
  pulse() { [523.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, { at: i * 0.09, dur: 0.5, gain: 0.07 })); }
  caught() { [392, 311.13, 233.08].forEach((f, i) => this.tone(f, { at: i * 0.13, dur: 0.34, gain: 0.13, type: 'triangle' })); }
  heart() { this.tone(1046.5, { dur: 0.3, gain: 0.1 }); this.tone(1567.98, { at: 0.09, dur: 0.36, gain: 0.08 }); }
  depthWin() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, { at: i * 0.11, dur: 0.5, gain: 0.11 })); }
  campaignWin() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => this.tone(f, { at: i * 0.13, dur: 0.7, gain: 0.11 }));
    this.tone(261.63, { at: 0.65, dur: 1.1, gain: 0.08, type: 'triangle' });
  }
  gameOver() { [440, 349.23, 261.63, 196].forEach((f, i) => this.tone(f, { at: i * 0.18, dur: 0.5, gain: 0.11, type: 'triangle' })); }
}
