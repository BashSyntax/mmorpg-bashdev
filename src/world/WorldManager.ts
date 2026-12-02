import * as THREE from 'three';
import type { GameAssets, PBRPixelTileset } from '../assets/PixelArtGenerator';
import type { DayNightState } from '../systems/DayNightCycle';

export type PortalDirection = 'north' | 'east' | 'south' | 'west';
export type ZoneTheme = 'town' | 'meadow' | 'woods' | 'crimson' | 'highlands';

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface BoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MinimapBuildingRect {
  x: number;
  z: number;
  w: number;
  d: number;
  color: string;
  label?: string;
}

export interface ZonePortalDef {
  direction: PortalDirection;
  targetX: number;
  targetY: number;
  label: string;
  subLabel: string;
  color: number;
}

export interface ActivePortal {
  direction: PortalDirection;
  position: THREE.Vector3;
  triggerRadius: number;
  targetX: number;
  targetY: number;
  targetZoneKey: string;
  label: string;
  subLabel: string;
  color: number;
  ringMesh: THREE.Mesh;
  pillarMesh: THREE.Mesh;
}

export interface ZoneDefinition {
  gridX: number;
  gridY: number;
  key: string;
  name: string;
  subtitle: string;
  levelRange: string;
  minLevel: number;
  maxLevel: number;
  isSafeZone: boolean;
  hasBoss: boolean;
  zoneTier: 0 | 1 | 2 | 3 | 4;
  theme: ZoneTheme;
  mapAccent: string;
  monsterPreview: string[];
  dropPreview: string[];
  portals: readonly ZonePortalDef[];
}

export interface WorldGridCell {
  gridX: number;
  gridY: number;
  key: string;
  zone: ZoneDefinition | null;
  lockedTitle?: string;
}

export function zoneCoordsToKey(x: number, y: number): string {
  return `${x},${y}`;
}

export const ZONE_CATALOG: Record<string, ZoneDefinition> = {
  '0,0': {
    gridX: 0,
    gridY: 0,
    key: '0,0',
    name: 'Aetheria Town',
    subtitle: 'Central Sanctuary Plaza',
    levelRange: 'Safe Zone',
    minLevel: 0,
    maxLevel: 0,
    isSafeZone: true,
    hasBoss: false,
    zoneTier: 0,
    theme: 'town',
    mapAccent: '#f2c85b',
    monsterPreview: ['Safe Sanctuary — Zero Monsters'],
    dropPreview: ['Merchant Shop · Blacksmith Forge · Quest Hub'],
    portals: [
      {
        direction: 'north',
        targetX: 0,
        targetY: -1,
        label: '↑ Emerald Meadow',
        subLabel: 'Lv. 1–10',
        color: 0x56f098,
      },
      {
        direction: 'east',
        targetX: 1,
        targetY: 0,
        label: '→ Whispering Woods',
        subLabel: 'Lv. 11–20',
        color: 0x62d9ff,
      },
      {
        direction: 'south',
        targetX: 0,
        targetY: 1,
        label: '↓ Crimson Ruins',
        subLabel: 'Lv. 21–30 · Boss',
        color: 0xff6259,
      },
      {
        direction: 'west',
        targetX: -1,
        targetY: 0,
        label: '← Misty Highlands',
        subLabel: 'Lv. 31–40',
        color: 0xc27bff,
      },
    ],
  },
  '0,-1': {
    gridX: 0,
    gridY: -1,
    key: '0,-1',
    name: 'Emerald Meadow',
    subtitle: 'Northern Grasslands',
    levelRange: 'Lv. 1–10',
    minLevel: 1,
    maxLevel: 10,
    isSafeZone: false,
    hasBoss: false,
    zoneTier: 1,
    theme: 'meadow',
    mapAccent: '#52d67c',
    monsterPreview: ['Forest Slime (Lv. 2)', 'Goblin Scout (Lv. 4)', 'Goblin Raider (Lv. 6)'],
    dropPreview: ['Gold · Potions · Iron Ingot · Bone Fang · Starter Gear'],
    portals: [
      {
        direction: 'south',
        targetX: 0,
        targetY: 0,
        label: '↓ Aetheria Town',
        subLabel: 'Safe Zone',
        color: 0xffe06b,
      },
    ],
  },
  '1,0': {
    gridX: 1,
    gridY: 0,
    key: '1,0',
    name: 'Whispering Woods',
    subtitle: 'Eastern Frontier Forest',
    levelRange: 'Lv. 11–20',
    minLevel: 11,
    maxLevel: 20,
    isSafeZone: false,
    hasBoss: false,
    zoneTier: 2,
    theme: 'woods',
    mapAccent: '#48b8d9',
    monsterPreview: ['Hobgoblin Brute (Lv. 13)', 'Shadow Wolf (Lv. 15)', 'Orc Scout (Lv. 18)'],
    dropPreview: ['Higher Gold · Glowing Blue Herb · Uncommon & Rare Gear'],
    portals: [
      {
        direction: 'west',
        targetX: 0,
        targetY: 0,
        label: '← Aetheria Town',
        subLabel: 'Safe Zone',
        color: 0xffe06b,
      },
    ],
  },
  '0,1': {
    gridX: 0,
    gridY: 1,
    key: '0,1',
    name: 'Crimson Ruins',
    subtitle: 'Southern Warlord Stronghold',
    levelRange: 'Lv. 21–30',
    minLevel: 21,
    maxLevel: 30,
    isSafeZone: false,
    hasBoss: true,
    zoneTier: 3,
    theme: 'crimson',
    mapAccent: '#eb5757',
    monsterPreview: ['Crimson Raider (Lv. 23)', 'Warlord Guard (Lv. 26)', 'Ironhorn Orc Warlord (Lv. 28 Boss)'],
    dropPreview: ['Greater Potions · Rare, Epic & Legend Boss Relics'],
    portals: [
      {
        direction: 'north',
        targetX: 0,
        targetY: 0,
        label: '↑ Aetheria Town',
        subLabel: 'Safe Zone',
        color: 0xffe06b,
      },
    ],
  },
  '-1,0': {
    gridX: -1,
    gridY: 0,
    key: '-1,0',
    name: 'Misty Highlands',
    subtitle: 'Western Crystal Ridge',
    levelRange: 'Lv. 31–40',
    minLevel: 31,
    maxLevel: 40,
    isSafeZone: false,
    hasBoss: false,
    zoneTier: 4,
    theme: 'highlands',
    mapAccent: '#b478ff',
    monsterPreview: ['Highland Stalker (Lv. 33)', 'Crystal Sentinel (Lv. 36)', 'Elder Highland Chief (Lv. 38)'],
    dropPreview: ['High Gold · Glowing Blue Herb · Epic & Legend Relic Chance'],
    portals: [
      {
        direction: 'east',
        targetX: 0,
        targetY: 0,
        label: '→ Aetheria Town',
        subLabel: 'Safe Zone',
        color: 0xffe06b,
      },
    ],
  },
};

/** 3×3 Square World Grid ordered row-by-row (y = -1..1, x = -1..1) for WorldMapModal */
export const WORLD_GRID_CELLS: readonly WorldGridCell[] = [
  { gridX: -1, gridY: -1, key: '-1,-1', zone: null, lockedTitle: 'Frostpeak Pass' },
  { gridX: 0, gridY: -1, key: '0,-1', zone: ZONE_CATALOG['0,-1'] },
  { gridX: 1, gridY: -1, key: '1,-1', zone: null, lockedTitle: 'Sunspire Valley' },
  { gridX: -1, gridY: 0, key: '-1,0', zone: ZONE_CATALOG['-1,0'] },
  { gridX: 0, gridY: 0, key: '0,0', zone: ZONE_CATALOG['0,0'] },
  { gridX: 1, gridY: 0, key: '1,0', zone: ZONE_CATALOG['1,0'] },
  { gridX: -1, gridY: 1, key: '-1,1', zone: null, lockedTitle: 'Ashen Canyon' },
  { gridX: 0, gridY: 1, key: '0,1', zone: ZONE_CATALOG['0,1'] },
  { gridX: 1, gridY: 1, key: '1,1', zone: null, lockedTitle: 'Sunken Citadel' },
];

export function getZoneDef(x: number, y: number): ZoneDefinition {
  return ZONE_CATALOG[zoneCoordsToKey(x, y)] ?? ZONE_CATALOG['0,0'];
}

export function getOppositePortalDirection(dir: PortalDirection): PortalDirection {
  if (dir === 'north') return 'south';
  if (dir === 'south') return 'north';
  if (dir === 'east') return 'west';
  return 'east';
}

interface BrazierAnim {
  fireMesh: THREE.Mesh;
  fireMat: THREE.MeshBasicMaterial;
  fireTex: THREE.CanvasTexture;
  coalMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  phase: number;
}

interface LanternAnim {
  glassMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  phase: number;
  alwaysWarm?: boolean;
}

interface FootprintItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const COAL_OFF_COLOR = new THREE.Color('#2b2326');
const COAL_LIT_COLOR = new THREE.Color('#ff8a2b');
const LANTERN_GLASS_OFF = new THREE.Color('#5a677d');
const LANTERN_GLASS_LIT = new THREE.Color('#ffd67a');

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
 * Grid-Based Multi-Zone 3D World Manager.
 * Builds and cleanly disposes distinct HD-2D square maps for:
 * - (0, 0) Aetheria Town (Safe Zone with Alun-Alun fountain, buildings, lampposts, 4 stone gates)
 * - (0, -1) Emerald Meadow (Lv. 1-10)
 * - (1, 0) Whispering Woods (Lv. 11-20)
 * - (0, 1) Crimson Ruins (Lv. 21-30 Boss Zone)
 * - (-1, 0) Misty Highlands (Lv. 31-40)
 */
export class WorldManager {
  public readonly group = new THREE.Group();
  public readonly arenaHalfSize = 13.8;
  public currentZone: ZoneDefinition = ZONE_CATALOG['0,0'];

  public obstacles: CircleObstacle[] = [];
  public boxObstacles: BoxObstacle[] = [];
  public portals: ActivePortal[] = [];
  public minimapBuildings: MinimapBuildingRect[] = [];

  private zoneGroup: THREE.Group | null = null;
  private readonly footprintGroup = new THREE.Group();
  private readonly footprintTex: THREE.CanvasTexture;
  private readonly footprintGeo = new THREE.PlaneGeometry(0.42, 0.42);
  private readonly footprints: FootprintItem[] = [];

  private billboardProps: THREE.Mesh[] = [];
  private swayingFoliage: Array<{ mesh: THREE.Mesh; phase: number; amp: number }> = [];
  private braziers: BrazierAnim[] = [];
  private lanterns: LanternAnim[] = [];
  private pillarRuneMats: THREE.MeshBasicMaterial[] = [];
  private fountainWaterMat: THREE.MeshBasicMaterial | null = null;
  private arcaneRingMat: THREE.MeshBasicMaterial | null = null;
  private dustParticles: THREE.Points | null = null;
  private dustMat: THREE.PointsMaterial | null = null;
  private dustBasePositions: Float32Array | null = null;
  private elapsed = 0;

  constructor(private readonly assets: GameAssets) {
    this.footprintTex = assets.env.footprintDecal;
    this.group.add(this.footprintGroup);
    this.loadZone(0, 0);
  }

  getSpawnPointForArrival(enteredFromDir?: PortalDirection): {
    position: THREE.Vector3;
    facing: THREE.Vector3;
  } {
    if (!enteredFromDir) {
      // Town central plaza (Alun-Alun) spawn just south of the ornate fountain
      return {
        position: new THREE.Vector3(0, 0.08, 3.2),
        facing: new THREE.Vector3(0, 0, -1),
      };
    }
    // Player entered the portal going `enteredFromDir`, so arrive at the opposite gate inside the new map
    const arriveEdge = getOppositePortalDirection(enteredFromDir);
    if (arriveEdge === 'south') {
      return { position: new THREE.Vector3(0, 0.08, 10.4), facing: new THREE.Vector3(0, 0, -1) };
    }
    if (arriveEdge === 'north') {
      return { position: new THREE.Vector3(0, 0.08, -10.4), facing: new THREE.Vector3(0, 0, 1) };
    }
    if (arriveEdge === 'west') {
      return { position: new THREE.Vector3(-10.4, 0.08, 0), facing: new THREE.Vector3(1, 0, 0) };
    }
    return { position: new THREE.Vector3(10.4, 0.08, 0), facing: new THREE.Vector3(-1, 0, 0) };
  }

  /** Cleanly unload previous zone meshes/materials and construct the target square grid zone */
  loadZone(gridX: number, gridY: number, dayNight?: DayNightState): ZoneDefinition {
    this.disposeCurrentZone();
    this.clearFootprints();

    const zone = getZoneDef(gridX, gridY);
    this.currentZone = zone;
    this.obstacles = [];
    this.boxObstacles = [];
    this.portals = [];
    this.minimapBuildings = [];
    this.billboardProps = [];
    this.swayingFoliage = [];
    this.braziers = [];
    this.lanterns = [];
    this.pillarRuneMats = [];
    this.fountainWaterMat = null;
    this.arcaneRingMat = null;

    const zg = new THREE.Group();
    this.zoneGroup = zg;
    this.group.add(zg);

    if (zone.theme === 'town') {
      this.buildAetheriaTown(zg);
    } else if (zone.theme === 'meadow') {
      this.buildEmeraldMeadow(zg);
    } else if (zone.theme === 'woods') {
      this.buildWhisperingWoods(zg);
    } else if (zone.theme === 'crimson') {
      this.buildCrimsonRuins(zg);
    } else {
      this.buildMistyHighlands(zg);
    }

    this.buildPortals(zg, zone);
    this.buildDustMotes(zg);

    if (dayNight) {
      this.applyDayNight(dayNight);
    }
    return zone;
  }

  /** Check if player stepped into an active zone portal */
  checkPortalTrigger(playerPos: THREE.Vector3): ActivePortal | null {
    for (const p of this.portals) {
      const dx = playerPos.x - p.position.x;
      const dz = playerPos.z - p.position.z;
      if (dx * dx + dz * dz <= p.triggerRadius * p.triggerRadius) {
        return p;
      }
    }
    return null;
  }

  // ============================================================================
  // (0, 0) AETHERIA TOWN — SAFE ZONE WITH ALUN-ALUN, BUILDINGS, FOUNTAIN & GATES
  // ============================================================================
  private buildAetheriaTown(zg: THREE.Group): void {
    // 1. Lush surrounding meadow grass
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 54),
      makeTilesetMaterial(this.assets.env.grassTileset, 0.06, 0.94, 0.02),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    zg.add(ground);

    // 2. Warm Cobblestone Courtyard Roads leading cleanly N/S and E/W to all 4 gates
    const cobbleMat = makeTilesetMaterial(this.assets.env.cobbleTileset, 0.1, 0.86, 0.05);
    const roadNS = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 28.4), cobbleMat);
    roadNS.position.set(0, 0.03, 0);
    roadNS.receiveShadow = true;
    zg.add(roadNS);

    const roadEW = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.06, 3.8), cobbleMat);
    roadEW.position.set(0, 0.03, 0);
    roadEW.receiveShadow = true;
    zg.add(roadEW);

    // 3. Central Alun-Alun Cobblestone Square Plaza
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 7.2, 0.08, 24),
      makeTilesetMaterial(this.assets.env.cobbleTileset, 0.11, 0.85, 0.06, '#f6e8cf'),
    );
    plaza.position.y = 0.045;
    plaza.receiveShadow = true;
    zg.add(plaza);

    // Decorative golden sanctuary inlay around the Alun-Alun
    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: this.assets.vfx.arcaneCircle,
      color: '#ffe082',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const plazaRing = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 8.2), this.arcaneRingMat);
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.y = 0.095;
    zg.add(plazaRing);

    // 4. Ornate Multi-Tier Central Town Fountain at (0, 0)
    const stoneMat = makeTilesetMaterial(this.assets.env.pillarTileset, 0.11, 0.84, 0.08);
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e6b85c',
      roughness: 0.35,
      metalness: 0.65,
    });

    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 0.56, 12), stoneMat);
    basinOuter.position.set(0, 0.32, 0);
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    zg.add(basinOuter);

    this.fountainWaterMat = new THREE.MeshBasicMaterial({
      color: '#5cd9ff',
      transparent: true,
      opacity: 0.86,
    });
    const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(1.42, 16), this.fountainWaterMat);
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.set(0, 0.62, 0);
    zg.add(waterDisc);

    const fountainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.35, 10), stoneMat);
    fountainStem.position.set(0, 1.02, 0);
    fountainStem.castShadow = true;
    zg.add(fountainStem);

    const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.42, 0.28, 10), stoneMat);
    upperBowl.position.set(0, 1.68, 0);
    upperBowl.castShadow = true;
    zg.add(upperBowl);

    const crestOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldMat);
    crestOrb.position.set(0, 2.18, 0);
    crestOrb.castShadow = true;
    zg.add(crestOrb);

    this.obstacles.push({ x: 0, z: 0, radius: 1.78 });

    // 5. Four Distinct 3D Town Buildings arranged cleanly in the 4 quadrants
    // NW: Guild Hall / Elder's Pavilion
    this.addTownBuilding(zg, {
      x: -7.8,
      z: -7.6,
      w: 5.2,
      h: 3.1,
      d: 4.0,
      wallColor: '#e2d2b5',
      roofColor: '#363b7a',
      trimColor: '#d8a956',
      minimapColor: '#5c66b8',
      label: 'Guild Hall',
      hasBanner: true,
    });

    // SW: Merchant Shop & Market Stalls
    this.addTownBuilding(zg, {
      x: -7.8,
      z: 7.4,
      w: 5.0,
      h: 2.7,
      d: 3.8,
      wallColor: '#ebd9bd',
      roofColor: '#25705c',
      trimColor: '#e0b25b',
      minimapColor: '#3ca384',
      label: 'Shop',
      hasAwning: true,
    });

    // NE: Blacksmith Forge (with stone chimney & warm ember hearth)
    this.addTownBuilding(zg, {
      x: 7.8,
      z: -7.6,
      w: 5.0,
      h: 2.8,
      d: 3.8,
      wallColor: '#7c7066',
      roofColor: '#692a24',
      trimColor: '#d4873b',
      minimapColor: '#b55638',
      label: 'Forge',
      hasForgeChimney: true,
    });

    // SE: Sanctuary Inn / Town House
    this.addTownBuilding(zg, {
      x: 7.8,
      z: 7.4,
      w: 5.2,
      h: 2.9,
      d: 4.0,
      wallColor: '#e6d3b4',
      roofColor: '#8f4029',
      trimColor: '#d8a956',
      minimapColor: '#a86442',
      label: 'Inn',
    });

    // 6. Flowerbeds & Wooden Benches around Alun-Alun perimeter
    const woodMat = new THREE.MeshStandardMaterial({ color: '#704525', roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3b8c47', roughness: 0.9 });
    const flowerColors = ['#ff6b8b', '#ffd859', '#7ad8ff'];
    const benchSpots: Array<[number, number, number]> = [
      [-3.1, -3.1, Math.PI / 4],
      [3.1, -3.1, -Math.PI / 4],
      [-3.1, 3.1, -Math.PI / 4],
      [3.1, 3.1, Math.PI / 4],
    ];
    benchSpots.forEach(([bx, bz, rot], i) => {
      // Wooden bench facing fountain
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.44), woodMat);
      bench.position.set(bx, 0.22, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      bench.receiveShadow = true;
      zg.add(bench);

      // Decorative flowerbed right behind bench
      const fx = bx * 1.48;
      const fz = bz * 1.48;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 0.85), stoneMat);
      bed.position.set(fx, 0.14, fz);
      bed.receiveShadow = true;
      zg.add(bed);
      const greens = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 0.65), leafMat);
      greens.position.set(fx, 0.32, fz);
      zg.add(greens);
      const blossom = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.14, 0.45),
        new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length] }),
      );
      blossom.position.set(fx, 0.44, fz);
      zg.add(blossom);

      this.obstacles.push({ x: fx, z: fz, radius: 0.65 });
    });

    // 7. Four Warm Glowing Street Lampposts around the central square
    const lampSpots: Array<[number, number]> = [
      [-3.6, -2.1],
      [3.6, -2.1],
      [-3.6, 2.1],
      [3.6, 2.1],
    ];
    lampSpots.forEach(([lx, lz], idx) => {
      this.addLanternPost(zg, lx, lz, idx, true);
    });

    // 8. Town Stone Perimeter Walls with 4 Open Archways (N, E, S, W)
    const wallMat = makeTilesetMaterial(this.assets.env.cliffWallTileset, 0.12, 0.9, 0.05, '#a89f96');
    const wallSegments: Array<[number, number, number, number]> = [
      // North wall split around North Gate
      [-8.6, -14.4, 11.4, 1.2],
      [8.6, -14.4, 11.4, 1.2],
      // South wall split around South Gate
      [-8.6, 14.4, 11.4, 1.2],
      [8.6, 14.4, 11.4, 1.2],
      // West wall split around West Gate
      [-14.4, -8.6, 1.2, 11.4],
      [-14.4, 8.6, 1.2, 11.4],
      // East wall split around East Gate
      [14.4, -8.6, 1.2, 11.4],
      [14.4, 8.6, 1.2, 11.4],
    ];
    for (const [wx, wz, ww, wd] of wallSegments) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.3, wd), wallMat);
      wall.position.set(wx, 1.15, wz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      zg.add(wall);
    }

    // Perimeter pine trees outside the stone walls for lush framing
    this.addPerimeterTrees(zg, [
      [-16.8, 0, -14.5, 1.1],
      [-10.0, 0, -16.8, 1.15],
      [10.2, 0, -16.8, 1.1],
      [16.8, 0, -14.0, 1.05],
      [-16.8, 0, 13.8, 1.0],
      [16.8, 0, 13.8, 1.05],
    ]);
  }

  private addTownBuilding(
    zg: THREE.Group,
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
      label: string;
      hasAwning?: boolean;
      hasForgeChimney?: boolean;
      hasBanner?: boolean;
    },
  ): void {
    const wallMat = new THREE.MeshStandardMaterial({
      color: cfg.wallColor,
      roughness: 0.88,
      metalness: 0.04,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: cfg.roofColor,
      roughness: 0.78,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: cfg.trimColor,
      roughness: 0.55,
      metalness: 0.35,
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#472a17', roughness: 0.9 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffe494',
      emissive: new THREE.Color('#ffaa38'),
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });

    // Stone foundation
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.w + 0.35, 0.36, cfg.d + 0.35),
      makeTilesetMaterial(this.assets.env.cobbleTileset, 0.08, 0.9, 0.04),
    );
    base.position.set(cfg.x, 0.18, cfg.z);
    base.receiveShadow = true;
    zg.add(base);

    // Main building body
    const body = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), wallMat);
    body.position.set(cfg.x, 0.36 + cfg.h * 0.5, cfg.z);
    body.castShadow = true;
    body.receiveShadow = true;
    zg.add(body);

    // Corner timber beams
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, cfg.h + 0.08, 0.24), timberMat);
        beam.position.set(cfg.x + sx * (cfg.w * 0.5), 0.36 + cfg.h * 0.5, cfg.z + sz * (cfg.d * 0.5));
        zg.add(beam);
      }
    }

    // Pitched roof (tiered pyramid/gable look)
    const roofLower = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.65, 0.55, cfg.d + 0.65), roofMat);
    roofLower.position.set(cfg.x, 0.36 + cfg.h + 0.25, cfg.z);
    roofLower.castShadow = true;
    zg.add(roofLower);

    const roofMid = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.55, 0.65, cfg.d - 0.55), roofMat);
    roofMid.position.set(cfg.x, 0.36 + cfg.h + 0.82, cfg.z);
    roofMid.castShadow = true;
    zg.add(roofMid);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 1.7, 0.32, cfg.d - 1.7), trimMat);
    roofCap.position.set(cfg.x, 0.36 + cfg.h + 1.26, cfg.z);
    zg.add(roofCap);

    // Door & glowing windows facing toward the center plaza
    const frontSign = cfg.z < 0 ? 1 : -1;
    const faceZ = cfg.z + frontSign * (cfg.d * 0.5 + 0.04);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.55, 0.1), timberMat);
    door.position.set(cfg.x, 1.12, faceZ);
    zg.add(door);

    for (const wx of [-1.45, 1.45]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.08), winMat);
      win.position.set(cfg.x + wx, 1.75, faceZ);
      zg.add(win);
    }

    if (cfg.hasAwning) {
      // Colorful striped merchant market canopy extending toward plaza
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.16, 1.4),
        new THREE.MeshStandardMaterial({ color: '#c93838', roughness: 0.75 }),
      );
      canopy.position.set(cfg.x + 0.2, 2.05, cfg.z + frontSign * (cfg.d * 0.5 + 0.75));
      canopy.rotation.x = frontSign * 0.22;
      canopy.castShadow = true;
      zg.add(canopy);
    }

    if (cfg.hasForgeChimney) {
      // Stone forge chimney + warm glowing ember hearth
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.95), wallMat);
      chimney.position.set(cfg.x + cfg.w * 0.3, 0.36 + cfg.h + 1.15, cfg.z - 0.6);
      chimney.castShadow = true;
      zg.add(chimney);

      const forgeLight = new THREE.PointLight('#ff8c2e', 3.8, 9.5, 1.6);
      forgeLight.position.set(cfg.x - 1.2, 1.6, cfg.z + frontSign * (cfg.d * 0.5 + 1.1));
      zg.add(forgeLight);
      this.lanterns.push({
        glassMat: winMat,
        light: forgeLight,
        phase: 1.2,
        alwaysWarm: true,
      });
    }

    if (cfg.hasBanner) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.1), trimMat);
      crest.position.set(cfg.x, 2.55, faceZ + frontSign * 0.04);
      zg.add(crest);
    }

    // Register AABB collision & minimap footprint
    const pad = 0.28;
    this.boxObstacles.push({
      minX: cfg.x - cfg.w * 0.5 - pad,
      maxX: cfg.x + cfg.w * 0.5 + pad,
      minZ: cfg.z - cfg.d * 0.5 - pad,
      maxZ: cfg.z + cfg.d * 0.5 + pad,
    });
    this.minimapBuildings.push({
      x: cfg.x,
      z: cfg.z,
      w: cfg.w,
      d: cfg.d,
      color: cfg.minimapColor,
      label: cfg.label,
    });
  }

  // ============================================================================
  // (0, -1) EMERALD MEADOW — LV. 1-10 LUSH GRASSLAND
  // ============================================================================
  private buildEmeraldMeadow(zg: THREE.Group): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      makeTilesetMaterial(this.assets.env.grassTileset, 0.07, 0.94, 0.02),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    zg.add(ground);

    const dirtDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(10.8, 11.4, 0.06, 26),
      makeTilesetMaterial(this.assets.env.dirtArenaTileset, 0.09, 0.96, 0.02),
    );
    dirtDisc.position.y = 0.02;
    dirtDisc.receiveShadow = true;
    zg.add(dirtDisc);

    // Meadow cliffs on N, W, E (open South toward Town)
    this.addCliffBlocks(zg, [
      [0, 2.1, -16.4, 36, 4.2, 5],
      [-16.6, 1.7, -1, 5, 3.4, 28],
      [16.6, 1.7, -1, 5, 3.4, 28],
    ]);

    // Wooden signpost near South entrance
    this.addWoodenSignpost(zg, -3.8, 9.8);
    this.addBoulders(zg, [
      [-10.2, -7.8, 0.95, 0.6],
      [10.4, -7.2, 1.05, 1.4],
      [-11.2, 4.2, 0.85, 2.1],
      [11.0, 4.8, 0.9, 0.9],
    ]);
    this.addWildFoliage(zg, 88, 7011);
    this.addPerimeterTrees(zg, [
      [-13.5, 0, -13.0, 1.15],
      [-5.5, 0, -13.6, 1.2],
      [6.2, 0, -13.5, 1.15],
      [13.4, 0, -12.6, 1.1],
      [-13.6, 0, -2.5, 1.0],
      [13.6, 0, -1.8, 1.05],
    ]);
  }

  // ============================================================================
  // (1, 0) WHISPERING WOODS — LV. 11-20 DEEP FRONTIER FOREST
  // ============================================================================
  private buildWhisperingWoods(zg: THREE.Group): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      makeTilesetMaterial(this.assets.env.grassTileset, 0.08, 0.94, 0.02, '#7da87b'),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    zg.add(ground);

    const glade = new THREE.Mesh(
      new THREE.CylinderGeometry(9.6, 10.2, 0.07, 24),
      makeTilesetMaterial(this.assets.env.cobbleTileset, 0.1, 0.88, 0.05, '#8fa389'),
    );
    glade.position.y = 0.03;
    glade.receiveShadow = true;
    zg.add(glade);

    this.addCliffBlocks(zg, [
      [0, 2.3, -16.6, 36, 4.6, 5],
      [16.6, 2.0, 0, 5, 4.0, 32],
      [0, 1.4, 16.6, 36, 2.8, 5],
    ]);

    this.addAncientPillars(zg, [
      { x: -7.5, z: -7.5, h: 3.6 },
      { x: 7.5, z: -7.5, h: 3.8 },
      { x: 7.5, z: 7.5, h: 3.2 },
      { x: -7.5, z: 7.5, h: 2.8 },
    ]);
    this.addLanternPost(zg, -8.8, -2.4, 0);
    this.addLanternPost(zg, -8.8, 2.4, 1);
    this.addBoulders(zg, [
      [11.2, -2.2, 1.1, 0.8],
      [11.0, 3.8, 0.95, 2.1],
      [-2.2, -11.4, 1.0, 1.4],
      [2.8, 11.4, 1.0, 0.5],
    ]);
    this.addWildFoliage(zg, 96, 8831);
    this.addPerimeterTrees(zg, [
      [-11.8, 0, -12.6, 1.2],
      [-3.2, 0, -13.2, 1.15],
      [6.4, 0, -13.0, 1.25],
      [13.4, 0, -8.4, 1.15],
      [13.4, 0, 7.2, 1.15],
      [4.5, 0, 13.0, 1.1],
      [-7.5, 0, 12.8, 1.1],
    ]);
  }

  // ============================================================================
  // (0, 1) CRIMSON RUINS — LV. 21-30 WARLORD STRONGHOLD (BOSS ZONE)
  // ============================================================================
  private buildCrimsonRuins(zg: THREE.Group): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      makeTilesetMaterial(this.assets.env.dirtArenaTileset, 0.1, 0.95, 0.04, '#8c685c'),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    zg.add(ground);

    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(8.6, 9.2, 0.09, 20),
      makeTilesetMaterial(this.assets.env.cobbleTileset, 0.12, 0.86, 0.06, '#7a6864'),
    );
    plaza.position.y = 0.045;
    plaza.receiveShadow = true;
    zg.add(plaza);

    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: this.assets.vfx.arcaneCircle,
      color: '#ff6644',
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 8.6), this.arcaneRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    zg.add(ring);

    this.addCliffBlocks(zg, [
      [-16.6, 2.2, 0, 5, 4.4, 34],
      [16.6, 2.2, 0, 5, 4.4, 34],
      [0, 2.4, 16.6, 36, 4.8, 5],
    ]);

    this.addAncientPillars(zg, [
      { x: -9.4, z: -7.8, h: 3.8 },
      { x: 9.4, z: -7.8, h: 3.8 },
      { x: -9.4, z: 7.8, h: 4.1 },
      { x: 9.4, z: 7.8, h: 4.1 },
    ]);

    this.addBraziers(zg, [
      [-6.4, -6.2],
      [6.4, -6.2],
      [-6.4, 6.2],
      [6.4, 6.2],
    ]);

    this.addBoulders(zg, [
      [-11.8, 0.5, 1.15, 0.4],
      [11.8, -0.8, 1.15, 1.9],
      [-5.2, 12.0, 1.0, 2.4],
      [5.2, 12.0, 1.0, 0.7],
    ]);
  }

  // ============================================================================
  // (-1, 0) MISTY HIGHLANDS — LV. 31-40 CRYSTAL RIDGE
  // ============================================================================
  private buildMistyHighlands(zg: THREE.Group): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      makeTilesetMaterial(this.assets.env.cobbleTileset, 0.1, 0.9, 0.08, '#7c849c'),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    zg.add(ground);

    const ridge = new THREE.Mesh(
      new THREE.CylinderGeometry(10.0, 10.8, 0.08, 22),
      makeTilesetMaterial(this.assets.env.dirtArenaTileset, 0.1, 0.9, 0.06, '#878fa6'),
    );
    ridge.position.y = 0.03;
    ridge.receiveShadow = true;
    zg.add(ridge);

    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: this.assets.vfx.arcaneCircle,
      color: '#b478ff',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 8.0), this.arcaneRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.095;
    zg.add(ring);

    this.addCliffBlocks(zg, [
      [-16.6, 2.6, 0, 5, 5.2, 34],
      [0, 2.4, -16.6, 36, 4.8, 5],
      [0, 2.0, 16.6, 36, 4.0, 5],
    ]);

    // Towering Glowing Highland Crystals
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#9c78ff',
      emissive: new THREE.Color('#6b3fd9'),
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.25,
    });
    const crystalSpots: Array<[number, number, number]> = [
      [-8.4, -8.2, 1.35],
      [7.8, -8.6, 1.15],
      [-8.6, 8.0, 1.25],
      [7.4, 8.4, 1.1],
      [-11.2, 0.2, 1.45],
    ];
    for (const [cx, cz, s] of crystalSpots) {
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.72 * s, 0), crystalMat);
      spire.scale.set(0.75, 2.2, 0.75);
      spire.position.set(cx, 1.35 * s, cz);
      spire.castShadow = true;
      zg.add(spire);
      this.obstacles.push({ x: cx, z: cz, radius: 0.85 * s });
    }

    this.addBoulders(zg, [
      [-4.2, -11.4, 1.05, 1.1],
      [3.8, -11.6, 0.95, 2.3],
      [-4.5, 11.4, 1.0, 0.5],
      [4.2, 11.2, 1.05, 1.8],
    ]);
  }

  // ============================================================================
  // SHARED ZONE PROPS & GLOWING DIRECTIONAL PORTALS
  // ============================================================================
  private buildPortals(zg: THREE.Group, zone: ZoneDefinition): void {
    const stoneMat = makeTilesetMaterial(this.assets.env.pillarTileset, 0.12, 0.85, 0.06);

    for (const p of zone.portals) {
      const pos = new THREE.Vector3();
      let isHorizontalGate = true;
      if (p.direction === 'north') {
        pos.set(0, 0.08, -13.1);
        isHorizontalGate = true;
      } else if (p.direction === 'south') {
        pos.set(0, 0.08, 13.1);
        isHorizontalGate = true;
      } else if (p.direction === 'east') {
        pos.set(13.1, 0.08, 0);
        isHorizontalGate = false;
      } else {
        pos.set(-13.1, 0.08, 0);
        isHorizontalGate = false;
      }

      // Stone archway pillars framing the portal
      const offset = 1.85;
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.8, 0.72), stoneMat);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.8, 0.72), stoneMat);
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontalGate ? 4.4 : 0.82, 0.52, isHorizontalGate ? 0.82 : 4.4),
        stoneMat,
      );
      if (isHorizontalGate) {
        p1.position.set(pos.x - offset, 1.4, pos.z);
        p2.position.set(pos.x + offset, 1.4, pos.z);
      } else {
        p1.position.set(pos.x, 1.4, pos.z - offset);
        p2.position.set(pos.x, 1.4, pos.z + offset);
      }
      lintel.position.set(pos.x, 2.95, pos.z);
      p1.castShadow = true;
      p2.castShadow = true;
      lintel.castShadow = true;
      zg.add(p1, p2, lintel);

      // Glowing portal floor rune circle
      const ringMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.1, 3.1),
        new THREE.MeshBasicMaterial({
          map: this.assets.vfx.arcaneCircle,
          color: p.color,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(pos.x, 0.13, pos.z);
      zg.add(ringMesh);

      // Soft vertical energy curtain
      const pillarMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.25, 2.5, 14, 1, true),
        new THREE.MeshBasicMaterial({
          map: this.assets.vfx.finishPillarTex,
          color: p.color,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      pillarMesh.position.set(pos.x, 1.35, pos.z);
      zg.add(pillarMesh);

      this.portals.push({
        direction: p.direction,
        position: pos,
        triggerRadius: 1.75,
        targetX: p.targetX,
        targetY: p.targetY,
        targetZoneKey: zoneCoordsToKey(p.targetX, p.targetY),
        label: p.label,
        subLabel: p.subLabel,
        color: p.color,
        ringMesh,
        pillarMesh,
      });
    }
  }

  private addCliffBlocks(
    zg: THREE.Group,
    blocks: Array<[number, number, number, number, number, number]>,
  ): void {
    const sideMat = makeTilesetMaterial(this.assets.env.cliffWallTileset, 0.14, 0.94, 0.02);
    const topMat = makeTilesetMaterial(this.assets.env.cliffTopTileset, 0.08, 0.94, 0.02);
    const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    for (const [x, y, z, w, h, d] of blocks) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      zg.add(m);
    }
  }

  private addAncientPillars(zg: THREE.Group, spots: Array<{ x: number; z: number; h: number }>): void {
    const pillarMat = makeTilesetMaterial(this.assets.env.pillarTileset, 0.13, 0.85, 0.06);
    for (const p of spots) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 1.5), pillarMat);
      base.position.set(p.x, 0.21, p.z);
      base.castShadow = true;
      base.receiveShadow = true;
      zg.add(base);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.06, p.h, 1.06), pillarMat);
      shaft.position.set(p.x, 0.42 + p.h * 0.5, p.z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      zg.add(shaft);

      const runeMat = new THREE.MeshBasicMaterial({
        color: '#78e8ff',
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const runeStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, Math.min(1.6, p.h * 0.55)),
        runeMat,
      );
      runeStrip.position.set(p.x, 0.42 + p.h * 0.54, p.z + 0.545);
      zg.add(runeStrip);
      this.pillarRuneMats.push(runeMat);
      this.obstacles.push({ x: p.x, z: p.z, radius: 0.92 });
    }
  }

  private addBraziers(zg: THREE.Group, coords: Array<[number, number]>): void {
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#343c54',
      roughness: 0.62,
      metalness: 0.55,
    });
    const fireGeo = new THREE.PlaneGeometry(1.05, 1.15);
    fireGeo.translate(0, 0.52, 0);

    coords.forEach(([bx, bz], idx) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.95, 8), ironMat);
      ped.position.set(bx, 0.52, bz);
      ped.castShadow = true;
      zg.add(ped);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.34, 0.32, 8), ironMat);
      bowl.position.set(bx, 1.12, bz);
      bowl.castShadow = true;
      zg.add(bowl);

      const coalMat = new THREE.MeshBasicMaterial({ color: COAL_OFF_COLOR.clone() });
      const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 8), coalMat);
      coal.position.set(bx, 1.26, bz);
      zg.add(coal);

      const fireTex = this.assets.env.brazierFireSheet.clone();
      fireTex.needsUpdate = true;
      fireTex.magFilter = THREE.NearestFilter;
      fireTex.minFilter = THREE.NearestFilter;
      fireTex.generateMipmaps = false;
      fireTex.colorSpace = THREE.SRGBColorSpace;
      fireTex.repeat.set(0.25, 1);

      const fireMat = new THREE.MeshBasicMaterial({
        map: fireTex,
        alphaTest: 0.35,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const fireMesh = new THREE.Mesh(fireGeo, fireMat);
      fireMesh.position.set(bx, 1.24, bz);
      fireMesh.visible = false;
      zg.add(fireMesh);

      const light = new THREE.PointLight('#ff9a3b', 0, 14.5, 1.5);
      light.position.set(bx, 2.05, bz);
      zg.add(light);

      this.braziers.push({ fireMesh, fireMat, fireTex, coalMat, light, phase: idx * 1.7 });
      this.obstacles.push({ x: bx, z: bz, radius: 0.62 });
    });
  }

  private addLanternPost(
    zg: THREE.Group,
    lx: number,
    lz: number,
    idx: number,
    alwaysWarm = false,
  ): void {
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#343c54',
      roughness: 0.58,
      metalness: 0.58,
    });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.5, 6), ironMat);
    post.position.set(lx, 1.25, lz);
    post.castShadow = true;
    zg.add(post);

    const inward = lx < 0 ? 1 : -1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), ironMat);
    arm.position.set(lx + inward * 0.25, 2.42, lz);
    zg.add(arm);

    const lanternX = lx + inward * 0.46;
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 6), ironMat);
    hood.position.set(lanternX, 2.3, lz);
    zg.add(hood);

    const glassMat = new THREE.MeshStandardMaterial({
      color: LANTERN_GLASS_OFF.clone(),
      emissive: new THREE.Color('#ffaa38'),
      emissiveIntensity: alwaysWarm ? 0.5 : 0,
      roughness: 0.35,
      metalness: 0.1,
    });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.34, 6), glassMat);
    glass.position.set(lanternX, 2.04, lz);
    zg.add(glass);

    const light = new THREE.PointLight('#ffb854', alwaysWarm ? 1.2 : 0, 12, 1.5);
    light.position.set(lanternX, 2.04, lz);
    zg.add(light);

    this.lanterns.push({ glassMat, light, phase: idx * 2.1 + 0.5, alwaysWarm });
    this.obstacles.push({ x: lx, z: lz, radius: 0.34 });
  }

  private addWoodenSignpost(zg: THREE.Group, sx: number, sz: number): void {
    const signGeo = new THREE.PlaneGeometry(1.7, 2.1);
    signGeo.translate(0, 1.02, 0);
    const sign = new THREE.Mesh(
      signGeo,
      new THREE.MeshStandardMaterial({
        map: this.assets.env.woodenSignpost,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.9,
      }),
    );
    sign.position.set(sx, 0.04, sz);
    sign.castShadow = true;
    zg.add(sign);
    this.billboardProps.push(sign);
    this.obstacles.push({ x: sx, z: sz, radius: 0.45 });
  }

  private addBoulders(zg: THREE.Group, defs: Array<[number, number, number, number]>): void {
    const boulderMat = makeTilesetMaterial(this.assets.env.boulderTileset, 0.15, 0.92, 0.03);
    const geo = new THREE.DodecahedronGeometry(0.8, 0);
    for (const [x, z, scale, rot] of defs) {
      const rock = new THREE.Mesh(geo, boulderMat);
      rock.position.set(x, scale * 0.42, z);
      rock.scale.set(scale * 1.15, scale * 0.78, scale);
      rock.rotation.set(0.2, rot, 0.15);
      rock.castShadow = true;
      rock.receiveShadow = true;
      zg.add(rock);
      this.obstacles.push({ x, z, radius: scale * 0.84 });
    }
  }

  private addWildFoliage(zg: THREE.Group, count: number, seedStart: number): void {
    let seed = seedStart;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const makeMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.88,
      });

    const tuftMats = [
      makeMat(this.assets.env.grassTuftA),
      makeMat(this.assets.env.grassTuftB),
      makeMat(this.assets.env.wildflowerPatch),
      makeMat(this.assets.env.fernCluster),
    ];

    const tuftGeo = new THREE.PlaneGeometry(1.05, 0.98);
    tuftGeo.translate(0, 0.48, 0);

    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 7.8 + rand() * 6.4;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (Math.abs(x) > 13.4 || Math.abs(z) > 13.4) continue;
      if (Math.abs(x) < 2.4 && Math.abs(z) > 9.5) continue; // keep portal paths clear
      if (Math.abs(z) < 2.4 && Math.abs(x) > 9.5) continue;

      const idx = Math.floor(rand() * tuftMats.length);
      const mesh = new THREE.Mesh(tuftGeo, tuftMats[idx]);
      mesh.scale.setScalar(0.8 + rand() * 0.55);
      mesh.position.set(x, 0.03, z);
      mesh.castShadow = true;
      zg.add(mesh);
      this.billboardProps.push(mesh);
      this.swayingFoliage.push({ mesh, phase: rand() * Math.PI * 2, amp: 0.055 + rand() * 0.04 });
    }
  }

  private addPerimeterTrees(
    zg: THREE.Group,
    coords: Array<[number, number, number, number]>,
  ): void {
    const treeMat = new THREE.MeshStandardMaterial({
      map: this.assets.env.pineTree,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    const treeGeo = new THREE.PlaneGeometry(4.0, 5.2);
    treeGeo.translate(0, 2.55, 0);
    for (const [x, y, z, s] of coords) {
      const m = new THREE.Mesh(treeGeo, treeMat);
      m.position.set(x, y, z);
      m.scale.setScalar(s);
      m.castShadow = true;
      zg.add(m);
      this.billboardProps.push(m);
      this.swayingFoliage.push({ mesh: m, phase: x * 0.5, amp: 0.018 });
    }
  }

  private buildDustMotes(zg: THREE.Group): void {
    const count = 80;
    const positions = new Float32Array(count * 3);
    const basePositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 28;
      const y = 0.6 + Math.random() * 5.6;
      const z = (Math.random() - 0.5) * 26;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 0.16,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    zg.add(pts);
    this.dustParticles = pts;
    this.dustMat = mat;
    this.dustBasePositions = basePositions;
  }

  spawnFootprint(worldPos: THREE.Vector3, facingX: number, facingZ: number): void {
    if (this.footprints.length > 48) {
      const oldest = this.footprints.shift()!;
      this.footprintGroup.remove(oldest.mesh);
      oldest.mat.dispose();
    }

    const mat = new THREE.MeshBasicMaterial({
      map: this.footprintTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.footprintGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(-facingX, -facingZ);
    mesh.position.set(worldPos.x, 0.115, worldPos.z);
    this.footprintGroup.add(mesh);

    this.footprints.push({ mesh, mat, life: 2.0, maxLife: 2.0 });
  }

  private clearFootprints(): void {
    for (const fp of this.footprints) {
      this.footprintGroup.remove(fp.mesh);
      fp.mat.dispose();
    }
    this.footprints.length = 0;
  }

  /** Smooth circle + AABB building collision resolution */
  resolveCollision(pos: THREE.Vector3, entityRadius: number): void {
    const limit = this.arenaHalfSize - entityRadius;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);

    // 1. AABB Town Buildings
    for (const b of this.boxObstacles) {
      const closestX = THREE.MathUtils.clamp(pos.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entityRadius * entityRadius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = (entityRadius - dist) / dist;
          pos.x += dx * push;
          pos.z += dz * push;
        } else {
          // Inside AABB fallback: push out along shallowest axis
          const dl = Math.abs(pos.x - b.minX);
          const dr = Math.abs(b.maxX - pos.x);
          const dt = Math.abs(pos.z - b.minZ);
          const db = Math.abs(b.maxZ - pos.z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) pos.x = b.minX - entityRadius;
          else if (m === dr) pos.x = b.maxX + entityRadius;
          else if (m === dt) pos.z = b.minZ - entityRadius;
          else pos.z = b.maxZ + entityRadius;
        }
      }
    }

    // 2. Circle Obstacles (Fountain, NPCs, Pillars, Boulders, Lampposts)
    for (const obs of this.obstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const minDist = obs.radius + entityRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  applyDayNight(dayNight: DayNightState): void {
    const glow = dayNight.propLightFactor;
    const runeGlow = dayNight.runeGlowFactor;
    const runePulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.4);

    for (const b of this.braziers) {
      const lit = glow > 0.03 || this.currentZone.theme === 'crimson';
      const effGlow = this.currentZone.theme === 'crimson' ? Math.max(0.7, glow) : glow;
      b.fireMesh.visible = lit;
      b.coalMat.color.copy(COAL_OFF_COLOR).lerp(COAL_LIT_COLOR, effGlow);
      if (lit) {
        const frame = Math.floor(this.elapsed * 9 + b.phase * 3) % 4;
        b.fireTex.offset.x = frame * 0.25;
        b.fireMesh.scale.setScalar(0.45 + effGlow * 0.6);
        b.fireMat.opacity = Math.min(1, effGlow * 1.45);
        const flicker = Math.sin(this.elapsed * 14 + b.phase) * 0.65;
        b.light.intensity = Math.max(0, effGlow * (6.0 + flicker));
      } else {
        b.fireMat.opacity = 0;
        b.light.intensity = 0;
      }
    }

    for (const l of this.lanterns) {
      const eff = l.alwaysWarm ? Math.max(0.28, glow) : glow;
      l.glassMat.color.copy(LANTERN_GLASS_OFF).lerp(LANTERN_GLASS_LIT, eff);
      if (eff > 0.03) {
        const flicker = Math.sin(this.elapsed * 11 + l.phase) * 0.3;
        l.glassMat.emissiveIntensity = eff * (2.0 + flicker * 0.3);
        l.light.intensity = Math.max(0, eff * (4.8 + flicker));
      } else {
        l.glassMat.emissiveIntensity = 0;
        l.light.intensity = 0;
      }
    }

    if (this.arcaneRingMat) {
      this.arcaneRingMat.opacity = 0.16 + runeGlow * (0.52 + runePulse * 0.12);
    }
    const pillarOpacity = 0.08 + runeGlow * (0.72 + runePulse * 0.14);
    for (const mat of this.pillarRuneMats) {
      mat.opacity = pillarOpacity;
    }

    if (this.dustMat) {
      this.dustMat.color.copy(dayNight.dustColor);
      this.dustMat.opacity = dayNight.dustOpacity;
    }
  }

  update(dt: number, camera: THREE.Camera, dayNight: DayNightState): void {
    this.elapsed += dt;

    for (const prop of this.billboardProps) {
      const dx = camera.position.x - prop.position.x;
      const dz = camera.position.z - prop.position.z;
      prop.rotation.y = Math.atan2(dx, dz);
    }

    for (const f of this.swayingFoliage) {
      f.mesh.rotation.z = Math.sin(this.elapsed * 2.3 + f.phase) * f.amp;
    }

    for (const b of this.braziers) {
      const dx = camera.position.x - b.fireMesh.position.x;
      const dz = camera.position.z - b.fireMesh.position.z;
      b.fireMesh.rotation.y = Math.atan2(dx, dz);
    }

    // Animate glowing zone portal rings & light curtains
    for (const p of this.portals) {
      p.ringMesh.rotation.z = this.elapsed * 0.9;
      const pulse = 1 + Math.sin(this.elapsed * 3.6) * 0.06;
      p.ringMesh.scale.setScalar(pulse);
      p.pillarMesh.rotation.y = -this.elapsed * 0.7;
      (p.pillarMesh.material as THREE.MeshBasicMaterial).opacity =
        0.26 + Math.sin(this.elapsed * 3.2) * 0.09;
    }

    if (this.fountainWaterMat) {
      this.fountainWaterMat.opacity = 0.78 + Math.sin(this.elapsed * 3.4) * 0.1;
    }

    this.applyDayNight(dayNight);

    for (let i = this.footprints.length - 1; i >= 0; i--) {
      const fp = this.footprints[i];
      fp.life -= dt;
      if (fp.life <= 0) {
        this.footprintGroup.remove(fp.mesh);
        fp.mat.dispose();
        this.footprints.splice(i, 1);
      } else {
        fp.mat.opacity = 0.5 * (fp.life / fp.maxLife);
      }
    }

    if (this.dustParticles && this.dustBasePositions) {
      const posAttr = this.dustParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = this.dustBasePositions[i * 3];
        const by = this.dustBasePositions[i * 3 + 1];
        const bz = this.dustBasePositions[i * 3 + 2];
        posAttr.setXYZ(
          i,
          bx + Math.sin(this.elapsed * 0.6 + i) * 0.6,
          by + Math.cos(this.elapsed * 0.8 + i * 1.3) * 0.4,
          bz + Math.sin(this.elapsed * 0.5 + i * 0.7) * 0.5,
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  private disposeCurrentZone(): void {
    if (!this.zoneGroup) return;

    // Dispose cloned fire textures
    for (const b of this.braziers) {
      b.fireTex.dispose();
    }

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.zoneGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });

    this.group.remove(this.zoneGroup);
    this.zoneGroup = null;
    this.dustParticles = null;
    this.dustMat = null;
    this.dustBasePositions = null;
  }
}
