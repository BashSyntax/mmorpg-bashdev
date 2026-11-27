import * as THREE from 'three';
import type { VfxAssets } from '../assets/VfxTexturePainter';
import type { Engine } from '../core/Engine';
import type { AudioSynth } from '../core/AudioSynth';
import type { Entity } from '../entities/Entity';
import type { PartyActionRequest, PartyMember } from '../entities/PartyMember';
import type { Enemy, EnemyAttackEvent } from '../entities/Enemy';
import type { StatusType } from './StatusEffects';
import { applyDefenseMitigation } from '../systems/ProgressionSystem';

export interface FloatingNumberEvent {
  worldPos: THREE.Vector3;
  text: string;
  style:
  | 'normal'
  | 'crit'
  | 'break-bonus'
  | 'poison'
  | 'enemy-hit'
  | 'status'
  | 'finish'
  | 'level-up'
  | 'loot-gold'
  | 'loot-common'
  | 'loot-rare'
  | 'heal-hp'
  | 'heal-mp'
  | 'exp';
}

export interface CombatCallbacks {
  onFloatingText: (evt: FloatingNumberEvent) => void;
  onBanner: (type: 'BREAK' | 'FINISH', worldPos: THREE.Vector3) => void;
  onComboUpdate: (comboCount: number) => void;
  onEnemyKilled?: (enemy: Enemy) => void;
}

interface Projectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  breakDamage: number;
  radius: number;
  color: number;
  piercing: boolean;
  hitEnemyIds: Set<string>;
  statusEffect?: { type: StatusType; chance: number; duration: number };
}

interface TransientVFX {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  disposableTextures?: THREE.Texture[];
  updateFn: (t: number, dt: number) => void;
}

interface PixelParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
}

export class CombatSystem {
  public readonly vfxGroup = new THREE.Group();
  public hitStopTimer = 0;

  private projectiles: Projectile[] = [];
  private vfxList: TransientVFX[] = [];
  private particles: PixelParticle[] = [];

  private comboHits = 0;
  private comboExpireTimer = 0;

  private readonly particleGeo = new THREE.PlaneGeometry(0.46, 0.46);
  private readonly orbGeo = new THREE.OctahedronGeometry(0.28, 1);
  private readonly arrowGeo = new THREE.BoxGeometry(0.12, 0.12, 0.78);

  constructor(
    private readonly engine: Engine,
    private readonly audio: AudioSynth,
    private readonly vfx: VfxAssets,
    private readonly callbacks: CombatCallbacks,
  ) {
    this.engine.scene.add(this.vfxGroup);
  }

  reset(): void {
    this.hitStopTimer = 0;
    this.comboHits = 0;
    this.comboExpireTimer = 0;
    this.callbacks.onComboUpdate(0);

    for (const p of this.projectiles) this.vfxGroup.remove(p.mesh);
    for (const v of this.vfxList) {
      this.vfxGroup.remove(v.mesh);
      v.disposableTextures?.forEach((t) => t.dispose());
    }
    for (const b of this.particles) this.vfxGroup.remove(b.mesh);
    this.projectiles = [];
    this.vfxList = [];
    this.particles = [];
    this.engine.setBreakSpotlight(false);
  }

  findBrokenFinisherTarget(actor: PartyMember, enemies: Enemy[], maxRange = 8.2): Enemy | null {
    const effectiveRange = actor.role === 'warrior' ? maxRange : Math.max(maxRange, 10.5);
    let best: Enemy | null = null;
    let bestDist = effectiveRange;
    for (const enemy of enemies) {
      if (!enemy.alive || !enemy.isBroken) continue;
      const d = actor.position.distanceTo(enemy.position);
      if (d <= bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  handlePartyAction(action: PartyActionRequest, enemies: Enemy[]): void {
    const actor = action.actor;
    const isPlayer = actor.isPlayerControlled;

    if (action.type === 'no-mp') {
      this.audio.playDenied();
      this.callbacks.onFloatingText({
        worldPos: actor.position.clone().add(new THREE.Vector3(0, actor.height + 0.3, 0)),
        text: 'LOW MP!',
        style: 'status',
      });
      return;
    }

    if (action.type === 'dash') {
      this.audio.playDash();
      this.spawnDustPuffs(actor.position.clone().add(new THREE.Vector3(0, 0.45, 0)), 7, 4.2);
      this.spawnPixelSparks(
        actor.position.clone().add(new THREE.Vector3(0, 0.8, 0)),
        actor.spec.ringColor,
        6,
        4.5,
      );
      return;
    }

    if (action.type === 'warrior-melee') {
      const step = action.comboStep;
      const isFinisherHit = step === 2;
      this.audio.playSwing(step);

      // Multi-frame crisp pixel-art crescent slash aligned to exact 8-POV attack vector
      this.spawnPixelSlashArc(
        actor.position.clone().add(new THREE.Vector3(0, 1.05, 0)),
        action.direction,
        isFinisherHit ? 3.8 : 2.9,
        this.vfx.warriorSlashSheet,
        isFinisherHit ? 0xffe485 : 0xffffff,
        isFinisherHit ? 0.28 : 0.2,
      );

      const range = isFinisherHit ? 3.2 : 2.6;
      const aiScale = isPlayer ? 1.0 : 0.78;
      const comboMult = step === 0 ? 1.2 : step === 1 ? 1.48 : 2.35;
      const baseDmg = Math.round(actor.atk * comboMult * aiScale);
      const breakDmg = Math.round((step === 0 ? 15 : step === 1 ? 20 : 32) * aiScale);
      let hitAny = false;

      for (const enemy of enemies) {
        if (!enemy.alive) continue;
        const toEnemy = _tmpV.subVectors(enemy.position, actor.position);
        toEnemy.y = 0;
        const dist = toEnemy.length();
        if (dist <= range + enemy.radius) {
          const forwardDot = dist > 0.01 ? toEnemy.normalize().dot(action.direction) : 1;
          if (forwardDot > -0.25 || dist < 1.35 + enemy.radius) {
            hitAny = true;
            this.applyHitToEnemy(enemy, baseDmg, breakDmg, action.direction, {
              knockback: isFinisherHit ? 10.5 : 5.2,
              heavy: isFinisherHit,
              isFinish: false,
            });
          }
        }
      }

      if (isPlayer && hitAny && isFinisherHit) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.055);
        this.engine.addScreenShake(0.32, 9);
      } else if (isPlayer && hitAny) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.028);
        this.engine.addScreenShake(0.12, 11);
      }
      return;
    }

    if (action.type === 'warrior-skill') {
      if (isPlayer) {
        const brokenTarget = this.findBrokenFinisherTarget(actor, enemies, 8.2);
        if (brokenTarget) {
          this.executeFinishAttack(actor, brokenTarget, enemies);
          return;
        }
      }
      this.executeWhirlwindSkill(actor, enemies);
      return;
    }

    if (action.type === 'mage-bolt') {
      const baseDir = action.direction.clone().setY(0).normalize();
      this.audio.playMagic();
      this.spawnRotatingMagicCircle(
        action.origin.clone().setY(0.165),
        isPlayer ? 2.6 : 2.9,
        this.vfx.arcaneCircle,
        action.spreadCount > 1 ? 0xb48cff : 0x6beeff,
        0.42,
      );
      this.spawnPixelSlashArc(action.origin, baseDir, 2.2, this.vfx.mageSlashSheet, 0xffffff, 0.22);

      const count = action.spreadCount;
      for (let i = 0; i < count; i++) {
        const spreadAngle = count === 1 ? 0 : (i - (count - 1) * 0.5) * 0.16;
        const dir = baseDir.clone().applyAxisAngle(_upAxis, spreadAngle);
        const isSleepBolt = count > 1 && i === 1;
        const color = isSleepBolt ? 0xb8a6ff : 0x5eeeff;
        const mat = new THREE.MeshBasicMaterial({ color });
        const mesh = new THREE.Mesh(this.orbGeo, mat);
        mesh.position.copy(action.origin);
        mesh.rotation.y = Math.atan2(dir.x, dir.z);
        this.vfxGroup.add(mesh);

        this.projectiles.push({
          mesh,
          velocity: dir.multiplyScalar(isPlayer ? 17.5 : 15.0),
          life: 1.4,
          damage: Math.round(actor.atk * (isPlayer ? 1.08 : 0.84)),
          breakDamage: isPlayer ? 18 : 15,
          radius: 0.46,
          color,
          piercing: false,
          hitEnemyIds: new Set<string>(),
          statusEffect: isSleepBolt
            ? { type: 'sleep', chance: 0.55, duration: 3.6 }
            : { type: 'freeze', chance: 0.48, duration: 3.8 },
        });
      }
      return;
    }

    if (action.type === 'mage-burst') {
      if (isPlayer) {
        const brokenTarget = this.findBrokenFinisherTarget(actor, enemies, 10.5);
        if (brokenTarget) {
          this.executeFinishAttack(actor, brokenTarget, enemies);
          return;
        }
      }
      this.executeArcaneBurstSkill(actor, action.targetPos, enemies);
      return;
    }

    if (action.type === 'archer-shot') {
      const baseDir = action.direction.clone().setY(0).normalize();
      this.audio.playArrow();

      const count = action.spreadCount;
      for (let i = 0; i < count; i++) {
        const spreadAngle = count === 1 ? 0 : (i - (count - 1) * 0.5) * 0.16;
        const dir = baseDir.clone().applyAxisAngle(_upAxis, spreadAngle);
        const color = 0xb3ff66;
        const mat = new THREE.MeshBasicMaterial({ color });
        const mesh = new THREE.Mesh(this.arrowGeo, mat);
        mesh.position.copy(action.origin);
        mesh.rotation.y = Math.atan2(dir.x, dir.z);
        this.vfxGroup.add(mesh);

        this.projectiles.push({
          mesh,
          velocity: dir.multiplyScalar(isPlayer ? 25.0 : 22.0),
          life: 1.3,
          damage: Math.round(actor.atk * (isPlayer ? 1.0 : 0.78)),
          breakDamage: isPlayer ? 14 : 12,
          radius: 0.36,
          color,
          piercing: action.piercing,
          hitEnemyIds: new Set<string>(),
          statusEffect: { type: 'poison', chance: 0.52, duration: 5.2 },
        });
      }
      return;
    }

    if (action.type === 'archer-skill') {
      if (isPlayer) {
        const brokenTarget = this.findBrokenFinisherTarget(actor, enemies, 10.5);
        if (brokenTarget) {
          this.executeFinishAttack(actor, brokenTarget, enemies);
          return;
        }
      }
      this.executeTriplePierceSkill(actor, action.origin, action.direction);
    }
  }

  /** Dramatic FINISH! cinematic attack against a BREAK! enemy */
  private executeFinishAttack(actor: PartyMember, target: Enemy, enemies: Enemy[]): void {
    const toTarget = _tmpV.subVectors(target.position, actor.position);
    toTarget.y = 0;
    const dist = toTarget.length();
    if (dist > 0.1) {
      toTarget.normalize();
      actor.setFacingDirection(toTarget, this.engine.camera);
      // Warrior leaps directly into melee; Mage & Archer stay at safe ranged distance
      if (actor.role === 'warrior') {
        const standDist = target.radius + actor.radius + 0.65;
        if (dist > standDist) {
          actor.position.copy(target.position).addScaledVector(toTarget, -standDist);
          actor.position.y = 0.09;
        }
      }
    }

    actor.invulnTimer = 0.65;
    this.audio.playFinish();
    this.hitStopTimer = 0.065;
    this.engine.addScreenShake(0.88, 6.0);
    this.engine.triggerCinematicPulse(0.24);

    this.callbacks.onBanner(
      'FINISH',
      target.position.clone().add(new THREE.Vector3(0, target.height * 0.85, 0)),
    );

    const impactCenter = target.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    this.spawnFinishVFX(impactCenter);
    this.spawnPixelSparks(impactCenter, 0xffe26b, 32, 12.5);
    this.spawnPixelSparks(impactCenter, 0x7eeeff, 18, 9.5);
    this.spawnDustPuffs(target.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 10, 7.5);

      this.applyHitToEnemy(target, Math.round(actor.atk * 7.8), 0, actor.facingDir, {
        knockback: 14,
        heavy: true,
        isFinish: true,
      });

      for(const enemy of enemies) {
        if (!enemy.alive || enemy === target) continue;
        const d = enemy.position.distanceTo(target.position);
        if (d <= 4.8) {
          const dir = enemy.position.clone().sub(target.position).normalize();
            this.applyHitToEnemy(enemy, Math.round(actor.atk * 3.6), 42, dir, {
              knockback: 11,
              heavy: true,
              isFinish: true,
            });
          }
    }
      }

  /** Warrior K Skill (Aether Whirlwind): heavy AoE slash + rotating magic circle + high Break */
  private executeWhirlwindSkill(actor: PartyMember, enemies: Enemy[]): void {
        const isPlayer = actor.isPlayerControlled;
        this.audio.playSwing(2);
        this.audio.playMagic();
        if (isPlayer) {
          this.engine.addScreenShake(0.36, 8);
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
        }

        const floorCenter = actor.position.clone().setY(0.17);
        this.spawnRotatingMagicCircle(floorCenter, 7.8, this.vfx.arcaneCircle, 0x78f0ff, 0.52);
        this.spawnPixelSlashArc(
          actor.position.clone().add(new THREE.Vector3(0, 1.05, 0)),
          actor.facingDir,
          4.4,
          this.vfx.warriorSlashSheet,
          0x99f6ff,
          0.32,
        );
        this.spawnPixelSparks(actor.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x7eeeff, 20, 8.5);
        this.spawnDustPuffs(actor.position.clone().add(new THREE.Vector3(0, 0.35, 0)), 8, 5.5);

        const dmgScale = isPlayer ? 1.0 : 0.78;
        for (const enemy of enemies) {
          if (!enemy.alive) continue;
          const dist = enemy.position.distanceTo(actor.position);
          if (dist <= 4.3 + enemy.radius) {
            const dir = enemy.position.clone().sub(actor.position).setY(0).normalize();
              this.applyHitToEnemy(enemy, Math.round(actor.atk * 3.05 * dmgScale), Math.round(44 * dmgScale), dir, {
                knockback: 9.5,
                heavy: true,
                isFinish: false,
                statusEffect: { type: 'stun', chance: 0.42, duration: 2.0 },
              });
            }
    }
        }

  /** Mage K Skill (Arcane Nova): high-impact ranged AoE arcane burst + Freeze/Sleep */
  private executeArcaneBurstSkill(actor: PartyMember, targetPos: THREE.Vector3, enemies: Enemy[]): void {
        const isPlayer = actor.isPlayerControlled;
        this.audio.playMagic();
        this.audio.playHit(true);
        if (isPlayer) {
          this.engine.addScreenShake(0.34, 8.5);
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.04);
        }

        const blastFloor = targetPos.clone().setY(0.175);
        const blastAir = targetPos.clone().setY(1.1);
        this.spawnRotatingMagicCircle(blastFloor, 8.4, this.vfx.arcaneCircle, 0x8ef7ff, 0.62);
        this.spawnRotatingMagicCircle(blastFloor.clone().setY(0.19), 5.2, this.vfx.finishSeal, 0xc38bff, 0.5);
        this.spawnPixelSlashArc(
          actor.position.clone().add(new THREE.Vector3(0, 1.1, 0)),
          actor.facingDir,
          3.0,
          this.vfx.mageSlashSheet,
          0xbef7ff,
          0.28,
        );
        this.spawnPixelSparks(blastAir, 0x70f4ff, 26, 9.5);
        this.spawnPixelSparks(blastAir, 0xc494ff, 14, 7.5);
        this.spawnDustPuffs(targetPos.clone().setY(0.35), 8, 5.0);

        const dmgScale = isPlayer ? 1.0 : 0.8;
        for (const enemy of enemies) {
          if (!enemy.alive) continue;
          const dist = enemy.position.distanceTo(targetPos);
          if (dist <= 4.35 + enemy.radius) {
            const dir = enemy.position.clone().sub(targetPos).setY(0);
            if (dir.lengthSq() > 0.001) dir.normalize();
            else dir.copy(actor.facingDir);
              this.applyHitToEnemy(enemy, Math.round(actor.atk * 2.5 * dmgScale), Math.round(40 * dmgScale), dir, {
                knockback: 7.5,
                heavy: true,
                isFinish: false,
                statusEffect: { type: 'freeze', chance: 0.75, duration: 4.0 },
              });
            }
    }
        }

  /** Archer K Skill (Triple Pierce): 3 high-velocity piercing emerald-gold arrows in a fan spread */
  private executeTriplePierceSkill(
          actor: PartyMember,
          origin: THREE.Vector3,
          direction: THREE.Vector3,
        ): void {
        const isPlayer = actor.isPlayerControlled;
        const baseDir = direction.clone().setY(0).normalize();
        this.audio.playArrow();
        this.audio.playSwing(1);
        if (isPlayer) {
          this.engine.addScreenShake(0.24, 9.5);
        }

        this.spawnPixelSparks(origin, 0xa8ff6e, 14, 7.0);
        this.spawnRotatingMagicCircle(
          actor.position.clone().setY(0.165),
          3.4,
          this.vfx.arcaneCircle,
          0x9eff6b,
          0.38,
        );

        const angles = [-0.2, 0, 0.2];
        for (const spreadAngle of angles) {
          const dir = baseDir.clone().applyAxisAngle(_upAxis, spreadAngle);
          const color = spreadAngle === 0 ? 0xffe86e : 0x9bff66;
          const mat = new THREE.MeshBasicMaterial({ color });
          const mesh = new THREE.Mesh(this.arrowGeo, mat);
          mesh.scale.set(1.45, 1.45, 1.65);
          mesh.position.copy(origin);
          mesh.rotation.y = Math.atan2(dir.x, dir.z);
          this.vfxGroup.add(mesh);

          this.projectiles.push({
            mesh,
            velocity: dir.multiplyScalar(28.0),
            life: 1.45,
            damage: Math.round(actor.atk * (isPlayer ? 1.75 : 1.35)),
            breakDamage: isPlayer ? 28 : 22,
            radius: 0.48,
            color,
            piercing: true,
            hitEnemyIds: new Set<string>(),
            statusEffect: { type: 'poison', chance: 0.78, duration: 5.5 },
          });
        }
      }

  handleEnemyAttack(evt: EnemyAttackEvent, party: Entity[]): void {
        const isBoss = evt.attacker.isBoss;
        if (evt.type === 'boss-slam') {
          this.audio.playHit(true);
          this.engine.addScreenShake(0.48, 7.5);
          // Heavy crimson pixel-art shockwave cleave aligned to Minotaur's 8-POV facing!
          this.spawnPixelSlashArc(
            evt.origin.clone().add(new THREE.Vector3(0, 1.3, 0)),
            evt.attacker.facingDir,
            6.2,
            this.vfx.bossSlashSheet,
            0xffffff,
            0.34,
          );
          this.spawnRotatingMagicCircle(
            evt.origin.clone().setY(0.17),
            evt.radius * 2.0,
            this.vfx.breakSeal,
            0xff4d3b,
            0.4,
          );
          this.spawnPixelSparks(evt.origin.clone().add(new THREE.Vector3(0, 0.7, 0)), 0xff7b47, 16, 8.0);
          this.spawnDustPuffs(evt.origin.clone().add(new THREE.Vector3(0, 0.35, 0)), 10, 6.5);
        } else {
          this.audio.playSwing(0);
        }

        for (const member of party) {
          if (!member.alive || member.invulnTimer > 0) continue;
          const dist = member.position.distanceTo(evt.origin);
          if (dist <= evt.radius + member.radius) {
            const pm = 'isPlayerControlled' in member ? (member as PartyMember) : null;
            const isControlled = Boolean(pm?.isPlayerControlled);
            const mitigatedDamage = pm ? applyDefenseMitigation(evt.damage, pm.def) : evt.damage;
            member.hp = Math.max(0, member.hp - mitigatedDamage);
            pm?.markInCombat();
            member.invulnTimer = isControlled ? 0.55 : 0.4;
            member.sprite.triggerHitFlash(0.16);
            member.triggerHurtRecoil(0.24);

            const pushDir = member.position.clone().sub(evt.origin).setY(0);
            if (pushDir.lengthSq() > 0.001) pushDir.normalize();
            else pushDir.set(0, 0, 1);
            member.applyKnockback(pushDir, evt.knockback);

            this.audio.playHit(isBoss);
            this.spawnPixelSparks(member.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xff4d5a, 9, 5.5);

            if (isControlled) {
              this.engine.addScreenShake(isBoss ? 0.35 : 0.18, 10);
            }

            this.callbacks.onFloatingText({
              worldPos: member.position.clone().add(new THREE.Vector3(0, member.height * 0.9, 0)),
              text: `-${mitigatedDamage}`,
              style: 'enemy-hit',
            });

            if (member.hp <= 0) {
                if (pm) {
                  pm.markDefeated();
                } else {
                  member.alive = false;
                  member.group.visible = false;
                }
              }
            }
          }
        }

  private applyHitToEnemy(
          enemy: Enemy,
          baseDamage: number,
          breakDamage: number,
          hitDir: THREE.Vector3,
          opts: {
            knockback: number;
            heavy: boolean;
            isFinish: boolean;
            statusEffect?: { type: StatusType; chance: number; duration: number };
          },
        ): void {
        const wasBroken = enemy.isBroken;
        const wasAsleep = enemy.status.has('sleep');
        const isCrit = Math.random() < 0.16 || opts.isFinish || wasAsleep;
        let finalDamage = baseDamage * (isCrit && !opts.isFinish ? 1.35 : 1.0);
        if (wasBroken) finalDamage *= 1.5;
        finalDamage = Math.round(finalDamage * (0.94 + Math.random() * 0.12));

        // Heavy strikes wake sleeping enemies with a guaranteed crit!
        if (wasAsleep && opts.heavy) {
          enemy.status.remove('sleep');
        }

        enemy.hp = Math.max(0, enemy.hp - finalDamage);
        enemy.sprite.triggerHitFlash(opts.heavy ? 0.16 : 0.1);
        enemy.triggerHurtRecoil(opts.heavy ? 0.28 : 0.16);
        enemy.applyKnockback(hitDir, opts.knockback);

        this.comboHits++;
        this.comboExpireTimer = 3.2;
        this.callbacks.onComboUpdate(this.comboHits);

        this.audio.playHit(opts.heavy || wasBroken);
        const sparkPos = enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.55, 0));
        this.spawnPixelSparks(
          sparkPos,
          wasBroken || opts.isFinish ? 0xffe057 : 0x99f2ff,
          opts.heavy ? 12 : 6,
          opts.heavy ? 8.5 : 5.5,
        );

        this.callbacks.onFloatingText({
          worldPos: enemy.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, enemy.height * 0.92, 0)),
          text: opts.isFinish ? `${finalDamage}!` : `${finalDamage}`,
          style: opts.isFinish ? 'finish' : wasBroken ? 'break-bonus' : isCrit ? 'crit' : 'normal',
        });

        if (opts.statusEffect && enemy.alive && Math.random() < opts.statusEffect.chance) {
          const freshlyApplied = enemy.status.apply(opts.statusEffect.type, opts.statusEffect.duration);
          if (freshlyApplied) {
            const label =
              opts.statusEffect.type === 'freeze'
                ? 'FROZEN!'
                : opts.statusEffect.type === 'poison'
                  ? 'POISONED!'
                  : opts.statusEffect.type === 'sleep'
                    ? 'ASLEEP!'
                    : 'STUNNED!';
            this.callbacks.onFloatingText({
              worldPos: enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.5, 0)),
              text: label,
              style: 'status',
            });
          }
        }

        if (!enemy.isBroken && enemy.maxBreak > 0 && breakDamage > 0 && enemy.hp > 0) {
          enemy.breakGauge = Math.max(0, enemy.breakGauge - breakDamage);
          if (enemy.breakGauge <= 0) {
            enemy.enterBreak();
            this.audio.playBreak();
            this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
            this.engine.addScreenShake(0.55, 7);
            this.engine.triggerCinematicPulse(0.12);
            this.spawnRotatingMagicCircle(
              enemy.position.clone().setY(0.175),
              enemy.isBoss ? 8.8 : 4.6,
              this.vfx.breakSeal,
              0xffe26b,
              0.55,
            );
            this.spawnPixelSparks(sparkPos, 0xffe46b, 22, 10.5);
            this.callbacks.onBanner(
              'BREAK',
              enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.95, 0)),
            );
          }
        }

        if (enemy.hp <= 0) {
          this.handleEnemyDeath(enemy, sparkPos);
        }
      }

  private handleEnemyDeath(enemy: Enemy, sparkPos: THREE.Vector3): void {
        if (!enemy.alive) return;
        enemy.alive = false;
        enemy.group.visible = false;
        enemy.status.clearAll();
        this.spawnPixelSparks(sparkPos, enemy.isBoss ? 0xffcb47 : 0x9bff75, enemy.isBoss ? 36 : 16, 10);
        this.spawnDustPuffs(enemy.position.clone().add(new THREE.Vector3(0, 0.4, 0)), enemy.isBoss ? 14 : 6, 6.5);
        if (enemy.isBoss) {
          this.hitStopTimer = 0.065;
          this.engine.addScreenShake(0.9, 5);
          this.engine.triggerCinematicPulse(0.22);
        }
        this.callbacks.onEnemyKilled?.(enemy);
      }

  processEntityStatusTicks(entity: Entity, dt: number, camera: THREE.Camera): void {
        if (!entity.alive) return;
        const ticks = entity.status.update(dt, camera);
        for (const tick of ticks) {
          if (tick.type === 'poison') {
            entity.hp = Math.max(0, entity.hp - tick.damage);
            entity.sprite.triggerHitFlash(0.08);
            const sparkPos = entity.position.clone().add(new THREE.Vector3(0, entity.height * 0.6, 0));
            this.spawnPixelSparks(sparkPos, 0xc77dff, 5, 3.8);
            this.callbacks.onFloatingText({
              worldPos: entity.position.clone().add(new THREE.Vector3(0, entity.height * 0.85, 0)),
              text: `${tick.damage}`,
              style: 'poison',
            });
            if (entity.hp <= 0) {
              if (entity.team === 'enemy') {
                this.handleEnemyDeath(entity as Enemy, sparkPos);
              } else {
                entity.alive = false;
                entity.group.visible = false;
                entity.status.clearAll();
              }
            }
          }
        }

        // Subtle drifting frost particles around FROZEN enemies
        if (entity.status.has('freeze') && Math.random() < dt * 7) {
          this.spawnPixelSparks(
            entity.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * entity.radius, 0.5 + Math.random() * entity.height * 0.7, (Math.random() - 0.5) * entity.radius)),
            0x99f6ff,
            1,
            1.8,
          );
        }
      }

  update(dt: number, enemies: Enemy[]): void {
        if (this.comboExpireTimer > 0) {
          this.comboExpireTimer -= dt;
          if (this.comboExpireTimer <= 0 && this.comboHits > 0) {
            this.comboHits = 0;
            this.callbacks.onComboUpdate(0);
          }
        }

        let brokenSpotlightTarget: Enemy | null = null;
        for (const e of enemies) {
          if (e.alive && e.isBroken) {
            if (!brokenSpotlightTarget || e.isBoss) brokenSpotlightTarget = e;
          }
        }
        if (brokenSpotlightTarget) {
          this.engine.setBreakSpotlight(true, brokenSpotlightTarget.position);
        } else {
          this.engine.setBreakSpotlight(false);
        }

        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          p.life -= dt;
          p.mesh.position.addScaledVector(p.velocity, dt);
          p.mesh.rotation.z += dt * 9;

          let hitNonPiercing = false;
          for (const enemy of enemies) {
            if (!enemy.alive || p.hitEnemyIds.has(enemy.id)) continue;
            const dx = enemy.position.x - p.mesh.position.x;
            const dz = enemy.position.z - p.mesh.position.z;
            const r = enemy.radius + p.radius;
            if (dx * dx + dz * dz <= r * r) {
              p.hitEnemyIds.add(enemy.id);
              const dir = p.velocity.clone().setY(0).normalize();
              this.applyHitToEnemy(enemy, p.damage, p.breakDamage, dir, {
                knockback: p.piercing ? 5.2 : 3.5,
                heavy: p.piercing,
                isFinish: false,
                statusEffect: p.statusEffect,
              });
              this.spawnPixelSparks(p.mesh.position, p.color, p.piercing ? 9 : 6, p.piercing ? 6.0 : 4.5);
              if (!p.piercing) {
                hitNonPiercing = true;
                break;
              }
            }
          }

          if (hitNonPiercing || p.life <= 0) {
            this.vfxGroup.remove(p.mesh);
            (p.mesh.material as THREE.Material).dispose();
            this.projectiles.splice(i, 1);
          }
        }

        // Update transient VFX (pixel slashes, magic circles, finish pillars)
        for (let i = this.vfxList.length - 1; i >= 0; i--) {
          const v = this.vfxList[i];
          v.life -= dt;
          const t = 1 - Math.max(0, v.life) / v.maxLife;
          v.updateFn(t, dt);
          if (v.life <= 0) {
            this.vfxGroup.remove(v.mesh);
            v.disposableTextures?.forEach((tex) => tex.dispose());
            v.mesh.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.geometry.dispose();
                (obj.material as THREE.Material).dispose();
              }
            });
            this.vfxList.splice(i, 1);
          }
        }

        // Update billboard pixel spark & dust particles
        const camPos = this.engine.camera.position;
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const b = this.particles[i];
          b.life -= dt;
          b.vel.y -= b.gravity * dt;
          b.mesh.position.addScaledVector(b.vel, dt);
          b.mesh.lookAt(camPos);
          const frac = Math.max(0.01, b.life / b.maxLife);
          b.mesh.scale.setScalar(b.baseScale * frac);

          if (b.life <= 0 || b.mesh.position.y < 0.06) {
            this.vfxGroup.remove(b.mesh);
            (b.mesh.material as THREE.Material).dispose();
            this.particles.splice(i, 1);
          }
        }
      }

  /** Multi-frame crisp pixel-art crescent slash oriented along the 8-POV attack direction */
  private spawnPixelSlashArc(
        origin: THREE.Vector3,
        direction: THREE.Vector3,
        size: number,
        sheetTex: THREE.CanvasTexture,
        tintHex: number,
        duration: number,
      ): void {
        const tex = sheetTex.clone();
        tex.needsUpdate = true;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.repeat.set(0.25, 1);

        const geo = new THREE.PlaneGeometry(size, size);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          color: tintHex,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        // Project slightly forward along strike direction so the crescent wraps around the hitbox
        mesh.position.copy(origin).addScaledVector(direction, size * 0.28);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = Math.atan2(-direction.z, direction.x);
        this.vfxGroup.add(mesh);

        this.vfxList.push({
          mesh,
          life: duration,
          maxLife: duration,
          disposableTextures: [tex],
          updateFn: (t) => {
            const frame = Math.min(3, Math.floor(t * 4));
            tex.offset.x = frame * 0.25;
            mesh.scale.setScalar(0.9 + t * 0.28);
            mat.opacity = t > 0.72 ? (1 - t) / 0.28 : 0.96;
          },
        });
      }

  /** Ground-projected rotating 64x64 pixel-art magic circle */
  private spawnRotatingMagicCircle(
        origin: THREE.Vector3,
        size: number,
        circleTex: THREE.CanvasTexture,
        tintHex: number,
        duration: number,
      ): void {
        const geo = new THREE.PlaneGeometry(size, size);
        const mat = new THREE.MeshBasicMaterial({
          map: circleTex,
          color: tintHex,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(origin);
        mesh.rotation.x = -Math.PI / 2;
        this.vfxGroup.add(mesh);

        this.vfxList.push({
          mesh,
          life: duration,
          maxLife: duration,
          updateFn: (t) => {
            const grow = t < 0.2 ? 0.4 + (t / 0.2) * 0.6 : 1 + (t - 0.2) * 0.16;
            mesh.scale.setScalar(grow);
            mesh.rotation.z = t * Math.PI * 1.1;
            mat.opacity = t > 0.65 ? ((1 - t) / 0.35) * 0.95 : 0.95;
          },
        });
      }

  /** Radiant upward golden light pillar + rising sparks on character LEVEL UP! */
  spawnLevelUpVFX(worldPos: THREE.Vector3): void {
        const pillarGeo = new THREE.CylinderGeometry(0.75, 1.35, 10.0, 16, 1, true);
        const pillarMat = new THREE.MeshBasicMaterial({
          map: this.vfx.finishPillarTex,
          color: 0xffe46b,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(worldPos.x, 5.0, worldPos.z);
        this.vfxGroup.add(pillar);

        this.vfxList.push({
          mesh: pillar,
          life: 1.05,
          maxLife: 1.05,
          updateFn: (t) => {
            const expand = 0.7 + t * 1.15;
            pillar.scale.set(expand, 0.35 + Math.min(1, t * 3.0) * 0.85, expand);
            pillar.position.y = 4.6 + t * 2.2;
            pillar.rotation.y = t * 5.2;
            pillarMat.opacity = (1 - t) * 0.92;
          },
        });

        this.spawnRotatingMagicCircle(worldPos.clone().setY(0.18), 5.2, this.vfx.breakSeal, 0xffe46b, 1.0);
        this.spawnPixelSparks(worldPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffe46b, 22, 8.5);
        this.spawnPixelSparks(worldPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfffef2, 12, 6.2);
      }

  /** Smoke puff + arcane summon ring when monsters or the Orc Boss respawn */
  spawnRespawnVFX(worldPos: THREE.Vector3, isBoss: boolean): void {
        const dustCount = isBoss ? 18 : 9;
        const dustSpeed = isBoss ? 7.2 : 4.2;
        this.spawnDustPuffs(worldPos.clone().add(new THREE.Vector3(0, 0.4, 0)), dustCount, dustSpeed);
        this.spawnRotatingMagicCircle(
          worldPos.clone().setY(0.175),
          isBoss ? 8.2 : 3.6,
          isBoss ? this.vfx.breakSeal : this.vfx.arcaneCircle,
          isBoss ? 0xff5a45 : 0x9bff75,
          isBoss ? 0.95 : 0.65,
        );
        this.spawnPixelSparks(
          worldPos.clone().add(new THREE.Vector3(0, isBoss ? 1.4 : 0.7, 0)),
          isBoss ? 0xff7b47 : 0x9bff75,
          isBoss ? 24 : 10,
          isBoss ? 8.5 : 5.0,
        );
      }

  /** Crisp ruby/emerald or sapphire sparkle burst when drinking a potion */
  spawnPotionVFX(worldPos: THREE.Vector3, isMana: boolean): void {
        const color = isMana ? 0x5eeeff : 0x6bff9c;
        this.spawnRotatingMagicCircle(worldPos.clone().setY(0.17), 3.0, this.vfx.arcaneCircle, color, 0.55);
        this.spawnPixelSparks(worldPos.clone().add(new THREE.Vector3(0, 0.95, 0)), color, 14, 5.5);
      }

  private spawnFinishVFX(center: THREE.Vector3): void {
        // Striped pixel radiant pillar of light
        const pillarGeo = new THREE.CylinderGeometry(0.9, 1.55, 11.5, 16, 1, true);
        const pillarMat = new THREE.MeshBasicMaterial({
          map: this.vfx.finishPillarTex,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(center.x, 5.75, center.z);
        this.vfxGroup.add(pillar);

        this.vfxList.push({
          mesh: pillar,
          life: 0.58,
          maxLife: 0.58,
          updateFn: (t) => {
            const expand = 1 + t * 1.45;
            pillar.scale.set(expand, 1, expand);
            pillar.rotation.y = t * 4.5;
            pillarMat.opacity = (1 - t) * 0.92;
          },
        });

        // Rotating pixel FINISH! execution seal on ground
        this.spawnRotatingMagicCircle(center.clone().setY(0.18), 8.6, this.vfx.finishSeal, 0xffe46b, 0.65);

        // Radiant double X-cross pixel slashes
        for (let i = 0; i < 2; i++) {
          const crossGeo = new THREE.PlaneGeometry(5.8, 0.48);
          const crossMat = new THREE.MeshBasicMaterial({
            color: i === 0 ? 0xfffef2 : 0xffe26b,
            transparent: true,
            opacity: 0.98,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const blade = new THREE.Mesh(crossGeo, crossMat);
          blade.position.copy(center);
          blade.rotation.z = i === 0 ? Math.PI / 4 : -Math.PI / 4;
          this.vfxGroup.add(blade);
          this.vfxList.push({
            mesh: blade,
            life: 0.34,
            maxLife: 0.34,
            updateFn: (t) => {
              blade.scale.set(1 + t * 0.72, 1 - t * 0.65, 1);
              crossMat.opacity = 1 - t;
            },
          });
        }
      }

  private spawnPixelSparks(
        origin: THREE.Vector3,
        colorHex: number,
        count: number,
        speed: number,
      ): void {
        for (let i = 0; i < count; i++) {
          const mat = new THREE.MeshBasicMaterial({
            map: this.vfx.sparkSprite,
            color: colorHex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(this.particleGeo, mat);
          mesh.position.copy(origin);
          this.vfxGroup.add(mesh);

          const angle = Math.random() * Math.PI * 2;
          const spd = speed * (0.4 + Math.random() * 0.8);
          const life = 0.28 + Math.random() * 0.32;
          this.particles.push({
            mesh,
            vel: new THREE.Vector3(Math.cos(angle) * spd, 2.4 + Math.random() * speed * 0.65, Math.sin(angle) * spd),
            life,
            maxLife: life,
            gravity: 15,
            baseScale: 0.7 + Math.random() * 0.65,
          });
        }
      }

  private spawnDustPuffs(origin: THREE.Vector3, count: number, speed: number): void {
        for (let i = 0; i < count; i++) {
          const mat = new THREE.MeshBasicMaterial({
            map: this.vfx.dustPuffSprite,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(this.particleGeo, mat);
          mesh.position.copy(origin);
          this.vfxGroup.add(mesh);

          const angle = Math.random() * Math.PI * 2;
          const spd = speed * (0.3 + Math.random() * 0.7);
          const life = 0.35 + Math.random() * 0.25;
          this.particles.push({
            mesh,
            vel: new THREE.Vector3(Math.cos(angle) * spd, 1.2 + Math.random() * 1.8, Math.sin(angle) * spd),
            life,
            maxLife: life,
            gravity: 4.5,
            baseScale: 0.9 + Math.random() * 0.65,
          });
        }
      }
    }

const _tmpV = new THREE.Vector3();
    const _upAxis = new THREE.Vector3(0, 1, 0);
