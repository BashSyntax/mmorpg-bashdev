import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { GraphicsQuality } from '../systems/Settings';
import type { GroundSplatMask } from './SplatGroundBuilder';
import type { BoxObstacle, CircleObstacle } from './WorldManager';

export type FoliageBiomePreset = 'meadow' | 'woods' | 'crimson' | 'highlands' | 'caldera';

export interface FoliageZoneOptions {
  /** Biome visual preset (defaults to 'meadow') */
  biome?: FoliageBiomePreset;
  /** Half-extent of scatter area inside the zone */
  spread: number;
  /** Maximum number of grass tuft instances on Graphics: High */
  grassCount: number;
  /** Maximum number of wildflower instances on Graphics: High */
  flowerCount: number;
  /** Deterministic PRNG seed for consistent per-zone placement */
  seed: number;
  /** Splatmap mask used to exclude cobblestone plazas, dirt roads, and pond banks */
  splatMask: GroundSplatMask;
  /** Building / fence / cliff AABB obstacles to exclude */
  boxObstacles: readonly BoxObstacle[];
  /** Trees / boulders / fountain / pond / NPC circle obstacles to exclude */
  circleObstacles: readonly CircleObstacle[];
  /** Portal positions to keep completely clear of foliage */
  portalPositions: ReadonlyArray<{ x: number; z: number }>;
  /** Optional extra exclusion predicate (e.g., safe spawn terrace or custom clearing) */
  extraExclude?: (x: number, z: number) => boolean;
  /** Optional terrain height lookup so tufts & wildflowers sit flush on stepped elevation tiers */
  getTerrainHeight?: (x: number, z: number) => number;
  /** Base scale multiplier for tufts */
  grassScale?: number;
  flowerScale?: number;
}

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Builds a crossed-card (`X`-shaped) 2-plane geometry pivoted at `y = 0` so foliage looks
 * volumetric from any 360° camera orbit angle with 4 triangles per instance and zero CPU billboarding.
 */
function createCrossedTuftGeometry(width: number, height: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const positions = new Float32Array([
    // Plane 1 (+45° diagonal)
    -hw * 0.7071, 0, -hw * 0.7071,
     hw * 0.7071, 0,  hw * 0.7071,
     hw * 0.7071, height, hw * 0.7071,
    -hw * 0.7071, height, -hw * 0.7071,
    // Plane 2 (-45° diagonal)
    -hw * 0.7071, 0,  hw * 0.7071,
     hw * 0.7071, 0, -hw * 0.7071,
     hw * 0.7071, height, -hw * 0.7071,
    -hw * 0.7071, height,  hw * 0.7071,
  ]);

  // Upward-biased normals give soft, sunlit stylized shading without harsh dark backfaces
  const normals = new Float32Array([
    0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
    0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
  ]);

  const uvs = new Float32Array([
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1,
  ]);

  const indices = [
    0, 1, 2,  0, 2, 3,
    4, 5, 6,  4, 6, 7,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Resolves a plant texture from `public/environment/plants/<name>.png` (properly slicing Cell (0,0)
 * if it is a 4×2 8-direction sheet) or falls back cleanly to the procedural pixel-art CanvasTexture.
 */
function resolvePlantTexture(
  assets: GameAssets,
  name: string,
  fallback: THREE.Texture,
): { texture: THREE.Texture; owned: boolean; aspect: number } {
  const loaded = assets.envManual.get('plants', name);
  if (loaded) {
    const tex = loaded.texture.clone();
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (loaded.is8Dir) {
      tex.repeat.set(1 / loaded.cols, 1 / loaded.rows);
      tex.offset.set(0, 1 - 1 / loaded.rows);
    } else {
      tex.repeat.set(1, 1);
      tex.offset.set(0, 0);
    }
    tex.needsUpdate = true;
    return { texture: tex, owned: true, aspect: THREE.MathUtils.clamp(loaded.cellAspect, 0.7, 1.6) };
  }
  return { texture: fallback, owned: false, aspect: 1.05 };
}

function createWindFoliageMaterial(
  map: THREE.Texture,
  timeUniform: { value: number },
  swayAmp: number,
  cacheKey: string,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map,
    color: new THREE.Color('#e6f2cf'),
    emissive: new THREE.Color('#354a24'),
    emissiveIntensity: 0.26,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uWindAmp = { value: swayAmp };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform float uWindAmp;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        // Anchor roots firmly at uv.y == 0 and ripple blade tips organically in world-space waves
        vec4 foliageWorldAnchor = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          foliageWorldAnchor = instanceMatrix * foliageWorldAnchor;
        #endif
        foliageWorldAnchor = modelMatrix * foliageWorldAnchor;

        float tipWeight = uv.y * uv.y;
        float primaryWave = sin(uWindTime * 2.15 + foliageWorldAnchor.x * 0.42 + foliageWorldAnchor.z * 0.34);
        float secondaryWave = sin(uWindTime * 3.7 + foliageWorldAnchor.z * 0.72 - foliageWorldAnchor.x * 0.28) * 0.35;
        float sway = (primaryWave + secondaryWave) * uWindAmp * tipWeight;

        transformed.x += sway;
        transformed.z += sway * 0.48;
        `,
      );
  };

  mat.customProgramCacheKey = () => cacheKey;
  return mat;
}

/**
 * Reusable GPU-instanced HD-2D Foliage System (`THREE.InstancedMesh` — strictly 2 draw calls per zone):
 * - 1 `InstancedMesh` for stylized pixel-art grass tufts & clovers
 * - 1 `InstancedMesh` for stylized pixel-art wildflowers
 * - Vertex-shader wind sway (`sin(time + worldPos)`) with zero per-frame CPU matrix updates
 * - Automatic exclusion of cobblestone plazas, dirt roads, portals, buildings & obstacles
 * - Graceful density scaling across `Graphics: High / Medium / Low`
 */
export class FoliageSystem {
  public readonly group = new THREE.Group();

  private readonly timeUniform = { value: 0 };
  private readonly grassMesh: THREE.InstancedMesh | null;
  private readonly flowerMesh: THREE.InstancedMesh | null;
  private readonly grassMaxCount: number;
  private readonly flowerMaxCount: number;
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];

  constructor(assets: GameAssets, opts: FoliageZoneOptions, initialQuality: GraphicsQuality = 'high') {
    const rand = makeSeededRand(opts.seed);

    const isExcluded = (x: number, z: number): boolean => {
      // 1. Splatmap check: exclude all cobblestone plazas, dirt roads & pond banks
      if (!opts.splatMask.isGrassArea(x, z, 0.14)) return true;

      // 2. Portal exclusion (generous 8.5-unit clearing around every dimensional gate)
      for (let i = 0; i < opts.portalPositions.length; i++) {
        const p = opts.portalPositions[i];
        const dx = x - p.x;
        const dz = z - p.z;
        if (dx * dx + dz * dz < 8.5 * 8.5) return true;
      }

      // 3. Building & fence AABB footprints (+1.1 unit margin so tufts never clip walls)
      const boxPad = 1.1;
      for (let i = 0; i < opts.boxObstacles.length; i++) {
        const b = opts.boxObstacles[i];
        if (
          x >= b.minX - boxPad &&
          x <= b.maxX + boxPad &&
          z >= b.minZ - boxPad &&
          z <= b.maxZ + boxPad
        ) {
          return true;
        }
      }

      // 4. Circle obstacles (trees, boulders, fountain, pond, NPCs)
      for (let i = 0; i < opts.circleObstacles.length; i++) {
        const c = opts.circleObstacles[i];
        const r = c.radius + 0.75;
        const dx = x - c.x;
        const dz = z - c.z;
        if (dx * dx + dz * dz < r * r) return true;
      }

      // 5. Optional custom exclusion (safe spawn terrace, etc.)
      if (opts.extraExclude?.(x, z)) return true;

      return false;
    };

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const biome: FoliageBiomePreset = opts.biome ?? 'meadow';

    // --- SPECIAL BIOME: OBSIDIAN CALDERA (LV. 41-50) — SCATTERED 3D OBSIDIAN SHARDS (1 DRAW CALL) ---
    if (biome === 'caldera') {
      const shardGeo = new THREE.ConeGeometry(0.32, 1.35, 5);
      shardGeo.translate(0, 0.55, 0);
      const shardMat = new THREE.MeshStandardMaterial({
        color: '#2d2438',
        emissive: '#ff4818',
        emissiveIntensity: 0.22,
        roughness: 0.38,
        metalness: 0.45,
      });
      this.ownedGeos.push(shardGeo);
      this.ownedMats.push(shardMat);

      const shardTransforms: Array<{
        x: number;
        z: number;
        sx: number;
        sy: number;
        rotX: number;
        rotY: number;
        rotZ: number;
        tint: number;
      }> = [];
      const maxAttempts = opts.grassCount * 5;
      for (let i = 0; i < maxAttempts && shardTransforms.length < opts.grassCount; i++) {
        const x = (rand() * 2 - 1) * opts.spread;
        const z = (rand() * 2 - 1) * opts.spread;
        if (isExcluded(x, z)) continue;
        const s = 0.55 + rand() * 0.95;
        shardTransforms.push({
          x,
          z,
          sx: s * (0.75 + rand() * 0.5),
          sy: s * (0.7 + rand() * 0.9),
          rotX: (rand() - 0.5) * 0.42,
          rotY: rand() * Math.PI * 2,
          rotZ: (rand() - 0.5) * 0.42,
          tint: rand(),
        });
      }

      this.grassMaxCount = shardTransforms.length;
      this.flowerMaxCount = 0;
      this.flowerMesh = null;

      if (this.grassMaxCount > 0) {
        const mesh = new THREE.InstancedMesh(shardGeo, shardMat, this.grassMaxCount);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        const shardPalette = [0x2a2036, 0x3a2a42, 0x4b2a2d, 0x221c2c];
        for (let i = 0; i < this.grassMaxCount; i++) {
          const t = shardTransforms[i];
          const groundY = opts.getTerrainHeight ? opts.getTerrainHeight(t.x, t.z) : 0;
          dummy.position.set(t.x, groundY - 0.08, t.z);
          dummy.rotation.set(t.rotX, t.rotY, t.rotZ);
          dummy.scale.set(t.sx, t.sy, t.sx);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          color.setHex(shardPalette[Math.floor(t.tint * shardPalette.length) % shardPalette.length]);
          mesh.setColorAt(i, color);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        this.group.add(mesh);
        this.grassMesh = mesh;
      } else {
        this.grassMesh = null;
      }

      this.setQuality(initialQuality);
      return;
    }

    // --- 1. GRASS TUFTS / FERNS INSTANCED MESH (1 draw call) ---
    const primaryPlantName = biome === 'woods' ? 'fern-bush' : 'grass-tuft';
    const primaryFallback = biome === 'woods' ? assets.env.fernCluster : assets.env.grassTuftA;
    const grassTexInfo = resolvePlantTexture(assets, primaryPlantName, primaryFallback);
    if (grassTexInfo.owned) this.ownedTextures.push(grassTexInfo.texture);

    const grassScaleBase = opts.grassScale ?? 0.68;
    const grassGeo = createCrossedTuftGeometry(grassScaleBase * grassTexInfo.aspect, grassScaleBase);
    const grassMat = createWindFoliageMaterial(
      grassTexInfo.texture,
      this.timeUniform,
      biome === 'highlands' ? 0.16 : 0.13,
      `hd2d-wind-grass-${biome}-v1`,
    );
    this.ownedGeos.push(grassGeo);
    this.ownedMats.push(grassMat);

    const grassTransforms: Array<{ x: number; z: number; sx: number; sy: number; rotY: number; tint: number }> = [];
    const maxGrassAttempts = opts.grassCount * 5;
    for (let i = 0; i < maxGrassAttempts && grassTransforms.length < opts.grassCount; i++) {
      const x = (rand() * 2 - 1) * opts.spread;
      const z = (rand() * 2 - 1) * opts.spread;
      if (isExcluded(x, z)) continue;

      const s = 0.72 + rand() * 0.58;
      grassTransforms.push({
        x,
        z,
        sx: s * (0.9 + rand() * 0.2),
        sy: s * (0.85 + rand() * 0.3),
        rotY: rand() * Math.PI * 2,
        tint: rand(),
      });
    }

    this.grassMaxCount = grassTransforms.length;
    if (this.grassMaxCount > 0) {
      const mesh = new THREE.InstancedMesh(grassGeo, grassMat, this.grassMaxCount);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const grassPalette =
        biome === 'woods'
          ? [0x7eb87a, 0x6ca468, 0x90c482, 0x5c9460]
          : biome === 'crimson'
            ? [0x947656, 0x806248, 0xa87c52, 0x6e5444]
            : biome === 'highlands'
              ? [0x6c7c88, 0x5c6a7a, 0x7a8a92, 0x505c6c]
              : [0xd6e6be, 0xc7dca8, 0xe0ebc6, 0xb8d49c];
      for (let i = 0; i < this.grassMaxCount; i++) {
        const t = grassTransforms[i];
        const groundY = opts.getTerrainHeight ? opts.getTerrainHeight(t.x, t.z) : 0;
        dummy.position.set(t.x, groundY - 0.02, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.sx, t.sy, t.sx);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        const palHex = grassPalette[Math.floor(t.tint * grassPalette.length) % grassPalette.length];
        color.setHex(palHex);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      this.grassMesh = mesh;
    } else {
      this.grassMesh = null;
    }

    // --- 2. SECONDARY FOLIAGE / WILDFLOWERS INSTANCED MESH (1 draw call) ---
    const secondaryPlantName =
      biome === 'woods'
        ? 'grass-tuft'
        : biome === 'crimson' || biome === 'highlands'
          ? 'fern-bush'
          : 'wildflowers';
    const secondaryFallback =
      biome === 'woods'
        ? assets.env.grassTuftB
        : biome === 'crimson' || biome === 'highlands'
          ? assets.env.fernCluster
          : assets.env.wildflowerPatch;
    const flowerTexInfo = resolvePlantTexture(assets, secondaryPlantName, secondaryFallback);
    if (flowerTexInfo.owned) this.ownedTextures.push(flowerTexInfo.texture);

    const flowerScaleBase = opts.flowerScale ?? 0.64;
    const flowerGeo = createCrossedTuftGeometry(flowerScaleBase * flowerTexInfo.aspect, flowerScaleBase);
    const flowerMat = createWindFoliageMaterial(
      flowerTexInfo.texture,
      this.timeUniform,
      0.11,
      'hd2d-wind-flowers-v1',
    );
    this.ownedGeos.push(flowerGeo);
    this.ownedMats.push(flowerMat);

    const flowerTransforms: Array<{ x: number; z: number; sx: number; sy: number; rotY: number; tint: number }> = [];
    const maxFlowerAttempts = opts.flowerCount * 6;
    for (let i = 0; i < maxFlowerAttempts && flowerTransforms.length < opts.flowerCount; i++) {
      // Cluster wildflowers naturally in small pockets
      const cx = (rand() * 2 - 1) * opts.spread;
      const cz = (rand() * 2 - 1) * opts.spread;
      if (isExcluded(cx, cz)) continue;

      const clusterSize = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < clusterSize && flowerTransforms.length < opts.flowerCount; k++) {
        const ox = k === 0 ? 0 : (rand() - 0.5) * 2.4;
        const oz = k === 0 ? 0 : (rand() - 0.5) * 2.4;
        const fx = cx + ox;
        const fz = cz + oz;
        if (k > 0 && isExcluded(fx, fz)) continue;

        const s = 0.78 + rand() * 0.48;
        flowerTransforms.push({
          x: fx,
          z: fz,
          sx: s,
          sy: s * (0.9 + rand() * 0.25),
          rotY: rand() * Math.PI * 2,
          tint: rand(),
        });
      }
    }

    this.flowerMaxCount = flowerTransforms.length;
    if (this.flowerMaxCount > 0) {
      const mesh = new THREE.InstancedMesh(flowerGeo, flowerMat, this.flowerMaxCount);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const flowerPalette = [0xffffff, 0xfff3d4, 0xf2f7ff, 0xffe8e2];
      for (let i = 0; i < this.flowerMaxCount; i++) {
        const t = flowerTransforms[i];
        const groundY = opts.getTerrainHeight ? opts.getTerrainHeight(t.x, t.z) : 0;
        dummy.position.set(t.x, groundY - 0.02, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.sx, t.sy, t.sx);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        const palHex = flowerPalette[Math.floor(t.tint * flowerPalette.length) % flowerPalette.length];
        color.setHex(palHex);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      this.flowerMesh = mesh;
    } else {
      this.flowerMesh = null;
    }

    this.setQuality(initialQuality);
  }

  /** Gracefully scale foliage density on Graphics: High (100%) / Medium (55%) / Low (20%) */
  setQuality(quality: GraphicsQuality): void {
    const ratio = quality === 'high' ? 1.0 : quality === 'medium' ? 0.55 : 0.2;
    if (this.grassMesh) {
      this.grassMesh.count = Math.floor(this.grassMaxCount * ratio);
    }
    if (this.flowerMesh) {
      this.flowerMesh.count = Math.floor(this.flowerMaxCount * ratio);
    }
  }

  /** Advance GPU vertex-shader wind time uniform (zero CPU per-instance overhead) */
  update(dt: number): void {
    this.timeUniform.value += dt;
  }

  dispose(): void {
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
  }
}
