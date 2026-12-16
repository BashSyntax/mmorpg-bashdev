import * as THREE from 'three';
import {
  ALL_SPRITE_MOTIONS,
  type CharacterAtlasSet,
  type MotionName,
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
}

/**
 * Renders an 8-Directional (8-POV) multi-motion sprite sheet set (`idle`, `walk`,
 * `attack`, `hurt`, plus optional `skill` and `death`), where each motion atlas has
 * 8 POV rows (`S, SW, W, NW, N, NE, E, SE`) x N animation columns.
 *
 * Each instance clones lightweight `THREE.Texture` UV wrappers sharing the cached GPU
 * image source, guaranteeing 100% independent per-instance animation frames and 8-direction
 * rows without mutating shared texture offsets.
 */
export class SpriteAnimator {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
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
  private loop = true;
  private externalScaleX = 1;
  private externalScaleY = 1;

  private hitFlashTimer = 0;
  private baseTint = new THREE.Color(0xffffff);
  private statusTint = new THREE.Color(0xffffff);
  private baseEmissive = new THREE.Color(0x000000);

  constructor(atlasSet: CharacterAtlasSet, worldWidth: number, worldHeight: number) {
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
      cloned[motion] = { texture: tex, cols: sheet.cols, rows: sheet.rows, aspect };
    }
    this.motionTextures = cloned;
    this.baseWorldWidth = worldWidth;
    this.baseWorldHeight = worldHeight;
    this.baseAspect = Math.max(0.01, worldWidth / Math.max(0.01, worldHeight));

    const initialMotion = this.motionTextures.idle!;
    const initialTex = initialMotion.texture;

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

  /**
   * Switch active motion atlas (`idle`, `walk`, `attack`, `hurt`, `skill`, `death`).
   * Automatically swaps both `material.map` and `customDepthMaterial.map`!
   */
  play(
    requestedState: MotionName,
    opts?: { fps?: number; loop?: boolean; restart?: boolean },
  ): void {
    const state = this.resolveMotionState(requestedState);
    const nextFps = opts?.fps ?? DEFAULT_FPS[state];
    const nextLoop = opts?.loop ?? (state === 'idle' || state === 'walk');

    if (state !== this.currentState || opts?.restart) {
      this.currentState = state;
      this.currentCol = 0;
      this.frameTimer = 0;
      this.fps = nextFps;
      this.loop = nextLoop;

      const activeMotion = this.getActiveMotion();
      const activeTex = activeMotion.texture;
      activeTex.repeat.set(1 / activeMotion.cols, 1 / activeMotion.rows);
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
    } else {
      this.fps = nextFps;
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
    const safeRow = Math.max(0, Math.min(active.rows - 1, this.currentDirection));
    const u = safeCol / active.cols;
    // WebGL flipY = true, so Row 0 (S, top row) maps to v = 1 - 1/8 = 0.875
    const v = 1 - (safeRow + 1) / active.rows;
    active.texture.repeat.set(1 / active.cols, 1 / active.rows);
    active.texture.offset.set(u, v);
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
    if (this.fps > 0) {
      this.frameTimer += dt;
      const frameDuration = 1 / this.fps;
      if (this.frameTimer >= frameDuration) {
        const steps = Math.floor(this.frameTimer / frameDuration);
        this.frameTimer -= steps * frameDuration;
        if (this.loop) {
          this.currentCol = (this.currentCol + steps) % active.cols;
        } else {
          this.currentCol = Math.min(active.cols - 1, this.currentCol + steps);
        }
        this.applyActiveUV();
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
