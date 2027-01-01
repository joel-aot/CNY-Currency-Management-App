(function (global) {
  'use strict';

  class ChipAudio {
    constructor() {
      this.ctx = null;
      this.sfxEnabled = true;
      this.musicEnabled = false;
      this._musicTimer = null;
    }

    _ensureCtx() {
      if (!this.ctx && (global.AudioContext || global.webkitAudioContext)) {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        this.ctx = new Ctx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    playChipClick(pitchScale = 1) {
      if (navigator.vibrate) navigator.vibrate(14);
      if (!this.sfxEnabled) return;
      this._ensureCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450 * pitchScale, now);
      osc.frequency.exponentialRampToValueAtTime(420 * pitchScale, now + 0.045);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    setMusicEnabled(enabled) {
      this.musicEnabled = Boolean(enabled);
      clearInterval(this._musicTimer);
      if (!this.musicEnabled) return;

      const notes = [523.25, 659.25, 783.99, 659.25];
      let idx = 0;
      this._musicTimer = setInterval(() => {
        if (!this.sfxEnabled) return;
        this._ensureCtx();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[idx % notes.length], now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
        idx += 1;
      }, 420);
    }
  }

  global.ChipAudio = ChipAudio;
})(window);
