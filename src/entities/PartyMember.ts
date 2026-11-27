import * as THREE from 'three';
import type { CharacterAtlasSet, GameAssets } from '../assets/PixelArtGenerator';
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
import { JOB_CURVES, type CharacterProgressionState } from '../systems/ProgressionSystem';

export type PartyRole = 'warrior' | 'mage' | 'archer';

export type PartyActionRequest =
  | {
    type: 'dash';
    actor: PartyMember;
    direction: THREE.Vector3;
    direction8: Direction8;
  }
  | {
    type: 'no-mp';
    actor: PartyMember;
  }
  | {
    type: 'warrior-melee';
    actor: PartyMember;
    comboStep: number;
    direction: THREE.Vector3;
    direction8: Direction8;
  }
  | {
    type: 'warrior-skill';
    actor: PartyMember;
    direction: THREE.Vector3;
    direction8: Direction8;
  }
  | {
    type: 'mage-bolt';
    actor: PartyMember;
    origin: THREE.Vector3;
    direction: THREE.Vector3;
    direction8: Direction8;
    spreadCount: number;
  }
  | {
    type: 'mage-burst';
    actor: PartyMember;
    direction: THREE.Vector3;
    direction8: Direction8;
    targetPos: THREE.Vector3;
  }
  | {
    type: 'archer-shot';
    actor: PartyMember;
    origin: THREE.Vector3;
    direction: THREE.Vector3;
    direction8: Direction8;
    spreadCount: number;
    piercing: boolean;
  }
  | {
    type: 'archer-skill';
    actor: PartyMember;
    origin: THREE.Vector3;
    direction: THREE.Vector3;
    direction8: Direction8;
  };

export interface PartyRoleSpec {
  role: PartyRole;
  id: string;
  name: string;
  classLabel: string;
  keybind: string;
  skillName: string;
  worldHeight: number;
  pngYOffset: number;
  radius: number;
  maxHp: number;
  moveSpeed: number;
  dashSpeed: number;
  specialMaxCooldown: number;
  initialPos: readonly [number, number, number];
  formationOffset: readonly [number, number, number];
  ringColor: number;
  dashGlowColor: number;
  strafeSign: number;
}

export const PARTY_ROLE_SPECS: Record<PartyRole, PartyRoleSpec> = {
  warrior: {
    role: 'warrior',
    id: 'party-warrior',
    name: 'Vaelen',
    classLabel: 'Warrior',
    keybind: '1',
    skillName: 'AETHER SLASH',
    worldHeight: 2.35,
    pngYOffset: -0.1,
    radius: 0.58,
    maxHp: 320,
    moveSpeed: 6.6,
    dashSpeed: 16.8,
    specialMaxCooldown: 4.5,
    initialPos: [0, 0.08, 6.5],
    formationOffset: [0, 0, -2.2],
    ringColor: 0xffe066,
    dashGlowColor: 0x2868a8,
    strafeSign: 1,
  },
  mage: {
    role: 'mage',
    id: 'party-mage',
    name: 'Lyra',
    classLabel: 'Mage',
    keybind: '2',
    skillName: 'ARCANE NOVA',
    worldHeight: 2.25,
    pngYOffset: -0.04,
    radius: 0.5,
    maxHp: 230,
    moveSpeed: 6.2,
    dashSpeed: 16.0,
    specialMaxCooldown: 5.0,
    initialPos: [-2.6, 0.08, 8.5],
    formationOffset: [-2.6, 0, 2.0],
    ringColor: 0x6beeff,
    dashGlowColor: 0x5c3bc4,
    strafeSign: -1,
  },
  archer: {
    role: 'archer',
    id: 'party-archer',
    name: 'Rowan',
    classLabel: 'Archer',
    keybind: '3',
    skillName: 'TRIPLE PIERCE',
    worldHeight: 2.18,
    pngYOffset: -0.045,
    radius: 0.5,
    maxHp: 255,
    moveSpeed: 7.0,
    dashSpeed: 17.6,
    specialMaxCooldown: 4.2,
    initialPos: [2.6, 0.08, 8.5],
    formationOffset: [2.6, 0, 2.0],
    ringColor: 0x9bff6b,
    dashGlowColor: 0x2c8c4a,
    strafeSign: 1,
  },
};

export interface PartyUpdateContext {
  dt: number;
  input: InputManager;
  camera: THREE.Camera;
  world: ArenaWorld;
  enemies: Enemy[];
  leader: PartyMember;
  party: readonly PartyMember[];
  hasBrokenEnemyNearby: boolean;
  uiOpen?: boolean;
}

export class PartyMember extends Entity {
  public readonly role: PartyRole;
  public readonly spec: PartyRoleSpec;
  public readonly formationOffset: THREE.Vector3;

  public isPlayerControlled = false;

  // RPG Progression & Combat Stats (synced with ProgressionSystem)
  public level = 1;
  public exp = 0;
  public expToNextLevel = 100;
  public maxMp: number;
  public mp: number;
  public atk: number;
  public def: number;
  public readonly skillMpCost: number;
  /** Seconds remaining before passive out-of-combat HP/MP regeneration activates */
  public combatCooldownTimer = 0;

  public readonly moveSpeed: number;
  public readonly dashSpeed: number;
  public readonly specialMaxCooldown: number;
  public readonly dashMaxCooldown = 0.85;

  public comboStep = 0;
  public comboResetTimer = 0;
  public attackCooldown = 0;
  public specialCooldown = 0;
  public dashCooldown = 0;
  public dashTimer = 0;

  private readonly dashDir = new THREE.Vector3(0, 0, -1);
  private readonly lockedAttackDir = new THREE.Vector3(0, 0, -1);

  private actionAnimTimer = 0;
  private attackFacingLockTimer = 0;
  private aiShotCounter = 0;
  private reviveTimer = 0;
  private switchPulseTimer = 0;
  private aiMoveState: 'idle' | 'retreat' | 'advance' | 'follow' = 'idle';
  private strafeSign: number;

  // Subtle glowing selection ring beneath the actively controlled character's feet
  private readonly selectionRing: THREE.Mesh;

  constructor(role: PartyRole, assets: GameAssets) {
    const spec = PARTY_ROLE_SPECS[role];
    const atlasSet: CharacterAtlasSet =
      role === 'warrior'
        ? assets.sprites.warrior
        : role === 'mage'
          ? assets.sprites.mage
          : assets.sprites.archer;

    const cellAspect =
      atlasSet.idle.frameHeight > 0
        ? atlasSet.idle.frameWidth / atlasSet.idle.frameHeight
        : 1;
    const worldHeight = spec.worldHeight;
    const worldWidth = worldHeight * cellAspect;
    const spriteYOffset = atlasSet.idle.source === 'png' ? spec.pngYOffset : 0;

    super({
      id: spec.id,
      name: spec.name,
      team: 'party',
      atlasSet,
      worldWidth,
      worldHeight,
      spriteYOffset,
      radius: spec.radius,
      maxHp: spec.maxHp,
      assets,
    });

    this.role = role;
    this.spec = spec;
    const curve = JOB_CURVES[role];
    this.maxMp = curve.baseMaxMp;
    this.mp = curve.baseMaxMp;
    this.atk = curve.baseAtk;
    this.def = curve.baseDef;
    this.skillMpCost = curve.skillMpCost;
    this.moveSpeed = spec.moveSpeed;
    this.dashSpeed = spec.dashSpeed;
    this.specialMaxCooldown = spec.specialMaxCooldown;
    this.formationOffset = new THREE.Vector3(...spec.formationOffset);
    this.strafeSign = spec.strafeSign;

    this.position.set(...spec.initialPos);
    this.facingDir.set(0, 0, -1);
    this.direction8 = Direction8.N;

    // Glowing active-player ground selection ring
    const ringSize = spec.radius * 3.15;
    const ringGeo = new THREE.PlaneGeometry(ringSize, ringSize);
    const ringMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.selectionRing,
      color: spec.ringColor,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.085;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);
  }

  /**
   * Seamless handover between Player Control and AI Bot Behavior.
   * Ensures zero idle freeze on switch-away and immediate responsiveness on switch-in.
   */
  setPlayerControlled(controlled: boolean): void {
    if (this.isPlayerControlled === controlled) return;
    this.isPlayerControlled = controlled;
    if (controlled) {
      this.switchPulseTimer = 0.38;
      this.dashTimer = 0;
      this.velocity.set(0, 0, 0);
      this.aiMoveState = 'idle';
      this.sprite.setEmissiveGlow(0x000000, 1.0);
    } else {
      // Handing over to AI bot: clear dash momentum and allow AI to react immediately
      this.dashTimer = 0;
      this.aiMoveState = 'idle';
      this.attackCooldown = Math.min(this.attackCooldown, 0.35);
      this.sprite.setEmissiveGlow(0x000000, 1.0);
    }
  }

  /** Sync derived RPG stats & vitals from ProgressionSystem */
  applyProgressionState(state: CharacterProgressionState, syncVitals = true): void {
    this.level = state.level;
    this.exp = state.exp;
    this.expToNextLevel = state.expToNextLevel;
    this.maxHp = state.maxHp;
    this.maxMp = state.maxMp;
    this.atk = state.atk;
    this.def = state.def;
    if (syncVitals) {
      this.hp = Math.min(this.maxHp, state.hp);
      this.mp = Math.min(this.maxMp, state.mp);
    } else {
      this.hp = Math.min(this.hp, this.maxHp);
      this.mp = Math.min(this.mp, this.maxMp);
    }
  }

  markInCombat(duration = 4.5): void {
    this.combatCooldownTimer = Math.max(this.combatCooldownTimer, duration);
  }

  get isOutOfCombat(): boolean {
    return this.combatCooldownTimer <= 0;
  }

  reset(controlled: boolean): void {
    this.hp = this.maxHp;
    this.mp = this.maxMp;
    this.combatCooldownTimer = 0;
    this.alive = true;
    this.status.clearAll();
    this.position.set(...this.spec.initialPos);
    this.facingDir.set(0, 0, -1);
    this.direction8 = Direction8.N;
    this.velocity.set(0, 0, 0);
    this.knockback.set(0, 0, 0);
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.attackCooldown = controlled ? 0 : 0.6;
    this.specialCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.invulnTimer = 0;
    this.hurtAnimTimer = 0;
    this.actionAnimTimer = 0;
    this.attackFacingLockTimer = 0;
    this.aiShotCounter = 0;
    this.reviveTimer = 0;
    this.aiMoveState = 'idle';
    this.isPlayerControlled = controlled;
    this.switchPulseTimer = controlled ? 0.3 : 0;
    this.group.visible = true;
    this.sprite.setEmissiveGlow(0x000000, 1.0);
    this.sprite.play('idle', { restart: true });
  }

  markDefeated(): void {
    this.alive = false;
    this.reviveTimer = 8.0;
    this.dashTimer = 0;
    this.velocity.set(0, 0, 0);
    this.selectionRing.visible = false;
    this.group.visible = false;
  }

  private getProjectileOrigin(aimDir: THREE.Vector3): THREE.Vector3 {
    const heightOffset = this.role === 'mage' ? 1.08 : 1.02;
    return this.position
      .clone()
      .add(new THREE.Vector3(0, heightOffset, 0))
      .addScaledVector(aimDir, 0.58);
  }

  /**
   * Resolves the attack vector with soft target-lock: if an enemy is in range and the player
   * is idle or leaning generally toward it, lock onto that enemy; otherwise respect explicit
   * directional input. Quantizes to the exact 8-POV sector so animation & 3D hitbox align!
   */
  private resolveLockedAttackDirection(
    moveWorld: THREE.Vector3,
    enemies: Enemy[],
    camera: THREE.Camera,
    maxLockDist: number,
    preferBroken: boolean,
  ): { worldDir: THREE.Vector3; dir8: Direction8; target: Enemy | null } {
    const hasMoveInput = moveWorld.lengthSq() > 0.01;
    let lockedTarget: Enemy | null = null;
    let bestScore = Infinity;

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      if (preferBroken && !enemy.isBroken) continue;
      const dx = enemy.position.x - this.position.x;
      const dz = enemy.position.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxLockDist + enemy.radius) continue;

      if (hasMoveInput && !preferBroken && dist > 0.01) {
        const dot = (dx * moveWorld.x + dz * moveWorld.z) / dist;
        // Honor deliberate manual 8-way aim away from an enemy
        if (dot < 0.25) continue;
      }

      const score = enemy.isBroken ? dist * 0.45 : dist;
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
    const alignedWorld =
      this.role === 'warrior'
        ? direction8ToWorldVector(dir8, camera, new THREE.Vector3())
        : rawDir.clone().normalize();
    this.facingDir.copy(alignedWorld);
    this.direction8 = dir8;
    this.sprite.setDirection8(dir8);
    return { worldDir: alignedWorld, dir8, target: lockedTarget };
  }

  private updateSelectionRing(dt: number): void {
    const show = this.isPlayerControlled && this.alive;
    this.selectionRing.visible = show;
    if (!show) return;

    if (this.switchPulseTimer > 0) {
      this.switchPulseTimer = Math.max(0, this.switchPulseTimer - dt);
    }

    const switchBoost = this.switchPulseTimer > 0 ? Math.sin((this.switchPulseTimer / 0.38) * Math.PI) * 0.34 : 0;
    const idlePulse = 1 + Math.sin(this.animTime * 4.5) * 0.055 + switchBoost;
    this.selectionRing.scale.setScalar(idlePulse);
    this.selectionRing.rotation.z = this.animTime * 0.65;

    const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.72 + Math.sin(this.animTime * 4.5) * 0.14 + switchBoost * 0.5;
  }

  updateMember(ctx: PartyUpdateContext): PartyActionRequest[] {
    const { dt, camera, world, leader, party } = ctx;

    // Handle downed / auto-revive state (as long as any teammate stands)
    if (!this.alive) {
      const anyAlive = party.some((m) => m.alive);
      if (anyAlive) {
        this.reviveTimer -= dt;
        if (this.reviveTimer <= 0 && leader.alive) {
          this.alive = true;
          this.hp = Math.round(this.maxHp * 0.65);
          this.mp = Math.round(this.maxMp * 0.65);
          this.combatCooldownTimer = 2.0;
          this.group.visible = true;
          this.position.copy(leader.position).add(this.formationOffset);
          this.position.y = 0.09;
          world.resolveCollision(this.position, this.radius);
          this.sprite.triggerHitFlash(0.28);
          this.sprite.play('idle', { restart: true });
        }
      }
      this.velocity.set(0, 0, 0);
      this.updateSelectionRing(dt);
      this.updateBase(dt, camera, world);
      return [];
    }

    // Shared cooldown ticks & passive out-of-combat HP/MP regeneration
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.specialCooldown > 0) this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.actionAnimTimer > 0) this.actionAnimTimer = Math.max(0, this.actionAnimTimer - dt);
    if (this.attackFacingLockTimer > 0) {
      this.attackFacingLockTimer = Math.max(0, this.attackFacingLockTimer - dt);
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (this.combatCooldownTimer > 0) {
      this.combatCooldownTimer = Math.max(0, this.combatCooldownTimer - dt);
    }

    // Passive regeneration: fast HP & MP recovery out of combat, tiny MP trickle in combat
    if (this.combatCooldownTimer <= 0) {
      if (this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.08 * dt);
      }
      if (this.mp < this.maxMp) {
        this.mp = Math.min(this.maxMp, this.mp + this.maxMp * 0.14 * dt);
      }
    } else if (this.mp < this.maxMp) {
      this.mp = Math.min(this.maxMp, this.mp + 2.2 * dt);
    }

    const actions = this.isPlayerControlled
      ? this.updatePlayerInput(ctx)
      : this.updateAIBot(ctx);

    this.updateSelectionRing(dt);
    this.updateBase(dt, camera, world);
    return actions;
  }

  /**
   * Active player input handler (WASD/Arrows, Space/Shift Dash, J/LMB Basic Attack, K/RMB Class Skill)
   */
  private updatePlayerInput(ctx: PartyUpdateContext): PartyActionRequest[] {
    const { dt, input, camera, enemies, hasBrokenEnemyNearby, uiOpen } = ctx;
    const actions: PartyActionRequest[] = [];

    if (uiOpen) {
      this.velocity.set(0, 0, 0);
      this.sprite.setEmissiveGlow(0x000000, 1.0);
      this.selectMotionAnimation(10, 5.5);
      return actions;
    }

    // Camera-relative 8-way movement vector
    const rawInput = input.getMoveVector(_rawInput);
    const { forward, right } = getCameraGroundBasis(camera);
    const moveWorld = _moveWorld
      .set(0, 0, 0)
      .addScaledVector(right, rawInput.x)
      .addScaledVector(forward, -rawInput.z);
    if (moveWorld.lengthSq() > 0.001) moveWorld.normalize();

    if (moveWorld.lengthSq() > 0.01 && this.attackFacingLockTimer <= 0) {
      this.facingDir.copy(moveWorld);
    }

    // Dash (Space / Shift)
    if (input.consumeDash() && this.dashCooldown <= 0 && !this.status.isIncapacitated()) {
      this.dashDir.copy(moveWorld.lengthSq() > 0.01 ? moveWorld : this.facingDir).normalize();
      this.facingDir.copy(this.dashDir);
      const dir8 = resolveDirection8(this.dashDir, camera, this.direction8);
      this.direction8 = dir8;
      this.dashTimer = 0.2;
      this.dashCooldown = this.dashMaxCooldown;
      this.invulnTimer = 0.28;
      actions.push({
        type: 'dash',
        actor: this,
        direction: this.dashDir.clone(),
        direction8: dir8,
      });
    }

    // Class Skill / FINISH! (K or Right Click)
    const canSpecial = this.specialCooldown <= 0 || hasBrokenEnemyNearby;
    if (input.consumeSpecial() && canSpecial && !this.status.isIncapacitated()) {
      // FINISH! against a BREAK! enemy is free; normal Class Skill requires MP
      if (!hasBrokenEnemyNearby && this.mp < this.skillMpCost) {
        actions.push({ type: 'no-mp', actor: this });
      } else {
        if (!hasBrokenEnemyNearby) {
          this.mp = Math.max(0, this.mp - this.skillMpCost);
        }
        this.markInCombat();
        const lockDist = this.role === 'warrior' ? 8.2 : 11.5;
        const { worldDir, dir8, target } = this.resolveLockedAttackDirection(
          moveWorld,
          enemies,
          camera,
          lockDist,
          hasBrokenEnemyNearby,
        );
        this.specialCooldown = this.specialMaxCooldown;
        this.attackCooldown = 0.34;
        this.actionAnimTimer = 0.38;
        this.attackFacingLockTimer = 0.32;
        this.sprite.play('attack', { fps: 14, loop: false, restart: true });

          if (this.role === 'warrior') {
            actions.push({
              type: 'warrior-skill',
              actor: this,
              direction: worldDir,
              direction8: dir8,
            });
          } else if (this.role === 'mage') {
            const targetPos = target
              ? target.position.clone()
              : this.position.clone().addScaledVector(worldDir, 5.2);
            actions.push({
              type: 'mage-burst',
              actor: this,
              direction: worldDir,
              direction8: dir8,
              targetPos,
            });
          } else {
            actions.push({
              type: 'archer-skill',
              actor: this,
              origin: this.getProjectileOrigin(worldDir),
              direction: worldDir,
              direction8: dir8,
            });
          }
        }
      }
    // Class Basic Attack (J or Left Click)
    else if (input.consumeAttack() && this.attackCooldown <= 0 && !this.status.isIncapacitated()) {
        this.markInCombat();
        const lockDist = this.role === 'warrior' ? 4.9 : 12.0;
        const { worldDir, dir8 } = this.resolveLockedAttackDirection(
          moveWorld,
          enemies,
          camera,
          lockDist,
          false,
        );

        if (this.role === 'warrior') {
          const step = this.comboStep;
          this.comboStep = (this.comboStep + 1) % 3;
          this.comboResetTimer = 0.78;
          this.attackCooldown = step === 2 ? 0.38 : 0.22;
          this.actionAnimTimer = step === 2 ? 0.34 : 0.26;
          this.attackFacingLockTimer = step === 2 ? 0.3 : 0.2;
          this.sprite.play('attack', { fps: step === 2 ? 12 : 16, loop: false, restart: true });
          this.knockback.addScaledVector(worldDir, step === 2 ? 7.5 : 4.2);

          actions.push({
            type: 'warrior-melee',
            actor: this,
            comboStep: step,
            direction: worldDir,
            direction8: dir8,
          });
        } else if (this.role === 'mage') {
          this.attackCooldown = 0.34;
          this.actionAnimTimer = 0.28;
          this.attackFacingLockTimer = 0.24;
          this.sprite.play('attack', { fps: 14, loop: false, restart: true });

          actions.push({
            type: 'mage-bolt',
            actor: this,
            origin: this.getProjectileOrigin(worldDir),
            direction: worldDir,
            direction8: dir8,
            spreadCount: 1,
          });
        } else {
          this.attackCooldown = 0.24;
          this.actionAnimTimer = 0.24;
          this.attackFacingLockTimer = 0.2;
          this.sprite.play('attack', { fps: 15, loop: false, restart: true });

          actions.push({
            type: 'archer-shot',
            actor: this,
            origin: this.getProjectileOrigin(worldDir),
            direction: worldDir,
            direction8: dir8,
            spreadCount: 1,
            piercing: false,
          });
        }
      }

      // Player movement velocity (strictly 0 when no movement keys pressed)
      const speedMult = this.status.getSpeedMultiplier();
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.velocity.copy(this.dashDir).multiplyScalar(this.dashSpeed);
        this.sprite.setEmissiveGlow(this.spec.dashGlowColor, 0.8);
      } else if (moveWorld.lengthSq() > 0.001) {
        this.sprite.setEmissiveGlow(0x000000, 1.0);
        const attackSlow = this.actionAnimTimer > 0 ? 0.45 : 1.0;
        this.velocity.copy(moveWorld).multiplyScalar(this.moveSpeed * speedMult * attackSlow);
      } else {
        this.sprite.setEmissiveGlow(0x000000, 1.0);
        this.velocity.set(0, 0, 0);
      }

      this.selectMotionAnimation(this.dashTimer > 0 ? 15 : 10, 5.5);
      return actions;
    }

  /**
   * Autonomous Class-Specific AI Bot Behavior when not controlled by the player.
   */
  private updateAIBot(ctx: PartyUpdateContext): PartyActionRequest[] {
    const { dt, camera, enemies, leader } = ctx;
    const actions: PartyActionRequest[] = [];

    // Find best enemy target (prioritize BREAK! targets and threats near leader)
    let bestTarget: Enemy | null = null;
    let bestScore = Infinity;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const distSelf = this.position.distanceTo(enemy.position);
      const distLeader = leader.position.distanceTo(enemy.position);
      const baseScore = this.role === 'warrior' ? distSelf * 0.7 + distLeader * 0.3 : distSelf;
      const score = enemy.isBroken ? baseScore * 0.45 : baseScore;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = enemy;
      }
    }

    const anchor = _tmpAnchor.copy(leader.position).add(this.formationOffset);
    const desiredVel = _tmpVel.set(0, 0, 0);
    const aiSpeed = this.moveSpeed * (this.role === 'warrior' ? 0.9 : 0.84) * this.status.getSpeedMultiplier();

    if (bestTarget && !this.status.isIncapacitated()) {
      const toEnemy = _tmpToEnemy.subVectors(bestTarget.position, this.position);
      toEnemy.y = 0;
      const dist = toEnemy.length();

      if (this.role === 'warrior') {
        // WARRIOR AI: Closes distance to nearby enemies for melee sword slashes with clean hysteresis
        const meleeReach = 2.0 + bestTarget.radius;
        if (this.aiMoveState === 'advance') {
          if (dist <= meleeReach - 0.15) {
            this.aiMoveState = 'idle';
          }
        } else {
          if (dist > meleeReach + 0.75) {
            this.aiMoveState = 'advance';
          } else {
            this.aiMoveState = 'idle';
          }
        }

        if (this.aiMoveState === 'advance' && dist > 0.01) {
          desiredVel.copy(toEnemy).divideScalar(dist).multiplyScalar(aiSpeed);
        }

        if (this.actionAnimTimer > 0) {
          this.facingDir.copy(this.lockedAttackDir);
        } else if (dist > 0.01) {
          this.facingDir.copy(toEnemy).divideScalar(dist);
        }

        if (dist <= meleeReach + 0.75 && this.attackCooldown <= 0) {
          if (dist > 0.01) {
            this.lockedAttackDir.copy(toEnemy).divideScalar(dist);
          } else {
            this.lockedAttackDir.copy(this.facingDir);
          }
          const dir8 = resolveDirection8(this.lockedAttackDir, camera, this.direction8);
          const alignedWorld = direction8ToWorldVector(dir8, camera, new THREE.Vector3());
          this.lockedAttackDir.copy(alignedWorld);
          this.setFacingDirection(alignedWorld, camera);

          this.aiShotCounter++;
          // Use heavy AoE slash periodically when off cooldown and surrounded or on boss
          const nearbyCount = enemies.filter(
            (e) => e.alive && e.position.distanceTo(this.position) <= 4.2 + e.radius,
          ).length;

            if (
              this.specialCooldown <= 0 &&
              this.mp >= this.skillMpCost &&
              (nearbyCount >= 2 || this.aiShotCounter % 5 === 0)
            ) {
              this.mp = Math.max(0, this.mp - this.skillMpCost);
              this.markInCombat();
              this.specialCooldown = this.specialMaxCooldown * 1.35;
              this.attackCooldown = 0.72;
              this.actionAnimTimer = 0.38;
              this.sprite.play('attack', { fps: 13, loop: false, restart: true });
              actions.push({
                type: 'warrior-skill',
                actor: this,
                direction: alignedWorld,
                direction8: dir8,
              });
            } else {
              this.markInCombat();
              const step = this.comboStep;
              this.comboStep = (this.comboStep + 1) % 3;
              this.comboResetTimer = 1.25;
              this.attackCooldown = step === 2 ? 0.82 : 0.52;
              this.actionAnimTimer = step === 2 ? 0.34 : 0.26;
              this.sprite.play('attack', { fps: step === 2 ? 12 : 14, loop: false, restart: true });
              this.knockback.addScaledVector(alignedWorld, step === 2 ? 5.2 : 2.8);
              actions.push({
                type: 'warrior-melee',
                actor: this,
                comboStep: step,
                direction: alignedWorld,
                direction8: dir8,
              });
            }
          }
        } else {
          // MAGE & ARCHER AI: Hysteresis deadzone (1.3-1.5 unit buffer) so bots stand cleanly
          // in idle once in range instead of oscillating back and forth while kiting/following!
          const isMage = this.role === 'mage';
          const minRange = isMage ? 3.5 : 4.0;
          const maxRange = isMage ? 8.8 : 9.4;
          const buffer = 1.4;
          const toAnchor = _tmpToAnchor.subVectors(anchor, this.position);
          toAnchor.y = 0;
          const distAnchor = toAnchor.length();

          if (this.aiMoveState === 'retreat') {
            if (dist >= minRange + buffer) {
              this.aiMoveState = 'idle';
            }
          } else if (this.aiMoveState === 'advance') {
            if (dist <= maxRange - buffer) {
              this.aiMoveState = 'idle';
            }
          } else if (this.aiMoveState === 'follow') {
            if (dist < minRange) {
              this.aiMoveState = 'retreat';
            } else if (distAnchor <= 4.2) {
              this.aiMoveState = 'idle';
            }
          } else {
            // Currently settled in 'idle' sweet spot — only move if outside hysteresis threshold
            if (dist < minRange) {
              this.aiMoveState = 'retreat';
            } else if (dist > maxRange) {
              this.aiMoveState = 'advance';
            } else if (distAnchor > 6.0) {
              this.aiMoveState = 'follow';
            }
          }

          if (this.aiMoveState === 'retreat' && dist > 0.01) {
            // Back away with slight lateral angle so kiting stays agile without wall-pinning
            const tangent = _tmpTangent
              .set(-toEnemy.z * this.strafeSign, 0, toEnemy.x * this.strafeSign)
              .normalize();
            desiredVel
              .copy(toEnemy)
              .divideScalar(-dist)
              .addScaledVector(tangent, isMage ? 0.25 : 0.45)
              .normalize()
              .multiplyScalar(aiSpeed);
          } else if (this.aiMoveState === 'advance' && dist > 0.01) {
            desiredVel.copy(toEnemy).divideScalar(dist).multiplyScalar(aiSpeed * 0.92);
          } else if (this.aiMoveState === 'follow' && distAnchor > 0.01) {
            desiredVel.copy(toAnchor).divideScalar(distAnchor).multiplyScalar(aiSpeed * 0.9);
          }
          // When aiMoveState === 'idle', desiredVel remains (0, 0, 0) so the character stands rock-solid!

          if (this.actionAnimTimer > 0) {
            this.facingDir.copy(this.lockedAttackDir);
          } else if (dist <= 12.0 && dist > 0.01) {
            this.facingDir.copy(toEnemy).divideScalar(dist);
          } else if (desiredVel.lengthSq() > 0.25) {
            this.facingDir.copy(desiredVel).normalize();
          }

          if (dist <= 12.0 && this.attackCooldown <= 0) {
            this.aiShotCounter++;
            const isBurst = this.aiShotCounter % 3 === 0;
            if (dist > 0.01) {
              this.lockedAttackDir.copy(toEnemy).divideScalar(dist);
            } else {
              this.lockedAttackDir.copy(this.facingDir);
            }
            const dir8 = this.setFacingDirection(this.lockedAttackDir, camera);
            const aimDir = this.lockedAttackDir.clone();

              if (
                isMage &&
                this.specialCooldown <= 0 &&
                this.mp >= this.skillMpCost &&
                this.aiShotCounter % 4 === 0 &&
                dist <= 9.5
              ) {
                this.mp = Math.max(0, this.mp - this.skillMpCost);
                this.markInCombat();
                this.specialCooldown = this.specialMaxCooldown * 1.4;
                this.attackCooldown = 1.35;
                this.actionAnimTimer = 0.38;
                this.sprite.play('attack', { fps: 12, loop: false, restart: true });
                actions.push({
                  type: 'mage-burst',
                  actor: this,
                  direction: aimDir,
                  direction8: dir8,
                  targetPos: bestTarget.position.clone(),
                });
              } else if (isMage) {
                this.markInCombat();
                this.attackCooldown = 1.45;
                this.actionAnimTimer = 0.34;
                this.sprite.play('attack', { fps: 11, loop: false, restart: true });
                actions.push({
                  type: 'mage-bolt',
                  actor: this,
                  origin: this.getProjectileOrigin(aimDir),
                  direction: aimDir,
                  direction8: dir8,
                  spreadCount: isBurst ? 2 : 1,
                });
              } else {
                this.markInCombat();
                this.attackCooldown = 1.05;
                this.actionAnimTimer = 0.32;
                this.sprite.play('attack', { fps: 12, loop: false, restart: true });
                actions.push({
                  type: 'archer-shot',
                  actor: this,
                  origin: this.getProjectileOrigin(aimDir),
                  direction: aimDir,
                  direction8: dir8,
                  spreadCount: isBurst ? 3 : 1,
                  piercing: false,
                });
              }
            }
          }
        } else {
          // Out of combat: follow the active player leader with clean 1.1-unit hysteresis deadzone
          const toAnchor = _tmpToAnchor.subVectors(anchor, this.position);
          toAnchor.y = 0;
          const distAnchor = toAnchor.length();
          if (this.aiMoveState === 'follow') {
            if (distAnchor <= 0.7) {
              this.aiMoveState = 'idle';
            }
          } else if (distAnchor >= 1.8) {
            this.aiMoveState = 'follow';
          } else {
            this.aiMoveState = 'idle';
          }

          if (this.aiMoveState === 'follow' && distAnchor > 0.01) {
            desiredVel.copy(toAnchor).divideScalar(distAnchor).multiplyScalar(aiSpeed);
            this.facingDir.copy(desiredVel).normalize();
          } else {
            this.facingDir.lerp(leader.facingDir, 1 - Math.exp(-5 * dt)).normalize();
          }
        }

        this.sprite.setEmissiveGlow(0x000000, 1.0);
        if (desiredVel.lengthSq() < 0.001) {
          // Snap cleanly to zero once slowed below walk threshold so idle never micro-drifts
          this.velocity.lerp(desiredVel, 1 - Math.exp(-14 * dt));
          if (this.velocity.lengthSq() < 0.16) {
            this.velocity.set(0, 0, 0);
          }
        } else {
          this.velocity.lerp(desiredVel, 1 - Math.exp(-8.5 * dt));
        }
        this.selectMotionAnimation(9.5, 5.0);
        return actions;
      }

  private selectMotionAnimation(walkFps: number, idleFps: number): void {
    if (this.actionAnimTimer > 0) {
      this.sprite.play('attack', { fps: 13, loop: false });
    } else if (this.hurtAnimTimer > 0) {
      this.sprite.play('hurt', { fps: 8, loop: false });
    } else if (this.velocity.lengthSq() > 0.25) {
      this.sprite.play('walk', { fps: walkFps, loop: true });
    } else {
      this.sprite.play('idle', { fps: idleFps, loop: true });
    }
  }

  override dispose(): void {
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    super.dispose();
  }
}

const _rawInput = new THREE.Vector3();
const _moveWorld = new THREE.Vector3();
const _tmpRawDir = new THREE.Vector3();
const _tmpAnchor = new THREE.Vector3();
const _tmpVel = new THREE.Vector3();
const _tmpToEnemy = new THREE.Vector3();
const _tmpToAnchor = new THREE.Vector3();
const _tmpTangent = new THREE.Vector3();

