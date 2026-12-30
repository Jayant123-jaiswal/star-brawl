/* Procedural Web Audio API Sound & Music Engine for Star Brawl */
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuf = null;
      this.muted = false;
      this.musicVol = 0.45;
      this.sfxVol = 0.75;
      this.playing = false;
      this.mode = 'menu'; // 'menu' | 'battle'
      this.stepIdx = 0;
      this.timer = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.buildNoiseBuffer();
      this.startMusic();
    }

    buildNoiseBuffer() {
      const sr = this.ctx.sampleRate;
      const len = sr * 1.5;
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
    }

    setSettings({ muted, musicVol, sfxVol }) {
      if (typeof muted === 'boolean') this.muted = muted;
      if (typeof musicVol === 'number') this.musicVol = Math.max(0, Math.min(1, musicVol));
      if (typeof sfxVol === 'number') this.sfxVol = Math.max(0, Math.min(1, sfxVol));
      this.applyVolumes();
    }

    setMode(mode) {
      this.mode = mode === 'battle' ? 'battle' : 'menu';
    }

    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
      this.musicGain.gain.setTargetAtTime(this.musicVol * 0.35, t, 0.05);
      this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.7, t, 0.03);
    }

    midiToFreq(m) {
      return 440 * Math.pow(2, (m - 69) / 12);
    }

    startMusic() {
      if (this.timer) return;
      // Rich sci-fi synthwave progression: Am - F - C - G
      const bassPattern = [
        45, 45, 45, 48, 41, 41, 41, 45,
        48, 48, 48, 52, 43, 43, 47, 43,
      ];
      const arpNotes = [
        69, 72, 76, 81, 69, 72, 77, 81,
        72, 76, 79, 84, 71, 74, 79, 83,
      ];
      const padChords = [
        [57, 60, 64],
        [53, 57, 60],
        [60, 64, 67],
        [55, 59, 62],
      ];

      this.timer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.musicVol <= 0.01) {
          return;
        }
        const now = this.ctx.currentTime;
        const step = this.stepIdx % 16;
        const battle = this.mode === 'battle';

        // Warm atmospheric pad every 4 steps
        if (step % 4 === 0) {
          const chord = padChords[(step / 4) | 0];
          for (const n of chord) {
            const osc = this.ctx.createOscillator();
            const flt = this.ctx.createBiquadFilter();
            const g = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.value = this.midiToFreq(n);
            flt.type = 'lowpass';
            flt.frequency.value = battle ? 750 : 480;
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(battle ? 0.045 : 0.032, now + 0.14);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
            osc.connect(flt);
            flt.connect(g);
            g.connect(this.musicGain);
            osc.start(now);
            osc.stop(now + 0.88);
          }
        }

        // Driving synth bass
        const bass = this.ctx.createOscillator();
        const bflt = this.ctx.createBiquadFilter();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.value = this.midiToFreq(bassPattern[step]);
        bflt.type = 'lowpass';
        bflt.frequency.setValueAtTime(battle ? 620 : 280, now);
        bflt.frequency.exponentialRampToValueAtTime(140, now + 0.17);
        bg.gain.setValueAtTime(battle ? 0.2 : 0.09, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        bass.connect(bflt);
        bflt.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.19);

        // Sparkling arpeggio
        if (battle || step % 2 === 0) {
          const arp = this.ctx.createOscillator();
          const ag = this.ctx.createGain();
          arp.type = 'triangle';
          arp.frequency.value = this.midiToFreq(arpNotes[step]);
          ag.gain.setValueAtTime(battle ? 0.065 : 0.038, now);
          ag.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          arp.connect(ag);
          ag.connect(this.musicGain);
          arp.start(now);
          arp.stop(now + 0.15);
        }

        // Battle percussion (punchy kick + soft hi-hat)
        if (battle) {
          if (step % 2 === 0) {
            const kick = this.ctx.createOscillator();
            const kg = this.ctx.createGain();
            kick.frequency.setValueAtTime(135, now);
            kick.frequency.exponentialRampToValueAtTime(38, now + 0.12);
            kg.gain.setValueAtTime(0.28, now);
            kg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
            kick.connect(kg);
            kg.connect(this.musicGain);
            kick.start(now);
            kick.stop(now + 0.15);
          }
          if (this.noiseBuf && step % 2 === 1) {
            const hat = this.ctx.createBufferSource();
            hat.buffer = this.noiseBuf;
            const hf = this.ctx.createBiquadFilter();
            hf.type = 'highpass';
            hf.frequency.value = 6500;
            const hg = this.ctx.createGain();
            hg.gain.setValueAtTime(0.045, now);
            hg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            hat.connect(hf);
            hf.connect(hg);
            hg.connect(this.musicGain);
            hat.start(now);
            hat.stop(now + 0.05);
          }
        }

        this.stepIdx++;
      }, 155);
    }

    canSfx() {
      return this.ctx && this.ctx.state === 'running' && !this.muted && this.sfxVol > 0.01;
    }

    playNoise(dur, filterFreq, type, vol, pitchDrop = false) {
      if (!this.canSfx() || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = type;
      flt.frequency.setValueAtTime(filterFreq, now);
      if (pitchDrop) flt.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.2), now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    tone(f1, f2, dur, type, vol) {
      if (!this.canSfx()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, now);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(25, f2), now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    shot(gun, mine = true) {
      if (!this.canSfx()) return;
      const v = mine ? 1 : 0.35;
      if (gun === 'laser') {
        this.tone(920 + Math.random() * 90, 210, 0.095, 'sawtooth', 0.14 * v);
        this.tone(540, 140, 0.08, 'triangle', 0.08 * v);
      } else if (gun === 'spread') {
        this.tone(520, 110, 0.15, 'sawtooth', 0.18 * v);
        this.playNoise(0.14, 2400, 'bandpass', 0.18 * v, true);
      } else if (gun === 'rocket') {
        this.tone(190, 75, 0.22, 'sawtooth', 0.18 * v);
        this.playNoise(0.26, 1600, 'lowpass', 0.22 * v, true);
      }
    }

    rail(mine = true) {
      if (!this.canSfx()) return;
      const v = mine ? 1 : 0.55;
      this.tone(1600, 120, 0.32, 'sawtooth', 0.28 * v);
      this.tone(2400, 420, 0.24, 'sine', 0.2 * v);
      this.playNoise(0.28, 3600, 'bandpass', 0.24 * v, true);
    }

    hit(mine = false) {
      if (!this.canSfx()) return;
      const v = mine ? 0.9 : 0.45;
      this.tone(240, 85, 0.075, 'square', 0.14 * v);
      this.playNoise(0.06, 1800, 'bandpass', 0.12 * v);
    }

    shieldHit() {
      if (!this.canSfx()) return;
      this.tone(1100, 1650, 0.11, 'sine', 0.15);
    }

    boom(big = false) {
      if (!this.canSfx()) return;
      this.tone(big ? 115 : 150, 32, big ? 0.55 : 0.32, 'sine', big ? 0.42 : 0.28);
      this.playNoise(big ? 0.62 : 0.35, big ? 1100 : 1500, 'lowpass', big ? 0.38 : 0.24, true);
    }

    dash() {
      if (!this.canSfx()) return;
      this.playNoise(0.18, 2200, 'bandpass', 0.2, true);
      this.tone(280, 620, 0.12, 'triangle', 0.12);
    }

    pickup(kind) {
      if (!this.canSfx()) return;
      const base = kind === 'heal' ? 520 : kind === 'shield' ? 660 : kind === 'speed' ? 740 : 580;
      this.tone(base, base, 0.08, 'triangle', 0.16);
      setTimeout(() => this.tone(base * 1.25, base * 1.25, 0.09, 'triangle', 0.16), 55);
      setTimeout(() => this.tone(base * 1.5, base * 1.5, 0.15, 'sine', 0.18), 110);
    }

    kill(isMine) {
      if (!this.canSfx()) return;
      if (isMine) {
        this.tone(523, 523, 0.09, 'triangle', 0.22);
        setTimeout(() => this.tone(659, 659, 0.09, 'triangle', 0.22), 70);
        setTimeout(() => this.tone(1046, 1046, 0.22, 'sine', 0.25), 140);
      }
    }

    uiClick() {
      if (!this.canSfx()) return;
      this.tone(720, 480, 0.05, 'triangle', 0.1);
    }

    joinChime() {
      if (!this.canSfx()) return;
      this.tone(440, 440, 0.08, 'sine', 0.16);
      setTimeout(() => this.tone(660, 660, 0.14, 'sine', 0.18), 80);
    }

    countdown(go = false) {
      if (!this.canSfx()) return;
      if (go) this.tone(880, 1175, 0.25, 'triangle', 0.24);
      else this.tone(440, 440, 0.11, 'sine', 0.18);
    }

    victory() {
      if (!this.canSfx()) return;
      [523, 659, 784, 1046].forEach((f, idx) => {
        setTimeout(() => this.tone(f, f, idx === 3 ? 0.42 : 0.14, 'triangle', 0.22), idx * 105);
      });
    }
  }

  window.sound = new SoundEngine();
})();
