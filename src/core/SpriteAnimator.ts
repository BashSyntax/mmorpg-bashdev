import * as THREE from 'three';
import {
  ALL_SPRITE_MOTIONS,
  type CharacterAtlasSet,
  type MotionName,
  type SpriteDirectionMapping,
} from '../assets/SpriteSheetLoader';
import { Direction8 } from '../entities/Direction8';

export type SpriteAnimState = MotionName;

const DEFAULT_FPS: Record<MotionName, number> = {
  idle: 5.5,
  walk: 9.5,
  attack: 14,
  hurt: 7,
  skill: 10,
  death: 7,
};

interface ClonedMotionTexture {
  texture: THREE.Texture;
  cols: number;
  rows: number;
  aspect: number;
  frameDurationsMs?: readonly number[];
  defaultPlaybackRate: number;
  frameEvents?: Readonly<Record<string, number>>;
  flipHorizontalByDirection: boolean;
  directionMap?: readonly SpriteDirectionMapping[];
  defaultFacing: 'right' | 'left';
}

export type SpriteFrameEventListener = (
  eventName: string,
  frameIndex: number,
  state: MotionName,
) => void;

/**
 * Renders either:
 * 1. Classic 8-Directional (8-POV) multi-motion sprite sheet sets (`idle`, `walk`,
 *    `attack`, `hurt`, plus optional `skill` and `death`), where each atlas has 8 POV rows x N cols.
 * 2. Normalized 1-row horizontal flip-strip kits (`isFlipStrip = true`, e.g. Gale-Clockwork Falconer
 *    Archer) with exact per-frame millisecond/tick timing, named frame events (`release`, `hit`),
 *    and Octopath-style horizontal UV flipping by `Direction8`.
 *
 * Each instance clones lightweight `THREE.Texture` UV wrappers sharing the cached GPU
 * image source, guaranteeing 100% independent per-instance animation frames and directions.
 */
export class SpriteAnimator {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  public readonly isFlipStrip: boolean;
  public readonly hasDedicatedHurt: boolean;
  public readonly hasDedicatedDeath: boolean;
  private readonly depthMaterial: THREE.MeshDepthMaterial;
  private readonly motionTextures: Partial<Record<MotionName, ClonedMotionTexture>>;
  private readonly baseAspect: number;
  private readonly baseWorldWidth: number;
  private readonly baseWorldHeight: number;

  private currentState: MotionName = 'idle';
  private currentDirection: Direction8 = Direction8.S;
  private currentCol = 0;
  private frameTimer = 0;
  private fps = DEFAULT_FPS.idle;
  private playbackRate = 1.0;
  private loop = true;
  private flipX = false;
  private externalScaleX = 1;
  private externalScaleY = 1;
  private frameEventListener: SpriteFrameEventListener | null = null;

  private hitFlashTimer = 0;
  private baseTint = new THREE.Color(0xffffff);
  private statusTint = new THREE.Color(0xffffff);
  private baseEmissive = new THREE.Color(0x000000);

  constructor(atlasSet: CharacterAtlasSet, worldWidth: number, worldHeight: number) {
    this.isFlipStrip = Boolean(atlasSet.isFlipStrip);
    this.hasDedicatedHurt = atlasSet.hasDedicatedHurt ?? true;
    this.hasDedicatedDeath = atlasSet.hasDedicatedDeath ?? atlasSet.death !== undefined;

    // Clone each present motion texture handle so each entity owns independent UV offset & frame
    const cloned: Partial<Record<MotionName, ClonedMotionTexture>> = {};
    for (const motion of ALL_SPRITE_MOTIONS) {
      const sheet = atlasSet[motion];
      if (!sheet) continue;
      const tex = sheet.texture.clone();
      tex.needsUpdate = true;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(1 / sheet.cols, 1 / sheet.rows);
      const aspect = sheet.frameHeight > 0 ? sheet.frameWidth / sheet.frameHeight : 1;
      cloned[motion] = {
        texture: tex,
        cols: sheet.cols,
        rows: sheet.rows,
        aspect,
        frameDurationsMs: sheet.frameDurationsMs,
        defaultPlaybackRate: sheet.playbackRate ?? 1.0,
        frameEvents: sheet.frameEvents,
        flipHorizontalByDirection: Boolean(sheet.flipHorizontalByDirection),
        directionMap: sheet.directionMap,
        defaultFacing: sheet.defaultFacing ?? 'right',
      };
    }
    this.motionTextures = cloned;
    this.baseWorldWidth = worldWidth;
    this.baseWorldHeight = worldHeight;
    this.baseAspect = Math.max(0.01, worldWidth / Math.max(0.01, worldHeight));

    const initialMotion = this.motionTextures.idle!;
    const initialTex = initialMotion.texture;
    this.playbackRate = initialMotion.defaultPlaybackRate;

    const geometry = new THREE.PlaneGeometry(worldWidth, worldHeight);
    // Pivot at bottom-center so entity Y=0 rests cleanly on the ground plane
    geometry.translate(0, worldHeight * 0.5, 0);

    this.material = new THREE.MeshStandardMaterial({
      map: initialTex,
      color: new THREE.Color(0xffffff),
      alphaTest: 0.5,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      fog: false,
      roughness: 1.0,
      metalness: 0.0,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 1.0,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    // Synchronized alpha-tested shadow depth material so the 3D ground shadow
    // dynamically follows the exact 8-directional silhouette and weapon swing
    this.depthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: initialTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    this.mesh.customDepthMaterial = this.depthMaterial;

    this.applyActiveUV();
  }

  /** Returns true when a dedicated sheet for `motion` exists on this animator */
  hasMotion(motion: MotionName): boolean {
    return this.motionTextures[motion] !== undefined;
  }

  private resolveMotionState(requested: MotionName): MotionName {
    if (this.motionTextures[requested]) return requested;
    if (requested === 'skill') return 'attack';
    if (requested === 'death') return this.motionTextures.hurt ? 'hurt' : 'idle';
    return 'idle';
  }

  private getActiveMotion(): ClonedMotionTexture {
    return this.motionTextures[this.currentState] ?? this.motionTextures.idle!;
  }

  /** Set dynamic spawn/death scale multiplier while preserving per-motion cell aspect ratio */
  setScaleMultiplier(sx: number, sy: number): void {
    this.externalScaleX = sx;
    this.externalScaleY = sy;
    const active = this.getActiveMotion();
    this.mesh.scale.set((active.aspect / this.baseAspect) * sx, sy, 1);
  }

  /**
   * Controls fade opacity for spawn fade-in and death fade-out while keeping normal alive
   * rendering in the opaque alpha-cutout pass (`transparent: false, depthWrite: true, alphaTest: 0.5`)
   * so overlapping sprites never Z-sort flicker.
   */
  setFadeOpacity(opacity: number): void {
    const clamped = THREE.MathUtils.clamp(opacity, 0, 1);
    const shouldBeTransparent = clamped < 0.999;
    this.material.opacity = clamped;
    this.material.alphaTest = shouldBeTransparent ? 0.02 : 0.5;
    this.material.depthWrite = !shouldBeTransparent;
    if (this.material.transparent !== shouldBeTransparent) {
      this.material.transparent = shouldBeTransparent;
      this.material.needsUpdate = true;
    }
  }

  /** Registers an optional callback invoked whenever a clip enters a frame carrying a named event */
  setFrameEventListener(listener: SpriteFrameEventListener | null): void {
    this.frameEventListener = listener;
  }

  /** Returns true when the sprite is currently mirrored horizontally (Octopath L/R flip) */
  getFlipX(): boolean {
    return this.flipX;
  }

  /** Applies an in-plane billboard Z-tilt (used for crisp hurt recoil and defeat fall fallbacks) */
  setTiltZ(radians: number): void {
    this.mesh.rotation.z = radians;
  }

  /** Returns the total duration in seconds for a clip (respecting variable `frameDurationsMs`) */
  getClipDurationSec(requestedState: MotionName, playbackRateOverride?: number): number {
    const state = this.resolveMotionState(requestedState);
    const motion = this.motionTextures[state] ?? this.motionTextures.idle!;
    if (motion.frameDurationsMs && motion.frameDurationsMs.length > 0) {
      let totalMs = 0;
      for (let i = 0; i < motion.frameDurationsMs.length; i++) {
        totalMs += motion.frameDurationsMs[i];
      }
      const rate = Math.max(0.05, playbackRateOverride ?? motion.defaultPlaybackRate);
      return totalMs / 1000 / rate;
    }
    const fps = Math.max(1, DEFAULT_FPS[state]);
    return motion.cols / fps;
  }

  /** Returns the exact start time (in seconds) of a named frame event on a clip, or null if absent */
  getEventTimeSec(
    requestedState: MotionName,
    eventName: string,
    playbackRateOverride?: number,
  ): number | null {
    const state = this.resolveMotionState(requestedState);
    const motion = this.motionTextures[state];
    if (!motion || !motion.frameEvents || motion.frameEvents[eventName] === undefined) {
      return null;
    }
    const targetIdx = motion.frameEvents[eventName];
    if (motion.frameDurationsMs && motion.frameDurationsMs.length > 0) {
      let ms = 0;
      for (let i = 0; i < Math.min(targetIdx, motion.frameDurationsMs.length); i++) {
        ms += motion.frameDurationsMs[i];
      }
      const rate = Math.max(0.05, playbackRateOverride ?? motion.defaultPlaybackRate);
      return ms / 1000 / rate;
    }
    const fps = Math.max(1, DEFAULT_FPS[state]);
    return targetIdx / fps;
  }

  private emitEventsForFrame(motion: ClonedMotionTexture, col: number): void {
    if (!this.frameEventListener || !motion.frameEvents) return;
    for (const [eventName, eventFrame] of Object.entries(motion.frameEvents)) {
      if (eventFrame === col) {
        this.frameEventListener(eventName, col, this.currentState);
      }
    }
  }

  /**
   * Switch active motion atlas (`idle`, `walk`, `attack`, `hurt`, `skill`, `death`).
   * Automatically swaps both `material.map` and `customDepthMaterial.map`!
   */
  play(
    requestedState: MotionName,
    opts?: {
      fps?: number;
      playbackRate?: number;
      loop?: boolean;
      restart?: boolean;
      startCol?: number;
    },
  ): void {
    const state = this.resolveMotionState(requestedState);
    const nextFps = opts?.fps ?? DEFAULT_FPS[state];
    const nextLoop = opts?.loop ?? (state === 'idle' || state === 'walk');
    const targetMotion = this.motionTextures[state] ?? this.motionTextures.idle!;
    const nextRate = opts?.playbackRate ?? targetMotion.defaultPlaybackRate;

    if (state !== this.currentState || opts?.restart) {
      this.currentState = state;
      const startCol =
        opts?.startCol !== undefined
          ? Math.max(0, Math.min(targetMotion.cols - 1, Math.floor(opts.startCol)))
          : 0;
      this.currentCol = startCol;
      this.frameTimer = 0;
      this.fps = nextFps;
      this.playbackRate = nextRate;
      this.loop = nextLoop;

      const activeMotion = this.getActiveMotion();
      const activeTex = activeMotion.texture;
      if (this.material.map !== activeTex) {
        this.material.map = activeTex;
        this.material.needsUpdate = true;
      }
      if (this.depthMaterial.map !== activeTex) {
        this.depthMaterial.map = activeTex;
        this.depthMaterial.needsUpdate = true;
      }
      this.mesh.scale.set(
        (activeMotion.aspect / this.baseAspect) * this.externalScaleX,
        this.externalScaleY,
        1,
      );
      this.applyActiveUV();
      this.emitEventsForFrame(activeMotion, this.currentCol);
    } else {
      this.fps = nextFps;
      if (opts?.playbackRate !== undefined) {
        this.playbackRate = opts.playbackRate;
      }
      this.loop = nextLoop;
    }
  }

  /** Set the active 8-POV row (0=S, 1=SW, 2=W, 3=NW, 4=N, 5=NE, 6=E, 7=SE) */
  setDirection8(dir: Direction8): void {
    if (dir !== this.currentDirection) {
      this.currentDirection = dir;
      this.applyActiveUV();
    }
  }

  getDirection8(): Direction8 {
    return this.currentDirection;
  }

  /** Returns the currently playing motion state (`idle`, `walk`, `attack`, `hurt`, `skill`, `death`) */
  getCurrentState(): MotionName {
    return this.currentState;
  }

  /** Returns the active zero-based frame column on the current motion sheet */
  getFrameColumn(): number {
    return this.currentCol;
  }

  /** Returns the current rendered world-space sprite plane dimensions (including per-motion aspect scaling) */
  getWorldDimensions(): { width: number; height: number } {
    return {
      width: this.baseWorldWidth * this.mesh.scale.x,
      height: this.baseWorldHeight * this.mesh.scale.y,
    };
  }

  /** Jump to a specific column frame on the active motion + direction row */
  setFrameColumn(col: number): void {
    const active = this.getActiveMotion();
    this.currentCol = ((Math.floor(col) % active.cols) + active.cols) % active.cols;
    this.applyActiveUV();
  }

  private applyActiveUV(): void {
    const active = this.getActiveMotion();
    const safeCol = Math.max(0, Math.min(active.cols - 1, this.currentCol));

    if (active.directionMap && active.directionMap.length >= 8) {
      // Multi-row directional clip kit (e.g. 5 unique rows mapped to all 8 compass directions via row + flipX)
      const entry = active.directionMap[this.currentDirection] ?? active.directionMap[Direction8.S];
      const safeRow = Math.max(0, Math.min(active.rows - 1, entry.row));
      this.flipX = Boolean(entry.flipX);
      const cellW = 1 / active.cols;
      const cellH = 1 / active.rows;
      // WebGL flipY = true: Row 0 (top row of PNG) maps to v = 1 - cellH
      const v = 1 - (safeRow + 1) * cellH;
      if (this.flipX) {
        active.texture.repeat.set(-cellW, cellH);
        active.texture.offset.set((safeCol + 1) * cellW, v);
      } else {
        active.texture.repeat.set(cellW, cellH);
        active.texture.offset.set(safeCol * cellW, v);
      }
    } else if (active.flipHorizontalByDirection) {
      // Octopath-style 1-row L/R horizontal flip:
      // Flip horizontally when facing W, SW, NW; unflip when facing E, SE, NE, S, N.
      const facingLeft =
        this.currentDirection === Direction8.W ||
        this.currentDirection === Direction8.SW ||
        this.currentDirection === Direction8.NW;
      this.flipX = active.defaultFacing === 'left' ? !facingLeft : facingLeft;
      const cellW = 1 / active.cols;
      if (this.flipX) {
        active.texture.repeat.set(-cellW, 1);
        active.texture.offset.set((safeCol + 1) * cellW, 0);
      } else {
        active.texture.repeat.set(cellW, 1);
        active.texture.offset.set(safeCol * cellW, 0);
      }
    } else {
      this.flipX = false;
      const safeRow = Math.max(0, Math.min(active.rows - 1, this.currentDirection));
      const u = safeCol / active.cols;
      // WebGL flipY = true, so Row 0 (S, top row) maps to v = 1 - 1/8 = 0.875
      const v = 1 - (safeRow + 1) / active.rows;
      active.texture.repeat.set(1 / active.cols, 1 / active.rows);
      active.texture.offset.set(u, v);
    }
    active.texture.updateMatrix();
  }

  triggerHitFlash(duration = 0.13): void {
    this.hitFlashTimer = Math.max(this.hitFlashTimer, duration);
  }

  setStatusTint(hexColor: number): void {
    this.statusTint.setHex(hexColor);
  }

  setEmissiveGlow(hexColor: number, intensity = 1.0): void {
    this.baseEmissive.setHex(hexColor);
    this.material.emissiveIntensity = intensity;
  }

  /** Upright Y-axis billboard parallel to the global horizontal camera plane (classic HD-2D) */
  billboardToCameraYaw(cameraYaw: number): void {
    this.mesh.rotation.y = cameraYaw;
  }

  /** Billboard Y-rotation toward camera while staying upright */
  billboardToCamera(camera: THREE.Camera): void {
    const worldPos = this.mesh.getWorldPosition(_tmpPos);
    const dx = camera.position.x - worldPos.x;
    const dz = camera.position.z - worldPos.z;
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }

  update(dt: number): void {
    const active = this.getActiveMotion();
    const durations = active.frameDurationsMs;
    if (durations && durations.length === active.cols) {
      if (this.fps > 0 && this.playbackRate > 0) {
        this.frameTimer += dt * 1000 * this.playbackRate;
        let safety = 0;
        let changed = false;
        while (safety++ < 16) {
          const curDur = Math.max(16, durations[this.currentCol] ?? 83);
          if (this.frameTimer < curDur) break;
          this.frameTimer -= curDur;
          if (this.loop) {
            this.currentCol = (this.currentCol + 1) % active.cols;
            changed = true;
            this.emitEventsForFrame(active, this.currentCol);
          } else if (this.currentCol < active.cols - 1) {
            this.currentCol += 1;
            changed = true;
            this.emitEventsForFrame(active, this.currentCol);
          } else {
            this.frameTimer = 0;
            break;
          }
        }
        if (changed) {
          this.applyActiveUV();
        }
      }
    } else if (this.fps > 0) {
      this.frameTimer += dt;
      const frameDuration = 1 / this.fps;
      if (this.frameTimer >= frameDuration) {
        const steps = Math.floor(this.frameTimer / frameDuration);
        this.frameTimer -= steps * frameDuration;
        const prevCol = this.currentCol;
        if (this.loop) {
          this.currentCol = (this.currentCol + steps) % active.cols;
        } else {
          this.currentCol = Math.min(active.cols - 1, this.currentCol + steps);
        }
        if (this.currentCol !== prevCol) {
          this.applyActiveUV();
          this.emitEventsForFrame(active, this.currentCol);
        }
      }
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.material.color.setHex(0xffffff);
      this.material.emissive.setHex(0xffffff);
      this.material.emissiveIntensity = 1.6;
    } else {
      this.material.color.copy(this.baseTint).multiply(this.statusTint);
      this.material.emissive.copy(this.baseEmissive);
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.depthMaterial.dispose();
    for (const motion of ALL_SPRITE_MOTIONS) {
      this.motionTextures[motion]?.texture.dispose();
    }
  }
}

const _tmpPos = new THREE.Vector3();
