/**
 * Ultra-fast integer-coordinate 32-bit pixel-art rasterizer backed directly by a
 * Uint32Array ImageData buffer. Zero anti-aliasing, instant generation even for
 * 128x128x32 boss atlases, with 4-tone hue-shifted shading & Bayer 2x2 dithering.
 */
import type { Ramp4 } from './Palette';

export type PixelCanvasEl = OffscreenCanvas | HTMLCanvasElement;
export type PixelCtx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export function createPixelCanvas(width: number, height: number): {
  canvas: PixelCanvasEl;
  ctx: PixelCtx;
} {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/** Little-endian ABGR packed Uint32 color cache for zero-overhead pixel writes */
const colorCache = new Map<string, number>();

export function packHexRGBA(hex: string, alpha = 255): number {
  const key = alpha === 255 ? hex : `${hex}:${alpha}`;
  const cached = colorCache.get(key);
  if (cached !== undefined) return cached;

  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const r = parseInt(clean.slice(0, 2), 16) & 0xff;
  const g = parseInt(clean.slice(2, 4), 16) & 0xff;
  const b = parseInt(clean.slice(4, 6), 16) & 0xff;
  const a = alpha & 0xff;
  const packed = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  colorCache.set(key, packed);
  return packed;
}

export class PixelPainter {
  private readonly imgData: ImageData;
  private readonly buf: Uint32Array;
  private readonly sheetW: number;

  private ox = 0;
  private oy = 0;
  private fw: number;
  private fh: number;
  private clipPad = 1;

  constructor(
    private readonly ctx: PixelCtx,
    sheetW: number,
    sheetH: number,
  ) {
    this.sheetW = sheetW;
    this.fw = sheetW;
    this.fh = sheetH;
    this.imgData = ctx.createImageData(sheetW, sheetH);
    this.buf = new Uint32Array(this.imgData.data.buffer);
  }

  /** Commit all buffered pixels to the offscreen canvas in a single fast call */
  flush(): void {
    this.ctx.putImageData(this.imgData, 0, 0);
  }

  setClipPadding(pad: number): void {
    this.clipPad = pad;
  }

  setCell(col: number, row: number, fw: number, fh: number): void {
    this.ox = col * fw;
    this.oy = row * fh;
    this.fw = fw;
    this.fh = fh;
  }

  /** Plot a single crisp pixel safely clipped inside the active cell */
  px(x: number, y: number, color: string, alpha = 255): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const pad = this.clipPad;
    if (ix < pad || iy < pad || ix >= this.fw - pad || iy >= this.fh - pad) return;
    this.buf[(this.oy + iy) * this.sheetW + (this.ox + ix)] = packHexRGBA(color, alpha);
  }

  /** Direct fast packed-color plot */
  pxRaw(x: number, y: number, packed: number): void {
    const pad = this.clipPad;
    if (x < pad || y < pad || x >= this.fw - pad || y >= this.fh - pad) return;
    this.buf[(this.oy + y) * this.sheetW + (this.ox + x)] = packed;
  }

  /** Read alpha at local cell coordinate */
  getAlpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.fw || y >= this.fh) return 0;
    return (this.buf[(this.oy + y) * this.sheetW + (this.ox + x)] >>> 24) & 0xff;
  }

  /** Filled integer rectangle clipped inside cell */
  rect(x: number, y: number, w: number, h: number, color: string, alpha = 255): void {
    const pad = this.clipPad;
    const x0 = Math.max(pad, Math.round(x));
    const y0 = Math.max(pad, Math.round(y));
    const x1 = Math.min(this.fw - pad, Math.round(x + w));
    const y1 = Math.min(this.fh - pad, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const packed = packHexRGBA(color, alpha);
    for (let yy = y0; yy < y1; yy++) {
      const rowOff = (this.oy + yy) * this.sheetW + this.ox;
      for (let xx = x0; xx < x1; xx++) {
        this.buf[rowOff + xx] = packed;
      }
    }
  }

  /** 4-tone hue-shifted shaded rectangle (warm upper-right highlight, cool lower-left shadow) */
  shadedRect(x: number, y: number, w: number, h: number, ramp: Ramp4, dither = false): void {
    const pad = this.clipPad;
    const x0 = Math.max(pad, Math.round(x));
    const y0 = Math.max(pad, Math.round(y));
    const x1 = Math.min(this.fw - pad, Math.round(x + w));
    const y1 = Math.min(this.fh - pad, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;

    const cDeep = packHexRGBA(ramp.deep);
    const cMid = packHexRGBA(ramp.mid);
    const cBase = packHexRGBA(ramp.base);
    const cLight = packHexRGBA(ramp.light);
    const cSpec = ramp.spec ? packHexRGBA(ramp.spec) : cLight;

    const spanX = Math.max(1, x1 - x0 - 1);
    const spanY = Math.max(1, y1 - y0 - 1);

    for (let yy = y0; yy < y1; yy++) {
      const ny = (yy - y0) / spanY;
      const rowOff = (this.oy + yy) * this.sheetW + this.ox;
      for (let xx = x0; xx < x1; xx++) {
        const nx = (xx - x0) / spanX;
        let v = nx * 0.42 + (1 - ny) * 0.58;
        if (dither) {
          v += (((xx + yy) & 1) === 0 ? 0.045 : -0.045);
        }
        let col = cBase;
        if (v < 0.22) col = cDeep;
        else if (v < 0.44) col = cMid;
        else if (v > 0.76) col = cLight;
        if (ramp.spec && v > 0.91 && yy === y0) col = cSpec;
        this.buf[rowOff + xx] = col;
      }
    }
  }

  /** Crisp Bresenham pixel line with optional integer thickness */
  line(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: string,
    thickness = 1,
    alpha = 255,
  ): void {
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
    const packed = packHexRGBA(color, alpha);
    while (true) {
      if (thickness <= 1) {
        this.pxRaw(ix0, iy0, packed);
      } else {
        this.rect(ix0 - half, iy0 - half, thickness, thickness, color, alpha);
      }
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

  /** Filled integer ellipse */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, alpha = 255): void {
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    for (let dy = -iry; dy <= iry; dy++) {
      const ny = dy / iry;
      const span = Math.floor(irx * Math.sqrt(Math.max(0, 1 - ny * ny)));
      this.rect(icx - span, icy + dy, span * 2 + 1, 1, color, alpha);
    }
  }

  /** 4-tone hue-shifted directional-lit pixel ellipse (sunlight from upper-right) */
  shadedEllipse(cx: number, cy: number, rx: number, ry: number, ramp: Ramp4, dither = false): void {
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const icx = Math.round(cx);
    const icy = Math.round(cy);

    const cDeep = packHexRGBA(ramp.deep);
    const cMid = packHexRGBA(ramp.mid);
    const cBase = packHexRGBA(ramp.base);
    const cLight = packHexRGBA(ramp.light);
    const cSpec = ramp.spec ? packHexRGBA(ramp.spec) : cLight;

    for (let dy = -iry; dy <= iry; dy++) {
      const ny = dy / iry;
      const yy = icy + dy;
      for (let dx = -irx; dx <= irx; dx++) {
        const nx = dx / irx;
        const distSq = nx * nx + ny * ny;
        if (distSq > 1.0) continue;

        let shade = nx * 0.48 - ny * 0.88;
        if (dither) {
          shade += (((icx + dx + yy) & 1) === 0 ? 0.08 : -0.08);
        }
        let col = cBase;
        if (shade < -0.42) col = cDeep;
        else if (shade < -0.08) col = cMid;
        else if (shade > 0.36) col = cLight;
        if (ramp.spec && shade > 0.68 && distSq < 0.72) col = cSpec;
        this.pxRaw(icx + dx, yy, col);
      }
    }
  }

  /** Scanline-filled integer polygon (zero anti-aliasing) */
  poly(points: Array<[number, number]>, color: string, alpha = 255): void {
    if (points.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of points) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const pad = this.clipPad;
    const yStart = Math.max(pad, Math.floor(minY));
    const yEnd = Math.min(this.fh - pad - 1, Math.ceil(maxY));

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
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.round(xs[i]);
        const x1 = Math.round(xs[i + 1]);
        this.rect(x0, y, Math.max(1, x1 - x0 + 1), 1, color, alpha);
      }
    }
  }

  /** 4-tone hue-shifted shaded polygon (sunlight from upper-right) */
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
    const pad = this.clipPad;
    const yStart = Math.max(pad, Math.floor(minY));
    const yEnd = Math.min(this.fh - pad - 1, Math.ceil(maxY));

    const cDeep = packHexRGBA(ramp.deep);
    const cMid = packHexRGBA(ramp.mid);
    const cBase = packHexRGBA(ramp.base);
    const cLight = packHexRGBA(ramp.light);
    const cSpec = ramp.spec ? packHexRGBA(ramp.spec) : cLight;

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
        const x0 = Math.round(xs[i]);
        const x1 = Math.round(xs[i + 1]);
        for (let x = x0; x <= x1; x++) {
          const nx = (x - minX) / spanX;
          let lv = nx * 0.44 + (1 - ny) * 0.56;
          if (dither) lv += (((x + y) & 1) === 0 ? 0.045 : -0.045);
          let col = cBase;
          if (lv < 0.22) col = cDeep;
          else if (lv < 0.44) col = cMid;
          else if (lv > 0.76) col = cLight;
          if (ramp.spec && lv > 0.9) col = cSpec;
          this.pxRaw(x, y, col);
        }
      }
    }
  }

  /**
   * Draws a razor-sharp pixel-art crescent smear arc with 3-tier luminance
   * (outer aura, mid glow, pure bright core) for high-impact JRPG attacks.
   */
  drawSlashSmearArc(
    cx: number,
    cy: number,
    innerR: number,
    outerR: number,
    startAngle: number,
    endAngle: number,
    outerCol: string,
    midCol: string,
    coreCol = '#ffffff',
  ): void {
    const pOuter = packHexRGBA(outerCol);
    const pMid = packHexRGBA(midCol);
    const pCore = packHexRGBA(coreCol);
    const rMax = Math.ceil(outerR) + 1;
    const span = Math.max(0.001, endAngle - startAngle);

    for (let dy = -rMax; dy <= rMax; dy++) {
      for (let dx = -rMax; dx <= rMax; dx++) {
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

        const radialFrac = (dist - effInner) / Math.max(0.5, outerR - effInner);
        if (radialFrac > 0.64 && tAng > 0.22) {
          this.pxRaw(cx + dx, cy + dy, pCore);
        } else if (radialFrac > 0.3) {
          this.pxRaw(cx + dx, cy + dy, pMid);
        } else {
          this.pxRaw(cx + dx, cy + dy, pOuter);
        }
      }
    }
  }

  /** Draws crisp orbiting 4-point golden dizzy stars above a stunned/broken head */
  drawDizzyStars(cx: number, cy: number, rx: number, phase: number, scale = 1): void {
    for (let i = 0; i < 3; i++) {
      const a = phase + (i * Math.PI * 2) / 3;
      const sx = Math.round(cx + Math.cos(a) * rx);
      const sy = Math.round(cy + Math.sin(a) * Math.max(2, Math.round(rx * 0.34)));
      const arm = scale >= 2 ? 4 : 2;
      const gold = i % 2 === 0 ? '#ffe16b' : '#f5aa31';
      this.rect(sx - arm, sy, arm * 2 + 1, scale, gold);
      this.rect(sx, sy - arm, scale, arm * 2 + 1, gold);
      this.rect(sx, sy, scale, scale, '#fffdf2');
    }
  }

  /**
   * Fast single-pass 1px colored dark outline around every opaque pixel in the current cell.
   * Never uses pure #000000; takes a hue-shifted dark outline like deep indigo or espresso.
   */
  outlineCell(outlineHex: string): void {
    const outlinePacked = packHexRGBA(outlineHex);
    const w = this.fw;
    const h = this.fh;
    const sw = this.sheetW;
    const ox = this.ox;
    const oy = this.oy;
    const buf = this.buf;

    // Collect outline indices without mutating during neighbor checks
    const targets: number[] = [];
    for (let y = 0; y < h; y++) {
      const rowOff = (oy + y) * sw + ox;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x;
        if ((buf[idx] >>> 24) > 20) continue;
        const left = x > 0 && (buf[idx - 1] >>> 24) > 20;
        const right = x + 1 < w && (buf[idx + 1] >>> 24) > 20;
        const up = y > 0 && (buf[idx - sw] >>> 24) > 20;
        const down = y + 1 < h && (buf[idx + sw] >>> 24) > 20;
        if (left || right || up || down) {
          targets.push(idx);
        }
      }
    }

    for (let i = 0; i < targets.length; i++) {
      buf[targets[i]] = outlinePacked;
    }
  }
}
