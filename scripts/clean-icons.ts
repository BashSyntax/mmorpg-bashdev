import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Cleans white backgrounds (and square cell frames on equip.png) from 4x4 icon sheets
 * using strict per-cell outer-edge BFS flood-fill + 1px adjacent AA fringe cleanup +
 * large flat pure-white enclosed cutout removal (ring/bow/key holes), preserving 100%
 * of interior white/tinted highlights (potions, steel blades, bones, scrolls, armor).
 */

interface SheetJob {
  filePath: string;
  stripSquareFrame: boolean;
  /** Optional override for enclosed flat-white cutout threshold (e.g. karambit/strap holes) */
  minCutoutArea?: number;
}

const SHEETS: readonly SheetJob[] = [
  { filePath: 'public/icons/items.png', stripSquareFrame: false },
  { filePath: 'public/icons/equip.png', stripSquareFrame: true },
  { filePath: 'public/icons/equip-2.png', stripSquareFrame: false, minCutoutArea: 45 },
];

function isOuterBgPixel(r: number, g: number, b: number, a: number): boolean {
  if (a === 0) return true;
  if (r >= 238 && g >= 238 && b >= 238) return true;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC - minC;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  // Dissolve near-white & faint pastel white-matte halos outside the dark pixel outline
  return lum >= 226 && sat <= 56;
}

function isPureFlatWhite(r: number, g: number, b: number, a: number): boolean {
  return a > 0 && r >= 247 && g >= 247 && b >= 247;
}

async function cleanIconSheet(job: SheetJob): Promise<void> {
  const absPath = path.resolve(job.filePath);
  const { data, info } = await sharp(absPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;
  const cw = Math.floor(W / 4);
  const ch = Math.floor(H / 4);
  const out = Buffer.from(data);

  // Frame border thickness + inner corner rivet box for framed 128x128 equip cells
  const frameEdge = job.stripSquareFrame ? Math.round(cw * 0.075) : 0; // ~10px on 128px cell
  const cornerRivet = job.stripSquareFrame ? Math.round(cw * 0.12) : 0; // ~15px corner rivet square

  let totalBgCleared = 0;
  let totalCutoutsCleared = 0;
  let totalEdgeSmoothed = 0;

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x0 = col * cw;
      const y0 = row * ch;

      // 1. Strip outer square border & corner rivets on framed equip cells
      if (job.stripSquareFrame) {
        for (let ly = 0; ly < ch; ly++) {
          for (let lx = 0; lx < cw; lx++) {
            const inEdge =
              lx < frameEdge || lx >= cw - frameEdge || ly < frameEdge || ly >= ch - frameEdge;
            const inCorner =
              (lx < cornerRivet || lx >= cw - cornerRivet) &&
              (ly < cornerRivet || ly >= ch - cornerRivet);
            if (inEdge || inCorner) {
              const idx = ((y0 + ly) * W + (x0 + lx)) * 4;
              out[idx] = 0;
              out[idx + 1] = 0;
              out[idx + 2] = 0;
              out[idx + 3] = 0;
            }
          }
        }
      }

      // 2. Per-cell Outer-Edge BFS Flood-Fill
      const visited = new Uint8Array(cw * ch);
      const isBg = new Uint8Array(cw * ch);
      const queue = new Int32Array(cw * ch);
      let head = 0;
      let tail = 0;

      const trySeed = (lx: number, ly: number) => {
        if (lx < 0 || lx >= cw || ly < 0 || ly >= ch) return;
        const pos = ly * cw + lx;
        if (visited[pos]) return;
        const idx = ((y0 + ly) * W + (x0 + lx)) * 4;
        if (isOuterBgPixel(out[idx], out[idx + 1], out[idx + 2], out[idx + 3])) {
          visited[pos] = 1;
          isBg[pos] = 1;
          queue[tail++] = pos;
        }
      };

      // Seed all 4 outer edges + inner border right inside stripped frame
      const inset = frameEdge;
      for (let lx = 0; lx < cw; lx++) {
        trySeed(lx, 0);
        trySeed(lx, ch - 1);
        if (inset > 0) {
          trySeed(lx, inset);
          trySeed(lx, ch - 1 - inset);
        }
      }
      for (let ly = 0; ly < ch; ly++) {
        trySeed(0, ly);
        trySeed(cw - 1, ly);
        if (inset > 0) {
          trySeed(inset, ly);
          trySeed(cw - 1 - inset, ly);
        }
      }

      while (head < tail) {
        const pos = queue[head++];
        const lx = pos % cw;
        const ly = (pos - lx) / cw;

        const idx = ((y0 + ly) * W + (x0 + lx)) * 4;
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 0;
        totalBgCleared++;

        if (lx > 0) trySeed(lx - 1, ly);
        if (lx + 1 < cw) trySeed(lx + 1, ly);
        if (ly > 0) trySeed(lx, ly - 1);
        if (ly + 1 < ch) trySeed(lx, ly + 1);
      }

      // 3. Remove flat pure-white enclosed background cutouts (ring/bowstring/key/karambit/strap holes)
      //    Area threshold ensures steel armor, cleric vestment & glass specular highlights are NEVER touched!
      const minCutoutArea = job.minCutoutArea ?? Math.max(150, Math.floor(cw * ch * 0.009));
      const holeVisited = new Uint8Array(cw * ch);
      const compQueue = new Int32Array(cw * ch);

      for (let ly = 1; ly < ch - 1; ly++) {
        for (let lx = 1; lx < cw - 1; lx++) {
          const startPos = ly * cw + lx;
          if (isBg[startPos] || holeVisited[startPos]) continue;
          const sIdx = ((y0 + ly) * W + (x0 + lx)) * 4;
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
              const nIdx = ((y0 + ny) * W + (x0 + nx)) * 4;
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
              const idx = ((y0 + py) * W + (x0 + px)) * 4;
              out[idx] = 0;
              out[idx + 1] = 0;
              out[idx + 2] = 0;
              out[idx + 3] = 0;
              totalCutoutsCleared++;
            }
          }
        }
      }

      // 4. Soft 1px anti-alias fringe cleanup ONLY on pixels directly adjacent to flood-filled background
      for (let ly = 0; ly < ch; ly++) {
        for (let lx = 0; lx < cw; lx++) {
          const pos = ly * cw + lx;
          if (isBg[pos]) continue;

          const idx = ((y0 + ly) * W + (x0 + lx)) * 4;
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
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          const sat = maxC - minC;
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
            totalEdgeSmoothed++;
          } else if (lum > 218 && sat < 64) {
            const keepFrac = Math.max(0.18, Math.min(1, (238 - lum) / 22));
            out[idx + 3] = Math.round(a * keepFrac);
            totalEdgeSmoothed++;
          }
        }
      }
    }
  }

  const tmpPath = `${absPath}.tmp.png`;
  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(tmpPath);
  fs.renameSync(tmpPath, absPath);

  console.log(
    `[clean-icons] ${job.filePath} (${W}x${H}): cleared ${totalBgCleared} bg px, ${totalCutoutsCleared} cutout px, smoothed ${totalEdgeSmoothed} AA edge px`,
  );
}

(async () => {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyName = onlyArg ? onlyArg.slice('--only='.length) : null;
  const jobs = onlyName
    ? SHEETS.filter((j) => path.basename(j.filePath, '.png') === onlyName || j.filePath.includes(onlyName))
    : SHEETS;
  for (const job of jobs) {
    await cleanIconSheet(job);
  }
})();
