import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { CombatSystem } from '../combat/CombatSystem';
import { SpriteAnimator } from '../core/SpriteAnimator';
import type { WorldManager } from '../world/WorldManager';
import { Direction8, resolveDirection8FromYaw } from './Direction8';
import type { Enemy } from './Enemy';
import type { Player } from './Player';

export type CompanionMode = 'off' | 'cleric' | 'knight';

export interface CompanionSpec {
  id: Exclude<CompanionMode, 'off'>;
  name: string;
  shortLabel: string;
  spriteRole: 'support' | 'warrior';
  auraColor: number;
  followSideOffset: number;
  attackRange: number;
  attackCooldown: number;
  damageScale: number;
  healCooldown: number;
  healPct: number;
}

export const COMPANION_SPECS: Record<Exclude<CompanionMode, 'off'>, CompanionSpec> = {
  cleric: {
    id: 'cleric',
    name: 'Cleric Lyra',
    shortLabel: 'Cleric',
    spriteRole: 'support',
    auraColor: 0x7ef5b2,
    followSideOffset: -2.1,
    attackRange: 7.2,
    attackCooldown: 1.75,
    damageScale: 0.28,
    healCooldown: 9.5,
    healPct: 0.18,
  },
  knight: {
    id: 'knight',
    name: 'Vanguard Cedric',
    shortLabel: 'Knight',
    spriteRole: 'warrior',
    auraColor: 0x8bc6ff,
    followSideOffset: 2.1,
    attackRange: 2.4,
    attackCooldown: 1.35,
    damageScale: 0.38,
    healCooldown: 0,
    healPct: 0,
  },
};

const _tmpVec = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();

/**
 * Optional AI Mercenary Companion (`Cleric Lyra` or `Vanguard Cedric`).
 *
 * - Follows the hero smoothly at a natural formation offset across stepped elevations & stairs.
 * - Strictly assists against monsters the hero has already engaged (never pulls distant packs).
 * - Modestly scaled damage & heal cooldowns preserve Boss balance — the hero stays the main
 *   damage dealer and must manually dodge telegraphed Boss AoEs.
 */
export class Companion {
  public readonly group = new THREE.Group();
  public mode: CompanionMode = 'off';

  private sprite: SpriteAnimator | null = null;
  private contactShadow: THREE.Mesh | null = null;
  private auraRing: THREE.Mesh | null = null;

  private readonly facingDir = new THREE.Vector3(0, 0, 1);
  private direction8: Direction8 = Direction8.S;
  private attackCooldown = 0.6;
  private healCooldown = 2.0;
  private animLockTimer = 0;
  private elapsed = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly assets: GameAssets,
  ) {
    this.group.visible = false;
    this.scene.add(this.group);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  get activeSpec(): CompanionSpec | null {
    return this.mode === 'off' ? null : COMPANION_SPECS[this.mode];
  }

  setMode(mode: CompanionMode, anchorPos?: THREE.Vector3, world?: WorldManager): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.rebuildVisuals();

    if (mode === 'off') {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.attackCooldown = 0.5;
    this.healCooldown = 2.0;
    if (anchorPos) {
      this.snapNearPlayer(anchorPos, world);
    }
  }

  snapNearPlayer(playerPos: THREE.Vector3, world?: WorldManager): void {
    const spec = this.activeSpec;
    if (!spec) return;
    const x = playerPos.x + spec.followSideOffset;
    const z = playerPos.z + 1.6;
    const y = (world ? world.getTerrainHeight(x, z) : playerPos.y - 0.09) + 0.09;
    this.group.position.set(x, y, z);
    if (world) {
      world.resolveCollision(this.group.position, 0.52);
      this.group.position.y = world.getTerrainHeight(this.group.position.x, this.group.position.z) + 0.09;
    }
  }

  private rebuildVisuals(): void {
    if (this.sprite) {
      this.group.remove(this.sprite.mesh);
      this.sprite.dispose();
      this.sprite = null;
    }
    if (this.contactShadow) {
      this.group.remove(this.contactShadow);
      this.contactShadow.geometry.dispose();
      (this.contactShadow.material as THREE.Material).dispose();
      this.contactShadow = null;
    }
    if (this.auraRing) {
      this.group.remove(this.auraRing);
      this.auraRing.geometry.dispose();
      (this.auraRing.material as THREE.Material).dispose();
      this.auraRing = null;
    }

    const spec = this.activeSpec;
    if (!spec) return;

    const atlasSet = this.assets.sprites[spec.spriteRole];
    const cellAspect =
      atlasSet.idle.frameHeight > 0 ? atlasSet.idle.frameWidth / atlasSet.idle.frameHeight : 1;
    const worldHeight = 2.02;
    const worldWidth = worldHeight * cellAspect;

    this.sprite = new SpriteAnimator(atlasSet, worldWidth, worldHeight);
    this.sprite.mesh.position.y = -0.02;
    this.sprite.play('idle', { loop: true });
    this.group.add(this.sprite.mesh);

    const shadow = this.assets.envManual.createGroundShadow(0, 0, 0.72, 0.46, 0);
    shadow.position.set(0, 0.025, 0);
    shadow.renderOrder = 2;
    this.contactShadow = shadow;
    this.group.add(shadow);

    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshBasicMaterial({
        map: this.assets.vfx.selectionRing,
        color: spec.auraColor,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.auraRing = ring;
    this.group.add(ring);
  }

  syncCameraYaw(cameraYaw: number): void {
    if (!this.sprite || !this.group.visible) return;
    const worldYaw = Math.atan2(this.facingDir.x, this.facingDir.z);
    this.direction8 = resolveDirection8FromYaw(cameraYaw, worldYaw, this.direction8);
    this.sprite.setDirection8(this.direction8);
    this.sprite.billboardToCameraYaw(cameraYaw);
  }

  update(
    dt: number,
    player: Player | null,
    enemies: Enemy[],
    world: WorldManager,
    combat: CombatSystem,
    cameraYaw: number,
  ): void {
    const spec = this.activeSpec;
    if (!spec || !this.sprite || !player || !player.alive) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.elapsed += dt;
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.healCooldown > 0) this.healCooldown = Math.max(0, this.healCooldown - dt);
    if (this.animLockTimer > 0) this.animLockTimer = Math.max(0, this.animLockTimer - dt);

    // 1. Cleric Support Heal (modest 18% Max HP heal on 9.5s cooldown when player HP < 72%)
    if (
      spec.healCooldown > 0 &&
      this.healCooldown <= 0 &&
      player.hp < player.maxHp * 0.72
    ) {
      const healAmt = Math.max(10, Math.round(player.maxHp * spec.healPct));
      player.hp = Math.min(player.maxHp, player.hp + healAmt);
      this.healCooldown = spec.healCooldown;
      this.animLockTimer = 0.36;
      this.sprite.play('attack', { fps: 12, loop: false, restart: true });
      combat.spawnCompanionHealVFX(player, healAmt);
    }

    // 2. Find an actively engaged enemy near the hero (NEVER pull unprovoked distant packs!)
    let assistTarget: Enemy | null = null;
    if (!world.currentZone.isSafeZone && player.combatCooldownTimer > 0) {
      let bestDist = 8.2;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;
        const dPlayer = Math.hypot(
          e.position.x - player.position.x,
          e.position.z - player.position.z,
        );
        // Only assist against monsters already close/engaged with the player
        if (dPlayer < bestDist && (e.hp < e.maxHp || dPlayer < 6.4)) {
          bestDist = dPlayer;
          assistTarget = e;
        }
      }
    }

    // 3. Determine movement goal (engage assist target or follow hero at natural offset)
    const distToPlayer = Math.hypot(
      player.position.x - this.group.position.x,
      player.position.z - this.group.position.z,
    );

    // Gracefully warp to hero if separated by >18u (e.g., after climbing a cliff ladder)
    if (distToPlayer > 18.0 && !player.isClimbing) {
      this.snapNearPlayer(player.position, world);
    }

    let moving = false;
    if (assistTarget && distToPlayer < 13.0) {
      const dx = assistTarget.position.x - this.group.position.x;
      const dz = assistTarget.position.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.05) {
        this.facingDir.set(dx / dist, 0, dz / dist);
      }

      if (dist <= spec.attackRange + assistTarget.radius) {
        if (this.attackCooldown <= 0) {
          this.attackCooldown = spec.attackCooldown;
          this.animLockTimer = 0.32;
          this.sprite.play('attack', { fps: 14, loop: false, restart: true });
          const dmg = Math.max(4, Math.round(player.effectiveAtk * spec.damageScale));
          combat.applyCompanionStrike(
            player,
            assistTarget,
            dmg,
            this.facingDir.clone(),
            spec.id === 'cleric',
          );
        }
      } else {
        const moveSpeed = 7.4;
        const step = Math.min(dist - spec.attackRange * 0.85, moveSpeed * dt);
        if (step > 0.001) {
          this.group.position.x += (dx / dist) * step;
          this.group.position.z += (dz / dist) * step;
          moving = true;
        }
      }
    } else {
      // Natural formation offset trailing behind/beside the hero
      const pFwdX = player.facingDir.x;
      const pFwdZ = player.facingDir.z;
      const pRightX = -pFwdZ;
      const pRightZ = pFwdX;

      _desiredPos.set(
        player.position.x - pFwdX * 1.9 + pRightX * spec.followSideOffset,
        0,
        player.position.z - pFwdZ * 1.9 + pRightZ * spec.followSideOffset,
      );

      _tmpVec.set(
        _desiredPos.x - this.group.position.x,
        0,
        _desiredPos.z - this.group.position.z,
      );
      const dist = _tmpVec.length();
      if (dist > 0.65) {
        const followSpeed = Math.min(9.5, 5.2 + dist * 0.65);
        const step = Math.min(dist, followSpeed * dt);
        _tmpVec.divideScalar(dist);
        this.group.position.x += _tmpVec.x * step;
        this.group.position.z += _tmpVec.z * step;
        this.facingDir.copy(_tmpVec);
        moving = true;
      }
    }

    // Resolve collisions & snap smoothly to stepped terrain height
    world.resolveCollision(this.group.position, 0.5);
    this.group.position.y =
      world.getTerrainHeight(this.group.position.x, this.group.position.z) + 0.09;

    // Update animation & subtle aura pulse
    if (this.animLockTimer <= 0) {
      if (moving) {
        this.sprite.play('walk', { fps: 9.0, loop: true });
      } else {
        this.sprite.play('idle', { fps: 5.5, loop: true });
      }
    }
    this.sprite.update(dt);
    this.syncCameraYaw(cameraYaw);

    if (this.auraRing) {
      this.auraRing.rotation.z = this.elapsed * 0.7;
    }
  }

  dispose(): void {
    this.mode = 'off';
    this.rebuildVisuals();
    this.scene.remove(this.group);
  }
}
