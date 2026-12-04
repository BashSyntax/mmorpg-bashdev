import * as THREE from 'three';
import type { GameAssets, PBRPixelTileset } from '../assets/PixelArtGenerator';
import { CLASS_FX_PALETTES, type PixelFxBakeOptions, type PixelFxId } from '../vfx/PixelFxManager';
import type { DirectionalEnvSprite } from './EnvironmentAssetLoader';
import { pixelTextureFactory } from './PixelTextureFactory';
import type { BoxObstacle, CircleObstacle, MinimapBuildingRect } from './WorldManager';

/**
 * Canonical default Town facing yaws for the 3 Aetheria Town NPCs so each NPC faces outward
 * toward the Central Plaza / approaching walkway and default camera (never into a stall wall
 * or showing their back from the default camera at `cameraYaw = 0`).
 *
 * Convention (`worldFacingYaw = Math.atan2(dx, dz)`):
 * - `0` = `+Z` (South / Row 0 `S` Front toward default camera)
 * - `+Math.PI / 4` = SE (Front-Right toward Central Plaza from NW Market Square)
 * - `-Math.PI / 4` = SW (Front-Left toward Central Plaza from NE Blacksmith Quarter)
 */
export const TOWN_NPC_DEFAULT_FACING = {
  merchant: Math.PI / 4, // SE outward from NW Market stalls toward Central Plaza & default camera
  blacksmith: -Math.PI / 4, // SW outward from NE Forge toward Central Plaza & default camera
  quest: 0, // S outward toward approaching view & default camera (Row 0 Front, never back)
} as const;

export interface TownBuildContext {
  assets: GameAssets;
  zg: THREE.Group;
  obstacles: CircleObstacle[];
  boxObstacles: BoxObstacle[];
  minimapBuildings: MinimapBuildingRect[];
  billboardProps: THREE.Mesh[];
  directionalEnvSprites: DirectionalEnvSprite[];
  swayingFoliage: Array<{ mesh: THREE.Mesh; phase: number; amp: number }>;
  lanterns: Array<{
    glassMat?: THREE.MeshStandardMaterial;
    light: THREE.PointLight;
    phase: number;
    alwaysWarm?: boolean;
  }>;
  setFountainWaterMat: (mat: THREE.MeshBasicMaterial) => void;
  setArcaneRingMat: (mat: THREE.MeshBasicMaterial) => void;
  addAnimatedParticles: (pts: THREE.Points, basePositions: Float32Array, kind: 'splash' | 'ember') => void;
  addLanternPost: (zg: THREE.Group, lx: number, lz: number, idx: number, alwaysWarm?: boolean) => void;
  addAmbientPixelFx: (
    zg: THREE.Group,
    id: PixelFxId,
    opts: {
      variant: string;
      x: number;
      y: number;
      z: number;
      worldHeight: number;
      mode?: 'billboard' | 'ground';
      fps?: number;
      phase?: number;
      opacity?: number;
      additive?: boolean;
      bakeOpts?: PixelFxBakeOptions;
    },
  ) => void;
}

function makeTilesetMaterial(
  tileset: PBRPixelTileset,
  bumpScale = 0.08,
  roughness = 0.92,
  metalness = 0.03,
  tintHex?: string,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tileset.map,
    bumpMap: tileset.bumpMap,
    bumpScale,
    roughnessMap: tileset.roughnessMap,
    roughness,
    metalness,
    ...(tintHex ? { color: new THREE.Color(tintHex) } : {}),
  });
}

function makePixelMat(
  tex: THREE.CanvasTexture,
  opts?: {
    roughness?: number;
    metalness?: number;
    tintHex?: string;
    emissive?: string;
    emissiveIntensity?: number;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: opts?.roughness ?? 0.86,
    metalness: opts?.metalness ?? 0.04,
    ...(opts?.tintHex ? { color: new THREE.Color(opts.tintHex) } : {}),
    ...(opts?.emissive
      ? {
          emissive: new THREE.Color(opts.emissive),
          emissiveMap: tex,
          emissiveIntensity: opts.emissiveIntensity ?? 0.65,
        }
      : {}),
    ...(opts?.side !== undefined ? { side: opts.side } : {}),
  });
}

/**
 * Builds the Grand MMORPG Aetheria Town (0, 0) Safe Zone (`130 × 130` units)
 * using crisp, well-proportioned low-poly 3D geometry wrapped in sharp 32-bit
 * pixel-art `CanvasTexture`s (`NearestFilter`, `SRGBColorSpace`) inspired by
 * *Octopath Traveler* and *Ragnarok Online*.
 */
export function buildGrandAetheriaTown(ctx: TownBuildContext): void {
  const { assets, zg, obstacles, boxObstacles, minimapBuildings } = ctx;
  const envManual = assets.envManual;
  const ptf = pixelTextureFactory;

  // Helper: prefer manual seamless ground tile when present, else procedural PBR tileset
  const makeCobbleForSize = (
    w: number,
    d: number,
    tintHex?: string,
    polyFactor = -2,
  ): THREE.MeshStandardMaterial => {
    const mat =
      envManual.createTiledMaterial('ground', 'town-cobble', w / 3.8, d / 3.8, {
        tintHex,
        roughness: 0.86,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: polyFactor,
        polygonOffsetUnits: polyFactor,
      }) ?? makeTilesetMaterial(assets.env.cobbleTileset, 0.1, 0.86, 0.05, tintHex);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = polyFactor;
    mat.polygonOffsetUnits = polyFactor;
    return mat;
  };

  // 1. Expansive Sunlit Meadow Ground (190×190 so horizon is lush beyond 130×130 walls)
  const grassMat =
    envManual.createTiledMaterial('ground', 'meadow-grass', 44, 44, {
      roughness: 0.94,
      metalness: 0.02,
    }) ?? makeTilesetMaterial(assets.env.grassTileset, 0.06, 0.94, 0.02);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  zg.add(ground);

  // Subtle dirt footpath & border transition helper (uses seamless dirt-path.jpeg)
  const makeDirtForSize = (
    w: number,
    d: number,
    tintHex?: string,
    polyFactor = -1,
  ): THREE.MeshStandardMaterial => {
    const mat =
      envManual.createTiledMaterial('ground', 'dirt-path', w / 4.2, d / 4.2, {
        tintHex,
        roughness: 0.95,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: polyFactor,
        polygonOffsetUnits: polyFactor,
      }) ?? makeTilesetMaterial(assets.env.dirtArenaTileset, 0.08, 0.95, 0.02, tintHex);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = polyFactor;
    mat.polygonOffsetUnits = polyFactor;
    return mat;
  };

  const addFlatRoadRect = (
    x: number,
    z: number,
    w: number,
    d: number,
    mat: THREE.MeshStandardMaterial,
    y = 0.015,
    rotY = 0,
    renderOrder = 1,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.order = 'YXZ';
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = rotY;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.renderOrder = renderOrder;
    zg.add(m);
    return m;
  };

  const addFlatRoadDisc = (
    x: number,
    z: number,
    radius: number,
    mat: THREE.MeshStandardMaterial,
    y = 0.015,
    segments = 32,
    renderOrder = 2,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, segments), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.renderOrder = renderOrder;
    zg.add(m);
    return m;
  };

  // Shared 32-bit pixel-art Town materials
  const carvedStoneLightMat = makePixelMat(ptf.getCarvedStone('light'), { roughness: 0.84, metalness: 0.05 });
  const carvedStoneDarkMat = makePixelMat(ptf.getCarvedStone('dark'), { roughness: 0.88, metalness: 0.05 });
  const oakWarmMat = makePixelMat(ptf.getOakPlank(false), { roughness: 0.82, metalness: 0.03 });
  const oakDarkMat = makePixelMat(ptf.getOakPlank(true), { roughness: 0.86, metalness: 0.03 });
  const wroughtIronMat = makePixelMat(ptf.getWroughtIron(), { roughness: 0.42, metalness: 0.65 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.35, metalness: 0.72 });

  // 2. Grand Cobblestone Roads & Open District Courtyards (cleanly layered at y = 0.015 + polygonOffset)
  addFlatRoadRect(0, -24, 9.4, 79.5, makeDirtForSize(9.4, 79.5, '#cbb99d', -1), 0.015, 0, 1);
  addFlatRoadRect(0, 52, 9.4, 23.5, makeDirtForSize(9.4, 23.5, '#cbb99d', -1), 0.015, 0, 1);
  addFlatRoadRect(0, 0, 127.5, 9.4, makeDirtForSize(127.5, 9.4, '#cbb99d', -1), 0.015, 0, 1);
  addFlatRoadRect(-14, -10, 6.6, 35, makeDirtForSize(6.6, 35, '#cbb99d', -1), 0.015, Math.atan2(-26, -18), 1);
  addFlatRoadRect(14, -10, 6.6, 35, makeDirtForSize(6.6, 35, '#cbb99d', -1), 0.015, Math.atan2(26, -18), 1);

  addFlatRoadRect(0, -24, 7.6, 78, makeCobbleForSize(7.6, 78, undefined, -2), 0.015, 0, 2);
  addFlatRoadRect(0, 52, 7.6, 22, makeCobbleForSize(7.6, 22, undefined, -2), 0.015, 0, 2);

  const bypassCobbleMat = makeCobbleForSize(4.4, 30, undefined, -2);
  for (const sx of [-11.5, 11.5]) {
    addFlatRoadRect(sx, 33, 4.4, 30, bypassCobbleMat, 0.015, 0, 2);
  }
  addFlatRoadRect(0, 45.5, 27.4, 4.4, makeCobbleForSize(27.4, 4.4, undefined, -2), 0.015, 0, 2);
  addFlatRoadRect(0, 0, 126, 7.6, makeCobbleForSize(126, 7.6, undefined, -2), 0.015, 0, 2);

  const diagCobbleMat = makeCobbleForSize(5.2, 34, undefined, -2);
  addFlatRoadRect(-14, -10, 5.2, 34, diagCobbleMat, 0.015, Math.atan2(-26, -18), 2);
  addFlatRoadRect(14, -10, 5.2, 34, diagCobbleMat, 0.015, Math.atan2(26, -18), 2);

  const townDirtPaths: Array<[number, number, number, number]> = [
    [-21.5, 22, 18.5, 3.6],
    [21.5, 22, 18.5, 3.6],
    [-35, -31, 3.4, 14],
    [35, -31, 3.4, 14],
  ];
  for (const [px, pz, pw, pd] of townDirtPaths) {
    addFlatRoadRect(px, pz, pw, pd, makeDirtForSize(pw, pd, undefined, -1), 0.015, 0, 1);
  }

  // District Paved Courtyards
  addFlatRoadDisc(-26, -20, 13.0, makeDirtForSize(26, 26, '#cbb99d', -1), 0.015, 28, 1);
  addFlatRoadDisc(-26, -20, 11.8, makeCobbleForSize(24, 24, '#f6e7cc', -3), 0.015, 28, 3);

  addFlatRoadDisc(26, -20, 13.0, makeDirtForSize(26, 26, '#cbb99d', -1), 0.015, 28, 1);
  addFlatRoadDisc(26, -20, 11.8, makeCobbleForSize(24, 24, undefined, -3), 0.015, 28, 3);

  addFlatRoadRect(0, 22, 23.8, 17.8, makeDirtForSize(24, 18, '#cbb99d', -1), 0.015, 0, 1);
  addFlatRoadRect(0, 22, 22, 16, makeCobbleForSize(22, 16, '#f6e7cc', -3), 0.015, 0, 3);

  // 3. CENTRAL GRAND PLAZA (ALUN-ALUN — 0, 0)
  addFlatRoadDisc(0, 0, 18.5, makeDirtForSize(37, 37, '#cbb99d', -1), 0.015, 36, 1);
  addFlatRoadDisc(0, 0, 17.2, makeCobbleForSize(34, 34, '#f6e7cc', -4), 0.015, 36, 4);

  const arcaneRingMat = new THREE.MeshBasicMaterial({
    map: assets.vfx.arcaneCircle,
    color: '#ffe082',
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  ctx.setArcaneRingMat(arcaneRingMat);
  const plazaRing = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 17.2), arcaneRingMat);
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.y = 0.03;
  plazaRing.renderOrder = 5;
  zg.add(plazaRing);

  // ============================================================================
  // HERO CENTERPIECE: OCTAGONAL TIERED MEDIEVAL STONE FOUNTAIN AT (0, 0)
  // ============================================================================
  buildCentralStoneFountain(ctx, carvedStoneLightMat, carvedStoneDarkMat, goldTrimMat);
  obstacles.push({ x: 0, z: 0, radius: 3.55 });

  // ============================================================================
  // 8 MEDIEVAL WROUGHT-IRON & OAK PARK BENCHES RINGING THE GRAND PLAZA
  // ============================================================================
  const benchAngles = [
    Math.PI * 0.18,
    Math.PI * 0.32,
    Math.PI * 0.68,
    Math.PI * 0.82,
    Math.PI * 1.18,
    Math.PI * 1.32,
    Math.PI * 1.68,
    Math.PI * 1.82,
  ];
  benchAngles.forEach((ang) => {
    const bx = Math.cos(ang) * 9.8;
    const bz = Math.sin(ang) * 9.8;
    const facingInwardYaw = Math.atan2(-Math.cos(ang), -Math.sin(ang));
    const bench = createMedievalWoodenBench(oakWarmMat, oakDarkMat, wroughtIronMat);
    bench.position.set(bx, 0.015, bz);
    bench.rotation.y = facingInwardYaw;
    zg.add(bench);
    zg.add(envManual.createGroundShadow(bx, bz, 1.15, 0.28, 0.015));
    obstacles.push({ x: bx, z: bz, radius: 0.85 });
  });

  // ============================================================================
  // 4 CARVED STONE PLANTER FLOWERBEDS AROUND THE GRAND PLAZA
  // ============================================================================
  const flowerPalettes: ReadonlyArray<[string, string]> = [
    ['#ff6b8b', '#ffd859'],
    ['#ffd859', '#fff4c2'],
    ['#68cfff', '#d9f6ff'],
    ['#ff9459', '#ffe06b'],
  ];
  const flowerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  flowerAngles.forEach((ang, idx) => {
    const fx = Math.cos(ang) * 13.4;
    const fz = Math.sin(ang) * 13.4;
    const [pA, pB] = flowerPalettes[idx % flowerPalettes.length];
    const planter = createStoneFlowerbed(carvedStoneLightMat, carvedStoneDarkMat, pA, pB);
    planter.position.set(fx, 0.015, fz);
    planter.rotation.y = ang;
    zg.add(planter);
    obstacles.push({ x: fx, z: fz, radius: 1.95 });
  });

  // Crisp 3D Wooden Wayfinding Signpost near Grand Plaza edge
  const plazaSign = createWoodenSignpostMesh(carvedStoneDarkMat, oakWarmMat, oakDarkMat, wroughtIronMat);
  plazaSign.position.set(6.2, 0.015, 6.2);
  plazaSign.rotation.y = -Math.PI * 0.25;
  zg.add(plazaSign);
  zg.add(envManual.createGroundShadow(6.2, 6.2, 0.55, 0.25, 0.015));
  obstacles.push({ x: 6.2, z: 6.2, radius: 0.45 });

  // Warm Wrought-Iron Streetlamps framing the Grand Plaza & Main Avenues
  const lampCoords: Array<[number, number]> = [
    [-7.2, -5.8],
    [7.2, -5.8],
    [-7.2, 5.8],
    [7.2, 5.8],
    [-5.5, -28],
    [5.5, -28],
    [-28, -5.5],
    [28, -5.5],
    [-19, -15],
    [19, -15],
    [-8.5, 20],
    [8.5, 20],
  ];
  lampCoords.forEach(([lx, lz], i) => ctx.addLanternPost(zg, lx, lz, i, true));

  // ============================================================================
  // 4. NORTH-WEST MARKET SQUARE — MERCHANT ELARA AT (-26, 0.08, -18)
  // ============================================================================
  const placeMarketStall = (
    sx: number,
    sz: number,
    rotY: number,
    awningHex: string,
    label?: string,
  ) => {
    const stall = createMarketStallMesh(oakWarmMat, oakDarkMat, wroughtIronMat, awningHex);
    stall.position.set(sx, 0.015, sz);
    stall.rotation.y = rotY;
    zg.add(stall);
    boxObstacles.push({ minX: sx - 2.4, maxX: sx + 2.4, minZ: sz - 1.3, maxZ: sz + 1.3 });
    if (label) {
      minimapBuildings.push({ x: sx, z: sz, w: 6.5, d: 3.4, color: '#39a37d', label });
    }
  };
  placeMarketStall(-26, -26.5, 0, '#c43638', 'Market');
  placeMarketStall(-34.2, -21.5, Math.PI * 0.35, '#258264');
  placeMarketStall(-17.8, -24.5, -Math.PI * 0.22, '#cf8824');

  // Crisp Pixel-Art Wooden Crates & Iron-Hooped Oak Barrels
  const crateMat = makePixelMat(ptf.getCrateFace(), { roughness: 0.86 });
  const barrelMat = makePixelMat(ptf.getBarrelWrap(), { roughness: 0.82 });
  const marketProps: Array<[number, number, 'crate' | 'barrel', number]> = [
    [-31.2, -16.8, 'crate', 0.22],
    [-32.3, -17.6, 'barrel', 0.8],
    [-20.6, -21.2, 'crate', -0.35],
    [-21.8, -22.2, 'barrel', 1.4],
    [-29.8, 19.6, 'barrel', 0.5],
    [-29.6, 20.8, 'crate', 0.15],
  ];
  for (const [px, pz, kind, rotY] of marketProps) {
    const prop =
      kind === 'crate'
        ? createWoodenCrateMesh(crateMat)
        : createOakBarrelMesh(barrelMat, oakDarkMat, wroughtIronMat);
    prop.position.set(px, 0.015, pz);
    prop.rotation.y = rotY;
    zg.add(prop);
    zg.add(envManual.createGroundShadow(px, pz, 0.62, 0.26, 0.015));
    obstacles.push({ x: px, z: pz, radius: 0.58 });
  }

  // ============================================================================
  // 5. NORTH-EAST BLACKSMITH QUARTER — BLACKSMITH DORAN AT (+26, 0.08, -18)
  // ============================================================================
  addTownHouse(ctx, {
    x: 29,
    z: -28,
    w: 9.2,
    h: 4.2,
    d: 6.4,
    wallColor: '#d9ccb8',
    roofColor: '#7d342a',
    trimColor: '#d98836',
    minimapColor: '#b85a38',
    label: 'Forge',
    frontFacing: 'south',
    hasChimney: true,
  });

  // Crisp Textured Stone Forge Furnace + `pixelfx` fire/brazier flame
  const forgeStoneMat = makePixelMat(ptf.getCarvedStone('forge'), { roughness: 0.9, metalness: 0.08 });
  const forgeMesh = createForgeFurnaceMesh(forgeStoneMat, wroughtIronMat);
  forgeMesh.position.set(32.5, 0.015, -21.5);
  zg.add(forgeMesh);
  ctx.addAmbientPixelFx(zg, 'fire/brazier', {
    variant: 'brazier-fire',
    x: 32.5,
    y: 0.72,
    z: -20.55,
    worldHeight: 1.55,
    mode: 'billboard',
    fps: 14,
    phase: 0.4,
    bakeOpts: {
      palette: CLASS_FX_PALETTES.crimsonFire,
      fps: 14,
      maxFrames: 18,
      cropBottomPx: 25,
    },
  });
  const forgeGlow = new THREE.PointLight('#ff8828', 4.6, 15, 1.5);
  forgeGlow.position.set(31.4, 2.0, -19.5);
  zg.add(forgeGlow);
  ctx.lanterns.push({ light: forgeGlow, phase: 0.8, alwaysWarm: true });
  obstacles.push({ x: 32.5, z: -21.5, radius: 1.55 });

  // Crisp Blacksmith Anvil on Oak Stump, Water Quenching Trough & Weapon Rack
  const anvilMesh = createForgeAnvilMesh(oakDarkMat, wroughtIronMat);
  anvilMesh.position.set(28.6, 0.015, -19.2);
  anvilMesh.rotation.y = -0.52;
  zg.add(anvilMesh);
  zg.add(envManual.createGroundShadow(28.6, -19.2, 0.78, 0.28, 0.015));
  obstacles.push({ x: 28.6, z: -19.2, radius: 0.78 });

  const troughMesh = createQuenchingTroughMesh(oakWarmMat, wroughtIronMat);
  troughMesh.position.set(21.4, 0.015, -21.2);
  troughMesh.rotation.y = 0.18;
  zg.add(troughMesh);
  obstacles.push({ x: 21.4, z: -21.2, radius: 1.05 });

  const rackMesh = createWeaponRackMesh(oakDarkMat, wroughtIronMat, goldTrimMat);
  rackMesh.position.set(23.8, 0.015, -23.6);
  rackMesh.rotation.y = 0.22;
  zg.add(rackMesh);
  obstacles.push({ x: 23.8, z: -23.6, radius: 0.92 });

  const forgeBarrel = createOakBarrelMesh(barrelMat, oakDarkMat, wroughtIronMat);
  forgeBarrel.position.set(31.4, 0.015, -17.2);
  forgeBarrel.rotation.y = 0.4;
  zg.add(forgeBarrel);
  obstacles.push({ x: 31.4, z: -17.2, radius: 0.56 });

  const forgeCrate = createWoodenCrateMesh(crateMat);
  forgeCrate.position.set(21.5, 0.015, -18.4);
  forgeCrate.rotation.y = -0.25;
  zg.add(forgeCrate);
  obstacles.push({ x: 21.5, z: -18.4, radius: 0.58 });

  // Gentle Rising Forge Embers
  const emberCount = 16;
  const emberPos = new Float32Array(emberCount * 3);
  const emberBase = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberBase[i * 3] = 32.5 + (Math.random() - 0.5) * 1.1;
    emberBase[i * 3 + 1] = 1.6 + Math.random() * 3.8;
    emberBase[i * 3 + 2] = -21.2 + (Math.random() - 0.5) * 1.1;
    emberPos[i * 3] = emberBase[i * 3];
    emberPos[i * 3 + 1] = emberBase[i * 3 + 1];
    emberPos[i * 3 + 2] = emberBase[i * 3 + 2];
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPts = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({
      color: '#ffaa38',
      size: 0.2,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  zg.add(emberPts);
  ctx.addAnimatedParticles(emberPts, emberBase, 'ember');

  // ============================================================================
  // 6. SOUTH-CENTRAL ADVENTURER'S GUILD HALL COURTYARD — ELDER KAEL AT (0, 0.08, 24)
  // ============================================================================
  addTownHouse(ctx, {
    x: 0,
    z: 34.5,
    w: 14.5,
    h: 5.2,
    d: 8.6,
    wallColor: '#eadbc2',
    roofColor: '#323d7d',
    trimColor: '#e6b85c',
    minimapColor: '#5664c2',
    label: 'Guild Hall',
    frontFacing: 'north',
    hasGuildBanners: true,
  });

  // Grand stone steps leading up to Guild Hall terrace
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(7.6 - s * 0.4, 0.24, 1.1),
      carvedStoneLightMat,
    );
    step.position.set(0, 0.12 + s * 0.2, 28.4 + s * 0.85);
    step.receiveShadow = true;
    step.castShadow = true;
    zg.add(step);
  }

  // Crisp Wooden Quest Notice Board on the west edge of the Guild Courtyard
  const noticeBoard = createNoticeBoardMesh(oakDarkMat);
  noticeBoard.position.set(-5.4, 0.015, 24.5);
  noticeBoard.rotation.y = 0.12;
  zg.add(noticeBoard);
  obstacles.push({ x: -5.4, z: 24.5, radius: 1.25 });

  // ============================================================================
  // 7. SCENIC PERIPHERY: SANCTUARY TAVERN/INN & COZY HALF-TIMBERED HOUSES
  // ============================================================================
  addTownHouse(ctx, {
    x: -36,
    z: 22,
    w: 11.0,
    h: 4.4,
    d: 7.4,
    wallColor: '#ebd7b5',
    roofColor: '#944028',
    trimColor: '#e0b054',
    minimapColor: '#a85f3e',
    label: 'Tavern',
    frontFacing: 'east',
    hasChimney: true,
  });

  addTownHouse(ctx, {
    x: 36,
    z: 22,
    w: 9.2,
    h: 3.9,
    d: 6.8,
    wallColor: '#e5d4b7',
    roofColor: '#7d4628',
    trimColor: '#d4a652',
    minimapColor: '#9c734b',
    label: 'Inn',
    frontFacing: 'west',
  });

  addTownHouse(ctx, {
    x: -44,
    z: -38,
    w: 8.6,
    h: 3.7,
    d: 6.4,
    wallColor: '#e6d6b9',
    roofColor: '#3f6e49',
    trimColor: '#d4a652',
    minimapColor: '#63805c',
    frontFacing: 'south',
  });

  addTownHouse(ctx, {
    x: 44,
    z: -38,
    w: 8.6,
    h: 3.7,
    d: 6.4,
    wallColor: '#e6d6b9',
    roofColor: '#7a3d3b',
    trimColor: '#d4a652',
    minimapColor: '#8f5a52',
    frontFacing: 'south',
  });

  addTownHouse(ctx, {
    x: -38,
    z: 44,
    w: 8.4,
    h: 3.5,
    d: 6.2,
    wallColor: '#eadbc0',
    roofColor: '#564270',
    trimColor: '#d4a652',
    minimapColor: '#75628a',
    frontFacing: 'north',
  });

  addTownHouse(ctx, {
    x: 38,
    z: 44,
    w: 8.4,
    h: 3.5,
    d: 6.2,
    wallColor: '#eadbc0',
    roofColor: '#3a6270',
    trimColor: '#d4a652',
    minimapColor: '#5b7f8a',
    frontFacing: 'north',
  });

  // 8. GRAND STONE PERIMETER TOWN WALLS AT ±64.5 WITH 4 ARCHED GATE OPENINGS
  const makeStoneWallMat = (length: number): THREE.MeshStandardMaterial =>
    envManual.createTiledMaterial('buildings', 'stone-wall', Math.max(1, length / 3.6), 1.0, {
      tintHex: '#d4ccc4',
      roughness: 0.9,
      metalness: 0.04,
    }) ?? makePixelMat(ptf.cloneTiled(ptf.getCarvedStone('light'), Math.max(1, length / 3.4), 1.2));

  const wallSegments: Array<[number, number, number, number]> = [
    [-35.5, -64.5, 59, 2.2],
    [35.5, -64.5, 59, 2.2],
    [-35.5, 64.5, 59, 2.2],
    [35.5, 64.5, 59, 2.2],
    [-64.5, -35.5, 2.2, 59],
    [-64.5, 35.5, 2.2, 59],
    [64.5, -35.5, 2.2, 59],
    [64.5, 35.5, 2.2, 59],
  ];
  const wallMat = makeStoneWallMat(59);
  for (const [wx, wz, ww, wd] of wallSegments) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 3.6, wd), wallMat);
    wall.position.set(wx, 1.8, wz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    zg.add(wall);
  }

  // Corner watchtowers at (±64, ±64)
  const towerStoneMat = makePixelMat(ptf.cloneTiled(ptf.getCarvedStone('light'), 4, 3));
  const towerRoofMat = makePixelMat(ptf.cloneTiled(ptf.getRoofShingles('#323d7d'), 4, 2), { roughness: 0.78 });
  for (const sx of [-63.5, 63.5]) {
    for (const sz of [-63.5, 63.5]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 8.2, 8), towerStoneMat);
      tower.position.set(sx, 4.1, sz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      zg.add(tower);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.1, 3.0, 8), towerRoofMat);
      cap.position.set(sx, 9.7, sz);
      cap.castShadow = true;
      zg.add(cap);
    }
  }

  // 9. LEAFY PARK TREES
  const treeCoords: Array<[number, number, number]> = [
    [-20, 12, 1.1],
    [20, 12, 1.15],
    [-24, 34, 1.05],
    [24, 34, 1.1],
    [-16, -42, 1.18],
    [16, -42, 1.15],
    [-46, -12, 1.2],
    [-46, 12, 1.15],
    [46, -12, 1.2],
    [46, 12, 1.15],
    [-54, -26, 1.25],
    [54, -26, 1.2],
    [-54, 28, 1.2],
    [54, 28, 1.25],
    [-22, -52, 1.22],
    [22, -52, 1.18],
    [-22, 54, 1.2],
    [22, 54, 1.2],
    [-52, -52, 1.3],
    [52, -52, 1.3],
    [-52, 52, 1.3],
    [52, 52, 1.3],
  ];
  const manualParkTree =
    envManual.createSharedSpriteTemplate({
      category: 'trees',
      name: 'oak-tree',
      baseHeight: 5.6,
      baseShadowRadius: 1.7,
      shadowOpacity: 0.34,
    }) ??
    envManual.createSharedSpriteTemplate({
      category: 'trees',
      name: 'pine-tree',
      baseHeight: 5.8,
      baseShadowRadius: 1.55,
      shadowOpacity: 0.34,
    });

  if (manualParkTree) {
    for (const [tx, tz, sc] of treeCoords) {
      const treeYaw = ((tx * 0.73 + tz * 0.41) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const built = manualParkTree.spawn(tx, tz, sc, 0, treeYaw);
      zg.add(built.mesh);
      if (built.shadowMesh) zg.add(built.shadowMesh);
      ctx.billboardProps.push(built.mesh);
      if (built.directional) ctx.directionalEnvSprites.push(built.directional);
      ctx.swayingFoliage.push({ mesh: built.mesh, phase: tx * 0.4, amp: 0.014 });
      obstacles.push({ x: tx, z: tz, radius: 0.9 * sc });
    }
  } else {
    const treeGeo = new THREE.PlaneGeometry(4.4, 5.6);
    treeGeo.translate(0, 2.75, 0);
    const treeMat = new THREE.MeshStandardMaterial({
      map: assets.env.pineTree,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    for (const [tx, tz, sc] of treeCoords) {
      const m = new THREE.Mesh(treeGeo, treeMat);
      m.position.set(tx, 0.02, tz);
      m.scale.setScalar(sc);
      m.castShadow = true;
      zg.add(m);
      ctx.billboardProps.push(m);
      ctx.swayingFoliage.push({ mesh: m, phase: tx * 0.4, amp: 0.016 });
      obstacles.push({ x: tx, z: tz, radius: 0.9 * sc });
    }
  }
}

/* ============================================================================
 * REFINED 32-BIT PIXEL-ART 3D TOWN PROP BUILDERS
 * ==========================================================================*/

/**
 * Refined Octagonal Medieval Stone Fountain:
 * - Stepped octagonal masonry plinth & wide hollowed 8-sided carved stone curb with coping lip
 * - Shimmering animated pixel-art cyan-blue water basin slightly below rim
 * - Ornate central carved column + two graduated octagonal bowls + gilded finial
 * - Tastefully scaled `pixelfx` water jet & surface ripples (never oversized or chaotic)
 */
function buildCentralStoneFountain(
  ctx: TownBuildContext,
  stoneLightMat: THREE.MeshStandardMaterial,
  stoneDarkMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
): void {
  const { zg } = ctx;
  const ptf = pixelTextureFactory;
  const g = new THREE.Group();
  g.position.set(0, 0.015, 0);

  const rimBrickMat = makePixelMat(ptf.cloneTiled(ptf.getCarvedStone('light'), 1.8, 0.7), { roughness: 0.84 });
  const plinthMat = makePixelMat(ptf.cloneTiled(ptf.getCarvedStone('dark'), 6, 0.6), { roughness: 0.88 });
  const colBrickMat = makePixelMat(ptf.cloneTiled(ptf.getCarvedStone('light'), 2.4, 1.6), { roughness: 0.82 });

  // 1. Stepped octagonal base plinth
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.68, 3.85, 0.18, 8), plinthMat);
  step1.position.y = 0.09;
  step1.receiveShadow = true;
  step1.castShadow = true;
  g.add(step1);

  // Dark wet inner basin floor
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.12, 3.12, 0.24, 8), stoneDarkMat);
  floor.position.y = 0.26;
  floor.receiveShadow = true;
  g.add(floor);

  // 2. Hollowed octagonal carved stone basin curb (8 crisp beveled brick wall segments + overhanging coping stones)
  const sides = 8;
  const wallR = 3.12;
  const segLen = 2 * wallR * Math.tan(Math.PI / sides) + 0.18;
  const segGeo = new THREE.BoxGeometry(segLen, 0.68, 0.44);
  const capGeo = new THREE.BoxGeometry(segLen + 0.12, 0.14, 0.58);
  const cornerPostGeo = new THREE.BoxGeometry(0.54, 0.84, 0.54);

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const wall = new THREE.Mesh(segGeo, rimBrickMat);
    wall.position.set(Math.sin(a) * wallR, 0.48, Math.cos(a) * wallR);
    wall.rotation.y = a;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    const cap = new THREE.Mesh(capGeo, stoneLightMat);
    cap.position.set(Math.sin(a) * wallR, 0.85, Math.cos(a) * wallR);
    cap.rotation.y = a;
    cap.castShadow = true;
    cap.receiveShadow = true;
    g.add(cap);

    // Carved corner pilasters at each octagon vertex
    const va = (i / sides) * Math.PI * 2;
    const cornerR = wallR / Math.cos(Math.PI / sides);
    const pilaster = new THREE.Mesh(cornerPostGeo, stoneDarkMat);
    pilaster.position.set(Math.sin(va) * cornerR, 0.52, Math.cos(va) * cornerR);
    pilaster.rotation.y = va;
    pilaster.castShadow = true;
    pilaster.receiveShadow = true;
    g.add(pilaster);
  }

  // 3. Shimmering animated pixel-art cyan-blue water surface slightly below the stone rim
  const waterTex = ptf.cloneTiled(ptf.getFountainWater(), 3.2, 3.2);
  const fountainWaterMat = new THREE.MeshBasicMaterial({
    map: waterTex,
    color: '#d9f8ff',
    transparent: true,
    opacity: 0.92,
  });
  ctx.setFountainWaterMat(fountainWaterMat);

  const mainWater = new THREE.Mesh(new THREE.CircleGeometry(3.02, 8), fountainWaterMat);
  mainWater.rotation.x = -Math.PI / 2;
  mainWater.rotation.z = Math.PI / 8;
  mainWater.position.y = 0.72;
  g.add(mainWater);

  // 4. Ornate central carved stone column & two graduated octagonal water bowls
  const centerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.55, 8), stoneDarkMat);
  centerPlinth.position.y = 0.62;
  centerPlinth.castShadow = true;
  g.add(centerPlinth);

  const lowerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.68, 1.15, 8), colBrickMat);
  lowerCol.position.y = 1.42;
  lowerCol.castShadow = true;
  g.add(lowerCol);

  // Lower graduated bowl (flared stone body + lip ring + nested water surface)
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 0.74, 0.36, 8), stoneLightMat);
  bowl1.position.y = 2.02;
  bowl1.castShadow = true;
  bowl1.receiveShadow = true;
  g.add(bowl1);

  const bowl1Rim = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.1, 6, 8), stoneDarkMat);
  bowl1Rim.rotation.x = Math.PI / 2;
  bowl1Rim.rotation.z = Math.PI / 8;
  bowl1Rim.position.y = 2.2;
  g.add(bowl1Rim);

  const bowl1Water = new THREE.Mesh(new THREE.CircleGeometry(1.36, 8), fountainWaterMat);
  bowl1Water.rotation.x = -Math.PI / 2;
  bowl1Water.rotation.z = Math.PI / 8;
  bowl1Water.position.y = 2.21;
  g.add(bowl1Water);

  // Upper column + top catchment bowl
  const upperCol = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.72, 8), colBrickMat);
  upperCol.position.y = 2.58;
  upperCol.castShadow = true;
  g.add(upperCol);

  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.38, 0.26, 8), stoneLightMat);
  bowl2.position.y = 2.98;
  bowl2.castShadow = true;
  g.add(bowl2);

  const bowl2Water = new THREE.Mesh(new THREE.CircleGeometry(0.74, 8), fountainWaterMat);
  bowl2Water.rotation.x = -Math.PI / 2;
  bowl2Water.rotation.z = Math.PI / 8;
  bowl2Water.position.y = 3.12;
  g.add(bowl2Water);

  // Sculpted stone & gilded spire finial
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.42, 8), stoneDarkMat);
  spire.position.y = 3.32;
  g.add(spire);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
  finial.position.y = 3.64;
  finial.castShadow = true;
  g.add(finial);

  zg.add(g);

  // Subtle, tastefully scaled `pixelfx` surface ripples + gentle fountain water jet
  ctx.addAmbientPixelFx(zg, 'water/ripples', {
    variant: 'fountain',
    x: 0,
    y: 0.76,
    z: 0,
    worldHeight: 4.2,
    mode: 'ground',
    fps: 12,
    opacity: 0.56,
    bakeOpts: { palette: CLASS_FX_PALETTES.waterSparkle, fps: 12, maxFrames: 16 },
  });
  ctx.addAmbientPixelFx(zg, 'water/fountain', {
    variant: 'town-fountain-jet',
    x: 0,
    y: 2.32,
    z: 0,
    worldHeight: 1.95,
    mode: 'billboard',
    fps: 12,
    opacity: 0.84,
    bakeOpts: {
      palette: CLASS_FX_PALETTES.waterSparkle,
      fps: 12,
      maxFrames: 18,
      cropBottomPx: 26,
    },
  });
}

/**
 * Crisp Medieval Park Bench:
 * - Dark wrought-iron curved side armrests & sturdy legs (`#2c2a32`)
 * - 3 distinct warm oak seat planks (`#7c4f2b`) with wood grain & nail dots
 * - 2 angled backrest slats with subtle shadow spacing
 * - Planted firmly at local `y = 0`, facing `+Z`
 */
function createMedievalWoodenBench(
  oakWarmMat: THREE.MeshStandardMaterial,
  oakDarkMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  // Left & Right wrought-iron curved frames
  for (const sx of [-0.94, 0.94]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.09), ironMat);
    legF.position.set(sx, 0.24, 0.24);
    legF.castShadow = true;
    g.add(legF);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.09), ironMat);
    legB.position.set(sx, 0.25, -0.22);
    legB.castShadow = true;
    g.add(legB);

    // Curved angled backrest iron stanchion
    const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.075), ironMat);
    backPost.position.set(sx, 0.74, -0.3);
    backPost.rotation.x = -0.22;
    backPost.castShadow = true;
    g.add(backPost);

    // Seat cross-rail & lower stretcher
    const seatRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.56), ironMat);
    seatRail.position.set(sx, 0.44, 0.01);
    g.add(seatRail);

    const footF = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.14), ironMat);
    footF.position.set(sx, 0.025, 0.24);
    g.add(footF);

    const footB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.14), ironMat);
    footB.position.set(sx, 0.025, -0.22);
    g.add(footB);

    // Curved side armrest + front scroll support
    const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.065, 0.56), ironMat);
    armTop.position.set(sx, 0.67, 0.01);
    armTop.castShadow = true;
    g.add(armTop);

    const armFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.065), ironMat);
    armFrontPost.position.set(sx, 0.56, 0.24);
    g.add(armFrontPost);
  }

  // Center under-seat iron tie-rod
  const tieRod = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.055, 0.055), ironMat);
  tieRod.position.set(0, 0.36, -0.02);
  g.add(tieRod);

  // 3 Distinct Warm Oak Seat Planks with crisp spacing gaps
  const seatPlankGeo = new THREE.BoxGeometry(2.14, 0.065, 0.145);
  const seatZs = [0.2, 0.01, -0.18];
  seatZs.forEach((sz, idx) => {
    const plank = new THREE.Mesh(seatPlankGeo, idx === 1 ? oakDarkMat : oakWarmMat);
    plank.position.set(0, 0.5, sz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    g.add(plank);
  });

  // 2 Angled Oak Backrest Slats with shadow gap
  const backSlatGeo = new THREE.BoxGeometry(2.14, 0.16, 0.055);
  const back1 = new THREE.Mesh(backSlatGeo, oakWarmMat);
  back1.position.set(0, 0.72, -0.27);
  back1.rotation.x = -0.22;
  back1.castShadow = true;
  back1.receiveShadow = true;
  g.add(back1);

  const back2 = new THREE.Mesh(backSlatGeo, oakDarkMat);
  back2.position.set(0, 0.94, -0.32);
  back2.rotation.x = -0.22;
  back2.castShadow = true;
  back2.receiveShadow = true;
  g.add(back2);

  return g;
}

/** Crisp Medieval Market Stall with oak counter, striped canvas awning, wares & hanging lantern */
function createMarketStallMesh(
  oakWarmMat: THREE.MeshStandardMaterial,
  oakDarkMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  awningHex: string,
): THREE.Group {
  const g = new THREE.Group();
  const ptf = pixelTextureFactory;

  // Main wooden counter + overhanging tabletop
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.94, 1.38), oakWarmMat);
  counter.position.set(0, 0.47, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.12, 1.62), oakDarkMat);
  tabletop.position.set(0, 0.98, 0.02);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  g.add(tabletop);

  // Front vertical trim slats
  for (const sx of [-1.8, -0.9, 0, 0.9, 1.8]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.08), oakDarkMat);
    slat.position.set(sx, 0.46, 0.7);
    g.add(slat);
  }

  // Four sturdy timber corner posts + roof header beams
  for (const px of [-2.02, 2.02]) {
    for (const pz of [-0.64, 0.64]) {
      const h = pz < 0 ? 2.86 : 2.52;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.16), oakDarkMat);
      post.position.set(px, h * 0.5, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  const backBeam = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.14, 0.14), oakDarkMat);
  backBeam.position.set(0, 2.82, -0.64);
  g.add(backBeam);
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.14, 0.14), oakDarkMat);
  frontBeam.position.set(0, 2.48, 0.64);
  g.add(frontBeam);

  // Sloped striped pixel-art canvas awning + front scalloped valance
  const awningMat = makePixelMat(ptf.cloneTiled(ptf.getStripedAwning(awningHex), 2.5, 1), {
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.09, 2.28), awningMat);
  canopy.position.set(0, 2.66, 0.08);
  canopy.rotation.x = 0.24;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);

  const valance = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.34, 0.06), awningMat);
  valance.position.set(0, 2.25, 1.15);
  valance.castShadow = true;
  g.add(valance);

  // Crisp counter display wares (wooden basket of apples, ruby/sapphire flasks, rolled cloth)
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.26, 8), oakWarmMat);
  basket.position.set(-1.3, 1.16, 0.06);
  g.add(basket);
  const appleMat = new THREE.MeshStandardMaterial({ color: '#d43d2c', roughness: 0.55 });
  for (const [ax, az] of [[-1.38, 0.0], [-1.22, 0.12], [-1.28, -0.04], [-1.32, 0.14]]) {
    const a = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), appleMat);
    a.position.set(ax, 1.32, az);
    g.add(a);
  }

  const rubyMat = new THREE.MeshStandardMaterial({
    color: '#eb3d56',
    emissive: new THREE.Color('#801424'),
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const sapphMat = new THREE.MeshStandardMaterial({
    color: '#3aa4f5',
    emissive: new THREE.Color('#144a80'),
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.28, 6), rubyMat);
  f1.position.set(-0.22, 1.18, 0.12);
  g.add(f1);
  const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.28, 6), sapphMat);
  f2.position.set(0.08, 1.18, 0.0);
  g.add(f2);
  const f3 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.24, 6), rubyMat);
  f3.position.set(0.36, 1.16, 0.14);
  g.add(f3);

  // Rolled cloth bolts on right counter
  const clothMat = new THREE.MeshStandardMaterial({ color: '#5c4694', roughness: 0.88 });
  const roll1 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 8), clothMat);
  roll1.rotation.z = Math.PI / 2;
  roll1.position.set(1.32, 1.18, 0.08);
  g.add(roll1);
  const roll2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.72, 8), awningMat);
  roll2.rotation.z = Math.PI / 2;
  roll2.position.set(1.32, 1.4, -0.02);
  g.add(roll2);

  // Hanging warm lantern on right eave
  const chain = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), ironMat);
  chain.position.set(1.88, 2.34, 0.72);
  g.add(chain);
  const glassMat = makePixelMat(ptf.getLanternGlass(), {
    emissive: '#ffb845',
    emissiveIntensity: 0.95,
    roughness: 0.25,
  });
  const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), glassMat);
  lampBox.position.set(1.88, 2.08, 0.72);
  g.add(lampBox);
  const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 4), ironMat);
  lampCap.rotation.y = Math.PI / 4;
  lampCap.position.set(1.88, 2.28, 0.72);
  g.add(lampCap);

  return g;
}

/** Carved Octagonal Stone Flowerbed with lush pixel-art flowering foliage */
function createStoneFlowerbed(
  stoneLightMat: THREE.MeshStandardMaterial,
  stoneDarkMat: THREE.MeshStandardMaterial,
  petalA: string,
  petalB: string,
): THREE.Group {
  const g = new THREE.Group();
  const ptf = pixelTextureFactory;

  const curb = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.02, 0.44, 8), stoneLightMat);
  curb.position.y = 0.22;
  curb.castShadow = true;
  curb.receiveShadow = true;
  g.add(curb);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.14, 6, 8), stoneDarkMat);
  lip.rotation.x = Math.PI / 2;
  lip.rotation.z = Math.PI / 8;
  lip.position.y = 0.44;
  g.add(lip);

  const bushMat = makePixelMat(ptf.cloneTiled(ptf.getFlowerBush(petalA, petalB), 2, 2), { roughness: 0.92 });
  const centerBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 1), bushMat);
  centerBush.scale.set(1.25, 0.68, 1.25);
  centerBush.position.set(0, 0.62, 0);
  centerBush.castShadow = true;
  g.add(centerBush);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), bushMat);
    sub.scale.set(1.1, 0.72, 1.1);
    sub.position.set(Math.cos(a) * 0.85, 0.56, Math.sin(a) * 0.85);
    sub.castShadow = true;
    g.add(sub);
  }
  return g;
}

/** Crisp Textured Wooden Cargo Crate */
function createWoodenCrateMesh(crateMat: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), crateMat);
  box.position.y = 0.46;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  return g;
}

/** Crisp Textured Oak Barrel with Iron Hoops */
function createOakBarrelMesh(
  barrelMat: THREE.MeshStandardMaterial,
  oakDarkMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.98, 10), [
    barrelMat,
    oakDarkMat,
    oakDarkMat,
  ]);
  body.position.y = 0.49;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  for (const hy of [0.24, 0.74]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.025, 6, 10), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  }
  return g;
}

/** Crisp Wooden Wayfinding Signpost */
export function createWoodenSignpostMesh(
  stoneDarkMat: THREE.MeshStandardMaterial,
  oakWarmMat: THREE.MeshStandardMaterial,
  oakDarkMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const footing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.24, 6), stoneDarkMat);
  footing.position.y = 0.12;
  g.add(footing);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.32, 0.18), oakDarkMat);
  post.position.y = 1.16;
  post.castShadow = true;
  g.add(post);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 4), ironMat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 2.4;
  g.add(cap);

  const board1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.08), oakWarmMat);
  board1.position.set(0.22, 1.94, 0.1);
  board1.rotation.y = 0.2;
  board1.castShadow = true;
  g.add(board1);

  const board2 = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.26, 0.08), oakWarmMat);
  board2.position.set(-0.2, 1.54, -0.1);
  board2.rotation.y = -0.28;
  board2.castShadow = true;
  g.add(board2);

  return g;
}

/** Crisp Arched Stone Blacksmith Forge Furnace */
function createForgeFurnaceMesh(
  forgeStoneMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.05, 2.05), forgeStoneMat);
  hearth.position.y = 1.025;
  hearth.castShadow = true;
  hearth.receiveShadow = true;
  g.add(hearth);

  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.96, 1.65, 4), forgeStoneMat);
  chimney.rotation.y = Math.PI / 4;
  chimney.position.set(0, 2.86, -0.15);
  chimney.castShadow = true;
  g.add(chimney);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 1.18), ironMat);
  cap.position.set(0, 3.72, -0.15);
  g.add(cap);

  // Recessed glowing coal firebox mouth facing +Z
  const mouthFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.05, 0.16), ironMat);
  mouthFrame.position.set(0, 0.92, 1.02);
  g.add(mouthFrame);

  const coalMat = new THREE.MeshBasicMaterial({ color: '#ff7a24' });
  const coalBed = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.82, 0.12), coalMat);
  coalBed.position.set(0, 0.88, 1.06);
  g.add(coalBed);

  for (const gx of [-0.36, -0.12, 0.12, 0.36]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.84, 0.06), ironMat);
    bar.position.set(gx, 0.88, 1.12);
    g.add(bar);
  }
  return g;
}

/** Crisp Blacksmith Anvil on Oak Stump */
function createForgeAnvilMesh(
  oakDarkMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.62, 8), oakDarkMat);
  stump.position.y = 0.31;
  stump.castShadow = true;
  g.add(stump);

  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.44), ironMat);
  foot.position.y = 0.7;
  g.add(foot);

  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.3), ironMat);
  waist.position.y = 0.88;
  g.add(waist);

  const topMat = new THREE.MeshStandardMaterial({ color: '#8f9bb0', roughness: 0.3, metalness: 0.82 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.42), topMat);
  table.position.set(-0.06, 1.08, 0);
  table.castShadow = true;
  g.add(table);

  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 6), topMat);
  horn.rotation.z = -Math.PI / 2;
  horn.position.set(0.6, 1.09, 0);
  g.add(horn);

  return g;
}

/** Crisp Blacksmith Quenching Water Trough */
function createQuenchingTroughMesh(
  oakWarmMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.96), oakWarmMat);
  tub.position.y = 0.36;
  tub.castShadow = true;
  tub.receiveShadow = true;
  g.add(tub);

  for (const sx of [-0.6, 0.6]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 1.0), ironMat);
    strap.position.set(sx, 0.37, 0);
    g.add(strap);
  }

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1.66, 0.74),
    new THREE.MeshBasicMaterial({ map: pixelTextureFactory.getFountainWater() }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.73;
  g.add(water);
  return g;
}

/** Crisp Blacksmith Armory Weapon Rack */
function createWeaponRackMesh(
  oakDarkMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-0.82, 0.82]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.48, 0.14), oakDarkMat);
    post.position.set(sx, 0.74, 0);
    post.castShadow = true;
    g.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.58), oakDarkMat);
    foot.position.set(sx, 0.05, 0);
    g.add(foot);
  }
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 0.12), oakDarkMat);
  railTop.position.set(0, 1.38, 0);
  g.add(railTop);
  const railBot = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 0.24), oakDarkMat);
  railBot.position.set(0, 0.28, 0);
  g.add(railBot);

  const steelMat = new THREE.MeshStandardMaterial({ color: '#c4d0e6', roughness: 0.28, metalness: 0.85 });
  for (const sx of [-0.46, -0.08]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.18, 0.04), steelMat);
    blade.position.set(sx, 0.94, 0.08);
    g.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.07), goldMat);
    guard.position.set(sx, 1.54, 0.08);
    g.add(guard);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.06), ironMat);
    grip.position.set(sx, 1.7, 0.08);
    g.add(grip);
  }

  const shield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: '#a82832', roughness: 0.65 }),
  );
  shield.rotation.x = Math.PI / 2 - 0.16;
  shield.position.set(0.46, 0.8, 0.14);
  g.add(shield);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.045, 6, 8), goldMat);
  rim.rotation.x = -0.16;
  rim.position.set(0.46, 0.8, 0.16);
  g.add(rim);

  return g;
}

/** Crisp Guild Quest Notice Board with pitched shingled canopy & parchment scrolls */
function createNoticeBoardMesh(oakDarkMat: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const ptf = pixelTextureFactory;

  for (const sx of [-1.06, 1.06]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.28, 0.18), oakDarkMat);
    post.position.set(sx, 1.14, 0);
    post.castShadow = true;
    g.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.6), oakDarkMat);
    foot.position.set(sx, 0.07, 0);
    g.add(foot);
  }

  const panelMat = makePixelMat(ptf.getNoticeBoardPanel(), { roughness: 0.88 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.28, 0.14), [
    oakDarkMat,
    oakDarkMat,
    oakDarkMat,
    oakDarkMat,
    panelMat,
    panelMat,
  ]);
  board.position.set(0, 1.54, 0);
  board.castShadow = true;
  g.add(board);

  // Protective pitched shingled mini-roof
  const roofMat = makePixelMat(ptf.cloneTiled(ptf.getRoofShingles('#323d7d'), 2, 1), { roughness: 0.78 });
  const slopeF = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.09, 0.56), roofMat);
  slopeF.position.set(0, 2.34, 0.22);
  slopeF.rotation.x = 0.42;
  slopeF.castShadow = true;
  g.add(slopeF);

  const slopeB = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.09, 0.56), roofMat);
  slopeB.position.set(0, 2.34, -0.22);
  slopeB.rotation.x = -0.42;
  slopeB.castShadow = true;
  g.add(slopeB);

  return g;
}

/* ============================================================================
 * CRISP 32-BIT HALF-TIMBERED MEDIEVAL TOWN BUILDINGS WITH PITCHED SHINGLED ROOFS
 * ==========================================================================*/

function addTownHouse(
  ctx: TownBuildContext,
  cfg: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    wallColor: string;
    roofColor: string;
    trimColor: string;
    minimapColor: string;
    label?: string;
    frontFacing: 'north' | 'south' | 'east' | 'west';
    hasChimney?: boolean;
    hasGuildBanners?: boolean;
  },
): void {
  const { assets, zg, boxObstacles, minimapBuildings } = ctx;
  const envManual = assets.envManual;
  const ptf = pixelTextureFactory;

  const group = new THREE.Group();
  group.position.set(cfg.x, 0, cfg.z);

  const baseStoneMat = makePixelMat(
    ptf.cloneTiled(ptf.getCarvedStone('dark'), Math.max(2, Math.round(cfg.w / 2.2)), 0.8),
    { roughness: 0.9 },
  );
  const wallTexX = ptf.cloneTiled(
    ptf.getTimberPlasterWall(cfg.wallColor),
    Math.max(2, Math.round(cfg.w / 3.2)),
    Math.max(1, Math.round(cfg.h / 3.2)),
  );
  const wallTexZ = ptf.cloneTiled(
    ptf.getTimberPlasterWall(cfg.wallColor),
    Math.max(2, Math.round(cfg.d / 3.2)),
    Math.max(1, Math.round(cfg.h / 3.2)),
  );
  const wallMatX = makePixelMat(wallTexX, { roughness: 0.88 });
  const wallMatZ = makePixelMat(wallTexZ, { roughness: 0.88 });
  const timberMat = makePixelMat(ptf.getOakPlank(true), { roughness: 0.88 });
  const roofMat = makePixelMat(
    ptf.cloneTiled(
      ptf.getRoofShingles(cfg.roofColor),
      Math.max(2, Math.round((cfg.w + 1.4) / 2.2)),
      Math.max(2, Math.round((cfg.d + 1.4) / 2.2)),
    ),
    { roughness: 0.78 },
  );
  const trimMat = new THREE.MeshStandardMaterial({ color: cfg.trimColor, roughness: 0.45, metalness: 0.35 });
  const winMat = makePixelMat(ptf.getPanedWindow(), {
    emissive: '#ffbe4d',
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const doorMat = makePixelMat(ptf.getMedievalDoor(), { roughness: 0.85 });

  // 1. Carved Stone Foundation Skirting
  const baseH = 0.5;
  const base = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.48, baseH, cfg.d + 0.48), baseStoneMat);
  base.position.y = baseH * 0.5;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // 2. Half-Timbered Plaster Main Walls
  const body = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), [
    wallMatZ,
    wallMatZ,
    timberMat,
    timberMat,
    wallMatX,
    wallMatX,
  ]);
  body.position.y = baseH + cfg.h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Protruding 3D dark oak corner posts & mid-story horizontal timber cornice
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, cfg.h + 0.08, 0.32), timberMat);
      post.position.set(sx * (cfg.w * 0.5), baseH + cfg.h * 0.5, sz * (cfg.d * 0.5));
      group.add(post);
    }
  }
  const eavesTrim = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.34, 0.22, cfg.d + 0.34), timberMat);
  eavesTrim.position.y = baseH + cfg.h;
  group.add(eavesTrim);

  // 3. True Pitched Shingled Gable Roof with Generous Eaves Overhang (ridge runs along longer axis!)
  const ridgeAlongX = cfg.w >= cfg.d;
  const span = ridgeAlongX ? cfg.d : cfg.w;
  const ridgeLen = ridgeAlongX ? cfg.w : cfg.d;
  const roofPeakH = Math.max(1.8, Math.min(3.2, span * 0.36));
  const overhang = 0.72;
  const halfSpanWithEave = span * 0.5 + overhang;
  const slopeLen = Math.hypot(halfSpanWithEave, roofPeakH);
  const slopeAngle = Math.atan2(roofPeakH, halfSpanWithEave);
  const roofBaseY = baseH + cfg.h;

  // Triangular plaster-and-timber gable end walls
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-span * 0.5, 0);
  gableShape.lineTo(span * 0.5, 0);
  gableShape.lineTo(0, roofPeakH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: ridgeLen, bevelEnabled: false });
  gableGeo.translate(0, 0, -ridgeLen * 0.5);
  const gableMesh = new THREE.Mesh(gableGeo, wallMatX);
  gableMesh.position.y = roofBaseY;
  if (ridgeAlongX) gableMesh.rotation.y = Math.PI / 2;
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  group.add(gableMesh);

  // Two crisp overlapping shingled roof slopes + ridge cap beam
  const roofLengthFull = ridgeLen + overhang * 1.65;
  for (const side of [-1, 1]) {
    const slopeGeo = ridgeAlongX
      ? new THREE.BoxGeometry(roofLengthFull, 0.16, slopeLen)
      : new THREE.BoxGeometry(slopeLen, 0.16, roofLengthFull);
    const slope = new THREE.Mesh(slopeGeo, roofMat);
    const midOut = halfSpanWithEave * 0.5;
    const midY = roofBaseY + roofPeakH * 0.5 + 0.06;
    if (ridgeAlongX) {
      slope.position.set(0, midY, side * midOut);
      slope.rotation.x = side * slopeAngle;
    } else {
      slope.position.set(side * midOut, midY, 0);
      slope.rotation.z = -side * slopeAngle;
    }
    slope.castShadow = true;
    slope.receiveShadow = true;
    group.add(slope);
  }

  const ridgeBeam = new THREE.Mesh(
    ridgeAlongX
      ? new THREE.BoxGeometry(roofLengthFull + 0.18, 0.24, 0.28)
      : new THREE.BoxGeometry(0.28, 0.24, roofLengthFull + 0.18),
    trimMat,
  );
  ridgeBeam.position.y = roofBaseY + roofPeakH + 0.1;
  group.add(ridgeBeam);

  // 4. Crisp Medieval Oak Door + Glowing Shuttered Paned Windows on Front & Side Facades
  const isZFront = cfg.frontFacing === 'north' || cfg.frontFacing === 'south';
  const sign = cfg.frontFacing === 'south' || cfg.frontFacing === 'east' ? 1 : -1;

  if (isZFront) {
    const fz = sign * (cfg.d * 0.5 + 0.05);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.35, 0.12), doorMat);
    door.position.set(0, baseH + 1.18, fz);
    group.add(door);

    for (const wx of [-cfg.w * 0.3, cfg.w * 0.3]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.4, 0.1), winMat);
      win.position.set(wx, baseH + cfg.h * 0.54, fz);
      group.add(win);
    }
    // Side facade windows so 360° camera rotation looks detailed from every angle
    for (const sx of [-1, 1]) {
      const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 1.4), winMat);
      sWin.position.set(sx * (cfg.w * 0.5 + 0.05), baseH + cfg.h * 0.54, 0);
      group.add(sWin);
    }

    if (cfg.hasGuildBanners) {
      const manualBanner = envManual.createSharedSpriteTemplate({
        category: 'props',
        name: 'guild-banner',
        baseHeight: 3.3,
        baseShadowRadius: 0.65,
        shadowOpacity: 0.3,
      });
      if (manualBanner) {
        const bannerFacingYaw = sign > 0 ? 0 : Math.PI;
        for (const bx of [-3.4, 3.4]) {
          const built = manualBanner.spawn(cfg.x + bx, cfg.z + fz + sign * 1.15, 1.0, 0.02, bannerFacingYaw);
          zg.add(built.mesh);
          if (built.shadowMesh) zg.add(built.shadowMesh);
          ctx.billboardProps.push(built.mesh);
          if (built.directional) ctx.directionalEnvSprites.push(built.directional);
        }
      }
    }
  } else {
    const fx = sign * (cfg.w * 0.5 + 0.05);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 1.65), doorMat);
    door.position.set(fx, baseH + 1.18, 0);
    group.add(door);

    for (const wz of [-cfg.d * 0.28, cfg.d * 0.28]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 1.45), winMat);
      win.position.set(fx, baseH + cfg.h * 0.54, wz);
      group.add(win);
    }
    for (const sz of [-1, 1]) {
      const sWin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.35, 0.1), winMat);
      sWin.position.set(0, baseH + cfg.h * 0.54, sz * (cfg.d * 0.5 + 0.05));
      group.add(sWin);
    }
  }

  // 5. Masonry Brick Chimney
  if (cfg.hasChimney) {
    const chimMat = makePixelMat(ptf.cloneTiled(ptf.getCarvedStone('forge'), 1.5, 2.2), { roughness: 0.9 });
    const chim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.8, 1.18), chimMat);
    chim.position.set(cfg.w * 0.3, roofBaseY + roofPeakH * 0.72 + 0.75, -cfg.d * 0.2);
    chim.castShadow = true;
    group.add(chim);

    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.2, 1.38), baseStoneMat);
    chimCap.position.set(cfg.w * 0.3, roofBaseY + roofPeakH * 0.72 + 2.2, -cfg.d * 0.2);
    group.add(chimCap);
  }

  zg.add(group);

  const pad = 0.35;
  boxObstacles.push({
    minX: cfg.x - cfg.w * 0.5 - pad,
    maxX: cfg.x + cfg.w * 0.5 + pad,
    minZ: cfg.z - cfg.d * 0.5 - pad,
    maxZ: cfg.z + cfg.d * 0.5 + pad,
  });
  minimapBuildings.push({
    x: cfg.x,
    z: cfg.z,
    w: cfg.w,
    d: cfg.d,
    color: cfg.minimapColor,
    label: cfg.label,
  });
}
