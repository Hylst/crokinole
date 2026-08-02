// Moteur audio procédural — Crokinole
// Créé par Hylst - Geoffroy
// Musique d'ambiance + effets sonores générés via Web Audio API

type SfxType = 'flick' | 'hit' | 'rimHit' | 'settle' | 'score' | 'twenty' | 'click' | 'ui' | 'win';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicPlaying = false;
  private musicEnabled = true;
  private sfxEnabled = true;
  private reverb: ConvolverNode | null = null;

  private ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.35;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      // Réverbération simple
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this.makeImpulse(1.8, 2.4);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.25;
      this.reverb.connect(reverbGain);
      reverbGain.connect(this.masterGain);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx!;
  }

  private makeImpulse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const length = rate * duration;
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  setMusicEnabled(on: boolean) {
    this.musicEnabled = on;
    if (on) this.startMusic();
    else this.stopMusic();
  }

  setSfxEnabled(on: boolean) {
    this.sfxEnabled = on;
  }

  resume() {
    this.ensure();
  }

  // ===== MUSIQUE D'AMBIANCE =====
  // Progression d'accords douce et chaleureuse, type "salon de bois"
  private chordIndex = 0;
  private readonly chords = [
    [146.83, 220.0, 277.18],   // Ré mineur
    [174.61, 261.63, 349.23],  // Fa majeur
    [130.81, 196.0, 261.63],   // Do majeur
    [110.0, 164.81, 220.0],    // La mineur
  ];

  startMusic() {
    if (!this.musicEnabled) return;
    const ctx = this.ensure();
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this.chordIndex = 0;

    const playChord = () => {
      if (!this.musicPlaying || !this.musicEnabled) return;
      const chord = this.chords[this.chordIndex % this.chords.length];
      const now = ctx.currentTime;
      const dur = 4.2;

      // Pad chaleureux (plusieurs oscillateurs)
      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = 'triangle';
        osc2.type = 'sine';
        osc.frequency.value = freq;
        osc2.frequency.value = freq * 2.001;

        filter.type = 'lowpass';
        filter.frequency.value = 900;
        filter.Q.value = 0.6;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.16 / (i + 1), now + 1.4);
        gain.gain.linearRampToValueAtTime(0.0001, now + dur);

        osc.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain!);
        if (this.reverb) gain.connect(this.reverb);

        osc.start(now);
        osc2.start(now);
        osc.stop(now + dur);
        osc2.stop(now + dur);
      });

      // Note de basse
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.value = chord[0] / 2;
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.22, now + 0.8);
      bassGain.gain.linearRampToValueAtTime(0.0001, now + dur);
      bass.connect(bassGain);
      bassGain.connect(this.musicGain!);
      bass.start(now);
      bass.stop(now + dur);

      // Petite mélodie cristalline occasionnelle
      if (Math.random() < 0.6) {
        const melNote = chord[Math.floor(Math.random() * chord.length)] * 2;
        const mel = ctx.createOscillator();
        const melGain = ctx.createGain();
        const melT = now + 1 + Math.random() * 2;
        mel.type = 'sine';
        mel.frequency.value = melNote;
        melGain.gain.setValueAtTime(0.0001, melT);
        melGain.gain.linearRampToValueAtTime(0.08, melT + 0.05);
        melGain.gain.exponentialRampToValueAtTime(0.0001, melT + 1.2);
        mel.connect(melGain);
        melGain.connect(this.musicGain!);
        if (this.reverb) melGain.connect(this.reverb);
        mel.start(melT);
        mel.stop(melT + 1.3);
      }

      this.chordIndex++;
      this.musicTimer = window.setTimeout(playChord, 3800);
    };

    playChord();
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  // ===== EFFETS SONORES =====
  play(type: SfxType, intensity = 1) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensure();
    const now = ctx.currentTime;
    const out = this.sfxGain!;

    switch (type) {
      case 'flick': {
        // Souffle + "tock" boisé du palet lancé
        const noise = ctx.createBufferSource();
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.16, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;
        const nf = ctx.createBiquadFilter();
        nf.type = 'bandpass';
        nf.frequency.value = 700 + intensity * 400;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.22 * intensity, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        noise.connect(nf); nf.connect(ng); ng.connect(out);
        noise.start(now);

        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.12);
        og.gain.setValueAtTime(0.3 * intensity, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(og); og.connect(out);
        osc.start(now); osc.stop(now + 0.2);
        break;
      }
      case 'hit': {
        // Choc bois contre bois — clac sec
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1800;
        osc.type = 'triangle';
        const base = 380 + Math.random() * 220;
        osc.frequency.setValueAtTime(base * (0.7 + intensity * 0.5), now);
        osc.frequency.exponentialRampToValueAtTime(base * 0.5, now + 0.08);
        og.gain.setValueAtTime(0.28 * Math.min(1.4, intensity), now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(f); f.connect(og); og.connect(out);
        if (this.reverb) og.connect(this.reverb);
        osc.start(now); osc.stop(now + 0.14);
        break;
      }
      case 'rimHit': {
        // Rebond sur le rebord — plus grave et boisé
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.1);
        og.gain.setValueAtTime(0.24 * intensity, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(og); og.connect(out);
        if (this.reverb) og.connect(this.reverb);
        osc.start(now); osc.stop(now + 0.17);
        break;
      }
      case 'settle': {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.18);
        og.gain.setValueAtTime(0.14, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(og); og.connect(out);
        osc.start(now); osc.stop(now + 0.27);
        break;
      }
      case 'score': {
        // Petit arpège positif
        [523.25, 659.25, 783.99].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const og = ctx.createGain();
          const t = now + i * 0.07;
          osc.type = 'sine';
          osc.frequency.value = freq;
          og.gain.setValueAtTime(0.0001, t);
          og.gain.linearRampToValueAtTime(0.18, t + 0.02);
          og.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
          osc.connect(og); og.connect(out);
          if (this.reverb) og.connect(this.reverb);
          osc.start(t); osc.stop(t + 0.42);
        });
        break;
      }
      case 'twenty': {
        // Jackpot — palet au centre (20 points)
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const og = ctx.createGain();
          const t = now + i * 0.06;
          osc.type = 'triangle';
          osc.frequency.value = freq;
          og.gain.setValueAtTime(0.0001, t);
          og.gain.linearRampToValueAtTime(0.2, t + 0.02);
          og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
          osc.connect(og); og.connect(out);
          if (this.reverb) og.connect(this.reverb);
          osc.start(t); osc.stop(t + 0.52);
        });
        break;
      }
      case 'win': {
        // Fanfare de victoire
        const notes = [523.25, 587.33, 659.25, 698.46, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const og = ctx.createGain();
          const t = now + i * 0.12;
          osc.type = 'triangle';
          osc.frequency.value = freq;
          og.gain.setValueAtTime(0.0001, t);
          og.gain.linearRampToValueAtTime(0.22, t + 0.03);
          og.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
          osc.connect(og); og.connect(out);
          if (this.reverb) og.connect(this.reverb);
          osc.start(t); osc.stop(t + 0.62);
        });
        break;
      }
      case 'click':
      case 'ui': {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(type === 'ui' ? 660 : 440, now);
        og.gain.setValueAtTime(0.12, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(og); og.connect(out);
        osc.start(now); osc.stop(now + 0.1);
        break;
      }
    }
  }
}

export const audio = new AudioEngine();
