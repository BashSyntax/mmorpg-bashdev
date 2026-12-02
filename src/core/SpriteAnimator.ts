import * as THREE from 'three';
import {
  ALL_MOTIONS,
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
};

interface ClonedMotionTexture {
  texture: THREE.Texture;
  cols: number;
  rows: number;
  aspect: number;
}

/**
 * Renders an 8-Directional (8-POV) multi-motion sprite sheet set (`idle`, `walk`,
 * `attack`, `hurt`), where each motion atlas has 8 POV rows (`S, SW, W, NW, N, NE, E, SE`)
 * x N animation columns. Never mirrors horizontally — true handedness across all 8 views!
 *
 * Uses `MeshStandardMaterial` (`alphaTest: 0.5`, `DoubleSide`, `castShadow`, `receiveShadow`)
 * paired with a synchronized `MeshDepthMaterial` so 3D ground shadows accurately match the
 * exact 8-directional silhouette and weapon swing on every frame.
 */
export class SpriteAnimator {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  private readonly depthMaterial: THREE.MeshDepthMaterial;
  private readonly motionTextures: Record<MotionName, ClonedMotionTexture>;
  private readonly baseAspect: number;

  private currentState: MotionName = 'idle';
  private currentDirection: Direction8 = Direction8.S;
  private currentCol = 0;
  private frameTimer = 0;
  private fps = DEFAULT_FPS.idle;
  private loop = true;

  private hitFlashTimer = 0;
  private baseTint = new THREE.Color(0xffffff);
  private statusTint = new THREE.Color(0xffffff);
  private baseEmissive = new THREE.Color(0x000000);

  constructor(atlasSet: CharacterAtlasSet, worldWidth: number, worldHeight: number) {
    // Clone each motion texture handle so each entity owns independent UV offset & frame
    const cloned = {} as Record<MotionName, ClonedMotionTexture>;
    for (const motion of ALL_MOTIONS) {
      const sheet = atlasSet[motion];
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
    this.baseAspect = Math.max(0.01, worldWidth / Math.max(0.01, worldHeight));

    const initialTex = this.motionTextures.idle.texture;

    const geometry = new THREE.PlaneGeometry(worldWidth, worldHeight);
    // Pivot at bottom-center so entity Y=0 rests cleanly on the arena floor
    geometry.translate(0, worldHeight * 0.5, 0);

    this.material = new THREE.MeshStandardMaterial({
      map: initialTex,
      color: new THREE.Color(0xffffff),
      alphaTest: 0.5,
      transparent: true,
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

  /**
   * Switch active motion atlas (`idle`, `walk`, `attack`, `hurt`).
   * Automatically swaps both `material.map` and `customDepthMaterial.map`!
   */
  play(
    state: MotionName,
    opts?: { fps?: number; loop?: boolean; restart?: boolean },
  ): void {
    const nextFps = opts?.fps ?? DEFAULT_FPS[state];
    const nextLoop = opts?.loop ?? (state === 'idle' || state === 'walk');

    if (state !== this.currentState || opts?.restart) {
      this.currentState = state;
      this.currentCol = 0;
      this.frameTimer = 0;
      this.fps = nextFps;
      this.loop = nextLoop;

      const activeMotion = this.motionTextures[state];
      const activeTex = activeMotion.texture;
      if (this.material.map !== activeTex) {
        this.material.map = activeTex;
        this.material.needsUpdate = true;
      }
      if (this.depthMaterial.map !== activeTex) {
        this.depthMaterial.map = activeTex;
        this.depthMaterial.needsUpdate = true;
      }
      // Match exact cell aspect ratio per motion (e.g. pendekar idle 1024x1536 vs walk/attack 887x1774)
      this.mesh.scale.x = activeMotion.aspect / this.baseAspect;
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

  /** Jump to a specific column frame on the active motion + direction row */
  setFrameColumn(col: number): void {
    const active = this.motionTextures[this.currentState];
    this.currentCol = ((Math.floor(col) % active.cols) + active.cols) % active.cols;
    this.applyActiveUV();
  }

  private applyActiveUV(): void {
    const active = this.motionTextures[this.currentState];
    const u = this.currentCol / active.cols;
    // WebGL CanvasTexture has flipY = true, so Row 0 (S, top row) maps to v = 1 - 1/8 = 0.875
    const v = 1 - (this.currentDirection + 1) / active.rows;
    active.texture.offset.set(u, v);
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

  /** Billboard Y-rotation toward camera while staying upright */
  billboardToCamera(camera: THREE.Camera): void {
    const worldPos = this.mesh.getWorldPosition(_tmpPos);
    const dx = camera.position.x - worldPos.x;
    const dz = camera.position.z - worldPos.z;
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }

  update(dt: number): void {
    const active = this.motionTextures[this.currentState];
    if (this.fps > 0) {
      this.frameTimer += dt;
      const frameDuration = 1 / this.fps;
      if (this.frameTimer >= frameDuration) {
        this.frameTimer -= frameDuration;
        if (this.currentCol + 1 < active.cols) {
          this.currentCol++;
        } else if (this.loop) {
          this.currentCol = 0;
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
    for (const motion of ALL_MOTIONS) {
      this.motionTextures[motion].texture.dispose();
    }
  }
}

const _tmpPos = new THREE.Vector3();
