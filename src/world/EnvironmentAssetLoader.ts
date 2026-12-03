import * as THREE from 'three';
import { Direction8 } from '../entities/Direction8';

export type EnvironmentCategory = 'ground' | 'trees' | 'rocks' | 'plants' | 'props' | 'buildings';
export type EnvironmentSpriteCategory = 'trees' | 'rocks' | 'plants' | 'props';

/**
 * Threshold above which a sprite PNG in `{trees,rocks,plants,props}/` is automatically
 * treated as a 4×2 8-direction turnaround sheet (`aspect >= 1.5`, e.g. 1024×512 = 2.0).
 * Square 1:1 PNGs (`aspect < 1.5`) seamlessly fall back to single-image 1×1 rendering.
 */
export const TURNAROUND_8DIR_ASPECT_THRESHOLD = 1.5;

export interface LoadedEnvTexture {
  readonly key: string;
  readonly category: EnvironmentCategory;
  readonly name: string;
  readonly texture: THREE.Texture;
  readonly width: number;
  readonly height: number;
  /** Overall PNG width / height ratio */
  readonly aspect: number;
  /** True when the PNG is sliced as a 4 columns × 2 rows (8-direction) turnaround sheet */
  readonly is8Dir: boolean;
  readonly cols: number;
  readonly rows: number;
  /** Single cell aspect ratio `(width / cols) / (height / rows)` */
  readonly cellAspect: number;
}

/**
 * Runtime tracking handle for an 8-directional (`4×2`) upright 2.5D environment sprite.
 * Swaps among 8 shared direction-bucket materials & depthMaterials (`S, SW, W, NW, N, NE, E, SE`)
 * with zero per-frame allocations as the player orbits the 360° camera.
 */
export interface DirectionalEnvSprite {
  readonly mesh: THREE.Mesh;
  /** Fixed world facing yaw in radians (0 = +Z South, +PI/2 = +X East, PI = -Z North, -PI/2 = -X West) */
  readonly worldFacingYaw: number;
  readonly facingX: number;
  readonly facingZ: number;
  readonly materials: readonly THREE.MeshStandardMaterial[];
  readonly depthMaterials: readonly THREE.MeshDepthMaterial[];
  currentDir: Direction8;
}

export interface SpritePlacementOptions {
  category: EnvironmentSpriteCategory;
  name: string;
  x: number;
  z: number;
  /** Target world height in 3D units (width automatically matches single-cell aspect ratio) */
  worldHeight: number;
  /** Optional explicit world width override; if omitted, computed from worldHeight * cellAspect */
  worldWidth?: number;
  /** Fixed world facing yaw in radians (0 = faces +Z South toward default camera) */
  worldFacingYaw?: number;
  /** Ground vertical offset (default 0.02 so bottom rests cleanly on terrain) */
  yOffset?: number;
  /** Soft circular ground shadow radius (0 = omit ground shadow, e.g. tiny grass tufts) */
  shadowRadius?: number;
  /** Ground shadow opacity (default 0.34) */
  shadowOpacity?: number;
  /** Optional subtle emissive tint (useful for glowing crystals, mushrooms, lanterns) */
  emissive?: string;
  emissiveIntensity?: number;
  /** Optional color multiplier tint (default #ffffff preserves exact PNG colors) */
  tintHex?: string;
  /** Cast directional 3D shadow silhouette (default true) */
  castShadow?: boolean;
  /** Receive directional 3D shadows (default true) */
  receiveShadow?: boolean;
}

export interface BuiltEnvSprite {
  readonly mesh: THREE.Mesh;
  readonly shadowMesh: THREE.Mesh | null;
  /** Non-null when backed by a 4×2 8-direction turnaround sheet (register with WorldManager for 360° updates) */
  readonly directional: DirectionalEnvSprite | null;
}

export interface SharedSpriteTemplate {
  readonly geometry: THREE.PlaneGeometry;
  readonly is8Dir: boolean;
  readonly materials: readonly THREE.MeshStandardMaterial[];
  readonly depthMaterials: readonly THREE.MeshDepthMaterial[];
  readonly shadowGeometry: THREE.PlaneGeometry | null;
  readonly shadowMaterial: THREE.MeshBasicMaterial | null;
  readonly aspect: number;
  spawn(
    x: number,
    z: number,
    scale?: number,
    yOffset?: number,
    worldFacingYaw?: number,
  ): BuiltEnvSprite;
}

interface EnvManifestPayload {
  files?: unknown;
}

/**
 * Resolves an environment object's fixed world facing vector `(facingX, facingZ)` into one of
 * the 8 turnaround directions (`0: S, 1: SW, 2: W, 3: NW, 4: N, 5: NE, 6: E, 7: SE`) relative to
 * the horizontal view vector from camera `(camX, camZ)` toward the object `(objX, objZ)`.
 *
 * Uses the exact same `Math.atan2(-dotRight, -dotForward)` convention as `src/entities/Direction8.ts`
 * so environment props rotate in 100% visual harmony with Player, NPC, and Monster sprites.
 */
export function resolveEnvSpriteDirection8(
  facingX: number,
  facingZ: number,
  objX: number,
  objZ: number,
  camX: number,
  camZ: number,
): Direction8 {
  let fwdX = objX - camX;
  let fwdZ = objZ - camZ;
  const lenSq = fwdX * fwdX + fwdZ * fwdZ;
  if (lenSq < 1e-6) {
    fwdX = 0;
    fwdZ = -1;
  } else {
    const invLen = 1 / Math.sqrt(lenSq);
    fwdX *= invLen;
    fwdZ *= invLen;
  }

  // Orthonormal camera-to-object right vector: forward × worldUp(0, 1, 0) = (-fwdZ, 0, fwdX)
  const rightX = -fwdZ;
  const rightZ = fwdX;

  const dotRight = facingX * rightX + facingZ * rightZ;
  const dotForward = facingX * fwdX + facingZ * fwdZ;

  // 0 rad = S (front toward camera), +pi/2 = W (left), +-pi = N (back), -pi/2 = E (right)
  const angle = Math.atan2(-dotRight, -dotForward);
  const sector = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return sector as Direction8;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, size * 0.08, half, half, half);
    grad.addColorStop(0, 'rgba(8, 7, 16, 0.72)');
    grad.addColorStop(0.55, 'rgba(8, 7, 16, 0.38)');
    grad.addColorStop(0.85, 'rgba(8, 7, 16, 0.12)');
    grad.addColorStop(1, 'rgba(8, 7, 16, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function normalizeAssetName(name: string): string {
  return name.endsWith('.png') ? name.slice(0, -4) : name;
}

/**
 * Automatic Manual Environment Sprite & Seamless Texture Loader (`public/environment/`).
 *
 * Reads the live `/environment/manifest.json` index (generated on-the-fly by Vite dev server
 * and emitted on build) so missing PNGs incur ZERO 404 errors and ZERO console spam, while
 * any PNG dropped into `public/environment/<category>/<name>.png` automatically overrides the
 * corresponding procedural 3D ground, building material, or 2.5D upright sprite on reload.
 *
 * Supports both:
 * - **8-Direction `4×2` Turnaround Sheets** (`aspect >= 1.5`): Sliced into 8 shared direction
 *   buckets (`Row 1: S, SW, W, NW · Row 2: N, NE, E, SE`) for high-performance 360° camera orbiting.
 * - **Single-Image `1×1` Sprites** (`aspect < 1.5`): Seamless fallback without UV slicing distortion.
 */
export class EnvironmentAssetLoader {
  private readonly loaded = new Map<string, LoadedEnvTexture>();
  private readonly tiledCloneCache = new Map<string, THREE.Texture>();
  private readonly dirSliceCache = new Map<string, THREE.Texture>();
  private softShadowTex: THREE.CanvasTexture | null = null;

  public get loadedCount(): number {
    return this.loaded.size;
  }

  public listLoadedKeys(): string[] {
    return [...this.loaded.keys()].sort();
  }

  public has(category: EnvironmentCategory, name: string): boolean {
    return this.loaded.has(`${category}/${normalizeAssetName(name)}`);
  }

  public get(category: EnvironmentCategory, name: string): LoadedEnvTexture | null {
    return this.loaded.get(`${category}/${normalizeAssetName(name)}`) ?? null;
  }

  /**
   * Pick the first available manual asset from an ordered candidate list
   * (e.g. `pickFirst('ground', ['stone-path', 'town-cobble'])`).
   */
  public pickFirst(
    category: EnvironmentCategory,
    candidates: readonly string[],
  ): LoadedEnvTexture | null {
    for (const candidate of candidates) {
      const hit = this.get(category, candidate);
      if (hit) return hit;
    }
    return null;
  }

  /**
   * Preloads all currently present PNG files in `public/environment/` based on
   * `/environment/manifest.json`. Silently completes with 0 errors if none exist yet.
   */
  public async preloadAll(manager?: THREE.LoadingManager): Promise<void> {
    if (typeof fetch === 'undefined') return;

    let files: string[] = [];
    try {
      const res = await fetch('/environment/manifest.json', { cache: 'no-store' });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('json')) return;
      const payload = (await res.json()) as EnvManifestPayload;
      if (Array.isArray(payload.files)) {
        files = payload.files.filter(
          (entry): entry is string => typeof entry === 'string' && entry.endsWith('.png'),
        );
      }
    } catch {
      return;
    }

    if (files.length === 0) return;

    const loader = manager ? new THREE.TextureLoader(manager) : new THREE.TextureLoader();

    await Promise.all(
      files.map(async (relFile) => {
        const slashIdx = relFile.indexOf('/');
        if (slashIdx <= 0) return;
        const category = relFile.slice(0, slashIdx) as EnvironmentCategory;
        const fileName = relFile.slice(slashIdx + 1);
        const name = normalizeAssetName(fileName);
        const key = `${category}/${name}`;
        const url = `/environment/${encodeURIComponent(category)}/${encodeURIComponent(fileName)}`;

        try {
          const texture = await loader.loadAsync(url);
          const isTileable = category === 'ground' || category === 'buildings';

          texture.magFilter = THREE.NearestFilter;
          texture.minFilter = THREE.NearestFilter;
          texture.generateMipmaps = false;
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.wrapS = isTileable ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          texture.wrapT = isTileable ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          texture.needsUpdate = true;

          const img = texture.image as { width?: number; height?: number } | undefined;
          const width = img?.width ?? 0;
          const height = img?.height ?? 0;
          if (width <= 0 || height <= 0) {
            texture.dispose();
            return;
          }

          const aspect = width / height;
          const is8Dir = !isTileable && aspect >= TURNAROUND_8DIR_ASPECT_THRESHOLD;
          const cols = is8Dir ? 4 : 1;
          const rows = is8Dir ? 2 : 1;
          const cellAspect = width / cols / (height / rows);

          this.loaded.set(key, {
            key,
            category,
            name,
            texture,
            width,
            height,
            aspect,
            is8Dir,
            cols,
            rows,
            cellAspect,
          });
        } catch {
          // Silently fall back to procedural 3D meshes if any PNG fails to decode
        }
      }),
    );

    if (this.loaded.size > 0) {
      const summary = [...this.loaded.values()]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((item) => (item.is8Dir ? `${item.key} (4x2 8-dir)` : item.key));
      console.info(
        `[EnvironmentAssetLoader] Loaded ${this.loaded.size} manual environment asset(s):`,
        summary,
      );
    }
  }

  /**
   * Returns a cached `THREE.Texture` clone configured with `RepeatWrapping`, `NearestFilter`,
   * `SRGBColorSpace`, and the requested UV tiling repeat `(repeatX, repeatY)`.
   * Returns `null` if the PNG does not exist yet.
   */
  public getTiledTexture(
    category: 'ground' | 'buildings',
    name: string,
    repeatX: number,
    repeatY: number,
  ): THREE.Texture | null {
    const base = this.get(category, name);
    if (!base) return null;

    const rx = Math.max(0.25, Math.round(repeatX * 100) / 100);
    const ry = Math.max(0.25, Math.round(repeatY * 100) / 100);
    const cacheKey = `${base.key}@${rx}x${ry}`;
    const cached = this.tiledCloneCache.get(cacheKey);
    if (cached) return cached;

    const clone = base.texture.clone();
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.magFilter = THREE.NearestFilter;
    clone.minFilter = THREE.NearestFilter;
    clone.generateMipmaps = false;
    clone.colorSpace = THREE.SRGBColorSpace;
    clone.repeat.set(rx, ry);
    clone.needsUpdate = true;

    this.tiledCloneCache.set(cacheKey, clone);
    return clone;
  }

  /**
   * Returns a cached UV-sliced `THREE.Texture` for one direction (`0..7`: S, SW, W, NW, N, NE, E, SE)
   * of a `4×2` turnaround sheet:
   * - Row 1 (top, `v = 0.5`): `0: S (0.00)`, `1: SW (0.25)`, `2: W (0.50)`, `3: NW (0.75)`
   * - Row 2 (bottom, `v = 0.0`): `4: N (0.00)`, `5: NE (0.25)`, `6: E (0.50)`, `7: SE (0.75)`
   *
   * For `1×1` single-image sprites, returns the base texture directly.
   */
  public getDirectionSliceTexture(asset: LoadedEnvTexture, dir: Direction8): THREE.Texture {
    if (!asset.is8Dir) return asset.texture;

    const cacheKey = `${asset.key}@dir:${dir}`;
    const cached = this.dirSliceCache.get(cacheKey);
    if (cached) return cached;

    const col = dir % 4;
    const isTopRow = dir < 4;

    const clone = asset.texture.clone();
    clone.magFilter = THREE.NearestFilter;
    clone.minFilter = THREE.NearestFilter;
    clone.generateMipmaps = false;
    clone.colorSpace = THREE.SRGBColorSpace;
    clone.wrapS = THREE.ClampToEdgeWrapping;
    clone.wrapT = THREE.ClampToEdgeWrapping;
    clone.repeat.set(1 / 4, 1 / 2);
    // WebGL flipY = true: top row -> v = 0.5, bottom row -> v = 0.0
    clone.offset.set(col / 4, isTopRow ? 0.5 : 0.0);
    clone.needsUpdate = true;

    this.dirSliceCache.set(cacheKey, clone);
    return clone;
  }

  /**
   * Creates a crisp pixel-art `MeshStandardMaterial` using a manual seamless ground/building PNG
   * with proper UV tiling (`repeatX`, `repeatY`). Returns `null` when the PNG is missing.
   */
  public createTiledMaterial(
    category: 'ground' | 'buildings',
    candidates: string | readonly string[],
    repeatX: number,
    repeatY: number,
    opts?: {
      tintHex?: string;
      roughness?: number;
      metalness?: number;
    },
  ): THREE.MeshStandardMaterial | null {
    const list = typeof candidates === 'string' ? [candidates] : candidates;
    let tiledTex: THREE.Texture | null = null;
    for (const candidate of list) {
      tiledTex = this.getTiledTexture(category, candidate, repeatX, repeatY);
      if (tiledTex) break;
    }
    if (!tiledTex) return null;

    return new THREE.MeshStandardMaterial({
      map: tiledTex,
      roughness: opts?.roughness ?? 0.92,
      metalness: opts?.metalness ?? 0.02,
      ...(opts?.tintHex ? { color: new THREE.Color(opts.tintHex) } : {}),
    });
  }

  /**
   * Builds either 8 pre-sliced direction material buckets (for `4×2` turnaround sheets) or
   * 1 material (for `1×1` fallback sprites), paired with matching alpha-tested `MeshDepthMaterial`s.
   */
  public createSpriteMaterialSet(
    category: EnvironmentSpriteCategory,
    name: string,
    opts?: {
      tintHex?: string;
      emissive?: string;
      emissiveIntensity?: number;
    },
  ): {
    materials: THREE.MeshStandardMaterial[];
    depthMaterials: THREE.MeshDepthMaterial[];
    asset: LoadedEnvTexture;
  } | null {
    const asset = this.get(category, name);
    if (!asset) return null;

    const bucketCount = asset.is8Dir ? 8 : 1;
    const materials: THREE.MeshStandardMaterial[] = [];
    const depthMaterials: THREE.MeshDepthMaterial[] = [];

    for (let d = 0; d < bucketCount; d++) {
      const sliceTex = this.getDirectionSliceTexture(asset, d as Direction8);
      const mat = new THREE.MeshStandardMaterial({
        map: sliceTex,
        color: new THREE.Color(opts?.tintHex ?? '#ffffff'),
        alphaTest: 0.5,
        transparent: true,
        side: THREE.DoubleSide,
        fog: false,
        roughness: 1.0,
        metalness: 0.0,
        ...(opts?.emissive
          ? {
              emissive: new THREE.Color(opts.emissive),
              emissiveIntensity: opts.emissiveIntensity ?? 0.35,
            }
          : {}),
      });
      const depthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: sliceTex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      materials.push(mat);
      depthMaterials.push(depthMat);
    }

    return { materials, depthMaterials, asset };
  }

  /**
   * Creates a soft circular ground shadow mesh placed beneath a 2.5D upright environment sprite.
   */
  public createGroundShadow(x: number, z: number, radius: number, opacity = 0.34): THREE.Mesh {
    if (!this.softShadowTex && typeof document !== 'undefined') {
      this.softShadowTex = createSoftShadowTexture();
    }
    const geo = new THREE.PlaneGeometry(radius * 2.15, radius * 2.15);
    const mat = new THREE.MeshBasicMaterial({
      ...(this.softShadowTex ? { map: this.softShadowTex } : { color: 0x0b0a14 }),
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.045, z);
    mesh.renderOrder = 1;
    return mesh;
  }

  /**
   * Builds a complete bottom-anchored (`y = 0`) 2.5D upright billboard sprite mesh + soft ground shadow.
   * Automatically uses 8-direction `4×2` slicing when `aspect >= 1.5` (returning a `directional` handle
   * for 360° camera-angle updates) or displays cleanly as `1×1` single-image fallback.
   * Returns `null` if the requested `.png` does not exist yet.
   */
  public createBillboardSprite(opts: SpritePlacementOptions): BuiltEnvSprite | null {
    const matSet = this.createSpriteMaterialSet(opts.category, opts.name, {
      tintHex: opts.tintHex,
      emissive: opts.emissive,
      emissiveIntensity: opts.emissiveIntensity,
    });
    if (!matSet) return null;

    const clampedAspect = THREE.MathUtils.clamp(matSet.asset.cellAspect, 0.35, 2.8);
    const width = opts.worldWidth ?? opts.worldHeight * clampedAspect;
    const height = opts.worldHeight;

    const geo = new THREE.PlaneGeometry(width, height);
    // Anchor bottom edge strictly at y = 0 so the sprite stands flush on the ground
    geo.translate(0, height * 0.5, 0);

    const mesh = new THREE.Mesh(geo, matSet.materials[0]);
    mesh.position.set(opts.x, opts.yOffset ?? 0.02, opts.z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.customDepthMaterial = matSet.depthMaterials[0];

    const shadowRadius = opts.shadowRadius ?? 0;
    const shadowMesh =
      shadowRadius > 0
        ? this.createGroundShadow(opts.x, opts.z, shadowRadius, opts.shadowOpacity ?? 0.34)
        : null;

    const worldFacingYaw = opts.worldFacingYaw ?? 0;
    const directional: DirectionalEnvSprite | null = matSet.asset.is8Dir
      ? {
          mesh,
          worldFacingYaw,
          facingX: Math.sin(worldFacingYaw),
          facingZ: Math.cos(worldFacingYaw),
          materials: matSet.materials,
          depthMaterials: matSet.depthMaterials,
          currentDir: Direction8.S,
        }
      : null;

    return { mesh, shadowMesh, directional };
  }

  /**
   * Creates a shared geometry + 8-direction material-bucket template for spawning many instances
   * of the same 2.5D environment sprite (e.g. 46 trees, 30 boulders, 44 crystals, 36 mushrooms)
   * with minimal GPU overhead while giving every instance independent `worldFacingYaw`, smooth
   * 360° 8-direction switching, Y-axis billboarding, and wind sway.
   * Returns `null` if the requested `.png` does not exist yet.
   */
  public createSharedSpriteTemplate(opts: {
    category: EnvironmentSpriteCategory;
    name: string;
    baseHeight: number;
    baseWidth?: number;
    baseShadowRadius?: number;
    shadowOpacity?: number;
    tintHex?: string;
    emissive?: string;
    emissiveIntensity?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
  }): SharedSpriteTemplate | null {
    const matSet = this.createSpriteMaterialSet(opts.category, opts.name, {
      tintHex: opts.tintHex,
      emissive: opts.emissive,
      emissiveIntensity: opts.emissiveIntensity,
    });
    if (!matSet) return null;

    const clampedAspect = THREE.MathUtils.clamp(matSet.asset.cellAspect, 0.35, 2.8);
    const width = opts.baseWidth ?? opts.baseHeight * clampedAspect;
    const height = opts.baseHeight;

    const geometry = new THREE.PlaneGeometry(width, height);
    geometry.translate(0, height * 0.5, 0);

    const baseShadowRadius = opts.baseShadowRadius ?? 0;
    let shadowGeometry: THREE.PlaneGeometry | null = null;
    let shadowMaterial: THREE.MeshBasicMaterial | null = null;
    if (baseShadowRadius > 0) {
      if (!this.softShadowTex && typeof document !== 'undefined') {
        this.softShadowTex = createSoftShadowTexture();
      }
      shadowGeometry = new THREE.PlaneGeometry(baseShadowRadius * 2.15, baseShadowRadius * 2.15);
      shadowMaterial = new THREE.MeshBasicMaterial({
        ...(this.softShadowTex ? { map: this.softShadowTex } : { color: 0x0b0a14 }),
        transparent: true,
        opacity: opts.shadowOpacity ?? 0.34,
        depthWrite: false,
      });
    }

    const castShadow = opts.castShadow ?? true;
    const receiveShadow = opts.receiveShadow ?? true;
    const is8Dir = matSet.asset.is8Dir;

    return {
      geometry,
      is8Dir,
      materials: matSet.materials,
      depthMaterials: matSet.depthMaterials,
      shadowGeometry,
      shadowMaterial,
      aspect: clampedAspect,
      spawn: (
        x: number,
        z: number,
        scale = 1,
        yOffset = 0.02,
        worldFacingYaw = 0,
      ): BuiltEnvSprite => {
        const mesh = new THREE.Mesh(geometry, matSet.materials[0]);
        mesh.position.set(x, yOffset, z);
        mesh.scale.setScalar(scale);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        mesh.customDepthMaterial = matSet.depthMaterials[0];

        let shadowMesh: THREE.Mesh | null = null;
        if (shadowGeometry && shadowMaterial) {
          shadowMesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
          shadowMesh.rotation.x = -Math.PI / 2;
          shadowMesh.position.set(x, 0.045, z);
          shadowMesh.scale.setScalar(scale);
          shadowMesh.renderOrder = 1;
        }

        const directional: DirectionalEnvSprite | null = is8Dir
          ? {
              mesh,
              worldFacingYaw,
              facingX: Math.sin(worldFacingYaw),
              facingZ: Math.cos(worldFacingYaw),
              materials: matSet.materials,
              depthMaterials: matSet.depthMaterials,
              currentDir: Direction8.S,
            }
          : null;

        return { mesh, shadowMesh, directional };
      },
    };
  }
}
