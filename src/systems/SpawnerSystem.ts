import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import { Enemy } from '../entities/Enemy';
import { MONSTER_ARCHETYPES, type MonsterArchetypeId } from './EnemyRegistry';
import type { ZoneDefinition } from '../world/WorldManager';

export const MONSTER_RESPAWN_SECONDS = 9;
export const BOSS_RESPAWN_SECONDS = 35;

/**
 * Helper generating a cleanly spaced 4-5 monster pack with 3.2-5.0 unit intra-pack breathing room
 * (strictly >= 3.0 units between any two packmates so idle sprites never clump or overlap).
 */
function buildPack(
  prefix: string,
  archetypeId: MonsterArchetypeId,
  levels: readonly number[],
  cx: number,
  cz: number,
  radius = 2.8,
): ZoneSpawnEntry[] {
  const count = levels.length;
  const out: ZoneSpawnEntry[] = [];
  if (count >= 5) {
    // 1 center leader + outer ring at r >= 3.5u (guarantees >= 3.5u to center & >= 4.2u between ring mates)
    const ringCount = count - 1;
    const outerR = Math.max(3.5, radius);
    out.push({
      slotId: `${prefix}-0`,
      archetypeId,
      level: levels[0],
      pos: [Math.round(cx * 10) / 10, Math.round(cz * 10) / 10],
    });
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2 + 0.35;
      const x = Math.round((cx + Math.cos(angle) * outerR) * 10) / 10;
      const z = Math.round((cz + Math.sin(angle) * outerR) * 10) / 10;
      out.push({
        slotId: `${prefix}-${i + 1}`,
        archetypeId,
        level: levels[i + 1],
        pos: [x, z],
      });
    }
    return out;
  }

  // 4-mob ring: chord distance = radius * sqrt(2). radius 2.55..3.15 -> 3.6..4.45u spacing!
  const safeR = Math.max(2.55, radius);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.35;
    const x = Math.round((cx + Math.cos(angle) * safeR) * 10) / 10;
    const z = Math.round((cz + Math.sin(angle) * safeR) * 10) / 10;
    out.push({
      slotId: `${prefix}-${i}`,
      archetypeId,
      level: levels[i],
      pos: [x, z],
    });
  }
  return out;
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
 * Natural cluster distribution across 140×140 hunting maps (halfSize = 70).
 * Every spawn stays >= 20 units away from the Town entry portal arrival point (±58.5)
 * so players never suffer portal spawn-camping, progressing from gentler packs near the gate
 * to elite/boss monsters deeper inside each biome.
 */
export const ZONE_ROSTERS: Record<string, ZoneSpawnEntry[]> = {
  // (0, 0) Aetheria Town: STRICT SAFE ZONE — ZERO MONSTERS
  '0,0': [],

  // (0, -1) Emerald Meadow (Lv. 1-10) — Entry from South Gate at (0, +58.5)
  // 9 cleanly spaced packs (37 monsters, 3.5-4.5u intra-pack, 12-14u inter-pack)
  '0,-1': [
    // South Pasture: 3 Meadow Slime packs (Lv. 1-3)
    ...buildPack('meadow-slime-w', 'meadow_slime', [1, 2, 2, 3, 2], -20, 29, 3.5),
    ...buildPack('meadow-slime-e', 'meadow_slime', [2, 2, 3, 3], -5, 26, 2.7),
    ...buildPack('meadow-slime-se', 'meadow_slime', [1, 2, 3, 2], 16, 27, 2.7),

    // Central Glade: 3 Forest Goblin packs (Lv. 4-6)
    ...buildPack('meadow-goblin-w', 'forest_goblin', [4, 5, 5, 6], -22, 6, 2.8),
    ...buildPack('meadow-goblin-c', 'forest_goblin', [4, 5, 6, 5], -8, 3, 2.75),
    ...buildPack('meadow-goblin-e', 'forest_goblin', [5, 5, 6, 6], 18, 4, 2.8),

    // Northern Plains: Wild Boars & Goblin Archers (Lv. 6-10)
    ...buildPack('meadow-boar-w', 'wild_boar', [6, 7, 7, 8], -20, -22, 2.9),
    ...buildPack('meadow-boar-e', 'wild_boar', [7, 7, 8, 8], -6, -25, 2.9),
    ...buildPack('meadow-archer-n', 'goblin_archer', [8, 9, 9, 10], 16, -36, 2.9),
  ],

  // (1, 0) Whispering Woods (Lv. 11-20) — Entry from West Gate at (-58.5, 0)
  // 7 cleanly spaced packs (29 monsters, 3.5-4.6u intra-pack, 12-14u inter-pack)
  '1,0': [
    // Western Woods: 2 Shadow Wolf packs (Lv. 11-14)
    ...buildPack('woods-wolf-nw', 'shadow_wolf', [11, 12, 13, 14, 12], -27, -14, 3.55),
    ...buildPack('woods-wolf-sw', 'shadow_wolf', [12, 13, 13, 14], -25, 0, 2.8),

    // Mid Forest Trail: 2 Hobgoblin Marauder packs (Lv. 14-16)
    ...buildPack('woods-hob-n', 'hobgoblin_marauder', [14, 15, 15, 16], -4, -16, 2.85),
    ...buildPack('woods-hob-s', 'hobgoblin_marauder', [14, 15, 16, 16], -2, -2, 2.85),

    // Ancient Shrines: Moss Treants (Lv. 16-18)
    ...buildPack('woods-treant-c', 'moss_treant', [16, 17, 17, 18], 18, -14, 3.1),
    ...buildPack('woods-treant-s', 'moss_treant', [16, 17, 18, 18], 20, 2, 3.1),

    // Deep Eastern Thicket: Venom Spiders (Lv. 18-20)
    ...buildPack('woods-spider-e', 'venom_spider', [18, 19, 19, 20], 39, -4, 2.85),
  ],

  // (0, 1) Crimson Ruins (Lv. 21-30 — BOSS ZONE) — Entry from North Gate at (0, -58.5)
  // 6 cleanly spaced packs + Orc Warlord Boss (25 monsters)
  '0,1': [
    // Northern Ruined Approach: 2 Skeleton Knight packs (Lv. 21-24)
    ...buildPack('crimson-skel-w', 'skeleton_knight', [21, 22, 23, 24], -18, -29, 2.85),
    ...buildPack('crimson-skel-e', 'skeleton_knight', [22, 23, 23, 24], -4, -27, 2.85),

    // Brazier Flanks: 2 Flame Cultist covens (Lv. 24-27)
    ...buildPack('crimson-cultist-w', 'flame_cultist', [24, 25, 26, 27], -30, -4, 2.85),
    ...buildPack('crimson-cultist-e', 'flame_cultist', [25, 26, 26, 27], 30, -4, 2.85),

    // Southern Bastion: 2 Orc Berserker warbands (Lv. 27-29)
    ...buildPack('crimson-orc-w', 'orc_berserker', [27, 28, 28, 29], -21, 36, 2.95),
    ...buildPack('crimson-orc-e', 'orc_berserker', [27, 28, 29, 29], -7, 39, 2.95),

    // Warlord Boss Arena Center: Orc Warlord (Lv. 30 Zone Boss)
    { slotId: 'boss-orc-horn', archetypeId: 'orc_warlord', level: 30, pos: [0, 14] },
  ],

  // (-1, 0) Misty Highlands (Lv. 31-40 — WORLD BOSS ZONE) — Entry from East Gate at (+58.5, 0)
  // 6 cleanly spaced packs + Ancient Highland Guardian World Boss (25 monsters, clear of Watchtowers at (26, ±24))
  '-1,0': [
    // Eastern Crystal Terraces: 3 Crystal Golem packs (Lv. 31-35)
    ...buildPack('highland-golem-ne', 'crystal_golem', [31, 32, 33, 34], 36, -18, 3.1),
    ...buildPack('highland-golem-e', 'crystal_golem', [32, 33, 34, 35], 24, -7, 3.1),
    ...buildPack('highland-golem-se', 'crystal_golem', [33, 34, 34, 35], 36, 18, 3.1),

    // Stormy Crags: 3 Storm Wraith packs (Lv. 35-38)
    ...buildPack('highland-wraith-n', 'storm_wraith', [35, 36, 37, 38], 2, -31, 2.9),
    ...buildPack('highland-wraith-s', 'storm_wraith', [35, 36, 37, 38], 2, 31, 2.9),
    ...buildPack('highland-wraith-w', 'storm_wraith', [36, 37, 37, 38], -40, -4, 2.9),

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
