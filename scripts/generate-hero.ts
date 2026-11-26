import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import {
  generateLocalHeroFramePng,
  getDefaultHeroStyle,
  sampleStyleFromBasePng,
  type LocalDirection,
  type SampledHeroStyle,
} from './local-skill-generator';

/* ============================================================================
 * PIXELLAB.AI v1 8-POV HERO SPRITE GENERATOR (SELECTIVE + AUTO LOCAL FALLBACK)
 *
 * Usage:
 *   npm run generate:hero                                   # Full auto pipeline
 *   npm run gen:idle                                        # Regenerate & stitch ONLY idle
 *   npm run gen:walk                                        # Regenerate & stitch ONLY walk
 *   npm run gen:attack                                      # Regenerate & stitch ONLY attack
 *   npm run stitch:hero                                     # Re-stitch from existing cache (0 API)
 *   npm run generate:hero -- --only=idle,walk --force       # Selective multi-motion regen
 *   npm run generate:hero -- --only=idle --provider=local   # Free local regen for idle only
 *   npm run generate:hero -- --stitch-only --only=idle      # Re-stitch idle.png only
 * ==========================================================================*/

const API_BASE = 'https://api.pixellab.ai/v1';
const FRAME_SIZE = 64;
const COLS = 4;
const ROWS = 8;
const ATLAS_WIDTH = FRAME_SIZE * COLS; // 256px
const ATLAS_HEIGHT = FRAME_SIZE * ROWS; // 512px
const SEED = 4242;

const PIXELLAB_CACHE_ROOT = path.resolve(process.cwd(), '.cache/pixellab');
const PIXELLAB_BASE_DIR = path.join(PIXELLAB_CACHE_ROOT, 'base');
const LOCAL_CACHE_ROOT = path.resolve(process.cwd(), '.cache/local-fallback');
const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), 'public/sprites/hero');

/** Exact 8-POV row order matching src/entities/Direction8.ts (Row 0..7) */
const DIRECTIONS: readonly LocalDirection[] = [
  'south', // Row 0: S
  'south-west', // Row 1: SW
  'west', // Row 2: W
  'north-west', // Row 3: NW
  'north', // Row 4: N
  'north-east', // Row 5: NE
  'east', // Row 6: E
  'south-east', // Row 7: SE
];

type HeroMotionName = 'idle' | 'walk' | 'attack';
type TargetFolder = 'base' | HeroMotionName;
type ProviderMode = 'auto' | 'local' | 'pixellab';

const ALL_TARGETS: readonly TargetFolder[] = ['base', 'idle', 'walk', 'attack'];

const BASE_PROMPT =
  'JRPG male knight hero, spiky dark blue hair, flowing crimson cape, silver and navy armor, holding a broadsword calmly at his side, 32-bit Octopath Traveler HD-2D pixel art style, crisp dark outlines, facing south';

const CHARACTER_DESCRIPTION =
  'JRPG male knight hero, spiky dark blue hair, flowing crimson cape, silver and navy armor, holding a broadsword, 32-bit Octopath Traveler HD-2D pixel art style, crisp dark outlines';

const BASE_NEGATIVE =
  'blurry, anti-aliased, soft gradients, text, watermark, grid lines, floor shadow, background scenery, cropped';

interface MotionSpec {
  name: HeroMotionName;
  action: string;
  negativeExtra: string;
  imageGuidanceScale: number;
  textGuidanceScale: number;
  seedOffset: number;
}

const MOTIONS: readonly MotionSpec[] = [
  {
    name: 'idle',
    action:
      'calm standing idle breathing pose, weapon held still at side, gentle cape sway, no attacking, no swinging',
    negativeExtra:
      'attack, attacking, sword slash, swinging weapon, smear arc, energy wave, magic swirl, spinning, jumping, running, motion blur, raised sword',
    imageGuidanceScale: 3.4,
    textGuidanceScale: 6.5,
    seedOffset: 1000,
  },
  {
    name: 'walk',
    action:
      'steady RPG walking and running stride cycle, weapon held steady at side, swinging arms and cape, no attacking, no sword slash',
    negativeExtra:
      'attack, attacking, sword slash, swinging weapon, smear arc, energy wave, magic swirl, spinning, flying, raised sword',
    imageGuidanceScale: 2.6,
    textGuidanceScale: 7.0,
    seedOffset: 2000,
  },
  {
    name: 'attack',
    action: 'dynamic wide broadsword slash attack with bright cyan motion smear arc',
    negativeExtra: 'static idle pose, standing still',
    imageGuidanceScale: 2.0,
    textGuidanceScale: 8.5,
    seedOffset: 3000,
  },
];

interface Base64Image {
  type: 'base64';
  base64: string;
}

interface PixelLabUsage {
  type?: string;
  usd?: number;
}

interface SingleImageResponse {
  usage?: PixelLabUsage;
  image: Base64Image;
}

interface MultiImageResponse {
  usage?: PixelLabUsage;
  images: Base64Image[];
}

interface CliFlags {
  provider: ProviderMode;
  dryRun: boolean;
  force: boolean;
  stitchOnly: boolean;
  targets: Set<TargetFolder>;
  outputDir: string;
}

interface SourceTallies {
  cache: number;
  pixellab: number;
  localFallback: number;
}

/* ============================================================================
 * QUOTA & LIMIT ERROR DETECTION
 * ==========================================================================*/
const QUOTA_BODY_PATTERN = /\b(limit|quota|credit|credits|balance|insufficient|exhausted)\b/i;

export class PixelLabQuotaError extends Error {
  constructor(
    public readonly reason: string,
    public readonly statusCode?: number,
  ) {
    super(`PixelLab quota/limit reached${statusCode ? ` [HTTP ${statusCode}]` : ''}: ${reason}`);
    this.name = 'PixelLabQuotaError';
  }
}

function isQuotaOrLimitResponse(status: number, bodyText: string): boolean {
  if (status === 402 || status === 403 || status === 429) return true;
  return QUOTA_BODY_PATTERN.test(bodyText);
}

/* ============================================================================
 * CLI PARSER (--only=base,idle,walk,attack|all, --force, --stitch-only, --provider, --dry-run)
 * ==========================================================================*/
function parseTargets(raw: string): Set<TargetFolder> {
  const parts = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (parts.length === 0 || parts.includes('all')) {
    return new Set<TargetFolder>(ALL_TARGETS);
  }

  const out = new Set<TargetFolder>();
  for (const part of parts) {
    if (part === 'base' || part === 'idle' || part === 'walk' || part === 'attack') {
      out.add(part);
    } else {
      throw new Error(
        `Invalid --only target "${part}". Valid values: base, idle, walk, attack, all (comma-separated).`,
      );
    }
  }
  return out;
}

function parseFlags(): CliFlags {
  const args = process.argv.slice(2);
  let provider: ProviderMode = 'auto';
  let dryRun = false;
  let force = false;
  let stitchOnly = false;
  let targets = new Set<TargetFolder>(ALL_TARGETS);
  let onlyExplicit = false;
  let outputDir = DEFAULT_OUTPUT_DIR;

  for (const arg of args) {
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--force') force = true;
    else if (arg === '--stitch-only') stitchOnly = true;
    else if (arg.startsWith('--provider=')) {
      const val = arg.slice('--provider='.length);
      if (val === 'auto' || val === 'local' || val === 'pixellab') provider = val;
      else throw new Error(`Invalid --provider="${val}". Expected auto, local, or pixellab.`);
    } else if (arg.startsWith('--only=')) {
      targets = parseTargets(arg.slice('--only='.length));
      onlyExplicit = true;
    } else if (arg.startsWith('--out-dir=')) {
      outputDir = path.resolve(process.cwd(), arg.slice('--out-dir='.length));
    }
  }

  // In --stitch-only without explicit --only, stitch all 3 motions without touching base
  if (stitchOnly && !onlyExplicit) {
    targets = new Set<TargetFolder>(['idle', 'walk', 'attack']);
  }

  return { provider, dryRun, force, stitchOnly, targets, outputDir };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Safely deletes ONLY `.png` files inside a single targeted folder */
async function clearFolderPngs(dirPath: string, dryRun: boolean): Promise<number> {
  if (!(await fileExists(dirPath))) return 0;
  const entries = await fs.readdir(dirPath);
  const pngs = entries.filter((f) => f.toLowerCase().endsWith('.png'));
  if (pngs.length === 0) return 0;

  if (dryRun) {
    console.log(
      `  [DRY-RUN] Would clear ${pngs.length} cached PNG(s) in ${path.relative(process.cwd(), dirPath)}/`,
    );
    return pngs.length;
  }

  await Promise.all(pngs.map((f) => fs.unlink(path.join(dirPath, f))));
  console.log(
    `  [CLEARED] Removed ${pngs.length} old PNG(s) in ${path.relative(process.cwd(), dirPath)}/`,
  );
  return pngs.length;
}

function decodeBase64Png(img: Base64Image): Buffer {
  const raw = img.base64.includes(',') ? img.base64.split(',').pop()! : img.base64;
  return Buffer.from(raw, 'base64');
}

function toBase64Image(buf: Buffer): Base64Image {
  return { type: 'base64', base64: buf.toString('base64') };
}

function summarizePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v && typeof v === 'object' && 'base64' in (v as Record<string, unknown>)) {
      const b64 = String((v as Record<string, unknown>).base64);
      out[k] = { type: 'base64', base64: `<${b64.length} chars>` };
    } else {
      out[k] = v;
    }
  }
  return out;
}

/* ============================================================================
 * PIXELLAB CLIENT WITH QUOTA DETECTION & AUTO-SWITCH STATE
 * ==========================================================================*/
class PixelLabClient {
  public callsMade = 0;
  public totalUsd = 0;
  public fallbackActive = false;
  public fallbackReason: string | null = null;

  constructor(
    private readonly apiKey: string,
    private readonly provider: ProviderMode,
    private readonly dryRun: boolean,
    stitchOnly: boolean,
  ) {
    if (stitchOnly) {
      return;
    }
    if (provider === 'local') {
      this.fallbackActive = true;
      this.fallbackReason = 'CLI --provider=local selected';
    } else if (!apiKey) {
      if (provider === 'pixellab' && !dryRun) {
        throw new PixelLabQuotaError('PIXELLAB_API_KEY is missing or empty in .env');
      }
      if (provider === 'auto') {
        this.activateFallback('PIXELLAB_API_KEY is missing or empty in .env');
      }
    }
  }

  activateFallback(reason: string): void {
    if (!this.fallbackActive) {
      this.fallbackActive = true;
      this.fallbackReason = reason;
      console.warn(`\n  [AUTO-SWITCH] ${reason}`);
      console.warn(
        '  [AUTO-SWITCH] Stopping PixelLab calls for remaining uncached frames -> using local-skill-generator!\n',
      );
    }
  }

  async post<TResponse>(
    endpoint: string,
    payload: Record<string, unknown>,
    label: string,
  ): Promise<TResponse> {
    if (this.fallbackActive) {
      throw new PixelLabQuotaError(this.fallbackReason ?? 'Fallback already active');
    }

    const url = `${API_BASE}${endpoint}`;

    if (this.dryRun) {
      console.log(`  [DRY-RUN][PIXELLAB] POST ${url} (${label})`);
      console.log(`                      Payload: ${JSON.stringify(summarizePayload(payload))}`);
      this.callsMade++;
      return {} as TResponse;
    }

    const maxRetries = this.provider === 'pixellab' ? 4 : 2;
    let bodyPayload = payload;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (this.callsMade > 0) await sleep(420);

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(bodyPayload),
        });

        if (res.ok) {
          const data = (await res.json()) as TResponse & { usage?: PixelLabUsage };
          this.callsMade++;
          if (typeof data.usage?.usd === 'number') this.totalUsd += data.usage.usd;
          return data;
        }

        const errText = await res.text().catch(() => '');

        if (res.status === 402 || res.status === 403 || QUOTA_BODY_PATTERN.test(errText)) {
          throw new PixelLabQuotaError(errText || `HTTP ${res.status}`, res.status);
        }

        if (res.status === 429) {
          if (this.provider === 'auto' || attempt === maxRetries) {
            throw new PixelLabQuotaError(
              errText || 'HTTP 429 Too Many Requests / Daily Limit',
              429,
            );
          }
          const retryAfter = Number(res.headers.get('retry-after') ?? '3');
          const waitMs = Math.min(15_000, Math.max(1500, retryAfter * 1000));
          console.warn(
            `  [WARN] ${label}: HTTP 429 (attempt ${attempt}/${maxRetries}). Waiting ${waitMs}ms...`,
          );
          await sleep(waitMs);
          continue;
        }

        if (
          res.status === 422 &&
          endpoint === '/animate-with-text' &&
          'no_background' in bodyPayload &&
          errText.includes('no_background')
        ) {
          const { no_background: _omitted, ...cleanPayload } = bodyPayload;
          bodyPayload = cleanPayload;
          continue;
        }

        if (res.status >= 500 && attempt < maxRetries) {
          const waitMs = 1500 * Math.pow(2, attempt - 1);
          console.warn(`  [WARN] ${label}: HTTP ${res.status}. Retrying in ${waitMs}ms...`);
          await sleep(waitMs);
          continue;
        }

        if (isQuotaOrLimitResponse(res.status, errText)) {
          throw new PixelLabQuotaError(errText, res.status);
        }

        throw new Error(`PixelLab API error on ${endpoint} (${label}) [HTTP ${res.status}]: ${errText}`);
      } catch (err) {
        if (err instanceof PixelLabQuotaError) throw err;
        if (attempt === maxRetries) throw err;
        const isFatal = err instanceof Error && err.message.startsWith('PixelLab API error');
        if (isFatal) throw err;
        const waitMs = 1500 * Math.pow(2, attempt - 1);
        console.warn(
          `  [WARN] ${label}: Network error (${(err as Error).message}). Retrying in ${waitMs}ms...`,
        );
        await sleep(waitMs);
      }
    }

    throw new Error(`Exhausted retries for ${endpoint} (${label})`);
  }
}

/* ============================================================================
 * BASE SPRITE RESOLUTION (READ-ONLY WHEN `base` IS NOT IN `--only`!)
 * ==========================================================================*/
async function loadOrGenerateBaseSprites(
  client: PixelLabClient,
  flags: CliFlags,
  tally: SourceTallies,
): Promise<{
  baseMap: Map<LocalDirection, Buffer>;
  sampledStyle: SampledHeroStyle;
}> {
  const localBaseDir = path.join(LOCAL_CACHE_ROOT, 'base');
  const shouldProcessBase = flags.targets.has('base');
  const forceBase = shouldProcessBase && flags.force;

  // Sample palette from any existing PixelLab south base sprite for hybrid fallback consistency
  let sampledStyle = getDefaultHeroStyle();
  const existingSouthPxPath = path.join(PIXELLAB_BASE_DIR, 'south.png');
  if (await fileExists(existingSouthPxPath)) {
    const buf = await fs.readFile(existingSouthPxPath);
    sampledStyle = await sampleStyleFromBasePng(buf);
    if (sampledStyle.sampledFromBase) {
      console.log(
        `  [STYLE] Sampled hybrid palette from .cache/pixellab/base/south.png (cape=${sampledStyle.cape.base}, hair=${sampledStyle.hair.base}, footY=${sampledStyle.footY})`,
      );
    }
  }

  const baseMap = new Map<LocalDirection, Buffer>();

  // If `base` is NOT targeted in --only, load existing base sprites strictly READ-ONLY (never modify/delete/regenerate!)
  if (!shouldProcessBase) {
    console.log('  [BASE] Not in --only targets -> reading existing base/*.png strictly read-only.');
    for (const dir of DIRECTIONS) {
      const pxPath = path.join(PIXELLAB_BASE_DIR, `${dir}.png`);
      const localPath = path.join(localBaseDir, `${dir}.png`);
      if (await fileExists(pxPath)) {
        baseMap.set(dir, await fs.readFile(pxPath));
      } else if (await fileExists(localPath)) {
        baseMap.set(dir, await fs.readFile(localPath));
      } else if (flags.provider === 'local' || flags.dryRun) {
        baseMap.set(dir, Buffer.from(`virtual-base-${dir}`));
      } else {
        throw new Error(
          `Missing required base reference .cache/pixellab/base/${dir}.png! Run with --only=base first (or remove --only).`,
        );
      }
    }
    return { baseMap, sampledStyle };
  }

  // `base` IS targeted: clear ONLY if --force was explicitly passed
  await fs.mkdir(PIXELLAB_BASE_DIR, { recursive: true });
  await fs.mkdir(localBaseDir, { recursive: true });
  if (forceBase) {
    if (flags.provider === 'local') {
      await clearFolderPngs(localBaseDir, flags.dryRun);
    } else {
      await clearFolderPngs(PIXELLAB_BASE_DIR, flags.dryRun);
    }
  }

  for (let row = 0; row < DIRECTIONS.length; row++) {
    const dir = DIRECTIONS[row];
    const pxPath = path.join(PIXELLAB_BASE_DIR, `${dir}.png`);
    const localPath = path.join(localBaseDir, `${dir}.png`);

    if (flags.provider !== 'local' && !forceBase && (await fileExists(pxPath))) {
      tally.cache++;
      baseMap.set(dir, await fs.readFile(pxPath));
      console.log(`  [BASE][ROW ${row} ${dir}] -> [CACHE:PIXELLAB] .cache/pixellab/base/${dir}.png`);
      continue;
    }

    if (flags.provider !== 'local' && !client.fallbackActive) {
      try {
        let pngBuf: Buffer;
        if (dir === 'south') {
          const res = await client.post<SingleImageResponse>(
            '/generate-image-pixflux',
            {
              description: BASE_PROMPT,
              negative_description: BASE_NEGATIVE,
              image_size: { width: FRAME_SIZE, height: FRAME_SIZE },
              no_background: true,
              view: 'low top-down',
              direction: 'south',
              outline: 'selective outline',
              shading: 'highly detailed shading',
              detail: 'highly detailed',
              text_guidance_scale: 8,
              seed: SEED,
            },
            'base south sprite',
          );
          pngBuf = flags.dryRun ? Buffer.from('dry-base-south') : decodeBase64Png(res.image);
        } else {
          const southBuf = baseMap.get('south')!;
          const res = await client.post<SingleImageResponse>(
            '/rotate',
            {
              image_size: { width: FRAME_SIZE, height: FRAME_SIZE },
              from_view: 'low top-down',
              to_view: 'low top-down',
              from_direction: 'south',
              to_direction: dir,
              from_image: toBase64Image(southBuf),
              color_image: toBase64Image(southBuf),
              image_guidance_scale: 3,
              seed: SEED,
            },
            `rotate south -> ${dir}`,
          );
          pngBuf = flags.dryRun ? Buffer.from(`dry-base-${dir}`) : decodeBase64Png(res.image);
        }

        tally.pixellab++;
        if (!flags.dryRun) {
          await fs.writeFile(pxPath, pngBuf);
          if (dir === 'south' && !sampledStyle.sampledFromBase) {
            sampledStyle = await sampleStyleFromBasePng(pngBuf);
          }
        }
        baseMap.set(dir, pngBuf);
        console.log(`  [BASE][ROW ${row} ${dir}] -> [PIXELLAB] .cache/pixellab/base/${dir}.png`);
        continue;
      } catch (err) {
        if (err instanceof PixelLabQuotaError && flags.provider === 'auto') {
          client.activateFallback(err.message);
        } else {
          throw err;
        }
      }
    }

    if (!forceBase && flags.provider !== 'local' && (await fileExists(localPath))) {
      tally.cache++;
      baseMap.set(dir, await fs.readFile(localPath));
      console.log(`  [BASE][ROW ${row} ${dir}] -> [CACHE:LOCAL] .cache/local-fallback/base/${dir}.png`);
      continue;
    }

    tally.localFallback++;
    if (flags.dryRun) {
      baseMap.set(dir, Buffer.from(`dry-local-base-${dir}`));
      console.log(`  [DRY-RUN][LOCAL-SKILL] base/${dir}.png -> .cache/local-fallback/base/${dir}.png`);
    } else {
      const localBuf = await generateLocalHeroFramePng(dir, 'base', 0, sampledStyle);
      await fs.writeFile(localPath, localBuf);
      baseMap.set(dir, localBuf);
      console.log(`  [BASE][ROW ${row} ${dir}] -> [LOCAL-SKILL] .cache/local-fallback/base/${dir}.png`);
    }
  }

  return { baseMap, sampledStyle };
}

/* ============================================================================
 * STITCH-ONLY FRAME LOADER (ZERO API / ZERO GENERATION)
 * ==========================================================================*/
async function loadFramesForStitchOnly(
  motionName: HeroMotionName,
  tally: SourceTallies,
): Promise<{
  framesByDir: Map<LocalDirection, Buffer[]>;
  sourcesSummary: string;
}> {
  const pxMotionDir = path.join(PIXELLAB_CACHE_ROOT, motionName);
  const localMotionDir = path.join(LOCAL_CACHE_ROOT, motionName);
  const framesByDir = new Map<LocalDirection, Buffer[]>();
  const usedSources = new Set<string>();

  for (let row = 0; row < DIRECTIONS.length; row++) {
    const dir = DIRECTIONS[row];
    const rowBufs: Buffer[] = [];

    for (let f = 0; f < COLS; f++) {
      const pxPath = path.join(pxMotionDir, `${dir}_${f}.png`);
      const localPath = path.join(localMotionDir, `${dir}_${f}.png`);

      if (await fileExists(pxPath)) {
        rowBufs.push(await fs.readFile(pxPath));
        usedSources.add(`.cache/pixellab/${motionName}/`);
        tally.cache++;
      } else if (await fileExists(localPath)) {
        rowBufs.push(await fs.readFile(localPath));
        usedSources.add(`.cache/local-fallback/${motionName}/`);
        tally.cache++;
      } else {
        throw new Error(
          `[STITCH-ONLY] Missing frame ${dir}_${f}.png in both .cache/pixellab/${motionName}/ and .cache/local-fallback/${motionName}/`,
        );
      }
    }
    framesByDir.set(dir, rowBufs);
  }

  console.log(
    `  [${motionName.toUpperCase()}][STITCH-ONLY] Loaded ${COLS * ROWS} cached frames from ${Array.from(usedSources).join(' + ')}`,
  );
  return {
    framesByDir,
    sourcesSummary: Array.from(usedSources).join(' + '),
  };
}

/* ============================================================================
 * STRICTLY ISOLATED HYBRID PER-MOTION FRAME GENERATION
 * ==========================================================================*/
async function generateIsolatedMotionFrames(
  client: PixelLabClient,
  motion: MotionSpec,
  baseMap: Map<LocalDirection, Buffer>,
  sampledStyle: SampledHeroStyle,
  flags: CliFlags,
  tally: SourceTallies,
): Promise<{
  framesByDir: Map<LocalDirection, Buffer[]>;
  sourcesSummary: string;
}> {
  const pxMotionDir = path.join(PIXELLAB_CACHE_ROOT, motion.name);
  const localMotionDir = path.join(LOCAL_CACHE_ROOT, motion.name);
  await fs.mkdir(pxMotionDir, { recursive: true });
  await fs.mkdir(localMotionDir, { recursive: true });

  // When --force is set for this targeted motion, clear ONLY this motion's cached PNGs!
  if (flags.force) {
    if (flags.provider === 'local') {
      await clearFolderPngs(localMotionDir, flags.dryRun);
    } else {
      await clearFolderPngs(pxMotionDir, flags.dryRun);
    }
  }

  const southBaseBuf = baseMap.get('south')!;
  const framesByDir = new Map<LocalDirection, Buffer[]>();
  const usedSources = new Set<string>();

  for (let row = 0; row < DIRECTIONS.length; row++) {
    const dir = DIRECTIONS[row];
    const pxFramePaths = Array.from({ length: COLS }, (_, f) =>
      path.join(pxMotionDir, `${dir}_${f}.png`),
    );
    const localFramePaths = Array.from({ length: COLS }, (_, f) =>
      path.join(localMotionDir, `${dir}_${f}.png`),
    );

    // 1. Preserve existing PixelLab cache when not forcing & not local-only
    if (flags.provider !== 'local' && !flags.force) {
      const allPxCached = (await Promise.all(pxFramePaths.map(fileExists))).every(Boolean);
      if (allPxCached) {
        tally.cache += COLS;
        usedSources.add(`.cache/pixellab/${motion.name}/`);
        framesByDir.set(dir, await Promise.all(pxFramePaths.map((fp) => fs.readFile(fp))));
        console.log(
          `  [${motion.name.toUpperCase()}][ROW ${row} ${dir}] -> [CACHE:PIXELLAB] 4 frames`,
        );
        continue;
      }
    }

    // 2. Try PixelLab API using strictly the clean static base/{dir}.png reference
    if (flags.provider !== 'local' && !client.fallbackActive) {
      try {
        const cleanBaseRefBuf = baseMap.get(dir)!;
        const payload = {
          image_size: { width: FRAME_SIZE, height: FRAME_SIZE },
          description: `${CHARACTER_DESCRIPTION}, facing ${dir}`,
          negative_description: `${BASE_NEGATIVE}, ${motion.negativeExtra}`,
          action: motion.action,
          n_frames: COLS,
          no_background: true,
          view: 'low top-down',
          direction: dir,
          reference_image: toBase64Image(cleanBaseRefBuf),
          color_image: toBase64Image(southBaseBuf),
          text_guidance_scale: motion.textGuidanceScale,
          image_guidance_scale: motion.imageGuidanceScale,
          seed: SEED + motion.seedOffset + row,
        };

        const res = await client.post<MultiImageResponse>(
          '/animate-with-text',
          payload,
          `${motion.name} (${dir}) ref=base/${dir}.png`,
        );

        tally.pixellab += COLS;
        usedSources.add(`.cache/pixellab/${motion.name}/`);

        if (flags.dryRun) {
          framesByDir.set(
            dir,
            Array.from({ length: COLS }, (_, i) => Buffer.from(`dry-px-${motion.name}-${dir}-${i}`)),
          );
          continue;
        }

        if (!Array.isArray(res.images) || res.images.length < COLS) {
          throw new Error(
            `Expected ${COLS} frames for ${motion.name}/${dir}, got ${res.images?.length ?? 0}`,
          );
        }

        const dirBufs: Buffer[] = [];
        for (let f = 0; f < COLS; f++) {
          const buf = decodeBase64Png(res.images[f]);
          await fs.writeFile(pxFramePaths[f], buf);
          dirBufs.push(buf);
        }
        framesByDir.set(dir, dirBufs);
        console.log(
          `  [${motion.name.toUpperCase()}][ROW ${row} ${dir}] -> [PIXELLAB] saved 4 frames to .cache/pixellab/${motion.name}/`,
        );
        continue;
      } catch (err) {
        if (err instanceof PixelLabQuotaError && flags.provider === 'auto') {
          client.activateFallback(err.message);
        } else {
          throw err;
        }
      }
    }

    // 3. Local Skill Fallback -> writes strictly to .cache/local-fallback/{motion}/{dir}_{frame}.png
    if (!flags.force && flags.provider !== 'local') {
      const allLocalCached = (await Promise.all(localFramePaths.map(fileExists))).every(Boolean);
      if (allLocalCached) {
        tally.cache += COLS;
        usedSources.add(`.cache/local-fallback/${motion.name}/`);
        framesByDir.set(dir, await Promise.all(localFramePaths.map((fp) => fs.readFile(fp))));
        console.log(
          `  [${motion.name.toUpperCase()}][ROW ${row} ${dir}] -> [CACHE:LOCAL] 4 frames`,
        );
        continue;
      }
    }

    tally.localFallback += COLS;
    usedSources.add(`.cache/local-fallback/${motion.name}/`);

    if (flags.dryRun) {
      framesByDir.set(
        dir,
        Array.from({ length: COLS }, (_, i) => Buffer.from(`dry-local-${motion.name}-${dir}-${i}`)),
      );
      console.log(
        `  [DRY-RUN][LOCAL-SKILL] ${motion.name}/${dir}_0..3.png -> .cache/local-fallback/${motion.name}/`,
      );
      continue;
    }

    const localBufs: Buffer[] = [];
    for (let f = 0; f < COLS; f++) {
      const buf = await generateLocalHeroFramePng(dir, motion.name, f, sampledStyle);
      await fs.writeFile(localFramePaths[f], buf);
      localBufs.push(buf);
    }
    framesByDir.set(dir, localBufs);
    console.log(
      `  [${motion.name.toUpperCase()}][ROW ${row} ${dir}] -> [LOCAL-SKILL] generated 4 frames -> .cache/local-fallback/${motion.name}/`,
    );
  }

  return {
    framesByDir,
    sourcesSummary: Array.from(usedSources).join(' + '),
  };
}

/* ============================================================================
 * FRESH 256x512 RGBA CANVAS & COMPOSITE ARRAY PER MOTION ATLAS
 * ==========================================================================*/
async function stitchIsolatedMotionAtlas(
  motionName: HeroMotionName,
  framesByDir: Map<LocalDirection, Buffer[]>,
  sourcesSummary: string,
  outputDir: string,
  dryRun: boolean,
): Promise<void> {
  await fs.mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `${motionName}.png`);
  const relOutput = path.relative(process.cwd(), outputPath);

  if (dryRun) {
    console.log(
      `  [DRY-RUN STITCH] ${relOutput} | ${ATLAS_WIDTH}x${ATLAS_HEIGHT}px (${COLS}x${ROWS}) | ${COLS * ROWS} frames | source=${sourcesSummary}`,
    );
    return;
  }

  const composites: OverlayOptions[] = [];

  for (let row = 0; row < DIRECTIONS.length; row++) {
    const dir = DIRECTIONS[row];
    const rowFrames = framesByDir.get(dir);
    if (!rowFrames || rowFrames.length !== COLS) {
      throw new Error(
        `Integrity error stitching ${relOutput}: expected ${COLS} frames for ${dir}, got ${rowFrames?.length ?? 0}`,
      );
    }

    for (let col = 0; col < COLS; col++) {
      const normalizedCell = await sharp(rowFrames[col])
        .ensureAlpha()
        .resize(FRAME_SIZE, FRAME_SIZE, {
          fit: 'contain',
          kernel: sharp.kernel.nearest,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();

      composites.push({
        input: normalizedCell,
        left: col * FRAME_SIZE,
        top: row * FRAME_SIZE,
      });
    }
  }

  const freshCanvas = sharp({
    create: {
      width: ATLAS_WIDTH,
      height: ATLAS_HEIGHT,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });

  await freshCanvas
    .composite(composites)
    .png({ compressionLevel: 9, palette: false })
    .toFile(outputPath);

  const meta = await sharp(outputPath).metadata();
  if (meta.width !== ATLAS_WIDTH || meta.height !== ATLAS_HEIGHT) {
    throw new Error(
      `Atlas dimension mismatch for ${relOutput}: got ${meta.width}x${meta.height}, expected ${ATLAS_WIDTH}x${ATLAS_HEIGHT}`,
    );
  }

  console.log(
    `  [STITCHED] ${relOutput} | ${meta.width}x${meta.height}px (${COLS}x${ROWS}) | ${composites.length} frames | source=${sourcesSummary}`,
  );
}

function printSummaryTable(
  perStage: Array<{ stage: string; tallies: SourceTallies }>,
  client: PixelLabClient,
  flags: CliFlags,
): void {
  const pad = (s: string, w: number) => s.padEnd(w, ' ');
  const padR = (n: number, w: number) => String(n).padStart(w, ' ');

  let totalCache = 0;
  let totalPx = 0;
  let totalLocal = 0;

  console.log('\n====================================================================');
  console.log('  FRAME GENERATION SUMMARY');
  console.log('====================================================================');
  console.log(
    `  ${pad('Stage', 12)} | ${pad('Cache', 8)} | ${pad('PixelLab', 10)} | ${pad('Local-Skill', 12)} | Total`,
  );
  console.log('  -------------+----------+------------+--------------+------');

  for (const row of perStage) {
    const t = row.tallies;
    totalCache += t.cache;
    totalPx += t.pixellab;
    totalLocal += t.localFallback;
    const sum = t.cache + t.pixellab + t.localFallback;
    console.log(
      `  ${pad(row.stage, 12)} | ${padR(t.cache, 8)} | ${padR(t.pixellab, 10)} | ${padR(t.localFallback, 12)} | ${padR(sum, 5)}`,
    );
  }

  console.log('  -------------+----------+------------+--------------+------');
  const grandTotal = totalCache + totalPx + totalLocal;
  console.log(
    `  ${pad('TOTAL', 12)} | ${padR(totalCache, 8)} | ${padR(totalPx, 10)} | ${padR(totalLocal, 12)} | ${padR(grandTotal, 5)}`,
  );
  console.log('====================================================================');
  console.log(`  Targets:         ${Array.from(flags.targets).join(', ')}`);
  console.log(
    `  Mode:            ${flags.stitchOnly ? 'STITCH-ONLY (0 API)' : `${flags.provider}${flags.dryRun ? ' (DRY-RUN)' : ''}`}`,
  );
  if (!flags.stitchOnly) {
    console.log(
      `  Fallback active: ${client.fallbackActive ? `YES (${client.fallbackReason})` : 'NO'}`,
    );
  }
  if (!flags.dryRun && !flags.stitchOnly && client.totalUsd > 0) {
    console.log(`  PixelLab usage:  $${client.totalUsd.toFixed(4)} USD`);
  }
  console.log(`  Output folder:   ${path.relative(process.cwd(), flags.outputDir) || '.'}/`);
  console.log('====================================================================');
}

/* ============================================================================
 * MAIN ORCHESTRATOR
 * ==========================================================================*/
async function main(): Promise<void> {
  const flags = parseFlags();
  const apiKey = process.env.PIXELLAB_API_KEY?.trim() ?? '';

  console.log('====================================================================');
  console.log('  AETHERIA — 8-POV Hero Pipeline (Selective + Auto Local Fallback)');
  console.log('====================================================================');
  console.log(`Mode:       ${flags.stitchOnly ? 'STITCH-ONLY (0 API calls)' : `${flags.provider}${flags.dryRun ? ' [DRY-RUN]' : ''}`}`);
  console.log(`Targets:    ${Array.from(flags.targets).join(', ')}`);
  console.log(`Force:      ${flags.force ? 'yes (scoped ONLY to selected targets!)' : 'no'}`);
  console.log(`API Key:    ${apiKey ? 'loaded from .env' : 'NOT SET'}`);
  console.log(`Grid Spec:  ${COLS} cols x ${ROWS} rows @ ${FRAME_SIZE}x${FRAME_SIZE}px -> ${ATLAS_WIDTH}x${ATLAS_HEIGHT}px`);
  console.log(`Row Order:  ${DIRECTIONS.map((d, i) => `${i}:${d}`).join(', ')}\n`);

  const client = new PixelLabClient(apiKey, flags.provider, flags.dryRun, flags.stitchOnly);
  const summaryRows: Array<{ stage: string; tallies: SourceTallies }> = [];

  const selectedMotions = MOTIONS.filter((m) => flags.targets.has(m.name));

  // Fast path: --stitch-only skips base resolution & all API/local generation completely!
  if (flags.stitchOnly) {
    if (selectedMotions.length === 0) {
      console.log('Nothing to stitch (select at least one of idle, walk, attack).');
      return;
    }
    for (let i = 0; i < selectedMotions.length; i++) {
      const motion = selectedMotions[i];
      const motionTallies: SourceTallies = { cache: 0, pixellab: 0, localFallback: 0 };
      console.log(`Step ${i + 1}/${selectedMotions.length}: Re-stitching "${motion.name}" from cache...`);
      const { framesByDir, sourcesSummary } = await loadFramesForStitchOnly(
        motion.name,
        motionTallies,
      );
      await stitchIsolatedMotionAtlas(
        motion.name,
        framesByDir,
        sourcesSummary,
        flags.outputDir,
        flags.dryRun,
      );
      summaryRows.push({ stage: motion.name, tallies: motionTallies });
    }
    printSummaryTable(summaryRows, client, flags);
    return;
  }

  // Resolve base sprites (strictly read-only unless `base` is in `--only`!)
  const baseTallies: SourceTallies = { cache: 0, pixellab: 0, localFallback: 0 };
  console.log('Step 1: Base Directional Sprites...');
  const { baseMap, sampledStyle } = await loadOrGenerateBaseSprites(client, flags, baseTallies);
  if (flags.targets.has('base')) {
    summaryRows.push({ stage: 'base (8)', tallies: baseTallies });
  }

  // Strictly sequential regeneration + immediate re-stitching ONLY for targeted motions
  for (let i = 0; i < selectedMotions.length; i++) {
    const motion = selectedMotions[i];
    const motionTallies: SourceTallies = { cache: 0, pixellab: 0, localFallback: 0 };

    console.log(`\nStep ${i + 2}: Motion "${motion.name}" (strictly isolated)`);
    console.log(`  Prompt: "${motion.action}"`);

    const { framesByDir, sourcesSummary } = await generateIsolatedMotionFrames(
      client,
      motion,
      baseMap,
      sampledStyle,
      flags,
      motionTallies,
    );

    await stitchIsolatedMotionAtlas(
      motion.name,
      framesByDir,
      sourcesSummary,
      flags.outputDir,
      flags.dryRun,
    );

    summaryRows.push({ stage: motion.name, tallies: motionTallies });
  }

  printSummaryTable(summaryRows, client, flags);
}

main().catch((err) => {
  if (err instanceof PixelLabQuotaError) {
    console.error(`\n[QUOTA ERROR] ${err.message}`);
    console.error(
      'Tip: Re-run with --provider=auto (default) or --provider=local to use the free local 8-POV skill.',
    );
  } else {
    console.error('\n[FATAL]', err instanceof Error ? err.message : err);
  }
  process.exit(1);
});
