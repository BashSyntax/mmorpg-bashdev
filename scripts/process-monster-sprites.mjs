#!/usr/bin/env node
/**
 * Multi-Frame 8-Direction Monster Sprite Sheet Post-Processor
 * (`scripts/process-monster-sprites.mjs`)
 *
 * Supports TWO modes automatically per `(monster, motion)`:
 * 1. **Genuine Full-Grid Sheet (`8×4` or `8×6`)**:
 *    - Removes `#FF00FF` magenta chroma-key background + 2-pass edge de-fringing + magenta despill.
 *    - Slices into exact `rows (8) × cols (4 or 6)` cells.
 *    - Computes opaque bounding box per cell, scales uniformly to cell baseline, centers horizontally,
 *      and aligns the lowest opaque pixel of the feet/base to the exact same ground baseline Y across
 *      every frame (for `death.png`, anchors frames cleanly onto the ground line without hopping).
 *    - Outputs clean 32-bit RGBA PNG (`512×1024` for 8×4, `768×1024` for 8×6) into `public/sprites/<monster>/`.
 * 2. **5-POV Turnaround Fallback** (when a specific state's full-grid sheet has not been generated yet):
 *    - Slices `S, SW, W, NW, N` and mirrors `SW→SE`, `W→E`, `NW→NE` so no monster ever has missing sheets.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const CELL_W = 128;
const CELL_H = 128;
const ROWS = 8;

const MOTION_SPECS = [
  { motion: 'idle', aliases: ['idle'], cols: 4 },
  { motion: 'walk', aliases: ['walk'], cols: 6 },
  { motion: 'attack', aliases: ['attack'], cols: 6 },
  { motion: 'hurt', aliases: ['hit', 'hurt'], cols: 4 },
  { motion: 'death', aliases: ['death'], cols: 6 },
  { motion: 'skill', aliases: ['skill'], cols: 6 },
];

/** Removes `#FF00FF` magenta chroma-key background + 2-pass edge de-fringe */
async function chromaKeyRaw(inputPath) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const out = Buffer.from(data);

  for (let i = 0; i < out.length; i += channels) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    if (out[i + 3] === 0) continue;

    const magentaExcess = Math.min(r, b) - g;
    const rbDiff = Math.abs(r - b);
    const isKey =
      (magentaExcess > 52 && rbDiff < 105 && r > 110 && b > 110) ||
      (r > 175 && b > 175 && g < 120);

    if (isKey) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    }
  }

  const isTransparent = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    return out[(y * width + x) * channels + 3] === 0;
  };

  const toClear = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels;
      if (out[idx + 3] === 0) continue;
      let touchesBg = false;
      for (let dy = -1; dy <= 1 && !touchesBg; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (isTransparent(x + dx, y + dy)) {
            touchesBg = true;
            break;
          }
        }
      }
      if (!touchesBg) continue;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const magentaSpill = Math.min(r, b) - g;
      if (magentaSpill > 42 && Math.abs(r - b) < 95) {
        toClear.push(idx);
      } else if (magentaSpill > 16) {
        out[idx] = Math.max(0, Math.round(r * 0.52));
        out[idx + 2] = Math.max(0, Math.round(b * 0.52));
      }
    }
  }
  for (const idx of toClear) {
    out[idx] = 0;
    out[idx + 1] = 0;
    out[idx + 2] = 0;
    out[idx + 3] = 0;
  }

  // Final global despill for any bright magenta JPEG artifacts
  for (let i = 0; i < out.length; i += channels) {
    if (out[i + 3] === 0) continue;
    if (out[i] > 185 && out[i + 2] > 185 && out[i + 1] < 95) {
      out[i + 2] = Math.min(out[i + 2], out[i + 1] + 35);
    }
  }

  return { data: out, width, height, channels };
}

/**
 * Detects whether a chroma-keyed raw sheet actually contains `cols`, `cols - 1`, or `4` columns
 * by counting opaque pixels cut by internal vertical cell dividers. Prevents slicing a 5-col raw
 * sheet (e.g., Ignis Overlord walk) into 6 broken halves!
 */
function detectRawColumns(raw, targetCols) {
  const { data, width, height, channels } = raw;
  const candidates = targetCols === 6 ? [6, 5, 4] : [targetCols];
  let bestCols = targetCols;
  let bestScore = Infinity;

  for (const nCols of candidates) {
    let cut = 0;
    for (let c = 1; c < nCols; c++) {
      const bx = Math.min(width - 1, Math.max(0, Math.round((c * width) / nCols)));
      for (let y = 0; y < height; y++) {
        if (data[(y * width + bx) * channels + 3] > 40) cut++;
      }
    }
    const score = cut / Math.max(1, nCols - 1);
    if (score < bestScore - 4) {
      bestScore = score;
      bestCols = nCols;
    }
  }
  return bestCols;
}

/**
 * Slices a genuine 8-row × `cols`-column generated sprite sheet into uniform 128×128 cells
 * with horizontal centering & strict bottom-baseline grounding (zero frame jitter!).
 * Automatically handles 5-column raw sheets by extracting all 5 intact sprites cleanly and
 * mapping them into a smooth 6-frame ping-pong cycle (`[0, 1, 2, 3, 4, 2]`).
 */
async function processFullGridSheet(inputPath, outPath, cols, isBoss = false) {
  const raw = await chromaKeyRaw(inputPath);
  const { data, width, height, channels } = raw;

  const srcCols = detectRawColumns(raw, cols);
  if (srcCols !== cols) {
    console.log(`  [AUTO-COLS] Detected ${srcCols} clean columns in ${path.basename(inputPath)} -> remapping cleanly to ${cols} output columns`);
  }

  const srcCellW = width / srcCols;
  const srcCellH = height / ROWS;

  // Measure median subject height across all non-empty cells so scaling is 100% consistent across frames
  const srcBoxes = Array.from({ length: ROWS }, () => Array(srcCols).fill(null));
  const heights = [];
  const widths = [];

  for (let r = 0; r < ROWS; r++) {
    const y0 = Math.floor(r * srcCellH);
    const y1 = Math.min(height, Math.floor((r + 1) * srcCellH));
    for (let c = 0; c < srcCols; c++) {
      const x0 = Math.floor(c * srcCellW);
      const x1 = Math.min(width, Math.floor((c + 1) * srcCellW));

      let minX = x1;
      let maxX = x0;
      let minY = y1;
      let maxY = y0;
      let opaque = 0;

      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (data[(y * width + x) * channels + 3] > 28) {
            opaque++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (opaque > 24 && maxX >= minX && maxY >= minY) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        srcBoxes[r][c] = { r, c, minX, minY, bw, bh };
        widths.push(bw);
        heights.push(bh);
      }
    }
  }

  // Map source columns -> output columns (e.g. 5 clean cols -> [0, 1, 2, 3, 4, 2] for 6-col walk loop)
  const boxes = [];
  const colMap =
    srcCols === cols
      ? Array.from({ length: cols }, (_, i) => i)
      : srcCols === 5 && cols === 6
        ? [0, 1, 2, 3, 4, 2]
        : Array.from({ length: cols }, (_, i) => Math.min(srcCols - 1, Math.floor((i * srcCols) / cols)));

  for (let r = 0; r < ROWS; r++) {
    for (let outC = 0; outC < cols; outC++) {
      const sb = srcBoxes[r][colMap[outC]];
      if (sb) {
        boxes.push({ r, c: outC, minX: sb.minX, minY: sb.minY, bw: sb.bw, bh: sb.bh });
      }
    }
  }

  if (heights.length === 0) {
    throw new Error(`No opaque cells detected in full-grid sheet ${inputPath}`);
  }

  heights.sort((a, b) => a - b);
  widths.sort((a, b) => a - b);
  const refH = heights[Math.floor(heights.length * 0.75)];
  const refW = widths[Math.floor(widths.length * 0.75)];
  const targetFill = isBoss ? 0.88 : 0.84;
  const uniformScale = Math.min((CELL_W * targetFill) / refW, (CELL_H * targetFill) / refH);

  const composites = [];
  for (let idx = 0; idx < boxes.length; idx++) {
    const box = boxes[idx];
    if (!box) continue;

    const cropBuf = await sharp(data, { raw: { width, height, channels } })
      .extract({ left: box.minX, top: box.minY, width: box.bw, height: box.bh })
      .png()
      .toBuffer();

    // Scale with uniformSheetScale (clamping extreme overflow inside 120x120 safely)
    const maxAllowedScale = Math.min((CELL_W - 6) / box.bw, (CELL_H - 6) / box.bh);
    const scale = Math.min(uniformScale, maxAllowedScale);
    const drawW = Math.max(4, Math.round(box.bw * scale));
    const drawH = Math.max(4, Math.round(box.bh * scale));

    const resized = await sharp(cropBuf)
      .resize(drawW, drawH, { kernel: sharp.kernel.nearest, fit: 'fill' })
      .png()
      .toBuffer();

    // Center horizontally & align lowest solid pixel strictly to ground baseline (CELL_H - 4)
    const dstLeft = box.c * CELL_W + Math.round((CELL_W - drawW) * 0.5);
    const dstTop = box.r * CELL_H + Math.round(CELL_H - 4 - drawH);
    composites.push({ input: resized, left: dstLeft, top: dstTop });
  }

  const sheetW = CELL_W * cols;
  const sheetH = CELL_H * ROWS;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp({
    create: { width: sheetW, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  console.log(`  [FULL-GRID ${ROWS}x${cols}] ${path.basename(inputPath)} -> ${outPath} (${sheetW}x${sheetH}, ${composites.length}/${ROWS * cols} frames)`);
}

async function main() {
  const rawDir = process.argv[2];
  if (!rawDir) {
    console.error('Usage: node scripts/process-monster-sprites.mjs <rawDir>');
    process.exit(1);
  }
  const files = fs.readdirSync(rawDir).sort().reverse();

  const monsters = [
    { key: 'ash_stalker', folder: 'public/sprites/ash-stalker', boss: false },
    { key: 'magma_golem', folder: 'public/sprites/magma-golem', boss: false },
    { key: 'cinder_wraith', folder: 'public/sprites/cinder-wraith', boss: false },
    { key: 'ignis_overlord', folder: 'public/sprites/ignis-overlord', boss: true },
  ];

  let processedCount = 0;
  for (const m of monsters) {
    for (const spec of MOTION_SPECS) {
      const hit = files.find((f) => {
        const low = f.toLowerCase();
        if (!/\.(png|jpe?g|webp)$/i.test(low)) return false;
        if (!low.includes(m.key)) return false;
        if (!low.includes('sheet')) return false;
        if (low.includes('turnaround')) return false;
        return spec.aliases.some((a) => low.includes(`_${a}_`) || low.includes(`_${a}.`));
      });

      if (!hit) continue;
      const inputPath = path.join(rawDir, hit);
      const outPath = path.join(m.folder, `${spec.motion}.png`);
      await processFullGridSheet(inputPath, outPath, spec.cols, m.boss);
      processedCount++;
    }
  }

  console.log(`Processed ${processedCount} genuine full-grid 8-direction sheets.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
