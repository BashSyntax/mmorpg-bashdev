import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { WorldManager } from '../world/WorldManager';
import { Entity } from './Entity';

export type EnemyKind = 'goblin' | 'minotaur';

export interface EnemyArchetypeConfig {
  kind: EnemyKind;
  name: string;
  level: number;
  maxHp: number;
  maxBreak: number;
  attackDamage: number;
  expReward: number;
  zoneTier: 1 | 2 | 3 | 4;
  isBoss?: boolean;
  scaleMult?: number;
}

export interface EnemyAttackEvent {
  attacker: Enemy;
  type: 'goblin-slash' | 'boss-slam' | 'boss-charge';
  origin: THREE.Vector3;
  radius: number;
  damage: number;
  knockback: number;
}

type AIState = 'chase' | 'windup' | 'attack' | 'charge' | 'recover';

export class Enemy extends Entity {
  public readonly kind: EnemyKind;
  public readonly level: number;
  public readonly zoneTier: 1 | 2 | 3 | 4;
  public readonly expReward: number;
  public readonly attackDamage: number;
  private readonly spawnOrigin = new THREE.Vector3();
  private aiState: AIState = 'chase';
  private stateTimer = 0;
  private attackCooldown = 1.0;
  private chargeDir = new THREE.Vector3(0, 0, 1);
  private bossPatternIndex = 0;
  private telegraphMesh: THREE.Mesh;
  private spawnFadeTimer = 0;
  private spawnFadeDuration = 0;

  constructor(
    spec: EnemyArchetypeConfig,
    id: string,
    spawnPos: THREE.Vector3,
    assets: GameAssets,
  ) {
    const isBoss = Boolean(spec.isBoss);
    const useLargeSprite = spec.kind === 'minotaur';
    const atlasSet = useLargeSprite ? assets.sprites.minotaur : assets.sprites.goblin;
    const cellAspect =
      atlasSet.idle.frameHeight > 0
        ? atlasSet.idle.frameWidth / atlasSet.idle.frameHeight
        : 1;
    const scale = spec.scaleMult ?? 1.0;
    const worldHeight = (isBoss ? 4.6 : useLargeSprite ? 2.55 : 1.85) * scale;
    const worldWidth = worldHeight * cellAspect;
    const spriteYOffset =
      atlasSet.idle.source === 'png' ? (useLargeSprite ? -0.09 : -0.11) : 0;

    super({
      id,
      name: spec.name,
      team: 'enemy',
      atlasSet,
      worldWidth,
      worldHeight,
      spriteYOffset,
      radius: (isBoss ? 1.38 : useLargeSprite ? 0.85 : 0.56) * Math.max(0.85, Math.min(1.25, scale)),
      maxHp: spec.maxHp,
      maxBreak: spec.maxBreak,
      isBoss,
      assets,
    });
    this.kind = spec.kind;
    this.level = spec.level;
    this.zoneTier = spec.zoneTier;
    this.expReward = spec.expReward;
    this.attackDamage = spec.attackDamage;
    this.breakDuration = isBoss ? 6.5 : 4.5;
    this.position.copy(spawnPos);
    this.position.y = 0.09;
    this.spawnOrigin.copy(this.position);
    this.facingDir.set(0, 0, 1);
    this.attackCooldown = isBoss ? 1.5 : 0.7 + Math.random() * 0.8;

    const teleRadius = isBoss ? 3.8 : 1.55;
    const teleGeo = new THREE.RingGeometry(teleRadius * 0.15, teleRadius, 32);
    const teleMat = new THREE.MeshBasicMaterial({
      color: '#ff3b4e',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.telegraphMesh = new THREE.Mesh(teleGeo, teleMat);
    this.telegraphMesh.rotation.x = -Math.PI / 2;
    this.telegraphMesh.position.y = 0.15;
    this.telegraphMesh.visible = false;
    this.group.add(this.telegraphMesh);
  }

  /** Smooth fade-in + rise animation when auto-respawned by SpawnerSystem */
  startSpawnFadeIn(duration = 0.65): void {
    this.spawnFadeDuration = duration;
    this.spawnFadeTimer = duration;
    this.invulnTimer = Math.max(this.invulnTimer, duration * 0.65);
    this.sprite.material.transparent = true;
    this.sprite.material.opacity = 0.05;
    this.sprite.mesh.scale.set(0.75, 0.35, 1);
  }

  override enterBreak(): void {
    super.enterBreak();
    this.aiState = 'chase';
    this.stateTimer = 0;
    this.telegraphMesh.visible = false;
    this.sprite.play('hurt', { fps: 4, loop: true, restart: true });
  }

  updateEnemy(
    dt: number,
    party: Entity[],
    camera: THREE.Camera,
    world: WorldManager,
  ): EnemyAttackEvent | null {
    if (!this.alive) {
      this.telegraphMesh.visible = false;
      this.velocity.set(0, 0, 0);
      this.updateBase(dt, camera, world);
      return null;
    }

    // Handle smooth respawn fade-in animation before engaging AI
    if (this.spawnFadeTimer > 0) {
      this.spawnFadeTimer = Math.max(0, this.spawnFadeTimer - dt);
      const t = 1 - this.spawnFadeTimer / Math.max(0.01, this.spawnFadeDuration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.sprite.material.opacity = eased;
      this.sprite.mesh.scale.set(0.75 + 0.25 * eased, 0.35 + 0.65 * eased, 1);
      if (this.spawnFadeTimer <= 0) {
        this.sprite.material.opacity = 1;
        this.sprite.material.transparent = false;
        this.sprite.mesh.scale.set(1, 1, 1);
      }
      this.velocity.set(0, 0, 0);
      this.sprite.play('idle', { fps: 5, loop: true });
      this.updateBase(dt, camera, world);
      return null;
    }

    let attackEvent: EnemyAttackEvent | null = null;

    if (this.isBroken || this.status.isIncapacitated()) {
      this.velocity.set(0, 0, 0);
      this.telegraphMesh.visible = false;
      this.sprite.play('hurt', { fps: 4, loop: true });
      this.updateBase(dt, camera, world);
      return null;
    }

    if (this.attackCooldown > 0) this.attackCooldown -= dt;

    const aggroRange = this.isBoss ? 12.2 : 9.8;
    let target: Entity | null = null;
    let bestDist = Infinity;
    for (const member of party) {
      if (!member.alive) continue;
      const d = this.position.distanceTo(member.position);
      const engaged = this.hp < this.maxHp;
      if (!engaged && d > aggroRange) continue;
      if (d < bestDist) {
        bestDist = d;
        target = member;
      }
    }

    if (!target) {
      this.aiState = 'chase';
      this.telegraphMesh.visible = false;
      const toHome = _tmpDir.subVectors(this.spawnOrigin, this.position);
      toHome.y = 0;
      const homeDist = toHome.length();
      if (homeDist > 0.45) {
        const speedMult = this.status.getSpeedMultiplier();
        const walkSpeed = (this.isBoss ? 2.6 : 3.2) * speedMult;
        this.facingDir.copy(toHome).divideScalar(homeDist);
        this.velocity.copy(this.facingDir).multiplyScalar(walkSpeed);
        this.sprite.play('walk', { fps: this.isBoss ? 6 : 8, loop: true });
      } else {
        this.velocity.set(0, 0, 0);
        this.facingDir.set(0, 0, 1);
        this.sprite.play('idle', { fps: 4.5, loop: true });
      }
      this.updateBase(dt, camera, world);
      return null;
    }

    const toTarget = _tmpDir.subVectors(target.position, this.position);
    toTarget.y = 0;
    const dist = toTarget.length();
    if (dist > 0.05 && this.aiState !== 'charge' && this.aiState !== 'attack') {
      this.facingDir.copy(toTarget).divideScalar(dist);
    }

    const speedMult = this.status.getSpeedMultiplier();
    const baseSpeed = (this.isBoss ? 3.25 : 3.65 + this.zoneTier * 0.18) * speedMult;

    if (this.aiState === 'chase') {
      this.telegraphMesh.visible = false;
      const attackRange = this.isBoss ? 3.55 : 1.85;

      if (dist <= attackRange && this.attackCooldown <= 0) {
        this.aiState = 'windup';
        this.stateTimer = this.isBoss ? 0.82 : 0.44;
        this.velocity.set(0, 0, 0);
        if (dist > 0.01) {
          this.chargeDir.copy(toTarget).divideScalar(dist);
          this.setFacingDirection(this.chargeDir, camera);
        }
        this.sprite.play('attack', { fps: this.isBoss ? 1.8 : 5, loop: false, restart: true });
      } else if (
        this.isBoss &&
        dist > 4.4 &&
        dist < 10.5 &&
        this.attackCooldown <= 0 &&
        this.bossPatternIndex % 2 === 1
      ) {
        this.aiState = 'windup';
        this.stateTimer = 0.62;
        this.velocity.set(0, 0, 0);
        if (dist > 0.01) {
          this.chargeDir.copy(toTarget).divideScalar(dist);
          this.setFacingDirection(this.chargeDir, camera);
        }
        this.sprite.play('attack', { fps: 2.2, loop: false, restart: true });
      } else if (dist > 0.1) {
        this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
        if (this.hurtAnimTimer > 0) {
          this.sprite.play('hurt', { fps: 8, loop: false });
        } else {
          this.sprite.play('walk', { fps: this.isBoss ? 6.5 : 9, loop: true });
        }
      }
    } else if (this.aiState === 'windup') {
      this.velocity.set(0, 0, 0);
      this.telegraphMesh.visible = true;
      const pulse = 0.55 + Math.sin(this.animTime * 22) * 0.25;
      (this.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
      this.stateTimer -= dt;

      if (this.stateTimer <= 0) {
        this.telegraphMesh.visible = false;
        if (this.isBoss && this.bossPatternIndex % 2 === 1) {
          this.aiState = 'charge';
          this.stateTimer = 0.55;
          this.bossPatternIndex++;
          this.setFacingDirection(this.chargeDir, camera);
          this.sprite.play('walk', { fps: 14, loop: true });
        } else {
          this.aiState = 'attack';
          this.stateTimer = 0.28;
          if (this.isBoss) this.bossPatternIndex++;
          this.sprite.setFrameColumn(2);
          attackEvent = {
            attacker: this,
            type: this.isBoss ? 'boss-slam' : 'goblin-slash',
            origin: this.position.clone(),
            radius: this.isBoss ? 3.85 : 1.9,
            damage: this.attackDamage,
            knockback: this.isBoss ? 13 : 6.5,
          };
        }
      }
    } else if (this.aiState === 'charge') {
      this.facingDir.copy(this.chargeDir);
      this.sprite.play('walk', { fps: 14, loop: true });
      this.velocity.copy(this.chargeDir).multiplyScalar(11.8 * speedMult);
      this.stateTimer -= dt;

      if (dist < 2.4) {
        attackEvent = {
          attacker: this,
          type: 'boss-charge',
          origin: this.position.clone(),
          radius: 2.55,
          damage: Math.round(this.attackDamage * 0.82),
          knockback: 12,
        };
        this.aiState = 'recover';
        this.stateTimer = 0.65;
        this.attackCooldown = 2.0;
      } else if (this.stateTimer <= 0) {
        this.aiState = 'recover';
        this.stateTimer = 0.6;
        this.attackCooldown = 1.8;
      }
    } else if (this.aiState === 'attack') {
      this.sprite.play('attack', { fps: this.isBoss ? 7 : 12, loop: false });
      this.velocity.set(0, 0, 0);
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.aiState = 'recover';
        this.stateTimer = this.isBoss ? 0.65 : 0.4;
        this.attackCooldown = this.isBoss ? 1.75 : 1.15;
      }
    } else if (this.aiState === 'recover') {
      this.velocity.set(0, 0, 0);
      this.sprite.play(this.hurtAnimTimer > 0 ? 'hurt' : 'idle', { fps: 5, loop: true });
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.aiState = 'chase';
      }
    }

    this.updateBase(dt, camera, world);
    return attackEvent;
  }
}

const _tmpDir = new THREE.Vector3();
