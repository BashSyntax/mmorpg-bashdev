import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { ArenaWorld } from '../world/ArenaWorld';
import { Entity } from './Entity';
import type { Enemy } from './Enemy';
import type { Player } from './Player';

export type CompanionRole = 'mage' | 'archer';

export interface CompanionAttackEvent {
  role: CompanionRole;
  origin: THREE.Vector3;
  targetPos: THREE.Vector3;
  spreadCount: number;
}

export class Companion extends Entity {
  public readonly role: CompanionRole;
  public readonly formationOffset: THREE.Vector3;

  private attackCooldown = 1.0;
  private castAnimTimer = 0;
  private shotCounter = 0;
  private reviveTimer = 0;
  private strafeSign = 1;

  constructor(role: CompanionRole, assets: GameAssets) {
    const isMage = role === 'mage';
    super({
      id: `companion-${role}`,
      name: isMage ? 'Lyra' : 'Rowan',
      team: 'party',
      atlasSet: isMage ? assets.sprites.mage : assets.sprites.archer,
      worldWidth: 2.2,
      worldHeight: 2.2,
      radius: 0.5,
      maxHp: isMage ? 210 : 240,
      assets,
    });
    this.role = role;
    this.formationOffset = isMage
      ? new THREE.Vector3(-2.6, 0, 2.0)
      : new THREE.Vector3(2.6, 0, 2.0);
    this.strafeSign = isMage ? -1 : 1;
    this.position.set(this.formationOffset.x, 0.08, 6.5 + this.formationOffset.z);
    this.facingDir.set(0, 0, -1);
  }

  reset(playerPos: THREE.Vector3): void {
    this.hp = this.maxHp;
    this.alive = true;
    this.status.clearAll();
    this.position.set(
      playerPos.x + this.formationOffset.x,
      0.08,
      playerPos.z + this.formationOffset.z,
    );
    this.facingDir.set(0, 0, -1);
    this.velocity.set(0, 0, 0);
    this.knockback.set(0, 0, 0);
    this.attackCooldown = 0.8;
    this.castAnimTimer = 0;
    this.hurtAnimTimer = 0;
    this.reviveTimer = 0;
    this.group.visible = true;
    this.sprite.play('idle', { restart: true });
  }

  updateAI(
    dt: number,
    player: Player,
    enemies: Enemy[],
    camera: THREE.Camera,
    world: ArenaWorld,
  ): CompanionAttackEvent | null {
    if (!this.alive) {
      this.reviveTimer -= dt;
      if (this.reviveTimer <= 0 && player.alive) {
        this.alive = true;
        this.hp = Math.round(this.maxHp * 0.65);
        this.group.visible = true;
        this.position.copy(player.position).add(this.formationOffset);
        this.sprite.triggerHitFlash(0.25);
      }
      this.velocity.set(0, 0, 0);
      this.updateBase(dt, camera, world);
      return null;
    }

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.castAnimTimer > 0) this.castAnimTimer -= dt;

    let bestTarget: Enemy | null = null;
    let bestScore = Infinity;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const d = this.position.distanceTo(enemy.position);
      const score = enemy.isBroken ? d * 0.45 : d;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = enemy;
      }
    }

    const anchor = _tmpAnchor.copy(player.position).add(this.formationOffset);
    const desiredVel = _tmpVel.set(0, 0, 0);
    const moveSpeed = (this.role === 'archer' ? 5.6 : 5.0) * this.status.getSpeedMultiplier();

    let attackEvent: CompanionAttackEvent | null = null;

    if (bestTarget && !this.status.isIncapacitated()) {
      const toEnemy = _tmpToEnemy.subVectors(bestTarget.position, this.position);
      toEnemy.y = 0;
      const dist = toEnemy.length();
      const preferredRange = this.role === 'mage' ? 6.6 : 7.4;

      if (dist < 3.4 && dist > 0.01) {
        desiredVel.copy(toEnemy).normalize().multiplyScalar(-moveSpeed);
      } else if (dist > preferredRange + 2.5) {
        const toAnchor = _tmpToAnchor.subVectors(anchor, this.position);
        toAnchor.y = 0;
        if (toAnchor.length() > 1.0) {
          desiredVel.copy(toAnchor).normalize().multiplyScalar(moveSpeed);
        } else {
          desiredVel.copy(toEnemy).normalize().multiplyScalar(moveSpeed * 0.8);
        }
      } else {
        const toAnchor = _tmpToAnchor.subVectors(anchor, this.position);
        toAnchor.y = 0;
        if (toAnchor.length() > 3.2) {
          desiredVel.copy(toAnchor).normalize().multiplyScalar(moveSpeed * 0.9);
        } else if (dist > 0.01) {
          const tangent = _tmpTangent
            .set(-toEnemy.z * this.strafeSign, 0, toEnemy.x * this.strafeSign)
            .normalize();
          desiredVel.copy(tangent).multiplyScalar(moveSpeed * 0.42);
        }
      }

      // Face target in 8-POV during casts or when within combat range; otherwise face movement
      if (this.castAnimTimer > 0 || dist <= 11.5) {
        if (dist > 0.01) this.facingDir.copy(toEnemy).divideScalar(dist);
      } else if (desiredVel.lengthSq() > 0.25) {
        this.facingDir.copy(desiredVel).normalize();
      }

      // Lock facing toward target when firing ranged attack/spell
      if (dist <= 11.5 && this.attackCooldown <= 0) {
        this.shotCounter++;
        const isBurst = this.shotCounter % 3 === 0;
        this.attackCooldown = this.role === 'mage' ? 1.55 : 1.18;
        this.castAnimTimer = 0.34;
        if (dist > 0.01) {
          this.setFacingDirection(_tmpToEnemy.copy(toEnemy).divideScalar(dist), camera);
        }
        this.sprite.play('attack', { fps: 12, loop: false, restart: true });
        attackEvent = {
          role: this.role,
          origin: this.position.clone().add(new THREE.Vector3(0, 1.05, 0)),
          targetPos: bestTarget.position.clone().add(new THREE.Vector3(0, 0.95, 0)),
          spreadCount: isBurst ? (this.role === 'mage' ? 2 : 3) : 1,
        };
      }
    } else {
      const toAnchor = _tmpToAnchor.subVectors(anchor, this.position);
      toAnchor.y = 0;
      if (toAnchor.length() > 0.75) {
        desiredVel.copy(toAnchor).normalize().multiplyScalar(moveSpeed);
        this.facingDir.copy(desiredVel).normalize();
      }
    }

    this.velocity.lerp(desiredVel, 1 - Math.exp(-8 * dt));

    if (this.castAnimTimer > 0) {
      this.sprite.play('attack', { fps: 12, loop: false });
    } else if (this.hurtAnimTimer > 0) {
      this.sprite.play('hurt', { fps: 8, loop: false });
    } else if (this.velocity.lengthSq() > 0.3) {
      this.sprite.play('walk', { fps: 9, loop: true });
    } else {
      this.sprite.play('idle', { fps: 5, loop: true });
    }

    this.updateBase(dt, camera, world);
    return attackEvent;
  }

  markDefeated(): void {
    this.alive = false;
    this.reviveTimer = 8.0;
    this.group.visible = false;
  }
}

const _tmpAnchor = new THREE.Vector3();
const _tmpVel = new THREE.Vector3();
const _tmpToEnemy = new THREE.Vector3();
const _tmpToAnchor = new THREE.Vector3();
const _tmpTangent = new THREE.Vector3();
