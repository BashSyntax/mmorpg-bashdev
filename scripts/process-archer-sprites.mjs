#!/usr/bin/env node
/**
 * Archer ("Gale-Clockwork Falconer") 8-Direction 4×8 Sprite Sheet Post-Processor
 * (`scripts/process-archer-sprites.mjs`)
 *
 * - Removes `#FF00FF` magenta chroma-key background + 2-pass edge de-fringing + magenta despill.
 * - Preserves the exact native `832×1248` (`208×156` per cell, 4 cols × 8 rows) fixed-grid geometry
 *   1:1 across all 6 motions (`idle`, `walk`, `attack`, `skill`, `hurt`, `death`) so character height,
 *   pixel density, and bottom-center foot baseline stay 100% locked with zero per-frame auto-cropping
 *   or scale jitter.
 * - When `death` is not yet generated natively (e.g. image-gen 429 quota), synthesizes a crisp
 *   nearest-neighbor 4-frame collapse `death.png` directly from the Gale-Clockwork `hurt` frames so
 *   character identity stays 100% consistent in-game until a native `death.png` is generated.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const COLS = 4;
const ROWS = 8;
const OUT_DIR = path.resolve(process.cwd(), 'public/sprites/archer');

const RAW_SOURCES = {
  idle: '/Users/bash/.gemini/antigravity/brain/7d2a7164-5503-4e7e-8452-27ebf4bf1098/scratch/archer_gale_idle_master_ref.png',
  walk: '/Users/bash/.gemini/antigravity/brain/7d2a7164-5503-4e7e-8452-27ebf4bf1098/archer_gale_walk_v2_1797474563774.jpg',
  attack: '/Users/bash/.gemini/antigravity/brain/7d2a7164-5503-4e7e-8452-27ebf4bf1098/archer_attack_sheet_v2_1797474686960.jpg',
  skill: '/Users/bash/.gemini/antigravity/brain/7d2a7164-5503-4e7e-8452-27ebf4bf1098/archer_skill_sheet_final_1797474826782.jpg',
  hurt: '/Users/bash/.gemini/antigravity/brain/7d2a7164-5503-4e7e-8452-27ebf4bf1098/archer_hurt_spritesheet_1797474894317.jpg',
};

/** Removes `#FF00FF` magenta chroma-key background + 2-pass edge de-fringe + despill */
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
      (magentaExcess > 48 && rbDiff < 110 && r > 105 && b > 105) ||
      (r > 170 && b > 170 && g < 125);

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

  // 2-pass edge de-fringe so no magenta halo remains around dark pixel outlines
  for (let pass = 0; pass < 2; pass++) {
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
        if (magentaSpill > 34 && Math.abs(r - b) < 95) {
          toClear.push(idx);
        } else if (magentaSpill > 12) {
          out[idx] = Math.max(0, Math.round(r * 0.45));
          out[idx + 2] = Math.max(0, Math.round(b * 0.45));
        }
      }
    }
    for (const idx of toClear) {
      out[idx] = 0;
      out[idx + 1] = 0;
      out[idx + 2] = 0;
      out[idx + 3] = 0;
    }
  }

  // Final global despill for any bright magenta JPEG ringing artifacts
  for (let i = 0; i < out.length; i += channels) {
    if (out[i + 3] === 0) continue;
    if (out[i] > 180 && out[i + 2] > 180 && out[i + 1] < 100) {
      out[i + 2] = Math.min(out[i + 2], out[i + 1] + 30);
    }
  }

  return { data: out, width, height, channels };
}

/**
 * Nearest-neighbor pixel-art rotation + ground-baseline placement for fallback `death.png`
 * synthesized from the Gale-Clockwork `hurt` frames (stagger -> buckle -> fall -> collapsed).
 */
function buildDeathSheetFromHurt(hurtRaw) {
  const { data, width, height } = hurtRaw;
  const cw = width / COLS;
  const ch = height / ROWS;
  const out = Buffer.alloc(width * height * 4, 0);

  // Per-column fall progression: source hurt col, rotation degrees (sign flipped for left-facing rows), ground Y, slight dim
  const STAGES = [
    { srcCol: 1, deg: -8, groundY: ch - 6, brightness: 1.0 },
    { srcCol: 2, deg: -32, groundY: ch - 6, brightness: 0.96 },
    { srcCol: 2, deg: -68, groundY: ch - 5, brightness: 0.9 },
    { srcCol: 2, deg: -86, groundY: ch - 5, brightness: 0.84 },
  ];

  // Rows 1 (SW), 2 (W), 3 (NW) face left -> tip backward to the right (+deg); others tip left (-deg)
  const LEFT_FACING_ROWS = new Set([1, 2, 3]);

  for (let r = 0; r < ROWS; r++) {
    const cy0 = r * ch;
    const dirSign = LEFT_FACING_ROWS.has(r) ? -1 : 1;

    for (let c = 0; c < COLS; c++) {
      const stage = STAGES[c];
      const srcCx0 = stage.srcCol * cw;
      const dstCx0 = c * cw;

      // Measure opaque bounds of the source hurt cell
      let minX = cw;
      let maxX = -1;
      let minY = ch;
      let maxY = -1;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const a = data[((cy0 + y) * width + (srcCx0 + x)) * 4 + 3];
          if (a > 64) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) continue;

      const pivotX = (minX + maxX) * 0.5;
      const pivotY = maxY;
      const rad = (stage.deg * dirSign * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);

      // Compute rotated bounding box to anchor lowest opaque pixel cleanly to stage.groundY and center X
      const temp = Buffer.alloc(cw * ch * 4, 0);
      let rMinX = cw;
      let rMaxX = -1;
      let rMaxY = -1;

      for (let dy = 0; dy < ch; dy++) {
        for (let dx = 0; dx < cw; dx++) {
          const rx = dx - cw * 0.5;
          const ry = dy - ch * 0.65;
          // Inverse rotate into source cell coords around pivot
          const sx = Math.round(rx * cosA + ry * sinA + pivotX);
          const sy = Math.round(-rx * sinA + ry * cosA + pivotY - (maxY - minY) * 0.35);
          if (sx < 0 || sx >= cw || sy < 0 || sy >= ch) continue;

          const sIdx = ((cy0 + sy) * width + (srcCx0 + sx)) * 4;
          const a = data[sIdx + 3];
          if (a < 64) continue;

          const tIdx = (dy * cw + dx) * 4;
          temp[tIdx] = Math.round(data[sIdx] * stage.brightness);
          temp[tIdx + 1] = Math.round(data[sIdx + 1] * stage.brightness);
          temp[tIdx + 2] = Math.round(data[sIdx + 2] * stage.brightness);
          temp[tIdx + 3] = a;

          if (dx < rMinX) rMinX = dx;
          if (dx > rMaxX) rMaxX = dx;
          if (dy > rMaxY) rMaxY = dy;
        }
      }

      if (rMaxX < rMinX || rMaxY < 0) continue;

      const shiftX = Math.round(cw * 0.5 - (rMinX + rMaxX) * 0.5);
      const shiftY = Math.round(stage.groundY - rMaxY);

      for (let y = 0; y < ch; y++) {
        const ty = y + shiftY;
        if (ty < 2 || ty >= ch - 2) continue;
        for (let x = 0; x < cw; x++) {
          const tIdx = (y * cw + x) * 4;
          if (temp[tIdx + 3] === 0) continue;
          const tx = x + shiftX;
          if (tx < 2 || tx >= cw - 2) continue;
          const dIdx = ((cy0 + ty) * width + (dstCx0 + tx)) * 4;
          out[dIdx] = temp[tIdx];
          out[dIdx + 1] = temp[tIdx + 1];
          out[dIdx + 2] = temp[tIdx + 2];
          out[dIdx + 3] = temp[tIdx + 3];
        }
      }
    }
  }

  return { data: out, width, height, channels: 4 };
}

async function savePng(raw, outPath) {
  await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: raw.channels },
  })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toFile(outPath);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const processed = {};

  for (const [motion, srcPath] of Object.entries(RAW_SOURCES)) {
    const raw = await chromaKeyRaw(srcPath);
    const outPath = path.join(OUT_DIR, `${motion}.png`);
    await savePng(raw, outPath);
    processed[motion] = raw;
    console.log(
      `[OK] ${motion}.png -> ${outPath} (${raw.width}x${raw.height}, cell ${raw.width / COLS}x${raw.height / ROWS})`,
    );
  }

  const deathRaw = buildDeathSheetFromHurt(processed.hurt);
  const deathOut = path.join(OUT_DIR, 'death.png');
  await savePng(deathRaw, deathOut);
  console.log(
    `[OK] death.png (fallback from hurt) -> ${deathOut} (${deathRaw.width}x${deathRaw.height}, cell ${deathRaw.width / COLS}x${deathRaw.height / ROWS})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
