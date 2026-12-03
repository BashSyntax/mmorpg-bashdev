import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Strips solid pure-white (#FFFFFF) backgrounds from environment sprite sheets inside
 * `public/environment/{trees,rocks,plants,props}/`.
 *
 * Automatically detects:
 * - **8-Direction 4×2 Turnaround Sheets (`width / height >= 1.5`):**
 *   Processes all 8 cells (`4 cols × 2 rows`) independently via per-cell outer-edge BFS
 *   flood-fill, enclosed flat-white hole removal, and 1px AA edge cleanup while strictly
 *   preserving exact `W × H` canvas dimensions and cell alignment (NEVER crops 4×2 sheets).
 * - **Single-Image 1×1 Fallback Sprites (`width / height < 1.5`):**
 *   Runs the same background cleanup, plus optional ground-flush transparent crop (`--no-trim` disables).
 *
 * Interior white/bright highlights (crystals, blossoms, glass, stone sheen) are preserved.
 * NEVER touches `public/environment/ground/` or `public/environment/buildings/` (seamless opaque tiles).
 *
 * Usage:
 *   npm run clean:env
 *   npm run clean:env -- --only=trees
 *   npm run clean:env -- --only=oak-tree.png
 *   npm run clean:env -- --grid=4x2
 *   npm run clean:env -- --no-trim
 */

const SPRITE_CATEGORIES = ['trees', 'rocks', 'plants', 'props'] as const;

type GridMode = 'auto' | '4x2' | '1x1';

function isOuterBgPixel(r: number, g: number, b: number, a: number): boolean {
  if (a === 0) return true;
  if (r >= 238 && g >= 238 && b >= 238) return true;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC - minC;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum >= 228 && sat <= 50;
}

function isPureFlatWhite(r: number, g: number, b: number, a: number): boolean {
  return a > 0 && r >= 247 && g >= 247 && b >= 247;
}

function cleanCellRegion(
  out: Buffer,
  imgW: number,
  x0: number,
  y0: number,
  cw: number,
  ch: number,
): { bgCleared: number; cutoutsCleared: number; edgeSmoothed: number } {
  const visited = new Uint8Array(cw * ch);
  const isBg = new Uint8Array(cw * ch);
  const queue = new Int32Array(cw * ch);
  let head = 0;
  let tail = 0;

  let bgCleared = 0;
  let cutoutsCleared = 0;
  let edgeSmoothed = 0;

  const trySeed = (lx: number, ly: number) => {
    if (lx < 0 || lx >= cw || ly < 0 || ly >= ch) return;
    const pos = ly * cw + lx;
    if (visited[pos]) return;
    const idx = ((y0 + ly) * imgW + (x0 + lx)) * 4;
    if (isOuterBgPixel(out[idx], out[idx + 1], out[idx + 2], out[idx + 3])) {
      visited[pos] = 1;
      isBg[pos] = 1;
      queue[tail++] = pos;
    }
  };

  // 1. Seed all 4 outer edges of this cell
  for (let lx = 0; lx < cw; lx++) {
    trySeed(lx, 0);
    trySeed(lx, ch - 1);
  }
  for (let ly = 0; ly < ch; ly++) {
    trySeed(0, ly);
    trySeed(cw - 1, ly);
  }

  while (head < tail) {
    const pos = queue[head++];
    const lx = pos % cw;
    const ly = (pos - lx) / cw;

    const idx = ((y0 + ly) * imgW + (x0 + lx)) * 4;
    if (out[idx + 3] > 0) bgCleared++;
    out[idx] = 0;
    out[idx + 1] = 0;
    out[idx + 2] = 0;
    out[idx + 3] = 0;

    if (lx > 0) trySeed(lx - 1, ly);
    if (lx + 1 < cw) trySeed(lx + 1, ly);
    if (ly > 0) trySeed(lx, ly - 1);
    if (ly + 1 < ch) trySeed(lx, ly + 1);
  }

  // 2. Remove enclosed flat pure-white background holes (branch gaps, fence rails, bench slats)
  //    Area threshold protects small specular interior white pixel highlights.
  const minCutoutArea = Math.max(48, Math.floor(cw * ch * 0.0025));
  const holeVisited = new Uint8Array(cw * ch);
  const compQueue = new Int32Array(cw * ch);

  for (let ly = 1; ly < ch - 1; ly++) {
    for (let lx = 1; lx < cw - 1; lx++) {
      const startPos = ly * cw + lx;
      if (isBg[startPos] || holeVisited[startPos]) continue;
      const sIdx = ((y0 + ly) * imgW + (x0 + lx)) * 4;
      if (!isPureFlatWhite(out[sIdx], out[sIdx + 1], out[sIdx + 2], out[sIdx + 3])) continue;

      let qh = 0;
      let qt = 0;
      holeVisited[startPos] = 1;
      compQueue[qt++] = startPos;

      while (qh < qt) {
        const p = compQueue[qh++];
        const px = p % cw;
        const py = (p - px) / cw;
        const neighbors: Array<[number, number]> = [
          [px - 1, py],
          [px + 1, py],
          [px, py - 1],
          [px, py + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
          const np = ny * cw + nx;
          if (isBg[np] || holeVisited[np]) continue;
          const nIdx = ((y0 + ny) * imgW + (x0 + nx)) * 4;
          if (isPureFlatWhite(out[nIdx], out[nIdx + 1], out[nIdx + 2], out[nIdx + 3])) {
            holeVisited[np] = 1;
            compQueue[qt++] = np;
          }
        }
      }

      if (qt >= minCutoutArea) {
        for (let k = 0; k < qt; k++) {
          const p = compQueue[k];
          isBg[p] = 1;
          const px = p % cw;
          const py = (p - px) / cw;
          const idx = ((y0 + py) * imgW + (x0 + px)) * 4;
          out[idx] = 0;
          out[idx + 1] = 0;
          out[idx + 2] = 0;
          out[idx + 3] = 0;
          cutoutsCleared++;
        }
      }
    }
  }

  // 3. Soft 1px anti-alias fringe cleanup ONLY on pixels directly adjacent to cleared background
  for (let ly = 0; ly < ch; ly++) {
    for (let lx = 0; lx < cw; lx++) {
      const pos = ly * cw + lx;
      if (isBg[pos]) continue;
      const idx = ((y0 + ly) * imgW + (x0 + lx)) * 4;
      const a = out[idx + 3];
      if (a === 0) continue;

      const touchesBg =
        (lx > 0 && isBg[pos - 1]) ||
        (lx + 1 < cw && isBg[pos + 1]) ||
        (ly > 0 && isBg[pos - cw]) ||
        (ly + 1 < ch && isBg[pos + cw]);

      if (!touchesBg) continue;

      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum > 205 && sat < 36) {
        const keepFrac = Math.max(0, Math.min(1, (230 - lum) / 26));
        const newAlpha = Math.round(a * keepFrac);
        out[idx + 3] = newAlpha;
        if (newAlpha === 0) {
          out[idx] = 0;
          out[idx + 1] = 0;
          out[idx + 2] = 0;
        }
        edgeSmoothed++;
      } else if (lum > 218 && sat < 64) {
        const keepFrac = Math.max(0.18, Math.min(1, (238 - lum) / 22));
        out[idx + 3] = Math.round(a * keepFrac);
        edgeSmoothed++;
      }
    }
  }

  return { bgCleared, cutoutsCleared, edgeSmoothed };
}

function hasTransparentCorners(data: Buffer, width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  const corners: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  return corners.every(([x, y]) => data[(y * width + x) * 4 + 3] === 0);
}

async function cleanSpritePng(
  absPath: string,
  gridMode: GridMode,
  trimSingleSprite: boolean,
  forceClean: boolean,
): Promise<'cleaned' | 'skipped'> {
  const relPath = path.relative(process.cwd(), absPath);
  const { data, info } = await sharp(absPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;

  // Automatically skip PNGs that already have a true transparent background (alpha === 0 at all 4 corners)
  if (!forceClean && hasTransparentCorners(data, W, H)) {
    console.log(
      `[clean-env] SKIP ${relPath} (${W}x${H}) — already has transparent background (alpha=0 at corners)`,
    );
    return 'skipped';
  }

  const out = Buffer.from(data);

  const is4x2Sheet =
    gridMode === '4x2' || (gridMode === 'auto' && H > 0 && W / H >= 1.5 && W >= 64 && H >= 32);

  const cols = is4x2Sheet ? 4 : 1;
  const rows = is4x2Sheet ? 2 : 1;

  let totalBgCleared = 0;
  let totalCutoutsCleared = 0;
  let totalEdgeSmoothed = 0;

  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor((row * H) / rows);
    const y1 = Math.floor(((row + 1) * H) / rows);
    const ch = y1 - y0;
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor((col * W) / cols);
      const x1 = Math.floor(((col + 1) * W) / cols);
      const cw = x1 - x0;
      const stats = cleanCellRegion(out, W, x0, y0, cw, ch);
      totalBgCleared += stats.bgCleared;
      totalCutoutsCleared += stats.cutoutsCleared;
      totalEdgeSmoothed += stats.edgeSmoothed;
    }
  }

  // Strictly preserve full canvas dimensions and exact cell alignment for 4x2 sheets!
  // Only optionally trim excess transparent margins on legacy 1x1 single sprites.
  let finalWidth = W;
  let finalHeight = H;
  let pipeline = sharp(out, { raw: { width: W, height: H, channels: 4 } });

  if (!is4x2Sheet && trimSingleSprite) {
    let minX = W;
    let minY = H;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (out[(y * W + x) * 4 + 3] > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX >= minX && maxY >= minY) {
      const padSide = 2;
      const left = Math.max(0, minX - padSide);
      const top = Math.max(0, minY - padSide);
      const right = Math.min(W - 1, maxX + padSide);
      const bottom = maxY;
      const cropW = right - left + 1;
      const cropH = bottom - top + 1;
      if (cropW < W || cropH < H) {
        pipeline = pipeline.extract({ left, top, width: cropW, height: cropH });
        finalWidth = cropW;
        finalHeight = cropH;
      }
    }
  }

  const tmpPath = `${absPath}.tmp.png`;
  await pipeline.png({ compressionLevel: 9 }).toFile(tmpPath);
  fs.renameSync(tmpPath, absPath);

  const layoutTag = is4x2Sheet ? '4x2 8-dir (cell-aligned)' : '1x1 single';
  const dimNote =
    finalWidth !== W || finalHeight !== H ? `${W}x${H} -> ${finalWidth}x${finalHeight}` : `${W}x${H}`;
  console.log(
    `[clean-env] ${relPath} [${layoutTag} · ${dimNote}]: cleared ${totalBgCleared} bg px, ${totalCutoutsCleared} hole px, smoothed ${totalEdgeSmoothed} edge px`,
  );
  return 'cleaned';
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const onlyArg = argv.find((a) => a.startsWith('--only='));
  const onlyFilter = onlyArg ? onlyArg.slice('--only='.length).toLowerCase() : null;
  const gridArg = argv.find((a) => a.startsWith('--grid='));
  const gridRaw = gridArg ? gridArg.slice('--grid='.length).toLowerCase() : 'auto';
  const gridMode: GridMode = gridRaw === '4x2' || gridRaw === '1x1' ? gridRaw : 'auto';
  const trimSingleSprite = !argv.includes('--no-trim');
  const forceClean = argv.includes('--force');

  const envRoot = path.resolve(process.cwd(), 'public', 'environment');
  const targets: string[] = [];

  for (const cat of SPRITE_CATEGORIES) {
    const dir = path.join(envRoot, cat);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.toLowerCase().endsWith('.png') || entry.endsWith('.tmp.png')) continue;
      const absPath = path.join(dir, entry);
      if (
        onlyFilter &&
        cat !== onlyFilter &&
        entry.toLowerCase() !== onlyFilter &&
        !absPath.toLowerCase().includes(onlyFilter)
      ) {
        continue;
      }
      targets.push(absPath);
    }
  }

  if (targets.length === 0) {
    console.log(
      '[clean-env] No .png sprites found in public/environment/{trees,rocks,plants,props}/ yet.',
    );
    return;
  }

  let cleanedCount = 0;
  let skippedCount = 0;
  for (const file of targets) {
    const outcome = await cleanSpritePng(file, gridMode, trimSingleSprite, forceClean);
    if (outcome === 'cleaned') cleanedCount++;
    else skippedCount++;
  }
  console.log(
    `[clean-env] Done! Cleaned ${cleanedCount} sprite(s), skipped ${skippedCount} already-transparent sprite(s).`,
  );
}

main().catch((err: unknown) => {
  console.error('[clean-env] Failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
