import * as THREE from 'three';

/**
 * Procedural 32-bit HD-2D Pixel-Art Texture Factory (`src/world/PixelTextureFactory.ts`).
 *
 * Generates crisp, cached `THREE.CanvasTexture`s (`NearestFilter`, `SRGBColorSpace`,
 * `generateMipmaps = false`) with pixel bevels, dark pixel ink outlines, wood grain,
 * stone masonry mortar, overlapping roof shingles, paned windows, and wrought-iron
 * highlights — inspired by *Octopath Traveler* & *Ragnarok Online*.
 */

function makePixelCanvas(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeat?: boolean; repeatX?: number; repeatY?: number },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  paint(ctx, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (opts.repeatX || opts.repeatY) {
      tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
    }
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function hash2(x: number, y: number, seed = 1): number {
  let h = Math.imul(x + 37, 0x27d4eb2d) ^ Math.imul(y + 17, 0x165667b1) ^ Math.imul(seed, 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

function shadeHex(hex: string, factor: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

export class PixelTextureFactory {
  private readonly cache = new Map<string, THREE.CanvasTexture>();

  private cached(key: string, build: () => THREE.CanvasTexture): THREE.CanvasTexture {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const tex = build();
    this.cache.set(key, tex);
    return tex;
  }

  /** Clones a cached repeating texture with custom `(rx, ry)` UV repeat without reallocating the canvas */
  public cloneTiled(base: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture {
    const key = `clone:${base.uuid}@${Math.round(rx * 100)}x${Math.round(ry * 100)}`;
    return this.cached(key, () => {
      const c = base.clone();
      c.magFilter = THREE.NearestFilter;
      c.minFilter = THREE.NearestFilter;
      c.generateMipmaps = false;
      c.colorSpace = THREE.SRGBColorSpace;
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(Math.max(0.25, rx), Math.max(0.25, ry));
      c.needsUpdate = true;
      return c;
    });
  }

  /** Carved medieval stone masonry with dark mortar grooves, top bevels, and subtle mossy flecks */
  public getCarvedStone(variant: 'light' | 'dark' | 'forge' = 'light'): THREE.CanvasTexture {
    return this.cached(`stone:${variant}`, () =>
      makePixelCanvas(
        64,
        64,
        (ctx) => {
          const pal =
            variant === 'forge'
              ? { mortar: '#1e1a21', dark: '#4a4347', mid: '#635b5f', hi: '#7f7679', moss: '#ff7a2b' }
              : variant === 'dark'
                ? { mortar: '#2a2a33', dark: '#5e5e66', mid: '#787880', hi: '#96969e', moss: '#4c7848' }
                : { mortar: '#3a3840', dark: '#807e78', mid: '#a2a099', hi: '#c7c5bc', moss: '#52854b' };

          px(ctx, 0, 0, 64, 64, pal.mortar);
          const rowH = 16;
          for (let row = 0; row < 4; row++) {
            const y0 = row * rowH;
            const offset = (row % 2) * 16;
            for (let col = -1; col < 3; col++) {
              const x0 = col * 32 + offset;
              const bx = x0 + 1;
              const by = y0 + 1;
              const bw = 30;
              const bh = rowH - 2;
              const h = hash2(col + 10, row + 5, variant.length);
              const baseCol = h > 0.65 ? pal.hi : h < 0.28 ? pal.dark : pal.mid;

              px(ctx, bx, by, bw, bh, baseCol);
              // Top & left crisp 1px pixel bevel highlight
              px(ctx, bx, by, bw, 2, pal.hi);
              px(ctx, bx, by, 1, bh, pal.hi);
              // Bottom & right recessed bevel shadow
              px(ctx, bx, by + bh - 2, bw, 2, pal.dark);
              px(ctx, bx + bw - 1, by, 1, bh, pal.dark);

              // Subtle chiseled stone speckles
              for (let s = 0; s < 7; s++) {
                const sx = bx + 2 + Math.floor(hash2(col * 7 + s, row * 11, 3) * (bw - 4));
                const sy = by + 2 + Math.floor(hash2(col * 13 + s, row * 5, 9) * (bh - 4));
                px(ctx, sx, sy, 2, 1, s % 2 === 0 ? pal.dark : pal.hi);
              }
              // Occasional subtle moss or forge ember fleck in mortar corner
              if (variant !== 'forge' && hash2(col, row, 42) > 0.62) {
                px(ctx, bx + 1, by + bh - 2, 4, 2, pal.moss);
                px(ctx, bx + 2, by + bh - 3, 2, 1, '#6ba85d');
              }
            }
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Shimmering 32-bit pixel-art cyan-blue fountain water with crisp caustic ribbons */
  public getFountainWater(): THREE.CanvasTexture {
    return this.cached('fountain-water', () =>
      makePixelCanvas(
        64,
        64,
        (ctx) => {
          px(ctx, 0, 0, 64, 64, '#1b7db8');
          // Layered pixel wave ripples
          for (let y = 0; y < 64; y += 2) {
            for (let x = 0; x < 64; x += 2) {
              const wave = Math.sin((x / 64) * Math.PI * 4 + (y / 64) * Math.PI * 2) +
                Math.cos((y / 64) * Math.PI * 4 - (x / 64) * Math.PI * 2);
              if (wave > 1.18) {
                px(ctx, x, y, 2, 2, '#b8f6ff');
              } else if (wave > 0.55) {
                px(ctx, x, y, 2, 2, '#5ad6ff');
              } else if (wave > -0.15) {
                px(ctx, x, y, 2, 2, '#2da4dc');
              } else if (wave < -1.1) {
                px(ctx, x, y, 2, 2, '#135e91');
              }
            }
          }
          // Crisp 2x2 pixel water sparkles
          const sparkles: Array<[number, number]> = [
            [8, 12], [28, 6], [48, 18], [18, 36], [42, 42], [54, 52], [10, 54], [32, 26],
          ];
          for (const [sx, sy] of sparkles) {
            px(ctx, sx, sy, 2, 2, '#ffffff');
            px(ctx, sx - 2, sy, 2, 2, '#9bf0ff');
            px(ctx, sx + 2, sy, 2, 2, '#9bf0ff');
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Warm oak plank texture (`#7c4f2b`) with pixel wood-grain lines, bevel outline, and iron nail dots */
  public getOakPlank(dark = false): THREE.CanvasTexture {
    return this.cached(dark ? 'oak-dark' : 'oak-warm', () =>
      makePixelCanvas(
        64,
        32,
        (ctx) => {
          const outline = '#26160c';
          const base = dark ? '#56331b' : '#7c4f2b';
          const hi = dark ? '#6e4324' : '#9c683c';
          const lo = dark ? '#3e2311' : '#5e391d';
          const grain = dark ? '#472814' : '#694021';

          px(ctx, 0, 0, 64, 32, base);
          // Horizontal wood grain streaks
          for (let y = 2; y < 30; y += 2) {
            const gCol = y % 4 === 0 ? grain : hi;
            for (let x = 2; x < 62; x += 6) {
              const h = hash2(x, y, dark ? 2 : 1);
              if (h > 0.35) {
                px(ctx, x, y, 4 + Math.floor(h * 6), 1, gCol);
              }
            }
          }
          // Top sunlit bevel & bottom shadow bevel + dark 1px pixel ink border
          px(ctx, 0, 0, 64, 1, outline);
          px(ctx, 0, 31, 64, 1, outline);
          px(ctx, 0, 0, 1, 32, outline);
          px(ctx, 63, 0, 1, 32, outline);
          px(ctx, 1, 1, 62, 2, hi);
          px(ctx, 1, 29, 62, 2, lo);

          // Crisp wrought-iron nail dots near plank ends (for benches & timber trim)
          for (const nx of [6, 56]) {
            for (const ny of [8, 22]) {
              px(ctx, nx, ny, 2, 2, '#222028');
              px(ctx, nx, ny, 1, 1, '#686b7a');
            }
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Dark wrought iron (`#2c2a32`) with crisp metallic highlights & rivets */
  public getWroughtIron(): THREE.CanvasTexture {
    return this.cached('wrought-iron', () =>
      makePixelCanvas(
        32,
        32,
        (ctx) => {
          px(ctx, 0, 0, 32, 32, '#2c2a32');
          // Subtle forged iron banding + crisp edge highlights
          px(ctx, 0, 0, 32, 1, '#16141a');
          px(ctx, 0, 31, 32, 1, '#16141a');
          px(ctx, 1, 1, 30, 2, '#5a5e70');
          px(ctx, 2, 3, 28, 1, '#434554');
          for (let y = 6; y < 28; y += 6) {
            px(ctx, 0, y, 32, 1, '#201e26');
            px(ctx, 3, y + 1, 8, 1, '#4d5061');
            px(ctx, 18, y + 2, 10, 1, '#3c3e4d');
          }
          // Metallic rivets
          for (const rx of [5, 15, 25]) {
            px(ctx, rx, 14, 2, 2, '#18161d');
            px(ctx, rx, 14, 1, 1, '#7c8299');
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Warm glowing amber lantern glass pane with dark iron mullion frame */
  public getLanternGlass(): THREE.CanvasTexture {
    return this.cached('lantern-glass', () =>
      makePixelCanvas(32, 32, (ctx) => {
        // Outer iron frame
        px(ctx, 0, 0, 32, 32, '#24222a');
        // Warm amber glow gradient in crisp pixel bands
        px(ctx, 3, 3, 26, 26, '#e68c24');
        px(ctx, 5, 5, 22, 22, '#ffb838');
        px(ctx, 8, 8, 16, 16, '#ffe073');
        px(ctx, 11, 10, 10, 11, '#fff6c2');
        px(ctx, 14, 12, 4, 6, '#ffffff');
        // Crossed wrought-iron muntin bars
        px(ctx, 15, 2, 2, 28, '#2b2833');
        px(ctx, 2, 15, 28, 2, '#2b2833');
        // Specular iron frame corner dots
        px(ctx, 1, 1, 2, 2, '#5e6275');
        px(ctx, 29, 1, 2, 2, '#5e6275');
      }),
    );
  }

  /** Crisp striped woven canvas awning texture for Market Stalls */
  public getStripedAwning(primaryHex: string, creamHex = '#f5ead2'): THREE.CanvasTexture {
    return this.cached(`awning:${primaryHex}:${creamHex}`, () =>
      makePixelCanvas(
        64,
        64,
        (ctx) => {
          const priDark = shadeHex(primaryHex, 0.72);
          const priHi = shadeHex(primaryHex, 1.15);
          const crDark = shadeHex(creamHex, 0.84);
          const outline = '#261a14';

          for (let stripe = 0; stripe < 4; stripe++) {
            const x0 = stripe * 16;
            const isPri = stripe % 2 === 0;
            px(ctx, x0, 0, 16, 64, isPri ? primaryHex : creamHex);
            // Fold highlight & seam shadow
            px(ctx, x0, 0, 1, 64, outline);
            px(ctx, x0 + 1, 0, 2, 64, isPri ? priHi : '#fff9ea');
            px(ctx, x0 + 14, 0, 2, 64, isPri ? priDark : crDark);
          }
          // Subtle horizontal woven fabric pixel texture
          for (let y = 0; y < 60; y += 4) {
            for (let x = 0; x < 64; x += 4) {
              if ((x + y) % 8 === 0) {
                px(ctx, x, y, 2, 1, 'rgba(30, 18, 12, 0.14)');
              }
            }
          }
          // Stitched bottom hem border
          px(ctx, 0, 58, 64, 2, '#d6a94b');
          px(ctx, 0, 60, 64, 4, outline);
        },
        { repeat: true },
      ),
    );
  }

  /** Medieval half-timbered plaster wall with wooden cross-beams & carved stone foundation skirting */
  public getTimberPlasterWall(plasterHex = '#e6d6b8'): THREE.CanvasTexture {
    return this.cached(`timber-wall:${plasterHex}`, () =>
      makePixelCanvas(
        64,
        64,
        (ctx) => {
          const plasterHi = shadeHex(plasterHex, 1.08);
          const plasterLo = shadeHex(plasterHex, 0.86);
          const timber = '#4f301b';
          const timberHi = '#6e4527';
          const timberOut = '#24140a';

          // Warm cream plaster base + subtle pixel stucco texture
          px(ctx, 0, 0, 64, 64, plasterHex);
          for (let y = 0; y < 50; y += 2) {
            for (let x = 0; x < 64; x += 2) {
              const h = hash2(x, y, 71);
              if (h > 0.78) px(ctx, x, y, 2, 2, plasterHi);
              else if (h < 0.18) px(ctx, x, y, 2, 2, plasterLo);
            }
          }

          // Bottom carved stone foundation skirting (rows 50..64)
          px(ctx, 0, 50, 64, 14, '#36353d');
          for (let col = 0; col < 4; col++) {
            const sx = col * 16 + 1;
            px(ctx, sx, 51, 14, 12, col % 2 === 0 ? '#7e7c78' : '#6f6d6a');
            px(ctx, sx, 51, 14, 2, '#a3a19b');
            px(ctx, sx, 61, 14, 2, '#525150');
          }

          // Timber framing: top header, mid-rail, bottom sill, side posts, and diagonal braces
          const drawBeam = (x: number, y: number, w: number, h: number) => {
            px(ctx, x, y, w, h, timberOut);
            px(ctx, x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2), timber);
            if (w >= h) px(ctx, x + 1, y + 1, Math.max(1, w - 2), 1, timberHi);
            else px(ctx, x + 1, y + 1, 1, Math.max(1, h - 2), timberHi);
          };

          drawBeam(0, 0, 64, 6);
          drawBeam(0, 24, 64, 5);
          drawBeam(0, 46, 64, 5);
          drawBeam(0, 0, 6, 51);
          drawBeam(58, 0, 6, 51);
          drawBeam(29, 0, 6, 51);

          // Crisp pixel diagonal cross-braces in lower bay
          for (let i = 0; i < 18; i++) {
            px(ctx, 7 + i, 29 + i, 3, 2, timberOut);
            px(ctx, 8 + i, 29 + i, 2, 1, timber);
            px(ctx, 55 - i, 29 + i, 3, 2, timberOut);
            px(ctx, 55 - i, 29 + i, 2, 1, timber);
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Overlapping scalloped terracotta / slate roof shingles with crisp pixel drop shadows */
  public getRoofShingles(roofHex: string): THREE.CanvasTexture {
    return this.cached(`roof:${roofHex}`, () =>
      makePixelCanvas(
        64,
        64,
        (ctx) => {
          const hi = shadeHex(roofHex, 1.24);
          const mid = roofHex;
          const dark = shadeHex(roofHex, 0.72);
          const outline = shadeHex(roofHex, 0.42);

          px(ctx, 0, 0, 64, 64, dark);
          const tileH = 8;
          const tileW = 8;
          for (let row = 0; row < 8; row++) {
            const y0 = row * tileH;
            const shift = (row % 2) * 4;
            for (let col = -1; col < 9; col++) {
              const x0 = col * tileW + shift;
              const v = hash2(col + 12, row + 4, roofHex.charCodeAt(1));
              const body = v > 0.68 ? hi : v < 0.25 ? dark : mid;
              px(ctx, x0, y0, tileW, tileH - 1, body);
              // Sunlit top bevel + left highlight
              px(ctx, x0 + 1, y0, tileW - 2, 1, hi);
              px(ctx, x0, y0, 1, tileH - 1, outline);
              // Scalloped dark pixel shadow lip under each overlapping shingle
              px(ctx, x0, y0 + tileH - 2, tileW, 1, dark);
              px(ctx, x0, y0 + tileH - 1, tileW, 1, outline);
            }
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Glowing warm pixel-art paned window framed with carved timber shutters & stone sill */
  public getPanedWindow(): THREE.CanvasTexture {
    return this.cached('paned-window', () =>
      makePixelCanvas(48, 48, (ctx) => {
        const frameOut = '#1f130b';
        const shutter = '#4a3121';
        const shutterHi = '#69462f';
        const shutterLo = '#332015';

        // Transparent/dark border fallback
        px(ctx, 0, 0, 48, 48, frameOut);

        // Left & right carved wooden shutters
        for (const sx of [1, 37]) {
          px(ctx, sx, 4, 10, 38, shutter);
          px(ctx, sx, 4, 10, 2, shutterHi);
          px(ctx, sx + 8, 4, 2, 38, shutterLo);
          for (let sy = 9; sy < 39; sy += 5) {
            px(ctx, sx + 1, sy, 8, 1, frameOut);
            px(ctx, sx + 1, sy + 1, 8, 1, shutterHi);
          }
          // Iron hinge straps
          px(ctx, sx + 1, 11, 8, 2, '#282630');
          px(ctx, sx + 1, 33, 8, 2, '#282630');
        }

        // Window timber outer frame
        px(ctx, 11, 2, 26, 42, frameOut);
        px(ctx, 12, 3, 24, 38, '#5c381f');

        // Glowing warm golden glass panes (2 cols x 3 rows)
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 2; c++) {
            const gx = 14 + c * 11;
            const gy = 5 + r * 11;
            px(ctx, gx, gy, 9, 9, '#f0a63a');
            px(ctx, gx + 1, gy + 1, 7, 7, '#ffd76b');
            px(ctx, gx + 2, gy + 1, 5, 4, '#fff2ad');
            px(ctx, gx + 2, gy + 2, 2, 2, '#ffffff');
          }
        }

        // Stone windowsill ledge with top highlight
        px(ctx, 8, 42, 32, 5, '#2b2930');
        px(ctx, 9, 43, 30, 3, '#94928b');
        px(ctx, 9, 43, 30, 1, '#bfbdb5');
      }),
    );
  }

  /** Medieval oak door with vertical planks, iron strap hinges, and brass ring handle */
  public getMedievalDoor(): THREE.CanvasTexture {
    return this.cached('medieval-door', () =>
      makePixelCanvas(48, 64, (ctx) => {
        const out = '#1f120a';
        // Stone archway/frame surround
        px(ctx, 0, 0, 48, 64, '#333138');
        px(ctx, 1, 1, 46, 62, '#87857f');
        px(ctx, 2, 2, 44, 2, '#b0aea6');
        // Dark recessed timber jamb
        px(ctx, 5, 5, 38, 59, out);

        // 4 vertical oak door planks
        for (let i = 0; i < 4; i++) {
          const dx = 7 + i * 8 + (i > 1 ? 2 : 0);
          const col = i % 2 === 0 ? '#6e4223' : '#5e361b';
          px(ctx, dx, 7, 8, 55, col);
          px(ctx, dx, 7, 1, 55, '#8a5630');
          px(ctx, dx + 7, 7, 1, 55, out);
        }
        // Horizontal cross battens
        px(ctx, 7, 15, 34, 5, '#422512');
        px(ctx, 7, 46, 34, 5, '#422512');

        // Hammered iron strap hinges
        for (const hy of [16, 47]) {
          px(ctx, 7, hy, 18, 3, '#25232b');
          px(ctx, 8, hy, 16, 1, '#5d6073');
          px(ctx, 11, hy + 1, 2, 1, '#8c90a6');
          px(ctx, 21, hy + 1, 2, 1, '#8c90a6');
        }
        // Brass ring handle on right side
        px(ctx, 33, 32, 5, 6, '#26180a');
        px(ctx, 34, 33, 3, 4, '#f0be4a');
        px(ctx, 35, 34, 1, 2, '#5e361b');
      }),
    );
  }

  /** Reinforced wooden cargo crate face with diagonal batten and corner iron brackets */
  public getCrateFace(): THREE.CanvasTexture {
    return this.cached('crate-face', () =>
      makePixelCanvas(32, 32, (ctx) => {
        const out = '#24140a';
        px(ctx, 0, 0, 32, 32, out);
        // Inner horizontal planks
        for (let r = 0; r < 4; r++) {
          const y = 4 + r * 6;
          px(ctx, 4, y, 24, 5, r % 2 === 0 ? '#9c693b' : '#8a5a30');
          px(ctx, 4, y, 24, 1, '#b8824f');
          px(ctx, 4, y + 5, 24, 1, out);
        }
        // Diagonal brace
        for (let i = 0; i < 22; i++) {
          px(ctx, 5 + i, 5 + i, 3, 2, out);
          px(ctx, 5 + i, 5 + i, 2, 1, '#6e4220');
        }
        // Raised timber border frame
        const border = '#693f1f';
        const hi = '#87542c';
        px(ctx, 1, 1, 30, 3, border);
        px(ctx, 1, 28, 30, 3, border);
        px(ctx, 1, 1, 3, 30, border);
        px(ctx, 28, 1, 3, 30, border);
        px(ctx, 1, 1, 30, 1, hi);
        px(ctx, 1, 1, 1, 30, hi);
        // Corner iron brackets
        for (const cx of [1, 26]) {
          for (const cy of [1, 26]) {
            px(ctx, cx, cy, 5, 5, '#2b2a33');
            px(ctx, cx + 1, cy + 1, 2, 2, '#62667a');
          }
        }
      }),
    );
  }

  /** Oak barrel stave wrap with twin hammered wrought-iron hoops */
  public getBarrelWrap(): THREE.CanvasTexture {
    return this.cached('barrel-wrap', () =>
      makePixelCanvas(
        64,
        32,
        (ctx) => {
          const out = '#21130a';
          for (let s = 0; s < 8; s++) {
            const x = s * 8;
            px(ctx, x, 0, 8, 32, s % 2 === 0 ? '#784824' : '#63391b');
            px(ctx, x + 1, 0, 2, 32, '#8f5a30');
            px(ctx, x, 0, 1, 32, out);
          }
          // Twin iron hoops
          for (const hy of [6, 22]) {
            px(ctx, 0, hy, 64, 4, '#26242d');
            px(ctx, 0, hy, 64, 1, '#5e6275');
            px(ctx, 0, hy + 3, 64, 1, '#141318');
            for (let rx = 4; rx < 64; rx += 16) {
              px(ctx, rx, hy + 1, 2, 2, '#8a8fa6');
            }
          }
        },
        { repeat: true },
      ),
    );
  }

  /** Guild Quest Notice Board panel covered in pinned parchment flyers & crimson wax seals */
  public getNoticeBoardPanel(): THREE.CanvasTexture {
    return this.cached('notice-board-panel', () =>
      makePixelCanvas(64, 40, (ctx) => {
        px(ctx, 0, 0, 64, 40, '#26150b');
        px(ctx, 2, 2, 60, 36, '#7a4d28');
        // Wood plank grooves
        for (let y = 10; y < 38; y += 9) {
          px(ctx, 2, y, 60, 1, '#543218');
        }
        // Pinned quest parchments
        const notes: Array<[number, number, number, number, string]> = [
          [6, 6, 13, 16, '#f5e6c4'],
          [23, 5, 16, 19, '#faedd0'],
          [43, 7, 14, 15, '#eddab2'],
          [11, 24, 14, 11, '#f2e0b8'],
          [32, 25, 18, 10, '#f7ead0'],
        ];
        for (const [nx, ny, nw, nh, col] of notes) {
          px(ctx, nx - 1, ny - 1, nw + 2, nh + 2, '#3d2412');
          px(ctx, nx, ny, nw, nh, col);
          // Tiny pixel ink lines
          for (let ly = ny + 4; ly < ny + nh - 2; ly += 3) {
            px(ctx, nx + 2, ly, nw - 5, 1, '#6e5c47');
          }
          // Crimson wax seal pin at top
          px(ctx, nx + Math.floor(nw / 2) - 1, ny + 1, 3, 3, '#c72c3b');
          px(ctx, nx + Math.floor(nw / 2), ny + 1, 1, 1, '#ff7885');
        }
      }),
    );
  }

  /** Lush flowering garden bush texture for Plaza Stone Planters */
  public getFlowerBush(petalA: string, petalB: string): THREE.CanvasTexture {
    return this.cached(`flowerbush:${petalA}:${petalB}`, () =>
      makePixelCanvas(
        48,
        48,
        (ctx) => {
          px(ctx, 0, 0, 48, 48, '#20522b');
          for (let y = 0; y < 48; y += 2) {
            for (let x = 0; x < 48; x += 2) {
              const h = hash2(x, y, petalA.charCodeAt(1));
              if (h > 0.65) px(ctx, x, y, 2, 2, '#4ba34c');
              else if (h > 0.35) px(ctx, x, y, 2, 2, '#2f783b');
              else if (h < 0.14) px(ctx, x, y, 2, 2, '#163b1f');
            }
          }
          // Crisp pixel blossom clusters
          for (let i = 0; i < 14; i++) {
            const fx = 4 + Math.floor(hash2(i, 3, 19) * 38);
            const fy = 4 + Math.floor(hash2(i, 7, 29) * 38);
            const col = i % 3 === 0 ? petalB : petalA;
            px(ctx, fx - 1, fy, 4, 2, col);
            px(ctx, fx, fy - 1, 2, 4, col);
            px(ctx, fx, fy, 2, 2, '#fff5b8');
          }
        },
        { repeat: true },
      ),
    );
  }

  public dispose(): void {
    for (const tex of this.cache.values()) {
      tex.dispose();
    }
    this.cache.clear();
  }
}

export const pixelTextureFactory = new PixelTextureFactory();
