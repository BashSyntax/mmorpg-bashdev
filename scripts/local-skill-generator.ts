/**
 * Local 64x64px 8-POV HD-2D Pixel Art Sprite Generator
 *
 * Implements the art direction, 4-tone hue-shifted palette discipline, 1px dark colored
 * outlines, and shared bottom-center anchor rules from `.agent/skills/create-game-assets/`.
 * Runs purely in Node.js (Uint32Array RGBA buffer -> sharp PNG) with zero browser DOM dependencies.
 *
 * When PixelLab static base sprites exist in `.cache/pixellab/base/`, automatically samples
 * their crimson cape, dark-blue hair, silver armor, and skin hues + character bounding height
 * so hybrid fallback frames blend seamlessly alongside PixelLab frames.
 */
import sharp from 'sharp';
import { OUTLINES, PALETTE, type Ramp4 } from '../src/assets/Palette';

export type LocalDirection =
  | 'south'
  | 'south-west'
  | 'west'
  | 'north-west'
  | 'north'
  | 'north-east'
  | 'east'
  | 'south-east';

export type LocalMotion = 'base' | 'idle' | 'walk' | 'attack';

export const LOCAL_DIRECTIONS: readonly LocalDirection[] = [
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
  'east',
  'south-east',
];

export interface SampledHeroStyle {
  cape: Ramp4;
  hair: Ramp4;
  steel: Ramp4;
  navy: Ramp4;
  skin: Ramp4;
  outline: string;
  footY: number;
  scaleY: number;
  sampledFromBase: boolean;
}

/* ============================================================================
 * COLOR UTILITIES & BASE-SPRITE PALETTE SAMPLER
 * ==========================================================================*/

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function packRGBA(hex: string, alpha = 255): number {
  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const r = parseInt(clean.slice(0, 2), 16) & 0xff;
  const g = parseInt(clean.slice(2, 4), 16) & 0xff;
  const b = parseInt(clean.slice(4, 6), 16) & 0xff;
  return (((alpha & 0xff) << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/** Builds a hue-shifted 4-tone ramp around a sampled base RGB color */
function buildHueShiftedRamp(r: number, g: number, b: number): Ramp4 {
  return {
    deep: rgbToHex(r * 0.42 - 4, g * 0.36 - 2, b * 0.56 + 16), // cool indigo shadow
    mid: rgbToHex(r * 0.72 - 2, g * 0.68, b * 0.78 + 8),
    base: rgbToHex(r, g, b),
    light: rgbToHex(r * 1.24 + 18, g * 1.2 + 16, b * 1.08 + 6), // warm sunlit highlight
    spec: rgbToHex(r * 1.38 + 46, g * 1.36 + 42, b * 1.22 + 24),
  };
}

export function getDefaultHeroStyle(): SampledHeroStyle {
  return {
    cape: PALETTE.crimsonCape,
    hair: PALETTE.darkHair,
    steel: PALETTE.steel,
    navy: PALETTE.royalBlue,
    skin: PALETTE.skin,
    outline: OUTLINES.indigo,
    footY: 60,
    scaleY: 1.0,
    sampledFromBase: false,
  };
}

/**
 * Samples dominant crimson cape, dark-blue hair, silver steel, and vertical proportions
 * from an existing PixelLab `base/*.png` sprite so local fallback frames visually harmonize.
 */
export async function sampleStyleFromBasePng(basePngBuf: Buffer): Promise<SampledHeroStyle> {
  const style = getDefaultHeroStyle();
  try {
    const { data, info } = await sharp(basePngBuf)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let minY = info.height;
    let maxY = 0;

    const capePixels: Array<[number, number, number]> = [];
    const hairPixels: Array<[number, number, number]> = [];
    const steelPixels: Array<[number, number, number]> = [];
    const skinPixels: Array<[number, number, number]> = [];

    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const idx = (y * info.width + x) * 4;
        const a = data[idx + 3];
        if (a < 128) continue;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum < 36) continue; // ignore outlines

        if (r > 95 && r > g * 1.55 && r > b * 1.25) {
          capePixels.push([r, g, b]);
        } else if (b > 65 && b > r * 1.25 && lum < 135 && y < info.height * 0.45) {
          hairPixels.push([r, g, b]);
        } else if (Math.abs(r - g) < 22 && Math.abs(g - b) < 28 && lum > 110 && lum < 225) {
          steelPixels.push([r, g, b]);
        } else if (r > 155 && g > 110 && b > 75 && r > g && g > b && y < info.height * 0.45) {
          skinPixels.push([r, g, b]);
        }
      }
    }

    const averageRgb = (arr: Array<[number, number, number]>): [number, number, number] | null => {
      if (arr.length < 8) return null;
      let sr = 0,
        sg = 0,
        sb = 0;
      for (const [r, g, b] of arr) {
        sr += r;
        sg += g;
        sb += b;
      }
      return [sr / arr.length, sg / arr.length, sb / arr.length];
    };

    const avgCape = averageRgb(capePixels);
    const avgHair = averageRgb(hairPixels);
    const avgSteel = averageRgb(steelPixels);
    const avgSkin = averageRgb(skinPixels);

    if (avgCape) style.cape = buildHueShiftedRamp(...avgCape);
    if (avgHair) style.hair = buildHueShiftedRamp(...avgHair);
    if (avgSteel) style.steel = buildHueShiftedRamp(...avgSteel);
    if (avgSkin) style.skin = buildHueShiftedRamp(...avgSkin);

    if (maxY > minY + 18) {
      style.footY = Math.min(62, Math.max(54, maxY));
      style.scaleY = Math.max(0.88, Math.min(1.08, (maxY - minY) / 52));
    }
    style.sampledFromBase = true;
  } catch {
    // Keep clean default palette if base buffer is unreadable (e.g. dry-run)
  }
  return style;
}

/* ============================================================================
 * NODE-NATIVE 64x64 INTEGER PIXEL RASTERIZER (ZERO ANTI-ALIASING)
 * ==========================================================================*/

class NodePixelBuffer {
  public readonly rgba: Uint8Array;
  private readonly u32: Uint32Array;

  constructor(
    public readonly width: number,
    public readonly height: number,
  ) {
    this.rgba = new Uint8Array(width * height * 4);
    this.u32 = new Uint32Array(this.rgba.buffer);
  }

  px(x: number, y: number, hex: string, alpha = 255): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || iy < 1 || ix >= this.width - 1 || iy >= this.height - 1) return;
    this.u32[iy * this.width + ix] = packRGBA(hex, alpha);
  }

  rect(x: number, y: number, w: number, h: number, hex: string, alpha = 255): void {
    const x0 = Math.max(1, Math.round(x));
    const y0 = Math.max(1, Math.round(y));
    const x1 = Math.min(this.width - 1, Math.round(x + w));
    const y1 = Math.min(this.height - 1, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const packed = packRGBA(hex, alpha);
    for (let yy = y0; yy < y1; yy++) {
      const off = yy * this.width;
      for (let xx = x0; xx < x1; xx++) this.u32[off + xx] = packed;
    }
  }

  shadedRect(x: number, y: number, w: number, h: number, ramp: Ramp4, dither = false): void {
    const x0 = Math.max(1, Math.round(x));
    const y0 = Math.max(1, Math.round(y));
    const x1 = Math.min(this.width - 1, Math.round(x + w));
    const y1 = Math.min(this.height - 1, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;

    const cDeep = packRGBA(ramp.deep);
    const cMid = packRGBA(ramp.mid);
    const cBase = packRGBA(ramp.base);
    const cLight = packRGBA(ramp.light);
    const cSpec = packRGBA(ramp.spec ?? ramp.light);

    const spanX = Math.max(1, x1 - x0 - 1);
    const spanY = Math.max(1, y1 - y0 - 1);

    for (let yy = y0; yy < y1; yy++) {
      const ny = (yy - y0) / spanY;
      const off = yy * this.width;
      for (let xx = x0; xx < x1; xx++) {
        const nx = (xx - x0) / spanX;
        let v = nx * 0.42 + (1 - ny) * 0.58;
        if (dither) v += ((xx + yy) & 1) === 0 ? 0.045 : -0.045;
        let col = cBase;
        if (v < 0.22) col = cDeep;
        else if (v < 0.44) col = cMid;
        else if (v > 0.76) col = cLight;
        if (ramp.spec && v > 0.91 && yy === y0) col = cSpec;
        this.u32[off + xx] = col;
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, hex: string, thickness = 1): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    const half = Math.floor(thickness / 2);

    while (true) {
      if (thickness <= 1) this.px(ix0, iy0, hex);
      else this.rect(ix0 - half, iy0 - half, thickness, thickness, hex);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  shadedEllipse(cx: number, cy: number, rx: number, ry: number, ramp: Ramp4, dither = false): void {
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const icx = Math.round(cx);
    const icy = Math.round(cy);

    const cDeep = packRGBA(ramp.deep);
    const cMid = packRGBA(ramp.mid);
    const cBase = packRGBA(ramp.base);
    const cLight = packRGBA(ramp.light);
    const cSpec = packRGBA(ramp.spec ?? ramp.light);

    for (let dy = -iry; dy <= iry; dy++) {
      const ny = dy / iry;
      const yy = icy + dy;
      if (yy < 1 || yy >= this.height - 1) continue;
      for (let dx = -irx; dx <= irx; dx++) {
        const xx = icx + dx;
        if (xx < 1 || xx >= this.width - 1) continue;
        const nx = dx / irx;
        const distSq = nx * nx + ny * ny;
        if (distSq > 1.0) continue;
        let shade = nx * 0.48 - ny * 0.88;
        if (dither) shade += ((xx + yy) & 1) === 0 ? 0.08 : -0.08;
        let col = cBase;
        if (shade < -0.42) col = cDeep;
        else if (shade < -0.08) col = cMid;
        else if (shade > 0.36) col = cLight;
        if (ramp.spec && shade > 0.68 && distSq < 0.72) col = cSpec;
        this.u32[yy * this.width + xx] = col;
      }
    }
  }

  shadedPoly(points: Array<[number, number]>, ramp: Ramp4, dither = false): void {
    if (points.length < 3) return;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const [x, y] of points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const yStart = Math.max(1, Math.floor(minY));
    const yEnd = Math.min(this.height - 2, Math.ceil(maxY));

    const cDeep = packRGBA(ramp.deep);
    const cMid = packRGBA(ramp.mid);
    const cBase = packRGBA(ramp.base);
    const cLight = packRGBA(ramp.light);
    const cSpec = packRGBA(ramp.spec ?? ramp.light);

    for (let y = yStart; y <= yEnd; y++) {
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
          xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
      }
      xs.sort((a, b) => a - b);
      const ny = (y - minY) / spanY;
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.max(1, Math.round(xs[i]));
        const x1 = Math.min(this.width - 2, Math.round(xs[i + 1]));
        for (let x = x0; x <= x1; x++) {
          const nx = (x - minX) / spanX;
          let lv = nx * 0.44 + (1 - ny) * 0.56;
          if (dither) lv += ((x + y) & 1) === 0 ? 0.045 : -0.045;
          let col = cBase;
          if (lv < 0.22) col = cDeep;
          else if (lv < 0.44) col = cMid;
          else if (lv > 0.76) col = cLight;
          if (ramp.spec && lv > 0.9) col = cSpec;
          this.u32[y * this.width + x] = col;
        }
      }
    }
  }

  drawSlashSmearArc(
    cx: number,
    cy: number,
    innerR: number,
    outerR: number,
    startAngle: number,
    endAngle: number,
    outerCol: string,
    midCol: string,
    coreCol = '#fffef2',
  ): void {
    const pOuter = packRGBA(outerCol);
    const pMid = packRGBA(midCol);
    const pCore = packRGBA(coreCol);
    const rMax = Math.ceil(outerR) + 1;
    const span = Math.max(0.001, endAngle - startAngle);

    for (let dy = -rMax; dy <= rMax; dy++) {
      const yy = Math.round(cy + dy);
      if (yy < 1 || yy >= this.height - 1) continue;
      for (let dx = -rMax; dx <= rMax; dx++) {
        const xx = Math.round(cx + dx);
        if (xx < 1 || xx >= this.width - 1) continue;
        const dist = Math.hypot(dx, dy);
        if (dist < innerR || dist > outerR) continue;
        let ang = Math.atan2(dy, dx);
        while (ang < startAngle - Math.PI) ang += Math.PI * 2;
        while (ang > startAngle + Math.PI) ang -= Math.PI * 2;
        if (ang < startAngle || ang > endAngle) continue;

        const tAng = (ang - startAngle) / span;
        const taper = Math.sin(Math.pow(tAng, 0.68) * Math.PI);
        const effInner = outerR - (outerR - innerR) * taper;
        if (dist < effInner) continue;

        const frac = (dist - effInner) / Math.max(0.5, outerR - effInner);
        this.u32[yy * this.width + xx] =
          frac > 0.64 && tAng > 0.22 ? pCore : frac > 0.3 ? pMid : pOuter;
      }
    }
  }

  /** Crisp 1px colored dark outline (never pure #000000) */
  outline(outlineHex: string): void {
    const packed = packRGBA(outlineHex);
    const w = this.width;
    const h = this.height;
    const u32 = this.u32;
    const targets: number[] = [];

    for (let y = 0; y < h; y++) {
      const off = y * w;
      for (let x = 0; x < w; x++) {
        const idx = off + x;
        if ((u32[idx] >>> 24) > 20) continue;
        const l = x > 0 && (u32[idx - 1] >>> 24) > 20;
        const r = x + 1 < w && (u32[idx + 1] >>> 24) > 20;
        const u = y > 0 && (u32[idx - w] >>> 24) > 20;
        const d = y + 1 < h && (u32[idx + w] >>> 24) > 20;
        if (l || r || u || d) targets.push(idx);
      }
    }
    for (let i = 0; i < targets.length; i++) u32[targets[i]] = packed;
  }

  async toPngBuffer(): Promise<Buffer> {
    return sharp(Buffer.from(this.rgba), {
      raw: { width: this.width, height: this.height, channels: 4 },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
  }
}

/* ============================================================================
 * 8-POV HERO KNIGHT PAINTER (64x64px, Crimson Cape, Dark-Blue Spiky Hair,
 * Silver & Navy Armor, Broadsword, True Handedness Across All 8 Angles)
 * ==========================================================================*/

function drawSword(
  p: NodePixelBuffer,
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  steel: Ramp4,
  bladeW = 4.2,
): void {
  const dx = tx - gx;
  const dy = ty - gy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  p.line(gx - ux * 4, gy - uy * 4, gx, gy, PALETTE.leather.mid, 2);
  p.rect(gx - ux * 5 - 1, gy - uy * 5 - 1, 2, 2, PALETTE.gold.light);

  const steps = Math.ceil(len);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const taper = t > 0.78 ? (1 - t) / 0.22 : 1;
    const halfW = Math.max(0.6, bladeW * 0.5 * taper);
    const bx = gx + ux * i;
    const by = gy + uy * i;
    for (let s = -Math.ceil(halfW); s <= Math.ceil(halfW); s++) {
      if (Math.abs(s) > halfW + 0.15) continue;
      let col = steel.base;
      if (s < -0.6) col = steel.deep;
      else if (s < 0) col = steel.mid;
      else if (s > halfW * 0.45 && t > 0.15) col = steel.spec ?? steel.light;
      else if (s > 0) col = steel.light;
      p.px(bx + px * s, by + py * s, col);
    }
  }

  p.line(gx - px * 4.5, gy - py * 4.5, gx + px * 4.5, gy + py * 4.5, PALETTE.gold.deep, 3);
  p.line(gx - px * 4.5, gy - py * 4.5, gx + px * 4.5, gy + py * 4.5, PALETTE.gold.light, 1);
  p.rect(gx - 1, gy - 1, 2, 2, '#6beeff');
}

/**
 * Generates a single crisp 64x64px RGBA PNG buffer for the Hero Knight at the exact
 * `(direction, motion, frameIndex)` using our local project art-direction skill rules.
 */
export async function generateLocalHeroFramePng(
  direction: LocalDirection,
  motion: LocalMotion,
  frameIndex: number,
  style: SampledHeroStyle = getDefaultHeroStyle(),
): Promise<Buffer> {
  const dirIdx = LOCAL_DIRECTIONS.indexOf(direction);
  const ang = dirIdx * (Math.PI / 4);
  const fx = -Math.sin(ang);
  const fz = Math.cos(ang);
  const rx = -fz;
  const rz = fx;
  const lx = fz;
  const lz = -fx;
  const isBack = fz < -0.25;
  const aimAngle = Math.atan2(fz * 0.6, fx);

  const isBase = motion === 'base';
  const isIdle = motion === 'idle';
  const isWalk = motion === 'walk';
  const isAtk = motion === 'attack';
  const col = isBase ? 0 : ((frameIndex % 4) + 4) % 4;

  const p = new NodePixelBuffer(64, 64);

  const bob = isBase
    ? 0
    : isIdle
      ? [0, 1, 2, 1][col]
      : isWalk
        ? [0, -3, 0, -3][col]
        : [0, -1, 0, 1][col];

  const leanAmt = isWalk ? 3 : isAtk ? [-3, 4, 5, 2][col] : 0;
  const baseCenterY = Math.round(style.footY - 28 * style.scaleY);
  const cx = 32 + Math.round(fx * leanAmt);
  const cy = baseCenterY + bob + Math.round(fz * leanAmt * 0.35);

  const layers: Array<{ z: number; draw: () => void }> = [];

  // 1. FLOWING CRIMSON CAPE (matches PixelLab hero prompt & sampled base palette!)
  const capeSway = isBase
    ? 0
    : isWalk
      ? [4, 7, 6, 8][col]
      : isAtk
        ? [2, 9, 10, 5][col]
        : [0, 1, 3, 1][col];
  const capeBaseX = cx - Math.round(fx * 5);
  const capeTailX = cx - Math.round(fx * (13 + capeSway * 0.85));
  const capeTailY = cy + 19 - Math.round(fz * 2.5) - (isWalk ? 3 : 0);
  const capeHW = Math.round(7 + Math.abs(fz) * 4.5);

  layers.push({
    z: -fz * 1.3,
    draw: () => {
      p.shadedPoly(
        [
          [capeBaseX - capeHW + 1, cy - 6],
          [capeBaseX + capeHW - 1, cy - 6],
          [capeTailX + capeHW + 1, capeTailY],
          [capeTailX + 2, capeTailY + 3 - (col % 2)],
          [capeTailX - capeHW - 1, capeTailY - 1],
        ],
        style.cape,
        true,
      );
      p.line(capeBaseX - 2, cy - 3, capeTailX - 2, capeTailY - 2, style.cape.light, 1);
      p.line(capeBaseX + 2, cy - 3, capeTailX + 3, capeTailY - 2, style.cape.deep, 1);
      if (isBack) {
        p.shadedRect(capeBaseX - 6, cy - 6, 12, 3, PALETTE.gold);
      }
    },
  });

  // 2. DISTINCT LEFT & RIGHT ARMORED LEGS & STEEL GREAVES
  const stepPhase = isWalk ? [-1, 0, 1, 0][col] : isAtk && col >= 1 ? 0.8 : 0;
  const legSpread = 4.2;
  const rLegX = cx + Math.round(rx * legSpread + fx * stepPhase * 6.5);
  const rLegY = cy + 14 + Math.round(fz * stepPhase * 2.5) + (isWalk && col === 1 ? -3 : 0);
  const lLegX = cx + Math.round(lx * legSpread - fx * stepPhase * 6.5);
  const lLegY = cy + 14 - Math.round(fz * stepPhase * 2.5) + (isWalk && col === 3 ? -3 : 0);

  const pushLeg = (lxPos: number, lyPos: number, zVal: number) => {
    layers.push({
      z: zVal,
      draw: () => {
        p.shadedRect(lxPos - 3, lyPos, 6, 7, style.navy);
        p.shadedRect(lxPos - 3, lyPos + 5, 7, 7, style.steel);
        p.rect(lxPos - 2, lyPos + 4, 4, 2, PALETTE.gold.light);
        p.shadedRect(lxPos - 3, lyPos + 10, 8, 3, PALETTE.darkIron);
      },
    });
  };
  pushLeg(rLegX, rLegY, rz * 0.6 + fz * stepPhase * 0.35);
  pushLeg(lLegX, lLegY, lz * 0.6 - fz * stepPhase * 0.35);

  // 3. SILVER & NAVY LAYERED ARMOR TORSO + PAULDRONS + BELT
  const torsoW = Math.round(13 + Math.abs(fz) * 4);
  layers.push({
    z: 0,
    draw: () => {
      p.shadedPoly(
        [
          [cx - Math.floor(torsoW / 2), cy + 7],
          [cx + Math.ceil(torsoW / 2), cy + 7],
          [cx + Math.ceil(torsoW / 2) + 2, cy + 16],
          [cx - Math.floor(torsoW / 2) - 2, cy + 16],
        ],
        style.navy,
      );
      p.shadedRect(cx - Math.floor(torsoW / 2), cy - 6, torsoW, 13, style.steel, true);
      p.shadedRect(cx - Math.floor(torsoW / 2) - 1, cy + 6, torsoW + 2, 3, PALETTE.leather);
      if (!isBack) {
        const bx = cx + Math.round(fx * 2.5);
        p.shadedRect(bx - 2, cy + 5, 5, 4, PALETTE.gold);
        p.line(cx - 4, cy - 5, cx + 4, cy + 5, style.navy.deep, 2);
      }
      p.shadedEllipse(cx + Math.round(rx * 7.5), cy - 3, 5, 4, style.steel);
      p.shadedEllipse(cx + Math.round(lx * 7.5), cy - 3, 5, 4, style.steel);
    },
  });

  // 4. LEFT ARM (calm swing during walk, guard brace during attack)
  const offSwing = isWalk ? [-3, 0, 3, 0][col] : 0;
  layers.push({
    z: lz * 1.15 + 0.15,
    draw: () => {
      const ax = cx + Math.round(lx * 8.5 + fx * offSwing);
      const ay = cy + 3 + Math.round(fz * 1.5);
      p.shadedRect(ax - 2, ay - 3, 5, 8, style.steel);
      p.shadedEllipse(ax, ay + 5, 2, 2, style.skin);
    },
  });

  // 5. EXPRESSIVE HEAD + SPIKY DARK-BLUE HAIR (True Back View on N/NW/NE!)
  const headX = cx + Math.round(fx * 1.5);
  const headY = cy - 15;
  const hairSway = isIdle ? [0, 0, 1, 0][col] : isWalk ? (col % 2 === 0 ? 1 : -1) : 0;

  layers.push({
    z: 0.48,
    draw: () => {
      p.shadedRect(headX - 4, headY + 7, 8, 3, style.cape);
      if (isBack) {
        p.shadedEllipse(headX, headY, 8, 7, style.hair, true);
        p.shadedPoly([[headX - 8, headY - 3], [headX - 13 + hairSway, headY - 8], [headX - 3, headY - 7]], style.hair);
        p.shadedPoly([[headX + 8, headY - 3], [headX + 13 + hairSway, headY - 8], [headX + 3, headY - 7]], style.hair);
        p.shadedPoly([[headX - 4, headY - 7], [headX + hairSway, headY - 14], [headX + 5, headY - 7]], style.hair);
        p.shadedRect(headX - 6, headY + 3, 12, 5, style.hair);
        p.line(headX - 4, headY - 5, headX + 4, headY - 5, style.hair.light, 1);
      } else {
        p.shadedEllipse(headX, headY + 1, 7, 7, style.skin);
        const eyeCenterX = headX + Math.round(fx * 3.5);
        const eyeSpread = Math.abs(fx) > 0.85 ? 0 : 3;
        const drawEye = (ex: number, ey: number) => {
          p.rect(ex, ey, 2, 4, '#1b2d69');
          p.px(ex, ey, '#ffffff');
          p.px(ex + 1, ey + 2, '#6beeff');
        };
        if (eyeSpread === 0) drawEye(eyeCenterX, headY);
        else {
          drawEye(eyeCenterX - eyeSpread, headY);
          drawEye(eyeCenterX + eyeSpread - 1, headY);
        }

        p.shadedEllipse(headX - Math.round(fx), headY - 4, 8, 5, style.hair);
        const backSign = -Math.sign(fx || 1);
        p.shadedPoly([[headX + backSign * 4, headY - 7], [headX + backSign * 13 + hairSway, headY - 9], [headX + backSign * 5, headY]], style.hair);
        p.shadedPoly([[headX - 3, headY - 8], [headX - 6 + hairSway, headY - 14], [headX + 3, headY - 8]], style.hair);
        p.shadedPoly([[headX + 1, headY - 8], [headX + 6 + hairSway, headY - 14], [headX + 7, headY - 6]], style.hair);
        p.rect(headX - 7, headY - 2, 2, 6, style.hair.deep);
        p.rect(headX + 6, headY - 2, 2, 6, style.hair.deep);
        p.line(headX - 4, headY - 6, headX + 4, headY - 6, style.hair.light, 1);
        p.rect(headX, headY - 7, 3, 1, style.hair.spec ?? style.hair.light);
      }
    },
  });

  // 6. RIGHT ARM + BROADSWORD (Calm at side for base/idle/walk; Cyan Slash Arc for attack ONLY!)
  const handX = cx + Math.round(rx * 9 + fx * (isWalk ? [3, 0, -3, 0][col] : 1.5));
  const handY = cy + 4 + Math.round(fz * 1.5);
  const swordZ = isAtk && col >= 1 ? (isBack ? -0.45 : 1.9) : rz * 1.3 + 0.25;

  layers.push({
    z: swordZ,
    draw: () => {
      if (isAtk) {
        const ax = Math.cos(aimAngle);
        const ay = Math.sin(aimAngle);
        if (col === 0) {
          const gx = cx + Math.round(rx * 6 - ax * 4);
          const gy = cy - 6 - Math.round(ay * 3);
          drawSword(p, gx, gy, gx - Math.round(ax * 16) + Math.round(rx * 6), gy - 15, style.steel, 4);
          p.rect(gx - Math.round(ax * 16) + Math.round(rx * 6) - 1, gy - 16, 3, 3, '#b8faff');
        } else if (col === 1) {
          p.drawSlashSmearArc(
            cx + Math.round(ax * 3),
            cy + Math.round(ay * 3),
            13,
            28,
            aimAngle - Math.PI * 0.5,
            aimAngle + Math.PI * 0.44,
            '#259be8',
            '#7ef2ff',
            '#fffef2',
          );
          const gx = cx + Math.round(ax * 7 + rx * 2.5);
          const gy = cy + Math.round(ay * 5);
          drawSword(p, gx, gy, gx + Math.round(ax * 22), gy + Math.round(ay * 19), style.steel, 5);
        } else if (col === 2) {
          p.drawSlashSmearArc(
            cx + Math.round(ax * 4),
            cy + Math.round(ay * 4),
            15,
            28,
            aimAngle - Math.PI * 0.24,
            aimAngle + Math.PI * 0.52,
            '#1c78cf',
            '#91f5ff',
            '#fffef2',
          );
          const gx = cx + Math.round(ax * 8 - rx * 3);
          const gy = cy + 3 + Math.round(ay * 6);
          drawSword(p, gx, gy, gx + Math.round(ax * 19 - rx * 6), gy + Math.round(ay * 16), style.steel, 4);
        } else {
          const gx = cx + Math.round(rx * 5 + ax * 4);
          const gy = cy + 4 + Math.round(ay * 4);
          drawSword(p, gx, gy, gx + Math.round(ax * 16), gy + Math.round(ay * 13), style.steel, 4);
        }
      } else {
        // Calm sword held downward/angled steadily at side (zero slash arcs!)
        const idleBob = isIdle ? [0, 1, 0, -1][col] : 0;
        const tipX = handX + Math.round(rx * 8 + fx * 6);
        const tipY = handY + 13 + idleBob + Math.round(fz * 2);
        p.shadedEllipse(handX, handY, 3, 3, style.steel);
        drawSword(p, handX, handY + idleBob, tipX, tipY, style.steel, 4.0);
      }
    },
  });

  layers.sort((a, b) => a.z - b.z);
  for (const layer of layers) layer.draw();

  p.outline(style.outline);
  return p.toPngBuffer();
}

