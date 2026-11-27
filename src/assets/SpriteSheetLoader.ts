import * as THREE from 'three';

export type MotionName = 'idle' | 'walk' | 'attack' | 'hurt';

export const ALL_MOTIONS: readonly MotionName[] = ['idle', 'walk', 'attack', 'hurt'];

export interface SpriteSheetAsset {
  texture: THREE.Texture;
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  source: 'png' | 'procedural';
}

/** 1 sprite sheet atlas per motion (each atlas = 8 POV rows x N animation columns) */
export type CharacterAtlasSet = Record<MotionName, SpriteSheetAsset>;

export interface SpriteSheetOptions {
  /** Animation frames per row (default 4) */
  cols?: number;
  /** Direction POV rows (default 8: S, SW, W, NW, N, NE, E, SE) */
  rows?: number;
  /** Optional alternate PNG filenames to try inside `/sprites/{characterKey}/` if `{motion}.png` is absent */
  motionFileCandidates?: Partial<Record<MotionName, string[]>>;
  /** Optional THREE.LoadingManager for real-time preload progress tracking */
  manager?: THREE.LoadingManager;
}

type PixelCanvas = OffscreenCanvas | HTMLCanvasElement;

const sharedTextureLoader = new THREE.TextureLoader();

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
 * Loads a pre-exported transparent PNG motion atlas directly from `url`
 * (e.g. `/sprites/warrior/idle.png`) via `THREE.TextureLoader`, preserving its exact
 * native RGB colors and alpha channel untouched (zero chroma-keying or pixel edits).
 */
export async function loadSpriteSheet(
  url: string,
  options: SpriteSheetOptions = {},
): Promise<SpriteSheetAsset | null> {
  const cols = options.cols ?? 4;
  const rows = options.rows ?? 8;

  try {
    // Guard against Vite SPA HTML fallback for missing optional character PNGs
    const probe = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
    if (!probe.ok) return null;

    const contentType = probe.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return null;
    }

    const loader = options.manager ? new THREE.TextureLoader(options.manager) : sharedTextureLoader;
    const texture = await loader.loadAsync(url);
    configureGridTexture(texture, cols, rows);

    const img = texture.image as { width?: number; height?: number } | undefined;
    const width = img?.width ?? 0;
    const height = img?.height ?? 0;
    if (width === 0 || height === 0) {
      texture.dispose();
      return null;
    }

    console.info(
      `[SpriteSheetLoader] Loaded native transparent PNG atlas: ${url} (${width}x${height}, ${cols}x${rows})`,
    );

    return {
      texture,
      cols,
      rows,
      frameWidth: width / cols,
      frameHeight: height / rows,
      source: 'png',
    };
  } catch (err) {
    console.warn(`[SpriteSheetLoader] Failed to load ${url}, using procedural 8-POV fallback:`, err);
    return null;
  }
}

/**
 * Loads all 4 motion atlases (`idle`, `walk`, `attack`, `hurt`) for a character from
 * `public/sprites/{characterKey}/` directly via `THREE.TextureLoader` with native alpha
 * preserved (no chroma-keying). Tries `{motion}.png` first, then any configured alternate
 * filenames in `options.motionFileCandidates`. If `hurt.png` is absent while `idle` PNG
 * loaded, reuses `idle` PNG instead of falling back to procedural sprites.
 */
export async function loadCharacterAtlasSet(
  characterKey: string,
  fallbackFactory: () => CharacterAtlasSet,
  options?: SpriteSheetOptions,
): Promise<CharacterAtlasSet> {
  const results = await Promise.all(
    ALL_MOTIONS.map(async (motion) => {
      const candidates = [
        `${motion}.png`,
        ...(options?.motionFileCandidates?.[motion] ?? []),
      ];
      for (const fileName of candidates) {
        const url = `/sprites/${encodeURIComponent(characterKey)}/${encodeURIComponent(fileName)}`;
        const asset = await loadSpriteSheet(url, {
          cols: 4,
          rows: 8,
          ...options,
        });
        if (asset) return asset;
      }
      return null;
    }),
  );

  // If idle PNG loaded but hurt.png is absent, reuse idle PNG (paired with hit-flash & recoil)
  // so the character never mixes PNG and procedural art.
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
      `[SpriteSheetLoader] Character "${characterKey}" native PNG textures bound:`,
      {
        idle: `${idleAsset.source} (${Math.round(idleAsset.frameWidth)}x${Math.round(idleAsset.frameHeight)})`,
        walk: `${walkAsset.source} (${Math.round(walkAsset.frameWidth)}x${Math.round(walkAsset.frameHeight)})`,
        attack: `${attackAsset.source} (${Math.round(attackAsset.frameWidth)}x${Math.round(attackAsset.frameHeight)})`,
        hurt: `${hurtAsset.source} (${Math.round(hurtAsset.frameWidth)}x${Math.round(hurtAsset.frameHeight)})`,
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
