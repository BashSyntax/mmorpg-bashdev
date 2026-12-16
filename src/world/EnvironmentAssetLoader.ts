import * as THREE from 'three';
import { Direction8 } from '../entities/Direction8';

export type EnvironmentCategory = 'ground' | 'trees' | 'rocks' | 'plants' | 'props' | 'buildings';
export type EnvironmentSpriteCategory = 'trees' | 'rocks' | 'plants' | 'props';

/**
 * Rendering mode for 2.5D upright environment sprites:
 * - `'single-frame'`: Smooth HD-2D billboard locked cleanly to Cell `(0, 0)` (`S` / Front view)
 *   of a `4×2` sheet (or full `1×1` image). Default for organic/symmetrical foliage & rocks
 *   (`trees/`, `rocks/`, `plants/`) to prevent silhouette morphing while orbiting 360°.
 * - `'turnaround-8dir'`: Crisp 8-direction (`S, SW, W, NW, N, NE, E, SE`) turnaround driven
 *   strictly by global `cameraYaw - worldFacingYaw` with 8 cached materials and `±5°` hysteresis.
 *   Default for directional furniture & props (`props/`).
 */
export type EnvSpriteBillboardMode = 'single-frame' | 'turnaround-8dir';

/**
 * Threshold above which a sprite PNG in `{trees,rocks,plants,props}/` is automatically
 * treated as a 4×2 8-direction turnaround sheet (`aspect >= 1.5`, e.g. 1024×512 = 2.0).
 * Square 1:1 PNGs (`aspect < 1.5`) seamlessly fall back to single-image 1×1 rendering.
 */
export const TURNAROUND_8DIR_ASPECT_THRESHOLD = 1.5;

/** Angular hysteresis half-band (`±5°`) preventing boundary flicker between 45° sectors */
export const ENV_SPRITE_HYSTERESIS_DEG = 5;
export const ENV_SPRITE_HYSTERESIS_RAD = (ENV_SPRITE_HYSTERESIS_DEG * Math.PI) / 180;

const TWO_PI = Math.PI * 2;
const SECTOR_STEP = Math.PI / 4; // 45°
const HALF_SECTOR = Math.PI / 8; // 22.5°

/**
 * Returns the default 2.5D billboard mode for each environment sprite category:
 * - `props/` → `'turnaround-8dir'` (true 8-directional furniture & landmarks)
 * - `trees/`, `rocks/`, `plants/` → `'single-frame'` (silky smooth Octopath-style billboard)
 */
export function getDefaultBillboardMode(category: EnvironmentSpriteCategory): EnvSpriteBillboardMode {
  return category === 'props' ? 'turnaround-8dir' : 'single-frame';
}

/**
 * Normalizes any angle in radians into `(-π, +π]`.
 */
export function normalizeAngle(angle: number): number {
  let a = (angle + Math.PI) % TWO_PI;
  if (a <= 0) a += TWO_PI;
  return a - Math.PI;
}

/**
 * Resolves an 8-direction environment prop's turnaround index (`0: S, 1: SW, 2: W, 3: NW,
 * 4: N, 5: NE, 6: E, 7: SE`) strictly from the camera's **global horizontal yaw** minus
 * the prop's fixed `worldFacingYaw`, with optional `±5°` angular hysteresis to eliminate
 * flickering when the camera rests near a 45° sector boundary.
 *
 * Matches `src/entities/Direction8.ts` (`Player.ts`) 1:1:
 * - `worldFacingYaw = 0` faces `+Z` (South, toward default camera at `cameraYaw = 0`).
 * - `relativeAngle = normalizeAngle(cameraYaw - worldFacingYaw)`:
 *   - `0°` → `S` (0, Front)
 *   - `+45°` → `SW` (1, Front-Left)
 *   - `+90°` → `W` (2, Left)
 *   - `+135°` → `NW` (3, Back-Left)
 *   - `±180°` → `N` (4, Back)
 *   - `-135°` → `NE` (5, Back-Right)
 *   - `-90°` → `E` (6, Right)
 *   - `-45°` → `SE` (7, Front-Right)
 */
export function resolveEnvSpriteDirection8(
  cameraYaw: number,
  worldFacingYaw: number,
  currentDir?: Direction8 | null,
  hysteresisRad = ENV_SPRITE_HYSTERESIS_RAD,
): Direction8 {
  const relativeAngle = normalizeAngle(cameraYaw - worldFacingYaw);

  if (currentDir !== undefined && currentDir !== null) {
    const currentCenter = normalizeAngle(currentDir * SECTOR_STEP);
    const deltaFromCurrent = normalizeAngle(relativeAngle - currentCenter);
    if (Math.abs(deltaFromCurrent) <= HALF_SECTOR + hysteresisRad) {
      return currentDir;
    }
  }

  const sector = ((Math.round(relativeAngle / SECTOR_STEP) % 8) + 8) % 8;
  return sector as Direction8;
}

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
  /** Fraction of cell height that is transparent below the lowest visible pixel (`alpha > 20`) */
  readonly bottomPadRatio: number;
}

/**
 * Runtime tracking handle for an 8-directional (`4×2`) upright 2.5D directional prop sprite.
 * Swaps among 8 pre-created cached materials & depthMaterials (`S, SW, W, NW, N, NE, E, SE`)
 * with zero texture-offset mutation and zero per-frame allocations as the camera orbits 360°.
 */
export interface DirectionalEnvSprite {
  readonly mesh: THREE.Mesh;
  /** Fixed world facing yaw in radians (0 = +Z South, +PI/2 = +X East, PI = -Z North, -PI/2 = -X West) */
  readonly worldFacingYaw: number;
  readonly materials: readonly THREE.MeshStandardMaterial[];
  readonly depthMaterials: readonly THREE.MeshDepthMaterial[];
  /** Null until the first global cameraYaw sync resolves the exact initial sector without hysteresis */
  currentDir: Direction8 | null;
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
  /** Override default category mode (`props` → `'turnaround-8dir'`, `trees/rocks/plants` → `'single-frame'`) */
  billboardMode?: EnvSpriteBillboardMode;
  /** Ground surface Y level (default 0 so sprites plant cleanly into terrain without hovering) */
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
  /** Enable alpha blending alongside alphaTest: 0.5 for crisp translucent pixel edges */
  transparent?: boolean;
}

export interface BuiltEnvSprite {
  readonly mesh: THREE.Mesh;
  readonly shadowMesh: THREE.Mesh | null;
  /** Non-null only for directional 8-dir turnaround props (register with WorldManager for global cameraYaw updates) */
  readonly directional: DirectionalEnvSprite | null;
}

export interface InstancedEnvPlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly phase: number;
  readonly swayAmp: number;
}

export interface InstancedEnvBatch {
  readonly spriteMesh: THREE.InstancedMesh;
  readonly shadowMesh: THREE.InstancedMesh | null;
  readonly transforms: readonly InstancedEnvPlacement[];
  readonly hasSway: boolean;
}

export interface SharedSpriteTemplate {
  readonly geometry: THREE.PlaneGeometry;
  readonly is8Dir: boolean;
  readonly mode: EnvSpriteBillboardMode;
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
  /** Batches N single-frame instances into 1 sprite InstancedMesh + 1 shadow InstancedMesh (2 draw calls total). */
  spawnInstancedBatch(placements: readonly InstancedEnvPlacement[]): InstancedEnvBatch | null;
}

interface CachedSpriteMaterialSet {
  readonly materials: readonly THREE.MeshStandardMaterial[];
  readonly depthMaterials: readonly THREE.MeshDepthMaterial[];
  readonly asset: LoadedEnvTexture;
  readonly mode: EnvSpriteBillboardMode;
  readonly isDirectional: boolean;
}

interface EnvManifestPayload {
  files?: unknown;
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
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const ENV_IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;

function normalizeAssetName(name: string): string {
  return name.replace(ENV_IMAGE_EXT_RE, '');
}

/**
 * Subtle downward grounding sink per environment sprite category so trunks, boulders,
 * stems, and prop bases embed naturally into the terrain instead of hovering by a hairline.
 */
export function getCategoryGroundSink(category: EnvironmentSpriteCategory): number {
  if (category === 'trees' || category === 'rocks') return 0.08;
  if (category === 'plants') return 0.04;
  return 0.05;
}

/**
 * Draws the active cell — Cell `(0, 0)` for `4×2` sheets, or the full image for `1×1` PNGs —
 * onto a lightweight offscreen `<canvas>` once and scans alpha from the bottom row upward
 * to find the lowest non-transparent pixel row (`alpha > 20`).
 * Returns `bottomPadRatio = emptyBottomPixels / cellHeight` in `[0, 0.45]`.
 */
function measureEnvSpriteBottomPadRatio(
  image: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number },
  cols: number,
  rows: number,
): number {
  if (typeof document === 'undefined') return 0;
  const imgW = image.naturalWidth || image.width || 0;
  const imgH = image.naturalHeight || image.height || 0;
  if (imgW <= 0 || imgH <= 0) return 0;

  const cellW = Math.max(1, Math.floor(imgW / Math.max(1, cols)));
  const cellH = Math.max(1, Math.floor(imgH / Math.max(1, rows)));

  try {
    const canvas = document.createElement('canvas');
    canvas.width = cellW;
    canvas.height = cellH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0;

    ctx.imageSmoothingEnabled = false;
    // Draw Cell (0, 0) (top-left cell for 4×2 sheets, or full image for 1×1)
    ctx.drawImage(image, 0, 0, cellW, cellH, 0, 0, cellW, cellH);
    const data = ctx.getImageData(0, 0, cellW, cellH).data;

    let lowestOpaqueRow = -1;
    for (let y = cellH - 1; y >= 0; y--) {
      const rowOffset = y * cellW * 4;
      let found = false;
      for (let x = 0; x < cellW; x++) {
        if (data[rowOffset + x * 4 + 3] > 20) {
          found = true;
          break;
        }
      }
      if (found) {
        lowestOpaqueRow = y;
        break;
      }
    }

    if (lowestOpaqueRow < 0) return 0;
    const emptyBottomPixels = cellH - 1 - lowestOpaqueRow;
    return THREE.MathUtils.clamp(emptyBottomPixels / cellH, 0, 0.45);
  } catch {
    return 0;
  }
}

/**
 * Automatic Manual Environment Sprite & Seamless Texture Loader (`public/environment/`).
 *
 * Reads the live `/environment/manifest.json` index (generated on-the-fly by Vite dev server
 * and emitted on build) so missing PNGs incur ZERO 404 errors and ZERO console spam, while
 * any PNG dropped into `public/environment/<category>/<name>.png` automatically overrides the
 * corresponding procedural 3D ground, building material, or 2.5D upright sprite on reload.
 *
 * Smart 2.5D Sprite Mode Split:
 * - **Organic / Symmetrical (`trees/`, `rocks/`, `plants/`)**: Defaults to `'single-frame'` smooth
 *   HD-2D billboard locked cleanly to Cell `(0, 0)` (`S` / Front) of a `4×2` sheet (or full `1×1`).
 * - **Directional Furniture & Props (`props/`)**: Uses 8 pre-created cached `MeshStandardMaterial`s
 *   (indices `0..7`: `S, SW, W, NW, N, NE, E, SE`) with cloned per-slice textures (never mutating UV
 *   offsets on a shared texture), driven strictly by global `cameraYaw - worldFacingYaw` + `±5°` hysteresis.
 */
export class EnvironmentAssetLoader {
  private readonly loaded = new Map<string, LoadedEnvTexture>();
  private readonly bottomPadCache = new Map<string, number>();
  private readonly tiledCloneCache = new Map<string, THREE.Texture>();
  private readonly dirSliceCache = new Map<string, THREE.Texture>();
  private readonly materialSetCache = new Map<string, CachedSpriteMaterialSet>();
  private readonly cachedMaterials = new WeakSet<THREE.Material>();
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
   * Returns `true` when `material` is a shared cached material owned by `EnvironmentAssetLoader`.
   * Callers (such as `WorldManager.disposeCurrentZone`) must NOT dispose cached materials across zone changes.
   */
  public isCachedMaterial(material: THREE.Material | null | undefined): boolean {
    return material ? this.cachedMaterials.has(material) : false;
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
   * `/environment/manifest.json` and pre-creates cached material buckets for all sprite assets.
   * Silently completes with 0 errors if none exist yet.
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
          (entry): entry is string => typeof entry === 'string' && ENV_IMAGE_EXT_RE.test(entry),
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

          let bottomPadRatio = 0;
          if (!isTileable && img) {
            const cachedPad = this.bottomPadCache.get(key);
            if (cachedPad !== undefined) {
              bottomPadRatio = cachedPad;
            } else {
              bottomPadRatio = measureEnvSpriteBottomPadRatio(
                img as CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number },
                cols,
                rows,
              );
              this.bottomPadCache.set(key, bottomPadRatio);
            }
          }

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
            bottomPadRatio,
          });

          // Pre-create cached materials (8 buckets for 4×2 directional props, 1 bucket for single-frame foliage/rocks)
          if (!isTileable) {
            const spriteCategory = category as EnvironmentSpriteCategory;
            this.createSpriteMaterialSet(spriteCategory, name);
          }
        } catch {
          // Silently fall back to procedural 3D meshes if any PNG fails to decode
        }
      }),
    );

    if (this.loaded.size > 0) {
      const summary = [...this.loaded.values()]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((item) => {
          if (item.category === 'ground' || item.category === 'buildings') return item.key;
          if (!item.is8Dir) return `${item.key} (1x1)`;
          const mode = getDefaultBillboardMode(item.category);
          return mode === 'turnaround-8dir'
            ? `${item.key} (4x2 8-dir)`
            : `${item.key} (4x2 1-dir smooth)`;
        });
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
   * Returns a cached immutable UV-sliced `THREE.Texture` clone for one direction
   * (`0..7`: S, SW, W, NW, N, NE, E, SE) of a `4×2` turnaround sheet:
   * - Row 1 (top, `v = 0.5`): `0: S (0.00)`, `1: SW (0.25)`, `2: W (0.50)`, `3: NW (0.75)`
   * - Row 2 (bottom, `v = 0.0`): `4: N (0.00)`, `5: NE (0.25)`, `6: E (0.50)`, `7: SE (0.75)`
   *
   * Never mutates `offset` on the shared base texture. For `1×1` single-image sprites,
   * returns the base texture directly.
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
      polygonOffset?: boolean;
      polygonOffsetFactor?: number;
      polygonOffsetUnits?: number;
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
      ...(opts?.polygonOffset
        ? {
            polygonOffset: true,
            polygonOffsetFactor: opts.polygonOffsetFactor ?? -2,
            polygonOffsetUnits: opts.polygonOffsetUnits ?? -2,
          }
        : {}),
    });
  }

  /**
   * Returns a cached material set for a 2.5D environment sprite:
   * - `'turnaround-8dir'` (default for `props/` with `4×2` sheets): **8 cached** `MeshStandardMaterial`s
   *   and `MeshDepthMaterial`s (`0..7` for `S, SW, W, NW, N, NE, E, SE`), each bound to its own cloned
   *   texture slice with fixed `repeat(1/4, 1/2)` and exact `(col, row)` offset.
   * - `'single-frame'` (default for `trees/`, `rocks/`, `plants/`, or any `1×1` PNG): **1 cached**
   *   `MeshStandardMaterial` and `MeshDepthMaterial` locked cleanly to Cell `(0, 0)` (`Direction8.S`)
   *   of a `4×2` sheet (or the full `1×1` image).
   */
  public createSpriteMaterialSet(
    category: EnvironmentSpriteCategory,
    name: string,
    opts?: {
      billboardMode?: EnvSpriteBillboardMode;
      tintHex?: string;
      emissive?: string;
      emissiveIntensity?: number;
      transparent?: boolean;
    },
  ): CachedSpriteMaterialSet | null {
    const asset = this.get(category, name);
    if (!asset) return null;

    const requestedMode = opts?.billboardMode ?? getDefaultBillboardMode(category);
    const isDirectional = asset.is8Dir && requestedMode === 'turnaround-8dir';
    const effectiveMode: EnvSpriteBillboardMode = isDirectional ? 'turnaround-8dir' : 'single-frame';

    const tintKey = (opts?.tintHex ?? '#ffffff').toLowerCase();
    const emissiveKey = (opts?.emissive ?? '').toLowerCase();
    const emissiveInt = opts?.emissive ? (opts.emissiveIntensity ?? 0.35) : 0;
    const transKey = opts?.transparent ? '1' : '0';
    const cacheKey = `${asset.key}|${effectiveMode}|${tintKey}|${emissiveKey}|${emissiveInt}|t${transKey}`;

    const cached = this.materialSetCache.get(cacheKey);
    if (cached) return cached;

    const bucketCount = isDirectional ? 8 : 1;
    const materials: THREE.MeshStandardMaterial[] = [];
    const depthMaterials: THREE.MeshDepthMaterial[] = [];

    for (let d = 0; d < bucketCount; d++) {
      // Cell (0, 0) = Direction8.S for single-frame 4×2 sheets, or full texture for 1×1 PNGs
      const sliceTex = this.getDirectionSliceTexture(asset, d as Direction8);
      const mat = new THREE.MeshStandardMaterial({
        map: sliceTex,
        color: new THREE.Color(opts?.tintHex ?? '#ffffff'),
        alphaTest: 0.5,
        transparent: opts?.transparent ?? false,
        depthWrite: true,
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
      this.cachedMaterials.add(mat);
      this.cachedMaterials.add(depthMat);
      materials.push(mat);
      depthMaterials.push(depthMat);
    }

    const result: CachedSpriteMaterialSet = {
      materials,
      depthMaterials,
      asset,
      mode: effectiveMode,
      isDirectional,
    };
    this.materialSetCache.set(cacheKey, result);
    return result;
  }

  /**
   * Creates a soft circular ground shadow mesh placed flat beneath a 2.5D upright environment sprite
   * at `groundY + 0.02` with `depthWrite: false` and `polygonOffset: true` so it never Z-fights.
   */
  public createGroundShadow(
    x: number,
    z: number,
    radius: number,
    opacity = 0.34,
    groundY = 0,
  ): THREE.Mesh {
    if (!this.softShadowTex && typeof document !== 'undefined') {
      this.softShadowTex = createSoftShadowTexture();
    }
    const geo = new THREE.PlaneGeometry(radius * 2.15, radius * 2.15);
    const mat = new THREE.MeshBasicMaterial({
      ...(this.softShadowTex ? { map: this.softShadowTex } : { color: 0x0b0a14 }),
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, groundY + 0.02, z);
    mesh.renderOrder = 1;
    return mesh;
  }

  /**
   * Builds a complete bottom-anchored (`y = 0`) 2.5D upright billboard sprite mesh + soft ground shadow.
   * Automatically compensates for transparent bottom PNG padding (`bottomPadRatio * spriteHeight`)
   * plus a subtle category grounding sink so trunks, boulders, stems, and props plant firmly into the ground.
   * - `props/` (`4×2`): uses 8 cached materials and returns a `directional` handle for global `cameraYaw` updates.
   * - `trees/`, `rocks/`, `plants/` (or `1×1` PNGs): locks cleanly to Cell `(0, 0)` (`S`) smooth billboard mode.
   * Returns `null` if the requested `.png` does not exist yet.
   */
  public createBillboardSprite(opts: SpritePlacementOptions): BuiltEnvSprite | null {
    const matSet = this.createSpriteMaterialSet(opts.category, opts.name, {
      billboardMode: opts.billboardMode,
      tintHex: opts.tintHex,
      emissive: opts.emissive,
      emissiveIntensity: opts.emissiveIntensity,
      transparent: opts.transparent,
    });
    if (!matSet) return null;

    const clampedAspect = THREE.MathUtils.clamp(matSet.asset.cellAspect, 0.35, 2.8);
    const width = opts.worldWidth ?? opts.worldHeight * clampedAspect;
    const height = opts.worldHeight;
    const groundSink = getCategoryGroundSink(opts.category);
    const bottomPadShift = matSet.asset.bottomPadRatio * height + groundSink;

    const geo = new THREE.PlaneGeometry(width, height);
    // Anchor visible bottom pixels firmly into ground level (y = 0) with zero transparent-padding gap
    geo.translate(0, height * 0.5 - bottomPadShift, 0);

    const groundY = opts.yOffset ?? 0;
    const worldFacingYaw = opts.worldFacingYaw ?? 0;
    const initialDir = matSet.isDirectional
      ? resolveEnvSpriteDirection8(0, worldFacingYaw)
      : Direction8.S;

    const mesh = new THREE.Mesh(geo, matSet.materials[initialDir]);
    mesh.position.set(opts.x, groundY, opts.z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.customDepthMaterial = matSet.depthMaterials[initialDir];

    const shadowRadius = opts.shadowRadius ?? 0;
    const shadowMesh =
      shadowRadius > 0
        ? this.createGroundShadow(opts.x, opts.z, shadowRadius, opts.shadowOpacity ?? 0.34, groundY)
        : null;

    const directional: DirectionalEnvSprite | null = matSet.isDirectional
      ? {
          mesh,
          worldFacingYaw,
          materials: matSet.materials,
          depthMaterials: matSet.depthMaterials,
          currentDir: null,
        }
      : null;

    return { mesh, shadowMesh, directional };
  }

  /**
   * Creates a shared geometry + cached material-bucket template for spawning many instances
   * of the same 2.5D environment sprite (e.g. trees, boulders, crystals, mushrooms, benches, fences)
   * with minimal GPU overhead, automatic bottom-padding grounding, zero UV mutation, and parallel cameraYaw billboarding.
   * Returns `null` if the requested `.png` does not exist yet.
   */
  public createSharedSpriteTemplate(opts: {
    category: EnvironmentSpriteCategory;
    name: string;
    baseHeight: number;
    baseWidth?: number;
    billboardMode?: EnvSpriteBillboardMode;
    baseShadowRadius?: number;
    shadowOpacity?: number;
    tintHex?: string;
    emissive?: string;
    emissiveIntensity?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
    transparent?: boolean;
  }): SharedSpriteTemplate | null {
    const matSet = this.createSpriteMaterialSet(opts.category, opts.name, {
      billboardMode: opts.billboardMode,
      tintHex: opts.tintHex,
      emissive: opts.emissive,
      emissiveIntensity: opts.emissiveIntensity,
      transparent: opts.transparent,
    });
    if (!matSet) return null;

    const clampedAspect = THREE.MathUtils.clamp(matSet.asset.cellAspect, 0.35, 2.8);
    const width = opts.baseWidth ?? opts.baseHeight * clampedAspect;
    const height = opts.baseHeight;
    const groundSink = getCategoryGroundSink(opts.category);
    const bottomPadShift = matSet.asset.bottomPadRatio * height + groundSink;

    const geometry = new THREE.PlaneGeometry(width, height);
    // Shift vertical anchor downward by bottomPadRatio * height + groundSink so every scaled instance sits rooted at y = 0
    geometry.translate(0, height * 0.5 - bottomPadShift, 0);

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
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    }

    const castShadow = opts.castShadow ?? true;
    const receiveShadow = opts.receiveShadow ?? true;
    const isDirectional = matSet.isDirectional;

    return {
      geometry,
      is8Dir: isDirectional,
      mode: matSet.mode,
      materials: matSet.materials,
      depthMaterials: matSet.depthMaterials,
      shadowGeometry,
      shadowMaterial,
      aspect: clampedAspect,
      spawn: (
        x: number,
        z: number,
        scale = 1,
        yOffset = 0,
        worldFacingYaw = 0,
      ): BuiltEnvSprite => {
        const initialDir = isDirectional
          ? resolveEnvSpriteDirection8(0, worldFacingYaw)
          : Direction8.S;
        const mesh = new THREE.Mesh(geometry, matSet.materials[initialDir]);
        mesh.position.set(x, yOffset, z);
        mesh.scale.setScalar(scale);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        mesh.customDepthMaterial = matSet.depthMaterials[initialDir];

        let shadowMesh: THREE.Mesh | null = null;
        if (shadowGeometry && shadowMaterial) {
          shadowMesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
          shadowMesh.rotation.x = -Math.PI / 2;
          shadowMesh.position.set(x, yOffset + 0.02, z);
          shadowMesh.scale.setScalar(scale);
          shadowMesh.renderOrder = 1;
        }

        const directional: DirectionalEnvSprite | null = isDirectional
          ? {
              mesh,
              worldFacingYaw,
              materials: matSet.materials,
              depthMaterials: matSet.depthMaterials,
              currentDir: null,
            }
          : null;

        return { mesh, shadowMesh, directional };
      },
      spawnInstancedBatch: (
        placements: readonly InstancedEnvPlacement[],
      ): InstancedEnvBatch | null => {
        if (isDirectional || placements.length === 0) return null;
        const count = placements.length;
        const spriteMesh = new THREE.InstancedMesh(geometry, matSet.materials[Direction8.S], count);
        spriteMesh.castShadow = castShadow;
        spriteMesh.receiveShadow = receiveShadow;
        spriteMesh.customDepthMaterial = matSet.depthMaterials[Direction8.S];
        spriteMesh.frustumCulled = false;

        let shadowMesh: THREE.InstancedMesh | null = null;
        if (shadowGeometry && shadowMaterial) {
          shadowMesh = new THREE.InstancedMesh(shadowGeometry, shadowMaterial, count);
          shadowMesh.renderOrder = 1;
          shadowMesh.frustumCulled = false;
        }

        const dummy = new THREE.Object3D();
        let hasSway = false;
        for (let i = 0; i < count; i++) {
          const p = placements[i];
          if (p.swayAmp > 0) hasSway = true;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          spriteMesh.setMatrixAt(i, dummy.matrix);

          if (shadowMesh) {
            dummy.position.set(p.x, p.y + 0.02, p.z);
            dummy.rotation.set(-Math.PI / 2, 0, 0);
            dummy.scale.setScalar(p.scale);
            dummy.updateMatrix();
            shadowMesh.setMatrixAt(i, dummy.matrix);
          }
        }
        spriteMesh.instanceMatrix.needsUpdate = true;
        if (shadowMesh) shadowMesh.instanceMatrix.needsUpdate = true;

        return { spriteMesh, shadowMesh, transforms: placements, hasSway };
      },
    };
  }
}
