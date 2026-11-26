import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { InputManager } from '../core/Input';
import type { ArenaWorld } from '../world/ArenaWorld';
import {
  Direction8,
  direction8ToWorldVector,
  getCameraGroundBasis,
  resolveDirection8,
} from './Direction8';
import { Entity } from './Entity';
import type { Enemy } from './Enemy';

export interface PlayerActionRequest {
  type: 'melee' | 'special' | 'dash';
  comboStep?: number;
  direction: THREE.Vector3;
  direction8: Direction8;
}

export class Player extends Entity {
  public readonly moveSpeed = 6.6;
  public readonly dashSpeed = 16.8;

  public comboStep = 0;
  public comboResetTimer = 0;
  public attackCooldown = 0;

  public specialCooldown = 0;
  public readonly specialMaxCooldown = 4.5;

  public dashCooldown = 0;
  public readonly dashMaxCooldown = 0.85;
  public dashTimer = 0;
  private dashDir = new THREE.Vector3(0, 0, -1);

  private slashAnimTimer = 0;
  private attackFacingLockTimer = 0;

  constructor(assets: GameAssets) {
    super({
      id: 'player-knight',
      name: 'Vaelen',
      team: 'party',
      atlasSet: assets.sprites.knight,
      worldWidth: 2.35,
      worldHeight: 2.35,
      radius: 0.58,
      maxHp: 320,
      assets,
    });
    this.position.set(0, 0.08, 6.5);
    this.facingDir.set(0, 0, -1);
    this.direction8 = Direction8.N;
  }

  reset(): void {
    this.hp = this.maxHp;
    this.alive = true;
    this.status.clearAll();
    this.position.set(0, 0.08, 6.5);
    this.facingDir.set(0, 0, -1);
    this.direction8 = Direction8.N;
    this.velocity.set(0, 0, 0);
    this.knockback.set(0, 0, 0);
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.attackCooldown = 0;
    this.specialCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.invulnTimer = 0;
    this.hurtAnimTimer = 0;
    this.slashAnimTimer = 0;
    this.attackFacingLockTimer = 0;
    this.group.visible = true;
    this.sprite.play('idle', { restart: true });
  }

  /**
   * Resolves the attack vector with soft target-lock: if an enemy is close and the player
   * is idle or leaning generally toward it, lock onto that enemy; otherwise respect explicit
   * directional input. Quantizes to the exact 8-POV sector so animation & 3D hitbox align!
   */
  private resolveLockedAttackDirection(
    moveWorld: THREE.Vector3,
    enemies: Enemy[],
    camera: THREE.Camera,
    preferBroken: boolean,
  ): { worldDir: THREE.Vector3; dir8: Direction8 } {
    const hasMoveInput = moveWorld.lengthSq() > 0.01;
    let lockedTarget: Enemy | null = null;
    let bestScore = Infinity;
    const maxLockDist = preferBroken ? 8.2 : 4.9;

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      if (preferBroken && !enemy.isBroken) continue;
      const dx = enemy.position.x - this.position.x;
      const dz = enemy.position.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxLockDist + enemy.radius) continue;

      if (hasMoveInput && !preferBroken && dist > 0.01) {
        const dot = (dx * moveWorld.x + dz * moveWorld.z) / dist;
        // If player deliberately holds away from an enemy, honor their manual 8-way aim!
        if (dot < 0.25) continue;
      }

      const score = enemy.isBroken ? dist * 0.5 : dist;
      if (score < bestScore) {
        bestScore = score;
        lockedTarget = enemy;
      }
    }

    const rawDir = _tmpRawDir;
    if (lockedTarget) {
      rawDir.subVectors(lockedTarget.position, this.position).setY(0);
      if (rawDir.lengthSq() < 1e-5) rawDir.copy(this.facingDir);
      else rawDir.normalize();
    } else if (hasMoveInput) {
      rawDir.copy(moveWorld).normalize();
    } else {
      rawDir.copy(this.facingDir).normalize();
    }

    const dir8 = resolveDirection8(rawDir, camera, this.direction8);
    const alignedWorld = direction8ToWorldVector(dir8, camera, new THREE.Vector3());
    this.facingDir.copy(alignedWorld);
    this.direction8 = dir8;
    this.sprite.setDirection8(dir8);
    return { worldDir: alignedWorld, dir8 };
  }

  updatePlayer(
    dt: number,
    input: InputManager,
    camera: THREE.Camera,
    world: ArenaWorld,
    enemies: Enemy[],
    hasBrokenEnemyNearby: boolean,
  ): PlayerActionRequest[] {
    const actions: PlayerActionRequest[] = [];

    if (!this.alive) {
      this.velocity.set(0, 0, 0);
      this.updateBase(dt, camera, world);
      return actions;
    }

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.specialCooldown > 0) this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.slashAnimTimer > 0) this.slashAnimTimer = Math.max(0, this.slashAnimTimer - dt);
    if (this.attackFacingLockTimer > 0) {
      this.attackFacingLockTimer = Math.max(0, this.attackFacingLockTimer - dt);
    }

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    // Camera-relative 8-way input vector (WASD / Arrow keys)
    const rawInput = input.getMoveVector(_rawInput);
    const { forward, right } = getCameraGroundBasis(camera);
    const moveWorld = _moveWorld
      .set(0, 0, 0)
      .addScaledVector(right, rawInput.x)
      .addScaledVector(forward, -rawInput.z);
    if (moveWorld.lengthSq() > 0.001) moveWorld.normalize();

    // Update facing freely when not locked mid-swing
    if (moveWorld.lengthSq() > 0.01 && this.attackFacingLockTimer <= 0) {
      this.facingDir.copy(moveWorld);
    }

    // Dash input (Shift)
    if (input.consumeDash() && this.dashCooldown <= 0 && !this.status.isIncapacitated()) {
      this.dashDir.copy(moveWorld.lengthSq() > 0.01 ? moveWorld : this.facingDir).normalize();
      this.facingDir.copy(this.dashDir);
      const dir8 = resolveDirection8(this.dashDir, camera, this.direction8);
      this.direction8 = dir8;
      this.dashTimer = 0.2;
      this.dashCooldown = this.dashMaxCooldown;
      this.invulnTimer = 0.28;
      actions.push({ type: 'dash', direction: this.dashDir.clone(), direction8: dir8 });
    }

    // Special / FINISH! input (K) — lock facing onto broken enemy (if nearby) or aligned 8-dir!
    const canSpecial = this.specialCooldown <= 0 || hasBrokenEnemyNearby;
    if (input.consumeSpecial() && canSpecial && !this.status.isIncapacitated()) {
      const { worldDir, dir8 } = this.resolveLockedAttackDirection(
        moveWorld,
        enemies,
        camera,
        hasBrokenEnemyNearby,
      );
      this.specialCooldown = this.specialMaxCooldown;
      this.attackCooldown = 0.34;
      this.slashAnimTimer = 0.38;
      this.attackFacingLockTimer = 0.32;
      this.sprite.play('attack', { fps: 14, loop: false, restart: true });
      actions.push({ type: 'special', direction: worldDir, direction8: dir8 });
    }
    // Basic 3-hit directional melee combo (Space or J)
    else if (input.consumeAttack() && this.attackCooldown <= 0 && !this.status.isIncapacitated()) {
      const { worldDir, dir8 } = this.resolveLockedAttackDirection(
        moveWorld,
        enemies,
        camera,
        false,
      );
      const step = this.comboStep;
      this.comboStep = (this.comboStep + 1) % 3;
      this.comboResetTimer = 0.78;
      this.attackCooldown = step === 2 ? 0.38 : 0.22;
      this.slashAnimTimer = step === 2 ? 0.34 : 0.26;
      this.attackFacingLockTimer = step === 2 ? 0.3 : 0.2;
      this.sprite.play('attack', { fps: step === 2 ? 12 : 16, loop: false, restart: true });

      // Directional forward lunge along exact 8-POV strike vector
      this.knockback.addScaledVector(worldDir, step === 2 ? 7.5 : 4.2);

      actions.push({
        type: 'melee',
        comboStep: step,
        direction: worldDir,
        direction8: dir8,
      });
    }

    // Movement velocity
    const speedMult = this.status.getSpeedMultiplier();
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.velocity.copy(this.dashDir).multiplyScalar(this.dashSpeed);
      this.sprite.setEmissiveGlow(0x2868a8, 0.8);
    } else {
      this.sprite.setEmissiveGlow(0x000000, 1.0);
      const attackSlow = this.slashAnimTimer > 0 ? 0.45 : 1.0;
      this.velocity.copy(moveWorld).multiplyScalar(this.moveSpeed * speedMult * attackSlow);
    }

    // Select active 8-POV motion atlas (`idle`, `walk`, `attack`, `hurt`)
    if (this.slashAnimTimer > 0) {
      this.sprite.play('attack', { fps: 14, loop: false });
    } else if (this.hurtAnimTimer > 0) {
      this.sprite.play('hurt', { fps: 8, loop: false });
    } else if (this.velocity.lengthSq() > 0.25) {
      this.sprite.play('walk', { fps: this.dashTimer > 0 ? 15 : 10, loop: true });
    } else {
      this.sprite.play('idle', { fps: 5.5, loop: true });
    }

    this.updateBase(dt, camera, world);
    return actions;
  }
}

const _rawInput = new THREE.Vector3();
const _moveWorld = new THREE.Vector3();
const _tmpRawDir = new THREE.Vector3();
