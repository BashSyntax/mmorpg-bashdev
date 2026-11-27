import * as THREE from 'three';

/** Duration of each time phase in seconds (2 minutes per phase = 8 minutes full loop). */
export const PHASE_DURATION_SECONDS = 120;

export type TimePhaseId = 'day' | 'sunset' | 'night' | 'morning';

export interface TimePhaseKeyframe {
  id: TimePhaseId;
  label: string;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  bloomIntensity: number;
  bloomThreshold: number;
  vignetteDarkness: number;
  /** Direction vector from arena focus to the sun/moon (normalized internally). */
  sunDirection: THREE.Vector3;
  /** 0 = lanterns/braziers dimmed or off, 1 = full cozy night glow. */
  propLightFactor: number;
  /** 0..1 intensity factor for arcane magic runes. */
  runeGlowFactor: number;
  dustColor: THREE.Color;
  dustOpacity: number;
}

export interface DayNightState {
  /** Current dominant phase id for HUD & gameplay hooks. */
  phaseId: TimePhaseId;
  /** Display label for HUD ('DAY' | 'SUNSET' | 'NIGHT' | 'MORNING'). */
  phaseLabel: string;
  /** Dominant phase index (0=day, 1=sunset, 2=night, 3=morning). */
  phaseIndex: number;
  /** Normalized cycle position in [0, 4). 0=Day, 1=Sunset, 2=Night, 3=Morning. */
  cyclePosition: number;
  /** Progress [0, 1) within the current phase interval. */
  phaseProgress: number;

  // Interpolated lighting & atmosphere state (mutated in-place, zero GC)
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  bloomIntensity: number;
  bloomThreshold: number;
  vignetteDarkness: number;
  /** World-space offset from focus target to place the directional sun/moon light. */
  sunOffset: THREE.Vector3;
  /** World-space offset from focus target for the opposite rim light. */
  rimOffset: THREE.Vector3;
  /** 0..1 reactive brightness for lanterns, torches, braziers. */
  propLightFactor: number;
  /** 0..1 reactive brightness for glowing arcane runes. */
  runeGlowFactor: number;
  dustColor: THREE.Color;
  dustOpacity: number;
}

const SUN_ARC_RADIUS = 30;

const PHASE_KEYFRAMES: readonly TimePhaseKeyframe[] = [
  // 0: DAY (Midday — Starting State): Bright, crisp, vibrant neutral-white sunlight
  {
    id: 'day',
    label: 'DAY',
    sunColor: new THREE.Color('#FFFDF5'),
    sunIntensity: 3.15,
    hemiSkyColor: new THREE.Color('#B8E6FF'),
    hemiGroundColor: new THREE.Color('#5A7B62'),
    hemiIntensity: 1.28,
    rimColor: new THREE.Color('#D8F0FF'),
    rimIntensity: 0.44,
    skyColor: new THREE.Color('#87CEEB'),
    fogColor: new THREE.Color('#9AD6F0'),
    fogDensity: 0.0082,
    bloomIntensity: 0.42,
    bloomThreshold: 0.9,
    vignetteDarkness: 0.25,
    sunDirection: new THREE.Vector3(8, 27.5, 9).normalize(),
    propLightFactor: 0.0,
    runeGlowFactor: 0.24,
    dustColor: new THREE.Color('#FFFFFF'),
    dustOpacity: 0.36,
  },
  // 1: AFTERNOON / SUNSET (Sore): Warm golden-orange sun at a lower western angle
  {
    id: 'sunset',
    label: 'SUNSET',
    sunColor: new THREE.Color('#FF9E5E'),
    sunIntensity: 2.65,
    hemiSkyColor: new THREE.Color('#FFB884'),
    hemiGroundColor: new THREE.Color('#4C3B54'),
    hemiIntensity: 0.94,
    rimColor: new THREE.Color('#A892FF'),
    rimIntensity: 0.56,
    skyColor: new THREE.Color('#E89668'),
    fogColor: new THREE.Color('#DE8E64'),
    fogDensity: 0.0132,
    bloomIntensity: 0.92,
    bloomThreshold: 0.76,
    vignetteDarkness: 0.44,
    sunDirection: new THREE.Vector3(-25, 13.5, 9.5).normalize(),
    propLightFactor: 0.72,
    runeGlowFactor: 0.56,
    dustColor: new THREE.Color('#FFD99A'),
    dustOpacity: 0.68,
  },
  // 2: NIGHT (Malam): Cool silvery-blue moonlight, deep indigo sky, readable & cozy
  {
    id: 'night',
    label: 'NIGHT',
    sunColor: new THREE.Color('#7FA6FF'),
    sunIntensity: 1.38,
    hemiSkyColor: new THREE.Color('#4E6BB0'),
    hemiGroundColor: new THREE.Color('#212B4A'),
    hemiIntensity: 0.92,
    rimColor: new THREE.Color('#789EFF'),
    rimIntensity: 0.64,
    skyColor: new THREE.Color('#141B34'),
    fogColor: new THREE.Color('#182240'),
    fogDensity: 0.0148,
    bloomIntensity: 1.08,
    bloomThreshold: 0.68,
    vignetteDarkness: 0.52,
    sunDirection: new THREE.Vector3(-12, 24, 13.5).normalize(),
    propLightFactor: 1.0,
    runeGlowFactor: 0.9,
    dustColor: new THREE.Color('#A6DBFF'),
    dustOpacity: 0.8,
  },
  // 3: MORNING / DAWN (Pagi): Soft pale-gold/pinkish sunlight rising from the opposite (east) angle
  {
    id: 'morning',
    label: 'MORNING',
    sunColor: new THREE.Color('#FFE6CC'),
    sunIntensity: 2.55,
    hemiSkyColor: new THREE.Color('#CDE4F7'),
    hemiGroundColor: new THREE.Color('#546B65'),
    hemiIntensity: 1.1,
    rimColor: new THREE.Color('#B5D8FF'),
    rimIntensity: 0.48,
    skyColor: new THREE.Color('#B8D8F0'),
    fogColor: new THREE.Color('#C4DCF0'),
    fogDensity: 0.011,
    bloomIntensity: 0.6,
    bloomThreshold: 0.84,
    vignetteDarkness: 0.31,
    sunDirection: new THREE.Vector3(24, 15, 10).normalize(),
    propLightFactor: 0.1,
    runeGlowFactor: 0.34,
    dustColor: new THREE.Color('#FFF3E6'),
    dustOpacity: 0.5,
  },
];

const _tmpDir = new THREE.Vector3();

/**
 * Modular Day–Night Cycle manager.
 * Loops continuously through Day → Sunset → Night → Morning → Day with smooth
 * color, intensity, sky/fog, bloom, prop-light, and 3D sun/moon arc interpolation.
 */
export class DayNightCycle {
  public readonly phaseDuration: number;
  public readonly totalCycleDuration: number;
  public readonly state: DayNightState;

  private elapsedSeconds = 0;
  private paused = false;

  constructor(phaseDurationSeconds = PHASE_DURATION_SECONDS) {
    this.phaseDuration = Math.max(1, phaseDurationSeconds);
    this.totalCycleDuration = this.phaseDuration * PHASE_KEYFRAMES.length;

    const start = PHASE_KEYFRAMES[0];
    this.state = {
      phaseId: start.id,
      phaseLabel: start.label,
      phaseIndex: 0,
      cyclePosition: 0,
      phaseProgress: 0,

      sunColor: start.sunColor.clone(),
      sunIntensity: start.sunIntensity,
      hemiSkyColor: start.hemiSkyColor.clone(),
      hemiGroundColor: start.hemiGroundColor.clone(),
      hemiIntensity: start.hemiIntensity,
      rimColor: start.rimColor.clone(),
      rimIntensity: start.rimIntensity,
      skyColor: start.skyColor.clone(),
      fogColor: start.fogColor.clone(),
      fogDensity: start.fogDensity,
      bloomIntensity: start.bloomIntensity,
      bloomThreshold: start.bloomThreshold,
      vignetteDarkness: start.vignetteDarkness,
      sunOffset: start.sunDirection.clone().multiplyScalar(SUN_ARC_RADIUS),
      rimOffset: new THREE.Vector3(),
      propLightFactor: start.propLightFactor,
      runeGlowFactor: start.runeGlowFactor,
      dustColor: start.dustColor.clone(),
      dustOpacity: start.dustOpacity,
    };

    this.recomputeState();
  }

  /** Advance the continuous cycle by `dt` seconds. */
  update(dt: number): DayNightState {
    if (!this.paused && dt > 0) {
      this.elapsedSeconds = (this.elapsedSeconds + dt) % this.totalCycleDuration;
      this.recomputeState();
    }
    return this.state;
  }

  /** Immediately jump to the next time phase (Day → Sunset → Night → Morning → Day). */
  advancePhase(): DayNightState {
    const nextIdx = (this.state.phaseIndex + 1) % PHASE_KEYFRAMES.length;
    this.elapsedSeconds = nextIdx * this.phaseDuration;
    this.recomputeState();
    return this.state;
  }

  /** Jump directly to a specific phase keyframe. */
  setPhase(phase: TimePhaseId): DayNightState {
    const idx = PHASE_KEYFRAMES.findIndex((k) => k.id === phase);
    if (idx >= 0) {
      this.elapsedSeconds = idx * this.phaseDuration;
      this.recomputeState();
    }
    return this.state;
  }

  /** Set exact normalized cycle position in [0, 4) for debugging or scrubbing. */
  setCyclePosition(position: number): DayNightState {
    const count = PHASE_KEYFRAMES.length;
    const wrapped = ((position % count) + count) % count;
    this.elapsedSeconds = wrapped * this.phaseDuration;
    this.recomputeState();
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  private recomputeState(): void {
    const count = PHASE_KEYFRAMES.length;
    const cyclePos = (this.elapsedSeconds / this.phaseDuration) % count;
    const fromIdx = Math.floor(cyclePos) % count;
    const toIdx = (fromIdx + 1) % count;
    const rawFrac = cyclePos - Math.floor(cyclePos);

    // Smoothstep easing gives zero velocity discontinuities at keyframes and lets
    // each phase linger naturally around its peak look before gliding to the next.
    const t = rawFrac * rawFrac * (3 - 2 * rawFrac);

    const a = PHASE_KEYFRAMES[fromIdx];
    const b = PHASE_KEYFRAMES[toIdx];
    const s = this.state;

    const dominantIdx = Math.round(cyclePos) % count;
    const dominant = PHASE_KEYFRAMES[dominantIdx];
    s.phaseId = dominant.id;
    s.phaseLabel = dominant.label;
    s.phaseIndex = dominantIdx;
    s.cyclePosition = cyclePos;
    s.phaseProgress = rawFrac;

    s.sunColor.copy(a.sunColor).lerp(b.sunColor, t);
    s.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);

    s.hemiSkyColor.copy(a.hemiSkyColor).lerp(b.hemiSkyColor, t);
    s.hemiGroundColor.copy(a.hemiGroundColor).lerp(b.hemiGroundColor, t);
    s.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);

    s.rimColor.copy(a.rimColor).lerp(b.rimColor, t);
    s.rimIntensity = THREE.MathUtils.lerp(a.rimIntensity, b.rimIntensity, t);

    s.skyColor.copy(a.skyColor).lerp(b.skyColor, t);
    s.fogColor.copy(a.fogColor).lerp(b.fogColor, t);
    s.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);

    s.bloomIntensity = THREE.MathUtils.lerp(a.bloomIntensity, b.bloomIntensity, t);
    s.bloomThreshold = THREE.MathUtils.lerp(a.bloomThreshold, b.bloomThreshold, t);
    s.vignetteDarkness = THREE.MathUtils.lerp(a.vignetteDarkness, b.vignetteDarkness, t);

    // Spherical arc interpolation keeps the sun/moon at constant radius and smooth elevation
    _tmpDir.copy(a.sunDirection).lerp(b.sunDirection, t).normalize();
    s.sunOffset.copy(_tmpDir).multiplyScalar(SUN_ARC_RADIUS);

    // Rim fill light gently counter-balances the key light from the opposite cliffside
    s.rimOffset.set(-s.sunOffset.x * 0.6, 11.5, -Math.max(10, s.sunOffset.z * 1.25));

    s.propLightFactor = THREE.MathUtils.lerp(a.propLightFactor, b.propLightFactor, t);
    s.runeGlowFactor = THREE.MathUtils.lerp(a.runeGlowFactor, b.runeGlowFactor, t);
    s.dustColor.copy(a.dustColor).lerp(b.dustColor, t);
    s.dustOpacity = THREE.MathUtils.lerp(a.dustOpacity, b.dustOpacity, t);
  }
}

