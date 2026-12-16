import * as THREE from 'three';

/**
 * High-craft 3D HD-2D Medieval Plaza Fountain (`src/world/TownFountain.ts`).
 *
 * Sculpted with `THREE.LatheGeometry` (8-sided chamfered octagonal plinth,
 * 16-segment classical basin, fluted/baluster pedestals, dual chalice bowls,
 * ornate lotus/acorn finial with gilded bronze crown), cached 32-bit pixel-art
 * limestone/moss/mosaic/water `CanvasTexture`s (`NearestFilter`, `SRGBColorSpace`),
 * scrolling 3D parabolic `TubeGeometry` water arcs, concentric landing ripples,
 * lightweight rising pixel droplets, and a soft turquoise ambient `PointLight`.
 */

// ---------------------------------------------------------------------------
// Module-level cached 32-bit pixel-art CanvasTextures
// ---------------------------------------------------------------------------

interface FountainTextureCache {
  limestoneWall: THREE.CanvasTexture;
  limestoneTrim: THREE.CanvasTexture;
  basinMosaic: THREE.CanvasTexture;
  mossStone: THREE.CanvasTexture;
  waterSurfaceBase: THREE.CanvasTexture;
  waterFoamBase: THREE.CanvasTexture;
  rippleRing: THREE.CanvasTexture;
  dropletSprite: THREE.CanvasTexture;
  aoRing: THREE.CanvasTexture;
}

let cachedTextures: FountainTextureCache | null = null;

function hash2(x: number, y: number, seed = 1): number {
  let h =
    Math.imul(x + 37, 0x27d4eb2d) ^
    Math.imul(y + 17, 0x165667b1) ^
    Math.imul(seed, 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function makePixelTexture(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeat?: boolean; linear?: boolean },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  paint(ctx, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = opts?.linear ? THREE.LinearFilter : THREE.NearestFilter;
  tex.minFilter = opts?.linear ? THREE.LinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts?.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = opts?.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function getFountainTextures(): FountainTextureCache {
  if (cachedTextures) return cachedTextures;

  // 1. Carved Limestone Masonry (128x128) — calm Aetheria Town pale warm-gray/cream blocks
  const limestoneWall = makePixelTexture(
    128,
    128,
    (ctx) => {
      const mortar = '#827b6f';
      const dark = '#989184';
      const mid = '#b7b0a2';
      const midLight = '#c2bcb0';
      const hi = '#cbc5b8';
      const bevelHi = '#d9d4c8';
      const mossDark = '#64764c';
      const mossMid = '#788b5d';
      const mossHi = '#91a473';

      px(ctx, 0, 0, 128, 128, mortar);

      const rows = 8;
      const rowH = 16;
      const cols = 4;
      const colW = 32;

      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const offset = (r % 2) * 16;
        for (let c = -1; c <= cols; c++) {
          const x0 = c * colW + offset;
          const bx = x0 + 1;
          const by = y0 + 1;
          const bw = colW - 2;
          const bh = rowH - 2;

          const h = hash2(c + 11, r + 3, 17);
          const base = h > 0.72 ? hi : h > 0.42 ? midLight : h < 0.2 ? dark : mid;
          px(ctx, bx, by, bw, bh, base);

          // Crisp chiseled top/left highlight & recessed bottom/right bevel
          px(ctx, bx, by, bw, 2, bevelHi);
          px(ctx, bx, by, 1, bh, bevelHi);
          px(ctx, bx, by + bh - 2, bw, 2, dark);
          px(ctx, bx + bw - 1, by, 1, bh, dark);

          // Subtle recessed decorative panel groove on middle stone courses
          if (r >= 2 && r <= 5) {
            px(ctx, bx + 4, by + 4, bw - 8, 1, dark);
            px(ctx, bx + 4, by + bh - 4, bw - 8, 1, bevelHi);
          }

          // Fine limestone mineral grain speckles
          for (let s = 0; s < 8; s++) {
            const sx = bx + 2 + Math.floor(hash2(c * 9 + s, r * 13, 31) * (bw - 4));
            const sy = by + 2 + Math.floor(hash2(c * 17 + s, r * 7, 53) * (bh - 4));
            px(ctx, sx, sy, 2, 1, s % 2 === 0 ? dark : bevelHi);
          }

          // Faint olive-green moss patches near lower courses / waterline seams
          const mossChance = r >= 5 ? 0.56 : 0.82;
          if (hash2(c + 5, r + 19, 77) > mossChance) {
            const mx = bx + 2 + Math.floor(hash2(c, r, 91) * (bw - 10));
            const my = by + bh - 3;
            px(ctx, mx, my, 6, 2, mossDark);
            px(ctx, mx + 1, my - 1, 4, 2, mossMid);
            px(ctx, mx + 2, my - 1, 2, 1, mossHi);
          }
        }
      }
    },
    { repeat: true },
  );

  // 2. Finely Dressed Carved Limestone Trim / Chalice Stone (64x64)
  const limestoneTrim = makePixelTexture(
    64,
    64,
    (ctx) => {
      px(ctx, 0, 0, 64, 64, '#bfb9ab');

      // Subtle classical carved vertical fluting bands
      for (let x = 0; x < 64; x += 8) {
        px(ctx, x, 0, 1, 64, '#989184');
        px(ctx, x + 1, 0, 2, 64, '#d6d1c5');
        px(ctx, x + 3, 0, 3, 64, '#c7c1b4');
        px(ctx, x + 6, 0, 2, 64, '#ada698');
      }

      // Delicate horizontal carved cornice bands
      for (const y of [0, 32]) {
        px(ctx, 0, y, 64, 1, '#8c8579');
        px(ctx, 0, y + 1, 64, 2, '#ded9ce');
        px(ctx, 0, y + 3, 64, 1, '#b7b0a2');
      }

      // Soft stone weathering flecks
      for (let i = 0; i < 60; i++) {
        const sx = Math.floor(hash2(i, 3, 19) * 63);
        const sy = Math.floor(hash2(i, 11, 29) * 63);
        const pick = hash2(sx, sy, 41);
        px(ctx, sx, sy, 2, 1, pick > 0.55 ? '#d4cfc3' : '#9c9588');
      }

      // Very light damp olive patina flecks near the bottom seam
      for (let x = 2; x < 62; x += 12) {
        if (hash2(x, 60, 88) > 0.45) {
          px(ctx, x, 58, 5, 3, '#7e8f64');
          px(ctx, x + 1, 60, 3, 2, '#697a52');
        }
      }
    },
    { repeat: true },
  );

  // 3. Basin Inner Tile — Underwater Pale Teal-Stone Mosaic (64x64)
  const basinMosaic = makePixelTexture(
    64,
    64,
    (ctx) => {
      px(ctx, 0, 0, 64, 64, '#4b7a82'); // soft underwater grout
      const tile = 8;
      for (let ty = 0; ty < 64; ty += tile) {
        for (let tx = 0; tx < 64; tx += tile) {
          const checker = ((tx / tile + ty / tile) & 1) === 0;
          const h = hash2(tx, ty, 61);
          const col = checker
            ? h > 0.5
              ? '#79aeb2'
              : '#6a9ea3'
            : h > 0.5
              ? '#5c8f96'
              : '#65989e';
          px(ctx, tx + 1, ty + 1, tile - 2, tile - 2, col);
          // Tiny bevel highlight on each mosaic tile
          px(ctx, tx + 1, ty + 1, tile - 2, 1, '#98c8ca');
          px(ctx, tx + 1, ty + 1, 1, tile - 2, '#88bcc0');
          // Subtle aqua-cream diamond center on alternating tiles
          if (checker && h > 0.35) {
            px(ctx, tx + 3, ty + 3, 2, 2, '#a8d8d8');
          }
        }
      }
    },
    { repeat: true },
  );

  // 4. Tiny Olive-Green Stone Moss Tuft (16x16)
  const mossStone = makePixelTexture(16, 16, (ctx) => {
    px(ctx, 0, 0, 16, 16, '#697c50');
    for (let y = 0; y < 16; y += 2) {
      for (let x = 0; x < 16; x += 2) {
        const h = hash2(x, y, 103);
        const col = h > 0.68 ? '#91a56e' : h > 0.35 ? '#7a8f5c' : '#586942';
        px(ctx, x, y, 2, 2, col);
      }
    }
  });

  // 5. Crisp Pixel-Art Turquoise Water Surface (64x64)
  const waterSurfaceBase = makePixelTexture(
    64,
    64,
    (ctx) => {
      px(ctx, 0, 0, 64, 64, '#2aa7bd');
      for (let y = 0; y < 64; y += 2) {
        for (let x = 0; x < 64; x += 2) {
          const u = (x / 64) * Math.PI * 2;
          const v = (y / 64) * Math.PI * 2;
          const wave =
            Math.sin(u * 2 + v) +
            Math.cos(v * 2 - u) +
            0.5 * Math.sin(u * 3 - v * 2);

          if (wave > 1.38) {
            px(ctx, x, y, 2, 2, '#9beff5'); // bright pixel caustic
          } else if (wave > 0.55) {
            px(ctx, x, y, 2, 2, '#4cc9d8'); // turquoise crest
          } else if (wave > -0.25) {
            px(ctx, x, y, 2, 2, '#39b8cb'); // mid turquoise
          } else if (wave < -1.15) {
            px(ctx, x, y, 2, 2, '#2291a8'); // deeper trough
          }
        }
      }

      // Crisp 2x2 pixel sunlit water glints
      const glints: Array<[number, number]> = [
        [10, 12],
        [30, 8],
        [50, 20],
        [20, 38],
        [44, 46],
        [56, 54],
        [12, 54],
        [36, 26],
      ];
      for (const [gx, gy] of glints) {
        px(ctx, gx, gy, 2, 2, '#dffcff');
        px(ctx, (gx + 2) % 64, gy, 2, 2, '#9beff5');
      }
    },
    { repeat: true },
  );

  // 6. Seamless Vertical Pixel-Art Flowing Water Foam Streak (32x64)
  const waterFoamBase = makePixelTexture(
    32,
    64,
    (ctx) => {
      ctx.clearRect(0, 0, 32, 64);
      // Translucent cyan water core band
      ctx.fillStyle = 'rgba(76, 201, 216, 0.72)';
      ctx.fillRect(0, 0, 32, 64);

      // Vertical pixel streams & frothy highlights wrapping seamlessly vertically
      for (let y = 0; y < 64; y += 2) {
        const phase = (y / 64) * Math.PI * 2;
        for (let x = 0; x < 32; x += 2) {
          const streak =
            Math.sin(phase * 2 + (x / 32) * Math.PI * 4) +
            0.7 * Math.cos(phase * 3 - (x / 32) * Math.PI * 2);
          if (streak > 1.05) {
            px(ctx, x, y, 2, 2, 'rgba(240, 254, 255, 0.96)');
          } else if (streak > 0.42) {
            px(ctx, x, y, 2, 2, 'rgba(155, 239, 245, 0.88)');
          } else if (streak < -0.85) {
            px(ctx, x, y, 2, 2, 'rgba(42, 167, 189, 0.52)');
          }
        }
      }

      // Crisp elongated vertical white-cyan foam ribbons
      const ribbons: Array<[number, number, number]> = [
        [4, 4, 14],
        [12, 22, 18],
        [20, 8, 12],
        [26, 36, 16],
        [8, 46, 12],
        [18, 52, 10],
      ];
      for (const [rx, ry, rh] of ribbons) {
        for (let dy = 0; dy < rh; dy += 2) {
          const yy = (ry + dy) % 64;
          px(ctx, rx, yy, 2, 2, dy < 4 ? '#ffffff' : '#c6f8fc');
        }
      }
    },
    { repeat: true },
  );

  // 7. Concentric Pixel-Art Splash Ripple Ring (32x32)
  const rippleRing = makePixelTexture(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    const cx = 15.5;
    const cy = 15.5;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist >= 11.5 && dist <= 14.2) {
          px(ctx, x, y, 1, 1, dist >= 12.4 && dist <= 13.4 ? '#ebfeff' : '#9beff5');
        } else if (dist >= 6.8 && dist <= 8.4) {
          px(ctx, x, y, 1, 1, 'rgba(155, 239, 245, 0.65)');
        }
      }
    }
  });

  // 8. Crisp 8x8 Pixel Water Droplet Sprite
  const dropletSprite = makePixelTexture(8, 8, (ctx) => {
    ctx.clearRect(0, 0, 8, 8);
    px(ctx, 2, 1, 4, 6, '#9beff5');
    px(ctx, 1, 2, 6, 4, '#9beff5');
    px(ctx, 2, 2, 3, 3, '#e8feff');
    px(ctx, 2, 2, 2, 2, '#ffffff');
  });

  // 9. Subtle Baked Ground Ambient-Occlusion Ring (128x128)
  const aoRing = makePixelTexture(
    128,
    128,
    (ctx) => {
      ctx.clearRect(0, 0, 128, 128);
      const grad = ctx.createRadialGradient(64, 64, 34, 64, 64, 63);
      grad.addColorStop(0.0, 'rgba(28, 25, 22, 0.44)');
      grad.addColorStop(0.68, 'rgba(28, 25, 22, 0.36)');
      grad.addColorStop(0.84, 'rgba(32, 29, 25, 0.22)');
      grad.addColorStop(1.0, 'rgba(32, 29, 25, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    },
    { linear: true },
  );

  cachedTextures = {
    limestoneWall,
    limestoneTrim,
    basinMosaic,
    mossStone,
    waterSurfaceBase,
    waterFoamBase,
    rippleRing,
    dropletSprite,
    aoRing,
  };
  return cachedTextures;
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

/**
 * Remaps `LatheGeometry` UVs by true profile arc-length so pixel-art masonry
 * and carved stone textures maintain crisp, undistorted texel density on every tier.
 */
function buildSculptedLathe(
  points: ReadonlyArray<[number, number]>,
  segments: number,
  uRepeat: number,
  vUnitsPerTile: number,
  crispFaceted = false,
): THREE.BufferGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);

  // Compute cumulative arc length along the profile
  const cumLen: number[] = [0];
  for (let i = 1; i < vecs.length; i++) {
    cumLen.push(cumLen[i - 1] + vecs[i].distanceTo(vecs[i - 1]));
  }

  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
  const ptCount = vecs.length;
  for (let seg = 0; seg <= segments; seg++) {
    const u = (seg / segments) * uRepeat;
    for (let p = 0; p < ptCount; p++) {
      const idx = seg * ptCount + p;
      const v = cumLen[p] / vUnitsPerTile;
      uvAttr.setXY(idx, u, v);
    }
  }
  uvAttr.needsUpdate = true;

  if (crispFaceted) {
    const faceted = geo.toNonIndexed();
    geo.dispose();
    faceted.computeVertexNormals();
    return faceted;
  }

  // Keep Three.js LatheGeometry's built-in seamless normals across the phi=0/2PI seam
  return geo;
}

/**
 * Builds a parabolic 3D water stream tube along a `QuadraticBezierCurve3`
 * with UVs oriented so `u` wraps around the tube and `v` runs downward
 * (`1` at spout → `0` at splash landing), enabling clean vertical `offset.y` scrolling.
 */
function buildWaterArcTube(
  start: THREE.Vector3,
  control: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  vRepeat: number,
  tubularSegments = 12,
  radialSegments = 6,
): THREE.BufferGeometry {
  const curve = new THREE.QuadraticBezierCurve3(start, control, end);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);

  // Remap Three.js TubeGeometry UVs (default uv.x = along path, uv.y = around tube)
  // to (u = around tube, v = 1..0 along path top-to-bottom)
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const along = uv.getX(i);
    const around = uv.getY(i);
    uv.setXY(i, around, (1 - along) * vRepeat);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Merges multiple `BufferGeometry` instances (position, normal, uv) into a single
 * indexed geometry to keep draw calls minimal for steady 60 FPS on mobile.
 */
function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;

  for (const g of geos) {
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const norm = g.getAttribute('normal') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;

    positions.set(pos.array as Float32Array, vOffset * 3);
    if (norm) {
      normals.set(norm.array as Float32Array, vOffset * 3);
    }
    if (uv) {
      uvs.set(uv.array as Float32Array, vOffset * 2);
    }

    if (g.index) {
      const idxArr = g.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iOffset + k] = idxArr[k] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let k = 0; k < pos.count; k++) {
        indices[iOffset + k] = vOffset + k;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

// ---------------------------------------------------------------------------
// Animated Sub-structures
// ---------------------------------------------------------------------------

interface RippleItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  phase: number;
  speed: number;
  minScale: number;
  maxScale: number;
  maxOpacity: number;
}

interface DropletSeed {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  peakHeight: number;
  phase: number;
  speed: number;
}

// ---------------------------------------------------------------------------
// TownFountain Class
// ---------------------------------------------------------------------------

export class TownFountain {
  public readonly group = new THREE.Group();

  private readonly waterSurfaceTex: THREE.CanvasTexture;
  private readonly waterFoamTex: THREE.CanvasTexture;
  private readonly waterSurfaceMat: THREE.MeshStandardMaterial;
  private readonly waterStreamMat: THREE.MeshBasicMaterial;
  private readonly glowLight: THREE.PointLight;
  private readonly ripples: RippleItem[] = [];
  private readonly dropletSeeds: DropletSeed[] = [];
  private readonly dropletPoints: THREE.Points;
  private readonly dropletPosAttr: THREE.BufferAttribute;
  private readonly ownedTextures: THREE.CanvasTexture[] = [];

  private elapsed = 0;

  constructor() {
    this.group.name = 'AetheriaTownFountain';
    const tex = getFountainTextures();

    // Per-instance clones for textures whose UV offset animates in update(dt)
    this.waterSurfaceTex = tex.waterSurfaceBase.clone();
    this.waterSurfaceTex.magFilter = THREE.NearestFilter;
    this.waterSurfaceTex.minFilter = THREE.NearestFilter;
    this.waterSurfaceTex.generateMipmaps = false;
    this.waterSurfaceTex.colorSpace = THREE.SRGBColorSpace;
    this.waterSurfaceTex.wrapS = THREE.RepeatWrapping;
    this.waterSurfaceTex.wrapT = THREE.RepeatWrapping;
    this.waterSurfaceTex.repeat.set(2.4, 2.4);
    this.waterSurfaceTex.needsUpdate = true;

    this.waterFoamTex = tex.waterFoamBase.clone();
    this.waterFoamTex.magFilter = THREE.NearestFilter;
    this.waterFoamTex.minFilter = THREE.NearestFilter;
    this.waterFoamTex.generateMipmaps = false;
    this.waterFoamTex.colorSpace = THREE.SRGBColorSpace;
    this.waterFoamTex.wrapS = THREE.RepeatWrapping;
    this.waterFoamTex.wrapT = THREE.RepeatWrapping;
    this.waterFoamTex.needsUpdate = true;

    const mosaicTiled = tex.basinMosaic.clone();
    mosaicTiled.magFilter = THREE.NearestFilter;
    mosaicTiled.minFilter = THREE.NearestFilter;
    mosaicTiled.generateMipmaps = false;
    mosaicTiled.colorSpace = THREE.SRGBColorSpace;
    mosaicTiled.wrapS = THREE.RepeatWrapping;
    mosaicTiled.wrapT = THREE.RepeatWrapping;
    mosaicTiled.repeat.set(4.5, 4.5);
    mosaicTiled.needsUpdate = true;

    this.ownedTextures.push(this.waterSurfaceTex, this.waterFoamTex, mosaicTiled);

    // Materials matching Aetheria Town's calm limestone palette
    const stoneWallMat = new THREE.MeshStandardMaterial({
      map: tex.limestoneWall,
      roughness: 0.92,
      metalness: 0.05,
    });

    const stoneTrimMat = new THREE.MeshStandardMaterial({
      map: tex.limestoneTrim,
      roughness: 0.91,
      metalness: 0.05,
    });

    const warmCapstoneMat = new THREE.MeshStandardMaterial({
      map: tex.limestoneTrim,
      color: '#dfd8c9',
      roughness: 0.9,
      metalness: 0.05,
    });

    const mosaicMat = new THREE.MeshStandardMaterial({
      map: mosaicTiled,
      roughness: 0.88,
      metalness: 0.04,
    });

    const mossMat = new THREE.MeshStandardMaterial({
      map: tex.mossStone,
      roughness: 0.95,
      metalness: 0.02,
    });

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#c8a962',
      roughness: 0.36,
      metalness: 0.72,
    });

    this.waterSurfaceMat = new THREE.MeshStandardMaterial({
      map: this.waterSurfaceTex,
      transparent: true,
      opacity: 0.84,
      roughness: 0.24,
      metalness: 0.08,
      emissive: new THREE.Color('#2aa7bd'),
      emissiveIntensity: 0.22,
      depthWrite: false,
    });

    this.waterStreamMat = new THREE.MeshBasicMaterial({
      map: this.waterFoamTex,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // =========================================================================
    // 1. BAKED AMBIENT-OCCLUSION RING AT y = 0.018 & OCTAGONAL STEPPED PLINTH
    // =========================================================================
    const aoMat = new THREE.MeshBasicMaterial({
      map: tex.aoRing,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const aoMesh = new THREE.Mesh(new THREE.CircleGeometry(3.82, 24), aoMat);
    aoMesh.rotation.x = -Math.PI / 2;
    aoMesh.position.y = 0.018;
    aoMesh.renderOrder = 6;
    this.group.add(aoMesh);

    // Lower & upper chamfered octagonal steps (`y = 0` to `y = 0.28`),
    // rotated PI/8 so flat faces align cleanly with N/S/E/W cardinal axes
    const lowerStepGeo = buildSculptedLathe(
      [
        [3.24, 0.0],
        [3.24, 0.125],
        [3.18, 0.145],
        [2.78, 0.145],
      ],
      8,
      8,
      1.2,
      true,
    );
    const lowerStep = new THREE.Mesh(lowerStepGeo, stoneWallMat);
    lowerStep.rotation.y = Math.PI / 8;
    lowerStep.castShadow = true;
    lowerStep.receiveShadow = true;
    this.group.add(lowerStep);

    const upperStepGeo = buildSculptedLathe(
      [
        [2.92, 0.14],
        [2.92, 0.26],
        [2.86, 0.282],
        [2.32, 0.282],
      ],
      8,
      8,
      1.2,
      true,
    );
    const upperStep = new THREE.Mesh(upperStepGeo, stoneTrimMat);
    upperStep.rotation.y = Math.PI / 8;
    upperStep.castShadow = true;
    upperStep.receiveShadow = true;
    this.group.add(upperStep);

    // =========================================================================
    // 2. CARVED OUTER BASIN WALL (`y = 0.28` to `y = 1.05`, radius ~2.6)
    // =========================================================================
    const outerBasinGeo = buildSculptedLathe(
      [
        [2.64, 0.27], // Flared base molding anchored into upper plinth
        [2.67, 0.34],
        [2.56, 0.41],
        [2.48, 0.45], // Recessed middle wall panel bottom
        [2.48, 0.85], // Recessed middle wall panel top
        [2.55, 0.9], // Underside cornice corbel
        [2.66, 0.96], // Wide overhanging coping rim
        [2.66, 1.03],
        [2.61, 1.06], // Outer top bevel
        [2.29, 1.06], // Wide flat top coping (seatable ledge)
        [2.23, 1.02], // Inner beveled edge
        [2.22, 0.92], // Inner wall above waterline
        [2.18, 0.38], // Inner basin wall underwater
        [2.05, 0.34], // Cove base
        [0.65, 0.34],
      ],
      16,
      12,
      1.45,
    );
    const outerBasin = new THREE.Mesh(outerBasinGeo, stoneWallMat);
    outerBasin.rotation.y = Math.PI / 8;
    outerBasin.castShadow = true;
    outerBasin.receiveShadow = true;
    this.group.add(outerBasin);

    // Underwater pale teal-stone mosaic floor inside the main basin
    const mainMosaicMesh = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), mosaicMat);
    mainMosaicMesh.rotation.x = -Math.PI / 2;
    mainMosaicMesh.position.y = 0.36;
    mainMosaicMesh.receiveShadow = true;
    this.group.add(mainMosaicMesh);

    // 8 Carved Stone Corner Pilasters / Bollards evenly spaced around the octagon corners
    const pilasterBaseGeos: THREE.BufferGeometry[] = [];
    const pilasterCapGeos: THREE.BufferGeometry[] = [];
    const mossAccentGeos: THREE.BufferGeometry[] = [];
    const tmpMatrix = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < 8; i++) {
      const angle = i * (Math.PI / 4) + Math.PI / 8;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const pr = 2.57;
      const pxPos = cosA * pr;
      const pzPos = sinA * pr;
      const yaw = Math.atan2(cosA, sinA);

      tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

      // Molded pilaster base
      const pBase = new THREE.BoxGeometry(0.4, 0.16, 0.4);
      tmpPos.set(pxPos, 0.36, pzPos);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      pBase.applyMatrix4(tmpMatrix);
      pilasterBaseGeos.push(pBase);

      // Tapered vertical stone shaft
      const pShaft = new THREE.BoxGeometry(0.32, 0.52, 0.32);
      tmpPos.set(pxPos, 0.7, pzPos);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      pShaft.applyMatrix4(tmpMatrix);
      pilasterBaseGeos.push(pShaft);

      // Warm-stone beveled capstone rising gently proud of the coping rim
      const pCap = new THREE.BoxGeometry(0.42, 0.12, 0.42);
      tmpPos.set(pxPos, 1.02, pzPos);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      pCap.applyMatrix4(tmpMatrix);
      pilasterCapGeos.push(pCap);

      const pFinial = new THREE.BoxGeometry(0.28, 0.065, 0.28);
      tmpPos.set(pxPos, 1.11, pzPos);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      pFinial.applyMatrix4(tmpMatrix);
      pilasterCapGeos.push(pFinial);

      // Subtle tiny olive-green moss tufts tucked into base seams on alternating corners
      if (i % 2 === 0 || i === 5) {
        const mTuft = new THREE.BoxGeometry(0.14, 0.06, 0.11);
        const mx = cosA * (pr + 0.19) - sinA * 0.1;
        const mz = sinA * (pr + 0.19) + cosA * 0.1;
        tmpPos.set(mx, 0.31, mz);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
        mTuft.applyMatrix4(tmpMatrix);
        mossAccentGeos.push(mTuft);
      }
      if (i % 3 === 1) {
        const mRim = new THREE.BoxGeometry(0.11, 0.045, 0.09);
        const mx = cosA * (pr - 0.14) + sinA * 0.12;
        const mz = sinA * (pr - 0.14) - cosA * 0.12;
        tmpPos.set(mx, 1.08, mz);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
        mRim.applyMatrix4(tmpMatrix);
        mossAccentGeos.push(mRim);
      }
    }

    const pilastersMesh = new THREE.Mesh(mergeGeometries(pilasterBaseGeos), stoneWallMat);
    pilastersMesh.castShadow = true;
    pilastersMesh.receiveShadow = true;
    this.group.add(pilastersMesh);

    const capstonesMesh = new THREE.Mesh(mergeGeometries(pilasterCapGeos), warmCapstoneMat);
    capstonesMesh.castShadow = true;
    capstonesMesh.receiveShadow = true;
    this.group.add(capstonesMesh);

    if (mossAccentGeos.length > 0) {
      const mossMesh = new THREE.Mesh(mergeGeometries(mossAccentGeos), mossMat);
      mossMesh.receiveShadow = true;
      this.group.add(mossMesh);
    }

    // =========================================================================
    // 3. TWO-TIER CLASSICAL PEDESTAL, CHALICE BOWLS & LOTUS/ACORN FINIAL
    // =========================================================================

    // Lower fluted/baluster stone pedestal (`y = 0.30` to `y = 1.56`)
    const lowerPedestalGeo = buildSculptedLathe(
      [
        [0.96, 0.3],
        [0.92, 0.42],
        [0.76, 0.56],
        [0.64, 0.72],
        [0.58, 0.88], // Waterline collar
        [0.62, 0.94],
        [0.46, 1.05], // Graceful concave waist
        [0.52, 1.24], // Classical baluster swell
        [0.4, 1.4], // Tapered neck
        [0.46, 1.48],
        [0.56, 1.54], // Supporting capital collar
        [0.48, 1.58],
      ],
      16,
      6,
      1.1,
    );
    const lowerPedestal = new THREE.Mesh(lowerPedestalGeo, stoneTrimMat);
    lowerPedestal.castShadow = true;
    lowerPedestal.receiveShadow = true;
    this.group.add(lowerPedestal);

    // 4 sculpted vertical stone scroll ribs around the lower pedestal shaft
    const ribGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2);
      const rib = new THREE.BoxGeometry(0.14, 0.56, 0.16);
      tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(Math.cos(ang), Math.sin(ang)));
      tmpPos.set(Math.cos(ang) * 0.5, 1.22, Math.sin(ang) * 0.5);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      rib.applyMatrix4(tmpMatrix);
      ribGeos.push(rib);
    }
    const ribsMesh = new THREE.Mesh(mergeGeometries(ribGeos), warmCapstoneMat);
    ribsMesh.castShadow = true;
    ribsMesh.receiveShadow = true;
    this.group.add(ribsMesh);

    // Middle Tier Chalice Bowl (`y = 1.54` to `y = 1.91`, outer radius ~1.28)
    const middleBowlGeo = buildSculptedLathe(
      [
        [0.46, 1.54],
        [0.74, 1.6],
        [1.04, 1.69],
        [1.23, 1.79],
        [1.29, 1.86], // Lipped rim outer swell
        [1.26, 1.91], // Lipped rim top outer bevel
        [1.15, 1.91], // Flat bowl lip
        [1.1, 1.86], // Inner rim bevel
        [0.98, 1.76], // Inner bowl curve
        [0.34, 1.72],
      ],
      16,
      8,
      1.05,
    );
    const middleBowl = new THREE.Mesh(middleBowlGeo, warmCapstoneMat);
    middleBowl.castShadow = true;
    middleBowl.receiveShadow = true;
    this.group.add(middleBowl);

    // Underwater mosaic bed inside middle bowl
    const midMosaic = new THREE.Mesh(new THREE.CircleGeometry(1.04, 16), mosaicMat);
    midMosaic.rotation.x = -Math.PI / 2;
    midMosaic.position.y = 1.735;
    this.group.add(midMosaic);

    // Upper Pedestal Column (`y = 1.72` to `y = 2.50`)
    const upperPedestalGeo = buildSculptedLathe(
      [
        [0.38, 1.72],
        [0.36, 1.84],
        [0.27, 1.98],
        [0.31, 2.16],
        [0.23, 2.34],
        [0.28, 2.44],
        [0.34, 2.49],
        [0.28, 2.52],
      ],
      14,
      4,
      0.85,
    );
    const upperPedestal = new THREE.Mesh(upperPedestalGeo, stoneTrimMat);
    upperPedestal.castShadow = true;
    upperPedestal.receiveShadow = true;
    this.group.add(upperPedestal);

    // Upper Tier Chalice Bowl (`y = 2.48` to `y = 2.75`, outer radius ~0.70)
    const upperBowlGeo = buildSculptedLathe(
      [
        [0.26, 2.48],
        [0.45, 2.54],
        [0.64, 2.63],
        [0.7, 2.7],
        [0.67, 2.75],
        [0.59, 2.75],
        [0.54, 2.7],
        [0.44, 2.62],
        [0.16, 2.6],
      ],
      16,
      6,
      0.8,
    );
    const upperBowl = new THREE.Mesh(upperBowlGeo, warmCapstoneMat);
    upperBowl.castShadow = true;
    upperBowl.receiveShadow = true;
    this.group.add(upperBowl);

    // Carved stone water-spout channels along Middle & Upper Bowl rims
    const spoutLipGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const ang = i * (Math.PI / 4);
      const lip = new THREE.BoxGeometry(0.15, 0.08, 0.16);
      tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(Math.cos(ang), Math.sin(ang)));
      tmpPos.set(Math.cos(ang) * 1.24, 1.87, Math.sin(ang) * 1.24);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      lip.applyMatrix4(tmpMatrix);
      spoutLipGeos.push(lip);
    }
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2) + Math.PI / 4;
      const lip = new THREE.BoxGeometry(0.12, 0.065, 0.12);
      tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(Math.cos(ang), Math.sin(ang)));
      tmpPos.set(Math.cos(ang) * 0.66, 2.71, Math.sin(ang) * 0.66);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      lip.applyMatrix4(tmpMatrix);
      spoutLipGeos.push(lip);
    }
    const spoutLipsMesh = new THREE.Mesh(mergeGeometries(spoutLipGeos), stoneTrimMat);
    spoutLipsMesh.castShadow = true;
    this.group.add(spoutLipsMesh);

    // Top Carved Stone Lotus/Acorn Finial Spire (`y = 2.60` to `y = 3.55`)
    const finialGeo = buildSculptedLathe(
      [
        [0.2, 2.6],
        [0.18, 2.76],
        [0.13, 2.94],
        [0.21, 3.04], // Lotus petal flare
        [0.25, 3.11],
        [0.17, 3.17], // Crown neck
        [0.21, 3.26], // Sculpted acorn bulb
        [0.18, 3.36],
        [0.12, 3.45],
        [0.05, 3.52],
        [0.002, 3.56], // Crisp spire tip
      ],
      12,
      4,
      0.7,
    );
    const finial = new THREE.Mesh(finialGeo, warmCapstoneMat);
    finial.castShadow = true;
    finial.receiveShadow = true;
    this.group.add(finial);

    // Gilded Bronze Crown Ring Accent (`#c8a962`) + 4 tiny bronze water nozzles
    const bronzeGeos: THREE.BufferGeometry[] = [];
    const mainCrown = new THREE.TorusGeometry(0.22, 0.032, 8, 16);
    mainCrown.rotateX(Math.PI / 2);
    mainCrown.translate(0, 3.13, 0);
    bronzeGeos.push(mainCrown);

    const upperCollar = new THREE.TorusGeometry(0.165, 0.02, 6, 14);
    upperCollar.rotateX(Math.PI / 2);
    upperCollar.translate(0, 3.35, 0);
    bronzeGeos.push(upperCollar);

    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2);
      const nozzle = new THREE.CylinderGeometry(0.022, 0.032, 0.1, 6);
      nozzle.rotateZ(-Math.PI / 2);
      nozzle.rotateY(-ang);
      nozzle.translate(Math.cos(ang) * 0.24, 3.13, Math.sin(ang) * 0.24);
      bronzeGeos.push(nozzle);
    }

    const bronzeAccents = new THREE.Mesh(mergeGeometries(bronzeGeos), bronzeMat);
    bronzeAccents.castShadow = true;
    this.group.add(bronzeAccents);

    // =========================================================================
    // 4. ANIMATED WATER SURFACES, 3D PARABOLIC ARCS, RIPPLES & DROPLETS
    // =========================================================================

    // Basin & Tier Water Surfaces
    const addWaterDisc = (radius: number, y: number, segments: number): void => {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, segments), this.waterSurfaceMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = y;
      disc.renderOrder = 7;
      this.group.add(disc);
    };
    addWaterDisc(2.24, 0.88, 24); // Main basin water surface
    addWaterDisc(1.13, 1.82, 20); // Middle bowl water surface
    addWaterDisc(0.57, 2.68, 16); // Upper bowl water surface

    // 3D Parabolic Arching Water Streams (`QuadraticBezierCurve3` + `TubeGeometry`)
    // Merged into a single BufferGeometry so all 16 streams render in 1 draw call!
    const streamGeos: THREE.BufferGeometry[] = [];

    // Tier A: Top finial spout -> Upper Bowl (4 short delicate arcs at N/E/S/W)
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2);
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      streamGeos.push(
        buildWaterArcTube(
          new THREE.Vector3(c * 0.24, 3.13, s * 0.24),
          new THREE.Vector3(c * 0.43, 3.24, s * 0.43),
          new THREE.Vector3(c * 0.43, 2.66, s * 0.43),
          0.036,
          1.4,
          10,
          6,
        ),
      );
    }

    // Tier B: Upper Bowl rim -> Middle Bowl (4 graceful arcs at NE/SE/SW/NW)
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2) + Math.PI / 4;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      streamGeos.push(
        buildWaterArcTube(
          new THREE.Vector3(c * 0.66, 2.71, s * 0.66),
          new THREE.Vector3(c * 0.96, 2.66, s * 0.96),
          new THREE.Vector3(c * 0.92, 1.8, s * 0.92),
          0.046,
          2.0,
          12,
          6,
        ),
      );
    }

    // Tier C: Middle Bowl rim -> Main Basin (8 graceful wider arcs every 45°)
    for (let i = 0; i < 8; i++) {
      const ang = i * (Math.PI / 4);
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      streamGeos.push(
        buildWaterArcTube(
          new THREE.Vector3(c * 1.24, 1.86, s * 1.24),
          new THREE.Vector3(c * 1.78, 1.81, s * 1.78),
          new THREE.Vector3(c * 1.72, 0.85, s * 1.72),
          0.056,
          2.6,
          14,
          6,
        ),
      );
    }

    const streamsMesh = new THREE.Mesh(mergeGeometries(streamGeos), this.waterStreamMat);
    streamsMesh.renderOrder = 8;
    this.group.add(streamsMesh);

    // Expanding Concentric Landing Splash Ripples
    const rippleGeo = new THREE.PlaneGeometry(0.62, 0.62);

    // 8 main-basin landing points (2 staggered rings each for smooth continuous cadence)
    for (let i = 0; i < 8; i++) {
      const ang = i * (Math.PI / 4);
      const rx = Math.cos(ang) * 1.72;
      const rz = Math.sin(ang) * 1.72;
      for (let k = 0; k < 2; k++) {
        const mat = new THREE.MeshBasicMaterial({
          map: tex.rippleRing,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(rippleGeo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(rx, 0.892 + k * 0.002, rz);
        mesh.renderOrder = 9;
        this.group.add(mesh);
        this.ripples.push({
          mesh,
          mat,
          phase: (i * 0.13 + k * 0.5) % 1,
          speed: 0.92,
          minScale: 0.28,
          maxScale: 1.28,
          maxOpacity: 0.76,
        });
      }
    }

    // 4 smaller landing ripples inside the middle bowl
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2) + Math.PI / 4;
      const rx = Math.cos(ang) * 0.92;
      const rz = Math.sin(ang) * 0.92;
      const mat = new THREE.MeshBasicMaterial({
        map: tex.rippleRing,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(rippleGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(rx, 1.832, rz);
      mesh.renderOrder = 9;
      this.group.add(mesh);
      this.ripples.push({
        mesh,
        mat,
        phase: (i * 0.27) % 1,
        speed: 1.15,
        minScale: 0.2,
        maxScale: 0.78,
        maxOpacity: 0.65,
      });
    }

    // Lightweight Rising Pixel Water-Droplet Sprites around splash landings (1 draw call)
    for (let i = 0; i < 8; i++) {
      const ang = i * (Math.PI / 4);
      const bx = Math.cos(ang) * 1.72;
      const bz = Math.sin(ang) * 1.72;
      for (let d = 0; d < 3; d++) {
        const spreadAng = ang + (d - 1) * 0.85;
        this.dropletSeeds.push({
          x: bx,
          y: 0.9,
          z: bz,
          vx: Math.cos(spreadAng) * (0.14 + d * 0.04),
          vz: Math.sin(spreadAng) * (0.14 + d * 0.04),
          peakHeight: 0.24 + (d % 3) * 0.09,
          phase: (i * 0.17 + d * 0.34) % 1,
          speed: 1.45 + (d % 2) * 0.3,
        });
      }
    }
    // 4 tiny droplets at the upper bowl crown splash
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2);
      this.dropletSeeds.push({
        x: Math.cos(ang) * 0.43,
        y: 2.7,
        z: Math.sin(ang) * 0.43,
        vx: Math.cos(ang + 0.4) * 0.09,
        vz: Math.sin(ang + 0.4) * 0.09,
        peakHeight: 0.16,
        phase: (i * 0.25 + 0.1) % 1,
        speed: 1.7,
      });
    }

    const dropCoords = new Float32Array(this.dropletSeeds.length * 3);
    const dropGeo = new THREE.BufferGeometry();
    this.dropletPosAttr = new THREE.BufferAttribute(dropCoords, 3);
    dropGeo.setAttribute('position', this.dropletPosAttr);

    const dropMat = new THREE.PointsMaterial({
      map: tex.dropletSprite,
      size: 0.13,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.dropletPoints = new THREE.Points(dropGeo, dropMat);
    this.dropletPoints.renderOrder = 10;
    this.group.add(this.dropletPoints);

    // Subtle Ambient Turquoise-White Glow softly illuminating the carved stone tiers
    this.glowLight = new THREE.PointLight('#8ef2ff', 0.6, 7, 1.4);
    this.glowLight.position.set(0, 1.42, 0);
    this.group.add(this.glowLight);

    // Initialize animated state cleanly on frame 0
    this.update(0);
  }

  public setQuality(quality: 'high' | 'medium' | 'low'): void {
    this.glowLight.visible = quality !== 'low';
  }

  /**
   * Advances water surface shimmer, downward pouring foam arcs,
   * expanding landing ripples, and lightweight pixel splash droplets.
   */
  public update(dt: number): void {
    this.elapsed += dt;

    // 1. Slow scrolling & gently oscillating UV coordinates for shimmering basin water
    this.waterSurfaceTex.offset.set(
      (this.elapsed * 0.045 + Math.sin(this.elapsed * 0.9) * 0.035) % 1,
      (this.elapsed * 0.032 + Math.cos(this.elapsed * 0.75) * 0.03) % 1,
    );
    this.waterSurfaceMat.opacity = 0.83 + Math.sin(this.elapsed * 2.4) * 0.04;

    // 2. Continuous downward scrolling along all 3D parabolic water stream tubes
    // (Tube UVs run v=1 at spout -> v=0 at landing, so +offset.y visibly pours downward)
    this.waterFoamTex.offset.y = (this.elapsed * 1.45) % 1;
    this.waterFoamTex.offset.x = Math.sin(this.elapsed * 2.1) * 0.04;

    // 3. Staggered expanding concentric landing splash ripples
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      const t = (this.elapsed * r.speed + r.phase) % 1;
      const eased = 1 - (1 - t) * (1 - t); // ease-out ring expansion
      const sc = r.minScale + (r.maxScale - r.minScale) * eased;
      r.mesh.scale.setScalar(sc);
      // Fade in quickly on impact, then smoothly dissolve outward
      const fade = t < 0.14 ? t / 0.14 : (1 - t) / 0.86;
      r.mat.opacity = Math.max(0, fade * r.maxOpacity);
    }

    // 4. Lightweight rising pixel water droplets hopping gently above splash points
    for (let i = 0; i < this.dropletSeeds.length; i++) {
      const d = this.dropletSeeds[i];
      const t = (this.elapsed * d.speed + d.phase) % 1;
      const arcY = 4 * t * (1 - t) * d.peakHeight;
      this.dropletPosAttr.setXYZ(i, d.x + d.vx * t, d.y + arcY, d.z + d.vz * t);
    }
    this.dropletPosAttr.needsUpdate = true;

    // 5. Gentle living shimmer on the fountain's soft turquoise ambient PointLight
    this.glowLight.intensity = 0.56 + Math.sin(this.elapsed * 2.6) * 0.08;
  }

  /**
   * Disposes per-instance cloned textures owned by this fountain instance.
   * (Meshes/geometries/materials are disposed by `WorldManager.disposeCurrentZone()`,
   * and base pixel-art textures remain cached across zone loads.)
   */
  public dispose(): void {
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
  }
}
