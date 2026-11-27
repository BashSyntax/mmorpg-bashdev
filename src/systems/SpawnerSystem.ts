import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import { Enemy, type EnemyKind } from '../entities/Enemy';

export const GOBLIN_RESPAWN_SECONDS = 10;
export const BOSS_RESPAWN_SECONDS = 30;

interface SpawnSlot {
  slotId: string;
  kind: EnemyKind;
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
 * Continuous MMORPG hunting-ground spawner:
 * - Maintains 4 Goblin Raiders (respawn after 10s with fade-in + smoke VFX)
 * - Maintains `boss-orc-horn` Orc Boss (respawn after 30s with banner notification + VFX)
 */
export class SpawnerSystem {
  private readonly slots: SpawnSlot[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly assets: GameAssets,
    private readonly callbacks: SpawnerCallbacks,
  ) {
    // 1 Orc Boss (`boss-orc-horn`) in the north-center courtyard
    this.slots.push({
      slotId: 'boss-orc-horn',
      kind: 'minotaur',
      position: new THREE.Vector3(0, 0.08, -3.8),
      respawnDelay: BOSS_RESPAWN_SECONDS,
      respawnTimer: 0,
      activeEnemy: null,
      spawnCount: 0,
    });

    // 4 Goblin Raider slots flanking the hunting area
    const goblinSpots = [
      new THREE.Vector3(-5.6, 0.08, -1.6),
      new THREE.Vector3(5.6, 0.08, -1.6),
      new THREE.Vector3(-4.6, 0.08, -6.6),
      new THREE.Vector3(4.6, 0.08, -6.6),
    ];
    goblinSpots.forEach((pos, idx) => {
      this.slots.push({
        slotId: `goblin-slot-${idx}`,
        kind: 'goblin',
        position: pos,
        respawnDelay: GOBLIN_RESPAWN_SECONDS,
        respawnTimer: 0,
        activeEnemy: null,
        spawnCount: 0,
      });
    });
  }

  /** Populate all slots immediately (initial spawn or battle reset) */
  spawnAll(enemies: Enemy[]): void {
    // Clear existing enemies cleanly
    for (const e of enemies) {
      this.scene.remove(e.group);
      e.dispose();
    }
    enemies.length = 0;

    for (const slot of this.slots) {
      slot.activeEnemy = null;
      slot.respawnTimer = 0;
      const enemy = this.spawnForSlot(slot, false);
      enemies.push(enemy);
    }
  }

  /** Called when an enemy dies so its slot schedules an automatic respawn */
  notifyEnemyKilled(enemy: Enemy, enemies: Enemy[]): void {
    const slot = this.slots.find((s) => s.activeEnemy === enemy);
    if (slot) {
      slot.activeEnemy = null;
      slot.respawnTimer = slot.respawnDelay;
    }

    // Remove & dispose defeated enemy mesh cleanly from scene and active array
    this.scene.remove(enemy.group);
    enemy.dispose();
    const idx = enemies.indexOf(enemy);
    if (idx >= 0) {
      enemies.splice(idx, 1);
    }
  }

  /** Returns remaining seconds until `boss-orc-horn` respawns, or null if currently alive */
  getBossRespawnRemaining(): number | null {
    const bossSlot = this.slots.find((s) => s.slotId === 'boss-orc-horn');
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
          if (slot.slotId === 'boss-orc-horn') {
            this.callbacks.onBossRespawned(spawned);
          }
        }
      }
    }
  }

  private spawnForSlot(slot: SpawnSlot, isRespawn: boolean): Enemy {
    slot.spawnCount++;
    const id =
      slot.slotId === 'boss-orc-horn'
        ? `boss-orc-horn`
        : `${slot.slotId}-${slot.spawnCount}`;

    const pos = slot.position.clone();
    if (isRespawn && slot.kind === 'goblin') {
      pos.x += (Math.random() - 0.5) * 1.4;
      pos.z += (Math.random() - 0.5) * 1.4;
    }

    const enemy = new Enemy(slot.kind, id, pos, this.assets);
    if (isRespawn) {
      enemy.startSpawnFadeIn(0.65);
    }
    this.scene.add(enemy.group);
    slot.activeEnemy = enemy;
    this.callbacks.onEnemySpawned(enemy, isRespawn);
    return enemy;
  }
}
