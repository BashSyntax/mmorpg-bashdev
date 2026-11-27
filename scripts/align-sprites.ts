import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/* ============================================================================
 * 8-POV SPRITE SHEET BOTTOM-CENTER ALIGNMENT UTILITY
 *
 * Normalizes a character's 4x8 transparent PNG motion sheets (`idle.png`,
 * `walk.png`, `attack.png`) so every frame is anchored to the exact same
 * bottom-center (feet) pixel coordinate inside a uniform `(cellW*4)x(cellH*8)`
 * transparent RGBA canvas.
 *
 * - Zero chroma-keying: preserves original RGB & alpha pixels 100% untouched.
 * - Exact pixel-to-pixel copy (nearest-neighbor, zero resampling blur).
 * - Automatic row-band & transparent vertical gutter detection so extended
 *   weapons/arrows near nominal grid boundaries are never clipped.
 * - Saves a safety backup of originals into `.cache/align-backup/<char>/`.
 *
 * Usage:
 *   npx tsx scripts/align-sprites.ts --dir=public/sprites/archer
 * ==========================================================================*/

const COLS = 4;
const ROWS = 8;
const MOTIONS = ['idle', 'walk', 'attack'] as const;
const ALPHA_THRESHOLD = 16;
const MARGIN_X = 8;
const MARGIN_TOP = 8;
const BOTTOM_PAD = 4;

interface CellSlice {
  row: number;
  col: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  feetCx: number;
  bottomY: number;
}

interface SheetAnalysis {
  motion: (typeof MOTIONS)[number];
  filePath: string;
  width: number;
  height: number;
  raw: Buffer;
  cells: CellSlice[];
}

function parseDirArg(): string {
  const arg = process.argv.find((a) => a.startsWith('--dir='));
  return path.resolve(process.cwd(), arg ? arg.slice('--dir='.length) : 'public/sprites/archer');
}

function detectRowBands(data: Buffer, width: number, height: number): Array<[number, number]> {
  const bands: Array<[number, number]> = [];
  let inBand = false;
  let startY = 0;

  for (let y = 0; y <= height; y++) {
    let opaqueCount = 0;
    if (y < height) {
      const rowOff = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (data[rowOff + x * 4 + 3] > ALPHA_THRESHOLD) opaqueCount++;
      }
    }
    const active = opaqueCount > 2;
    if (active && !inBand) {
      inBand = true;
      startY = y;
    } else if (!active && inBand) {
      inBand = false;
      bands.push([startY, y - 1]);
    }
  }

  if (bands.length === ROWS) {
    return bands;
  }

  // Fallback to uniform row partitioning if rows touch vertically
  const fallback: Array<[number, number]> = [];
  for (let r = 0; r < ROWS; r++) {
    fallback.push([
      Math.round((r * height) / ROWS),
      Math.round(((r + 1) * height) / ROWS) - 1,
    ]);
  }
  return fallback;
}

function detectColumnCuts(
  data: Buffer,
  width: number,
  ry0: number,
  ry1: number,
): number[] {
  // Compute vertical opacity profile within this row
  const colCounts = new Uint16Array(width);
  for (let y = ry0; y <= ry1; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[rowOff + x * 4 + 3] > ALPHA_THRESHOLD) {
        colCounts[x]++;
      }
    }
  }

  // Find actual active horizontal span so outer blank margins don't skew cut hints
  let spanMin = 0;
  while (spanMin < width && colCounts[spanMin] === 0) spanMin++;
  let spanMax = width - 1;
  while (spanMax > spanMin && colCounts[spanMax] === 0) spanMax--;
  const activeSpan = Math.max(1, spanMax - spanMin + 1);

  const cuts = [0];
  for (let i = 1; i < COLS; i++) {
    const hint = Math.round(spanMin + (activeSpan * i) / COLS);
    const searchRadius = Math.max(40, Math.round(activeSpan * 0.1));
    const lo = Math.max(cuts[i - 1] + 20, hint - searchRadius);
    const hi = Math.min(width - 20, hint + searchRadius);

    // Find the WIDEST transparent gutter near `hint` (so a tiny gap between a character and
    // its own detached arrow/projectile never beats the real inter-column gutter!)
    let bestX = hint;
    let bestCount = Infinity;
    let bestZeroRunMid = -1;
    let bestZeroRunLen = -1;
    let bestZeroRunDist = Infinity;

    let runStart = -1;
    for (let x = lo; x <= hi + 1; x++) {
      const isZero = x <= hi && colCounts[x] === 0;
      if (isZero && runStart < 0) {
        runStart = x;
      } else if (!isZero && runStart >= 0) {
        const runEnd = x - 1;
        const runLen = runEnd - runStart + 1;
        const mid = Math.floor((runStart + runEnd) / 2);
        const dist = Math.abs(mid - hint);
        if (
          runLen > bestZeroRunLen ||
          (runLen === bestZeroRunLen && dist < bestZeroRunDist)
        ) {
          bestZeroRunLen = runLen;
          bestZeroRunDist = dist;
          bestZeroRunMid = mid;
        }
        runStart = -1;
      }
      if (x <= hi && colCounts[x] < bestCount) {
        bestCount = colCounts[x];
        bestX = x;
      }
    }

    cuts.push(bestZeroRunMid >= 0 ? bestZeroRunMid : bestX);
  }
  cuts.push(width);
  return cuts;
}

async function analyzeSheet(
  dir: string,
  motion: (typeof MOTIONS)[number],
): Promise<SheetAnalysis> {
  const filePath = path.join(dir, `${motion}.png`);
  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const rowBands = detectRowBands(data, width, height);
  const cells: CellSlice[] = [];

  for (let row = 0; row < ROWS; row++) {
    const [ry0, ry1] = rowBands[row];
    const cuts = detectColumnCuts(data, width, ry0, ry1);

    for (let col = 0; col < COLS; col++) {
      const x0 = cuts[col];
      const x1 = cuts[col + 1];

      let minX = x1;
      let maxX = -1;
      let minY = ry1 + 1;
      let maxY = -1;

      for (let y = ry0; y <= ry1; y++) {
        const rowOff = y * width * 4;
        for (let x = x0; x < x1; x++) {
          if (data[rowOff + x * 4 + 3] > ALPHA_THRESHOLD) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX < 0 || maxY < 0) {
        // Empty cell safeguard
        const midX = Math.floor((x0 + x1) / 2);
        cells.push({
          row,
          col,
          minX: midX,
          maxX: midX,
          minY: ry0,
          maxY: ry0,
          feetCx: midX,
          bottomY: ry1,
        });
        continue;
      }

      // Compute horizontal anchor from the lower 30% of the sprite (boots/legs/hips),
      // so extended bow/arrow VFX in upper body never pulls the character's feet off-center!
      const spriteH = maxY - minY + 1;
      const lowerTop = Math.floor(maxY - spriteH * 0.3);
      let sumX = 0;
      let count = 0;

      for (let y = lowerTop; y <= maxY; y++) {
        const rowOff = y * width * 4;
        for (let x = minX; x <= maxX; x++) {
          if (data[rowOff + x * 4 + 3] > ALPHA_THRESHOLD) {
            sumX += x;
            count++;
          }
        }
      }

      const feetCx = count > 0 ? Math.round(sumX / count) : Math.round((minX + maxX) / 2);

      cells.push({
        row,
        col,
        minX,
        maxX,
        minY,
        maxY,
        feetCx,
        bottomY: maxY,
      });
    }
  }

  return { motion, filePath, width, height, raw: data, cells };
}

function verifyAlignedBuffer(
  motion: string,
  outRaw: Buffer,
  cellW: number,
  cellH: number,
): void {
  const outW = cellW * COLS;
  let maxCxErr = 0;
  let maxBotErr = 0;
  const targetCx = Math.floor(cellW / 2);
  const targetBot = cellH - 1 - BOTTOM_PAD;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x0 = col * cellW;
      const y0 = row * cellH;
      let minY = cellH;
      let maxY = -1;
      for (let y = 0; y < cellH; y++) {
        const rowOff = ((y0 + y) * outW + x0) * 4;
        for (let x = 0; x < cellW; x++) {
          if (outRaw[rowOff + x * 4 + 3] > ALPHA_THRESHOLD) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY < 0) continue;
      const spriteH = maxY - minY + 1;
      const lowerTop = Math.floor(maxY - spriteH * 0.3);
      let sumX = 0;
      let count = 0;
      for (let y = lowerTop; y <= maxY; y++) {
        const rowOff = ((y0 + y) * outW + x0) * 4;
        for (let x = 0; x < cellW; x++) {
          if (outRaw[rowOff + x * 4 + 3] > ALPHA_THRESHOLD) {
            sumX += x;
            count++;
          }
        }
      }
      const cx = count > 0 ? Math.round(sumX / count) : targetCx;
      maxCxErr = Math.max(maxCxErr, Math.abs(cx - targetCx));
      maxBotErr = Math.max(maxBotErr, Math.abs(maxY - targetBot));
    }
  }

  console.log(
    `  [VERIFY] ${motion}.png -> ${outW}x${cellH * ROWS} (cell ${cellW}x${cellH}) | max feet-center drift: ${maxCxErr}px, max bottom drift: ${maxBotErr}px`,
  );
}

async function main(): Promise<void> {
  const targetDir = parseDirArg();
  const charName = path.basename(targetDir);
  const backupDir = path.resolve(process.cwd(), '.cache/align-backup', charName);

  console.log(`[align-sprites] Inspecting ${targetDir}...`);

  const analyses: SheetAnalysis[] = [];
  for (const motion of MOTIONS) {
    analyses.push(await analyzeSheet(targetDir, motion));
  }

  // Compute global uniform cell dimensions across all 3 motions so idle/walk/attack share
  // the exact same pixel scale, aspect ratio, and bottom-center feet anchor!
  let maxLeftReach = 0;
  let maxRightReach = 0;
  let maxSpriteHeight = 0;

  for (const sheet of analyses) {
    for (const cell of sheet.cells) {
      maxLeftReach = Math.max(maxLeftReach, cell.feetCx - cell.minX);
      maxRightReach = Math.max(maxRightReach, cell.maxX - cell.feetCx);
      maxSpriteHeight = Math.max(maxSpriteHeight, cell.maxY - cell.minY + 1);
    }
  }

  const halfW = Math.max(maxLeftReach, maxRightReach) + MARGIN_X;
  // Round cellW & cellH to clean even integers for exact UV stepping
  const cellW = Math.ceil((halfW * 2) / 2) * 2;
  const cellH = Math.ceil((maxSpriteHeight + MARGIN_TOP + BOTTOM_PAD) / 2) * 2;
  const outW = cellW * COLS;
  const outH = cellH * ROWS;
  const anchorX = Math.floor(cellW / 2);
  const anchorBottomY = cellH - 1 - BOTTOM_PAD;

  console.log(
    `[align-sprites] Uniform normalized grid: ${outW}x${outH} (${COLS}x${ROWS} cells @ ${cellW}x${cellH}, anchor=(${anchorX}, ${anchorBottomY}))`,
  );

  // Save untouched backup originals if not already backed up
  await fs.mkdir(backupDir, { recursive: true });
  for (const sheet of analyses) {
    const backupFile = path.join(backupDir, `${sheet.motion}.png`);
    try {
      await fs.access(backupFile);
    } catch {
      await fs.copyFile(sheet.filePath, backupFile);
      console.log(`  [BACKUP] Saved original to ${path.relative(process.cwd(), backupFile)}`);
    }
  }

  // Exact pixel-copy re-alignment (100% original RGBA untouched, zero resampling)
  for (const sheet of analyses) {
    const outRaw = Buffer.alloc(outW * outH * 4, 0);

    for (const cell of sheet.cells) {
      const dstCellX = cell.col * cellW;
      const dstCellY = cell.row * cellH;
      const dx = anchorX - cell.feetCx;
      const dy = anchorBottomY - cell.bottomY;

      for (let sy = cell.minY; sy <= cell.maxY; sy++) {
        const ty = dstCellY + sy + dy;
        if (ty < dstCellY || ty >= dstCellY + cellH) continue;
        const srcRowOff = sy * sheet.width * 4;
        const dstRowOff = ty * outW * 4;

        for (let sx = cell.minX; sx <= cell.maxX; sx++) {
          const tx = dstCellX + sx + dx;
          if (tx < dstCellX || tx >= dstCellX + cellW) continue;
          const srcIdx = srcRowOff + sx * 4;
          const dstIdx = dstRowOff + tx * 4;
          // Copy native RGBA verbatim (zero alpha or RGB alteration)
          outRaw[dstIdx] = sheet.raw[srcIdx];
          outRaw[dstIdx + 1] = sheet.raw[srcIdx + 1];
          outRaw[dstIdx + 2] = sheet.raw[srcIdx + 2];
          outRaw[dstIdx + 3] = sheet.raw[srcIdx + 3];
        }
      }
    }

    verifyAlignedBuffer(sheet.motion, outRaw, cellW, cellH);

    await sharp(outRaw, {
      raw: { width: outW, height: outH, channels: 4 },
    })
      .png({ compressionLevel: 9, adaptiveFiltering: false })
      .toFile(sheet.filePath);
  }

  console.log(`[align-sprites] Done! All ${MOTIONS.length} sheets in ${charName}/ aligned cleanly.`);
}

main().catch((err) => {
  console.error('[align-sprites] Error:', err);
  process.exit(1);
});
