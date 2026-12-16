import * as THREE from 'three';

export type CoreMotionName = 'idle' | 'walk' | 'attack' | 'hurt';
export type OptionalMotionName = 'skill' | 'death';
export type MotionName = CoreMotionName | OptionalMotionName;

/** Core 4 motions present on every procedural and manual CharacterAtlasSet */
export const ALL_MOTIONS: readonly CoreMotionName[] = ['idle', 'walk', 'attack', 'hurt'];

/** Extended 6 motions scanned in `public/sprites/<folder>/` */
export const ALL_SPRITE_MOTIONS: readonly MotionName[] = [
  'idle',
  'walk',
  'attack',
  'hurt',
  'skill',
  'death',
];

export interface SpriteSheetAsset {
  texture: THREE.Texture;
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  source: 'png' | 'procedural';
  /** Measured fraction of cell height that is transparent below the sprite's feet (0..0.45) */
  bottomPadRatio?: number;
  /** Measured fraction of cell height occupied by opaque sprite pixels (0.3..1.0) */
  visibleHeightRatio?: number;
}

/** 1 sprite sheet atlas per motion (each atlas = 8 POV rows x N animation columns) */
export interface CharacterAtlasSet {
  idle: SpriteSheetAsset;
  walk: SpriteSheetAsset;
  attack: SpriteSheetAsset;
  hurt: SpriteSheetAsset;
  skill?: SpriteSheetAsset;
  death?: SpriteSheetAsset;
  /** Actual PNG motion sheets discovered & loaded from `public/sprites/<folder>/` */
  loadedPngMotions?: MotionName[];
  /** True when at least one manual PNG sheet was loaded for this character */
  hasManualPng?: boolean;
}

export interface SpriteSheetOptions {
  /** Animation frames per row (default 4) */
  cols?: number;
  /** Direction POV rows (default 8: S, SW, W, NW, N, NE, E, SE) */
  rows?: number;
  /** Optional alternate PNG filenames to try inside `/sprites/{characterKey}/` if `{motion}.png` is absent */
  motionFileCandidates?: Partial<Record<MotionName, string[]>>;
  /** Optional THREE.LoadingManager for real-time preload progress tracking */
  manager?: THREE.LoadingManager;
  /** Skip manifest lookup and probe directly via HEAD (default false) */
  bypassManifest?: boolean;
}

type PixelCanvas = OffscreenCanvas | HTMLCanvasElement;

interface SpriteManifestPayload {
  folders?: Record<string, string[]>;
}

const sharedTextureLoader = new THREE.TextureLoader();

let spriteManifestCache: Record<string, string[]> | null | undefined = undefined;
let spriteManifestPromise: Promise<Record<string, string[]> | null> | null = null;

/** Shared cache of loaded `CharacterAtlasSet`s keyed by folder name so GPU textures are never duplicated */
const loadedAtlasCache = new Map<string, CharacterAtlasSet>();

/**
 * Fetches `/sprites/manifest.json` once (served dynamically by Vite in dev and emitted on build)
 * so probing NPC and Monster folders incurs ZERO 404 console errors.
 */
export async function loadSpriteManifest(): Promise<Record<string, string[]> | null> {
  if (spriteManifestCache !== undefined) return spriteManifestCache;
  if (spriteManifestPromise) return spriteManifestPromise;

  spriteManifestPromise = (async () => {
    if (typeof fetch === 'undefined') {
      spriteManifestCache = null;
      return null;
    }
    try {
      const res = await fetch('/sprites/manifest.json', { cache: 'no-store' });
      if (!res.ok) {
        spriteManifestCache = null;
        return null;
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('json')) {
        spriteManifestCache = null;
        return null;
      }
      const payload = (await res.json()) as SpriteManifestPayload;
      if (payload && payload.folders && typeof payload.folders === 'object') {
        spriteManifestCache = payload.folders;
        return spriteManifestCache;
      }
    } catch {
      // Fallback gracefully when manifest endpoint is absent
    }
    spriteManifestCache = null;
    return null;
  })();

  return spriteManifestPromise;
}

/** Returns the cached list of `.png` filenames inside `public/sprites/{folderKey}/` from the loaded manifest */
export function getManifestPngFiles(folderKey: string): string[] | null {
  if (!spriteManifestCache) return null;
  return spriteManifestCache[folderKey] ?? [];
}

/** Returns true if the loaded manifest contains at least one `.png` file inside `public/sprites/{folderKey}/` */
export function hasManualSpritesInManifest(folderKey: string): boolean {
  const files = getManifestPngFiles(folderKey);
  return Array.isArray(files) && files.length > 0;
}

/** Returns a previously cached `CharacterAtlasSet` for `characterKey` if already loaded */
export function getCachedCharacterAtlas(characterKey: string): CharacterAtlasSet | null {
  return loadedAtlasCache.get(characterKey) ?? null;
}

/**
 * Measures the median vertical opaque bounds of Row 0 (front-facing S frames) of a loaded sprite PNG
 * so ground anchoring (`bottomPadRatio`) and visual height scaling (`visibleHeightRatio`) keep
 * every NPC and Monster standing flush at `y = 0` with properly positioned nameplates/HP bars.
 */
function measureSpriteCellPadding(
  image: HTMLImageElement | ImageBitmap | HTMLCanvasElement,
  cols: number,
  rows: number,
): { bottomPadRatio: number; visibleHeightRatio: number } {
  const fallback = { bottomPadRatio: 0.04, visibleHeightRatio: 0.88 };
  if (typeof document === 'undefined') return fallback;

  const imgW = 'naturalWidth' in image && image.naturalWidth ? image.naturalWidth : image.width;
  const imgH = 'naturalHeight' in image && image.naturalHeight ? image.naturalHeight : image.height;
  if (!imgW || !imgH) return fallback;

  const cellW = Math.max(1, Math.floor(imgW / cols));
  const cellH = Math.max(1, Math.floor(imgH / rows));

  // Sample Row 0 (4 cells wide, 1 cell tall) downscaled to max 64px height for sub-millisecond measurement
  const sampleH = Math.min(64, cellH);
  const sampleScale = sampleH / cellH;
  const sampleCellW = Math.max(1, Math.round(cellW * sampleScale));
  const stripW = sampleCellW * cols;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = stripW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      image as CanvasImageSource,
      0,
      0,
      imgW,
      cellH,
      0,
      0,
      stripW,
      sampleH,
    );
    const data = ctx.getImageData(0, 0, stripW, sampleH).data;

    const padBs: number[] = [];
    const visHs: number[] = [];

    for (let c = 0; c < cols; c++) {
      const x0 = c * sampleCellW;
      const x1 = x0 + sampleCellW;
      let minY = sampleH;
      let maxY = -1;

      for (let y = 0; y < sampleH; y++) {
        const rowOff = y * stripW * 4;
        for (let x = x0; x < x1; x++) {
          if (data[rowOff + x * 4 + 3] > 128) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxY >= minY) {
        padBs.push((sampleH - 1 - maxY) / sampleH);
        visHs.push((maxY - minY + 1) / sampleH);
      }
    }

    if (padBs.length === 0) return fallback;
    padBs.sort((a, b) => a - b);
    visHs.sort((a, b) => a - b);
    const mid = Math.floor(padBs.length / 2);

    return {
      bottomPadRatio: THREE.MathUtils.clamp(padBs[mid], 0, 0.42),
      visibleHeightRatio: THREE.MathUtils.clamp(visHs[mid], 0.45, 1.0),
    };
  } catch {
    return fallback;
  }
}

/**
 * Configures any THREE.Texture for crisp pixel-art 8-POV grid slicing
 * (`NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace`, `repeat.set(1/cols, 1/rows)`).
 */
export function configureGridTexture<T extends THREE.Texture>(
  texture: T,
  cols = 4,
  rows = 8,
): T {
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

/**
 * Wraps a procedural canvas in a crisp pixel-art `THREE.CanvasTexture` configured
 * for 8-POV grid slicing.
 */
export function buildGridTexture(
  canvas: PixelCanvas,
  cols = 4,
  rows = 8,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
  return configureGridTexture(texture, cols, rows);
}

/**
 * Detects the true column count (`4`, `6`, or `8`) of an 8-direction sprite sheet by measuring
 * opaque pixels cut by internal vertical cell boundaries on Row 0 (front-facing S).
 *
 * Why this is essential: wide-frame 4-column sheets like Archer (`1144×1488`, `286×186` cells
 * to fit the drawn bow) have `width / (height / 8) ≈ 6.15`, which naive aspect-ratio rounding
 * misclassifies as 6 columns—slicing right through the character and causing severe flicker.
 * Measuring boundary cuts cleanly distinguishes wide 4-col sheets (`cutPx@4 = 0`) from true
 * 6-col sheets like Ash Stalker (`cutPx@6 = 0`).
 */
function detectSpriteSheetCols(
  image: HTMLImageElement | ImageBitmap | HTMLCanvasElement,
  width: number,
  height: number,
  rows: number,
): number {
  const inferredCols = Math.round(width / Math.max(1, height / rows));
  const aspectFallback =
    inferredCols === 4 || inferredCols === 6 || inferredCols === 8 ? inferredCols : 4;

  // Only disambiguate when aspect ratio could plausibly be 4 vs 6 vs 8 columns
  if (typeof document === 'undefined' || inferredCols <= 4) {
    return 4;
  }

  try {
    const cellH = Math.max(1, Math.floor(height / rows));
    const sampleH = Math.min(64, cellH);
    const scale = sampleH / cellH;
    const sampleW = Math.max(8, Math.round(width * scale));

    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return aspectFallback;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image as CanvasImageSource, 0, 0, width, cellH, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

    const candidates = inferredCols >= 7 ? [4, 6, 8] : [4, 6];
    let bestCols = 4;
    let bestScore = Infinity;

    for (const nCols of candidates) {
      let cutPixels = 0;
      for (let c = 1; c < nCols; c++) {
        const bx = Math.min(sampleW - 1, Math.max(0, Math.round((c * sampleW) / nCols)));
        for (let y = 0; y < sampleH; y++) {
          if (data[(y * sampleW + bx) * 4 + 3] > 40) {
            cutPixels++;
          }
        }
      }
      // Normalize per divider line; prefer 4 cols on ties (default standard)
      const score = cutPixels / Math.max(1, nCols - 1);
      if (score < bestScore - 0.5) {
        bestScore = score;
        bestCols = nCols;
      }
    }

    return bestCols;
  } catch {
    return aspectFallback;
  }
}

/**
 * Loads a pre-exported transparent PNG motion atlas directly from `url`
 * (e.g. `/sprites/warrior/idle.png`) via `THREE.TextureLoader`, preserving its exact
 * native RGB colors and alpha channel untouched (zero chroma-keying or pixel edits).
 */
export async function loadSpriteSheet(
  url: string,
  options: SpriteSheetOptions & { skipHeadProbe?: boolean } = {},
): Promise<SpriteSheetAsset | null> {
  const rows = options.rows ?? 8;

  try {
    if (!options.skipHeadProbe) {
      // Guard against Vite SPA HTML fallback for missing optional character PNGs
      const probe = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
      if (!probe.ok) return null;

      const contentType = probe.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        return null;
      }
    }

    const loader = options.manager ? new THREE.TextureLoader(options.manager) : sharedTextureLoader;
    const texture = await loader.loadAsync(url);

    const img = texture.image as (HTMLImageElement & { width?: number; height?: number }) | undefined;
    const width = img?.width ?? 0;
    const height = img?.height ?? 0;
    if (width === 0 || height === 0) {
      texture.dispose();
      return null;
    }

    // Auto-detect true column count (4, 6, or 8) via Row-0 alpha-gap inspection so wide-frame
    // 4-column sheets (e.g. Archer 1144×1488) are never misclassified as 6 columns!
    const resolvedCols =
      options.cols !== undefined
        ? options.cols
        : img
          ? detectSpriteSheetCols(img, width, height, rows)
          : 4;
    configureGridTexture(texture, resolvedCols, rows);

    const metrics = img
      ? measureSpriteCellPadding(img, resolvedCols, rows)
      : { bottomPadRatio: 0.04, visibleHeightRatio: 0.88 };

    return {
      texture,
      cols: resolvedCols,
      rows,
      frameWidth: width / resolvedCols,
      frameHeight: height / rows,
      source: 'png',
      bottomPadRatio: metrics.bottomPadRatio,
      visibleHeightRatio: metrics.visibleHeightRatio,
    };
  } catch (err) {
    console.warn(`[SpriteSheetLoader] Failed to load ${url}, using fallback:`, err);
    return null;
  }
}

/**
 * Loads all available motion atlases (`idle`, `walk`, `attack`, `hurt`, `skill`, `death`) for a
 * character/NPC/monster from `public/sprites/{characterKey}/` using `/sprites/manifest.json`
 * (zero 404 console errors for missing sheets).
 *
 * **Partial Animation Fallback:** If at least one manual PNG sheet exists in `{characterKey}/`,
 * any missing core animation (`idle`, `walk`, `attack`, `hurt`) gracefully reuses an available
 * manual PNG from the same folder (never mixing procedural art into a manual sprite).
 *
 * **Missing Folder Fallback:** Only calls `fallbackFactory()` when zero manual PNGs exist yet.
 */
export async function loadCharacterAtlasSet(
  characterKey: string,
  fallbackFactory: () => CharacterAtlasSet,
  options?: SpriteSheetOptions,
): Promise<CharacterAtlasSet> {
  const cached = loadedAtlasCache.get(characterKey);
  if (cached) return cached;

  const manifest = options?.bypassManifest ? null : await loadSpriteManifest();
  const folderFiles = manifest ? (manifest[characterKey] ?? []) : null;
  const folderFileSet = folderFiles ? new Set(folderFiles) : null;

  // Fast path: manifest confirms this folder has zero PNGs yet -> zero network requests, zero 404s!
  if (folderFileSet && folderFileSet.size === 0) {
    const procedural = fallbackFactory();
    procedural.loadedPngMotions = [];
    procedural.hasManualPng = false;
    loadedAtlasCache.set(characterKey, procedural);
    return procedural;
  }

  const results = await Promise.all(
    ALL_SPRITE_MOTIONS.map(async (motion) => {
      const defaultAliases = motion === 'hurt' ? ['hit.png'] : [];
      const candidates = [
        `${motion}.png`,
        ...defaultAliases,
        ...(options?.motionFileCandidates?.[motion] ?? []),
      ];
      for (const fileName of candidates) {
        if (folderFileSet && !folderFileSet.has(fileName)) {
          continue;
        }
        const url = `/sprites/${encodeURIComponent(characterKey)}/${encodeURIComponent(fileName)}`;
        const asset = await loadSpriteSheet(url, {
          rows: 8,
          ...options,
          skipHeadProbe: folderFileSet !== null,
        });
        if (asset) return asset;
      }
      return null;
    }),
  );

  const idlePng = results[0];
  const walkPng = results[1];
  const attackPng = results[2];
  const hurtPng = results[3];
  const skillPng = results[4];
  const deathPng = results[5];

  const loadedPngMotions: MotionName[] = [];
  ALL_SPRITE_MOTIONS.forEach((motion, i) => {
    if (results[i] !== null) loadedPngMotions.push(motion);
  });

  const primaryManual = idlePng ?? walkPng ?? attackPng ?? hurtPng ?? skillPng ?? deathPng;

  if (!primaryManual) {
    const procedural = fallbackFactory();
    procedural.loadedPngMotions = [];
    procedural.hasManualPng = false;
    loadedAtlasCache.set(characterKey, procedural);
    return procedural;
  }

  // Graceful partial-animation reuse strictly within manual PNGs (never revert to procedural)
  const atlasSet: CharacterAtlasSet = {
    idle: idlePng ?? walkPng ?? primaryManual,
    walk: walkPng ?? idlePng ?? primaryManual,
    attack: attackPng ?? skillPng ?? walkPng ?? idlePng ?? primaryManual,
    hurt: hurtPng ?? idlePng ?? walkPng ?? primaryManual,
    ...(skillPng ? { skill: skillPng } : {}),
    ...(deathPng ? { death: deathPng } : {}),
    loadedPngMotions,
    hasManualPng: true,
  };

  loadedAtlasCache.set(characterKey, atlasSet);
  return atlasSet;
}
