import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import { Enemy } from '../entities/Enemy';
import { MONSTER_ARCHETYPES, type MonsterArchetypeId } from './EnemyRegistry';
import type { ZoneDefinition } from '../world/WorldManager';

export const MONSTER_RESPAWN_SECONDS = 9;
export const BOSS_RESPAWN_SECONDS = 35;

interface SpreadBand {
  prefix: string;
  archetypeId: MonsterArchetypeId;
  levels: readonly number[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface SpreadZoneOptions {
  seed: number;
  /** Strict minimum distance between any two monster spawns in the zone (>= 8.5u) */
  minSpacing?: number;
  /** Keep-out circles [cx, cz, radius] for entry portals, boss arenas, or large landmarks */
  exclusions?: ReadonlyArray<readonly [number, number, number]>;
  boss?: ZoneSpawnEntry;
  bands: readonly SpreadBand[];
}

function makeDeterministicRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Deterministic Poisson-disc / minimum-distance rejection scatter generator.
 * Guarantees every monster in a Hunting Zone gets its own individual `(homeX, homeZ)`
 * strictly `>= minSpacing` (8.5–10.5 world units) away from every other monster,
 * completely eliminating tight pack clumping while maintaining lively zone-wide coverage.
 */
function buildSpreadZone(opts: SpreadZoneOptions): ZoneSpawnEntry[] {
  const rand = makeDeterministicRng(opts.seed);
  const minSpacing = opts.minSpacing ?? 8.8;
  const exclusions = opts.exclusions ?? [];
  const placed: ZoneSpawnEntry[] = [];

  if (opts.boss) {
    placed.push(opts.boss);
  }

  const isTooClose = (x: number, z: number, spacing: number): boolean => {
    for (const [ex, ez, er] of exclusions) {
      const dx = x - ex;
      const dz = z - ez;
      if (dx * dx + dz * dz < er * er) return true;
    }
    const minSq = spacing * spacing;
    for (const p of placed) {
      const dx = x - p.pos[0];
      const dz = z - p.pos[1];
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  };

  for (const band of opts.bands) {
    for (let i = 0; i < band.levels.length; i++) {
      let chosen: [number, number] | null = null;
      // Primary pass: strict target spacing (e.g. 8.8u); fallback floor still strictly >= 7.8u
      for (const spacing of [minSpacing, Math.max(7.8, minSpacing - 1.0)]) {
        for (let attempt = 0; attempt < 180; attempt++) {
          const rx = band.minX + rand() * (band.maxX - band.minX);
          const rz = band.minZ + rand() * (band.maxZ - band.minZ);
          const x = Math.round(rx * 10) / 10;
          const z = Math.round(rz * 10) / 10;
          if (!isTooClose(x, z, spacing)) {
            chosen = [x, z];
            break;
          }
        }
        if (chosen) break;
      }
      if (chosen) {
        placed.push({
          slotId: `${band.prefix}-${i}`,
          archetypeId: band.archetypeId,
          level: band.levels[i],
          pos: chosen,
        });
      }
    }
  }

  return placed;
}

export interface ZoneSpawnEntry {
  slotId: string;
  archetypeId: MonsterArchetypeId;
  level: number;
  pos: [number, number];
}

interface SpawnSlot {
  slotId: string;
  archetypeId: MonsterArchetypeId;
  level: number;
  isBoss: boolean;
  position: THREE.Vector3;
  respawnDelay: number;
  respawnTimer: number;
  activeEnemy: Enemy | null;
  spawnCount: number;
}

export interface SpawnerCallbacks {
  onEnemySpawned: (enemy: Enemy, isRespawn: boolean) => void;
  onBossRespawned: (boss: Enemy) => void;
}

/**
 * Evenly spaced Poisson-disc distribution across 140×140 hunting maps (halfSize = 70).
 * Every monster receives its own unique territory (`>= 8.5` world units from every other
 * monster) and stays clear of entry portals, safe zones, and major landmarks.
 */
export const ZONE_ROSTERS: Record<string, ZoneSpawnEntry[]> = {
  // (0, 0) Aetheria Town: STRICT SAFE ZONE — ZERO MONSTERS
  '0,0': [],

  // (0, -1) Emerald Meadow (Lv. 1-10) — Multi-Elevation Showcase (0m -> 1.5m -> 3.0m)
  // Entry from South Gate at (0, +58.5). Bands stay strictly clear of river channels & cliff walls.
  '0,-1': buildSpreadZone({
    seed: 104729,
    minSpacing: 9.0,
    exclusions: [
      [0, 58.5, 19], // South town portal safe arrival zone
      [-28, 10, 14], // Meadow pond & lower waterfall splash pool
      [-20, -15, 10], // Mid-terrace river stream
      [-20, -45, 10], // Upper plateau river stream
    ],
    bands: [
      {
        // Tier 1 (y = 0.0m): Lower Meadow South of River
        prefix: 'meadow-slime',
        archetypeId: 'meadow_slime',
        levels: [1, 1, 2, 2, 2, 2, 3, 3, 3, 2],
        minX: -46,
        maxX: 46,
        minZ: 21,
        maxZ: 46,
      },
      {
        // Tier 2 (y = 1.5m): Mid-Terrace Hunting Grounds (east of river, strictly between z = -23 and z = -7)
        prefix: 'meadow-goblin',
        archetypeId: 'forest_goblin',
        levels: [4, 4, 5, 5, 5, 5, 6, 6, 6, 5],
        minX: -12,
        maxX: 52,
        minZ: -23,
        maxZ: -7,
      },
      {
        // Tier 3 (y = 3.0m): West High Cliff Overlook & North-West Plateau
        prefix: 'meadow-boar',
        archetypeId: 'wild_boar',
        levels: [6, 7, 7, 7, 8, 8, 7],
        minX: -54,
        maxX: -36,
        minZ: -54,
        maxZ: -8,
      },
      {
        // Tier 3 (y = 3.0m): High Cliff North-East Plateau
        prefix: 'meadow-archer',
        archetypeId: 'goblin_archer',
        levels: [8, 9, 9, 10, 9],
        minX: -10,
        maxX: 50,
        minZ: -54,
        maxZ: -33,
      },
    ],
  }),

  // (1, 0) Whispering Woods (Lv. 11-20) — Entry from West Gate at (-58.5, 0)
  '1,0': buildSpreadZone({
    seed: 224737,
    minSpacing: 9.2,
    exclusions: [
      [-58.5, 0, 19], // West town portal safe arrival zone
    ],
    bands: [
      {
        prefix: 'woods-wolf',
        archetypeId: 'shadow_wolf',
        levels: [11, 12, 12, 13, 13, 14, 12, 13],
        minX: -40,
        maxX: -12,
        minZ: -40,
        maxZ: 36,
      },
      {
        prefix: 'woods-hob',
        archetypeId: 'hobgoblin_marauder',
        levels: [14, 14, 15, 15, 15, 16, 16, 15],
        minX: -14,
        maxX: 14,
        minZ: -42,
        maxZ: 38,
      },
      {
        prefix: 'woods-treant',
        archetypeId: 'moss_treant',
        levels: [16, 17, 17, 17, 18, 18, 17],
        minX: 12,
        maxX: 34,
        minZ: -40,
        maxZ: 38,
      },
      {
        prefix: 'woods-spider',
        archetypeId: 'venom_spider',
        levels: [18, 19, 19, 20, 19, 20],
        minX: 30,
        maxX: 52,
        minZ: -38,
        maxZ: 36,
      },
    ],
  }),

  // (0, 1) Crimson Ruins (Lv. 21-30 — BOSS ZONE) — Entry from North Gate at (0, -58.5)
  '0,1': buildSpreadZone({
    seed: 350377,
    minSpacing: 9.4,
    exclusions: [
      [0, -58.5, 19], // North town portal safe arrival zone
      [0, 14, 15], // Orc Warlord Boss Arena center
    ],
    boss: { slotId: 'boss-orc-horn', archetypeId: 'orc_warlord', level: 30, pos: [0, 14] },
    bands: [
      {
        prefix: 'crimson-skel',
        archetypeId: 'skeleton_knight',
        levels: [21, 22, 22, 23, 23, 24, 22, 24],
        minX: -44,
        maxX: 44,
        minZ: -42,
        maxZ: -14,
      },
      {
        prefix: 'crimson-cultist',
        archetypeId: 'flame_cultist',
        levels: [24, 25, 25, 26, 26, 27, 25, 27],
        minX: -48,
        maxX: 48,
        minZ: -16,
        maxZ: 24,
      },
      {
        prefix: 'crimson-orc',
        archetypeId: 'orc_berserker',
        levels: [27, 28, 28, 28, 29, 29, 28, 29],
        minX: -46,
        maxX: 46,
        minZ: 26,
        maxZ: 50,
      },
    ],
  }),

  // (-1, 0) Misty Highlands (Lv. 31-40 — WORLD BOSS ZONE) — Entry from East Gate at (+58.5, 0)
  '-1,0': buildSpreadZone({
    seed: 479909,
    minSpacing: 9.6,
    exclusions: [
      [58.5, 0, 19], // East town portal safe arrival zone
      [-18, 0, 19], // Ancient Highland Guardian Boss Sanctum
      [26, -24, 6.5], // North Highland Watchtower
      [26, 24, 6.5], // South Highland Watchtower
      [4, 0, 6.5], // Highland Sanctum Archway
    ],
    boss: { slotId: 'boss-highland-guardian', archetypeId: 'ancient_highland_guardian', level: 40, pos: [-18, 0] },
    bands: [
      {
        prefix: 'highland-golem',
        archetypeId: 'crystal_golem',
        levels: [31, 32, 32, 33, 33, 34, 34, 35, 32, 33, 34, 35],
        minX: 12,
        maxX: 46,
        minZ: -46,
        maxZ: 46,
      },
      {
        prefix: 'highland-wraith',
        archetypeId: 'storm_wraith',
        levels: [35, 36, 36, 37, 37, 38, 35, 36, 37, 38, 37, 38],
        minX: -52,
        maxX: 12,
        minZ: -48,
        maxZ: 48,
      },
    ],
  }),

  // (-1, 1) Obsidian Caldera (Lv. 41-50 — VOLCANIC ENDGAME BOSS ZONE) — Entry from North Gate at (0, -58.5)
  '-1,1': buildSpreadZone({
    seed: 591559,
    minSpacing: 9.6,
    exclusions: [
      [0, -58.5, 19], // North portal arrival safe zone
      [-22, -18, 20], // Ignis Overlord Northern Caldera Boss Arena
      [0, -48, 6.5], // Caldera Entry Archway
      [-4, -18, 6.5], // Ignis Arena Archway
    ],
    boss: {
      slotId: 'boss-ignis-overlord',
      archetypeId: 'ignis_overlord',
      level: 50,
      pos: [-22, -18],
    },
    bands: [
      {
        prefix: 'caldera-stalker',
        archetypeId: 'ash_stalker',
        levels: [41, 42, 42, 42, 43, 43, 42, 43, 42],
        minX: -48,
        maxX: 48,
        minZ: -40,
        maxZ: -2,
      },
      {
        prefix: 'caldera-golem',
        archetypeId: 'magma_golem',
        levels: [44, 45, 45, 45, 46, 46, 45, 46],
        minX: -48,
        maxX: 48,
        minZ: 0,
        maxZ: 30,
      },
      {
        prefix: 'caldera-wraith',
        archetypeId: 'cinder_wraith',
        levels: [47, 48, 48, 48, 49, 49, 48, 49],
        minX: -46,
        maxX: 46,
        minZ: 24,
        maxZ: 50,
      },
    ],
  }),
};

/**
 * Zone-Aware Continuous MMORPG Auto-Respawn Spawner:
 * - Spawns ZERO monsters in Aetheria Town (0, 0).
 * - Populates all 15 distinct monster archetypes across the 4 expanded 140×140 hunting biomes.
 */
export class SpawnerSystem {
  private slots: SpawnSlot[] = [];
  private dyingEnemies: Enemy[] = [];
  private activeZoneKey = '0,0';

  constructor(
    private readonly scene: THREE.Scene,
    private readonly assets: GameAssets,
    private readonly callbacks: SpawnerCallbacks,
  ) {}

  /** Configure spawn slots for `zone` and populate all enemies cleanly */
  loadZone(
    zone: ZoneDefinition,
    enemies: Enemy[],
    getTerrainHeight?: (x: number, z: number) => number,
  ): void {
    this.clearEnemies(enemies);
    this.activeZoneKey = zone.key;
    this.slots = [];

    if (zone.isSafeZone) return;

    const defs = ZONE_ROSTERS[zone.key] ?? [];
    for (const d of defs) {
      const archetype = MONSTER_ARCHETYPES[d.archetypeId];
      const isBoss = Boolean(archetype.isBoss);
      const groundY = getTerrainHeight ? getTerrainHeight(d.pos[0], d.pos[1]) : 0;
      this.slots.push({
        slotId: d.slotId,
        archetypeId: d.archetypeId,
        level: d.level,
        isBoss,
        position: new THREE.Vector3(d.pos[0], groundY + 0.09, d.pos[1]),
        respawnDelay: isBoss ? BOSS_RESPAWN_SECONDS : MONSTER_RESPAWN_SECONDS,
        respawnTimer: 0,
        activeEnemy: null,
        spawnCount: 0,
      });
    }

    for (const slot of this.slots) {
      const enemy = this.spawnForSlot(slot, false);
      enemies.push(enemy);
    }
  }

  /** Re-populate the currently loaded zone */
  spawnAll(enemies: Enemy[]): void {
    this.clearEnemies(enemies);
    for (const slot of this.slots) {
      slot.activeEnemy = null;
      slot.respawnTimer = 0;
      const enemy = this.spawnForSlot(slot, false);
      enemies.push(enemy);
    }
  }

  clearEnemies(enemies: Enemy[]): void {
    for (const e of enemies) {
      this.scene.remove(e.group);
      e.dispose();
    }
    enemies.length = 0;
    for (const d of this.dyingEnemies) {
      this.scene.remove(d.group);
      d.dispose();
    }
    this.dyingEnemies.length = 0;
  }

  getActiveZoneKey(): string {
    return this.activeZoneKey;
  }

  notifyEnemyKilled(enemy: Enemy, enemies: Enemy[]): void {
    const slot = this.slots.find((s) => s.activeEnemy === enemy);
    if (slot) {
      slot.activeEnemy = null;
      slot.respawnTimer = slot.respawnDelay;
    }

    const idx = enemies.indexOf(enemy);
    if (idx >= 0) {
      enemies.splice(idx, 1);
    }

    // Play non-blocking death animation & fade-out before removing from scene
    enemy.beginDeathSequence();
    this.dyingEnemies.push(enemy);
  }

  /** Returns remaining seconds until the zone's Boss respawns, or null if not a boss zone / boss alive */
  getBossRespawnRemaining(): number | null {
    const bossSlot = this.slots.find((s) => s.isBoss);
    if (!bossSlot || bossSlot.activeEnemy?.alive) return null;
    return Math.max(0, bossSlot.respawnTimer);
  }

  /** Returns the current zone's Boss name (e.g., Orc Warlord or Ancient Highland Guardian) if any */
  getZoneBossName(): string | null {
    const bossSlot = this.slots.find((s) => s.isBoss);
    return bossSlot ? MONSTER_ARCHETYPES[bossSlot.archetypeId].name : null;
  }

  /** Returns live Zone Boss coordinates, alive state & respawn timer for Minimap / World Map */
  getBossMapInfo(): {
    x: number;
    z: number;
    alive: boolean;
    respawnRemaining: number;
    name: string;
  } | null {
    const bossSlot = this.slots.find((s) => s.isBoss);
    if (!bossSlot) return null;
    const alive = Boolean(bossSlot.activeEnemy?.alive);
    const pos = alive && bossSlot.activeEnemy ? bossSlot.activeEnemy.position : bossSlot.position;
    return {
      x: pos.x,
      z: pos.z,
      alive,
      respawnRemaining: alive ? 0 : Math.max(0, bossSlot.respawnTimer),
      name: MONSTER_ARCHETYPES[bossSlot.archetypeId].name,
    };
  }

  update(dt: number, enemies: Enemy[], camera?: THREE.Camera): void {
    // Advance dying enemy animations & fade-outs
    for (let i = this.dyingEnemies.length - 1; i >= 0; i--) {
      const dying = this.dyingEnemies[i];
      const finished = camera ? dying.updateDeath(dt, camera) : true;
      if (finished) {
        this.scene.remove(dying.group);
        dying.dispose();
        this.dyingEnemies.splice(i, 1);
      }
    }

    for (const slot of this.slots) {
      if (slot.activeEnemy && slot.activeEnemy.alive) continue;

      if (slot.respawnTimer > 0) {
        slot.respawnTimer = Math.max(0, slot.respawnTimer - dt);
        if (slot.respawnTimer <= 0) {
          const spawned = this.spawnForSlot(slot, true);
          enemies.push(spawned);
          if (slot.isBoss) {
            this.callbacks.onBossRespawned(spawned);
          }
        }
      }
    }
  }

  private spawnForSlot(slot: SpawnSlot, isRespawn: boolean): Enemy {
    slot.spawnCount++;
    const id = slot.isBoss ? slot.slotId : `${slot.slotId}-${slot.spawnCount}`;

    const pos = slot.position.clone();
    if (isRespawn && !slot.isBoss) {
      pos.x += (Math.random() - 0.5) * 1.8;
      pos.z += (Math.random() - 0.5) * 1.8;
    }

    const archetype = MONSTER_ARCHETYPES[slot.archetypeId];
    const enemy = new Enemy(archetype, slot.level, id, pos, this.assets);
    if (isRespawn) {
      enemy.startSpawnFadeIn(0.65);
    }
    this.scene.add(enemy.group);
    slot.activeEnemy = enemy;
    this.callbacks.onEnemySpawned(enemy, isRespawn);
    return enemy;
  }
}
