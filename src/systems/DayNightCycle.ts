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
  /** Display label for HUD ('DAY' | 'AFTERNOON' | 'NIGHT' | 'MORNING'). */
  phaseLabel: string;
  /** Dominant phase index (0=day, 1=sunset/afternoon, 2=night, 3=morning). */
  phaseIndex: number;
  /** Normalized cycle position in [0, 4). 0=Day, 1=Afternoon, 2=Night, 3=Morning. */
  cyclePosition: number;
  /** Progress [0, 1) within the current phase interval. */
  phaseProgress: number;

  // Interpolated pure lighting & sky state (mutated in-place, zero GC)
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  skyColor: THREE.Color;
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
  // 0: DAY (Siang — Starting State): Pure neutral white lighting (#FFFFFF) balanced to ~1.0x
  // linear diffuse on vertical sprites so every character renders its exact 100% original PNG colors.
  {
    id: 'day',
    label: 'DAY',
    sunColor: new THREE.Color('#FFFFFF'),
    sunIntensity: 1.95,
    hemiSkyColor: new THREE.Color('#FFFFFF'),
    hemiGroundColor: new THREE.Color('#FFFFFF'),
    hemiIntensity: 2.02,
    rimColor: new THREE.Color('#FFFFFF'),
    rimIntensity: 0.0,
    skyColor: new THREE.Color('#87CEEB'),
    sunDirection: new THREE.Vector3(8, 22, 16).normalize(),
    propLightFactor: 0.0,
    runeGlowFactor: 0.18,
    dustColor: new THREE.Color('#FFFFFF'),
    dustOpacity: 0.16,
  },
  // 1: AFTERNOON (Sore): Warm golden directional sunlight (#FFB36B) at a lower western angle
  // for crisp long shadows while keeping sprites razor-sharp and vivid.
  {
    id: 'sunset',
    label: 'AFTERNOON',
    sunColor: new THREE.Color('#FFB36B'),
    sunIntensity: 2.35,
    hemiSkyColor: new THREE.Color('#FFF0E0'),
    hemiGroundColor: new THREE.Color('#D6C8BE'),
    hemiIntensity: 1.85,
    rimColor: new THREE.Color('#FFE0C2'),
    rimIntensity: 0.12,
    skyColor: new THREE.Color('#E59A6C'),
    sunDirection: new THREE.Vector3(-24, 11.5, 13.5).normalize(),
    propLightFactor: 0.55,
    runeGlowFactor: 0.45,
    dustColor: new THREE.Color('#FFE2B0'),
    dustOpacity: 0.34,
  },
  // 2: NIGHT (Malam): Cool crisp moonlight (#8FB2FF) with dimmed ambient light & glowing lanterns/braziers.
  {
    id: 'night',
    label: 'NIGHT',
    sunColor: new THREE.Color('#8FB2FF'),
    sunIntensity: 1.65,
    hemiSkyColor: new THREE.Color('#8CA8E6'),
    hemiGroundColor: new THREE.Color('#5B6C94'),
    hemiIntensity: 1.15,
    rimColor: new THREE.Color('#7EA4FF'),
    rimIntensity: 0.25,
    skyColor: new THREE.Color('#10172E'),
    sunDirection: new THREE.Vector3(-12, 22, 15).normalize(),
    propLightFactor: 1.0,
    runeGlowFactor: 0.85,
    dustColor: new THREE.Color('#A6DBFF'),
    dustOpacity: 0.48,
  },
  // 3: MORNING (Pagi): Fresh, soft daylight (#FFF0DC) rising from the opposite (east) angle.
  {
    id: 'morning',
    label: 'MORNING',
    sunColor: new THREE.Color('#FFF0DC'),
    sunIntensity: 2.15,
    hemiSkyColor: new THREE.Color('#F2F7FF'),
    hemiGroundColor: new THREE.Color('#E6E8E4'),
    hemiIntensity: 1.95,
    rimColor: new THREE.Color('#FFF4E6'),
    rimIntensity: 0.08,
    skyColor: new THREE.Color('#B5DCFA'),
    sunDirection: new THREE.Vector3(24, 14, 13.5).normalize(),
    propLightFactor: 0.0,
    runeGlowFactor: 0.24,
    dustColor: new THREE.Color('#FFF6EB'),
    dustOpacity: 0.22,
  },
];

const _tmpDir = new THREE.Vector3();

/**
 * Pure lighting-only Day–Night Cycle manager.
 * Loops smoothly through Day → Afternoon → Night → Morning → Day by adjusting only
 * light color, light intensity, sun/moon angle, sky background color, and reactive prop lights.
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

  /** Immediately jump to the next time phase (Day → Afternoon → Night → Morning → Day). */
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

