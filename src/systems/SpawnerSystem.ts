import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import { Enemy, type EnemyArchetypeConfig } from '../entities/Enemy';
import type { ZoneDefinition } from '../world/WorldManager';

export const MONSTER_RESPAWN_SECONDS = 10;
export const BOSS_RESPAWN_SECONDS = 30;

interface SpawnSlot {
  slotId: string;
  spec: EnemyArchetypeConfig;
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

const ZONE_ROSTERS: Record<string, Array<{ slotId: string; spec: EnemyArchetypeConfig; pos: [number, number] }>> = {
  // (0, 0) Aetheria Town: STRICT SAFE ZONE — ZERO MONSTERS
  '0,0': [],

  // (0, -1) Emerald Meadow (Lv. 1-10)
  '0,-1': [
    {
      slotId: 'meadow-0',
      spec: {
        kind: 'goblin',
        name: 'Forest Slime',
        level: 2,
        maxHp: 115,
        maxBreak: 42,
        attackDamage: 11,
        expReward: 34,
        zoneTier: 1,
        scaleMult: 0.88,
      },
      pos: [-5.4, -2.0],
    },
    {
      slotId: 'meadow-1',
      spec: {
        kind: 'goblin',
        name: 'Goblin Scout',
        level: 4,
        maxHp: 150,
        maxBreak: 52,
        attackDamage: 14,
        expReward: 42,
        zoneTier: 1,
        scaleMult: 0.96,
      },
      pos: [5.4, -2.0],
    },
    {
      slotId: 'meadow-2',
      spec: {
        kind: 'goblin',
        name: 'Goblin Raider',
        level: 6,
        maxHp: 185,
        maxBreak: 60,
        attackDamage: 17,
        expReward: 52,
        zoneTier: 1,
        scaleMult: 1.04,
      },
      pos: [-4.8, -7.2],
    },
    {
      slotId: 'meadow-3',
      spec: {
        kind: 'goblin',
        name: 'Goblin Raider',
        level: 7,
        maxHp: 205,
        maxBreak: 65,
        attackDamage: 19,
        expReward: 58,
        zoneTier: 1,
        scaleMult: 1.06,
      },
      pos: [4.8, -7.2],
    },
    {
      slotId: 'meadow-4',
      spec: {
        kind: 'goblin',
        name: 'Goblin Scout',
        level: 5,
        maxHp: 165,
        maxBreak: 55,
        attackDamage: 15,
        expReward: 46,
        zoneTier: 1,
        scaleMult: 1.0,
      },
      pos: [0.0, -5.2],
    },
  ],

  // (1, 0) Whispering Woods (Lv. 11-20)
  '1,0': [
    {
      slotId: 'woods-0',
      spec: {
        kind: 'goblin',
        name: 'Hobgoblin Brute',
        level: 13,
        maxHp: 390,
        maxBreak: 88,
        attackDamage: 27,
        expReward: 115,
        zoneTier: 2,
        scaleMult: 1.14,
      },
      pos: [1.5, -5.8],
    },
    {
      slotId: 'woods-1',
      spec: {
        kind: 'goblin',
        name: 'Shadow Wolf',
        level: 15,
        maxHp: 440,
        maxBreak: 95,
        attackDamage: 30,
        expReward: 132,
        zoneTier: 2,
        scaleMult: 1.08,
      },
      pos: [1.5, 5.8],
    },
    {
      slotId: 'woods-2',
      spec: {
        kind: 'minotaur',
        name: 'Orc Scout',
        level: 18,
        maxHp: 560,
        maxBreak: 115,
        attackDamage: 34,
        expReward: 165,
        zoneTier: 2,
        scaleMult: 0.96,
      },
      pos: [6.8, -3.5],
    },
    {
      slotId: 'woods-3',
      spec: {
        kind: 'goblin',
        name: 'Hobgoblin Brute',
        level: 16,
        maxHp: 470,
        maxBreak: 100,
        attackDamage: 31,
        expReward: 145,
        zoneTier: 2,
        scaleMult: 1.15,
      },
      pos: [6.8, 3.8],
    },
    {
      slotId: 'woods-4',
      spec: {
        kind: 'goblin',
        name: 'Shadow Wolf',
        level: 14,
        maxHp: 410,
        maxBreak: 90,
        attackDamage: 28,
        expReward: 125,
        zoneTier: 2,
        scaleMult: 1.06,
      },
      pos: [3.2, 0.2],
    },
  ],

  // (0, 1) Crimson Ruins (Lv. 21-30 — BOSS ZONE)
  '0,1': [
    {
      slotId: 'boss-orc-horn',
      spec: {
        kind: 'minotaur',
        name: 'Ironhorn Orc Warlord',
        level: 28,
        maxHp: 1850,
        maxBreak: 210,
        attackDamage: 46,
        expReward: 420,
        zoneTier: 3,
        isBoss: true,
      },
      pos: [0.0, 4.4],
    },
    {
      slotId: 'crimson-0',
      spec: {
        kind: 'goblin',
        name: 'Crimson Raider',
        level: 23,
        maxHp: 680,
        maxBreak: 120,
        attackDamage: 38,
        expReward: 215,
        zoneTier: 3,
        scaleMult: 1.16,
      },
      pos: [-5.8, 1.2],
    },
    {
      slotId: 'crimson-1',
      spec: {
        kind: 'goblin',
        name: 'Crimson Raider',
        level: 24,
        maxHp: 720,
        maxBreak: 125,
        attackDamage: 40,
        expReward: 230,
        zoneTier: 3,
        scaleMult: 1.16,
      },
      pos: [5.8, 1.2],
    },
    {
      slotId: 'crimson-2',
      spec: {
        kind: 'minotaur',
        name: 'Warlord Guard',
        level: 26,
        maxHp: 880,
        maxBreak: 145,
        attackDamage: 43,
        expReward: 270,
        zoneTier: 3,
        scaleMult: 1.02,
      },
      pos: [-4.6, 7.6],
    },
    {
      slotId: 'crimson-3',
      spec: {
        kind: 'minotaur',
        name: 'Warlord Guard',
        level: 26,
        maxHp: 880,
        maxBreak: 145,
        attackDamage: 43,
        expReward: 270,
        zoneTier: 3,
        scaleMult: 1.02,
      },
      pos: [4.6, 7.6],
    },
  ],

  // (-1, 0) Misty Highlands (Lv. 31-40)
  '-1,0': [
    {
      slotId: 'highland-0',
      spec: {
        kind: 'goblin',
        name: 'Highland Stalker',
        level: 33,
        maxHp: 1120,
        maxBreak: 165,
        attackDamage: 52,
        expReward: 380,
        zoneTier: 4,
        scaleMult: 1.18,
      },
      pos: [-2.2, -5.6],
    },
    {
      slotId: 'highland-1',
      spec: {
        kind: 'goblin',
        name: 'Highland Stalker',
        level: 34,
        maxHp: 1180,
        maxBreak: 170,
        attackDamage: 54,
        expReward: 400,
        zoneTier: 4,
        scaleMult: 1.18,
      },
      pos: [-2.2, 5.6],
    },
    {
      slotId: 'highland-2',
      spec: {
        kind: 'minotaur',
        name: 'Crystal Sentinel',
        level: 36,
        maxHp: 1480,
        maxBreak: 195,
        attackDamage: 58,
        expReward: 480,
        zoneTier: 4,
        scaleMult: 1.08,
      },
      pos: [-7.2, -3.4],
    },
    {
      slotId: 'highland-3',
      spec: {
        kind: 'minotaur',
        name: 'Elder Highland Chief',
        level: 38,
        maxHp: 1720,
        maxBreak: 215,
        attackDamage: 62,
        expReward: 560,
        zoneTier: 4,
        scaleMult: 1.15,
      },
      pos: [-7.2, 3.6],
    },
  ],
};

/**
 * Zone-Aware Continuous MMORPG Auto-Respawn Spawner:
 * - Spawns ZERO monsters in Aetheria Town (0, 0).
 * - Populates level-scaled hunting rosters for (0, -1), (1, 0), (0, 1), and (-1, 0).
 */
export class SpawnerSystem {
  private slots: SpawnSlot[] = [];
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
      this.slots.push({
        slotId: d.slotId,
        spec: d.spec,
        position: new THREE.Vector3(d.pos[0], 0.08, d.pos[1]),
        respawnDelay: d.spec.isBoss ? BOSS_RESPAWN_SECONDS : MONSTER_RESPAWN_SECONDS,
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

    this.scene.remove(enemy.group);
    enemy.dispose();
    const idx = enemies.indexOf(enemy);
    if (idx >= 0) {
      enemies.splice(idx, 1);
    }
  }

  /** Returns remaining seconds until the zone's Boss respawns, or null if not a boss zone / boss alive */
  getBossRespawnRemaining(): number | null {
    const bossSlot = this.slots.find((s) => s.spec.isBoss);
    if (!bossSlot || bossSlot.activeEnemy?.alive) return null;
    return Math.max(0, bossSlot.respawnTimer);
  }

  update(dt: number, enemies: Enemy[]): void {
    for (const slot of this.slots) {
      if (slot.activeEnemy && slot.activeEnemy.alive) continue;

      if (slot.respawnTimer > 0) {
        slot.respawnTimer = Math.max(0, slot.respawnTimer - dt);
        if (slot.respawnTimer <= 0) {
          const spawned = this.spawnForSlot(slot, true);
          enemies.push(spawned);
          if (slot.spec.isBoss) {
            this.callbacks.onBossRespawned(spawned);
          }
        }
      }
    }
  }

  private spawnForSlot(slot: SpawnSlot, isRespawn: boolean): Enemy {
    slot.spawnCount++;
    const id = slot.spec.isBoss ? slot.slotId : `${slot.slotId}-${slot.spawnCount}`;

    const pos = slot.position.clone();
    if (isRespawn && !slot.spec.isBoss) {
      pos.x += (Math.random() - 0.5) * 1.4;
      pos.z += (Math.random() - 0.5) * 1.4;
    }

    const enemy = new Enemy(slot.spec, id, pos, this.assets);
    if (isRespawn) {
      enemy.startSpawnFadeIn(0.65);
    }
    this.scene.add(enemy.group);
    slot.activeEnemy = enemy;
    this.callbacks.onEnemySpawned(enemy, isRespawn);
    return enemy;
  }
}
