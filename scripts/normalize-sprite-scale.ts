import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/* ============================================================================
 * SPRITE SCALE & FOOT-BASELINE NORMALIZATION UTILITY
 *
 * Audits `idle.png`, `walk.png`, and `attack.png` inside a character's sprite
 * folder and scales any mismatched motion sheet (e.g. `pendekar/idle.png`
 * being ~10% shorter than `walk.png` / `attack.png`) using crisp nearest-neighbor
 * (`sharp.kernel.nearest`, zero blur) while locking every frame to the exact
 * same horizontal feet-center and bottom foot baseline (`BOTTOM_PAD = 4px`).
 *
 * Usage:
 *   npx tsx scripts/normalize-sprite-scale.ts --dir=public/sprites/pendekar
 * ==========================================================================*/

const COLS = 4;
const ROWS = 8;
const MOTIONS = ['idle', 'walk', 'attack'] as const;
type Motion = (typeof MOTIONS)[number];

const ALPHA_THRESHOLD = 16;
const BOTTOM_PAD = 4;
const DEFAULT_THRESHOLD_PCT = 5;

interface CellBox {
  row: number;
  col: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  w: number;
  h: number;
}

interface MotionInfo {
  motion: Motion;
  filePath: string;
  width: number;
  height: number;
  cellW: number;
  cellH: number;
  raw: Buffer;
  cells: CellBox[];
  avgH: number;
  maxH: number;
  fillPct: number;
}

function parseArgs(): { dir: string; thresholdPct: number; refMotion: Motion } {
  const dirArg = process.argv.find((a) => a.startsWith('--dir='));
  const thrArg = process.argv.find((a) => a.startsWith('--threshold='));
  const refArg = process.argv.find((a) => a.startsWith('--ref='));
  const dir = path.resolve(process.cwd(), dirArg ? dirArg.slice('--dir='.length) : 'public/sprites/pendekar');
  const thresholdPct = thrArg ? Number(thrArg.slice('--threshold='.length)) : DEFAULT_THRESHOLD_PCT;
  const refMotion = (refArg ? refArg.slice('--ref='.length) : 'walk') as Motion;
  return { dir, thresholdPct, refMotion };
}

async function analyzeMotion(dir: string, motion: Motion): Promise<MotionInfo> {
  const filePath = path.join(dir, `${motion}.png`);
  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const cellW = Math.floor(width / COLS);
  const cellH = Math.floor(height / ROWS);
  const cells: CellBox[] = [];
  let sumH = 0;
  let maxH = 0;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x0 = Math.floor((col * width) / COLS);
      const x1 = Math.floor(((col + 1) * width) / COLS);
      const y0 = Math.floor((row * height) / ROWS);
      const y1 = Math.floor(((row + 1) * height) / ROWS);

      let minX = x1;
      let maxX = -1;
      let minY = y1;
      let maxY = -1;

      for (let y = y0; y < y1; y++) {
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

      const w = maxX >= minX ? maxX - minX + 1 : 1;
      const h = maxY >= minY ? maxY - minY + 1 : 1;
      if (maxY >= minY) {
        sumH += h;
        if (h > maxH) maxH = h;
      }
      cells.push({ row, col, minX, maxX, minY, maxY, w, h });
    }
  }

  const avgH = sumH / Math.max(1, cells.length);
  return {
    motion,
    filePath,
    width,
    height,
    cellW,
    cellH,
    raw: data,
    cells,
    avgH,
    maxH,
    fillPct: (avgH / cellH) * 100,
  };
}

function measureFeetAnchor(raw: Buffer, w: number, h: number): { feetCx: number; bottomY: number } {
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const off = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (raw[off + x * 4 + 3] > ALPHA_THRESHOLD) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxY < 0) return { feetCx: Math.floor(w / 2), bottomY: h - 1 };

  const spriteH = maxY - minY + 1;
  const lowerTop = Math.floor(maxY - spriteH * 0.3);
  let sumX = 0;
  let count = 0;
  for (let y = lowerTop; y <= maxY; y++) {
    const off = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (raw[off + x * 4 + 3] > ALPHA_THRESHOLD) {
        sumX += x;
        count++;
      }
    }
  }
  return {
    feetCx: count > 0 ? Math.round(sumX / count) : Math.floor(w / 2),
    bottomY: maxY,
  };
}

async function normalizeMotionSheet(
  sheet: MotionInfo,
  targetAvgH: number,
  targetCellW: number,
  targetCellH: number,
): Promise<void> {
  const rawScale = targetAvgH / sheet.avgH;
  // Cap scale gently so the tallest frame never clips the top edge (keeps >= 4px headroom)
  const maxSafeScale = (targetCellH - BOTTOM_PAD - 4) / sheet.maxH;
  const scale = Math.min(rawScale, maxSafeScale);

  const outW = targetCellW * COLS;
  const outH = targetCellH * ROWS;
  const anchorX = Math.floor(targetCellW / 2);
  const anchorBottomY = targetCellH - 1 - BOTTOM_PAD;
  const outRaw = Buffer.alloc(outW * outH * 4, 0);

  console.log(
    `  [SCALE] ${sheet.motion}.png: avgH ${sheet.avgH.toFixed(1)}px -> target ${targetAvgH.toFixed(1)}px (nearest scale=${scale.toFixed(4)}x, grid=${outW}x${outH})`,
  );

  for (const cell of sheet.cells) {
    if (cell.maxX < cell.minX || cell.maxY < cell.minY) continue;

    // Extract exact tight crop of this frame
    const cropBuf = Buffer.alloc(cell.w * cell.h * 4, 0);
    for (let y = 0; y < cell.h; y++) {
      const srcOff = ((cell.minY + y) * sheet.width + cell.minX) * 4;
      const dstOff = y * cell.w * 4;
      sheet.raw.copy(cropBuf, dstOff, srcOff, srcOff + cell.w * 4);
    }

    const scaledW = Math.max(1, Math.round(cell.w * scale));
    const scaledH = Math.max(1, Math.round(cell.h * scale));

    const { data: resized, info } = await sharp(cropBuf, {
      raw: { width: cell.w, height: cell.h, channels: 4 },
    })
      .resize(scaledW, scaledH, { kernel: sharp.kernel.nearest })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { feetCx, bottomY } = measureFeetAnchor(resized, info.width, info.height);
    const dstCellX = cell.col * targetCellW;
    const dstCellY = cell.row * targetCellH;
    const dx = anchorX - feetCx;
    const dy = anchorBottomY - bottomY;

    for (let sy = 0; sy < info.height; sy++) {
      const ty = dstCellY + sy + dy;
      if (ty < dstCellY || ty >= dstCellY + targetCellH) continue;
      const srcRowOff = sy * info.width * 4;
      const dstRowOff = ty * outW * 4;
      for (let sx = 0; sx < info.width; sx++) {
        const tx = dstCellX + sx + dx;
        if (tx < dstCellX || tx >= dstCellX + targetCellW) continue;
        const srcIdx = srcRowOff + sx * 4;
        if (resized[srcIdx + 3] === 0) continue;
        const dstIdx = dstRowOff + tx * 4;
        outRaw[dstIdx] = resized[srcIdx];
        outRaw[dstIdx + 1] = resized[srcIdx + 1];
        outRaw[dstIdx + 2] = resized[srcIdx + 2];
        outRaw[dstIdx + 3] = resized[srcIdx + 3];
      }
    }
  }

  await sharp(outRaw, {
    raw: { width: outW, height: outH, channels: 4 },
  })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toFile(sheet.filePath);

  const after = await analyzeMotion(path.dirname(sheet.filePath), sheet.motion);
  console.log(
    `  [VERIFY] ${sheet.motion}.png -> ${after.width}x${after.height} | avgH=${after.avgH.toFixed(1)}px (${after.fillPct.toFixed(1)}% fill)`,
  );
}

async function main(): Promise<void> {
  const { dir, thresholdPct, refMotion } = parseArgs();
  const charName = path.basename(dir);
  const backupDir = path.resolve(process.cwd(), '.cache/align-backup', charName);

  console.log(`[normalize-sprite-scale] Auditing ${dir} (ref=${refMotion}, threshold=${thresholdPct}%)...`);

  const infos = new Map<Motion, MotionInfo>();
  for (const m of MOTIONS) {
    infos.set(m, await analyzeMotion(dir, m));
  }

  const ref = infos.get(refMotion)!;
  await fs.mkdir(backupDir, { recursive: true });

  let modified = 0;
  for (const m of MOTIONS) {
    const sheet = infos.get(m)!;
    const diffPct = (Math.abs(sheet.avgH - ref.avgH) / ref.avgH) * 100;
    console.log(
      `  ${m.padEnd(6)}: ${sheet.width}x${sheet.height} (cell ${sheet.cellW}x${sheet.cellH}) | avgH=${sheet.avgH.toFixed(1)}px (${sheet.fillPct.toFixed(1)}%) | diff vs ${refMotion}: ${diffPct.toFixed(1)}%`,
    );

    if (m !== refMotion && diffPct > thresholdPct) {
      const backupFile = path.join(backupDir, `${m}.png`);
      try {
        await fs.access(backupFile);
      } catch {
        await fs.copyFile(sheet.filePath, backupFile);
        console.log(`  [BACKUP] Saved original to ${path.relative(process.cwd(), backupFile)}`);
      }
      await normalizeMotionSheet(sheet, ref.avgH, ref.cellW, ref.cellH);
      modified++;
    }
  }

  console.log(
    modified > 0
      ? `[normalize-sprite-scale] Normalized ${modified} sheet(s) in ${charName}/ cleanly.`
      : `[normalize-sprite-scale] All sheets in ${charName}/ already within ${thresholdPct}% of ${refMotion}.`,
  );
}

main().catch((err) => {
  console.error('[normalize-sprite-scale] Error:', err);
  process.exit(1);
});
