import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import { Enemy } from '../entities/Enemy';
import { MONSTER_ARCHETYPES, type MonsterArchetypeId } from './EnemyRegistry';
import type { ZoneDefinition } from '../world/WorldManager';

export const MONSTER_RESPAWN_SECONDS = 12;
export const BOSS_RESPAWN_SECONDS = 35;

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
 * Natural cluster distribution across 140×140 hunting maps (halfSize = 70).
 * Every spawn stays >= 20 units away from the Town entry portal arrival point (±58.5)
 * so players never suffer portal spawn-camping, progressing from gentler packs near the gate
 * to elite/boss monsters deeper inside each biome.
 */
export const ZONE_ROSTERS: Record<string, ZoneSpawnEntry[]> = {
  // (0, 0) Aetheria Town: STRICT SAFE ZONE — ZERO MONSTERS
  '0,0': [],

  // (0, -1) Emerald Meadow (Lv. 1-10) — Entry from South Gate at (0, +58.5)
  '0,-1': [
    // South Pasture: Meadow Slimes (Lv. 1-3)
    { slotId: 'meadow-slime-0', archetypeId: 'meadow_slime', level: 1, pos: [-18, 30] },
    { slotId: 'meadow-slime-1', archetypeId: 'meadow_slime', level: 2, pos: [-11, 24] },
    { slotId: 'meadow-slime-2', archetypeId: 'meadow_slime', level: 2, pos: [14, 28] },
    { slotId: 'meadow-slime-3', archetypeId: 'meadow_slime', level: 3, pos: [22, 22] },

    // Central Glade: Forest Goblins (Lv. 4-6)
    { slotId: 'meadow-goblin-0', archetypeId: 'forest_goblin', level: 4, pos: [-26, 6] },
    { slotId: 'meadow-goblin-1', archetypeId: 'forest_goblin', level: 5, pos: [-15, -2] },
    { slotId: 'meadow-goblin-2', archetypeId: 'forest_goblin', level: 5, pos: [16, 4] },
    { slotId: 'meadow-goblin-3', archetypeId: 'forest_goblin', level: 6, pos: [26, -4] },

    // Northern Plains: Wild Boars (Lv. 6-8, red-line chargers)
    { slotId: 'meadow-boar-0', archetypeId: 'wild_boar', level: 6, pos: [-32, -20] },
    { slotId: 'meadow-boar-1', archetypeId: 'wild_boar', level: 7, pos: [-14, -26] },
    { slotId: 'meadow-boar-2', archetypeId: 'wild_boar', level: 7, pos: [15, -24] },
    { slotId: 'meadow-boar-3', archetypeId: 'wild_boar', level: 8, pos: [32, -20] },

    // Northern Ridge: Goblin Archers (Lv. 8-10, ranged)
    { slotId: 'meadow-archer-0', archetypeId: 'goblin_archer', level: 8, pos: [-24, -44] },
    { slotId: 'meadow-archer-1', archetypeId: 'goblin_archer', level: 9, pos: [-7, -48] },
    { slotId: 'meadow-archer-2', archetypeId: 'goblin_archer', level: 9, pos: [9, -48] },
    { slotId: 'meadow-archer-3', archetypeId: 'goblin_archer', level: 10, pos: [25, -42] },
  ],

  // (1, 0) Whispering Woods (Lv. 11-20) — Entry from West Gate at (-58.5, 0)
  '1,0': [
    // Western Woods: Shadow Wolves (Lv. 11-14, fast chargers)
    { slotId: 'woods-wolf-0', archetypeId: 'shadow_wolf', level: 11, pos: [-30, -22] },
    { slotId: 'woods-wolf-1', archetypeId: 'shadow_wolf', level: 12, pos: [-24, -8] },
    { slotId: 'woods-wolf-2', archetypeId: 'shadow_wolf', level: 13, pos: [-26, 12] },
    { slotId: 'woods-wolf-3', archetypeId: 'shadow_wolf', level: 14, pos: [-20, 26] },

    // Mid Forest Trail: Hobgoblin Marauders (Lv. 14-16)
    { slotId: 'woods-hob-0', archetypeId: 'hobgoblin_marauder', level: 14, pos: [-4, -22] },
    { slotId: 'woods-hob-1', archetypeId: 'hobgoblin_marauder', level: 15, pos: [4, -4] },
    { slotId: 'woods-hob-2', archetypeId: 'hobgoblin_marauder', level: 15, pos: [6, 14] },
    { slotId: 'woods-hob-3', archetypeId: 'hobgoblin_marauder', level: 16, pos: [-4, 28] },

    // Ancient Shrines: Moss Treants (Lv. 16-18, tanky root-slam AoE)
    { slotId: 'woods-treant-0', archetypeId: 'moss_treant', level: 16, pos: [18, -32] },
    { slotId: 'woods-treant-1', archetypeId: 'moss_treant', level: 17, pos: [24, -10] },
    { slotId: 'woods-treant-2', archetypeId: 'moss_treant', level: 17, pos: [22, 16] },
    { slotId: 'woods-treant-3', archetypeId: 'moss_treant', level: 18, pos: [18, 34] },

    // Deep Eastern Thicket: Venom Spiders (Lv. 18-20, ranged poison bolts)
    { slotId: 'woods-spider-0', archetypeId: 'venom_spider', level: 18, pos: [42, -28] },
    { slotId: 'woods-spider-1', archetypeId: 'venom_spider', level: 19, pos: [46, -8] },
    { slotId: 'woods-spider-2', archetypeId: 'venom_spider', level: 19, pos: [46, 12] },
    { slotId: 'woods-spider-3', archetypeId: 'venom_spider', level: 20, pos: [40, 30] },
  ],

  // (0, 1) Crimson Ruins (Lv. 21-30 — BOSS ZONE) — Entry from North Gate at (0, -58.5)
  '0,1': [
    // Northern Ruined Approach: Skeleton Knights (Lv. 21-24, high DEF)
    { slotId: 'crimson-skel-0', archetypeId: 'skeleton_knight', level: 21, pos: [-22, -32] },
    { slotId: 'crimson-skel-1', archetypeId: 'skeleton_knight', level: 22, pos: [-8, -26] },
    { slotId: 'crimson-skel-2', archetypeId: 'skeleton_knight', level: 23, pos: [10, -26] },
    { slotId: 'crimson-skel-3', archetypeId: 'skeleton_knight', level: 24, pos: [24, -32] },

    // Brazier Flanks: Flame Cultists (Lv. 24-27, ranged fireballs)
    { slotId: 'crimson-cultist-0', archetypeId: 'flame_cultist', level: 24, pos: [-34, -8] },
    { slotId: 'crimson-cultist-1', archetypeId: 'flame_cultist', level: 25, pos: [-28, 12] },
    { slotId: 'crimson-cultist-2', archetypeId: 'flame_cultist', level: 26, pos: [28, -8] },
    { slotId: 'crimson-cultist-3', archetypeId: 'flame_cultist', level: 27, pos: [34, 12] },

    // Southern Bastion: Orc Berserkers (Lv. 27-29, heavy melee)
    { slotId: 'crimson-orc-0', archetypeId: 'orc_berserker', level: 27, pos: [-28, 36] },
    { slotId: 'crimson-orc-1', archetypeId: 'orc_berserker', level: 28, pos: [-10, 44] },
    { slotId: 'crimson-orc-2', archetypeId: 'orc_berserker', level: 28, pos: [12, 44] },
    { slotId: 'crimson-orc-3', archetypeId: 'orc_berserker', level: 29, pos: [28, 36] },

    // Warlord Boss Arena Center: Orc Warlord (Lv. 30 Zone Boss)
    { slotId: 'boss-orc-horn', archetypeId: 'orc_warlord', level: 30, pos: [0, 14] },
  ],

  // (-1, 0) Misty Highlands (Lv. 31-40 — WORLD BOSS ZONE) — Entry from East Gate at (+58.5, 0)
  '-1,0': [
    // Eastern Crystal Terraces: Crystal Golems (Lv. 31-35, knockback AoE slam)
    { slotId: 'highland-golem-0', archetypeId: 'crystal_golem', level: 31, pos: [28, -24] },
    { slotId: 'highland-golem-1', archetypeId: 'crystal_golem', level: 32, pos: [24, 0] },
    { slotId: 'highland-golem-2', archetypeId: 'crystal_golem', level: 33, pos: [28, 24] },
    { slotId: 'highland-golem-3', archetypeId: 'crystal_golem', level: 34, pos: [12, -32] },
    { slotId: 'highland-golem-4', archetypeId: 'crystal_golem', level: 35, pos: [12, 32] },

    // Stormy Crags: Storm Wraiths (Lv. 35-38, ranged lightning orbs)
    { slotId: 'highland-wraith-0', archetypeId: 'storm_wraith', level: 35, pos: [-4, -36] },
    { slotId: 'highland-wraith-1', archetypeId: 'storm_wraith', level: 36, pos: [-4, 36] },
    { slotId: 'highland-wraith-2', archetypeId: 'storm_wraith', level: 37, pos: [-38, -28] },
    { slotId: 'highland-wraith-3', archetypeId: 'storm_wraith', level: 37, pos: [-38, 28] },
    { slotId: 'highland-wraith-4', archetypeId: 'storm_wraith', level: 38, pos: [-46, 0] },

    // Highland Sanctum: Ancient Highland Guardian (Lv. 40 World Boss)
    { slotId: 'boss-highland-guardian', archetypeId: 'ancient_highland_guardian', level: 40, pos: [-18, 0] },
  ],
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
  loadZone(zone: ZoneDefinition, enemies: Enemy[]): void {
    this.clearEnemies(enemies);
    this.activeZoneKey = zone.key;
    this.slots = [];

    if (zone.isSafeZone) return;

    const defs = ZONE_ROSTERS[zone.key] ?? [];
    for (const d of defs) {
      const archetype = MONSTER_ARCHETYPES[d.archetypeId];
      const isBoss = Boolean(archetype.isBoss);
      this.slots.push({
        slotId: d.slotId,
        archetypeId: d.archetypeId,
        level: d.level,
        isBoss,
        position: new THREE.Vector3(d.pos[0], 0.08, d.pos[1]),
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
