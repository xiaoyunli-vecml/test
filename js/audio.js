/**
 * Tiny Web Audio synth for game sounds — no audio files needed.
 * AudioContext is created lazily on the first user gesture.
 */

const STORAGE_KEY = 'coconut-tide:sound';

export class Sound {
  constructor() {
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* storage unavailable — keep the default */
    }
    this.enabled = stored !== 'off';
    this.ctx = null;
  }

  /** Create / resume the audio context. Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    if (this.enabled) {
      this.unlock();
      this.play('rotate');
    }
    return this.enabled;
  }

  tone(freq, duration, { type = 'sine', gain = 0.05, delay = 0, slideTo = null } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  play(name) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    switch (name) {
      case 'move':
        this.tone(420, 0.04, { type: 'triangle', gain: 0.02 });
        break;
      case 'rotate':
        this.tone(560, 0.05, { type: 'triangle', gain: 0.03 });
        break;
      case 'lock':
        this.tone(180, 0.07, { type: 'sine', gain: 0.045 });
        break;
      case 'harddrop':
        this.tone(240, 0.12, { type: 'sine', gain: 0.05, slideTo: 90 });
        break;
      case 'hold':
        this.tone(500, 0.06, { type: 'sine', gain: 0.03 });
        break;
      case 'clear':
        [523.25, 659.25, 783.99].forEach((f, i) =>
          this.tone(f, 0.16, { type: 'sine', gain: 0.05, delay: i * 0.05 })
        );
        break;
      case 'tetris':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone(f, 0.2, { type: 'triangle', gain: 0.06, delay: i * 0.05 })
        );
        break;
      case 'levelup':
        [659.25, 783.99, 987.77].forEach((f, i) =>
          this.tone(f, 0.18, { type: 'sine', gain: 0.05, delay: i * 0.07 })
        );
        break;
      case 'start':
        [392, 523.25, 659.25].forEach((f, i) =>
          this.tone(f, 0.14, { type: 'triangle', gain: 0.05, delay: i * 0.06 })
        );
        break;
      case 'gameover':
        [392, 329.63, 261.63, 196].forEach((f, i) =>
          this.tone(f, 0.24, { type: 'sine', gain: 0.05, delay: i * 0.11 })
        );
        break;
      default:
        break;
    }
  }
}
