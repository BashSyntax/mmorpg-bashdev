import * as THREE from 'three';
import type { GameAssets, PBRPixelTileset } from '../assets/PixelArtGenerator';
import type { DirectionalEnvSprite } from './EnvironmentAssetLoader';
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

/**
 * Builds the Grand MMORPG Aetheria Town (0, 0) Safe Zone (`130 × 130` units):
 * - Central Grand Plaza (Alun-Alun) with 3-tier stone fountain, splash particles, benches, flowerbeds & streetlamps
 * - NW Market Square (`-26, -18`) for Merchant Elara (open-front stalls, crates, barrels, lanterns)
 * - NE Blacksmith Quarter (`+26, -18`) for Blacksmith Doran (smithy pavilion, furnace, rising embers, anvil, weapon racks)
 * - South-Central Guild Hall Courtyard (`0, +24`) for Elder Kael (grand Adventurer's Guild Hall, steps, banners, notice board)
 * - Cozy peripheral houses, Sanctuary Tavern/Inn, park trees, stone walls & 4 grand gateways.
 */
export function buildGrandAetheriaTown(ctx: TownBuildContext): void {
  const { assets, zg, obstacles, boxObstacles, minimapBuildings } = ctx;
  const envManual = assets.envManual;

  // Helper: prefer manual seamless ground tile when present, else procedural PBR tileset
  const makeCobbleForSize = (w: number, d: number, tintHex?: string): THREE.MeshStandardMaterial =>
    envManual.createTiledMaterial('ground', 'town-cobble', w / 3.8, d / 3.8, {
      tintHex,
      roughness: 0.86,
      metalness: 0.04,
    }) ?? makeTilesetMaterial(assets.env.cobbleTileset, 0.1, 0.86, 0.05, tintHex);

  // 1. Expansive Sunlit Meadow Ground (190×190 so horizon is lush beyond 130×130 walls)
  const grassMat =
    envManual.createTiledMaterial('ground', 'meadow-grass', 48, 48, {
      roughness: 0.94,
      metalness: 0.02,
    }) ?? makeTilesetMaterial(assets.env.grassTileset, 0.06, 0.94, 0.02);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  zg.add(ground);

  // 2. Grand Cobblestone Roads & Open District Courtyards
  const stoneMat =
    envManual.createTiledMaterial('buildings', 'stone-wall', 2, 2, {
      roughness: 0.84,
      metalness: 0.06,
    }) ?? makeTilesetMaterial(assets.env.pillarTileset, 0.11, 0.84, 0.08);
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6e4424', roughness: 0.88 });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#462916', roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e6b85c', roughness: 0.35, metalness: 0.65 });

  // Main N-S Avenue (splits gracefully around South-Central Guild Hall at z = 34)
  const roadNorth = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.06, 78), makeCobbleForSize(7.6, 78));
  roadNorth.position.set(0, 0.03, -24);
  roadNorth.receiveShadow = true;
  zg.add(roadNorth);

  const roadSouthGate = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.06, 22),
    makeCobbleForSize(7.6, 22),
  );
  roadSouthGate.position.set(0, 0.03, 52);
  roadSouthGate.receiveShadow = true;
  zg.add(roadSouthGate);

  // Courtyard bypass walkways around Guild Hall connecting plaza -> South Gate
  const bypassCobbleMat = makeCobbleForSize(4.4, 30);
  for (const sx of [-11.5, 11.5]) {
    const bypass = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 30), bypassCobbleMat);
    bypass.position.set(sx, 0.03, 33);
    bypass.receiveShadow = true;
    zg.add(bypass);
  }
  const guildLinkSouth = new THREE.Mesh(
    new THREE.BoxGeometry(27.4, 0.06, 4.4),
    makeCobbleForSize(27.4, 4.4),
  );
  guildLinkSouth.position.set(0, 0.03, 45.5);
  guildLinkSouth.receiveShadow = true;
  zg.add(guildLinkSouth);

  // Main E-W Avenue
  const roadEW = new THREE.Mesh(new THREE.BoxGeometry(126, 0.06, 7.6), makeCobbleForSize(126, 7.6));
  roadEW.position.set(0, 0.03, 0);
  roadEW.receiveShadow = true;
  zg.add(roadEW);

  // Diagonal Cobblestone Promenades linking Central Plaza to NW Market Square & NE Blacksmith Quarter
  const diagCobbleMat = makeCobbleForSize(5.2, 34);
  const diagNW = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.055, 34), diagCobbleMat);
  diagNW.position.set(-14, 0.028, -10);
  diagNW.rotation.y = Math.atan2(-26, -18);
  diagNW.receiveShadow = true;
  zg.add(diagNW);

  const diagNE = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.055, 34), diagCobbleMat);
  diagNE.position.set(14, 0.028, -10);
  diagNE.rotation.y = Math.atan2(26, -18);
  diagNE.receiveShadow = true;
  zg.add(diagNE);

  // District Paved Courtyards
  const marketPlaza = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 12.2, 0.07, 20),
    makeCobbleForSize(23, 23, '#f6e7cc'),
  );
  marketPlaza.position.set(-26, 0.035, -20);
  marketPlaza.receiveShadow = true;
  zg.add(marketPlaza);

  const forgePlaza = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 12.2, 0.07, 20),
    makeCobbleForSize(23, 23),
  );
  forgePlaza.position.set(26, 0.035, -20);
  forgePlaza.receiveShadow = true;
  zg.add(forgePlaza);

  const guildPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.07, 16),
    makeCobbleForSize(22, 16, '#f6e7cc'),
  );
  guildPlaza.position.set(0, 0.035, 22);
  guildPlaza.receiveShadow = true;
  zg.add(guildPlaza);

  // 3. CENTRAL GRAND PLAZA (ALUN-ALUN — 0, 0)
  const grandPlaza = new THREE.Mesh(
    new THREE.CylinderGeometry(16.8, 17.6, 0.09, 32),
    makeCobbleForSize(34, 34, '#f6e7cc'),
  );
  grandPlaza.position.set(0, 0.048, 0);
  grandPlaza.receiveShadow = true;
  zg.add(grandPlaza);

  const arcaneRingMat = new THREE.MeshBasicMaterial({
    map: assets.vfx.arcaneCircle,
    color: '#ffe082',
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  ctx.setArcaneRingMat(arcaneRingMat);
  const plazaRing = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 17.2), arcaneRingMat);
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.y = 0.1;
  zg.add(plazaRing);

  // Grand 3-Tier Stone Fountain at (0, 0) — 3D architectural centerpiece wrapped with stone-wall pixel texture
  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.55, 0.68, 16), stoneMat);
  basinOuter.position.set(0, 0.36, 0);
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  zg.add(basinOuter);

  const fountainWaterMat = new THREE.MeshBasicMaterial({
    color: '#5cdfff',
    transparent: true,
    opacity: 0.86,
  });
  ctx.setFountainWaterMat(fountainWaterMat);
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(2.82, 20), fountainWaterMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.set(0, 0.72, 0);
  zg.add(waterDisc);

  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.5, 12), stoneMat);
  tier1.position.set(0, 1.15, 0);
  tier1.castShadow = true;
  zg.add(tier1);

  const midBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.85, 0.38, 14), stoneMat);
  midBowl.position.set(0, 1.95, 0);
  midBowl.castShadow = true;
  zg.add(midBowl);

  const midWater = new THREE.Mesh(new THREE.CircleGeometry(1.25, 16), fountainWaterMat);
  midWater.rotation.x = -Math.PI / 2;
  midWater.position.set(0, 2.15, 0);
  zg.add(midWater);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.25, 10), stoneMat);
  tier2.position.set(0, 2.75, 0);
  tier2.castShadow = true;
  zg.add(tier2);

  const crestOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), goldMat);
  crestOrb.position.set(0, 3.65, 0);
  crestOrb.castShadow = true;
  zg.add(crestOrb);

  obstacles.push({ x: 0, z: 0, radius: 3.45 });

  // Fountain Splash Droplets (animated points)
  const splashCount = 34;
  const splashPos = new Float32Array(splashCount * 3);
  const splashBase = new Float32Array(splashCount * 3);
  for (let i = 0; i < splashCount; i++) {
    const ang = (i / splashCount) * Math.PI * 2;
    const rad = 0.4 + Math.random() * 1.9;
    splashBase[i * 3] = Math.cos(ang) * rad;
    splashBase[i * 3 + 1] = 0.85 + Math.random() * 2.2;
    splashBase[i * 3 + 2] = Math.sin(ang) * rad;
    splashPos[i * 3] = splashBase[i * 3];
    splashPos[i * 3 + 1] = splashBase[i * 3 + 1];
    splashPos[i * 3 + 2] = splashBase[i * 3 + 2];
  }
  const splashGeo = new THREE.BufferGeometry();
  splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
  const splashPts = new THREE.Points(
    splashGeo,
    new THREE.PointsMaterial({
      color: '#b8f4ff',
      size: 0.22,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  zg.add(splashPts);
  ctx.addAnimatedParticles(splashPts, splashBase, 'splash');

  // 8 Wooden/Stone Idling Benches & 4 Lush Flowerbeds around the Grand Plaza
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3b8c47', roughness: 0.9 });
  const flowerColors = ['#ff6b8b', '#ffd859', '#7ad8ff', '#ff9f6b'];
  const benchTemplate = envManual.createSharedSpriteTemplate({
    category: 'props',
    name: 'wooden-bench',
    baseHeight: 1.5,
    baseShadowRadius: 0.9,
    shadowOpacity: 0.32,
  });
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
    if (benchTemplate) {
      // Face inward toward the central plaza fountain (0, 0)
      const facingInwardYaw = Math.atan2(-Math.cos(ang), -Math.sin(ang));
      const built = benchTemplate.spawn(bx, bz, 1.0, 0.09, facingInwardYaw);
      zg.add(built.mesh);
      if (built.shadowMesh) zg.add(built.shadowMesh);
      ctx.billboardProps.push(built.mesh);
      if (built.directional) ctx.directionalEnvSprites.push(built.directional);
    } else {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 0.58), woodMat);
      seat.position.set(bx, 0.34, bz);
      seat.rotation.y = -ang + Math.PI / 2;
      seat.castShadow = true;
      seat.receiveShadow = true;
      zg.add(seat);

      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.14), timberMat);
      back.position.set(bx + Math.cos(ang) * 0.24, 0.65, bz + Math.sin(ang) * 0.24);
      back.rotation.y = -ang + Math.PI / 2;
      back.castShadow = true;
      zg.add(back);
    }
    obstacles.push({ x: bx, z: bz, radius: 0.75 });
  });

  const flowerbedTemplate = envManual.createSharedSpriteTemplate({
    category: 'plants',
    name: 'flowerbed',
    baseHeight: 2.1,
    baseShadowRadius: 1.75,
    shadowOpacity: 0.3,
  });
  const flowerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  flowerAngles.forEach((ang, idx) => {
    const fx = Math.cos(ang) * 13.4;
    const fz = Math.sin(ang) * 13.4;
    if (flowerbedTemplate) {
      const facingYaw = Math.atan2(-Math.cos(ang), -Math.sin(ang));
      const built = flowerbedTemplate.spawn(fx, fz, 1.0, 0.09, facingYaw);
      zg.add(built.mesh);
      if (built.shadowMesh) zg.add(built.shadowMesh);
      ctx.billboardProps.push(built.mesh);
      if (built.directional) ctx.directionalEnvSprites.push(built.directional);
    } else {
      const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.05, 0.38, 8), stoneMat);
      bed.position.set(fx, 0.19, fz);
      bed.receiveShadow = true;
      zg.add(bed);
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.72, 0.24, 8), leafMat);
      bush.position.set(fx, 0.44, fz);
      zg.add(bush);
      const petals = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.4, 0.16, 8),
        new THREE.MeshBasicMaterial({ color: flowerColors[idx % flowerColors.length] }),
      );
      petals.position.set(fx, 0.58, fz);
      zg.add(petals);
    }
    obstacles.push({ x: fx, z: fz, radius: 1.95 });
  });

  // Directional Wooden Signpost near Grand Plaza edge (faces SW toward main plaza & south terrace)
  const manualSign = envManual.createBillboardSprite({
    category: 'props',
    name: 'signpost',
    x: 6.2,
    z: 6.2,
    worldHeight: 2.35,
    worldFacingYaw: -Math.PI * 0.25,
    yOffset: 0.09,
    shadowRadius: 0.65,
    shadowOpacity: 0.32,
  });
  if (manualSign) {
    zg.add(manualSign.mesh);
    if (manualSign.shadowMesh) zg.add(manualSign.shadowMesh);
    ctx.billboardProps.push(manualSign.mesh);
    if (manualSign.directional) ctx.directionalEnvSprites.push(manualSign.directional);
  } else {
    const signGeo = new THREE.PlaneGeometry(1.95, 2.35);
    signGeo.translate(0, 1.15, 0);
    const signMesh = new THREE.Mesh(
      signGeo,
      new THREE.MeshStandardMaterial({
        map: assets.env.woodenSignpost,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.9,
      }),
    );
    signMesh.position.set(6.2, 0.05, 6.2);
    signMesh.castShadow = true;
    zg.add(signMesh);
    ctx.billboardProps.push(signMesh);
  }
  obstacles.push({ x: 6.2, z: 6.2, radius: 0.45 });

  // Warm Streetlamps framing the Grand Plaza & Main Avenues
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

  // 4. NORTH-WEST MARKET SQUARE — MERCHANT ELARA AT (-26, 0.08, -18)
  // Open-front market stalls behind/west of Elara so she is 100% unobstructed from every angle
  const marketStallTemplate = envManual.createSharedSpriteTemplate({
    category: 'props',
    name: 'market-stall',
    baseHeight: 3.7,
    baseShadowRadius: 2.2,
    shadowOpacity: 0.34,
  });
  const placeMarketStall = (
    sx: number,
    sz: number,
    rotY: number,
    canopyA: string,
    canopyB: string,
    label?: string,
  ) => {
    if (marketStallTemplate) {
      const built = marketStallTemplate.spawn(sx, sz, 1.0, 0.07, rotY);
      zg.add(built.mesh);
      if (built.shadowMesh) zg.add(built.shadowMesh);
      ctx.billboardProps.push(built.mesh);
      if (built.directional) ctx.directionalEnvSprites.push(built.directional);
      boxObstacles.push({ minX: sx - 2.4, maxX: sx + 2.4, minZ: sz - 1.3, maxZ: sz + 1.3 });
      if (label) {
        minimapBuildings.push({ x: sx, z: sz, w: 6.5, d: 3.4, color: '#39a37d', label });
      }
      return;
    }
    addMarketStall(zg, sx, sz, rotY, canopyA, canopyB, woodMat, boxObstacles, minimapBuildings, label);
  };
  placeMarketStall(-26, -26.5, 0, '#c93838', '#f5ebd6', 'Market');
  placeMarketStall(-34.2, -21.5, Math.PI * 0.35, '#258567', '#f5ebd6');
  placeMarketStall(-17.8, -24.5, -Math.PI * 0.22, '#c98828', '#f5ebd6');

  // Market supply crates & barrels flanking the stalls
  const crateBarrelTemplate = envManual.createSharedSpriteTemplate({
    category: 'props',
    name: 'crate-barrel',
    baseHeight: 1.45,
    baseShadowRadius: 0.75,
    shadowOpacity: 0.32,
  });
  const crateMat = new THREE.MeshStandardMaterial({ color: '#8a5a30', roughness: 0.86 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#5c361d', roughness: 0.84 });
  const marketProps: Array<[number, number, 'crate' | 'barrel']> = [
    [-31.2, -16.8, 'crate'],
    [-32.3, -17.6, 'barrel'],
    [-20.6, -21.2, 'crate'],
    [-21.8, -22.2, 'barrel'],
  ];
  marketProps.forEach(([px, pz, kind], idx) => {
    if (crateBarrelTemplate) {
      const built = crateBarrelTemplate.spawn(
        px,
        pz,
        kind === 'crate' ? 1.0 : 0.92,
        0.07,
        idx * 1.25,
      );
      zg.add(built.mesh);
      if (built.shadowMesh) zg.add(built.shadowMesh);
      ctx.billboardProps.push(built.mesh);
      if (built.directional) ctx.directionalEnvSprites.push(built.directional);
    } else {
      const m =
        kind === 'crate'
          ? new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), crateMat)
          : new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 10), barrelMat);
      m.position.set(px, 0.45, pz);
      m.castShadow = true;
      m.receiveShadow = true;
      zg.add(m);
    }
    obstacles.push({ x: px, z: pz, radius: 0.55 });
  });

  // 5. NORTH-EAST BLACKSMITH QUARTER — BLACKSMITH DORAN AT (+26, 0.08, -18)
  addTownHouse(ctx, {
    x: 29,
    z: -28,
    w: 9.2,
    h: 4.2,
    d: 6.4,
    wallColor: '#7a6f66',
    roofColor: '#692a24',
    trimColor: '#d98836',
    minimapColor: '#b85a38',
    label: 'Forge',
    frontFacing: 'south',
    hasChimney: true,
  });

  // Glowing Forge Furnace & Quenching Trough beside the Smithy
  const furnace = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.1), stoneMat);
  furnace.position.set(32.5, 1.2, -21.5);
  furnace.castShadow = true;
  zg.add(furnace);
  const fireMouth = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.85, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ff902b' }),
  );
  fireMouth.position.set(32.5, 0.85, -20.42);
  zg.add(fireMouth);
  const forgeGlow = new THREE.PointLight('#ff8828', 5.2, 16, 1.5);
  forgeGlow.position.set(31.4, 2.0, -19.5);
  zg.add(forgeGlow);
  ctx.lanterns.push({
    glassMat: new THREE.MeshStandardMaterial({
      color: '#ffaa44',
      emissive: new THREE.Color('#ff7b1c'),
      emissiveIntensity: 1.4,
    }),
    light: forgeGlow,
    phase: 0.8,
    alwaysWarm: true,
  });
  obstacles.push({ x: 32.5, z: -21.5, radius: 1.55 });

  // Water quenching trough & weapon rack
  const trough = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.0), woodMat);
  trough.position.set(21.4, 0.36, -21.2);
  trough.castShadow = true;
  zg.add(trough);
  const troughWater = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.7),
    new THREE.MeshBasicMaterial({ color: '#45b8e6' }),
  );
  troughWater.rotation.x = -Math.PI / 2;
  troughWater.position.set(21.4, 0.73, -21.2);
  zg.add(troughWater);
  obstacles.push({ x: 21.4, z: -21.2, radius: 1.05 });

  // Rising Forge Ember Particles
  const emberCount = 26;
  const emberPos = new Float32Array(emberCount * 3);
  const emberBase = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberBase[i * 3] = 32.5 + (Math.random() - 0.5) * 1.4;
    emberBase[i * 3 + 1] = 1.6 + Math.random() * 4.5;
    emberBase[i * 3 + 2] = -21.2 + (Math.random() - 0.5) * 1.4;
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
      size: 0.24,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  zg.add(emberPts);
  ctx.addAnimatedParticles(emberPts, emberBase, 'ember');

  // 6. SOUTH-CENTRAL ADVENTURER'S GUILD HALL COURTYARD — ELDER KAEL AT (0, 0.08, 24)
  addTownHouse(ctx, {
    x: 0,
    z: 34.5,
    w: 14.5,
    h: 5.2,
    d: 8.6,
    wallColor: '#e6d8be',
    roofColor: '#2d3573',
    trimColor: '#e6b85c',
    minimapColor: '#5664c2',
    label: 'Guild Hall',
    frontFacing: 'north',
    hasGuildBanners: true,
  });

  // Grand stone steps leading up to Guild Hall terrace (open front at z = 24 for Elder Kael)
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(7.6 - s * 0.4, 0.24, 1.1), stoneMat);
    step.position.set(0, 0.12 + s * 0.2, 28.4 + s * 0.85);
    step.receiveShadow = true;
    zg.add(step);
  }

  // Quest Notice Board on the west edge of the Guild Courtyard
  const boardPostL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), timberMat);
  boardPostL.position.set(-6.4, 1.1, 24.5);
  const boardPostR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), timberMat);
  boardPostR.position.set(-4.4, 1.1, 24.5);
  const boardPanel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 0.16), woodMat);
  boardPanel.position.set(-5.4, 1.55, 24.5);
  const parchment = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.95, 0.18),
    new THREE.MeshBasicMaterial({ color: '#f4e2b8' }),
  );
  parchment.position.set(-5.4, 1.55, 24.5);
  zg.add(boardPostL, boardPostR, boardPanel, parchment);
  obstacles.push({ x: -5.4, z: 24.5, radius: 1.25 });

  // 7. SCENIC PERIPHERY: SANCTUARY TAVERN/INN & COZY HALF-TIMBERED HOUSES
  addTownHouse(ctx, {
    x: -36,
    z: 22,
    w: 11.0,
    h: 4.4,
    d: 7.4,
    wallColor: '#ebd7b5',
    roofColor: '#8c3d27',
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
    wallColor: '#e2d2b5',
    roofColor: '#7a4528',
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
    wallColor: '#e4d4b7',
    roofColor: '#486b4a',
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
    wallColor: '#e4d4b7',
    roofColor: '#6e3b3b',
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
    wallColor: '#e8d8bc',
    roofColor: '#56426e',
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
    wallColor: '#e8d8bc',
    roofColor: '#3d636e',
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
    }) ?? makeTilesetMaterial(assets.env.cliffWallTileset, 0.12, 0.9, 0.05, '#a89f96');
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
  const towerStoneMat =
    envManual.createTiledMaterial('buildings', 'stone-wall', 4, 2.4, {
      roughness: 0.86,
      metalness: 0.05,
    }) ?? stoneMat;
  const towerRoofMat =
    envManual.createTiledMaterial('buildings', 'town-roof-tile', 4, 2, {
      tintHex: '#313a73',
      roughness: 0.78,
    }) ?? new THREE.MeshStandardMaterial({ color: '#313a73', roughness: 0.78 });
  for (const sx of [-63.5, 63.5]) {
    for (const sz of [-63.5, 63.5]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 8.2, 10), towerStoneMat);
      tower.position.set(sx, 4.1, sz);
      tower.castShadow = true;
      zg.add(tower);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.0, 2.8, 10), towerRoofMat);
      cap.position.set(sx, 9.6, sz);
      zg.add(cap);
    }
  }

  // 9. LEAFY PARK TREES — auto-loads public/environment/trees/oak-tree.png (or pine-tree.png) with fallback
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

function addMarketStall(
  zg: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  canopyColorA: string,
  canopyColorB: string,
  woodMat: THREE.Material,
  boxObstacles: BoxObstacle[],
  minimapBuildings: MinimapBuildingRect[],
  label?: string,
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.7), woodMat);
  counter.position.set(0, 0.54, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  for (const px of [-2.1, 2.1]) {
    for (const pz of [-0.75, 0.75]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 0.18), woodMat);
      post.position.set(px, 1.35, pz);
      g.add(post);
    }
  }

  // Striped colorful awning roof
  const stripes = 5;
  const stripeW = 5.0 / stripes;
  for (let i = 0; i < stripes; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? canopyColorA : canopyColorB,
      roughness: 0.72,
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(stripeW, 0.16, 2.45), mat);
    strip.position.set(-2.5 + stripeW * (i + 0.5), 2.72, 0);
    strip.rotation.x = 0.15;
    strip.castShadow = true;
    g.add(strip);
  }

  zg.add(g);
  boxObstacles.push({ minX: x - 2.4, maxX: x + 2.4, minZ: z - 1.3, maxZ: z + 1.3 });
  if (label) {
    minimapBuildings.push({ x, z, w: 6.5, d: 3.4, color: '#39a37d', label });
  }
}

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
  const wallMat =
    envManual.createTiledMaterial(
      'buildings',
      'town-wall-timber',
      Math.max(1, Math.round(cfg.w / 3.2)),
      Math.max(1, Math.round(cfg.h / 3.2)),
      { tintHex: cfg.wallColor, roughness: 0.88 },
    ) ?? new THREE.MeshStandardMaterial({ color: cfg.wallColor, roughness: 0.88 });
  const roofMat =
    envManual.createTiledMaterial(
      'buildings',
      'town-roof-tile',
      Math.max(1, Math.round((cfg.w + 1) / 2.6)),
      Math.max(1, Math.round((cfg.d + 1) / 2.6)),
      { tintHex: cfg.roofColor, roughness: 0.78 },
    ) ?? new THREE.MeshStandardMaterial({ color: cfg.roofColor, roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: cfg.trimColor, roughness: 0.5, metalness: 0.35 });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#462916', roughness: 0.9 });
  const winMat = new THREE.MeshStandardMaterial({
    color: '#ffe494',
    emissive: new THREE.Color('#ffaa38'),
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  const baseMat =
    envManual.createTiledMaterial(
      'ground',
      'town-cobble',
      Math.max(1, (cfg.w + 0.5) / 3.5),
      Math.max(1, (cfg.d + 0.5) / 3.5),
      { roughness: 0.9, metalness: 0.04 },
    ) ?? makeTilesetMaterial(assets.env.cobbleTileset, 0.08, 0.9, 0.04);
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(cfg.w + 0.5, 0.45, cfg.d + 0.5),
    baseMat,
  );
  base.position.set(cfg.x, 0.22, cfg.z);
  base.receiveShadow = true;
  zg.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), wallMat);
  body.position.set(cfg.x, 0.45 + cfg.h * 0.5, cfg.z);
  body.castShadow = true;
  body.receiveShadow = true;
  zg.add(body);

  // Corner timber framing
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, cfg.h + 0.1, 0.32), timberMat);
      beam.position.set(cfg.x + sx * (cfg.w * 0.5), 0.45 + cfg.h * 0.5, cfg.z + sz * (cfg.d * 0.5));
      zg.add(beam);
    }
  }

  // Tiered pitched roof
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.9, 0.7, cfg.d + 0.9), roofMat);
  r1.position.set(cfg.x, 0.45 + cfg.h + 0.32, cfg.z);
  r1.castShadow = true;
  zg.add(r1);

  const r2 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.8, 0.85, cfg.d - 0.8), roofMat);
  r2.position.set(cfg.x, 0.45 + cfg.h + 1.05, cfg.z);
  r2.castShadow = true;
  zg.add(r2);

  const rCap = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 2.4, 0.42, cfg.d - 2.4), trimMat);
  rCap.position.set(cfg.x, 0.45 + cfg.h + 1.64, cfg.z);
  zg.add(rCap);

  // Door & Warm Glowing Windows on front facade
  const isZFront = cfg.frontFacing === 'north' || cfg.frontFacing === 'south';
  const sign = cfg.frontFacing === 'south' || cfg.frontFacing === 'east' ? 1 : -1;
  if (isZFront) {
    const fz = cfg.z + sign * (cfg.d * 0.5 + 0.06);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.14), timberMat);
    door.position.set(cfg.x, 1.55, fz);
    zg.add(door);
    for (const wx of [-cfg.w * 0.3, cfg.w * 0.3]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.1), winMat);
      win.position.set(cfg.x + wx, 2.35, fz);
      zg.add(win);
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
          const built = manualBanner.spawn(cfg.x + bx, fz + sign * 1.15, 1.0, 0.07, bannerFacingYaw);
          zg.add(built.mesh);
          if (built.shadowMesh) zg.add(built.shadowMesh);
          ctx.billboardProps.push(built.mesh);
          if (built.directional) ctx.directionalEnvSprites.push(built.directional);
        }
      } else {
        const bannerMat = new THREE.MeshStandardMaterial({ color: '#b82534', roughness: 0.7 });
        for (const bx of [-3.2, 3.2]) {
          const banner = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 0.12), bannerMat);
          banner.position.set(cfg.x + bx, 3.2, fz + sign * 0.08);
          zg.add(banner);
          const crest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.15), trimMat);
          crest.position.set(cfg.x + bx, 3.4, fz + sign * 0.1);
          zg.add(crest);
        }
      }
    }
  } else {
    const fx = cfg.x + sign * (cfg.w * 0.5 + 0.06);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 1.6), timberMat);
    door.position.set(fx, 1.55, cfg.z);
    zg.add(door);
    for (const wz of [-cfg.d * 0.28, cfg.d * 0.28]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 1.1), winMat);
      win.position.set(fx, 2.35, cfg.z + wz);
      zg.add(win);
    }
  }

  if (cfg.hasChimney) {
    const chim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.8, 1.25), wallMat);
    chim.position.set(cfg.x + cfg.w * 0.32, 0.45 + cfg.h + 1.5, cfg.z - cfg.d * 0.2);
    chim.castShadow = true;
    zg.add(chim);
  }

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
