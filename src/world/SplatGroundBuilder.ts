import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import {
  getEmeraldMeadowMeshHeight,
  getLowerRiverCenterZ,
  getLowerRiverHalfWidth,
  getUpperStreamCenterX,
} from './ElevationSystem';

const SPLAT_RES = 512;

export interface SplatGroundResult {
  mesh: THREE.Mesh;
  splatTexture: THREE.CanvasTexture;
  mask: GroundSplatMask;
}

/**
 * Fast CPU-side lookup backed by the baked RGBA splatmap image data.
 * Allows `FoliageSystem` to exclude cobblestone plazas, dirt roads, and pond banks in O(1).
 */
export class GroundSplatMask {
  constructor(
    private readonly data: Uint8ClampedArray,
    private readonly res: number,
    public readonly worldSize: number,
  ) {}

  sample(worldX: number, worldZ: number): {
    dirt: number;
    cobble: number;
    moss: number;
    grass: number;
  } {
    const u = (worldX + this.worldSize * 0.5) / this.worldSize;
    const v = (worldZ + this.worldSize * 0.5) / this.worldSize;
    if (u < 0 || u > 1 || v < 0 || v > 1) {
      return { dirt: 0, cobble: 0, moss: 0, grass: 1 };
    }
    const px = Math.min(this.res - 1, Math.max(0, Math.floor(u * this.res)));
    const py = Math.min(this.res - 1, Math.max(0, Math.floor(v * this.res)));
    const idx = (py * this.res + px) * 4;
    const dirt = this.data[idx] / 255;
    const cobble = this.data[idx + 1] / 255;
    const moss = this.data[idx + 2] / 255;
    const grass = Math.max(0, 1 - Math.max(dirt, cobble));
    return { dirt, cobble, moss, grass };
  }

  /** Returns true when `(worldX, worldZ)` is open grassy terrain (not on dirt roads or cobble plazas). */
  isGrassArea(worldX: number, worldZ: number, roadClearanceThreshold = 0.16): boolean {
    const s = this.sample(worldX, worldZ);
    return s.dirt < roadClearanceThreshold && s.cobble < roadClearanceThreshold;
  }
}

interface SplatCanvasHelper {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  worldSize: number;
  toPx: (worldX: number, worldZ: number) => [number, number];
  scale: number;
}

function createSplatCanvas(worldSize: number): SplatCanvasHelper {
  const canvas = document.createElement('canvas');
  canvas.width = SPLAT_RES;
  canvas.height = SPLAT_RES;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // Base fill: R=0 (no dirt), G=0 (no cobble), B=0 (no moss), A=255
  ctx.fillStyle = 'rgb(0, 0, 0)';
  ctx.fillRect(0, 0, SPLAT_RES, SPLAT_RES);

  const scale = SPLAT_RES / worldSize;
  const toPx = (wx: number, wz: number): [number, number] => [
    (wx + worldSize * 0.5) * scale,
    (wz + worldSize * 0.5) * scale,
  ];
  return { ctx, canvas, worldSize, toPx, scale };
}

/**
 * Paint a soft feathered channel mask onto an offscreen grayscale canvas and merge it
 * into a specific RGBA channel (`0 = R dirt`, `1 = G cobble`, `2 = B moss`).
 */
function createChannelLayer(worldSize: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scale: number;
  toPx: (wx: number, wz: number) => [number, number];
} {
  const canvas = document.createElement('canvas');
  canvas.width = SPLAT_RES;
  canvas.height = SPLAT_RES;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, SPLAT_RES, SPLAT_RES);
  const scale = SPLAT_RES / worldSize;
  const toPx = (wx: number, wz: number): [number, number] => [
    (wx + worldSize * 0.5) * scale,
    (wz + worldSize * 0.5) * scale,
  ];
  return { canvas, ctx, scale, toPx };
}

function drawSoftRect(
  layer: ReturnType<typeof createChannelLayer>,
  x: number,
  z: number,
  w: number,
  d: number,
  rotY = 0,
  featherWorld = 2.4,
  alpha = 1.0,
): void {
  const { ctx, scale, toPx } = layer;
  const [cx, cz] = toPx(x, z);
  const pw = w * scale;
  const pd = d * scale;
  const blurPx = Math.max(1, featherWorld * scale);

  ctx.save();
  ctx.translate(cx, cz);
  // Three.js rotation.y on a -PI/2 X-rotated PlaneGeometry rotates counter-clockwise in XZ
  ctx.rotate(-rotY);
  ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.fillRect(-pw * 0.5, -pd * 0.5, pw, pd);
  ctx.restore();
}

function drawSoftDisc(
  layer: ReturnType<typeof createChannelLayer>,
  x: number,
  z: number,
  radius: number,
  featherWorld = 2.6,
  alpha = 1.0,
): void {
  const { ctx, scale, toPx } = layer;
  const [cx, cz] = toPx(x, z);
  const r = radius * scale;
  const blurPx = Math.max(1, featherWorld * scale);

  ctx.save();
  ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.beginPath();
  ctx.arc(cx, cz, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSoftCurveRoad(
  layer: ReturnType<typeof createChannelLayer>,
  controlPoints: ReadonlyArray<[number, number]>,
  width: number,
  featherWorld = 2.8,
  alpha = 1.0,
): void {
  if (controlPoints.length < 2) return;
  const pts = controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const samples = curve.getPoints(Math.max(48, controlPoints.length * 14));

  const { ctx, scale, toPx } = layer;
  const blurPx = Math.max(1, featherWorld * scale);

  ctx.save();
  ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = width * scale;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach((p, i) => {
    const [px, py] = toPx(p.x, p.z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function packChannelsToSplat(
  worldSize: number,
  dirtLayer: ReturnType<typeof createChannelLayer>,
  cobbleLayer: ReturnType<typeof createChannelLayer>,
  mossLayer: ReturnType<typeof createChannelLayer>,
): { texture: THREE.CanvasTexture; mask: GroundSplatMask } {
  const out = createSplatCanvas(worldSize);
  const dirtData = dirtLayer.ctx.getImageData(0, 0, SPLAT_RES, SPLAT_RES).data;
  const cobbleData = cobbleLayer.ctx.getImageData(0, 0, SPLAT_RES, SPLAT_RES).data;
  const mossData = mossLayer.ctx.getImageData(0, 0, SPLAT_RES, SPLAT_RES).data;

  const img = out.ctx.createImageData(SPLAT_RES, SPLAT_RES);
  const dst = img.data;

  for (let i = 0; i < SPLAT_RES * SPLAT_RES; i++) {
    const idx = i * 4;
    // Use alpha channel of each white-painted layer as its 0..255 weight
    const r = dirtData[idx + 3];
    const g = cobbleData[idx + 3];
    const b = mossData[idx + 3];
    dst[idx] = r;
    dst[idx + 1] = g;
    dst[idx + 2] = b;
    dst[idx + 3] = 255;
  }

  out.ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(out.canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.NoColorSpace; // Linear data map!
  texture.needsUpdate = true;

  const mask = new GroundSplatMask(new Uint8ClampedArray(dst), SPLAT_RES, worldSize);
  return { texture, mask };
}

function resolveGroundTexture(
  assets: GameAssets,
  name: string,
  fallback: THREE.Texture,
): THREE.Texture {
  const loaded = assets.envManual.get('ground', name)?.texture;
  const tex = (loaded ?? fallback).clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a PBR `MeshStandardMaterial` enhanced with a lightweight organic 4-layer splatmap
 * fragment shader (`grass` + `mossy edge` + `worn dirt` + `cobblestone`), preserving 100% of
 * Three.js's `PCFSoftShadowMap` shadows, warm directional sunlight, hemisphere fill, and ACES tone mapping.
 */
function createSplatGroundMaterial(opts: {
  splatTexture: THREE.CanvasTexture;
  grassTex: THREE.Texture;
  dirtTex: THREE.Texture;
  cobbleTex: THREE.Texture;
  worldSize: number;
  grassTileSize: number;
  dirtTileSize: number;
  cobbleTileSize: number;
  grassTint: THREE.Color;
  dirtTint: THREE.Color;
  cobbleTint: THREE.Color;
  mossTint: THREE.Color;
}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: opts.grassTex, // Enables standard `vMapUv` generation in Three.js shader chunks
    roughness: 0.96,
    metalness: 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatMap = { value: opts.splatTexture };
    shader.uniforms.uDirtMap = { value: opts.dirtTex };
    shader.uniforms.uCobbleMap = { value: opts.cobbleTex };
    shader.uniforms.uWorldSize = { value: opts.worldSize };
    shader.uniforms.uGrassScale = { value: opts.worldSize / opts.grassTileSize };
    shader.uniforms.uDirtScale = { value: opts.worldSize / opts.dirtTileSize };
    shader.uniforms.uCobbleScale = { value: opts.worldSize / opts.cobbleTileSize };
    shader.uniforms.uGrassTint = { value: opts.grassTint };
    shader.uniforms.uDirtTint = { value: opts.dirtTint };
    shader.uniforms.uCobbleTint = { value: opts.cobbleTint };
    shader.uniforms.uMossTint = { value: opts.mossTint };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_pars_fragment>',
        /* glsl */ `
        #include <map_pars_fragment>
        uniform sampler2D uSplatMap;
        uniform sampler2D uDirtMap;
        uniform sampler2D uCobbleMap;
        uniform float uWorldSize;
        uniform float uGrassScale;
        uniform float uDirtScale;
        uniform float uCobbleScale;
        uniform vec3 uGrassTint;
        uniform vec3 uDirtTint;
        uniform vec3 uCobbleTint;
        uniform vec3 uMossTint;

        // Lightweight deterministic 2D value noise for organic splat transitions & anti-tiling
        float splatHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float splatNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = splatHash(i);
          float b = splatHash(i + vec2(1.0, 0.0));
          float c = splatHash(i + vec2(0.0, 1.0));
          float d = splatHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float splatFbm(vec2 p) {
          float v = 0.0;
          v += 0.62 * splatNoise(p);
          v += 0.38 * splatNoise(p * 2.13 + vec2(11.7, 5.3));
          return v;
        }
        `,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #ifdef USE_MAP
          // vMapUv is in [0, 1] across the PlaneGeometry; PlaneGeometry UV.y=1 is North (-Z)
          // while canvas Y=0 is North (-Z), so flip Y when sampling the canvas splatmap.
          vec2 splatUv = vec2(vMapUv.x, 1.0 - vMapUv.y);
          vec2 worldXZ = (splatUv - 0.5) * uWorldSize;

          vec4 splat = texture2D(uSplatMap, splatUv);

          // Organic multi-scale noise to break up road borders & eliminate tile grid repetition
          float edgeNoise = splatFbm(worldXZ * 0.34);
          float macroVar = splatFbm(worldXZ * 0.085);

          // Sample tiled ground textures (grass, dirt, cobble)
          vec3 grassCol = texture2D(map, vMapUv * uGrassScale).rgb * uGrassTint;
          vec3 dirtCol = texture2D(uDirtMap, vMapUv * uDirtScale).rgb * uDirtTint;
          vec3 cobbleCol = texture2D(uCobbleMap, vMapUv * uCobbleScale).rgb * uCobbleTint;

          // Soft organic macro shading on grass + mossy edge tinting
          float mossNoise = smoothstep(0.32, 0.78, splat.b * 0.85 + (macroVar - 0.35) * 0.55);
          vec3 lushGrass = mix(grassCol, grassCol * uMossTint, mossNoise * 0.42);
          lushGrass *= mix(0.92, 1.06, macroVar);

          // Organic noise-perturbed dirt road mask (soft earthy shoulder, zero straight seams)
          float dirtW = smoothstep(0.18, 0.68, splat.r + (edgeNoise - 0.5) * 0.28);
          // Slight mossy/damp darkening right along the grass-to-dirt transition band
          float shoulderBand = smoothstep(0.08, 0.36, dirtW) * (1.0 - smoothstep(0.45, 0.88, dirtW));
          vec3 blended = mix(lushGrass, dirtCol * mix(0.95, 1.04, edgeNoise), dirtW);
          blended = mix(blended, blended * vec3(0.84, 0.88, 0.78), shoulderBand * 0.24);

          // Organic noise-perturbed cobblestone plaza mask
          float cobbleW = smoothstep(0.24, 0.72, splat.g + (edgeNoise - 0.5) * 0.22);
          blended = mix(blended, cobbleCol, cobbleW);

          // Gently mute extreme ground contrast so 32-bit sprites & red Boss telegraphs stay 100% readable
          float gLum = dot(blended, vec3(0.299, 0.587, 0.114));
          blended = mix(vec3(gLum), blended, 0.88);

          diffuseColor *= vec4(blended, 1.0);
        #endif
        `,
      );
  };

  mat.customProgramCacheKey = () => 'hd2d-splat-ground-v1';
  return mat;
}

/**
 * Builds the seamless splatmapped ground plane (`190 × 190`) for **Aetheria Town (0, 0)**:
 * Smoothly blends sunlit meadow grass, mossy curb edges, worn dirt road shoulders,
 * and calm limestone cobblestone avenues & district courtyards with zero hard tile seams.
 */
export function buildAetheriaTownSplatGround(assets: GameAssets): SplatGroundResult {
  const worldSize = 190;
  const dirt = createChannelLayer(worldSize);
  const cobble = createChannelLayer(worldSize);
  const moss = createChannelLayer(worldSize);

  // --- DIRT ROAD SHOULDERS & FOOTPATHS ---
  drawSoftRect(dirt, 0, -24, 10.6, 81.5, 0, 2.2, 1.0);
  drawSoftRect(dirt, 0, 52, 10.6, 25.0, 0, 2.2, 1.0);
  drawSoftRect(dirt, 0, 0, 129.0, 10.6, 0, 2.2, 1.0);
  drawSoftRect(dirt, -14, -10, 7.6, 36.5, Math.atan2(-26, -18), 2.1, 1.0);
  drawSoftRect(dirt, 14, -10, 7.6, 36.5, Math.atan2(26, -18), 2.1, 1.0);

  // Bypass dirt shoulders around Guild Courtyard
  drawSoftRect(dirt, -11.5, 33, 5.8, 31.5, 0, 1.9, 0.95);
  drawSoftRect(dirt, 11.5, 33, 5.8, 31.5, 0, 1.9, 0.95);
  drawSoftRect(dirt, 0, 45.5, 29.0, 5.8, 0, 1.9, 0.95);

  // Side dirt footpaths
  drawSoftRect(dirt, -21.5, 22, 19.5, 4.2, 0, 1.8, 0.95);
  drawSoftRect(dirt, 21.5, 22, 19.5, 4.2, 0, 1.8, 0.95);
  drawSoftRect(dirt, -35, -31, 4.0, 15.0, 0, 1.8, 0.95);
  drawSoftRect(dirt, 35, -31, 4.0, 15.0, 0, 1.8, 0.95);

  // District courtyard dirt aprons
  drawSoftDisc(dirt, -26, -20, 13.8, 2.4, 1.0);
  drawSoftDisc(dirt, 26, -20, 13.8, 2.4, 1.0);
  drawSoftRect(dirt, 0, 22, 25.0, 19.0, 0, 2.4, 1.0);
  drawSoftDisc(dirt, 0, 0, 19.2, 2.5, 1.0);

  // --- COBBLESTONE AVENUES & PLAZAS ---
  drawSoftRect(cobble, 0, -24, 7.4, 78.0, 0, 1.5, 1.0);
  drawSoftRect(cobble, 0, 52, 7.4, 22.0, 0, 1.5, 1.0);
  drawSoftRect(cobble, 0, 0, 126.0, 7.4, 0, 1.5, 1.0);
  drawSoftRect(cobble, -14, -10, 5.0, 34.0, Math.atan2(-26, -18), 1.4, 1.0);
  drawSoftRect(cobble, 14, -10, 5.0, 34.0, Math.atan2(26, -18), 1.4, 1.0);

  drawSoftRect(cobble, -11.5, 33, 4.2, 30.0, 0, 1.3, 1.0);
  drawSoftRect(cobble, 11.5, 33, 4.2, 30.0, 0, 1.3, 1.0);
  drawSoftRect(cobble, 0, 45.5, 27.2, 4.2, 0, 1.3, 1.0);

  drawSoftDisc(cobble, -26, -20, 11.8, 1.6, 1.0);
  drawSoftDisc(cobble, 26, -20, 11.8, 1.6, 1.0);
  drawSoftRect(cobble, 0, 22, 21.8, 15.8, 0, 1.6, 1.0);
  drawSoftDisc(cobble, 0, 0, 17.2, 1.7, 1.0);

  // --- MOSSY / LUSH ORGANIC EDGES ---
  drawSoftDisc(moss, 0, 0, 24.0, 4.5, 0.7);
  drawSoftDisc(moss, -26, -20, 18.0, 4.0, 0.65);
  drawSoftDisc(moss, 26, -20, 18.0, 4.0, 0.65);
  drawSoftDisc(moss, -42, 24, 16.0, 6.0, 0.75);
  drawSoftDisc(moss, 42, 24, 16.0, 6.0, 0.75);
  drawSoftDisc(moss, -44, -40, 18.0, 6.5, 0.8);
  drawSoftDisc(moss, 44, -40, 18.0, 6.5, 0.8);

  const { texture: splatTexture, mask } = packChannelsToSplat(worldSize, dirt, cobble, moss);

  const grassTex = resolveGroundTexture(assets, 'meadow-grass', assets.env.grassTileset.map);
  const dirtTex = resolveGroundTexture(assets, 'dirt-path', assets.env.dirtArenaTileset.map);

  // Seamless warm-ivory travertine courtyard slabs (4×4 slabs per 6.4m repeat => 1.6m × 1.6m per slab)
  const ivorySlabTex = new THREE.TextureLoader().load('/textures/plaza_ivory_slabs.png');
  ivorySlabTex.wrapS = THREE.RepeatWrapping;
  ivorySlabTex.wrapT = THREE.RepeatWrapping;
  ivorySlabTex.colorSpace = THREE.SRGBColorSpace;
  ivorySlabTex.minFilter = THREE.LinearMipmapLinearFilter;
  ivorySlabTex.magFilter = THREE.LinearFilter;
  ivorySlabTex.generateMipmaps = true;
  ivorySlabTex.anisotropy = 8;

  const mat = createSplatGroundMaterial({
    splatTexture,
    grassTex,
    dirtTex,
    cobbleTex: ivorySlabTex,
    worldSize,
    grassTileSize: 6.2,
    dirtTileSize: 5.4,
    cobbleTileSize: 6.4,
    grassTint: new THREE.Color('#b6d48a'),
    dirtTint: new THREE.Color('#dcd0b8'),
    cobbleTint: new THREE.Color('#f7f1e5'),
    mossTint: new THREE.Color('#8cb86a'),
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;

  return { mesh, splatTexture, mask };
}

/**
 * Builds the seamless splatmapped ground plane (`200 × 200`) for **Emerald Meadow (0, -1)** (Hunting Zone 1):
 * Smoothly blends sunlit grass, winding dirt hunting trails, pond shoreline mud, and lush mossy clearings.
 */
export function buildEmeraldMeadowSplatGround(assets: GameAssets): SplatGroundResult {
  const worldSize = 200;
  const dirt = createChannelLayer(worldSize);
  const cobble = createChannelLayer(worldSize);
  const moss = createChannelLayer(worldSize);

  // Main winding dirt trail: South Portal (0, 63) -> Wooden Bridge (0, 15) -> Central Stairs (0, -2) -> Upper Stairs (4, -28) -> North Plateau (0, -54)
  drawSoftCurveRoad(
    dirt,
    [
      [0, 63],
      [-1.5, 42],
      [0, 18],
      [0, 12],
      [0, -2],
      [2.5, -16],
      [4.0, -28],
      [2.0, -42],
      [-2.0, -56],
    ],
    6.4,
    2.4,
    1.0,
  );

  // Secondary trail branching east on Mid-Terrace toward East Stairs (38, -2) & East Glade
  drawSoftCurveRoad(
    dirt,
    [
      [0, -14],
      [18, -14],
      [38, -10],
      [38, -2],
      [36, 6],
    ],
    4.8,
    2.2,
    0.94,
  );

  // West Overlook trail from Upper Plateau to West Cliff Ladder (-42, -4)
  drawSoftCurveRoad(
    dirt,
    [
      [2, -42],
      [-16, -42],
      [-38, -36],
      [-42, -18],
      [-42, -5],
    ],
    4.6,
    2.2,
    0.92,
  );

  // Curved organic riverbanks, pebbled riverbed & wet shoreline mud (100% aligned to ElevationSystem)
  drawSoftDisc(dirt, -27, 10.5, 13.8, 3.0, 1.0);
  drawSoftDisc(cobble, -27, 10.5, 9.8, 2.6, 0.72); // Submerged river pebbles in pond basin

  const lowerRiverPts: Array<[number, number]> = [];
  for (let x = -22; x <= 70; x += 6) {
    lowerRiverPts.push([x, getLowerRiverCenterZ(x)]);
  }
  // Wide damp mud / sandy shoreline + submerged pebbled riverbed core
  drawSoftCurveRoad(dirt, lowerRiverPts, 9.6, 2.6, 1.0);
  drawSoftCurveRoad(cobble, lowerRiverPts, 5.4, 2.0, 0.68);
  // Rich mossy damp grass band right outside the waterline
  drawSoftCurveRoad(moss, lowerRiverPts, 13.2, 3.4, 0.85);

  const upperStreamPts: Array<[number, number]> = [];
  for (let z = -68; z <= -2; z += 6) {
    upperStreamPts.push([getUpperStreamCenterX(z), z]);
  }
  drawSoftCurveRoad(dirt, upperStreamPts, 8.6, 2.4, 1.0);
  drawSoftCurveRoad(cobble, upperStreamPts, 4.8, 1.8, 0.65);
  drawSoftCurveRoad(moss, upperStreamPts, 11.8, 3.2, 0.85);

  // Subtle weathered stone flagstones right at the South Town Gate entrance & stair landings
  drawSoftDisc(cobble, 0, 63, 5.2, 2.2, 0.72);
  drawSoftDisc(cobble, 0, 3.5, 4.4, 1.8, 0.55);
  drawSoftDisc(cobble, 4, -22.5, 4.4, 1.8, 0.55);

  // Lush mossy patches around pond shore, cliff overhangs & forest clearings
  drawSoftDisc(moss, -27, 10.5, 19.5, 5.5, 0.9);
  drawSoftDisc(moss, 26, -26, 22.0, 7.0, 0.75);
  drawSoftDisc(moss, -36, -34, 24.0, 7.5, 0.8);
  drawSoftDisc(moss, 34, 28, 22.0, 7.0, 0.75);
  drawSoftDisc(moss, -42, 36, 20.0, 7.0, 0.7);

  // Use getLowerRiverHalfWidth reference to keep bridge approaches cleanly pebbled
  const bridgeHalfW = getLowerRiverHalfWidth(0);
  drawSoftDisc(dirt, 0, 15, bridgeHalfW + 3.0, 2.2, 0.9);

  const { texture: splatTexture, mask } = packChannelsToSplat(worldSize, dirt, cobble, moss);

  const grassTex = resolveGroundTexture(assets, 'meadow-grass', assets.env.grassTileset.map);
  const dirtTex = resolveGroundTexture(assets, 'dirt-path', assets.env.dirtArenaTileset.map);
  const cobbleTex = resolveGroundTexture(assets, 'town-cobble', assets.env.cobbleTileset.map);

  const mat = createSplatGroundMaterial({
    splatTexture,
    grassTex,
    dirtTex,
    cobbleTex,
    worldSize,
    grassTileSize: 5.4,
    dirtTileSize: 4.6,
    cobbleTileSize: 6.0,
    grassTint: new THREE.Color('#c2d3b2'),
    dirtTint: new THREE.Color('#c7b79a'),
    cobbleTint: new THREE.Color('#d2cec5'),
    mossTint: new THREE.Color('#7ca36c'),
  });

  // Subdivided 128×128 terrain geometry displaced vertically by Emerald Meadow's 3-tier heightmap
  const geo = new THREE.PlaneGeometry(worldSize, worldSize, 128, 128);
  geo.rotateX(-Math.PI / 2);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wz = posAttr.getZ(i);
    posAttr.setY(i, getEmeraldMeadowMeshHeight(wx, wz));
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;

  return { mesh, splatTexture, mask };
}

/**
 * Builds the seamless splatmapped ground plane (`200 × 200`) for **Whispering Woods (1, 0)** (Lv. 11–20):
 * Lush deep woodland floor, winding forest dirt trail from West Gate to the Central Ancient Shrine,
 * and mossy stone clearing.
 */
export function buildWhisperingWoodsSplatGround(assets: GameAssets): SplatGroundResult {
  const worldSize = 200;
  const dirt = createChannelLayer(worldSize);
  const cobble = createChannelLayer(worldSize);
  const moss = createChannelLayer(worldSize);

  drawSoftCurveRoad(
    dirt,
    [
      [-62, 0],
      [-42, -5.5],
      [-18, 4.5],
      [10, 0],
      [34, -4.0],
      [52, 2.0],
    ],
    7.4,
    2.8,
    1.0,
  );
  drawSoftDisc(cobble, 10, 0, 16.5, 2.8, 0.9);
  drawSoftDisc(moss, 10, 0, 24.0, 6.0, 0.95);
  drawSoftDisc(moss, -32, -28, 26.0, 7.5, 0.85);
  drawSoftDisc(moss, 36, 30, 26.0, 7.5, 0.85);

  const { texture: splatTexture, mask } = packChannelsToSplat(worldSize, dirt, cobble, moss);
  const grassTex = resolveGroundTexture(assets, 'meadow-grass', assets.env.grassTileset.map);
  const dirtTex = resolveGroundTexture(assets, 'dirt-path', assets.env.dirtArenaTileset.map);
  const cobbleTex = resolveGroundTexture(assets, 'town-cobble', assets.env.cobbleTileset.map);

  const mat = createSplatGroundMaterial({
    splatTexture,
    grassTex,
    dirtTex,
    cobbleTex,
    worldSize,
    grassTileSize: 5.2,
    dirtTileSize: 4.5,
    cobbleTileSize: 5.6,
    grassTint: new THREE.Color('#7c9c74'),
    dirtTint: new THREE.Color('#96947c'),
    cobbleTint: new THREE.Color('#a6b8a2'),
    mossTint: new THREE.Color('#4f7c54'),
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return { mesh, splatTexture, mask };
}

/**
 * Builds the seamless splatmapped ground plane (`200 × 200`) for **Crimson Ruins (0, 1)** (Lv. 21–30):
 * Scorched dark soil, cracked volcanic-ash stone roads, and the Orc Warlord's Boss Arena courtyard.
 */
export function buildCrimsonRuinsSplatGround(assets: GameAssets): SplatGroundResult {
  const worldSize = 200;
  const dirt = createChannelLayer(worldSize);
  const cobble = createChannelLayer(worldSize);
  const moss = createChannelLayer(worldSize);

  drawSoftCurveRoad(
    dirt,
    [
      [0, -62],
      [3.5, -36],
      [-3.5, -14],
      [0, 14],
    ],
    8.0,
    2.8,
    1.0,
  );
  drawSoftDisc(dirt, 0, 14, 19.5, 3.2, 0.95);
  drawSoftDisc(cobble, 0, 14, 15.5, 2.4, 0.92);
  drawSoftDisc(moss, -32, -16, 24.0, 7.0, 0.85);
  drawSoftDisc(moss, 34, 24, 24.0, 7.0, 0.85);

  const { texture: splatTexture, mask } = packChannelsToSplat(worldSize, dirt, cobble, moss);
  const grassTex = resolveGroundTexture(assets, 'dirt-path', assets.env.dirtArenaTileset.map);
  const dirtTex = resolveGroundTexture(assets, 'highlands-rock', assets.env.dirtArenaTileset.map);
  const cobbleTex = resolveGroundTexture(assets, 'town-cobble', assets.env.cobbleTileset.map);

  const mat = createSplatGroundMaterial({
    splatTexture,
    grassTex,
    dirtTex,
    cobbleTex,
    worldSize,
    grassTileSize: 5.5,
    dirtTileSize: 5.0,
    cobbleTileSize: 5.8,
    grassTint: new THREE.Color('#6f5850'),
    dirtTint: new THREE.Color('#5a4642'),
    cobbleTint: new THREE.Color('#8a726c'),
    mossTint: new THREE.Color('#7a3e38'),
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return { mesh, splatTexture, mask };
}

/**
 * Builds the seamless splatmapped ground plane (`200 × 200`) for **Misty Highlands (-1, 0)** (Lv. 31–40):
 * Withered highland turf blended smoothly into cracked slate stone roads & the Ancient Guardian Sanctum.
 */
export function buildMistyHighlandsSplatGround(assets: GameAssets): SplatGroundResult {
  const worldSize = 200;
  const dirt = createChannelLayer(worldSize);
  const cobble = createChannelLayer(worldSize);
  const moss = createChannelLayer(worldSize);

  drawSoftCurveRoad(
    dirt,
    [
      [62, 0],
      [38, -4],
      [12, 4],
      [-18, 0],
    ],
    7.6,
    2.8,
    1.0,
  );
  drawSoftCurveRoad(
    dirt,
    [
      [-18, 0],
      [-10, 26],
      [0, 62],
    ],
    6.8,
    2.6,
    0.92,
  );
  drawSoftDisc(cobble, -18, 0, 18.0, 2.8, 0.94);
  drawSoftDisc(moss, -18, 0, 26.0, 6.5, 0.85);
  drawSoftDisc(moss, 28, -32, 26.0, 7.5, 0.8);
  drawSoftDisc(moss, -42, 30, 24.0, 7.0, 0.8);

  const { texture: splatTexture, mask } = packChannelsToSplat(worldSize, dirt, cobble, moss);
  const grassTex = resolveGroundTexture(assets, 'highlands-rock', assets.env.grassTileset.map);
  const dirtTex = resolveGroundTexture(assets, 'dirt-path', assets.env.dirtArenaTileset.map);
  const cobbleTex = resolveGroundTexture(assets, 'town-cobble', assets.env.cobbleTileset.map);

  const mat = createSplatGroundMaterial({
    splatTexture,
    grassTex,
    dirtTex,
    cobbleTex,
    worldSize,
    grassTileSize: 6.0,
    dirtTileSize: 5.2,
    cobbleTileSize: 6.2,
    grassTint: new THREE.Color('#6f7b8a'),
    dirtTint: new THREE.Color('#62606e'),
    cobbleTint: new THREE.Color('#959db0'),
    mossTint: new THREE.Color('#5a6e7c'),
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return { mesh, splatTexture, mask };
}

/**
 * Builds the seamless splatmapped ground plane (`200 × 200`) for **Obsidian Caldera (-1, 1)** (Lv. 41–50):
 * Cracked dark volcanic basalt smoothly blended with glowing magma veins & charred caldera ridges.
 */
export function buildObsidianCalderaSplatGround(assets: GameAssets): SplatGroundResult {
  const worldSize = 200;
  const dirt = createChannelLayer(worldSize);
  const cobble = createChannelLayer(worldSize);
  const moss = createChannelLayer(worldSize);

  drawSoftCurveRoad(
    dirt,
    [
      [0, -62],
      [-6, -42],
      [-22, -18],
    ],
    8.2,
    2.8,
    1.0,
  );
  drawSoftCurveRoad(
    dirt,
    [
      [-22, -18],
      [12, 8],
      [34, 34],
    ],
    6.8,
    2.6,
    0.9,
  );
  drawSoftDisc(cobble, -22, -18, 19.0, 2.8, 0.92);
  // Glowing volcanic magma fissure pockets along the outer caldera floor
  drawSoftDisc(moss, 28, -28, 22.0, 6.0, 0.95);
  drawSoftDisc(moss, -42, 26, 24.0, 6.5, 0.95);
  drawSoftDisc(moss, 32, 32, 20.0, 6.0, 0.9);

  const { texture: splatTexture, mask } = packChannelsToSplat(worldSize, dirt, cobble, moss);
  const grassTex = resolveGroundTexture(assets, 'highlands-rock', assets.env.dirtArenaTileset.map);
  const dirtTex = resolveGroundTexture(assets, 'dirt-path', assets.env.dirtArenaTileset.map);
  const cobbleTex = resolveGroundTexture(assets, 'town-cobble', assets.env.cobbleTileset.map);

  const mat = createSplatGroundMaterial({
    splatTexture,
    grassTex,
    dirtTex,
    cobbleTex,
    worldSize,
    grassTileSize: 5.8,
    dirtTileSize: 4.8,
    cobbleTileSize: 6.0,
    grassTint: new THREE.Color('#3b333a'),
    dirtTint: new THREE.Color('#523934'),
    cobbleTint: new THREE.Color('#665258'),
    mossTint: new THREE.Color('#d44d26'),
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return { mesh, splatTexture, mask };
}
