import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

const SRC = '/Users/bash/.gemini/antigravity/brain/2e119e68-ada1-4041-8adc-543387f6fdd9/town_plaza_birds_spritesheet_v2_1797405290140.jpg';
const OUT = path.resolve('public/sprites/ambient/dove_songbird_sheet.png');

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const rgba = new Uint8Array(data);

  // Chroma-key #FF00FF magenta + edge spill cleanup
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const magentaScore = Math.min(r, b) - g;
    if (magentaScore > 65 && r > 120 && b > 120) {
      rgba[i + 3] = 0;
    } else if (magentaScore > 22 && r > 90 && b > 90) {
      // Softly suppress JPEG magenta fringe along outlines
      const avg = Math.round((r + b) * 0.5);
      const excess = Math.max(0, avg - g);
      rgba[i] = Math.max(0, r - Math.round(excess * 0.85));
      rgba[i + 2] = Math.max(0, b - Math.round(excess * 0.85));
      if (magentaScore > 46) {
        rgba[i + 3] = Math.round(rgba[i + 3] * 0.25);
      }
    }
  }

  // Re-center each of the 4x4 cells into a uniform 512x512 (128x128 per cell) sheet
  const COLS = 4;
  const ROWS = 4;
  const CELL = 128;
  const cellW = Math.floor(width / COLS);
  const cellH = Math.floor(height / ROWS);
  const composites = [];

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x0 = col * cellW;
      const y0 = row * cellH;
      let minX = cellW, minY = cellH, maxX = -1, maxY = -1;
      for (let y = 0; y < cellH; y++) {
        for (let x = 0; x < cellW; x++) {
          const idx = ((y0 + y) * width + (x0 + x)) * 4;
          if (rgba[idx + 3] > 28) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const cropped = await sharp(Buffer.from(rgba), { raw: { width, height, channels: 4 } })
        .extract({ left: x0 + minX, top: y0 + minY, width: bw, height: bh })
        .resize(108, 108, { fit: 'inside', kernel: 'nearest' })
        .toBuffer({ resolveWithObject: true });

      const dx = Math.floor((CELL - cropped.info.width) / 2);
      // Ground rows (0, 2) bottom-aligned with 10px margin; flight rows (1, 3) centered
      const dy = row === 0 || row === 2
        ? CELL - cropped.info.height - 10
        : Math.floor((CELL - cropped.info.height) / 2);

      composites.push({
        input: await sharp(cropped.data, {
          raw: { width: cropped.info.width, height: cropped.info.height, channels: 4 },
        }).png().toBuffer(),
        left: col * CELL + dx,
        top: row * CELL + Math.max(4, dy),
      });
    }
  }

  await sharp({
    create: { width: COLS * CELL, height: ROWS * CELL, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .png()
    .toFile(OUT);

  console.log(`Processed ${composites.length}/16 bird frames -> ${OUT} (${COLS * CELL}x${ROWS * CELL})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
