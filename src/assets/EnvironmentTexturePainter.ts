import * as THREE from 'three';
import { OUTLINES, PALETTE } from './Palette';
import { createPixelCanvas, packHexRGBA, PixelPainter } from './PixelCanvas';

export interface PBRPixelTileset {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface EnvironmentAssets {
  grassTileset: PBRPixelTileset;
  dirtArenaTileset: PBRPixelTileset;
  cliffWallTileset: PBRPixelTileset;
  cliffTopTileset: PBRPixelTileset;
  cobbleTileset: PBRPixelTileset;
  pillarTileset: PBRPixelTileset;
  boulderTileset: PBRPixelTileset;

  grassTuftA: THREE.CanvasTexture;
  grassTuftB: THREE.CanvasTexture;
  fernCluster: THREE.CanvasTexture;
  wildflowerPatch: THREE.CanvasTexture;
  bush: THREE.CanvasTexture;
  pineTree: THREE.CanvasTexture;
  woodenSignpost: THREE.CanvasTexture;
  brazierFireSheet: THREE.CanvasTexture; // 4 frames horizontal
  footprintDecal: THREE.CanvasTexture;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function toCrispTexture(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  opts: { repeat?: [number, number]; isDataMap?: boolean } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  // Color maps are sRGB; bump/roughness data maps stay linear (per threejs-materials-lighting skill!)
  tex.colorSpace = opts.isDataMap ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Converts a grayscale Float32/Uint8 height & roughness array into linear crisp THREE textures */
function buildHeightAndRoughnessMaps(
  size: number,
  heights: Uint8Array,
  roughness: Uint8Array,
  repeat: [number, number],
): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const bump = createPixelCanvas(size, size);
  const rough = createPixelCanvas(size, size);
  const bImg = bump.ctx.createImageData(size, size);
  const rImg = rough.ctx.createImageData(size, size);
  const bBuf = new Uint32Array(bImg.data.buffer);
  const rBuf = new Uint32Array(rImg.data.buffer);

  for (let i = 0; i < size * size; i++) {
    const h = heights[i];
    const r = roughness[i];
    bBuf[i] = ((255 << 24) | (h << 16) | (h << 8) | h) >>> 0;
    rBuf[i] = ((255 << 24) | (r << 16) | (r << 8) | r) >>> 0;
  }
  bump.ctx.putImageData(bImg, 0, 0);
  rough.ctx.putImageData(rImg, 0, 0);

  return {
    bumpMap: toCrispTexture(bump.canvas, { repeat, isDataMap: true }),
    roughnessMap: toCrispTexture(rough.canvas, { repeat, isDataMap: true }),
  };
}

/* ============================================================================
 * 1. 64x64 SEAMLESS GRASSLANDS TILESET (blades, clover clusters, wildflowers)
 * ==========================================================================*/
function createGrassTileset64(): PBRPixelTileset {
  const size = 64;
  const rng = makeRng(104729);
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const heights = new Uint8Array(size * size);
  const rough = new Uint8Array(size * size);

  const setTile = (x: number, y: number, hex: string, h: number, r: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    p.pxRaw(wx, wy, packHexRGBA(hex));
    heights[wy * size + wx] = h;
    rough[wy * size + wx] = r;
  };

  // Rich dappled sunlit meadow base (seamless via periodic noise)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wave =
        Math.sin((x / size) * Math.PI * 2) * Math.cos((y / size) * Math.PI * 2) +
        Math.sin(((x + y) / size) * Math.PI * 4) * 0.45;
      const n = rng();
      let col = PALETTE.grass.base;
      let h = 128;
      let r = 225;
      if (wave + (n - 0.5) * 0.7 > 0.65) {
        col = PALETTE.grass.light;
        h = 165;
        r = 210;
      } else if (wave + (n - 0.5) * 0.6 < -0.55) {
        col = PALETTE.grass.mid;
        h = 98;
        r = 238;
      } else if (n < 0.14) {
        col = PALETTE.grass.deep;
        h = 75;
        r = 245;
      }
      setTile(x, y, col, h, r);
    }
  }

  // Layered grass blade tufts & clover clusters
  for (let i = 0; i < 65; i++) {
    const bx = Math.floor(rng() * size);
    const by = Math.floor(rng() * size);
    const tall = 2 + Math.floor(rng() * 3);
    const lean = rng() > 0.5 ? 1 : -1;
    setTile(bx, by, PALETTE.grass.deep, 90, 240);
    for (let k = 1; k <= tall; k++) {
      const dx = k === tall ? lean : 0;
      setTile(bx + dx, by - k, k === tall ? PALETTE.grass.light : PALETTE.grass.mid, 175 + k * 14, 200);
    }
  }

  // Subtle clover clusters + tiny warm cream & sky wildflowers
  for (let i = 0; i < 14; i++) {
    const cx = Math.floor(rng() * size);
    const cy = Math.floor(rng() * size);
    setTile(cx, cy, PALETTE.grass.deep, 110, 230);
    setTile(cx - 1, cy - 1, PALETTE.grass.light, 170, 205);
    setTile(cx + 1, cy - 1, PALETTE.grass.light, 170, 205);
    setTile(cx, cy + 1, PALETTE.grass.mid, 150, 215);
    if (i < 6) {
      const flowerCol = i % 3 === 0 ? '#fff2a6' : i % 3 === 1 ? '#ffb3c6' : '#a8e6ff';
      setTile(cx, cy - 1, flowerCol, 220, 175);
    }
  }

  p.flush();
  const repeat: [number, number] = [10, 10];
  return {
    map: toCrispTexture(canvas, { repeat }),
    ...buildHeightAndRoughnessMaps(size, heights, rough, repeat),
  };
}

/* ============================================================================
 * 2. 64x64 SEAMLESS SANDY / DIRT ARENA TILESET (pebbles, wind ripples, earth)
 * ==========================================================================*/
function createDirtArenaTileset64(): PBRPixelTileset {
  const size = 64;
  const rng = makeRng(209311);
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const heights = new Uint8Array(size * size);
  const rough = new Uint8Array(size * size);

  const setTile = (x: number, y: number, hex: string, h: number, r: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    p.pxRaw(wx, wy, packHexRGBA(hex));
    heights[wy * size + wx] = h;
    rough[wy * size + wx] = r;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Gentle wind-carved sand ripples
      const ripple = Math.sin(((y + Math.sin((x / size) * Math.PI * 2) * 3) / size) * Math.PI * 6);
      const n = rng();
      let col = PALETTE.dirtSand.base;
      let h = 128;
      let r = 228;
      if (ripple > 0.55 || n > 0.84) {
        col = PALETTE.dirtSand.light;
        h = 162;
        r = 212;
      } else if (ripple < -0.55 || n < 0.16) {
        col = PALETTE.dirtSand.mid;
        h = 98;
        r = 240;
      } else if (n < 0.06) {
        col = PALETTE.dirtSand.deep;
        h = 72;
        r = 248;
      }
      setTile(x, y, col, h, r);
    }
  }

  // Scattered crisp pebbles with sunlit top & cool shadow underside
  for (let i = 0; i < 28; i++) {
    const px = Math.floor(rng() * size);
    const py = Math.floor(rng() * size);
    const big = rng() > 0.65;
    setTile(px, py + 1, PALETTE.dirtSand.deep, 80, 245);
    setTile(px, py, PALETTE.cobbleStone.base, 195, 185);
    setTile(px + 1, py, PALETTE.cobbleStone.light, 210, 170);
    if (big) {
      setTile(px + 1, py + 1, PALETTE.cobbleStone.mid, 145, 210);
      setTile(px, py - 1, PALETTE.cobbleStone.light, 225, 165);
    }
  }

  // Tiny sparse grass tufts near earth cracks
  for (let i = 0; i < 9; i++) {
    const gx = Math.floor(rng() * size);
    const gy = Math.floor(rng() * size);
    setTile(gx, gy, PALETTE.grass.mid, 155, 220);
    setTile(gx, gy - 1, PALETTE.grass.light, 175, 210);
  }

  p.flush();
  const repeat: [number, number] = [4, 4];
  return {
    map: toCrispTexture(canvas, { repeat }),
    ...buildHeightAndRoughnessMaps(size, heights, rough, repeat),
  };
}

/* ============================================================================
 * 3. 64x64 SEAMLESS STONE CLIFFS TILESET (strata, crevices, overhanging moss & vines)
 * ==========================================================================*/
function createCliffWallTileset64(): PBRPixelTileset {
  const size = 64;
  const rng = makeRng(331907);
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const heights = new Uint8Array(size * size);
  const rough = new Uint8Array(size * size);

  const setTile = (x: number, y: number, hex: string, h: number, r: number) => {
    if (y < 0 || y >= size) return;
    const wx = ((x % size) + size) % size;
    p.pxRaw(wx, y, packHexRGBA(hex));
    heights[y * size + wx] = h;
    rough[y * size + wx] = r;
  };

  // Stratified cliff rock blocks with pixel bevels & cracks
  const bands = [10, 22, 35, 49, 64];
  for (let y = 0; y < size; y++) {
    const bandIdx = bands.findIndex((b) => y < b);
    const bandTop = bandIdx === 0 ? 0 : bands[bandIdx - 1];
    const bandBot = bands[bandIdx];
    for (let x = 0; x < size; x++) {
      const wobble = Math.round(Math.sin((x / size) * Math.PI * 4 + bandIdx) * 1.4);
      const localY = y - bandTop + wobble;
      const n = rng();
      let col = PALETTE.cliffRock.base;
      let h = 135;
      let r = 225;
      if (localY <= 1) {
        col = PALETTE.cliffRock.light;
        h = 195;
        r = 195;
      } else if (y >= bandBot - 2) {
        col = PALETTE.cliffRock.deep;
        h = 55;
        r = 250;
      } else if (n > 0.78) {
        col = PALETTE.cliffRock.light;
        h = 175;
        r = 205;
      } else if (n < 0.24) {
        col = PALETTE.cliffRock.mid;
        h = 102;
        r = 238;
      }
      setTile(x, y, col, h, r);
    }
  }

  // Deep jagged vertical crevices between stone slabs
  for (let cx = 7; cx < size; cx += 15) {
    let curX = cx;
    for (let y = 8; y < size; y++) {
      if (y % 5 === 0) curX += rng() > 0.5 ? 1 : -1;
      setTile(curX, y, PALETTE.cliffRock.deep, 35, 252);
      setTile(curX + 1, y, PALETTE.cliffRock.light, 195, 195);
    }
  }

  // Lush overhanging moss lip + hanging vines along top edge!
  for (let x = 0; x < size; x++) {
    const overhang = 5 + Math.round(Math.sin((x / size) * Math.PI * 6) * 2 + rng() * 3);
    for (let y = 0; y < overhang; y++) {
      const isTip = y === overhang - 1;
      const col = y <= 1 ? PALETTE.grass.light : isTip ? PALETTE.grass.deep : PALETTE.grass.base;
      setTile(x, y, col, isTip ? 140 : 210, 215);
    }
    // Shadow cast under overhanging grass lip
    setTile(x, overhang, PALETTE.cliffRock.deep, 45, 250);
    setTile(x, overhang + 1, PALETTE.cliffRock.mid, 85, 240);
  }

  // Hanging pixel vines draping down cliff crevices
  for (let v = 0; v < 5; v++) {
    const vx = 5 + v * 12 + Math.floor(rng() * 5);
    const vLen = 14 + Math.floor(rng() * 18);
    for (let y = 4; y < vLen; y++) {
      const sway = Math.round(Math.sin(y * 0.45) * 1.1);
      setTile(vx + sway, y, y % 3 === 0 ? PALETTE.grass.light : PALETTE.grass.mid, 215, 195);
      if (y % 4 === 0) {
        setTile(vx + sway + 1, y, PALETTE.grass.light, 225, 190);
        setTile(vx + sway - 1, y + 1, PALETTE.grass.deep, 175, 215);
      }
    }
  }

  p.flush();
  const repeat: [number, number] = [2, 1];
  return {
    map: toCrispTexture(canvas, { repeat }),
    ...buildHeightAndRoughnessMaps(size, heights, rough, repeat),
  };
}

/* ============================================================================
 * 4. 64x64 WEATHERED COBBLESTONE & STAIRS TILESET
 * ==========================================================================*/
function createCobbleTileset64(): PBRPixelTileset {
  const size = 64;
  const rng = makeRng(449201);
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const heights = new Uint8Array(size * size);
  const rough = new Uint8Array(size * size);

  // Dark cool-indigo mortar base
  for (let i = 0; i < size * size; i++) {
    heights[i] = 40;
    rough[i] = 248;
  }
  p.rect(0, 0, size, size, PALETTE.cobbleStone.deep);

  const rowHeights = [15, 15, 16, 16];
  let curY = 1;
  rowHeights.forEach((rh, rIdx) => {
    let curX = (rIdx % 2) * 8;
    while (curX < size) {
      const bw = 13 + Math.floor(rng() * 9);
      const toneRoll = rng();
      const baseHex =
        toneRoll > 0.72
          ? PALETTE.cobbleStone.light
          : toneRoll < 0.25
            ? PALETTE.cobbleStone.mid
            : PALETTE.cobbleStone.base;

      for (let dy = 0; dy < rh - 2; dy++) {
        for (let dx = 0; dx < bw - 2; dx++) {
          const x = (curX + dx) % size;
          const y = (curY + dy) % size;
          const isTop = dy === 0;
          const isLeft = dx === 0;
          const isBot = dy === rh - 3;
          const isRight = dx === bw - 3;

          let col = baseHex;
          let h = 165;
          let r = 205;
          if (isTop || isRight) {
            col = PALETTE.cobbleStone.light;
            h = 220;
            r = 175;
          } else if (isBot || isLeft) {
            col = PALETTE.cobbleStone.mid;
            h = 115;
            r = 228;
          } else if (rng() > 0.88) {
            col = PALETTE.cobbleStone.spec!;
            h = 205;
            r = 180;
          } else if (rng() < 0.1) {
            col = PALETTE.cobbleStone.mid;
            h = 135;
          }
          p.pxRaw(x, y, packHexRGBA(col));
          heights[y * size + x] = h;
          rough[y * size + x] = r;
        }
      }
      curX += bw;
    }
    curY += rh;
  });

  // Moss growing inside cobblestone cracks
  for (let i = 0; i < 42; i++) {
    const mx = Math.floor(rng() * size);
    const my = Math.floor(rng() * size);
    if (heights[my * size + mx] < 90) {
      p.pxRaw(mx, my, packHexRGBA(rng() > 0.4 ? PALETTE.grass.mid : PALETTE.grass.light));
      heights[my * size + mx] = 120;
      rough[my * size + mx] = 235;
    }
  }

  p.flush();
  const repeat: [number, number] = [4, 4];
  return {
    map: toCrispTexture(canvas, { repeat }),
    ...buildHeightAndRoughnessMaps(size, heights, rough, repeat),
  };
}

function createRunePillarTileset64(): PBRPixelTileset {
  const size = 64;
  const rng = makeRng(559013);
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const heights = new Uint8Array(size * size);
  const rough = new Uint8Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const flute = x % 8 === 0;
      const fluteHi = x % 8 === 1;
      const n = rng();
      let col = PALETTE.cobbleStone.base;
      let h = 155;
      let r = 210;
      if (flute) {
        col = PALETTE.cobbleStone.deep;
        h = 65;
        r = 245;
      } else if (fluteHi) {
        col = PALETTE.cobbleStone.light;
        h = 210;
        r = 180;
      } else if (n > 0.76) {
        col = PALETTE.cobbleStone.light;
        h = 180;
      } else if (n < 0.22) {
        col = PALETTE.cobbleStone.mid;
        h = 125;
      }
      p.pxRaw(x, y, packHexRGBA(col));
      heights[y * size + x] = h;
      rough[y * size + x] = r;
    }
  }

  // Carved glowing cyan arcane band around pillar waist + creeping moss at base
  for (let y = 26; y <= 37; y++) {
    for (let x = 0; x < size; x++) {
      const border = y === 26 || y === 37;
      const rune = !border && y >= 29 && y <= 34 && ((x % 10 >= 2 && x % 10 <= 6) && ((x + y) % 3 !== 0));
      p.pxRaw(x, y, packHexRGBA(border ? PALETTE.cobbleStone.deep : rune ? '#6beeff' : PALETTE.cobbleStone.mid));
      heights[y * size + x] = rune ? 90 : border ? 50 : 140;
      rough[y * size + x] = rune ? 90 : 215;
    }
  }
  // Base creeping moss
  for (let x = 0; x < size; x++) {
    const mh = 6 + Math.floor(rng() * 9);
    for (let y = size - mh; y < size; y++) {
      p.pxRaw(x, y, packHexRGBA(y < size - mh + 2 ? PALETTE.grass.light : PALETTE.grass.mid));
      heights[y * size + x] = 170;
      rough[y * size + x] = 230;
    }
  }

  p.flush();
  const repeat: [number, number] = [1, 1];
  return {
    map: toCrispTexture(canvas, { repeat }),
    ...buildHeightAndRoughnessMaps(size, heights, rough, repeat),
  };
}

function createBoulderTileset64(): PBRPixelTileset {
  const size = 64;
  const rng = makeRng(66109);
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const heights = new Uint8Array(size * size);
  const rough = new Uint8Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const facet = Math.sin(x * 0.22 + y * 0.18) * Math.cos(x * 0.14 - y * 0.25);
      const n = rng();
      let col = PALETTE.cliffRock.base;
      let h = 140;
      if (facet > 0.35 || n > 0.8) {
        col = PALETTE.cliffRock.light;
        h = 195;
      } else if (facet < -0.35 || n < 0.2) {
        col = PALETTE.cliffRock.mid;
        h = 95;
      }
      if (y < 14 && facet + (n - 0.5) * 0.6 > 0.15) {
        col = n > 0.5 ? PALETTE.grass.base : PALETTE.grass.light;
        h = 185;
      }
      p.pxRaw(x, y, packHexRGBA(col));
      heights[y * size + x] = h;
      rough[y * size + x] = 225;
    }
  }
  p.flush();
  const repeat: [number, number] = [1, 1];
  return {
    map: toCrispTexture(canvas, { repeat }),
    ...buildHeightAndRoughnessMaps(size, heights, rough, repeat),
  };
}

/* ============================================================================
 * 5. HIGH-DETAIL 2.5D PIXEL-ART FOLIAGE, PROPS & ANIMATED BRAZIER FIRE
 * ==========================================================================*/

function createGrassTuft24(variant: 'a' | 'b' | 'flower'): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);

  const blades =
    variant === 'a'
      ? [
          { x: 4, h: 11, lean: -2 },
          { x: 8, h: 16, lean: -2 },
          { x: 11, h: 18, lean: 0 },
          { x: 14, h: 15, lean: 1 },
          { x: 17, h: 12, lean: 2 },
          { x: 19, h: 9, lean: 2 },
        ]
      : [
          { x: 3, h: 9, lean: -2 },
          { x: 7, h: 15, lean: -1 },
          { x: 10, h: 13, lean: 0 },
          { x: 13, h: 17, lean: 1 },
          { x: 16, h: 14, lean: 2 },
          { x: 20, h: 10, lean: 2 },
        ];

  for (const b of blades) {
    for (let i = 0; i < b.h; i++) {
      const t = i / b.h;
      const dx = Math.round(b.lean * t * t);
      const col =
        t > 0.8 ? PALETTE.grass.spec! : t > 0.52 ? PALETTE.grass.light : t > 0.25 ? PALETTE.grass.base : PALETTE.grass.deep;
      p.px(b.x + dx, 22 - i, col);
      if (t < 0.6) p.px(b.x + dx + 1, 22 - i, t > 0.3 ? PALETTE.grass.mid : PALETTE.grass.deep);
    }
  }

  if (variant === 'flower') {
    // Detailed sunlit blossom clusters (gold, coral rose, azure)
    const drawBloom = (bx: number, by: number, petal: string, center: string) => {
      p.rect(bx - 1, by, 3, 1, petal);
      p.rect(bx, by - 1, 1, 3, petal);
      p.px(bx, by, center);
    };
    drawBloom(6, 7, '#ffe66d', '#fffdf2');
    drawBloom(16, 6, '#ff85a2', '#fff0f5');
    drawBloom(12, 10, '#85d8ff', '#ffffff');
  }

  p.outlineCell(OUTLINES.forest);
  p.flush();
  return toCrispTexture(canvas);
}

function createFernCluster28(): THREE.CanvasTexture {
  const w = 28;
  const h = 24;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const p = new PixelPainter(ctx, w, h);

  const fronds = [
    { dir: -1, len: 12, rise: 10 },
    { dir: -0.5, len: 10, rise: 15 },
    { dir: 0.45, len: 11, rise: 16 },
    { dir: 1, len: 12, rise: 11 },
  ];

  for (const f of fronds) {
    for (let i = 1; i <= f.len; i++) {
      const t = i / f.len;
      const fx = 14 + Math.round(f.dir * i * 0.95);
      const fy = 21 - Math.round(f.rise * Math.sin(t * Math.PI * 0.65));
      p.px(fx, fy, t > 0.65 ? PALETTE.grass.light : PALETTE.grass.mid);
      const leafW = Math.max(1, Math.round((1 - t * 0.7) * 3));
      p.rect(fx - leafW, fy, leafW * 2 + 1, 1, t > 0.7 ? PALETTE.grass.light : PALETTE.grass.base);
      p.px(fx, fy + 1, PALETTE.grass.deep);
    }
  }

  p.outlineCell(OUTLINES.forest);
  p.flush();
  return toCrispTexture(canvas);
}

function createBush36(): THREE.CanvasTexture {
  const w = 36;
  const h = 32;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const p = new PixelPainter(ctx, w, h);

  // Layered 4-tone foliage lobes casting rich internal depth
  p.shadedEllipse(18, 20, 14, 9, PALETTE.grass, true);
  p.shadedEllipse(11, 18, 8, 7, PALETTE.grass);
  p.shadedEllipse(25, 18, 8, 7, PALETTE.grass);
  p.shadedEllipse(18, 12, 10, 7, PALETTE.grass, true);
  p.shadedEllipse(13, 14, 6, 5, PALETTE.grass);
  p.shadedEllipse(23, 13, 6, 5, PALETTE.grass);

  // Sunlit leaf clusters & crimson woodland berries
  const berries: Array<[number, number]> = [[10, 19], [15, 13], [22, 16], [26, 20], [18, 22]];
  for (const [bx, by] of berries) {
    p.rect(bx, by, 2, 2, '#d9324b');
    p.px(bx, by, '#ff99a8');
  }

  p.outlineCell(OUTLINES.forest);
  p.flush();
  return toCrispTexture(canvas);
}

function createPineTree56(): THREE.CanvasTexture {
  const w = 56;
  const h = 72;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const p = new PixelPainter(ctx, w, h);

  // Flared rooted oak/pine trunk with 4-tone bark ridges
  p.shadedPoly(
    [
      [23, 48],
      [33, 48],
      [36, 69],
      [20, 69],
    ],
    PALETTE.wood,
    true,
  );
  p.line(26, 50, 25, 67, PALETTE.wood.deep, 1);
  p.line(30, 50, 31, 66, PALETTE.wood.light, 1);

  // 4 sculpted pine bough tiers with overhanging branch scallops
  const tiers = [
    { topY: 36, half: 22, h: 17 },
    { topY: 25, half: 19, h: 16 },
    { topY: 14, half: 14, h: 15 },
    { topY: 4, half: 9, h: 13 },
  ];
  for (const tier of tiers) {
    p.shadedPoly(
      [
        [28, tier.topY],
        [28 + tier.half, tier.topY + tier.h],
        [28 + Math.round(tier.half * 0.5), tier.topY + tier.h - 2],
        [28, tier.topY + tier.h + 2],
        [28 - Math.round(tier.half * 0.5), tier.topY + tier.h - 2],
        [28 - tier.half, tier.topY + tier.h],
      ],
      PALETTE.grass,
      true,
    );
    // Sunlit right-side foliage highlight clusters
    p.line(29, tier.topY + 2, 28 + Math.round(tier.half * 0.72), tier.topY + tier.h - 4, PALETTE.grass.light, 2);
  }

  p.outlineCell(OUTLINES.forest);
  p.flush();
  return toCrispTexture(canvas);
}

function createWoodenSignpost36(): THREE.CanvasTexture {
  const w = 36;
  const h = 44;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const p = new PixelPainter(ctx, w, h);

  // Vertical weathered timber post
  p.shadedRect(15, 6, 6, 36, PALETTE.wood, true);
  // Top directional arrow plank (pointing right)
  p.shadedPoly(
    [
      [5, 10],
      [28, 10],
      [33, 14],
      [28, 18],
      [5, 18],
    ],
    PALETTE.wood,
  );
  // Lower directional plank (pointing left)
  p.shadedPoly(
    [
      [8, 21],
      [30, 21],
      [30, 28],
      [8, 28],
      [3, 24],
    ],
    PALETTE.wood,
  );
  // Iron nail studs & carved faux-script lines + tiny grass at post base
  p.px(17, 13, PALETTE.steel.light);
  p.px(19, 13, PALETTE.steel.light);
  p.px(17, 24, PALETTE.steel.light);
  p.line(9, 14, 24, 14, PALETTE.wood.deep, 1);
  p.line(11, 24, 26, 24, PALETTE.wood.deep, 1);
  p.shadedEllipse(18, 40, 7, 3, PALETTE.grass);

  p.outlineCell(OUTLINES.espresso);
  p.flush();
  return toCrispTexture(canvas);
}

/** 4-frame animated pixel fire (24x24 x 4 = 96x24) for medieval glowing braziers */
function createBrazierFireSheet(): THREE.CanvasTexture {
  const fw = 24;
  const fh = 24;
  const cols = 4;
  const { canvas, ctx } = createPixelCanvas(fw * cols, fh);
  const p = new PixelPainter(ctx, fw * cols, fh);

  for (let col = 0; col < cols; col++) {
    p.setCell(col, 0, fw, fh);
    const sway = [0, 2, -1, -2][col];
    const tall = [16, 19, 17, 15][col];

    // Outer crimson-orange flame tongue
    p.poly(
      [
        [6, 21],
        [18, 21],
        [19, 14],
        [12 + sway, 22 - tall],
        [5, 14],
      ],
      '#e8452c',
    );
    // Mid blazing amber flame
    p.poly(
      [
        [8, 21],
        [16, 21],
        [16, 15],
        [12 + Math.round(sway * 0.7), 22 - Math.round(tall * 0.8)],
        [8, 15],
      ],
      '#ff9f2e',
    );
    // Hot golden-white core
    p.ellipse(12, 18, 3, 4, '#ffe66d');
    p.ellipse(12, 19, 2, 2, '#fffdf2');

    // Rising pixel ember sparks
    const sparkY = 2 + ((col * 3) % 7);
    p.px(10 - sway, sparkY + 2, '#ffbe42');
    p.px(14 + sway, sparkY, '#fff3b0');
  }

  p.flush();
  const tex = toCrispTexture(canvas);
  tex.repeat.set(1 / cols, 1);
  return tex;
}

/** Crisp 16x16 alpha-tested pixel boot footprint decal for running characters */
function createFootprintDecal16(): THREE.CanvasTexture {
  const size = 16;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  // Heel + sole print in earthy shadow tone
  p.ellipse(8, 5, 3, 3, '#4a332d', 175);
  p.ellipse(8, 11, 2, 2, '#4a332d', 165);
  p.flush();
  return toCrispTexture(canvas);
}

export function generateEnvironmentAssets(): EnvironmentAssets {
  return {
    grassTileset: createGrassTileset64(),
    dirtArenaTileset: createDirtArenaTileset64(),
    cliffWallTileset: createCliffWallTileset64(),
    cliffTopTileset: createGrassTileset64(),
    cobbleTileset: createCobbleTileset64(),
    pillarTileset: createRunePillarTileset64(),
    boulderTileset: createBoulderTileset64(),
    grassTuftA: createGrassTuft24('a'),
    grassTuftB: createGrassTuft24('b'),
    fernCluster: createFernCluster28(),
    wildflowerPatch: createGrassTuft24('flower'),
    bush: createBush36(),
    pineTree: createPineTree56(),
    woodenSignpost: createWoodenSignpost36(),
    brazierFireSheet: createBrazierFireSheet(),
    footprintDecal: createFootprintDecal16(),
  };
}

