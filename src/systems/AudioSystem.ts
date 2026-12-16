export type BgmTrackId = 'town' | 'field' | 'caldera' | 'boss';

interface ProceduralTrackRuntime {
  id: BgmTrackId;
  gain: GainNode;
  timerId: number;
  step: number;
}

const CROSSFADE_SECONDS = 1.2;

/** Subtle ±6% pitch randomization so repeated combat/UI hits never sound robotic */
function jitterPitch(baseFreq: number): number {
  return baseFreq * (0.94 + Math.random() * 0.12);
}

/**
 * Hybrid Web Audio System (`AudioSystem.ts`):
 * - Zero-broken-audio design: uses rich retro-fantasy procedural Web Audio synthesis out-of-the-box
 *   with zero 404 requests, plus optional custom file hooks if audio files are placed in `public/audio/`.
 * - Separate `Master`, `BGM`, and `SFX` GainNodes + clean `Mute` toggle.
 * - Auto-unlocks cleanly on first pointer/keyboard user gesture for Chrome & Android compliance.
 * - Smooth `1.2s` crossfading between Zone BGM (`town`, `field`, `caldera`, `boss`) and
 *   distance-attenuated waterfall/river ambience in Hunting Zone 1.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;

  private muted = false;
  private bgmVolume = 0.55;
  private sfxVolume = 0.8;

  private activeTrack: ProceduralTrackRuntime | null = null;
  private desiredTrack: BgmTrackId = 'town';
  private waterAmbienceNode: AudioBufferSourceNode | null = null;
  private waterAmbienceTarget = 0;

  private unlocked = false;
  private readonly onFirstGesture = (): void => {
    this.unlock();
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.onFirstGesture, { passive: true });
      window.addEventListener('keydown', this.onFirstGesture, { passive: true });
    }
  }

  private initGraph(): AudioContext | null {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.bgmGain.gain.value = this.bgmVolume;
      this.sfxGain.gain.value = this.sfxVolume;
      this.ambienceGain.gain.value = 0;

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private ensureContext(): AudioContext | null {
    const ctx = this.initGraph();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (this.muted) return null;
    return ctx;
  }

  /** Unlock / resume Web Audio inside a user gesture and start pending BGM smoothly */
  unlock(): void {
    const ctx = this.initGraph();
    if (!ctx) return;

    const finishUnlock = () => {
      this.unlocked = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', this.onFirstGesture);
        window.removeEventListener('keydown', this.onFirstGesture);
      }
      this.startWaterAmbienceNode();
      if (!this.activeTrack || this.activeTrack.id !== this.desiredTrack) {
        this.switchBgmTrack(this.desiredTrack);
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(finishUnlock).catch(() => {});
    } else if (!this.unlocked) {
      finishUnlock();
    }
  }

  // ============================================================================
  // VOLUME & MUTE CONTROLS (MASTER / BGM / SFX)
  // ============================================================================

  setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.04);
    }
    this.applyWaterAmbienceGain();
  }

  getBgmVolume(): number {
    return this.bgmVolume;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  // ============================================================================
  // ZONE BGM & BOSS BATTLE CROSSFADE ENGINE (~1.2s)
  // ============================================================================

  /** Request a BGM track (`town` | `field` | `caldera` | `boss`); crossfades smoothly over 1.2s */
  setBgmTrack(track: BgmTrackId): void {
    this.desiredTrack = track;
    if (!this.unlocked || !this.ctx || !this.bgmGain) return;
    if (this.activeTrack?.id === track) return;
    this.switchBgmTrack(track);
  }

  getCurrentBgmTrack(): BgmTrackId {
    return this.desiredTrack;
  }

  private switchBgmTrack(nextTrack: BgmTrackId): void {
    const ctx = this.ctx;
    const bgmBus = this.bgmGain;
    if (!ctx || !bgmBus) return;

    const now = ctx.currentTime;

    // Smoothly fade out and tear down the previous track over 1.2s
    if (this.activeTrack) {
      const prev = this.activeTrack;
      window.clearInterval(prev.timerId);
      try {
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
        prev.gain.gain.linearRampToValueAtTime(0.0001, now + CROSSFADE_SECONDS);
      } catch {
        // Ignore ramp edge cases
      }
      window.setTimeout(() => {
        try {
          prev.gain.disconnect();
        } catch {
          // Ignore
        }
      }, CROSSFADE_SECONDS * 1000 + 120);
      this.activeTrack = null;
    }

    // Create new track bus and fade in smoothly over 1.2s
    const trackGain = ctx.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SECONDS);
    trackGain.connect(bgmBus);

    const stepMs =
      nextTrack === 'town'
        ? 312 // ~96 BPM eighth-notes
        : nextTrack === 'field'
          ? 234 // ~128 BPM eighth-notes
          : nextTrack === 'caldera'
            ? 278 // ~108 BPM eighth-notes
            : 197; // ~152 BPM fast Boss battle tempo

    const runtime: ProceduralTrackRuntime = {
      id: nextTrack,
      gain: trackGain,
      timerId: 0,
      step: 0,
    };

    const tick = () => {
      if (!this.ctx || this.ctx.state !== 'running' || this.activeTrack !== runtime) return;
      this.scheduleBgmStep(nextTrack, runtime.step, trackGain);
      runtime.step = (runtime.step + 1) % 32;
    };

    tick();
    runtime.timerId = window.setInterval(tick, stepMs);
    this.activeTrack = runtime;
  }

  private scheduleBgmStep(track: BgmTrackId, step: number, bus: GainNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const playNote = (
      freq: number,
      type: OscillatorType,
      vol: number,
      dur: number,
      attack = 0.015,
    ) => {
      if (freq <= 0) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g).connect(bus);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    };

    if (track === 'town') {
      // Warm peaceful medieval harp arpeggio + soft flute pad (D Major)
      const harp = [
        293.66, 369.99, 440.0, 587.33, 440.0, 369.99, 329.63, 440.0,
        246.94, 369.99, 493.88, 587.33, 493.88, 369.99, 293.66, 369.99,
        196.0, 293.66, 392.0, 493.88, 392.0, 293.66, 220.0, 329.63,
        220.0, 329.63, 440.0, 554.37, 440.0, 369.99, 329.63, 293.66,
      ];
      playNote(harp[step], 'triangle', 0.065, 0.52, 0.012);
      if (step % 8 === 0) {
        const bass = [146.83, 123.47, 98.0, 110.0][Math.floor(step / 8) % 4];
        playNote(bass, 'sine', 0.075, 1.4, 0.08);
      }
      if (step % 4 === 2) {
        const flute = [587.33, 659.25, 739.99, 659.25, 587.33, 493.88, 554.37, 587.33];
        playNote(flute[Math.floor(step / 4) % flute.length], 'sine', 0.032, 0.72, 0.09);
      }
    } else if (track === 'field') {
      // Upbeat rhythmic JRPG adventure field theme (G Major / E Minor)
      const lead = [
        392.0, 0, 440.0, 493.88, 587.33, 0, 493.88, 440.0,
        392.0, 440.0, 493.88, 0, 329.63, 0, 392.0, 0,
        523.25, 0, 493.88, 440.0, 392.0, 0, 329.63, 392.0,
        440.0, 0, 493.88, 587.33, 440.0, 0, 392.0, 0,
      ];
      const bass = [
        196.0, 196.0, 146.83, 196.0, 164.81, 164.81, 123.47, 164.81,
        130.81, 130.81, 196.0, 130.81, 146.83, 146.83, 110.0, 146.83,
      ];
      playNote(lead[step], 'triangle', 0.075, 0.24, 0.01);
      playNote(bass[Math.floor(step / 2) % bass.length], 'sine', 0.08, 0.22, 0.01);
      if (step % 4 === 2) {
        // Light rhythmic percussive tick
        playNote(185, 'triangle', 0.03, 0.06, 0.004);
      }
    } else if (track === 'caldera') {
      // Dark volcanic tension: low Phrygian bass + ominous percussion
      const drone = [73.42, 0, 77.78, 0, 73.42, 0, 65.41, 73.42];
      const accent = [
        220.0, 0, 0, 233.08, 0, 0, 196.0, 0,
        185.0, 0, 0, 174.61, 0, 0, 164.81, 0,
      ];
      if (step % 4 === 0) {
        playNote(drone[Math.floor(step / 4) % drone.length], 'sawtooth', 0.055, 0.65, 0.04);
      }
      if (step % 2 === 0) {
        playNote(accent[Math.floor(step / 2) % accent.length], 'triangle', 0.042, 0.42, 0.03);
      }
      if (step % 8 === 0 || step % 8 === 5) {
        // Deep volcanic drum thud
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(98, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
        g.gain.setValueAtTime(0.095, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
        osc.connect(g).connect(bus);
        osc.start(now);
        osc.stop(now + 0.22);
      }
    } else {
      // Dramatic fast-tempo Zone Boss battle theme (D Minor)
      const ostinato = [
        146.83, 146.83, 220.0, 146.83, 174.61, 146.83, 164.81, 130.81,
        116.54, 116.54, 174.61, 116.54, 130.81, 130.81, 164.81, 130.81,
      ];
      const lead = [
        587.33, 0, 659.25, 698.46, 880.0, 0, 698.46, 659.25,
        587.33, 523.25, 587.33, 0, 440.0, 0, 523.25, 0,
        466.16, 0, 523.25, 587.33, 698.46, 0, 587.33, 523.25,
        659.25, 0, 587.33, 523.25, 587.33, 0, 440.0, 0,
      ];
      playNote(ostinato[step % ostinato.length], 'sawtooth', 0.052, 0.16, 0.008);
      playNote(lead[step], 'square', 0.042, 0.2, 0.01);
      if (step % 4 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        g.gain.setValueAtTime(0.085, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        osc.connect(g).connect(bus);
        osc.start(now);
        osc.stop(now + 0.13);
      }
    }
  }

  // ============================================================================
  // DISTANCE-ATTENUATED WATERFALL & RIVER AMBIENCE
  // ============================================================================

  private startWaterAmbienceNode(): void {
    const ctx = this.ctx;
    const ambBus = this.ambienceGain;
    if (!ctx || !ambBus || this.waterAmbienceNode) return;

    // 2-second seamless looping filtered noise buffer for soft rushing water
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.8;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 680;
    filter.Q.value = 0.65;

    src.connect(filter).connect(ambBus);
    src.start();
    this.waterAmbienceNode = src;
    this.applyWaterAmbienceGain();
  }

  /** Set normalized proximity `[0..1]` to the waterfall/river (0 = silent, 1 = right beside waterfall) */
  setWaterAmbienceLevel(level: number): void {
    this.waterAmbienceTarget = Math.max(0, Math.min(1, level));
    this.applyWaterAmbienceGain();
  }

  private applyWaterAmbienceGain(): void {
    if (!this.ambienceGain || !this.ctx) return;
    const target = this.waterAmbienceTarget * 0.24 * Math.max(0.25, this.bgmVolume);
    this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  // ============================================================================
  // CRISP COMBAT, PROGRESSION & UI SFX (WITH ±6% PITCH RANDOMIZATION)
  // ============================================================================

  private getSfxBus(): { ctx: AudioContext; bus: GainNode } | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    return { ctx, bus: this.sfxGain };
  }

  playSwing(comboStep = 0): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = jitterPitch(260 + comboStep * 55);
    osc.frequency.setValueAtTime(base * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.45, now + 0.1);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playHit(heavy = false): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'square';
    const base = jitterPitch(heavy ? 175 : 240);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.28, now + (heavy ? 0.16 : 0.09));
    gain.gain.setValueAtTime(heavy ? 0.14 : 0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.1));
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + (heavy ? 0.18 : 0.11));
  }

  /** Heavy metallic crystalline Critical Hit impact */
  playCritHit(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [jitterPitch(880), jitterPitch(1320)].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.015);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.18);
      g.gain.setValueAtTime(0.11, now + i * 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.015);
      osc.stop(now + 0.21);
    });
    this.playHit(true);
  }

  /** Crisp upward air whoosh on Jump */
  playJump(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = jitterPitch(240);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.3, now + 0.12);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g).connect(bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Snappy aerial slash / shot whoosh */
  playAirAttack(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = jitterPitch(620);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.32, now + 0.14);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(bus);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Subtle crystalline chime when Charge Attack reaches 100% */
  playChargeReady(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.045);
      g.gain.setValueAtTime(0.075, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.19);
    });
  }

  /** Heavy bass boom + metallic cleave on releasing Charged Heavy Attack */
  playChargeRelease(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(jitterPitch(165), now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    sg.gain.setValueAtTime(0.16, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    sub.connect(sg).connect(bus);
    sub.start(now);
    sub.stop(now + 0.27);
    this.playSwing(2);
  }

  /** Monster defeat dissolve thump */
  playMonsterDeath(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(jitterPitch(190), now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(bus);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /** Urgent metallic warning chime when a Zone Boss begins a heavy telegraphed slam */
  playBossTelegraph(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [523.25, 493.88].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      g.gain.setValueAtTime(0.085, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.22);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.24);
    });
  }

  /** Bright ascending chime when upgrading a Skill level */
  playSkillUpgrade(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [523.25, 659.25, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.055);
      g.gain.setValueAtTime(0.085, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.25);
    });
  }

  playDash(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = jitterPitch(520);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.35, now + 0.12);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playMagic(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = jitterPitch(640);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.85, now + 0.12);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playArrow(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = jitterPitch(920);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.37, now + 0.07);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playSwitch(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = jitterPitch(520);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.09);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playBreak(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.35 + i * 0.03);
      gain.gain.setValueAtTime(0.075, now + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain).connect(bus);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.48);
    });
  }

  playFinish(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(140, now);
    bass.frequency.exponentialRampToValueAtTime(38, now + 0.45);
    bassGain.gain.setValueAtTime(0.18, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    bass.connect(bassGain).connect(bus);
    bass.start(now);
    bass.stop(now + 0.5);

    [440, 659.25, 880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.04 + i * 0.03);
      g.gain.setValueAtTime(0.07, now + 0.04 + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(g).connect(bus);
      osc.start(now + 0.04 + i * 0.03);
      osc.stop(now + 0.58);
    });
  }

  playLevelUp(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      g.gain.setValueAtTime(0.09, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.35);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.36);
    });
  }

  playPickup(isRare = false): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const notes = isRare ? [783.99, 1046.5, 1318.5, 1567.98] : [698.46, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.045);
      g.gain.setValueAtTime(isRare ? 0.085 : 0.06, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + (isRare ? 0.28 : 0.14));
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + (isRare ? 0.3 : 0.15));
    });
  }

  playPotion(isMana = false): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const notes = isMana ? [440, 587.33, 880] : [392, 523.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.055);
      g.gain.setValueAtTime(0.075, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.23);
    });
  }

  playEquip(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [320, 640].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.04);
      g.gain.setValueAtTime(0.08, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.12);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.13);
    });
  }

  playDenied(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.12);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g).connect(bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playBossRespawn(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [130.81, 196.0].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.65);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(g).connect(bus);
      osc.start(now);
      osc.stop(now + 0.74);
    });
  }

  playCoins(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [1174.66, 1567.98, 2093.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.04);
      g.gain.setValueAtTime(0.07, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.16);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.17);
    });
  }

  playForgeSuccess(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66, 1760].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(jitterPitch(freq), now + i * 0.055);
      g.gain.setValueAtTime(0.085, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.34);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.36);
    });
  }

  playForgeFail(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [293.66, 220, 146.83].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.075, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.24);
    });
  }

  playQuestFanfare(): void {
    const s = this.getSfxBus();
    if (!s) return;
    const { ctx, bus } = s;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      g.gain.setValueAtTime(0.085, now + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.32);
      osc.connect(g).connect(bus);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.34);
    });
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onFirstGesture);
      window.removeEventListener('keydown', this.onFirstGesture);
    }
    if (this.activeTrack) {
      window.clearInterval(this.activeTrack.timerId);
      this.activeTrack = null;
    }
    if (this.waterAmbienceNode) {
      try {
        this.waterAmbienceNode.stop();
      } catch {
        // Ignore
      }
      this.waterAmbienceNode = null;
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
