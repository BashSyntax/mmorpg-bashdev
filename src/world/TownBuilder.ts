import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import { CLASS_FX_PALETTES, type PixelFxBakeOptions, type PixelFxId } from '../vfx/PixelFxManager';
import type {
  DirectionalEnvSprite,
  InstancedEnvBatch,
  InstancedEnvPlacement,
} from './EnvironmentAssetLoader';
import { GAME_MODEL_PATHS, modelLoader } from './ModelLoader';
import { mergeGroupByMaterial } from './GeometryBatcher';
import { pixelTextureFactory } from './PixelTextureFactory';
import { buildAetheriaTownSplatGround, type SplatGroundResult } from './SplatGroundBuilder';
import { TownFountain } from './TownFountain';
import type { BoxObstacle, CircleObstacle, MinimapBuildingRect } from './WorldManager';

/** World coordinates of Aetheria Town's Central Plaza Fountain */
export const TOWN_FOUNTAIN_POS = { x: 0, z: 0 } as const;

/**
 * Computes the canonical world facing yaw (`Math.atan2(dx, dz)`) from an NPC's position
 * directly inward toward the Central Fountain `(0, 0)`, matching `Entity.ts` / `Player.ts`.
 */
export function computeFacingTowardFountain(npcX: number, npcZ: number): number {
  return Math.atan2(TOWN_FOUNTAIN_POS.x - npcX, TOWN_FOUNTAIN_POS.z - npcZ);
}

/**
 * Canonical default Town facing yaws for the 3 Aetheria Town NPCs so EVERY NPC faces
 * directly inward toward the Central Fountain `(0, 0)` (never facing buildings or turning
 * their backs to the plaza):
 * - Merchant Elara `(-26, -18)` -> SE toward `(0, 0)`
 * - Blacksmith Doran `(+26, -18)` -> SW toward `(0, 0)`
 * - Elder Kael `(0, +24)` -> N (`Math.PI`) directly toward `(0, 0)`
 */
export const TOWN_NPC_DEFAULT_FACING = {
  merchant: computeFacingTowardFountain(-26, -18),
  blacksmith: computeFacingTowardFountain(26, -18),
  quest: computeFacingTowardFountain(0, 24),
} as const;

export interface TownBuildContext {
  assets: GameAssets;
  zg: THREE.Group;
  obstacles: CircleObstacle[];
  boxObstacles: BoxObstacle[];
  minimapBuildings: MinimapBuildingRect[];
  billboardProps: THREE.Mesh[];
  instancedBillboards: InstancedEnvBatch[];
  directionalEnvSprites: DirectionalEnvSprite[];
  swayingFoliage: Array<{ mesh: THREE.Mesh; phase: number; amp: number }>;
  lanterns: Array<{
    glassMat?: THREE.MeshStandardMaterial;
    light: THREE.PointLight;
    phase: number;
    alwaysWarm?: boolean;
  }>;
  setTownFountain: (fountain: TownFountain) => void;
  setArcaneRingMat: (mat: THREE.MeshBasicMaterial) => void;
  setGroundSplat?: (splat: SplatGroundResult) => void;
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

  // 1 & 2. Seamless Splatmap-Blended Town Terrain (190×190):
  // Smoothly blends sunlit grass, mossy road shoulders, worn dirt trails, and calm limestone
  // cobblestone avenues & district courtyards with soft organic noise transitions (zero hard seams).
  const townSplat = buildAetheriaTownSplatGround(assets);
  zg.add(townSplat.mesh);
  ctx.setGroundSplat?.(townSplat);

  // Shared 32-bit pixel-art Town materials
  const carvedStoneLightMat = makePixelMat(ptf.getCarvedStone('light'), { roughness: 0.84, metalness: 0.05 });
  const carvedStoneDarkMat = makePixelMat(ptf.getCarvedStone('dark'), { roughness: 0.88, metalness: 0.05 });
  const oakWarmMat = makePixelMat(ptf.getOakPlank(false), { roughness: 0.82, metalness: 0.03 });
  const oakDarkMat = makePixelMat(ptf.getOakPlank(true), { roughness: 0.86, metalness: 0.03 });
  const wroughtIronMat = makePixelMat(ptf.getWroughtIron(), { roughness: 0.42, metalness: 0.65 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.35, metalness: 0.72 });

  // 3. PURPOSEFUL CIRCULAR FLAGSTONE PLAZA (r = 8.2m) + WORN PALE-STONE CURB
  // Concentric weathered sandstone flagstone masonry around the fountain, surrounded by lush Town Green grass.
  const concentricTex = createConcentricPlazaTrimTexture();
  const concentricMat = new THREE.MeshStandardMaterial({
    map: concentricTex,
    roughness: 0.9,
    metalness: 0.02,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  concentricMat.userData.ownedTextures = [concentricTex];
  const plazaDisc = new THREE.Mesh(new THREE.CircleGeometry(8.25, 64), concentricMat);
  plazaDisc.rotation.x = -Math.PI / 2;
  plazaDisc.position.y = 0.024;
  plazaDisc.receiveShadow = true;
  plazaDisc.renderOrder = 3;
  zg.add(plazaDisc);

  // Subtle worn pale-stone circular curb broken cleanly into 4 quadrant arcs for N/S/E/W walkways
  const curbMat = new THREE.MeshStandardMaterial({
    color: '#dcd2c0',
    roughness: 0.88,
    metalness: 0.02,
  });
  const curbGap = 0.22; // clean 3.5m opening at each cardinal walkway (N, S, E, W)
  const quadrantArcLen = Math.PI * 0.5 - curbGap * 2;
  const curbArcGeo = new THREE.TorusGeometry(8.25, 0.13, 6, 18, quadrantArcLen);
  const curbsGroup = new THREE.Group();
  for (let q = 0; q < 4; q++) {
    const arc = new THREE.Mesh(curbArcGeo, curbMat);
    arc.rotation.x = Math.PI / 2;
    arc.rotation.z = q * (Math.PI * 0.5) + curbGap;
    arc.position.set(0, 0.045, 0);
    arc.receiveShadow = true;
    arc.castShadow = true;
    curbsGroup.add(arc);
  }
  zg.add(mergeGroupByMaterial(curbsGroup, 'PlazaCurbsMerged'));

  // Soft dappled morning tree-leaf canopy shadows resting naturally on the green meadow & plaza verge
  const canopyShadowTex = createDappledCanopyShadowTexture();
  const canopyShadowMat = new THREE.MeshBasicMaterial({
    map: canopyShadowTex,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  canopyShadowMat.userData.ownedTextures = [canopyShadowTex];
  const canopySpots: ReadonlyArray<[number, number, number]> = [
    [-12.5, -10.5, 0.3],
    [12.5, -10.5, 1.5],
    [-12.0, 12.0, 2.6],
    [12.0, 12.0, 4.0],
  ];
  for (const [cx, cz, rot] of canopySpots) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 11.0), canopyShadowMat);
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = rot;
    decal.position.set(cx, 0.022, cz);
    decal.renderOrder = 2;
    zg.add(decal);
  }

  // Subtle static fallen white & pastel-pink petals resting softly on the circular plaza
  const fallenPetals = createStaticFallenPetals();
  zg.add(fallenPetals);

  // ============================================================================
  // HERO CENTERPIECE: SCULPTED 3D HD-2D MEDIEVAL PLAZA FOUNTAIN AT (0, 0)
  // ============================================================================
  const townFountain = new TownFountain();
  zg.add(townFountain.group);
  zg.add(envManual.createGroundShadow(0, 0, 4.15, 0.3, 0.014));
  ctx.setTownFountain(townFountain);
  obstacles.push({ x: 0, z: 0, radius: 3.55 });

  // ============================================================================
  // 6 MEDIEVAL WROUGHT-IRON & OAK PARK BENCHES NEATLY RINGING THE 8.2m CIRCULAR PLAZA
  // ============================================================================
  const benchAngles = [
    Math.PI * 0.14,
    Math.PI * 0.86,
    Math.PI * 1.12,
    Math.PI * 1.38,
    Math.PI * 1.62,
    Math.PI * 1.88,
  ];
  const benchesGroup = new THREE.Group();
  benchAngles.forEach((ang) => {
    const bx = Math.cos(ang) * 7.1;
    const bz = Math.sin(ang) * 7.1;
    const facingInwardYaw = Math.atan2(-Math.cos(ang), -Math.sin(ang));
    const bench = createMedievalWoodenBench(oakWarmMat, oakDarkMat, wroughtIronMat);
    bench.position.set(bx, 0.015, bz);
    bench.rotation.y = facingInwardYaw;
    benchesGroup.add(bench);
    zg.add(envManual.createGroundShadow(bx, bz, 1.1, 0.28, 0.015));
    obstacles.push({ x: bx, z: bz, radius: 0.85 });
  });
  zg.add(mergeGroupByMaterial(benchesGroup, 'PlazaBenchesMerged'));

  // ============================================================================
  // 4 CARVED STONE PLANTER FLOWERBEDS NESTLED IN THE LIVING GRASS OUTSIDE THE CURB
  // ============================================================================
  const flowerPalettes: ReadonlyArray<[string, string]> = [
    ['#f5bfd0', '#fff6e4'],
    ['#fff4d8', '#f6c8d6'],
    ['#f4d8e6', '#fff9ec'],
    ['#f7d0bc', '#fff4dc'],
  ];
  const flowerAngles = [Math.PI * 0.26, Math.PI * 0.74, Math.PI * 1.25, Math.PI * 1.75];
  const plantersGroup = new THREE.Group();
  flowerAngles.forEach((ang, idx) => {
    const fx = Math.cos(ang) * 10.6;
    const fz = Math.sin(ang) * 10.6;
    const [pA, pB] = flowerPalettes[idx % flowerPalettes.length];
    const planter = createStoneFlowerbed(carvedStoneLightMat, carvedStoneDarkMat, pA, pB);
    planter.position.set(fx, 0.015, fz);
    planter.rotation.y = ang;
    plantersGroup.add(planter);
    zg.add(envManual.createGroundShadow(fx, fz, 2.3, 0.28, 0.014));
    obstacles.push({ x: fx, z: fz, radius: 1.95 });
  });
  zg.add(mergeGroupByMaterial(plantersGroup, 'PlazaPlantersMerged'));

  // Crisp 3D Wooden Wayfinding Signpost right on the circular plaza rim
  const plazaSign = createWoodenSignpostMesh(carvedStoneDarkMat, oakWarmMat, oakDarkMat, wroughtIronMat);
  plazaSign.position.set(5.4, 0.015, 5.4);
  plazaSign.rotation.y = -Math.PI * 0.25;
  zg.add(plazaSign);
  zg.add(envManual.createGroundShadow(5.4, 5.4, 0.55, 0.25, 0.015));
  obstacles.push({ x: 5.4, z: 5.4, radius: 0.45 });

  // Warm Wrought-Iron Streetlamps framing the Grand Plaza & Main Avenues (batched into ~3 draw calls)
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
  const lampGlassTex = ptf.getLanternGlass();
  const lampGlassMat = new THREE.MeshStandardMaterial({
    map: lampGlassTex,
    color: new THREE.Color('#ffd97a'),
    emissive: new THREE.Color('#ffaa36'),
    emissiveMap: lampGlassTex,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  const lampsGroup = new THREE.Group();
  const lampPedGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.3, 6);
  const lampPostGeo = new THREE.CylinderGeometry(0.065, 0.1, 2.7, 6);
  const lampCollarGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.12, 6);
  const lampFinialGeo = new THREE.ConeGeometry(0.1, 0.22, 6);
  const lampArmGeo = new THREE.BoxGeometry(0.62, 0.07, 0.07);
  const lampBraceGeo = new THREE.BoxGeometry(0.46, 0.05, 0.05);
  const lampHookGeo = new THREE.BoxGeometry(0.04, 0.16, 0.04);
  const lampHoodGeo = new THREE.ConeGeometry(0.24, 0.18, 4);
  const lampBoxGeo = new THREE.BoxGeometry(0.28, 0.36, 0.28);
  const lampBotGeo = new THREE.ConeGeometry(0.18, 0.12, 4);
  lampCoords.forEach(([lx, lz], i) => {
    const inward = lx < 0 ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(lx, 0.015, lz);
    g.rotation.y = inward > 0 ? 0 : Math.PI;

    const ped = new THREE.Mesh(lampPedGeo, carvedStoneDarkMat);
    ped.position.y = 0.15;
    ped.castShadow = true;
    g.add(ped);

    const post = new THREE.Mesh(lampPostGeo, wroughtIronMat);
    post.position.y = 1.62;
    post.castShadow = true;
    g.add(post);

    const collar = new THREE.Mesh(lampCollarGeo, wroughtIronMat);
    collar.position.y = 1.18;
    g.add(collar);

    const finial = new THREE.Mesh(lampFinialGeo, wroughtIronMat);
    finial.position.y = 3.06;
    g.add(finial);

    const arm = new THREE.Mesh(lampArmGeo, wroughtIronMat);
    arm.position.set(0.32, 2.86, 0);
    arm.castShadow = true;
    g.add(arm);

    const brace = new THREE.Mesh(lampBraceGeo, wroughtIronMat);
    brace.position.set(0.2, 2.66, 0);
    brace.rotation.z = 0.68;
    g.add(brace);

    const hook = new THREE.Mesh(lampHookGeo, wroughtIronMat);
    hook.position.set(0.56, 2.78, 0);
    g.add(hook);

    const hood = new THREE.Mesh(lampHoodGeo, wroughtIronMat);
    hood.rotation.y = Math.PI / 4;
    hood.position.set(0.56, 2.64, 0);
    g.add(hood);

    const lanternBox = new THREE.Mesh(lampBoxGeo, lampGlassMat);
    lanternBox.position.set(0.56, 2.38, 0);
    g.add(lanternBox);

    const bottomCap = new THREE.Mesh(lampBotGeo, wroughtIronMat);
    bottomCap.rotation.y = Math.PI / 4;
    bottomCap.rotation.x = Math.PI;
    bottomCap.position.set(0.56, 2.14, 0);
    g.add(bottomCap);

    lampsGroup.add(g);
    zg.add(envManual.createGroundShadow(lx, lz, 0.5, 0.24, 0.015));

    // Only attach active PointLights on 2 key plaza lamps (scaled to 0 on Low in WorldManager)
    if (i < 2) {
      const light = new THREE.PointLight('#ffb854', 1.6, 14, 1.5);
      light.position.set(lx + inward * 0.56, 2.38, lz);
      zg.add(light);
      ctx.lanterns.push({
        glassMat: i === 0 ? lampGlassMat : undefined,
        light,
        phase: i * 2.1 + 0.5,
        alwaysWarm: true,
      });
    }
    obstacles.push({ x: lx, z: lz, radius: 0.38 });
  });
  zg.add(mergeGroupByMaterial(lampsGroup, 'TownStreetlampsMerged'));

  // ============================================================================
  // 4. NORTH-WEST MARKET SQUARE — MERCHANT ELARA AT (-26, 0.08, -18)
  // ============================================================================
  const stallsGroup = new THREE.Group();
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
    stallsGroup.add(stall);
    boxObstacles.push({ minX: sx - 2.4, maxX: sx + 2.4, minZ: sz - 1.3, maxZ: sz + 1.3 });
    if (label) {
      minimapBuildings.push({ x: sx, z: sz, w: 6.5, d: 3.4, color: '#39a37d', label });
    }
  };
  placeMarketStall(-26, -26.5, 0, '#c43638', 'Market');
  placeMarketStall(-34.2, -21.5, Math.PI * 0.35, '#258264');
  placeMarketStall(-17.8, -24.5, -Math.PI * 0.22, '#cf8824');
  zg.add(mergeGroupByMaterial(stallsGroup, 'TownMarketStallsMerged'));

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

  // 8B. MODULAR BLENDER GLB STONE-AND-IRON TOWN FENCES framing the 4 Plaza Park Quadrants
  const addTownFenceRow = (
    centerX: number,
    centerZ: number,
    segments: number,
    rotY: number,
  ): void => {
    const step = 2.6; // Matches 2.94m fence-town.glb with interlocking stone corner pillars
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    for (let i = 0; i < segments; i++) {
      const localX = (i - (segments - 1) * 0.5) * step;
      const fx = centerX + localX * cosR;
      const fz = centerZ - localX * sinR;
      zg.add(modelLoader.spawn(GAME_MODEL_PATHS.fenceTown, { x: fx, y: 0, z: fz, rotY }));
    }
    const totalLen = segments * step + 0.34;
    const isZAxis = Math.abs(Math.sin(rotY)) > 0.7;
    const hw = (isZAxis ? 0.44 : totalLen) * 0.5;
    const hd = (isZAxis ? totalLen : 0.44) * 0.5;
    boxObstacles.push({
      minX: centerX - hw,
      maxX: centerX + hw,
      minZ: centerZ - hd,
      maxZ: centerZ + hd,
    });
  };

  // Ornamental stone-and-iron fences bordering the North & South park lawns beside the Grand Boulevard
  addTownFenceRow(-17.5, -36.5, 4, 0);
  addTownFenceRow(17.5, -36.5, 4, 0);
  addTownFenceRow(-21.5, 36.5, 4, 0);
  addTownFenceRow(21.5, 36.5, 4, 0);
  addTownFenceRow(-42.5, -9.5, 3, Math.PI / 2);
  addTownFenceRow(-42.5, 9.5, 3, Math.PI / 2);
  addTownFenceRow(42.5, -9.5, 3, Math.PI / 2);
  addTownFenceRow(42.5, 9.5, 3, Math.PI / 2);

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
    if (!manualParkTree.is8Dir) {
      const placements: InstancedEnvPlacement[] = [];
      for (const [tx, tz, sc] of treeCoords) {
        placements.push({ x: tx, y: 0, z: tz, scale: sc, phase: tx * 0.4, swayAmp: 0.014 });
        obstacles.push({ x: tx, z: tz, radius: 0.9 * sc });
      }
      const batch = manualParkTree.spawnInstancedBatch(placements);
      if (batch) {
        zg.add(batch.spriteMesh);
        if (batch.shadowMesh) zg.add(batch.shadowMesh);
        ctx.instancedBillboards.push(batch);
      }
    } else {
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

/**
 * Generates a crisp 1024×1024 concentric weathered warm-cream & pale-tan sandstone flagstone
 * masonry disc texture for the 8.2m circular fountain plaza (soft warm-taupe joints).
 */
function createConcentricPlazaTrimTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Base warm-cream sandstone fill inside circular plaza
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 496, 0, Math.PI * 2);
  ctx.fillStyle = '#e7dcc8';
  ctx.fill();
  ctx.clip();

  // Draw concentric courses of individual weathered sandstone blocks with subtle tonal variation
  const stoneTones = ['#ece3d1', '#e4d8c2', '#ded1b9', '#eadfcd', '#e1d4bd'];
  const ringRadii = [190, 250, 312, 374, 436, 496];
  for (let rIdx = 0; rIdx < ringRadii.length; rIdx++) {
    const rOuter = ringRadii[rIdx];
    const rInner = rIdx === 0 ? 130 : ringRadii[rIdx - 1];
    const segCount = Math.round((rOuter * 2 * Math.PI) / 64);
    const angleOffset = (rIdx % 2) * (Math.PI / segCount);

    for (let s = 0; s < segCount; s++) {
      const a0 = angleOffset + (s / segCount) * Math.PI * 2;
      const a1 = angleOffset + ((s + 1) / segCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, a0, a1);
      ctx.arc(cx, cy, rInner, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = stoneTones[(rIdx * 7 + s * 3) % stoneTones.length];
      ctx.fill();
      ctx.strokeStyle = 'rgba(176, 158, 132, 0.58)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  // Subtle worn outer border band
  ctx.beginPath();
  ctx.arc(cx, cy, 486, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(196, 178, 148, 0.65)';
  ctx.lineWidth = 18;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates a soft-edged dappled morning tree-leaf canopy shadow texture for plaza corners.
 */
function createDappledCanopyShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const blobs: ReadonlyArray<[number, number, number]> = [
    [68, 72, 42],
    [118, 62, 36],
    [156, 98, 38],
    [94, 128, 44],
    [144, 152, 34],
    [54, 134, 30],
    [182, 68, 28],
    [112, 178, 32],
    [168, 184, 26],
    [76, 182, 24],
  ];
  for (const [bx, by, br] of blobs) {
    const grad = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br);
    grad.addColorStop(0, 'rgba(38, 48, 36, 0.62)');
    grad.addColorStop(0.55, 'rgba(42, 54, 40, 0.28)');
    grad.addColorStop(1, 'rgba(42, 54, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Scatters subtle static white & pastel-pink flower petals resting softly on the ivory plaza slabs.
 */
function createStaticFallenPetals(): THREE.InstancedMesh {
  const count = 42;
  const geo = new THREE.PlaneGeometry(0.14, 0.09);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.renderOrder = 4;

  const palette = [
    new THREE.Color('#fbd6e2'),
    new THREE.Color('#fff7ec'),
    new THREE.Color('#f7c4d4'),
    new THREE.Color('#fef0dc'),
  ];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const angle = (i * 2.399963) % (Math.PI * 2);
    const radius = 4.6 + ((i * 7.13) % 11.2);
    dummy.position.set(Math.cos(angle) * radius, 0.029, Math.sin(angle) * radius);
    dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
    const sc = 0.75 + ((i * 13) % 10) * 0.05;
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, palette[i % palette.length]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}
