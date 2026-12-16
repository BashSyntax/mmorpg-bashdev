import * as THREE from 'three';
import type { GameAssets, PBRPixelTileset } from '../assets/PixelArtGenerator';
import {
  CLASS_FX_PALETTES,
  pixelFxManager,
  type BakedPixelFxSheet,
  type PixelFxBakeOptions,
  type PixelFxId,
} from '../vfx/PixelFxManager';
import type { DayNightState } from '../systems/DayNightCycle';
import type { GraphicsQuality } from '../systems/Settings';
import {
  normalizeAngle,
  resolveEnvSpriteDirection8,
  type DirectionalEnvSprite,
  type InstancedEnvBatch,
  type InstancedEnvPlacement,
} from './EnvironmentAssetLoader';
import { FoliageSystem } from './FoliageSystem';
import {
  buildEmeraldMeadowElevationStructures,
  getEmeraldMeadowTerrainHeight,
  isEmeraldMeadowElevationFeature,
  type ActiveLadder,
  type NearbyLadderInfo,
} from './ElevationSystem';
import {
  isSharedPixelSplatMaterial,
  syncPixelSplatDayNight,
} from './PixelSplatEngine';
import { pixelSplatLibrary } from './PixelSplatProps';
import {
  buildCrimsonRuinsSplatGround,
  buildEmeraldMeadowSplatGround,
  buildMistyHighlandsSplatGround,
  buildObsidianCalderaSplatGround,
  buildWhisperingWoodsSplatGround,
  type GroundSplatMask,
} from './SplatGroundBuilder';
import { buildGrandAetheriaTown, createWoodenSignpostMesh } from './TownBuilder';
import { AmbientBirdSystem } from './AmbientBirdSystem';
import { GAME_MODEL_PATHS, modelLoader } from './ModelLoader';
import type { TownFountain } from './TownFountain';
import { pixelTextureFactory } from './PixelTextureFactory';
import { WaterSystem } from './WaterSystem';

export type PortalDirection = 'north' | 'east' | 'south' | 'west';
export type ZoneTheme = 'town' | 'meadow' | 'woods' | 'crimson' | 'highlands' | 'caldera';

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
  /** Recommended Combat Power (CP) for comfortable on-level farming */
  recommendedCp: number;
  /** Half-extent of the square map (65 => 130x130 Town, 70 => 140x140 Hunting Zone) */
  halfSize: number;
  isSafeZone: boolean;
  hasBoss: boolean;
  zoneTier: 0 | 1 | 2 | 3 | 4 | 5;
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
    subtitle: 'Grand Central Sanctuary (130×130)',
    levelRange: 'Safe Zone',
    minLevel: 0,
    maxLevel: 0,
    recommendedCp: 0,
    halfSize: 65,
    isSafeZone: true,
    hasBoss: false,
    zoneTier: 0,
    theme: 'town',
    mapAccent: '#f2c85b',
    monsterPreview: [
      'Safe Sanctuary — Zero Monsters',
      'NW Market Square · Merchant Elara',
      'NE Blacksmith Quarter · Blacksmith Doran',
      'South Guild Courtyard · Elder Kael',
    ],
    dropPreview: ['Grand Alun-Alun Fountain · Market · Forge · Guild Hall · Tavern'],
    portals: [
      {
        direction: 'north',
        targetX: 0,
        targetY: -1,
        label: '↑ Emerald Meadow',
        subLabel: 'Lv. 1–10 · Rec. CP 450',
        color: 0x56f098,
      },
      {
        direction: 'east',
        targetX: 1,
        targetY: 0,
        label: '→ Whispering Woods',
        subLabel: 'Lv. 11–20 · Rec. CP 1,650',
        color: 0x62d9ff,
      },
      {
        direction: 'south',
        targetX: 0,
        targetY: 1,
        label: '↓ Crimson Ruins',
        subLabel: 'Lv. 21–30 · Rec. CP 3,400 · Boss',
        color: 0xff6259,
      },
      {
        direction: 'west',
        targetX: -1,
        targetY: 0,
        label: '← Misty Highlands',
        subLabel: 'Lv. 31–40 · Rec. CP 5,800 · Boss',
        color: 0xc27bff,
      },
    ],
  },
  '0,-1': {
    gridX: 0,
    gridY: -1,
    key: '0,-1',
    name: 'Emerald Meadow',
    subtitle: 'Sunlit Northern Grasslands (140×140)',
    levelRange: 'Lv. 1–10',
    minLevel: 1,
    maxLevel: 10,
    recommendedCp: 450,
    halfSize: 70,
    isSafeZone: false,
    hasBoss: false,
    zoneTier: 1,
    theme: 'meadow',
    mapAccent: '#52d67c',
    monsterPreview: [
      'Meadow Slime (Lv. 1–3 · Melee)',
      'Forest Goblin (Lv. 4–6 · Rusher)',
      'Wild Boar (Lv. 6–8 · Charge Dash)',
      'Goblin Archer (Lv. 8–10 · Ranged)',
    ],
    dropPreview: ['Gold · Potions · Iron Ingot · Bone Fang · Starter/Uncommon Gear'],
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
    subtitle: 'Eastern Ancient Canopy (140×140)',
    levelRange: 'Lv. 11–20',
    minLevel: 11,
    maxLevel: 20,
    recommendedCp: 1650,
    halfSize: 70,
    isSafeZone: false,
    hasBoss: false,
    zoneTier: 2,
    theme: 'woods',
    mapAccent: '#48b8d9',
    monsterPreview: [
      'Shadow Wolf (Lv. 11–14 · Fast Lunge)',
      'Hobgoblin Marauder (Lv. 14–16 · Cleave)',
      'Moss Treant (Lv. 16–18 · Tank AoE)',
      'Venom Spider (Lv. 18–20 · Poison Bolt)',
    ],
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
    subtitle: 'Scorched Warlord Stronghold (140×140)',
    levelRange: 'Lv. 21–30',
    minLevel: 21,
    maxLevel: 30,
    recommendedCp: 3400,
    halfSize: 70,
    isSafeZone: false,
    hasBoss: true,
    zoneTier: 3,
    theme: 'crimson',
    mapAccent: '#eb5757',
    monsterPreview: [
      'Skeleton Knight (Lv. 21–24 · Armored)',
      'Flame Cultist (Lv. 24–27 · Fireballs)',
      'Orc Berserker (Lv. 27–29 · Heavy Melee)',
      'Orc Warlord (Lv. 30 · Zone Boss)',
    ],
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
    subtitle: 'Western Crystal Peaks (140×140)',
    levelRange: 'Lv. 31–40',
    minLevel: 31,
    maxLevel: 40,
    recommendedCp: 5800,
    halfSize: 70,
    isSafeZone: false,
    hasBoss: true,
    zoneTier: 4,
    theme: 'highlands',
    mapAccent: '#b478ff',
    monsterPreview: [
      'Crystal Golem (Lv. 31–35 · Knockback Slam)',
      'Storm Wraith (Lv. 35–38 · Lightning Orbs)',
      'Ancient Highland Guardian (Lv. 40 · World Boss)',
    ],
    dropPreview: ['High Gold · Glowing Blue Herb · High Epic & Legend Relic Chance'],
    portals: [
      {
        direction: 'east',
        targetX: 0,
        targetY: 0,
        label: '→ Aetheria Town',
        subLabel: 'Safe Zone',
        color: 0xffe06b,
      },
      {
        direction: 'south',
        targetX: -1,
        targetY: 1,
        label: '↓ Obsidian Caldera',
        subLabel: 'Lv. 41–50 · Rec. CP 8,600 · Boss',
        color: 0xff5a2a,
      },
    ],
  },
  '-1,1': {
    gridX: -1,
    gridY: 1,
    key: '-1,1',
    name: 'Obsidian Caldera',
    subtitle: 'Volcanic Abyss & Magma Crater (140×140)',
    levelRange: 'Lv. 41–50',
    minLevel: 41,
    maxLevel: 50,
    recommendedCp: 8600,
    halfSize: 70,
    isSafeZone: false,
    hasBoss: true,
    zoneTier: 5,
    theme: 'caldera',
    mapAccent: '#ff5a2a',
    monsterPreview: [
      'Ash Stalker (Lv. 42 · Volcanic Hound)',
      'Magma Golem (Lv. 45 · Molten Slam)',
      'Cinder Wraith (Lv. 48 · Flame Censer)',
      'Ignis Overlord (Lv. 50 · Zone Boss)',
    ],
    dropPreview: ['Endgame Gold · Obsidian & Ignis Epic/Legend Gear · Enhancement Stones'],
    portals: [
      {
        direction: 'north',
        targetX: -1,
        targetY: 0,
        label: '↑ Misty Highlands',
        subLabel: 'Lv. 31–40 · Crystal Peaks',
        color: 0xb478ff,
      },
    ],
  },
};

export const WORLD_GRID_CELLS: readonly WorldGridCell[] = [
  { gridX: -1, gridY: -1, key: '-1,-1', zone: null, lockedTitle: 'Frostpeak Pass' },
  { gridX: 0, gridY: -1, key: '0,-1', zone: ZONE_CATALOG['0,-1'] },
  { gridX: 1, gridY: -1, key: '1,-1', zone: null, lockedTitle: 'Sunspire Valley' },
  { gridX: -1, gridY: 0, key: '-1,0', zone: ZONE_CATALOG['-1,0'] },
  { gridX: 0, gridY: 0, key: '0,0', zone: ZONE_CATALOG['0,0'] },
  { gridX: 1, gridY: 0, key: '1,0', zone: ZONE_CATALOG['1,0'] },
  { gridX: -1, gridY: 1, key: '-1,1', zone: ZONE_CATALOG['-1,1'] },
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
  fireSheet: BakedPixelFxSheet;
  light: THREE.PointLight;
  phase: number;
}

interface AmbientPixelFxItem {
  mesh: THREE.Mesh;
  tex: THREE.CanvasTexture;
  sheet: BakedPixelFxSheet;
  fps: number;
  phase: number;
}

interface LanternAnim {
  glassMat?: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  phase: number;
  alwaysWarm?: boolean;
}

interface AnimatedParticleGroup {
  pts: THREE.Points;
  basePositions: Float32Array;
  kind: 'splash' | 'ember';
}

const MAX_FOOTPRINTS = 48;

interface FootprintItem {
  x: number;
  y: number;
  z: number;
  rotZ: number;
  life: number;
  maxLife: number;
}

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

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Large-Scale Grid-Based Multi-Zone 3D World Manager:
 * - (0, 0) Grand Aetheria Town (`130 × 130`, Safe Zone)
 * - (0, -1) Emerald Meadow (`140 × 140`, Lv. 1-10)
 * - (1, 0) Whispering Woods (`140 × 140`, Lv. 11-20)
 * - (0, 1) Crimson Ruins (`140 × 140`, Lv. 21-30 Boss Zone)
 * - (-1, 0) Misty Highlands (`140 × 140`, Lv. 31-40 Boss Zone)
 */
export class WorldManager {
  public readonly group = new THREE.Group();
  public arenaHalfSize = 65;
  public currentZone: ZoneDefinition = ZONE_CATALOG['0,0'];

  public obstacles: CircleObstacle[] = [];
  public boxObstacles: BoxObstacle[] = [];
  public portals: ActivePortal[] = [];
  public ladders: ActiveLadder[] = [];
  public minimapBuildings: MinimapBuildingRect[] = [];

  private zoneGroup: THREE.Group | null = null;
  private readonly footprintGroup = new THREE.Group();
  private readonly footprintTex: THREE.CanvasTexture;
  private readonly footprintGeo = new THREE.PlaneGeometry(0.42, 0.42);
  private readonly footprintMat: THREE.MeshBasicMaterial;
  private readonly footprintMesh: THREE.InstancedMesh;
  private readonly footprints: FootprintItem[] = [];

  private billboardProps: THREE.Mesh[] = [];
  private instancedBillboards: InstancedEnvBatch[] = [];
  private readonly instDummy = new THREE.Object3D();
  private directionalEnvSprites: DirectionalEnvSprite[] = [];
  private lastBillboardCamYaw = Number.NaN;
  private lastEnvDirCamYaw = Number.NaN;
  private readonly tmpCamForward = new THREE.Vector3();
  private swayingFoliage: Array<{ mesh: THREE.Mesh; phase: number; amp: number }> = [];
  private braziers: BrazierAnim[] = [];
  private ambientPixelFx: AmbientPixelFxItem[] = [];
  private lanterns: LanternAnim[] = [];
  private pillarRuneMats: THREE.MeshBasicMaterial[] = [];
  private fountainWaterMat: THREE.MeshBasicMaterial | null = null;
  private townFountain: TownFountain | null = null;
  private ambientBirds: AmbientBirdSystem | null = null;
  private arcaneRingMat: THREE.MeshBasicMaterial | null = null;
  private animParticles: AnimatedParticleGroup[] = [];
  private dustParticles: THREE.Points | null = null;
  private dustMat: THREE.PointsMaterial | null = null;
  private dustBasePositions: Float32Array | null = null;
  private foliageSystem: FoliageSystem | null = null;
  private waterSystem: WaterSystem | null = null;
  private currentSplatTexture: THREE.CanvasTexture | null = null;
  private currentSplatMask: GroundSplatMask | null = null;
  private graphicsQuality: GraphicsQuality = 'high';
  private elapsed = 0;

  constructor(private readonly assets: GameAssets) {
    this.footprintTex = assets.env.footprintDecal;
    this.footprintMat = new THREE.MeshBasicMaterial({
      map: this.footprintTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.footprintMesh = new THREE.InstancedMesh(this.footprintGeo, this.footprintMat, MAX_FOOTPRINTS);
    this.footprintMesh.count = 0;
    this.footprintMesh.frustumCulled = false;
    this.footprintMesh.renderOrder = 2;
    this.footprintGroup.add(this.footprintMesh);
    this.group.add(this.footprintGroup);
    this.loadZone(0, 0);
  }

  /** Dynamically scales instanced foliage, water, lights & motes across High / Medium / Low */
  setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.foliageSystem?.setQuality(quality);
    this.waterSystem?.setQuality(quality);
    this.townFountain?.setQuality(quality);
    this.ambientBirds?.setGraphicsQuality(quality);
    const dustCount = quality === 'high' ? 130 : quality === 'medium' ? 80 : 40;
    this.dustParticles?.geometry.setDrawRange(0, dustCount);
    this.footprintMesh.visible = quality !== 'low';
    if (quality === 'low') {
      this.clearFootprints();
    }
    for (const l of this.lanterns) {
      if (quality === 'low') {
        l.light.visible = false;
      } else {
        l.light.visible = l.light.intensity > 0.01;
      }
    }
  }

  /**
   * Deterministic zone terrain height query `y = getTerrainHeight(x, z)`.
   * Returns stepped multi-elevation heights (`0m -> 1.5m -> 3.0m`, stone stair ramps,
   * wooden bridge arch) for Emerald Meadow (Hunting Zone 1) and `0` for all flat zones.
   */
  getTerrainHeight(x: number, z: number): number {
    if (this.currentZone.theme === 'meadow') {
      return getEmeraldMeadowTerrainHeight(x, z);
    }
    return 0;
  }

  /** Returns all registered climbable wooden ladders in the active zone. */
  getLadders(): readonly ActiveLadder[] {
    return this.ladders;
  }

  /** Finds a climbable wooden ladder within interaction range of `worldPos`, if any. */
  findNearbyLadder(worldPos: THREE.Vector3): NearbyLadderInfo | null {
    for (let i = 0; i < this.ladders.length; i++) {
      const l = this.ladders[i];
      const rSq = l.interactRadius * l.interactRadius;

      const bdx = worldPos.x - l.bottomPos.x;
      const bdz = worldPos.z - l.bottomPos.z;
      if (bdx * bdx + bdz * bdz <= rSq && Math.abs(worldPos.y - l.bottomPos.y) < 1.35) {
        return { ladder: l, direction: 'up', promptText: 'Climb Up' };
      }

      const tdx = worldPos.x - l.topPos.x;
      const tdz = worldPos.z - l.topPos.z;
      if (tdx * tdx + tdz * tdz <= rSq && Math.abs(worldPos.y - l.topPos.y) < 1.35) {
        return { ladder: l, direction: 'down', promptText: 'Climb Down' };
      }
    }
    return null;
  }

  getSpawnPointForArrival(enteredFromDir?: PortalDirection): {
    position: THREE.Vector3;
    facing: THREE.Vector3;
  } {
    const inset = this.arenaHalfSize - 11.5;

    // Determine which map edge to place the hero on
    let arriveEdge: PortalDirection | null = null;
    if (enteredFromDir) {
      arriveEdge = getOppositePortalDirection(enteredFromDir);
    } else if (!this.currentZone.isSafeZone) {
      // Fast-traveling or loading into a hunting zone spawns safely at its Town-facing entrance gate!
      const townPortal =
        this.currentZone.portals.find((p) => p.targetX === 0 && p.targetY === 0) ??
        this.currentZone.portals[0];
      arriveEdge = townPortal?.direction ?? null;
    }

    if (!arriveEdge) {
      // Aetheria Town (0, 0): Grand Alun-Alun south terrace facing the fountain & districts
      return {
        position: new THREE.Vector3(0, 0.08, 7.2),
        facing: new THREE.Vector3(0, 0, -1),
      };
    }
    if (arriveEdge === 'south') {
      return { position: new THREE.Vector3(0, 0.08, inset), facing: new THREE.Vector3(0, 0, -1) };
    }
    if (arriveEdge === 'north') {
      return { position: new THREE.Vector3(0, 0.08, -inset), facing: new THREE.Vector3(0, 0, 1) };
    }
    if (arriveEdge === 'west') {
      return { position: new THREE.Vector3(-inset, 0.08, 0), facing: new THREE.Vector3(1, 0, 0) };
    }
    return { position: new THREE.Vector3(inset, 0.08, 0), facing: new THREE.Vector3(-1, 0, 0) };
  }

  loadZone(gridX: number, gridY: number, dayNight?: DayNightState): ZoneDefinition {
    this.disposeCurrentZone();
    this.clearFootprints();

    const zone = getZoneDef(gridX, gridY);
    this.currentZone = zone;
    this.arenaHalfSize = zone.halfSize;

    this.obstacles = [];
    this.boxObstacles = [];
    this.portals = [];
    this.ladders = [];
    this.minimapBuildings = [];
    this.billboardProps = [];
    this.directionalEnvSprites = [];
    this.lastBillboardCamYaw = Number.NaN;
    this.lastEnvDirCamYaw = Number.NaN;
    this.swayingFoliage = [];
    this.braziers = [];
    this.ambientPixelFx = [];
    this.lanterns = [];
    this.pillarRuneMats = [];
    this.animParticles = [];
    this.fountainWaterMat = null;
    this.townFountain = null;
    this.arcaneRingMat = null;

    const zg = new THREE.Group();
    this.zoneGroup = zg;
    this.group.add(zg);

    if (zone.theme === 'town') {
      buildGrandAetheriaTown({
        assets: this.assets,
        zg,
        obstacles: this.obstacles,
        boxObstacles: this.boxObstacles,
        minimapBuildings: this.minimapBuildings,
        billboardProps: this.billboardProps,
        instancedBillboards: this.instancedBillboards,
        directionalEnvSprites: this.directionalEnvSprites,
        swayingFoliage: this.swayingFoliage,
        lanterns: this.lanterns,
        setTownFountain: (f) => {
          this.townFountain = f;
        },
        setArcaneRingMat: (m) => {
          this.arcaneRingMat = m;
        },
        setGroundSplat: (splat) => {
          this.currentSplatTexture = splat.splatTexture;
          this.currentSplatMask = splat.mask;
        },
        addAnimatedParticles: (pts, basePositions, kind) => {
          this.animParticles.push({ pts, basePositions, kind });
        },
        addLanternPost: (g, lx, lz, idx, warm) => this.addLanternPost(g, lx, lz, idx, warm),
        addAmbientPixelFx: (g, id, opts) => this.addAmbientPixelFx(g, id, opts),
      });
      this.ambientBirds = new AmbientBirdSystem(this.graphicsQuality);
      zg.add(this.ambientBirds.group);
    } else if (zone.theme === 'meadow') {
      this.buildEmeraldMeadow(zg);
    } else if (zone.theme === 'woods') {
      this.buildWhisperingWoods(zg);
    } else if (zone.theme === 'crimson') {
      this.buildCrimsonRuins(zg);
    } else if (zone.theme === 'caldera') {
      this.buildObsidianCaldera(zg);
    } else {
      this.buildMistyHighlands(zg);
    }

    this.buildPortals(zg, zone);

    // GPU-Instanced wind-swaying grass/ferns/wildflowers or obsidian shards (1–2 draw calls per zone)
    if (this.currentSplatMask) {
      const portalPositions = this.portals.map((p) => ({ x: p.position.x, z: p.position.z }));
      if (zone.theme === 'town') {
        // Strict edge-anchored town landscaping ONLY (along fences, building/stall foundations, and tree bases)
        // Zero mid-lawn dark weed scatter, with >= 0.6m exclusion buffer around all stone walkways & NPC hubs.
        const boxes = this.boxObstacles;
        const circles = this.obstacles;
        const splatMask = this.currentSplatMask;
        this.foliageSystem = new FoliageSystem(
          this.assets,
          {
            biome: 'meadow',
            spread: 59,
            grassCount: 240,
            flowerCount: 95,
            seed: 4401,
            splatMask,
            boxObstacles: boxes,
            circleObstacles: circles,
            portalPositions,
            extraExclude: (x, z) => {
              // Strict path/plaza exclusion with >= 0.6m buffer padding
              const buf = 0.65;
              if (
                !splatMask.isGrassArea(x, z, 0.14) ||
                !splatMask.isGrassArea(x + buf, z, 0.14) ||
                !splatMask.isGrassArea(x - buf, z, 0.14) ||
                !splatMask.isGrassArea(x, z + buf, 0.14) ||
                !splatMask.isGrassArea(x, z - buf, 0.14)
              ) {
                return true;
              }
              // Exclude central plaza & NPC standing zones
              if (Math.hypot(x, z) < 10.5) return true;
              if (Math.hypot(x, z - 24) < 4.5) return true;
              if (Math.hypot(x + 26, z + 20) < 5.5) return true;
              if (Math.hypot(x - 26, z + 20) < 5.5) return true;

              // Allow ONLY near architectural anchors:
              // 1) Perimeter fences (|x| >= 53 or |z| >= 53)
              if (Math.abs(x) >= 53 || Math.abs(z) >= 53) return false;
              // 2) Beside/behind buildings & market stalls (within 2.4m of any boxObstacle)
              for (let i = 0; i < boxes.length; i++) {
                const b = boxes[i];
                const dx = Math.max(b.minX - x, 0, x - b.maxX);
                const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
                const d = Math.hypot(dx, dz);
                if (d >= 0.45 && d <= 2.4) return false;
              }
              // 3) Clustered lightly around tree trunks & streetlamp bases
              for (let i = 0; i < circles.length; i++) {
                const c = circles[i];
                const d = Math.hypot(x - c.x, z - c.z) - c.radius;
                if (d >= 0.35 && d <= 1.75) return false;
              }
              // Reject all open mid-lawn spots
              return true;
            },
            grassScale: 0.56,
            flowerScale: 0.54,
          },
          this.graphicsQuality,
        );
      } else if (zone.theme === 'meadow') {
        this.foliageSystem = new FoliageSystem(
          this.assets,
          {
            biome: 'meadow',
            spread: 64,
            grassCount: 1450,
            flowerCount: 360,
            seed: 7011,
            splatMask: this.currentSplatMask,
            boxObstacles: this.boxObstacles,
            circleObstacles: this.obstacles,
            portalPositions,
            extraExclude: (x, z) => isEmeraldMeadowElevationFeature(x, z),
            getTerrainHeight: (x, z) => this.getTerrainHeight(x, z),
            grassScale: 0.72,
            flowerScale: 0.68,
          },
          this.graphicsQuality,
        );
      } else if (zone.theme === 'woods') {
        this.foliageSystem = new FoliageSystem(
          this.assets,
          {
            biome: 'woods',
            spread: 63,
            grassCount: 1100,
            flowerCount: 320,
            seed: 8831,
            splatMask: this.currentSplatMask,
            boxObstacles: this.boxObstacles,
            circleObstacles: this.obstacles,
            portalPositions,
            grassScale: 0.82,
            flowerScale: 0.7,
          },
          this.graphicsQuality,
        );
      } else if (zone.theme === 'crimson') {
        this.foliageSystem = new FoliageSystem(
          this.assets,
          {
            biome: 'crimson',
            spread: 62,
            grassCount: 720,
            flowerCount: 180,
            seed: 9123,
            splatMask: this.currentSplatMask,
            boxObstacles: this.boxObstacles,
            circleObstacles: this.obstacles,
            portalPositions,
            extraExclude: (x, z) => Math.hypot(x, z - 14) < 16.5,
            grassScale: 0.68,
            flowerScale: 0.62,
          },
          this.graphicsQuality,
        );
      } else if (zone.theme === 'highlands') {
        this.foliageSystem = new FoliageSystem(
          this.assets,
          {
            biome: 'highlands',
            spread: 62,
            grassCount: 820,
            flowerCount: 220,
            seed: 9547,
            splatMask: this.currentSplatMask,
            boxObstacles: this.boxObstacles,
            circleObstacles: this.obstacles,
            portalPositions,
            extraExclude: (x, z) => Math.hypot(x + 18, z) < 18.5,
            grassScale: 0.72,
            flowerScale: 0.66,
          },
          this.graphicsQuality,
        );
      } else if (zone.theme === 'caldera') {
        this.foliageSystem = new FoliageSystem(
          this.assets,
          {
            biome: 'caldera',
            spread: 62,
            grassCount: 380,
            flowerCount: 0,
            seed: 9917,
            splatMask: this.currentSplatMask,
            boxObstacles: this.boxObstacles,
            circleObstacles: this.obstacles,
            portalPositions,
            extraExclude: (x, z) => Math.hypot(x + 22, z + 18) < 20.0,
          },
          this.graphicsQuality,
        );
      }
      if (this.foliageSystem) {
        zg.add(this.foliageSystem.group);
      }
    }

    this.buildAmbientMotes(zg, zone.halfSize);

    if (dayNight) {
      this.applyDayNight(dayNight);
    }
    return zone;
  }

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
  // (0, -1) EMERALD MEADOW — 140×140 LV. 1-10 SUNLIT GRASSLANDS
  // ============================================================================
  private buildEmeraldMeadow(zg: THREE.Group): void {
    // Seamless Splatmap-Blended Multi-Elevation Meadow Ground (200×200):
    // Smoothly blends lush sunlit grass, mossy pockets, winding dirt hunting trails & pond shoreline.
    const meadowSplat = buildEmeraldMeadowSplatGround(this.assets);
    zg.add(meadowSplat.mesh);
    this.currentSplatTexture = meadowSplat.splatTexture;
    this.currentSplatMask = meadowSplat.mask;

    // 3-Tier Sculpted Cliff Walls (0m -> 1.5m -> 3.0m), Stone Stairs, Wooden Bridge & Climbable Ladders
    buildEmeraldMeadowElevationStructures(zg, this.boxObstacles, this.ladders);

    // Animated Semi-Realistic HD-2D River, Plunge Pond, Curved Multi-Layer Waterfalls & Bank Dressing
    this.waterSystem = new WaterSystem(this.graphicsQuality);
    zg.add(this.waterSystem.group);

    // Meadow Pond collision & subtle water ripples FX (water surface itself is rendered by WaterSystem)
    this.addAmbientPixelFx(zg, 'water/ripples', {
      variant: 'meadow-pond',
      x: -27,
      y: -0.05,
      z: 10.5,
      worldHeight: 11.5,
      mode: 'ground',
      fps: 10,
      opacity: 0.45,
      bakeOpts: { palette: CLASS_FX_PALETTES.waterSparkle, fps: 10, maxFrames: 16 },
    });
    this.obstacles.push({ x: -27, z: 10.5, radius: 9.5 });

    // Pond-Edge Reeds ringing the shoreline (uses public/environment/plants/reeds.png if present)
    this.addPondReeds(zg, -28, 10, 10.2, 14);

    // Wooden Pasture Fences near South Entrance & East Meadow
    this.addWoodenFenceRow(zg, -18, 42, 6, 0);
    this.addWoodenFenceRow(zg, 18, 42, 6, 0);
    this.addWoodenFenceRow(zg, 34, 26, 5, Math.PI / 2);

    // Wooden Signpost near South Gate
    this.addWoodenSignpost(zg, -5.2, 54);

    // Perimeter cliffs (N, W, E)
    this.addCliffBlocks(zg, [
      [0, 3.2, -73.5, 152, 6.4, 7],
      [-73.5, 2.8, 0, 7, 5.6, 150],
      [73.5, 2.8, 0, 7, 5.6, 150],
    ]);

    // Mossy Boulders & Oak/Pine Trees (planted cleanly across all 3 elevation tiers, excluding river/cliffs/stairs)
    this.addInstancedBoulders(
      zg,
      26,
      1103,
      14,
      62,
      (x, z) => isEmeraldMeadowElevationFeature(x, z),
      'mossy-boulder',
    );
    this.addInstancedTrees(
      zg,
      46,
      2207,
      '#2d7a3c',
      '#3c994a',
      (x, z) => Math.abs(x) < 9 || isEmeraldMeadowElevationFeature(x, z),
      ['oak-tree', 'pine-tree'],
    );
  }

  // ============================================================================
  // (1, 0) WHISPERING WOODS — 140×140 LV. 11-20 AUTUMN & EMERALD FOREST
  // ============================================================================
  private buildWhisperingWoods(zg: THREE.Group): void {
    const envManual = this.assets.envManual;
    const woodsSplat = buildWhisperingWoodsSplatGround(this.assets);
    zg.add(woodsSplat.mesh);
    this.currentSplatTexture = woodsSplat.splatTexture;
    this.currentSplatMask = woodsSplat.mask;

    // Scenic Winding Dirt Forest Trail from West Town Gate (-62, 0) -> Central Ancient Shrine Clearing (10, 0) -> Deep Woods
    const makePathMat = (w: number, d: number, polyFactor = -3) => {
      const mat =
        envManual.createTiledMaterial('ground', ['stone-path', 'town-cobble'], w / 4.0, d / 4.0, {
          tintHex: '#b8ccb4',
          roughness: 0.88,
          metalness: 0.04,
          polygonOffset: true,
          polygonOffsetFactor: polyFactor,
          polygonOffsetUnits: polyFactor,
        }) ?? makeTilesetMaterial(this.assets.env.cobbleTileset, 0.1, 0.88, 0.05, '#869982');
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = polyFactor;
      mat.polygonOffsetUnits = polyFactor;
      return mat;
    };

    this.addWindingRoadRibbon(
      zg,
      [
        [-62, 0],
        [-42, -5.5],
        [-18, 4.5],
        [10, 0],
        [34, -4.0],
        [52, 2.0],
      ],
      7.2,
      'dirt-path',
      { tintHex: '#9ba388', tileSize: 4.2, polyFactor: -2, renderOrder: 2 },
    );

    const centralGlade = new THREE.Mesh(
      new THREE.CircleGeometry(17.0, 28),
      makePathMat(34, 34, -3),
    );
    centralGlade.rotation.x = -Math.PI / 2;
    centralGlade.position.set(10, 0.015, 0);
    centralGlade.receiveShadow = true;
    centralGlade.renderOrder = 3;
    zg.add(centralGlade);

    // Ancient Carved Rune Monoliths around the Central Woodland Shrine
    this.addAncientPillars(
      zg,
      [
        { x: -4, z: -14, h: 4.8 },
        { x: 24, z: -14, h: 5.0 },
        { x: -4, z: 14, h: 4.6 },
        { x: 24, z: 14, h: 4.8 },
        { x: 42, z: -26, h: 5.2 },
        { x: 42, z: 26, h: 5.2 },
      ],
      ['stone-monolith'],
    );

    // Glowing Forest Mushrooms & Fallen Mossy Logs (auto-swaps to fallen-log.png & glowing-mushroom.png)
    const rand = makeSeededRand(4419);
    const manualLog = envManual.createSharedSpriteTemplate({
      category: 'props',
      name: 'fallen-log',
      baseHeight: 2.0,
      baseShadowRadius: 1.55,
      shadowOpacity: 0.34,
    });
    const manualMush = envManual.createSharedSpriteTemplate({
      category: 'plants',
      name: 'glowing-mushroom',
      baseHeight: 1.15,
      baseShadowRadius: 0.45,
      shadowOpacity: 0.25,
      emissive: '#38ffd0',
      emissiveIntensity: 0.32,
    });

    const logGeo = manualLog ? null : new THREE.CylinderGeometry(0.65, 0.72, 5.4, 8);
    if (logGeo) logGeo.rotateZ(Math.PI / 2);
    const logMat = manualLog
      ? null
      : new THREE.MeshStandardMaterial({ color: '#4f3a26', roughness: 0.92 });
    const logInst = logGeo && logMat ? new THREE.InstancedMesh(logGeo, logMat, 14) : null;

    const mushCapGeo = manualMush ? null : new THREE.ConeGeometry(0.45, 0.32, 7);
    const mushCapMat = manualMush ? null : new THREE.MeshBasicMaterial({ color: '#5effc9' });
    const mushInst =
      mushCapGeo && mushCapMat ? new THREE.InstancedMesh(mushCapGeo, mushCapMat, 36) : null;
    const dummy = new THREE.Object3D();

    let logsPlaced = 0;
    for (let i = 0; i < 14; i++) {
      const lx = -48 + rand() * 98;
      const lz = -54 + rand() * 108;
      if (Math.abs(lz) < 8) continue;
      const rot = rand() * Math.PI;
      const sc = 0.85 + rand() * 0.45;
      if (manualLog) {
        const built = manualLog.spawn(lx, lz, sc, 0, rot * 2);
        zg.add(built.mesh);
        if (built.shadowMesh) zg.add(built.shadowMesh);
        this.billboardProps.push(built.mesh);
        if (built.directional) this.directionalEnvSprites.push(built.directional);
      } else if (logInst) {
        dummy.position.set(lx, 0.48, lz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        logInst.setMatrixAt(logsPlaced, dummy.matrix);
      }
      this.obstacles.push({ x: lx, z: lz, radius: 1.5 });
      logsPlaced++;
    }

    for (let i = 0; i < 36; i++) {
      const mx = -54 + rand() * 108;
      const mz = -56 + rand() * 112;
      const rot = rand() * Math.PI;
      const sc = 0.75 + rand() * 0.8;
      if (manualMush) {
        const built = manualMush.spawn(mx, mz, sc, 0, rot * 2);
        zg.add(built.mesh);
        if (built.shadowMesh) zg.add(built.shadowMesh);
        this.billboardProps.push(built.mesh);
        if (built.directional) this.directionalEnvSprites.push(built.directional);
      } else if (mushInst) {
        dummy.position.set(mx, 0.34, mz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        mushInst.setMatrixAt(i, dummy.matrix);
      }
    }
    if (logInst) {
      logInst.count = logsPlaced;
      logInst.castShadow = true;
      logInst.receiveShadow = true;
      zg.add(logInst);
    }
    if (mushInst) {
      zg.add(mushInst);
    }

    this.addLanternPost(zg, -52, -4.5, 0);
    this.addLanternPost(zg, -52, 4.5, 1);

    this.addCliffBlocks(zg, [
      [0, 3.4, -73.5, 152, 6.8, 7],
      [73.5, 3.2, 0, 7, 6.4, 150],
      [0, 3.0, 73.5, 152, 6.0, 7],
    ]);

    // Multi-tone Deep Green & Autumn Amber Forest Canopy
    this.addInstancedTrees(
      zg,
      42,
      3301,
      '#1d5c3a',
      '#2c7d4b',
      (x, z) => Math.abs(z) < 9 && x < 26,
      ['pine-tree'],
    );
    this.addInstancedTrees(
      zg,
      26,
      3389,
      '#a65424',
      '#d47f2a',
      (x, z) => Math.abs(z) < 9 && x < 26,
      ['autumn-tree'],
    );
    this.addInstancedBoulders(
      zg,
      22,
      3411,
      16,
      62,
      (_x, z) => Math.abs(z) < 8,
      'mossy-boulder',
    );
    this.addWildFoliage(zg, 95, 8831, 62);
  }

  // ============================================================================
  // (0, 1) CRIMSON RUINS — 140×140 LV. 21-30 WARLORD STRONGHOLD (BOSS ZONE)
  // ============================================================================
  private buildCrimsonRuins(zg: THREE.Group): void {
    const envManual = this.assets.envManual;
    const crimsonSplat = buildCrimsonRuinsSplatGround(this.assets);
    zg.add(crimsonSplat.mesh);
    this.currentSplatTexture = crimsonSplat.splatTexture;
    this.currentSplatMask = crimsonSplat.mask;

    // Grand Circular Warlord Boss Arena at (0, 14) + Scenic Winding Ash-Dirt Approach from North Town Gate
    const makeArenaMat = (w: number, d: number, polyFactor = -3) => {
      const mat =
        envManual.createTiledMaterial('ground', ['stone-path', 'ruins-basalt', 'town-cobble'], w / 4.2, d / 4.2, {
          tintHex: '#8d7572',
          roughness: 0.85,
          metalness: 0.07,
          polygonOffset: true,
          polygonOffsetFactor: polyFactor,
          polygonOffsetUnits: polyFactor,
        }) ?? makeTilesetMaterial(this.assets.env.cobbleTileset, 0.13, 0.85, 0.08, '#665350');
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = polyFactor;
      mat.polygonOffsetUnits = polyFactor;
      return mat;
    };

    // Scenic winding scorched dirt road from North Portal (0, -62) curving to Warlord Boss Arena (0, 14)
    this.addWindingRoadRibbon(
      zg,
      [
        [0, -62],
        [-5.0, -44],
        [4.8, -24],
        [-2.8, -8],
        [0, 14],
      ],
      7.2,
      'dirt-path',
      { tintHex: '#9c776e', tileSize: 4.2, polyFactor: -2, renderOrder: 2 },
    );

    const bossArena = new THREE.Mesh(
      new THREE.CircleGeometry(21.0, 32),
      makeArenaMat(42, 42, -3),
    );
    bossArena.rotation.x = -Math.PI / 2;
    bossArena.position.set(0, 0.015, 14);
    bossArena.receiveShadow = true;
    bossArena.renderOrder = 3;
    zg.add(bossArena);

    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: this.assets.vfx.arcaneCircle,
      color: '#ff5138',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const bossRune = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), this.arcaneRingMat);
    bossRune.rotation.x = -Math.PI / 2;
    bossRune.position.set(0, 0.03, 14);
    bossRune.renderOrder = 4;
    zg.add(bossRune);

    // Broken Stone Pillars & Ruined Wall Segments framing the Boss Arena & Stronghold
    this.addAncientPillars(
      zg,
      [
        { x: -18, z: -2, h: 5.2 },
        { x: 18, z: -2, h: 5.2 },
        { x: -18, z: 30, h: 5.4 },
        { x: 18, z: 30, h: 5.4 },
        { x: -38, z: -24, h: 4.5 },
        { x: 38, z: -24, h: 4.5 },
        { x: -38, z: 36, h: 4.2 },
        { x: 38, z: 36, h: 4.2 },
      ],
      ['ruined-pillar'],
    );

    // Ruined fortress wall fragments
    const ruinWallMat =
      envManual.createTiledMaterial('buildings', ['ruined-wall', 'stone-wall'], 3.5, 1.0, {
        tintHex: '#8c7572',
        roughness: 0.9,
        metalness: 0.05,
      }) ?? makeTilesetMaterial(this.assets.env.cliffWallTileset, 0.14, 0.9, 0.06, '#5c4946');
    const ruinWalls: Array<[number, number, number, number]> = [
      [-30, -38, 12, 2.0],
      [30, -38, 12, 2.0],
      [-44, 6, 2.0, 14],
      [44, 6, 2.0, 14],
      [-26, 48, 14, 2.0],
      [26, 48, 14, 2.0],
    ];
    for (const [rx, rz, rw, rd] of ruinWalls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(rw, 3.2, rd), ruinWallMat);
      m.position.set(rx, 1.6, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      zg.add(m);
      this.boxObstacles.push({
        minX: rx - rw * 0.5 - 0.3,
        maxX: rx + rw * 0.5 + 0.3,
        minZ: rz - rd * 0.5 - 0.3,
        maxZ: rz + rd * 0.5 + 0.3,
      });
    }

    // Burning Iron Braziers around the Boss Arena & North Approach
    this.addBraziers(zg, [
      [-12, 0],
      [12, 0],
      [-12, 28],
      [12, 28],
      [-6, -38],
      [6, -38],
    ]);

    this.addCliffBlocks(
      zg,
      [
        [-73.5, 3.6, 0, 7, 7.2, 150],
        [73.5, 3.6, 0, 7, 7.2, 150],
        [0, 3.8, 73.5, 152, 7.6, 7],
      ],
      ['ruined-wall', 'stone-wall'],
    );

    // Scorched Trees & Basalt Boulders
    this.addInstancedTrees(
      zg,
      26,
      5501,
      '#3b2926',
      '#523832',
      (x, z) => Math.hypot(x, z - 14) < 25 || Math.abs(x) < 10,
      ['scorched-tree'],
    );
    this.addInstancedBoulders(
      zg,
      30,
      5603,
      24,
      64,
      (x, z) => Math.hypot(x, z - 14) < 24,
      'highland-crag',
    );
  }

  // ============================================================================
  // (-1, 0) MISTY HIGHLANDS — 140×140 LV. 31-40 CRYSTAL PEAKS (BOSS ZONE)
  // ============================================================================
  private buildMistyHighlands(zg: THREE.Group): void {
    const envManual = this.assets.envManual;
    const highlandsSplat = buildMistyHighlandsSplatGround(this.assets);
    zg.add(highlandsSplat.mesh);
    this.currentSplatTexture = highlandsSplat.splatTexture;
    this.currentSplatMask = highlandsSplat.mask;

    const makeRidgeMat = (w: number, d: number, polyFactor = -3) => {
      const mat =
        envManual.createTiledMaterial('ground', ['stone-path', 'town-cobble', 'highlands-rock'], w / 4.2, d / 4.2, {
          tintHex: '#a5b2d6',
          roughness: 0.9,
          metalness: 0.05,
          polygonOffset: true,
          polygonOffsetFactor: polyFactor,
          polygonOffsetUnits: polyFactor,
        }) ?? makeTilesetMaterial(this.assets.env.dirtArenaTileset, 0.1, 0.9, 0.06, '#7f89a6');
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = polyFactor;
      mat.polygonOffsetUnits = polyFactor;
      return mat;
    };

    // Scenic winding highland dirt trail from East Portal (62, 0) curving into Highland Boss Sanctum (-18, 0)
    this.addWindingRoadRibbon(
      zg,
      [
        [62, 0],
        [42, 5.2],
        [20, -4.8],
        [2, 3.2],
        [-18, 0],
      ],
      6.8,
      'dirt-path',
      { tintHex: '#aeb7cf', tileSize: 4.2, polyFactor: -2, renderOrder: 2 },
    );

    // Highland Guardian Boss Sanctum Arena at (-18, 0)
    const sanctum = new THREE.Mesh(
      new THREE.CircleGeometry(21.0, 32),
      makeRidgeMat(42, 42, -3),
    );
    sanctum.rotation.x = -Math.PI / 2;
    sanctum.position.set(-18, 0.015, 0);
    sanctum.receiveShadow = true;
    sanctum.renderOrder = 3;
    zg.add(sanctum);

    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: this.assets.vfx.arcaneCircle,
      color: '#a878ff',
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), this.arcaneRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-18, 0.03, 0);
    ring.renderOrder = 4;
    zg.add(ring);

    // Glowing Cyan & Amethyst Crystal Clusters across the Highlands
    // (auto-swaps to public/environment/rocks/crystal-cluster.png if present)
    const manualCrystalA = envManual.createSharedSpriteTemplate({
      category: 'rocks',
      name: 'crystal-cluster',
      baseHeight: 3.5,
      baseShadowRadius: 1.05,
      shadowOpacity: 0.34,
      emissive: '#6b3fd9',
      emissiveIntensity: 0.25,
    });
    const manualCrystalB = envManual.createSharedSpriteTemplate({
      category: 'rocks',
      name: 'crystal-cluster',
      baseHeight: 3.5,
      baseShadowRadius: 1.05,
      shadowOpacity: 0.34,
      tintHex: '#d8f8ff',
      emissive: '#1c94c9',
      emissiveIntensity: 0.28,
    });

    const rand = makeSeededRand(9901);
    let cInstA: THREE.InstancedMesh | null = null;
    let cInstB: THREE.InstancedMesh | null = null;
    const dummy = new THREE.Object3D();

    if (!manualCrystalA || !manualCrystalB) {
      const crystalGeo = new THREE.OctahedronGeometry(0.95, 0);
      crystalGeo.scale(0.72, 2.35, 0.72);
      const amethystMat = new THREE.MeshStandardMaterial({
        color: '#a57cff',
        emissive: new THREE.Color('#6b3fd9'),
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.25,
      });
      const cyanMat = new THREE.MeshStandardMaterial({
        color: '#6ce8ff',
        emissive: new THREE.Color('#1c94c9'),
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.25,
      });
      cInstA = new THREE.InstancedMesh(crystalGeo, amethystMat, 22);
      cInstB = new THREE.InstancedMesh(crystalGeo, cyanMat, 22);
    }

    for (let i = 0; i < 22; i++) {
      for (let variant = 0; variant < 2; variant++) {
        let cx = -58 + rand() * 114;
        let cz = -58 + rand() * 116;
        if (Math.hypot(cx + 18, cz) < 23 || (Math.abs(cz) < 9 && cx > 0)) {
          cz = cz >= 0 ? 32 + rand() * 24 : -32 - rand() * 24;
        }
        const s = 0.85 + rand() * 1.1;
        const rx = (rand() - 0.5) * 0.25;
        const ry = rand() * Math.PI;
        const rz = (rand() - 0.5) * 0.25;

        const tpl = variant === 0 ? manualCrystalA : manualCrystalB;
        if (tpl) {
          const built = tpl.spawn(cx, cz, s, 0, ry * 2);
          zg.add(built.mesh);
          if (built.shadowMesh) zg.add(built.shadowMesh);
          this.billboardProps.push(built.mesh);
          if (built.directional) this.directionalEnvSprites.push(built.directional);
        } else {
          const inst = variant === 0 ? cInstA! : cInstB!;
          dummy.position.set(cx, 1.5 * s, cz);
          dummy.rotation.set(rx, ry, rz);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        this.obstacles.push({ x: cx, z: cz, radius: 0.9 * s });
      }
    }
    if (cInstA && cInstB) {
      cInstA.castShadow = true;
      cInstB.castShadow = true;
      zg.add(cInstA, cInstB);
    }

    // Ancient Highland Arcane Shrines (Blender GLB) around the Boss Sanctum
    const highlandShrines: Array<{ x: number; z: number; scale: number }> = [
      { x: -34, z: -14, scale: 1.05 },
      { x: -34, z: 14, scale: 1.05 },
      { x: -2, z: -14, scale: 0.98 },
      { x: -2, z: 14, scale: 0.98 },
    ];
    for (const s of highlandShrines) {
      const facingSanctum = Math.atan2(-18 - s.x, -s.z);
      zg.add(
        modelLoader.spawn(GAME_MODEL_PATHS.highlandShrine, {
          x: s.x,
          y: 0,
          z: s.z,
          rotY: facingSanctum,
          scale: s.scale,
        }),
      );
      this.obstacles.push({ x: s.x, z: s.z, radius: 1.45 * s.scale });
    }

    // Grand Broken Gothic Sanctum Archway framing the East approach into the Boss Sanctum (walkable 4.6m center span)
    zg.add(
      modelLoader.spawn(GAME_MODEL_PATHS.highlandSanctumArch, {
        x: 4,
        y: 0,
        z: 0,
        rotY: Math.PI / 2,
      }),
    );
    // Exact side-pier collision footprints (center walkway at z in [-2.1, +2.1] stays 100% open)
    this.boxObstacles.push(
      { minX: 4 - 1.12, maxX: 4 + 1.12, minZ: -3.05 - 0.92, maxZ: -3.05 + 0.92 },
      { minX: 4 - 1.12, maxX: 4 + 1.12, minZ: 3.05 - 0.92, maxZ: 3.05 + 0.92 },
    );
    this.minimapBuildings.push({
      x: 4,
      z: 0,
      w: 2.2,
      d: 7.8,
      color: '#6b78a6',
      label: 'Sanctum Arch',
    });

    // Twin Ruined Highland Fortress Watchtowers flanking the Highland ridge road
    const highlandTowers: Array<{ x: number; z: number; rotY: number }> = [
      { x: 26, z: -24, rotY: 0 },
      { x: 26, z: 24, rotY: Math.PI },
    ];
    for (const tw of highlandTowers) {
      zg.add(
        modelLoader.spawn(GAME_MODEL_PATHS.highlandWatchtower, {
          x: tw.x,
          y: 0,
          z: tw.z,
          rotY: tw.rotY,
        }),
      );
      this.boxObstacles.push({
        minX: tw.x - 2.75,
        maxX: tw.x + 2.75,
        minZ: tw.z - 2.75,
        maxZ: tw.z + 2.75,
      });
      this.minimapBuildings.push({
        x: tw.x,
        z: tw.z,
        w: 5.5,
        d: 5.5,
        color: '#55608a',
        label: 'Watchtower',
      });
    }

    this.addCliffBlocks(zg, [
      [-73.5, 4.2, 0, 7, 8.4, 150],
      [0, 3.8, -73.5, 152, 7.6, 7],
      [-41, 3.6, 73.5, 68, 7.2, 7],
      [41, 3.6, 73.5, 68, 7.2, 7],
    ]);

    this.addInstancedTrees(
      zg,
      28,
      7711,
      '#335263',
      '#466f82',
      (x, z) => Math.hypot(x + 18, z) < 24 || (Math.abs(z) < 9 && x > 0),
      ['highland-pine'],
    );
    this.addInstancedBoulders(
      zg,
      28,
      7793,
      24,
      62,
      (x, z) => Math.hypot(x + 18, z) < 23,
      'highland-crag',
    );
  }

  // ============================================================================
  // (-1, 1) OBSIDIAN CALDERA — 140×140 LV. 41-50 VOLCANIC ENDGAME BOSS ZONE
  // ============================================================================
  private buildObsidianCaldera(zg: THREE.Group): void {
    const calderaSplat = buildObsidianCalderaSplatGround(this.assets);
    zg.add(calderaSplat.mesh);
    this.currentSplatTexture = calderaSplat.splatTexture;
    this.currentSplatMask = calderaSplat.mask;

    // Volcanic ash trail from North Portal (0, -62) curving south & west into the Northern Caldera Boss Arena (-22, -18)
    this.addWindingRoadRibbon(
      zg,
      [
        [0, -62],
        [4, -40],
        [-2, -20],
        [-22, -18],
      ],
      6.6,
      'dirt-path',
      { tintHex: '#4f4348', tileSize: 4.2, polyFactor: -2, renderOrder: 2 },
    );
    this.addWindingRoadRibbon(
      zg,
      [
        [4, -40],
        [14, -8],
        [8, 22],
        [-14, 38],
      ],
      6.0,
      'dirt-path',
      { tintHex: '#463b40', tileSize: 4.2, polyFactor: -2, renderOrder: 2 },
    );

    // Dedicated Northern Caldera Boss Arena at (-22, -18) for Ignis Overlord (Lv. 50)
    const arenaMat = new THREE.MeshStandardMaterial({
      color: '#2c2228',
      roughness: 0.9,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const bossCrater = new THREE.Mesh(new THREE.CircleGeometry(18.5, 32), arenaMat);
    bossCrater.rotation.x = -Math.PI / 2;
    bossCrater.position.set(-22, 0.015, -18);
    bossCrater.receiveShadow = true;
    bossCrater.renderOrder = 3;
    zg.add(bossCrater);

    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: this.assets.vfx.arcaneCircle,
      color: '#ff5222',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const bossRing = new THREE.Mesh(new THREE.PlaneGeometry(23, 23), this.arcaneRingMat);
    bossRing.rotation.x = -Math.PI / 2;
    bossRing.position.set(-22, 0.03, -18);
    bossRing.renderOrder = 4;
    zg.add(bossRing);

    // 1. Caldera Archways (Blender GLB) — Zone Entry & Boss Arena Gateway (walkable 4.8m center span)
    const arches: Array<{ x: number; z: number; rotY: number; label: string }> = [
      { x: 0, z: -48, rotY: 0, label: 'Caldera Gate' },
      { x: -4, z: -18, rotY: Math.PI / 2, label: 'Ignis Arena Gate' },
    ];
    for (const a of arches) {
      zg.add(
        modelLoader.spawn(GAME_MODEL_PATHS.calderaArch, {
          x: a.x,
          y: 0,
          z: a.z,
          rotY: a.rotY,
        }),
      );
      const isRotatedZ = Math.abs(Math.sin(a.rotY)) > 0.7;
      if (isRotatedZ) {
        this.boxObstacles.push(
          { minX: a.x - 1.15, maxX: a.x + 1.15, minZ: a.z - 3.95, maxZ: a.z - 2.15 },
          { minX: a.x - 1.15, maxX: a.x + 1.15, minZ: a.z + 2.15, maxZ: a.z + 3.95 },
        );
      } else {
        this.boxObstacles.push(
          { minX: a.x - 3.95, maxX: a.x - 2.15, minZ: a.z - 1.15, maxZ: a.z + 1.15 },
          { minX: a.x + 2.15, maxX: a.x + 3.95, minZ: a.z - 1.15, maxZ: a.z + 1.15 },
        );
      }
      this.minimapBuildings.push({
        x: a.x,
        z: a.z,
        w: isRotatedZ ? 2.3 : 7.8,
        d: isRotatedZ ? 7.8 : 2.3,
        color: '#a3442a',
        label: a.label,
      });
    }

    // 2. Obsidian Obelisks (Blender GLB) ringing the Ignis Boss Caldera & volcanic ridges
    const obelisks: Array<{ x: number; z: number; scale: number }> = [
      { x: -37, z: -31, scale: 1.08 },
      { x: -37, z: -5, scale: 1.08 },
      { x: -8, z: -32, scale: 1.0 },
      { x: -8, z: -4, scale: 1.0 },
      { x: 26, z: -26, scale: 1.05 },
      { x: 28, z: 24, scale: 1.05 },
    ];
    for (const ob of obelisks) {
      const rotY = Math.atan2(-22 - ob.x, -18 - ob.z);
      zg.add(
        modelLoader.spawn(GAME_MODEL_PATHS.obsidianObelisk, {
          x: ob.x,
          y: 0,
          z: ob.z,
          rotY,
          scale: ob.scale,
        }),
      );
      this.obstacles.push({ x: ob.x, z: ob.z, radius: 1.38 * ob.scale });
    }

    // 3. Magma Crystal Spires (Blender GLB) + warm lava-fissure point lights
    const crystalSpots: Array<[number, number, number]> = [
      [-46, 18, 1.15],
      [-34, 34, 1.05],
      [-14, 24, 0.95],
      [6, 12, 1.0],
      [22, -4, 1.1],
      [38, -14, 1.2],
      [42, 14, 1.1],
      [18, 40, 1.05],
      [-2, 46, 1.15],
      [-44, -42, 1.2],
    ];
    crystalSpots.forEach(([cx, cz, sc], idx) => {
      zg.add(
        modelLoader.spawn(GAME_MODEL_PATHS.magmaCrystal, {
          x: cx,
          y: 0,
          z: cz,
          rotY: idx * 1.15,
          scale: sc,
        }),
      );
      this.obstacles.push({ x: cx, z: cz, radius: 1.25 * sc });

      // Subtle warm crimson-orange point light on key fissures (capped for mobile FPS)
      if (idx < 4) {
        const light = new THREE.PointLight('#ff5a22', 2.4, 16, 1.6);
        light.position.set(cx, 1.8, cz);
        zg.add(light);
      }
    });

    // Warm crimson point light illuminating Ignis Overlord's Northern Caldera Crater
    const bossGlow = new THREE.PointLight('#ff461a', 3.2, 26, 1.4);
    bossGlow.position.set(-22, 3.2, -18);
    zg.add(bossGlow);

    // Rising glowing ember particles across the Obsidian Caldera
    const emberCount = 110;
    const emberPos = new Float32Array(emberCount * 3);
    const emberBase = new Float32Array(emberCount * 3);
    const eRand = makeSeededRand(9415);
    for (let i = 0; i < emberCount; i++) {
      const ex = (eRand() - 0.5) * 124;
      const ey = 0.25 + eRand() * 6.5;
      const ez = (eRand() - 0.5) * 124;
      emberPos[i * 3] = ex;
      emberPos[i * 3 + 1] = ey;
      emberPos[i * 3 + 2] = ez;
      emberBase[i * 3] = ex;
      emberBase[i * 3 + 1] = ey;
      emberBase[i * 3 + 2] = ez;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: '#ff7a33',
      size: 0.28,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const emberPts = new THREE.Points(emberGeo, emberMat);
    zg.add(emberPts);
    this.animParticles.push({ pts: emberPts, basePositions: emberBase, kind: 'ember' });

    // Perimeter volcanic obsidian cliffs (South, West, East + split North around portal)
    this.addCliffBlocks(zg, [
      [-41, 4.4, -73.5, 68, 8.8, 7],
      [41, 4.4, -73.5, 68, 8.8, 7],
      [0, 4.4, 73.5, 152, 8.8, 7],
      [-73.5, 4.4, 0, 7, 8.8, 150],
      [73.5, 4.4, 0, 7, 8.8, 150],
    ]);

    this.addInstancedBoulders(
      zg,
      24,
      9451,
      24,
      62,
      (x, z) => Math.hypot(x + 22, z + 18) < 22 || (Math.abs(x) < 10 && z < -30),
      'highland-crag',
    );
  }

  // ============================================================================
  // SHARED INSTANCED SCENERY & GLOWING DIRECTIONAL PORTALS
  // ============================================================================
  private addPondReeds(
    zg: THREE.Group,
    cx: number,
    cz: number,
    radius: number,
    count: number,
  ): void {
    const manualReeds = this.assets.envManual.createSharedSpriteTemplate({
      category: 'plants',
      name: 'reeds',
      baseHeight: 1.65,
      baseShadowRadius: 0.42,
      shadowOpacity: 0.24,
    });
    const rand = makeSeededRand(6143);

    if (manualReeds) {
      if (!manualReeds.is8Dir) {
        const placements: InstancedEnvPlacement[] = [];
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.22;
          const r = radius + (rand() - 0.5) * 1.1;
          const rx = cx + Math.cos(ang) * r;
          const rz = cz + Math.sin(ang) * r;
          const sc = 0.85 + rand() * 0.4;
          placements.push({ x: rx, y: 0, z: rz, scale: sc, phase: rand() * Math.PI * 2, swayAmp: 0.045 });
        }
        const batch = manualReeds.spawnInstancedBatch(placements);
        if (batch) {
          zg.add(batch.spriteMesh);
          if (batch.shadowMesh) zg.add(batch.shadowMesh);
          this.instancedBillboards.push(batch);
        }
        return;
      }
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.22;
        const r = radius + (rand() - 0.5) * 1.1;
        const rx = cx + Math.cos(ang) * r;
        const rz = cz + Math.sin(ang) * r;
        const sc = 0.85 + rand() * 0.4;
        const built = manualReeds.spawn(rx, rz, sc, 0, ang);
        zg.add(built.mesh);
        if (built.shadowMesh) zg.add(built.shadowMesh);
        this.billboardProps.push(built.mesh);
        if (built.directional) this.directionalEnvSprites.push(built.directional);
        this.swayingFoliage.push({ mesh: built.mesh, phase: rand() * Math.PI * 2, amp: 0.045 });
      }
      return;
    }

    // Lightweight procedural 3D reed stalks fallback
    const stalkGeo = new THREE.CylinderGeometry(0.04, 0.06, 1.35, 5);
    const stalkMat = new THREE.MeshStandardMaterial({ color: '#3c7a38', roughness: 0.9 });
    const tipGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.3, 5);
    const tipMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.92 });
    const stalkInst = new THREE.InstancedMesh(stalkGeo, stalkMat, count * 3);
    const tipInst = new THREE.InstancedMesh(tipGeo, tipMat, count);
    const dummy = new THREE.Object3D();

    let sIdx = 0;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const r = radius + (rand() - 0.5) * 1.1;
      const bx = cx + Math.cos(ang) * r;
      const bz = cz + Math.sin(ang) * r;
      for (let k = 0; k < 3; k++) {
        const ox = bx + (rand() - 0.5) * 0.55;
        const oz = bz + (rand() - 0.5) * 0.55;
        const hSc = 0.75 + rand() * 0.5;
        dummy.position.set(ox, 0.65 * hSc, oz);
        dummy.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI, (rand() - 0.5) * 0.16);
        dummy.scale.set(1, hSc, 1);
        dummy.updateMatrix();
        stalkInst.setMatrixAt(sIdx++, dummy.matrix);
        if (k === 0) {
          dummy.position.set(ox, 1.2 * hSc, oz);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          tipInst.setMatrixAt(i, dummy.matrix);
        }
      }
    }
    zg.add(stalkInst, tipInst);
  }

  private addInstancedTrees(
    zg: THREE.Group,
    count: number,
    seed: number,
    colorDark: string,
    colorLight: string,
    excludeFn: (x: number, z: number) => boolean,
    spriteNames: readonly string[] = ['oak-tree', 'pine-tree'],
  ): void {
    const rand = makeSeededRand(seed);
    const envManual = this.assets.envManual;

    // Collect any available manual 2.5D tree sprite templates for this biome
    const manualTemplates = spriteNames
      .map((name) =>
        envManual.createSharedSpriteTemplate({
          category: 'trees',
          name,
          baseHeight: 6.4,
          baseShadowRadius: 1.75,
          shadowOpacity: 0.34,
        }),
      )
      .filter((t): t is NonNullable<typeof t> => t !== null);

    let trunks: THREE.InstancedMesh | null = null;
    let crownsA: THREE.InstancedMesh | null = null;
    let crownsB: THREE.InstancedMesh | null = null;
    if (manualTemplates.length === 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 2.6, 7);
      const crownLowerGeo = new THREE.ConeGeometry(2.2, 3.4, 8);
      const crownUpperGeo = new THREE.ConeGeometry(1.55, 2.8, 8);

      const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d311b', roughness: 0.92 });
      const crownMatA = new THREE.MeshStandardMaterial({ color: colorDark, roughness: 0.88 });
      const crownMatB = new THREE.MeshStandardMaterial({ color: colorLight, roughness: 0.86 });

      trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      crownsA = new THREE.InstancedMesh(crownLowerGeo, crownMatA, count);
      crownsB = new THREE.InstancedMesh(crownUpperGeo, crownMatB, count);
    }
    const dummy = new THREE.Object3D();
    const treeBatches: InstancedEnvPlacement[][] = manualTemplates.map(() => []);

    let placed = 0;
    for (let attempt = 0; attempt < count * 5 && placed < count; attempt++) {
      const tx = -62 + rand() * 124;
      const tz = -62 + rand() * 124;
      if (excludeFn(tx, tz)) continue;
      if (Math.abs(tx) < 7 && Math.abs(tz) > 50) continue;
      if (Math.abs(tz) < 7 && Math.abs(tx) > 50) continue;

      const sc = 0.85 + rand() * 0.55;
      const rot = rand() * Math.PI * 2;
      const groundY = this.getTerrainHeight(tx, tz);

      if (manualTemplates.length > 0) {
        const tplIdx = placed % manualTemplates.length;
        const tpl = manualTemplates[tplIdx];
        if (!tpl.is8Dir) {
          treeBatches[tplIdx].push({ x: tx, y: groundY, z: tz, scale: sc, phase: rot, swayAmp: 0.014 });
        } else {
          const built = tpl.spawn(tx, tz, sc, groundY, rot);
          zg.add(built.mesh);
          if (built.shadowMesh) zg.add(built.shadowMesh);
          this.billboardProps.push(built.mesh);
          if (built.directional) this.directionalEnvSprites.push(built.directional);
          this.swayingFoliage.push({ mesh: built.mesh, phase: rot, amp: 0.014 });
        }
      } else if (trunks && crownsA && crownsB) {
        dummy.position.set(tx, groundY + 1.3 * sc, tz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(placed, dummy.matrix);

        dummy.position.set(tx, groundY + 3.6 * sc, tz);
        dummy.updateMatrix();
        crownsA.setMatrixAt(placed, dummy.matrix);

        dummy.position.set(tx, groundY + 5.4 * sc, tz);
        dummy.updateMatrix();
        crownsB.setMatrixAt(placed, dummy.matrix);
      }

      this.obstacles.push({ x: tx, z: tz, radius: 0.85 * sc });
      placed++;
    }
    for (let i = 0; i < manualTemplates.length; i++) {
      if (treeBatches[i].length > 0) {
        const batch = manualTemplates[i].spawnInstancedBatch(treeBatches[i]);
        if (batch) {
          zg.add(batch.spriteMesh);
          if (batch.shadowMesh) zg.add(batch.shadowMesh);
          this.instancedBillboards.push(batch);
        }
      }
    }
    if (trunks && crownsA && crownsB) {
      trunks.count = placed;
      crownsA.count = placed;
      crownsB.count = placed;
      trunks.castShadow = true;
      crownsA.castShadow = true;
      crownsB.castShadow = true;
      zg.add(trunks, crownsA, crownsB);
    }
  }

  private addInstancedBoulders(
    zg: THREE.Group,
    count: number,
    seed: number,
    minDistCenter: number,
    maxCoord: number,
    excludeFn: (x: number, z: number) => boolean,
    spriteName = 'mossy-boulder',
  ): void {
    const rand = makeSeededRand(seed);
    const manualBoulder = this.assets.envManual.createSharedSpriteTemplate({
      category: 'rocks',
      name: spriteName,
      baseHeight: 2.35,
      baseShadowRadius: 1.25,
      shadowOpacity: 0.34,
    });

    let inst: THREE.InstancedMesh | null = null;
    if (!manualBoulder) {
      const geo = new THREE.DodecahedronGeometry(1.15, 0);
      const mat = makeTilesetMaterial(this.assets.env.boulderTileset, 0.14, 0.92, 0.03);
      inst = new THREE.InstancedMesh(geo, mat, count);
    }
    const dummy = new THREE.Object3D();
    const boulderPlacements: InstancedEnvPlacement[] = [];

    let placed = 0;
    for (let i = 0; i < count * 5 && placed < count; i++) {
      const bx = (rand() * 2 - 1) * maxCoord;
      const bz = (rand() * 2 - 1) * maxCoord;
      if (Math.hypot(bx, bz) < minDistCenter) continue;
      if (excludeFn(bx, bz)) continue;
      if (Math.abs(bx) < 6 && Math.abs(bz) > 48) continue;
      if (Math.abs(bz) < 6 && Math.abs(bx) > 48) continue;

      const s = 0.8 + rand() * 0.9;
      const rot = rand() * Math.PI * 2;
      const groundY = this.getTerrainHeight(bx, bz);
      if (manualBoulder) {
        if (!manualBoulder.is8Dir) {
          boulderPlacements.push({ x: bx, y: groundY, z: bz, scale: s, phase: 0, swayAmp: 0 });
        } else {
          const built = manualBoulder.spawn(bx, bz, s, groundY, rot);
          zg.add(built.mesh);
          if (built.shadowMesh) zg.add(built.shadowMesh);
          this.billboardProps.push(built.mesh);
          if (built.directional) this.directionalEnvSprites.push(built.directional);
        }
      } else if (inst) {
        dummy.position.set(bx, groundY + s * 0.55, bz);
        dummy.rotation.set(0.2, rot, 0.15);
        dummy.scale.set(s * 1.18, s * 0.78, s);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
      }
      this.obstacles.push({ x: bx, z: bz, radius: s * 1.1 });
      placed++;
    }
    if (manualBoulder && boulderPlacements.length > 0) {
      const batch = manualBoulder.spawnInstancedBatch(boulderPlacements);
      if (batch) {
        zg.add(batch.spriteMesh);
        if (batch.shadowMesh) zg.add(batch.shadowMesh);
        this.instancedBillboards.push(batch);
      }
    }
    if (inst) {
      inst.count = placed;
      inst.castShadow = true;
      inst.receiveShadow = true;
      zg.add(inst);
    }
  }

  private addWoodenFenceRow(
    zg: THREE.Group,
    startX: number,
    startZ: number,
    segments: number,
    rotY: number,
  ): void {
    const step = 2.35; // Interlocks 2.46m Blender GLB rustic timber-and-stone fence posts seamlessly
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const segCount = Math.max(1, segments - 1);
    for (let i = 0; i < segCount; i++) {
      const localX = (i - (segCount - 1) * 0.5) * step;
      const wx = startX + localX * cosR;
      const wz = startZ - localX * sinR;
      zg.add(
        modelLoader.spawn(GAME_MODEL_PATHS.fenceWood, {
          x: wx,
          y: 0,
          z: wz,
          rotY,
          fallback: () =>
            pixelSplatLibrary.spawn('wooden-fence', {
              x: 0,
              y: 0,
              z: 0,
              rotY: 0,
            }),
        }),
      );
    }
    const totalLen = segCount * step + 0.25;
    const isZAxis = Math.abs(Math.sin(rotY)) > 0.7;
    const hw = (isZAxis ? 0.36 : totalLen) * 0.5;
    const hd = (isZAxis ? totalLen : 0.36) * 0.5;
    this.boxObstacles.push({
      minX: startX - hw,
      maxX: startX + hw,
      minZ: startZ - hd,
      maxZ: startZ + hd,
    });
  }

  private buildPortals(zg: THREE.Group, zone: ZoneDefinition): void {
    const stoneMat =
      this.assets.envManual.createTiledMaterial('buildings', 'stone-wall', 1.2, 2.0, {
        roughness: 0.85,
        metalness: 0.06,
      }) ?? makeTilesetMaterial(this.assets.env.pillarTileset, 0.12, 0.85, 0.06);
    const edge = zone.halfSize - 4.0;

    for (const p of zone.portals) {
      const pos = new THREE.Vector3();
      let isHorizontalGate = true;
      if (p.direction === 'north') {
        pos.set(0, 0.08, -edge);
        isHorizontalGate = true;
      } else if (p.direction === 'south') {
        pos.set(0, 0.08, edge);
        isHorizontalGate = true;
      } else if (p.direction === 'east') {
        pos.set(edge, 0.08, 0);
        isHorizontalGate = false;
      } else {
        pos.set(-edge, 0.08, 0);
        isHorizontalGate = false;
      }

      const offset = 2.6;
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), stoneMat);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), stoneMat);
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontalGate ? 6.4 : 1.2, 0.85, isHorizontalGate ? 1.2 : 6.4),
        stoneMat,
      );
      if (isHorizontalGate) {
        p1.position.set(pos.x - offset, 2.2, pos.z);
        p2.position.set(pos.x + offset, 2.2, pos.z);
      } else {
        p1.position.set(pos.x, 2.2, pos.z - offset);
        p2.position.set(pos.x, 2.2, pos.z + offset);
      }
      lintel.position.set(pos.x, 4.65, pos.z);
      p1.castShadow = true;
      p2.castShadow = true;
      lintel.castShadow = true;
      zg.add(p1, p2, lintel);

      const ringMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 4.2),
        new THREE.MeshBasicMaterial({
          map: this.assets.vfx.arcaneCircle,
          color: p.color,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(pos.x, 0.14, pos.z);
      zg.add(ringMesh);

      const pillarMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.75, 3.8, 16, 1, true),
        new THREE.MeshBasicMaterial({
          map: this.assets.vfx.finishPillarTex,
          color: p.color,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      pillarMesh.position.set(pos.x, 1.95, pos.z);
      zg.add(pillarMesh);

      // Authentic swirling `pixelfx` dimensional portal rift framed inside the stone archway
      const portalPalette =
        p.color === 0x56f098
          ? CLASS_FX_PALETTES.archerWind
          : p.color === 0x62d9ff
            ? CLASS_FX_PALETTES.mageArcane
            : p.color === 0xff6259
              ? CLASS_FX_PALETTES.crimsonFire
              : p.color === 0xc27bff
                ? CLASS_FX_PALETTES.assassinShadow
                : CLASS_FX_PALETTES.supportHoly;
      this.addAmbientPixelFx(zg, 'arcane/portal', {
        variant: `portal-${p.color.toString(16)}`,
        x: pos.x,
        y: 0.18,
        z: pos.z,
        worldHeight: 3.9,
        mode: 'billboard',
        fps: 12,
        opacity: 0.92,
        bakeOpts: { palette: portalPalette, fps: 12, maxFrames: 16 },
      });

      this.portals.push({
        direction: p.direction,
        position: pos,
        triggerRadius: 2.3,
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
    wallCandidates: readonly string[] = ['stone-wall'],
  ): void {
    const sideMat =
      this.assets.envManual.createTiledMaterial('buildings', wallCandidates, 24, 1.5, {
        roughness: 0.94,
        metalness: 0.02,
      }) ?? makeTilesetMaterial(this.assets.env.cliffWallTileset, 0.14, 0.94, 0.02);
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

  /**
   * Generates a flat, seamless pixel-art curved road ribbon along Catmull-Rom control points
   * at `y = 0.015` with `polygonOffset: true` and continuous arc-length UVs (zero Z-fighting or stretching).
   */
  private addWindingRoadRibbon(
    zg: THREE.Group,
    controlPoints: ReadonlyArray<[number, number]>,
    width: number,
    textureName: string,
    opts?: {
      tintHex?: string;
      tileSize?: number;
      polyFactor?: number;
      renderOrder?: number;
      y?: number;
    },
  ): void {
    if (controlPoints.length < 2) return;
    const pts = controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const segments = Math.max(24, controlPoints.length * 10);
    const halfW = width * 0.5;
    const tileSize = opts?.tileSize ?? 4.2;
    const polyFactor = opts?.polyFactor ?? -2;
    const y = opts?.y ?? 0.015;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    let accDist = 0;
    let prevPt = curve.getPoint(0);
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const p = curve.getPoint(u);
      if (i > 0) accDist += p.distanceTo(prevPt);
      prevPt = p;

      const tan = curve.getTangent(u).setY(0).normalize();
      // Right-hand perpendicular in XZ plane
      const rx = -tan.z;
      const rz = tan.x;

      positions.push(p.x - rx * halfW, y, p.z - rz * halfW);
      positions.push(p.x + rx * halfW, y, p.z + rz * halfW);
      normals.push(0, 1, 0, 0, 1, 0);

      const vCoord = accDist / tileSize;
      const uSpan = width / tileSize;
      uvs.push(0, vCoord, uSpan, vCoord);

      if (i < segments) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    const mat =
      this.assets.envManual.createTiledMaterial('ground', textureName, 1, 1, {
        tintHex: opts?.tintHex,
        roughness: 0.94,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: polyFactor,
        polygonOffsetUnits: polyFactor,
      }) ?? makeTilesetMaterial(this.assets.env.dirtArenaTileset, 0.08, 0.94, 0.02, opts?.tintHex);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = polyFactor;
    mat.polygonOffsetUnits = polyFactor;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = opts?.renderOrder ?? 2;
    zg.add(mesh);
  }

  private addAncientPillars(
    zg: THREE.Group,
    spots: Array<{ x: number; z: number; h: number }>,
    spriteCandidates: readonly string[] = ['stone-monolith', 'ruined-pillar'],
  ): void {
    // 3D Pixel-Splat Ruined Pillars, Ancient Monoliths & Highland Shrines (360° solid, zero billboard snapping)
    const primary = spriteCandidates[0];
    const splatId =
      primary === 'ruined-pillar'
        ? 'ruined-pillar'
        : primary === 'highland-shrine'
          ? 'highland-shrine'
          : 'stone-monolith';

    spots.forEach((p, idx) => {
      const scale = THREE.MathUtils.clamp(p.h / 5.0, 0.85, 1.18);
      const facingYaw = Math.atan2(-p.x, -p.z) + idx * 0.25;
      zg.add(
        pixelSplatLibrary.spawn(splatId, {
          x: p.x,
          y: 0.015,
          z: p.z,
          rotY: facingYaw,
          scale,
        }),
      );
      this.obstacles.push({ x: p.x, z: p.z, radius: 1.05 });
    });
  }

  private addBraziers(zg: THREE.Group, coords: Array<[number, number]>): void {
    const fireSheet = pixelFxManager.getSheet('fire/brazier', 'brazier-fire', {
      palette: CLASS_FX_PALETTES.crimsonFire,
      fps: 14,
      maxFrames: 18,
      cropBottomPx: 25,
    });
    const fireGeo = pixelFxManager.createPivotedPlaneGeometry(fireSheet, 2.35);

    coords.forEach(([bx, bz], idx) => {
      // 3D Pixel-Splat Tripod Iron Brazier with heaped glowing coals + `pixelfx` fire/brazier flames
      zg.add(pixelSplatLibrary.spawn('iron-brazier', { x: bx, y: 0, z: bz, rotY: idx * 0.9 }));

      const fireTex = pixelFxManager.cloneSheetTexture(fireSheet);
      const fireMat = new THREE.MeshBasicMaterial({
        map: fireTex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const fireMesh = new THREE.Mesh(fireGeo, fireMat);
      fireMesh.position.set(bx, 1.38, bz);
      fireMesh.visible = false;
      fireMesh.renderOrder = 10;
      zg.add(fireMesh);

      const light = new THREE.PointLight('#ff9a3b', 0, 18, 1.5);
      light.position.set(bx, 2.3, bz);
      zg.add(light);

      this.braziers.push({ fireMesh, fireMat, fireTex, fireSheet, light, phase: idx * 1.7 });
      this.obstacles.push({ x: bx, z: bz, radius: 0.72 });
    });
  }

  private addLanternPost(
    zg: THREE.Group,
    lx: number,
    lz: number,
    idx: number,
    alwaysWarm = false,
  ): void {
    const inward = lx < 0 ? 1 : -1;
    const ptf = pixelTextureFactory;
    const g = new THREE.Group();
    g.position.set(lx, 0.015, lz);
    g.rotation.y = inward > 0 ? 0 : Math.PI;

    const stoneMat = new THREE.MeshStandardMaterial({
      map: ptf.getCarvedStone('dark'),
      roughness: 0.88,
      metalness: 0.05,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      map: ptf.getWroughtIron(),
      roughness: 0.42,
      metalness: 0.68,
    });
    const glassTex = ptf.getLanternGlass();
    const glassMat = new THREE.MeshStandardMaterial({
      map: glassTex,
      color: new THREE.Color('#ffd97a'),
      emissive: new THREE.Color('#ffaa36'),
      emissiveMap: glassTex,
      emissiveIntensity: alwaysWarm ? 1.15 : 0.35,
      roughness: 0.25,
    });

    // Stepped octagonal stone base + slender tapered wrought-iron post
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.3, 6), stoneMat);
    ped.position.y = 0.15;
    ped.castShadow = true;
    g.add(ped);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 2.7, 6), ironMat);
    post.position.y = 1.62;
    post.castShadow = true;
    g.add(post);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 6), ironMat);
    collar.position.y = 1.18;
    g.add(collar);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 6), ironMat);
    finial.position.y = 3.06;
    g.add(finial);

    // Scrolled wrought-iron bracket arm extending toward +X (aligned inward)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), ironMat);
    arm.position.set(0.32, 2.86, 0);
    arm.castShadow = true;
    g.add(arm);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.05), ironMat);
    brace.position.set(0.2, 2.66, 0);
    brace.rotation.z = 0.68;
    g.add(brace);

    // Hanging warm-amber glass lantern box with pyramidal iron cap & bottom finial
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.04), ironMat);
    hook.position.set(0.56, 2.78, 0);
    g.add(hook);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 4), ironMat);
    hood.rotation.y = Math.PI / 4;
    hood.position.set(0.56, 2.64, 0);
    g.add(hood);

    const lanternBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), glassMat);
    lanternBox.position.set(0.56, 2.38, 0);
    g.add(lanternBox);

    const bottomCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.12, 4), ironMat);
    bottomCap.rotation.y = Math.PI / 4;
    bottomCap.rotation.x = Math.PI;
    bottomCap.position.set(0.56, 2.14, 0);
    g.add(bottomCap);

    zg.add(g);
    zg.add(this.assets.envManual.createGroundShadow(lx, lz, 0.5, 0.24, 0.015));

    const lanternX = lx + inward * 0.56;
    // Limit active dynamic PointLights to 2 key plaza lamps (+ Forge & Fountain = 4 total on High/Med, 0 on Low)
    const hasActiveLight = idx < 2;
    const light = new THREE.PointLight('#ffb854', alwaysWarm && hasActiveLight ? 1.6 : 0, 14, 1.5);
    light.position.set(lanternX, 2.38, lz);
    light.visible = hasActiveLight && this.graphicsQuality !== 'low';
    if (hasActiveLight) zg.add(light);

    this.lanterns.push({ glassMat, light, phase: idx * 2.1 + 0.5, alwaysWarm: alwaysWarm && hasActiveLight });
    this.obstacles.push({ x: lx, z: lz, radius: 0.38 });
  }

  private addWoodenSignpost(zg: THREE.Group, sx: number, sz: number): void {
    const ptf = pixelTextureFactory;
    const sign = createWoodenSignpostMesh(
      new THREE.MeshStandardMaterial({ map: ptf.getCarvedStone('dark'), roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ map: ptf.getOakPlank(false), roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ map: ptf.getOakPlank(true), roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ map: ptf.getWroughtIron(), roughness: 0.45, metalness: 0.65 }),
    );
    sign.position.set(sx, 0.015, sz);
    sign.rotation.y = Math.PI * 0.18;
    zg.add(sign);
    zg.add(this.assets.envManual.createGroundShadow(sx, sz, 0.55, 0.24, 0.015));
    this.obstacles.push({ x: sx, z: sz, radius: 0.48 });
  }

  private addAmbientPixelFx(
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
  ): void {
    const sheet = pixelFxManager.getSheet(id, opts.variant, opts.bakeOpts);
    const tex = pixelFxManager.cloneSheetTexture(sheet);
    const isGround = opts.mode === 'ground';
    const geo = isGround
      ? new THREE.PlaneGeometry(opts.worldHeight * sheet.aspect, opts.worldHeight)
      : pixelFxManager.createPivotedPlaneGeometry(sheet, opts.worldHeight);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: opts.opacity ?? 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
      ...(opts.additive ? { blending: THREE.AdditiveBlending } : {}),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(opts.x, opts.y, opts.z);
    if (isGround) {
      mesh.rotation.x = -Math.PI / 2;
    } else {
      this.billboardProps.push(mesh);
    }
    mesh.renderOrder = 8;
    zg.add(mesh);

    this.ambientPixelFx.push({
      mesh,
      tex,
      sheet,
      fps: opts.fps ?? 12,
      phase: opts.phase ?? 0,
    });
  }

  private addWildFoliage(zg: THREE.Group, count: number, seedStart: number, spread: number): void {
    const rand = makeSeededRand(seedStart);
    const envManual = this.assets.envManual;
    const makeProcMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.88,
      });

    // Per-plant-type manual sprite override (gracefully mixes PNG + procedural if only some exist!)
    const manualGrass = envManual.createSharedSpriteTemplate({
      category: 'plants',
      name: 'grass-tuft',
      baseHeight: 1.05,
      baseShadowRadius: 0.36,
      shadowOpacity: 0.2,
      castShadow: false,
    });
    const manualFlowers = envManual.createSharedSpriteTemplate({
      category: 'plants',
      name: 'wildflowers',
      baseHeight: 1.05,
      baseShadowRadius: 0.4,
      shadowOpacity: 0.22,
      castShadow: false,
    });
    const manualFern = envManual.createSharedSpriteTemplate({
      category: 'plants',
      name: 'fern-bush',
      baseHeight: 1.15,
      baseShadowRadius: 0.5,
      shadowOpacity: 0.26,
      castShadow: false,
    });

    const procTuftMats = [
      makeProcMat(this.assets.env.grassTuftA),
      makeProcMat(this.assets.env.grassTuftB),
      makeProcMat(this.assets.env.wildflowerPatch),
      makeProcMat(this.assets.env.fernCluster),
    ];
    const manualSlotTemplates = [manualGrass, manualGrass, manualFlowers, manualFern];

    const tuftGeo = new THREE.PlaneGeometry(1.1, 1.0);
    tuftGeo.translate(0, 0.48, 0);

    for (let i = 0; i < count; i++) {
      const x = (rand() * 2 - 1) * spread;
      const z = (rand() * 2 - 1) * spread;
      if (Math.abs(x) < 4 && Math.abs(z) > spread - 12) continue;
      if (Math.abs(z) < 4 && Math.abs(x) > spread - 12) continue;

      const idx = Math.floor(rand() * procTuftMats.length);
      const sc = 0.85 + rand() * 0.65;
      const swayPhase = rand() * Math.PI * 2;
      const swayAmp = 0.055 + rand() * 0.04;

      const manualTpl = manualSlotTemplates[idx];
      let mesh: THREE.Mesh;
      if (manualTpl) {
        const built = manualTpl.spawn(x, z, sc, 0, swayPhase);
        mesh = built.mesh;
        if (built.shadowMesh) zg.add(built.shadowMesh);
        if (built.directional) this.directionalEnvSprites.push(built.directional);
      } else {
        mesh = new THREE.Mesh(tuftGeo, procTuftMats[idx]);
        mesh.scale.setScalar(sc);
        mesh.position.set(x, 0.03, z);
      }
      zg.add(mesh);
      this.billboardProps.push(mesh);
      this.swayingFoliage.push({ mesh, phase: swayPhase, amp: swayAmp });
    }
  }

  private buildAmbientMotes(zg: THREE.Group, halfSize: number): void {
    const count = 130;
    const span = halfSize * 1.85;
    const positions = new Float32Array(count * 3);
    const basePositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * span;
      const y = 0.8 + Math.random() * 6.8;
      const z = (Math.random() - 0.5) * span;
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
      color: '#fff4d4',
      size: 0.22,
      transparent: true,
      opacity: 0.42,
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
    if (this.graphicsQuality === 'low') return;
    if (this.footprints.length >= MAX_FOOTPRINTS) {
      this.footprints.shift();
    }
    const groundY = this.getTerrainHeight(worldPos.x, worldPos.z);
    this.footprints.push({
      x: worldPos.x,
      y: groundY + 0.115,
      z: worldPos.z,
      rotZ: Math.atan2(-facingX, -facingZ),
      life: 2.0,
      maxLife: 2.0,
    });
  }

  private clearFootprints(): void {
    this.footprints.length = 0;
    this.footprintMesh.count = 0;
  }

  resolveCollision(pos: THREE.Vector3, entityRadius: number, jumpHeight = 0): void {
    const limit = this.arenaHalfSize - 1.4 - entityRadius;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);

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

    for (const obs of this.obstacles) {
      // Allow jumping cleanly over small low ground obstacles (e.g., low rocks/stumps/shrubs)
      if (jumpHeight > 0.62 && obs.radius < 0.72) continue;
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
    syncPixelSplatDayNight(dayNight);
    this.waterSystem?.syncDayNight(dayNight);
    const glow = dayNight.propLightFactor;
    const runeGlow = dayNight.runeGlowFactor;
    const runePulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.4);

    for (const b of this.braziers) {
      const lit = glow > 0.03 || this.currentZone.theme === 'crimson';
      const effGlow = this.currentZone.theme === 'crimson' ? Math.max(0.75, glow) : glow;
      b.fireMesh.visible = lit;
      if (lit) {
        const frame = Math.floor(this.elapsed * 14 + b.phase * 5) % b.fireSheet.frameCount;
        pixelFxManager.setTextureFrame(b.fireTex, b.fireSheet, frame);
        b.fireMesh.scale.setScalar(0.65 + effGlow * 0.45);
        b.fireMat.opacity = Math.min(1, effGlow * 1.45);
        const flicker = Math.sin(this.elapsed * 14 + b.phase) * 0.65;
        b.light.intensity = Math.max(0, effGlow * (6.2 + flicker));
      } else {
        b.fireMat.opacity = 0;
        b.light.intensity = 0;
      }
    }

    const isLow = this.graphicsQuality === 'low';
    for (const l of this.lanterns) {
      const eff = l.alwaysWarm ? Math.max(0.32, glow) : glow;
      l.glassMat?.color.copy(LANTERN_GLASS_OFF).lerp(LANTERN_GLASS_LIT, eff);
      if (eff > 0.03) {
        const flicker = Math.sin(this.elapsed * 11 + l.phase) * 0.3;
        if (l.glassMat) l.glassMat.emissiveIntensity = eff * (2.0 + flicker * 0.3);
        l.light.intensity = isLow ? 0 : Math.max(0, eff * (4.8 + flicker));
        l.light.visible = !isLow && l.light.intensity > 0.01;
      } else {
        if (l.glassMat) l.glassMat.emissiveIntensity = 0;
        l.light.intensity = 0;
        l.light.visible = false;
      }
    }

    if (this.arcaneRingMat) {
      this.arcaneRingMat.opacity = 0.2 + runeGlow * (0.5 + runePulse * 0.12);
    }
    const pillarOpacity = 0.1 + runeGlow * (0.72 + runePulse * 0.14);
    for (const mat of this.pillarRuneMats) {
      mat.opacity = pillarOpacity;
    }

    if (this.dustMat) {
      const theme = this.currentZone.theme;
      if (theme === 'caldera') {
        this.dustMat.color.set('#ff6b2b');
        this.dustMat.opacity = Math.max(0.58, dayNight.dustOpacity);
      } else if (theme === 'crimson') {
        this.dustMat.color.set('#ff8f4a');
        this.dustMat.opacity = Math.max(0.45, dayNight.dustOpacity);
      } else if (theme === 'highlands') {
        this.dustMat.color.set('#bfd4f5');
        this.dustMat.opacity = Math.max(0.46, dayNight.dustOpacity);
      } else if (theme === 'woods') {
        this.dustMat.color.set('#d8f29e');
        this.dustMat.opacity = Math.max(0.36, dayNight.dustOpacity);
      } else {
        this.dustMat.color.copy(dayNight.dustColor);
        this.dustMat.opacity = dayNight.dustOpacity;
      }
    }
  }

  /**
   * Synchronizes all 2.5D upright environment billboard planes and 8-direction (`4×2`)
   * directional props strictly to the global horizontal `cameraYaw`.
   *
   * - Never uses per-object `atan2(camX - objX, camZ - objZ)` vectors, so walking past trees,
   *   rocks, plants, and benches causes ZERO spinning, twisting, or frame snapping.
   * - Uses `±5°` angular hysteresis inside `resolveEnvSpriteDirection8` and dirty-checks
   *   against `cameraYaw` so stationary or walking frames do zero directional work (60 FPS).
   */
  syncCameraYaw(cameraYaw: number): void {
    const yaw = normalizeAngle(cameraYaw);

    // 1. Align all upright 2.5D billboard planes parallel to the camera plane (classic HD-2D)
    const needBillboardSync =
      Number.isNaN(this.lastBillboardCamYaw) ||
      Math.abs(normalizeAngle(yaw - this.lastBillboardCamYaw)) > 1e-4;
    if (needBillboardSync) {
      this.lastBillboardCamYaw = yaw;
      for (let i = 0; i < this.billboardProps.length; i++) {
        this.billboardProps[i].rotation.y = yaw;
      }
      for (let i = 0; i < this.braziers.length; i++) {
        this.braziers[i].fireMesh.rotation.y = yaw;
      }
      // Static (non-swaying) instanced billboards only need matrix updates when camera yaw changes
      for (let b = 0; b < this.instancedBillboards.length; b++) {
        const batch = this.instancedBillboards[b];
        if (batch.hasSway) continue;
        const list = batch.transforms;
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          this.instDummy.position.set(t.x, t.y, t.z);
          this.instDummy.rotation.set(0, yaw, 0);
          this.instDummy.scale.setScalar(t.scale);
          this.instDummy.updateMatrix();
          batch.spriteMesh.setMatrixAt(i, this.instDummy.matrix);
        }
        batch.spriteMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Switch 8-direction (`S, SW, W, NW, N, NE, E, SE`) directional props via cached materials
    if (this.directionalEnvSprites.length > 0) {
      const needDirSync =
        Number.isNaN(this.lastEnvDirCamYaw) ||
        Math.abs(normalizeAngle(yaw - this.lastEnvDirCamYaw)) > 0.002;

      if (needDirSync) {
        this.lastEnvDirCamYaw = yaw;
        for (let i = 0; i < this.directionalEnvSprites.length; i++) {
          const entry = this.directionalEnvSprites[i];
          const dir = resolveEnvSpriteDirection8(yaw, entry.worldFacingYaw, entry.currentDir);
          if (dir !== entry.currentDir) {
            entry.currentDir = dir;
            entry.mesh.material = entry.materials[dir];
            entry.mesh.customDepthMaterial = entry.depthMaterials[dir];
          }
        }
      }
    }
  }

  update(
    dt: number,
    camera: THREE.Camera,
    dayNight: DayNightState,
    cameraYaw?: number,
    playerPos?: THREE.Vector3 | null,
  ): void {
    this.elapsed += dt;

    let camYaw: number;
    if (typeof cameraYaw === 'number' && Number.isFinite(cameraYaw)) {
      camYaw = cameraYaw;
    } else {
      camera.getWorldDirection(this.tmpCamForward);
      // Camera looks along tmpCamForward, so target->camera horizontal vector is (-fwd.x, -fwd.z)
      camYaw = Math.atan2(-this.tmpCamForward.x, -this.tmpCamForward.z);
    }

    this.syncCameraYaw(camYaw);

    for (const f of this.swayingFoliage) {
      f.mesh.rotation.z = Math.sin(this.elapsed * 2.3 + f.phase) * f.amp;
    }

    // Update swaying instanced 2.5D billboards (trees, reeds) with billboard yaw + gentle wind sway
    for (let b = 0; b < this.instancedBillboards.length; b++) {
      const batch = this.instancedBillboards[b];
      if (!batch.hasSway) continue;
      const list = batch.transforms;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        this.instDummy.position.set(t.x, t.y, t.z);
        this.instDummy.rotation.set(0, camYaw, Math.sin(this.elapsed * 2.3 + t.phase) * t.swayAmp);
        this.instDummy.scale.setScalar(t.scale);
        this.instDummy.updateMatrix();
        batch.spriteMesh.setMatrixAt(i, this.instDummy.matrix);
      }
      batch.spriteMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.foliageSystem) {
      this.foliageSystem.update(dt);
    }
    if (this.waterSystem) {
      this.waterSystem.update(dt);
    }

    for (const p of this.portals) {
      p.ringMesh.rotation.z = this.elapsed * 0.9;
      const pulse = 1 + Math.sin(this.elapsed * 3.6) * 0.06;
      p.ringMesh.scale.setScalar(pulse);
      p.pillarMesh.rotation.y = -this.elapsed * 0.7;
      (p.pillarMesh.material as THREE.MeshBasicMaterial).opacity =
        0.28 + Math.sin(this.elapsed * 3.2) * 0.09;
    }

    if (this.townFountain) {
      this.townFountain.update(dt);
    }
    if (this.ambientBirds) {
      this.ambientBirds.update(dt, camYaw, playerPos);
    }

    if (this.fountainWaterMat) {
      if (this.fountainWaterMat.map) {
        this.fountainWaterMat.map.offset.set(this.elapsed * 0.065, this.elapsed * 0.045);
        this.fountainWaterMat.opacity = 0.88 + Math.sin(this.elapsed * 2.8) * 0.05;
      } else {
        this.fountainWaterMat.opacity = 0.78 + Math.sin(this.elapsed * 3.0) * 0.06;
      }
    }

    // Advance ambient `pixelfx` sprite sheets (fountain water jets/ripples, forge fire, zone portals)
    for (let i = 0; i < this.ambientPixelFx.length; i++) {
      const fx = this.ambientPixelFx[i];
      const frame = Math.floor((this.elapsed + fx.phase) * fx.fps) % fx.sheet.frameCount;
      pixelFxManager.setTextureFrame(fx.tex, fx.sheet, frame);
    }

    // Animate fountain water splashes & rising forge embers
    for (const grp of this.animParticles) {
      const attr = grp.pts.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const bx = grp.basePositions[i * 3];
        const by = grp.basePositions[i * 3 + 1];
        const bz = grp.basePositions[i * 3 + 2];
        if (grp.kind === 'splash') {
          const cycle = (this.elapsed * 1.4 + i * 0.23) % 1;
          const arcY = 0.75 + Math.sin(cycle * Math.PI) * 2.4;
          const spread = 0.35 + cycle * 0.85;
          attr.setXYZ(i, bx * spread, arcY, bz * spread);
        } else {
          const cycle = (this.elapsed * 0.65 + i * 0.19) % 1;
          attr.setXYZ(
            i,
            bx + Math.sin(this.elapsed * 3.2 + i) * 0.35,
            1.4 + cycle * 4.8 + (by - 1.6) * 0.15,
            bz + Math.cos(this.elapsed * 2.8 + i) * 0.35,
          );
        }
      }
      attr.needsUpdate = true;
    }

    this.applyDayNight(dayNight);

    if (this.footprints.length > 0) {
      for (let i = this.footprints.length - 1; i >= 0; i--) {
        const fp = this.footprints[i];
        fp.life -= dt;
        if (fp.life <= 0) {
          this.footprints.splice(i, 1);
        }
      }
      for (let i = 0; i < this.footprints.length; i++) {
        const fp = this.footprints[i];
        const sc = Math.max(0.15, fp.life / fp.maxLife);
        this.instDummy.position.set(fp.x, fp.y, fp.z);
        this.instDummy.rotation.set(-Math.PI / 2, 0, fp.rotZ);
        this.instDummy.scale.setScalar(sc);
        this.instDummy.updateMatrix();
        this.footprintMesh.setMatrixAt(i, this.instDummy.matrix);
      }
      this.footprintMesh.count = this.footprints.length;
      this.footprintMesh.instanceMatrix.needsUpdate = true;
    } else if (this.footprintMesh.count !== 0) {
      this.footprintMesh.count = 0;
    }

    if (this.dustParticles && this.dustBasePositions) {
      const posAttr = this.dustParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const activeDust = Math.min(posAttr.count, this.dustParticles.geometry.drawRange.count);
      for (let i = 0; i < activeDust; i++) {
        const bx = this.dustBasePositions[i * 3];
        const by = this.dustBasePositions[i * 3 + 1];
        const bz = this.dustBasePositions[i * 3 + 2];
        posAttr.setXYZ(
          i,
          bx + Math.sin(this.elapsed * 0.55 + i) * 1.1,
          by + Math.cos(this.elapsed * 0.75 + i * 1.3) * 0.55,
          bz + Math.sin(this.elapsed * 0.45 + i * 0.7) * 1.1,
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  private disposeCurrentZone(): void {
    if (!this.zoneGroup) return;

    if (this.foliageSystem) {
      this.zoneGroup.remove(this.foliageSystem.group);
      this.foliageSystem.dispose();
      this.foliageSystem = null;
    }
    if (this.waterSystem) {
      this.zoneGroup.remove(this.waterSystem.group);
      this.waterSystem.dispose();
      this.waterSystem = null;
    }
    this.ladders = [];
    if (this.currentSplatTexture) {
      this.currentSplatTexture.dispose();
      this.currentSplatTexture = null;
    }
    this.currentSplatMask = null;

    if (this.townFountain) {
      this.zoneGroup.remove(this.townFountain.group);
      this.townFountain.dispose();
      this.townFountain = null;
    }
    if (this.ambientBirds) {
      this.zoneGroup.remove(this.ambientBirds.group);
      this.ambientBirds.dispose();
      this.ambientBirds = null;
    }

    for (const b of this.braziers) {
      b.fireTex.dispose();
    }
    for (const fx of this.ambientPixelFx) {
      fx.tex.dispose();
    }
    this.ambientPixelFx = [];

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const envManual = this.assets.envManual;

    // Shared 8-direction cached materials are owned by EnvironmentAssetLoader and reused across zones
    this.directionalEnvSprites = [];
    this.instancedBillboards = [];

    this.zoneGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.InstancedMesh) {
        if (
          obj.geometry &&
          !disposedGeos.has(obj.geometry) &&
          !pixelSplatLibrary.isSharedGeometry(obj.geometry) &&
          !modelLoader.isCachedGeometry(obj.geometry)
        ) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (
            m &&
            !disposedMats.has(m) &&
            !envManual.isCachedMaterial(m) &&
            !isSharedPixelSplatMaterial(m) &&
            !modelLoader.isCachedMaterial(m)
          ) {
            disposedMats.add(m);
            const ownedTex = m.userData?.ownedTextures as THREE.Texture[] | undefined;
            if (ownedTex) {
              for (const t of ownedTex) t?.dispose();
            }
            m.dispose();
          }
        }
        if (
          obj.customDepthMaterial &&
          !disposedMats.has(obj.customDepthMaterial) &&
          !envManual.isCachedMaterial(obj.customDepthMaterial) &&
          !isSharedPixelSplatMaterial(obj.customDepthMaterial) &&
          !modelLoader.isCachedMaterial(obj.customDepthMaterial)
        ) {
          disposedMats.add(obj.customDepthMaterial);
          obj.customDepthMaterial.dispose();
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
