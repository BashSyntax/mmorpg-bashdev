import * as THREE from 'three';

export type MotionName = 'idle' | 'walk' | 'attack' | 'hurt';

export const ALL_MOTIONS: readonly MotionName[] = ['idle', 'walk', 'attack', 'hurt'];

export interface SpriteSheetAsset {
  texture: THREE.CanvasTexture;
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  source: 'png' | 'procedural';
}

/** 1 sprite sheet atlas per motion (each atlas = 8 POV rows x N animation columns) */
export type CharacterAtlasSet = Record<MotionName, SpriteSheetAsset>;

export interface ChromaKeyOptions {
  /** Animation frames per row (default 4) */
  cols?: number;
  /** Direction POV rows (default 8: S, SW, W, NW, N, NE, E, SE) */
  rows?: number;
  /** Euclidean RGB tolerance around background / #FF00FF key color (default 62) */
  tolerance?: number;
  /** Extra cleanup pass for semi-magenta anti-aliased fringes (default true) */
  stripMagentaFringe?: boolean;
}

type PixelCanvas = OffscreenCanvas | HTMLCanvasElement;
type PixelCtx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function createOffscreenCanvas(width: number, height: number): {
  canvas: PixelCanvas;
  ctx: PixelCtx;
} {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/**
 * Strips the solid background color (top-left pixel color AND pure #FF00FF magenta
 * within tolerance) on an offscreen canvas by setting matching pixels to alpha = 0.
 */
function applyAutoChromaKey(
  ctx: PixelCtx,
  width: number,
  height: number,
  tolerance: number,
  stripMagentaFringe: boolean,
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // If the PNG already has native alpha transparency (e.g. PixelLab `no_background: true`),
  // preserve its exact pixel-art colors & alpha channel untouched!
  let transparentPixels = 0;
  const totalPixels = width * height;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 16) transparentPixels++;
  }
  if (transparentPixels > totalPixels * 0.05) {
    return;
  }

  const topLeftR = data[0];
  const topLeftG = data[1];
  const topLeftB = data[2];
  const topLeftA = data[3];
  const useTopLeftKey = topLeftA > 20;

  const tolSq = tolerance * tolerance;
  const magentaTolSq = (tolerance + 10) * (tolerance + 10);

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    let isKey = false;

    if (useTopLeftKey) {
      const dr = r - topLeftR;
      const dg = g - topLeftG;
      const db = b - topLeftB;
      if (dr * dr + dg * dg + db * db <= tolSq) {
        isKey = true;
      }
    }

    if (!isKey) {
      const mr = r - 255;
      const mg = g;
      const mb = b - 255;
      if (mr * mr + mg * mg + mb * mb <= magentaTolSq) {
        isKey = true;
      }
    }

    if (!isKey && stripMagentaFringe) {
      if (r > 175 && b > 175 && g < 92 && Math.abs(r - b) < 55) {
        isKey = true;
      }
    }

    if (isKey) {
      data[i + 3] = 0;
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * Configures a THREE.CanvasTexture for crisp pixel-art 8-POV grid slicing
 * (`NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace`, `repeat.set(1/cols, 1/rows)`).
 */
export function buildGridTexture(
  canvas: PixelCanvas,
  cols = 4,
  rows = 8,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(1 / cols, 1 / rows);
  texture.offset.set(0, 1 - 1 / rows); // Row 0 (S), Col 0
  texture.needsUpdate = true;
  return texture;
}

async function decodeBlob(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap !== 'undefined') {
    return createImageBitmap(blob);
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Attempts to load an 8-POV PNG motion atlas from `url` (e.g. `/sprites/hero/idle.png`),
 * automatically chroma-keying its solid background to alpha = 0 on an offscreen canvas,
 * and slicing it as an `8 rows x 4 columns` pixel-art `THREE.CanvasTexture`.
 */
export async function loadChromaKeySpriteSheet(
  url: string,
  options: ChromaKeyOptions = {},
): Promise<SpriteSheetAsset | null> {
  const cols = options.cols ?? 4;
  const rows = options.rows ?? 8;
  const tolerance = options.tolerance ?? 62;
  const stripMagentaFringe = options.stripMagentaFringe ?? true;

  try {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return null;
    }

    const blob = await response.blob();
    const bitmap = await decodeBlob(blob);
    const width = bitmap.width;
    const height = bitmap.height;
    if (width === 0 || height === 0) return null;

    const { canvas, ctx } = createOffscreenCanvas(width, height);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(bitmap as CanvasImageSource, 0, 0);
    if ('close' in bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }

    applyAutoChromaKey(ctx, width, height, tolerance, stripMagentaFringe);
    const texture = buildGridTexture(canvas, cols, rows);

    console.info(
      `[SpriteSheetLoader] Loaded 8-POV PNG atlas: ${url} (${width}x${height}, ${cols}x${rows})`,
    );

    return {
      texture,
      cols,
      rows,
      frameWidth: Math.floor(width / cols),
      frameHeight: Math.floor(height / rows),
      source: 'png',
    };
  } catch (err) {
    console.warn(`[SpriteSheetLoader] Failed to load ${url}, using procedural 8-POV fallback:`, err);
    return null;
  }
}

/**
 * Loads all 4 motion atlases (`idle`, `walk`, `attack`, `hurt`) for a character from
 * `public/sprites/{characterKey}/{motion}.png`, falling back seamlessly per motion
 * to the high-detail procedural 8-POV canvas atlas if a PNG is not yet provided.
 */
export async function loadCharacterAtlasSet(
  characterKey: string,
  fallbackFactory: () => CharacterAtlasSet,
  options?: ChromaKeyOptions,
): Promise<CharacterAtlasSet> {
  const results = await Promise.all(
    ALL_MOTIONS.map((motion) =>
      loadChromaKeySpriteSheet(`/sprites/${characterKey}/${motion}.png`, {
        cols: 4,
        rows: 8,
        ...options,
      }),
    ),
  );

  // If idle.png was loaded from external PNGs (e.g. PixelLab) but hurt.png was not
  // generated yet, reuse idle.png for hurt (which already flashes & recoils cleanly)
  // so there is never a visual mismatch between PixelLab and procedural sprites!
  const idlePng = results[0];
  const resolvedHurt = results[3] ?? idlePng;

  const needsFallback =
    results[0] === null ||
    results[1] === null ||
    results[2] === null ||
    resolvedHurt === null;
  const fallbacks = needsFallback ? fallbackFactory() : null;

  const idleAsset = results[0] ?? fallbacks!.idle;
  const walkAsset = results[1] ?? fallbacks!.walk;
  const attackAsset = results[2] ?? fallbacks!.attack;
  const hurtAsset = resolvedHurt ?? fallbacks!.hurt;

  if (results.some((r) => r !== null)) {
    console.info(
      `[SpriteSheetLoader] Character "${characterKey}" textures bound (distinct instances):`,
      {
        idle: `${idleAsset.source} (${idleAsset.texture.uuid.slice(0, 8)})`,
        walk: `${walkAsset.source} (${walkAsset.texture.uuid.slice(0, 8)})`,
        attack: `${attackAsset.source} (${attackAsset.texture.uuid.slice(0, 8)})`,
        hurt: `${hurtAsset.source} (${hurtAsset.texture.uuid.slice(0, 8)})`,
      },
    );
  }

  return {
    idle: idleAsset,
    walk: walkAsset,
    attack: attackAsset,
    hurt: hurtAsset,
  };
}
