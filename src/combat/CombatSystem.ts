import * as THREE from 'three';
import type { VfxAssets } from '../assets/VfxTexturePainter';
import {
  CLASS_FX_PALETTES,
  pixelFxManager,
  type BakedPixelFxSheet,
  type PixelFxBakeOptions,
  type PixelFxId,
} from '../vfx/PixelFxManager';
import type { Engine } from '../core/Engine';
import type { AudioSynth } from '../core/AudioSynth';
import type { Entity } from '../entities/Entity';
import type { Player, PlayerActionRequest } from '../entities/Player';
import type { Enemy, EnemyAttackEvent } from '../entities/Enemy';
import type { EnemyProjectileKind } from '../systems/EnemyRegistry';
import type { StatusType } from './StatusEffects';
import type { WorldManager } from '../world/WorldManager';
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
  onPlayerHitEnemy?: (enemy: Enemy, damage: number) => void;
}

interface Projectile {
  actor: Player;
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  breakDamage: number;
  radius: number;
  color: number;
  piercing: boolean;
  splashRadius?: number;
  bonusCritChance?: number;
  hitEnemyIds: Set<string>;
  statusEffect?: { type: StatusType; chance: number; duration: number; tickDamage?: number };
  fxSheet?: BakedPixelFxSheet;
  fxTex?: THREE.CanvasTexture;
  fxElapsed?: number;
  fxFps?: number;
  fxDirectional?: boolean;
  fxImpactId?: PixelFxId;
  fxImpactVariant?: string;
  fxImpactPalette?: readonly string[];
  disposableGeo?: boolean;
}

interface EnemyProjectile {
  attacker: Enemy;
  kind: EnemyProjectileKind;
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  radius: number;
  color: number;
  knockback: number;
  fxSheet?: BakedPixelFxSheet;
  fxTex?: THREE.CanvasTexture;
  fxElapsed?: number;
  fxFps?: number;
  fxDirectional?: boolean;
  disposableGeo?: boolean;
}

interface ScheduledEffect {
  delay: number;
  callback: (enemies: Enemy[]) => void;
}

interface ActiveSanctuaryZone {
  caster: Player;
  center: THREE.Vector3;
  radius: number;
  remaining: number;
  maxDuration: number;
  tickTimer: number;
  group: THREE.Group;
  domeMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
}

interface TransientVFX {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  disposableTextures?: THREE.Texture[];
  onDispose?: () => void;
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
  private enemyProjectiles: EnemyProjectile[] = [];
  private vfxList: TransientVFX[] = [];
  private particles: PixelParticle[] = [];
  private scheduledEffects: ScheduledEffect[] = [];
  private sanctuaryZones: ActiveSanctuaryZone[] = [];

  private comboHits = 0;
  private comboExpireTimer = 0;

  private readonly particleGeo = new THREE.PlaneGeometry(0.46, 0.46);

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

    for (const p of this.projectiles) {
      this.vfxGroup.remove(p.mesh);
      if (p.disposableGeo) p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
      if (p.fxSheet && p.fxTex) pixelFxManager.releaseSheetTexture(p.fxSheet, p.fxTex);
      else p.fxTex?.dispose();
    }
    for (const ep of this.enemyProjectiles) {
      this.vfxGroup.remove(ep.mesh);
      if (ep.disposableGeo) ep.mesh.geometry.dispose();
      (ep.mesh.material as THREE.Material).dispose();
      if (ep.fxSheet && ep.fxTex) pixelFxManager.releaseSheetTexture(ep.fxSheet, ep.fxTex);
      else ep.fxTex?.dispose();
    }
    for (const v of this.vfxList) {
      if (v.onDispose) {
        v.onDispose();
      } else {
        this.vfxGroup.remove(v.mesh);
        v.disposableTextures?.forEach((t) => t.dispose());
      }
    }
    for (const b of this.particles) this.vfxGroup.remove(b.mesh);
    for (const z of this.sanctuaryZones) {
      this.vfxGroup.remove(z.group);
      z.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    }
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.vfxList = [];
    this.particles = [];
    this.scheduledEffects = [];
    this.sanctuaryZones = [];
    this.engine.setBreakSpotlight(false);
  }

  findBrokenFinisherTarget(actor: Player, enemies: Enemy[], maxRange = 8.4): Enemy | null {
    const effectiveRange = (actor.isMeleeRole ? maxRange : Math.max(maxRange, 10.5)) * actor.attackRangeMult;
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

  handlePlayerAction(action: PlayerActionRequest, enemies: Enemy[], world?: WorldManager): void {
    const actor = action.actor;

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
      this.spawnPixelFx('spawn/poof', actor.position.clone().setY(0.16), {
        variant: 'dust',
        palette: CLASS_FX_PALETTES.dustNeutral,
        worldHeight: 1.9,
        duration: 0.42,
        fps: 14,
        maxFrames: 12,
      });
      this.spawnPixelSparks(
        actor.position.clone().add(new THREE.Vector3(0, 0.8, 0)),
        actor.spec.ringColor,
        5,
        4.2,
      );
      return;
    }

    if (action.type === 'warrior-melee') {
      const step = action.comboStep;
      const isFinisherHit = step === 2;
      this.audio.playSwing(step);

      this.spawnPixelFx(
        isFinisherHit ? 'melee/heavy-cleave' : 'melee/sword-slash',
        actor.position.clone().addScaledVector(action.direction, isFinisherHit ? 0.8 : 0.65).setY(0.14),
        {
          variant: isFinisherHit ? 'warrior-finisher' : `warrior-slash-${step}`,
          palette: isFinisherHit ? CLASS_FX_PALETTES.warriorGold : CLASS_FX_PALETTES.warriorSteel,
          worldHeight: isFinisherHit ? 3.5 : 2.75,
          duration: isFinisherHit ? 0.56 : 0.34,
          direction: action.direction,
          fps: 18,
          maxFrames: 14,
        },
      );

      const range = (isFinisherHit ? 3.2 : 2.6) * actor.attackRangeMult;
      const comboMult = step === 0 ? 1.2 : step === 1 ? 1.48 : 2.35;
      const baseDmg = Math.round(actor.atk * comboMult);
      const breakDmg = step === 0 ? 15 : step === 1 ? 20 : 32;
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
            this.applyHitToEnemy(actor, enemy, baseDmg, breakDmg, action.direction, {
              knockback: isFinisherHit ? 10.5 : 5.2,
              heavy: isFinisherHit,
              isFinish: false,
            });
          }
        }
      }

      if (hitAny && isFinisherHit) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.055);
        this.engine.addScreenShake(0.32, 9);
      } else if (hitAny) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.028);
        this.engine.addScreenShake(0.12, 11);
      }
      return;
    }

    if (action.type === 'mage-bolt') {
      const dir = action.direction.clone().setY(0).normalize();
      this.audio.playMagic();
      this.spawnPixelFx('arcane/spell-charge', actor.position.clone().setY(0.16), {
        variant: 'mage-cast',
        palette: CLASS_FX_PALETTES.mageArcane,
        worldHeight: 2.2,
        duration: 0.34,
        fps: 16,
        maxFrames: 10,
      });

      const projFx = this.createPixelFxProjectileMesh('arcane/arcane-orb', 'mage-bolt', 1.35, {
        palette: CLASS_FX_PALETTES.mageArcane,
        fps: 14,
        maxFrames: 14,
      });
      projFx.mesh.position.copy(action.origin);
      this.vfxGroup.add(projFx.mesh);

      this.projectiles.push({
        actor,
        mesh: projFx.mesh,
        velocity: dir.multiplyScalar(18.0),
        life: 1.45 * actor.attackRangeMult,
        damage: Math.round(actor.atk * 1.12),
        breakDamage: 18,
        radius: 0.46,
        color: 0x5eeeff,
        piercing: false,
        hitEnemyIds: new Set<string>(),
        statusEffect: { type: 'freeze', chance: 0.35, duration: 3.2 },
        fxSheet: projFx.sheet,
        fxTex: projFx.tex,
        fxElapsed: 0,
        fxFps: 14,
        fxDirectional: false,
        disposableGeo: true,
      });
      return;
    }

    if (action.type === 'archer-shot') {
      const dir = action.direction.clone().setY(0).normalize();
      this.audio.playArrow();
      this.spawnPixelFx('moves/arrow-shot', actor.position.clone().setY(0.16), {
        variant: 'archer-shot-move',
        palette: CLASS_FX_PALETTES.archerWind,
        worldHeight: 2.1,
        duration: 0.34,
        direction: dir,
        fps: 18,
        maxFrames: 10,
        startTime: 0.56,
        clipDuration: 0.36,
      });
      const projFx = this.createPixelFxProjectileMesh('projectiles/arrow', 'archer-wind', 0.72, {
        palette: CLASS_FX_PALETTES.archerWind,
        fps: 16,
        maxFrames: 10,
      });
      projFx.mesh.position.copy(action.origin);
      this.vfxGroup.add(projFx.mesh);

      this.projectiles.push({
        actor,
        mesh: projFx.mesh,
        velocity: dir.multiplyScalar(25.5),
        life: 1.35 * actor.attackRangeMult,
        damage: Math.round(actor.effectiveAtk * 1.05),
        breakDamage: 14,
        radius: 0.38,
        color: 0xb3ff66,
        piercing: false,
        hitEnemyIds: new Set<string>(),
        statusEffect: { type: 'poison', chance: 0.42, duration: 5.0 },
        fxSheet: projFx.sheet,
        fxTex: projFx.tex,
        fxElapsed: 0,
        fxFps: 16,
        fxDirectional: true,
        disposableGeo: true,
      });
      return;
    }

    if (action.type === 'silat-melee') {
      const step = action.comboStep;
      const isFinisherHit = step === 2;
      this.audio.playSwing(step + 1);

      this.spawnPixelFx(
        isFinisherHit ? 'melee/uppercut' : 'melee/claw-swipe',
        actor.position.clone().addScaledVector(action.direction, 0.85).setY(isFinisherHit ? 0.14 : 1.0),
        {
          variant: isFinisherHit ? 'silat-uppercut' : 'silat-claw',
          palette: CLASS_FX_PALETTES.silatTiger,
          worldHeight: isFinisherHit ? 3.0 : 2.3,
          duration: isFinisherHit ? 0.42 : 0.3,
          direction: action.direction,
          usePivot: isFinisherHit,
          fps: 18,
          maxFrames: 12,
        },
      );

      const range = (isFinisherHit ? 3.0 : 2.5) * actor.attackRangeMult;
      const comboMult = step === 0 ? 1.0 : step === 1 ? 1.24 : 1.95;
      const baseDmg = Math.round(actor.effectiveAtk * comboMult);
      const breakDmg = step === 0 ? 13 : step === 1 ? 18 : 28;
      let hitAny = false;

      for (const enemy of enemies) {
        if (!enemy.alive) continue;
        const toEnemy = _tmpV.subVectors(enemy.position, actor.position);
        toEnemy.y = 0;
        const dist = toEnemy.length();
        if (dist <= range + enemy.radius) {
          const forwardDot = dist > 0.01 ? toEnemy.normalize().dot(action.direction) : 1;
          if (forwardDot > -0.25 || dist < 1.3 + enemy.radius) {
            hitAny = true;
            this.applyHitToEnemy(actor, enemy, baseDmg, breakDmg, action.direction, {
              knockback: isFinisherHit ? 9.0 : 4.2,
              heavy: isFinisherHit,
              isFinish: false,
            });
          }
        }
      }

      if (hitAny && isFinisherHit) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
        this.engine.addScreenShake(0.26, 10);
      } else if (hitAny) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.02);
        this.engine.addScreenShake(0.1, 12);
      }
      return;
    }

    if (action.type === 'support-bolt') {
      const dir = action.direction.clone().setY(0).normalize();
      this.audio.playMagic();
      this.spawnRotatingMagicCircle(action.origin.clone().setY(0.165), 2.3, this.vfx.breakSeal, 0xffe985, 0.34);

      const projFx = this.createPixelFxProjectileMesh('holy/sunburst', 'support-bolt', 1.35, {
        palette: CLASS_FX_PALETTES.supportHoly,
        fps: 14,
        maxFrames: 14,
      });
      projFx.mesh.position.copy(action.origin);
      this.vfxGroup.add(projFx.mesh);

      this.projectiles.push({
        actor,
        mesh: projFx.mesh,
        velocity: dir.multiplyScalar(19.5),
        life: 1.4 * actor.attackRangeMult,
        damage: Math.round(actor.effectiveAtk * 1.1),
        breakDamage: 16,
        radius: 0.44,
        color: 0xffe97a,
        piercing: false,
        hitEnemyIds: new Set<string>(),
        fxSheet: projFx.sheet,
        fxTex: projFx.tex,
        fxElapsed: 0,
        fxFps: 14,
        fxDirectional: false,
        disposableGeo: true,
      });
      return;
    }

    if (action.type === 'assassin-melee') {
      const step = action.comboStep;
      const isFinisherHit = step === 2;
      this.audio.playSwing(step + 2);

      this.spawnPixelFx(
        isFinisherHit ? 'melee/double-slash' : 'melee/dagger-flurry',
        actor.position.clone().addScaledVector(action.direction, 0.75).setY(0.14),
        {
          variant: isFinisherHit ? 'assassin-x' : 'assassin-cut',
          palette: CLASS_FX_PALETTES.assassinShadow,
          worldHeight: isFinisherHit ? 3.0 : 2.5,
          duration: isFinisherHit ? 0.36 : 0.28,
          direction: action.direction,
          fps: 18,
          maxFrames: 12,
        },
      );

      const range = (isFinisherHit ? 2.85 : 2.35) * actor.attackRangeMult;
      const comboMult = step === 0 ? 0.96 : step === 1 ? 1.18 : 1.85;
      const baseDmg = Math.round(actor.effectiveAtk * comboMult);
      const breakDmg = step === 0 ? 11 : step === 1 ? 15 : 24;
      let hitAny = false;

      for (const enemy of enemies) {
        if (!enemy.alive) continue;
        const toEnemy = _tmpV.subVectors(enemy.position, actor.position);
        toEnemy.y = 0;
        const dist = toEnemy.length();
        if (dist <= range + enemy.radius) {
          const forwardDot = dist > 0.01 ? toEnemy.normalize().dot(action.direction) : 1;
          if (forwardDot > -0.25 || dist < 1.25 + enemy.radius) {
            hitAny = true;
            this.applyHitToEnemy(actor, enemy, baseDmg, breakDmg, action.direction, {
              knockback: isFinisherHit ? 6.5 : 3.2,
              heavy: isFinisherHit,
              isFinish: false,
            });
          }
        }
      }

      if (hitAny && isFinisherHit) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.036);
        this.engine.addScreenShake(0.2, 11);
      } else if (hitAny) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.016);
        this.engine.addScreenShake(0.08, 12);
      }
      return;
    }

    if (action.type === 'class-skill') {
      // Slot 0 ([K]) triggers dramatic FINISH! if a BREAK! enemy is in range
      // When Auto-Combat provides a lockedTarget, only execute FINISH! on that locked target to prevent mid-fight switching
      if (action.slotIndex === 0) {
        const brokenTarget = action.lockedTarget
          ? action.lockedTarget.alive && action.lockedTarget.isBroken
            ? action.lockedTarget
            : null
          : this.findBrokenFinisherTarget(actor, enemies, 8.4);
        if (brokenTarget) {
          this.executeFinishAttack(actor, brokenTarget, enemies);
          return;
        }
      }

      switch (action.skillId) {
        // WARRIOR
        case 'shield_bash':
          this.executeShieldBash(actor, action.direction, enemies);
          break;
        case 'whirlwind_slash':
          this.executeWhirlwindSlash(actor, enemies);
          break;
        case 'blade_storm':
          this.executeBladeStorm(actor, action.direction, enemies);
          break;
        // MAGE
        case 'fireball':
          this.executeFireball(actor, action.origin, action.direction);
          break;
        case 'frost_nova':
          this.executeFrostNova(actor, enemies);
          break;
        case 'meteor_strike':
          this.executeMeteorStrike(actor, action.targetPos, enemies);
          break;
        // ARCHER
        case 'piercing_shot':
          this.executePiercingShot(actor, action.origin, action.direction);
          break;
        case 'rain_of_arrows':
          this.executeRainOfArrows(actor, action.targetPos, enemies);
          break;
        case 'eagle_eye':
          this.executeEagleEye(actor, action.origin, action.direction);
          break;
        // SILAT (PENDEKAR)
        case 'jurus_harimau':
          this.executeJurusHarimau(actor, action.direction, enemies);
          break;
        case 'tendangan_sapuan':
          this.executeTendanganSapuan(actor, enemies);
          break;
        case 'pukulan_tenaga_dalam':
          this.executePukulanTenagaDalam(actor, action.direction);
          break;
        // SUPPORT (CLERIC)
        case 'holy_smite':
          this.executeHolySmite(actor, action.targetPos, enemies);
          break;
        case 'sacred_heal':
          this.executeSacredHeal(actor, [actor]);
          break;
        case 'divine_sanctuary':
          this.executeDivineSanctuary(actor);
          break;
        // ASSASSIN (ROGUE)
        case 'shadow_step':
          this.executeShadowStep(actor, action.direction, enemies, world);
          break;
        case 'venom_fan':
          this.executeVenomFan(actor, action.origin, action.direction);
          break;
        case 'phantom_execution':
          this.executePhantomExecution(actor, enemies);
          break;
      }
    }
  }

  /* ============================================================================
   * 9 DEDICATED CLASS ACTIVE SKILLS
   * ==========================================================================*/

  /** Warrior Active 1: Shield Bash (forward smash, knockback, stun) */
  private executeShieldBash(actor: Player, direction: THREE.Vector3, enemies: Enemy[]): void {
    this.audio.playHit(true);
    this.engine.addScreenShake(0.28, 9.5);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.035);
    actor.knockback.addScaledVector(direction, 6.2);

    const bashPos = actor.position.clone().addScaledVector(direction, 1.35);
    this.spawnPixelFx('moves/ground-pound', bashPos.clone().setY(0.14), {
      variant: 'warrior-ground-pound',
      palette: CLASS_FX_PALETTES.warriorGold,
      worldHeight: 3.8,
      duration: 0.65,
      fps: 16,
      maxFrames: 16,
      startTime: 0.62,
      clipDuration: 0.95,
    });
    this.spawnPixelFx('impacts/shield-block', bashPos.clone().setY(0.14), {
      variant: 'warrior-bash',
      palette: CLASS_FX_PALETTES.warriorGold,
      worldHeight: 2.9,
      duration: 0.48,
      direction,
      fps: 16,
      maxFrames: 14,
    });
    this.spawnRotatingMagicCircle(bashPos.clone().setY(0.17), 3.6, this.vfx.breakSeal, 0xffe066, 0.38);

    const range = 3.2 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const toEnemy = _tmpV.subVectors(enemy.position, actor.position).setY(0);
      const dist = toEnemy.length();
      if (dist <= range + enemy.radius) {
        const dot = dist > 0.01 ? toEnemy.normalize().dot(direction) : 1;
        if (dot > -0.15 || dist < 1.5 + enemy.radius) {
          this.applyHitToEnemy(actor, enemy, Math.round(actor.atk * 1.85), 38, direction, {
            knockback: 11.5,
            heavy: true,
            isFinish: false,
            statusEffect: { type: 'stun', chance: 1.0, duration: 1.8 },
          });
        }
      }
    }
  }

  /** Warrior Active 2: Whirlwind Slash (360° AoE spinning blade) */
  private executeWhirlwindSlash(actor: Player, enemies: Enemy[]): void {
    this.audio.playSwing(2);
    this.audio.playMagic();
    this.engine.addScreenShake(0.36, 8.5);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);

    const floorCenter = actor.position.clone().setY(0.17);
    this.spawnRotatingMagicCircle(floorCenter, 8.2, this.vfx.arcaneCircle, 0x78f0ff, 0.54);
    this.spawnPixelFx('melee/double-slash', actor.position.clone().setY(0.16), {
      variant: 'warrior-cleave-double',
      palette: CLASS_FX_PALETTES.warriorSteel,
      worldHeight: 4.5,
      duration: 0.58,
      direction: actor.facingDir,
      fps: 18,
      maxFrames: 14,
    });
    this.spawnPixelFx('moves/ground-pound', actor.position.clone().setY(0.16), {
      variant: 'warrior-spin-pound',
      palette: CLASS_FX_PALETTES.warriorSteel,
      worldHeight: 4.6,
      duration: 0.68,
      fps: 16,
      maxFrames: 16,
      startTime: 0.62,
      clipDuration: 0.95,
    });
    this.spawnPixelSparks(actor.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x99f6ff, 14, 8.5);

    const radius = 4.4 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(actor.position);
      if (dist <= radius + enemy.radius) {
        const dir = enemy.position.clone().sub(actor.position).setY(0);
        if (dir.lengthSq() > 0.001) dir.normalize();
        else dir.copy(actor.facingDir);
        this.applyHitToEnemy(actor, enemy, Math.round(actor.atk * 2.8), 44, dir, {
          knockback: 9.2,
          heavy: true,
          isFinish: false,
        });
      }
    }
  }

  /** Warrior Active 3 / Ultimate: Blade Storm (massive golden energy slam) */
  private executeBladeStorm(actor: Player, direction: THREE.Vector3, enemies: Enemy[]): void {
    this.audio.playFinish();
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.065);
    this.engine.addScreenShake(0.75, 6.5);
    this.engine.triggerCinematicPulse(0.18);

    const impactCenter = actor.position.clone().addScaledVector(direction, 2.2);
    impactCenter.y = 0.16;
    this.spawnPixelFx('moves/earth-stomp', actor.position.clone().setY(0.16), {
      variant: 'warrior-earth-stomp',
      palette: CLASS_FX_PALETTES.warriorGold,
      worldHeight: 4.8,
      duration: 0.95,
      direction,
      fps: 16,
      maxFrames: 18,
      startTime: 0.08,
      clipDuration: 1.35,
    });
    this.spawnPixelFx('impacts/ground-slam', impactCenter.clone(), {
      variant: 'warrior-slam',
      palette: CLASS_FX_PALETTES.warriorGold,
      worldHeight: 6.0,
      duration: 1.05,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnRotatingMagicCircle(impactCenter.clone().setY(0.18), 9.6, this.vfx.finishSeal, 0xffe46b, 0.72);
    this.spawnPixelSparks(impactCenter.clone().setY(1.15), 0xffe26b, 20, 11.5);

    const radius = 5.4 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(impactCenter);
      if (dist <= radius + enemy.radius) {
        const dir = enemy.position.clone().sub(actor.position).setY(0);
        if (dir.lengthSq() > 0.001) dir.normalize();
        else dir.copy(direction);
        this.applyHitToEnemy(actor, enemy, Math.round(actor.atk * 4.6), 70, dir, {
          knockback: 13.5,
          heavy: true,
          isFinish: false,
          bonusCritChance: 0.25,
          statusEffect: { type: 'stun', chance: 0.75, duration: 2.2 },
        });
      }
    }
  }

  /** Mage Active 1: Fireball (fast blazing fire projectile with explosive splash) */
  private executeFireball(actor: Player, origin: THREE.Vector3, direction: THREE.Vector3): void {
    const dir = direction.clone().setY(0).normalize();
    this.audio.playMagic();
    this.spawnPixelSparks(origin, 0xff8a30, 8, 5.5);
    this.spawnPixelFx('moves/fireball-throw', actor.position.clone().setY(0.16), {
      variant: 'mage-fireball-throw',
      palette: CLASS_FX_PALETTES.mageFire,
      worldHeight: 3.6,
      duration: 0.56,
      direction: dir,
      fps: 16,
      maxFrames: 14,
      startTime: 0.88,
      clipDuration: 0.85,
    });

    const projFx = this.createPixelFxProjectileMesh('fire/fireball', 'mage-fireball', 1.45, {
      palette: CLASS_FX_PALETTES.mageFire,
      fps: 16,
      maxFrames: 14,
    });
    projFx.mesh.position.copy(origin);
    this.vfxGroup.add(projFx.mesh);

    this.projectiles.push({
      actor,
      mesh: projFx.mesh,
      velocity: dir.multiplyScalar(20.0),
      life: 1.55 * actor.attackRangeMult,
      damage: Math.round(actor.atk * 2.25),
      breakDamage: 30,
      radius: 0.56,
      color: 0xff7b26,
      piercing: false,
      splashRadius: 3.1,
      hitEnemyIds: new Set<string>(),
      statusEffect: { type: 'burn', chance: 0.8, duration: 4.5, tickDamage: Math.max(18, Math.round(actor.effectiveAtk * 0.42)) },
      fxSheet: projFx.sheet,
      fxTex: projFx.tex,
      fxElapsed: 0,
      fxFps: 16,
      fxDirectional: true,
      fxImpactId: 'fire/fire-ring',
      fxImpactVariant: 'mage-fire-ring',
      fxImpactPalette: CLASS_FX_PALETTES.mageFire,
      disposableGeo: true,
    });
  }

  /** Mage Active 2: Frost Nova (radial freeze AoE around caster) */
  private executeFrostNova(actor: Player, enemies: Enemy[]): void {
    this.audio.playBreak();
    this.engine.addScreenShake(0.32, 8.5);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.04);

    const center = actor.position.clone();
    this.spawnPixelFx('ice/frost-nova', center.clone().setY(0.16), {
      variant: 'mage-frost-nova',
      palette: CLASS_FX_PALETTES.mageIce,
      worldHeight: 6.4,
      duration: 1.35,
      fps: 14,
      maxFrames: 20,
    });
    this.spawnPixelFx('ice/ice-lance', center.clone().addScaledVector(actor.facingDir, 1.1).setY(0.85), {
      variant: 'mage-ice-lance',
      palette: CLASS_FX_PALETTES.mageIce,
      worldHeight: 3.2,
      duration: 0.68,
      direction: actor.facingDir,
      usePivot: false,
      fps: 16,
      maxFrames: 14,
    });
    this.spawnRotatingMagicCircle(center.clone().setY(0.175), 9.4, this.vfx.arcaneCircle, 0x8ef7ff, 0.65);
    this.spawnPixelSparks(center.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x99f6ff, 18, 9.0);

    const radius = 4.9 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(center);
      if (dist <= radius + enemy.radius) {
        const dir = enemy.position.clone().sub(center).setY(0);
        if (dir.lengthSq() > 0.001) dir.normalize();
        else dir.copy(actor.facingDir);
        this.applyHitToEnemy(actor, enemy, Math.round(actor.atk * 2.45), 40, dir, {
          knockback: 7.0,
          heavy: true,
          isFinish: false,
          statusEffect: { type: 'freeze', chance: 0.92, duration: 4.2 },
        });
      }
    }
  }

  /** Mage Active 3 / Ultimate: Meteor Strike (colossal falling meteor AoE) */
  private executeMeteorStrike(actor: Player, targetPos: THREE.Vector3, enemies: Enemy[]): void {
    this.audio.playFinish();
    this.engine.addScreenShake(0.78, 6.2);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
    this.engine.triggerCinematicPulse(0.2);

    const impactFloor = targetPos.clone().setY(0.18);
    this.spawnRotatingMagicCircle(impactFloor, 9.8, this.vfx.breakSeal, 0x8b6bff, 0.85);
    this.spawnPixelFx('arcane/magic-circle-cast', actor.position.clone().setY(0.16), {
      variant: 'mage-ult-circle',
      palette: CLASS_FX_PALETTES.mageArcane,
      worldHeight: 4.8,
      duration: 1.15,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnPixelFx('lightning/chain-lightning', impactFloor.clone(), {
      variant: 'mage-ult-chain-lightning',
      palette: CLASS_FX_PALETTES.mageArcane,
      worldHeight: 6.6,
      duration: 1.05,
      direction: actor.facingDir,
      fps: 16,
      maxFrames: 18,
    });
    this.spawnPixelFx('arcane/arcane-beam', impactFloor.clone(), {
      variant: 'mage-ult-beam',
      palette: CLASS_FX_PALETTES.mageArcane,
      worldHeight: 5.4,
      duration: 0.95,
      direction: actor.facingDir,
      fps: 16,
      maxFrames: 16,
    });
    this.spawnPixelSparks(targetPos.clone().setY(1.2), 0x8be8ff, 22, 12.0);
    this.spawnPixelSparks(targetPos.clone().setY(1.4), 0xc880ff, 14, 9.5);

    const radius = 5.1 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(targetPos);
      if (dist <= radius + enemy.radius) {
        const dir = enemy.position.clone().sub(targetPos).setY(0);
        if (dir.lengthSq() > 0.001) dir.normalize();
        else dir.copy(actor.facingDir);
        this.applyHitToEnemy(actor, enemy, Math.round(actor.atk * 4.7), 66, dir, {
          knockback: 12.5,
          heavy: true,
          isFinish: false,
          bonusCritChance: 0.2,
          statusEffect: { type: 'stun', chance: 0.8, duration: 2.2 },
        });
      }
    }
  }

  /** Archer Active 1: Piercing Shot (high-velocity multi-enemy piercing arrow) */
  private executePiercingShot(actor: Player, origin: THREE.Vector3, direction: THREE.Vector3): void {
    const dir = direction.clone().setY(0).normalize();
    this.audio.playArrow();
    this.audio.playSwing(1);
    this.engine.addScreenShake(0.2, 10);
    this.spawnPixelFx('lightning/lightning-strike', actor.position.clone().addScaledVector(dir, 1.4).setY(0.16), {
      variant: 'archer-pierce-bolt',
      palette: CLASS_FX_PALETTES.archerWind,
      worldHeight: 3.4,
      duration: 0.44,
      fps: 18,
      maxFrames: 12,
    });

    const projFx = this.createPixelFxProjectileMesh('projectiles/energy-disc', 'archer-energy-disc', 1.2, {
      palette: CLASS_FX_PALETTES.archerWind,
      fps: 16,
      maxFrames: 12,
    });
    projFx.mesh.position.copy(origin);
    this.vfxGroup.add(projFx.mesh);

    this.projectiles.push({
      actor,
      mesh: projFx.mesh,
      velocity: dir.multiplyScalar(31.0),
      life: 1.5 * actor.attackRangeMult,
      damage: Math.round(actor.atk * 2.25),
      breakDamage: 32,
      radius: 0.5,
      color: 0x9eff6b,
      piercing: true,
      hitEnemyIds: new Set<string>(),
      statusEffect: { type: 'poison', chance: 0.65, duration: 5.2 },
      fxSheet: projFx.sheet,
      fxTex: projFx.tex,
      fxElapsed: 0,
      fxFps: 16,
      fxDirectional: true,
      fxImpactId: 'lightning/lightning-strike',
      fxImpactVariant: 'archer-pierce-impact',
      fxImpactPalette: CLASS_FX_PALETTES.archerWind,
      disposableGeo: true,
    });
  }

  /** Archer Active 2: Rain of Arrows (target-zone arrow volley + poison) */
  private executeRainOfArrows(actor: Player, targetPos: THREE.Vector3, enemies: Enemy[]): void {
    this.audio.playArrow();
    this.audio.playSwing(2);
    this.engine.addScreenShake(0.3, 9);

    const floor = targetPos.clone().setY(0.175);
    this.spawnRotatingMagicCircle(floor, 8.8, this.vfx.arcaneCircle, 0x9bff66, 0.72);
    this.spawnPixelFx('nature/leaf-storm', floor.clone(), {
      variant: 'archer-leaf-storm',
      palette: CLASS_FX_PALETTES.archerWind,
      worldHeight: 6.4,
      duration: 1.2,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnPixelFx('impacts/crit-hit', floor.clone().setY(1.2), {
      variant: 'archer-rain-crit',
      palette: CLASS_FX_PALETTES.archerGold,
      worldHeight: 4.2,
      duration: 0.62,
      usePivot: false,
      fps: 16,
      maxFrames: 14,
    });
    this.spawnPixelSparks(targetPos.clone().setY(1.0), 0x9bff66, 16, 7.5);

    const radius = 4.6 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(targetPos);
      if (dist <= radius + enemy.radius) {
        const dir = enemy.position.clone().sub(targetPos).setY(0);
        if (dir.lengthSq() > 0.001) dir.normalize();
        else dir.copy(actor.facingDir);
        this.applyHitToEnemy(actor, enemy, Math.round(actor.atk * 2.65), 38, dir, {
          knockback: 6.5,
          heavy: true,
          isFinish: false,
          statusEffect: { type: 'poison', chance: 0.9, duration: 6.0 },
        });
      }
    }
  }

  /** Archer Active 3 / Ultimate: Eagle Eye (massive long-range power arrow with +50% crit) */
  private executeEagleEye(actor: Player, origin: THREE.Vector3, direction: THREE.Vector3): void {
    const dir = direction.clone().setY(0).normalize();
    this.audio.playFinish();
    this.engine.addScreenShake(0.45, 8);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);

    this.spawnRotatingMagicCircle(actor.position.clone().setY(0.17), 4.2, this.vfx.finishSeal, 0xffe46b, 0.48);
    this.spawnPixelFx('nature/leaf-storm', actor.position.clone().setY(0.16), {
      variant: 'archer-eagle-storm',
      palette: CLASS_FX_PALETTES.archerWind,
      worldHeight: 4.2,
      duration: 0.78,
      fps: 16,
      maxFrames: 14,
    });
    this.spawnPixelFx('impacts/crit-hit', origin.clone(), {
      variant: 'archer-eagle-cast',
      palette: CLASS_FX_PALETTES.archerGold,
      worldHeight: 2.9,
      duration: 0.45,
      usePivot: false,
      fps: 16,
      maxFrames: 12,
    });

    const projFx = this.createPixelFxProjectileMesh('projectiles/energy-disc', 'archer-eagle-disc', 1.5, {
      palette: CLASS_FX_PALETTES.archerGold,
      fps: 18,
      maxFrames: 12,
    });
    projFx.mesh.position.copy(origin);
    this.vfxGroup.add(projFx.mesh);

    this.projectiles.push({
      actor,
      mesh: projFx.mesh,
      velocity: dir.multiplyScalar(37.0),
      life: 1.8 * actor.attackRangeMult,
      damage: Math.round(actor.effectiveAtk * 4.35),
      breakDamage: 60,
      radius: 0.68,
      color: 0xffe86e,
      piercing: true,
      bonusCritChance: 0.55,
      hitEnemyIds: new Set<string>(),
      fxSheet: projFx.sheet,
      fxTex: projFx.tex,
      fxElapsed: 0,
      fxFps: 18,
      fxDirectional: true,
      fxImpactId: 'impacts/crit-hit',
      fxImpactVariant: 'archer-eagle-hit',
      fxImpactPalette: CLASS_FX_PALETTES.archerGold,
      disposableGeo: true,
    });
  }

  /* ============================================================================
   * SILAT (PENDEKAR) ACTIVE SKILLS
   * ==========================================================================*/

  /** Silat Active 1: Jurus Harimau (forward lunge + rapid 3-hit escalating claw/palm combo) */
  private executeJurusHarimau(actor: Player, direction: THREE.Vector3, _enemies: Enemy[]): void {
    const dir = direction.clone().setY(0).normalize();
    const hits = [
      { delay: 0.0, mult: 0.9, breakDmg: 14, lunge: 8.0, size: 3.1, tint: 0xff9b3d, knockback: 4.5, heavy: false },
      { delay: 0.11, mult: 1.15, breakDmg: 18, lunge: 5.5, size: 3.6, tint: 0xffbf3d, knockback: 5.5, heavy: false },
      { delay: 0.22, mult: 1.75, breakDmg: 28, lunge: 6.5, size: 4.5, tint: 0xffe978, knockback: 10.5, heavy: true },
    ];

    for (let idx = 0; idx < hits.length; idx++) {
      const h = hits[idx];
      this.scheduledEffects.push({
        delay: h.delay,
        callback: (liveEnemies) => {
          if (!actor.alive) return;
          this.audio.playSwing(idx + 1);
          actor.knockback.addScaledVector(dir, h.lunge);
          const slashOrigin = actor.position.clone().addScaledVector(dir, 0.9);
          this.spawnPixelFx('melee/claw-swipe', slashOrigin.clone().setY(1.05), {
            variant: h.heavy ? 'silat-harimau-finisher' : `silat-harimau-${idx}`,
            palette: h.heavy ? CLASS_FX_PALETTES.warriorGold : CLASS_FX_PALETTES.silatTiger,
            worldHeight: h.heavy ? 3.5 : 2.6,
            duration: h.heavy ? 0.44 : 0.3,
            direction: dir,
            usePivot: false,
            fps: 18,
            maxFrames: 12,
          });
          if (h.heavy) {
            this.spawnPixelFx('impacts/blunt-hit', slashOrigin.clone().setY(0.16), {
              variant: 'silat-harimau-impact',
              palette: CLASS_FX_PALETTES.silatTiger,
              worldHeight: 2.8,
              duration: 0.42,
              direction: dir,
              fps: 16,
              maxFrames: 12,
            });
            this.engine.addScreenShake(0.28, 10);
            this.hitStopTimer = Math.max(this.hitStopTimer, 0.042);
          }

          const range = (h.heavy ? 3.5 : 3.0) * actor.attackRangeMult;
          const dmg = Math.round(actor.effectiveAtk * h.mult);
          for (const enemy of liveEnemies) {
            if (!enemy.alive) continue;
            const toEnemy = _tmpV.subVectors(enemy.position, actor.position).setY(0);
            const dist = toEnemy.length();
            if (dist <= range + enemy.radius) {
              const dot = dist > 0.01 ? toEnemy.normalize().dot(dir) : 1;
              if (dot > -0.2 || dist < 1.5 + enemy.radius) {
                this.applyHitToEnemy(actor, enemy, dmg, h.breakDmg, dir, {
                  knockback: h.knockback,
                  heavy: h.heavy,
                  isFinish: false,
                  bonusCritChance: h.heavy ? 0.2 : 0.05,
                });
              }
            }
          }
        },
      });
    }
  }

  /** Silat Active 2: Tendangan Sapuan (360° low sweeping kick AoE + Stun 1.5s + dust/wind ring) */
  private executeTendanganSapuan(actor: Player, enemies: Enemy[]): void {
    this.audio.playSwing(2);
    this.audio.playHit(true);
    this.engine.addScreenShake(0.32, 9.0);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.04);

    const center = actor.position.clone();
    this.spawnPixelFx('moves/dash-strike', center.clone().setY(0.16), {
      variant: 'silat-sapuan-dash',
      palette: CLASS_FX_PALETTES.silatWindDust,
      worldHeight: 4.1,
      duration: 0.62,
      direction: actor.facingDir,
      fps: 16,
      maxFrames: 14,
      startTime: 0.14,
      clipDuration: 0.72,
    });
    this.spawnPixelFx('impacts/ground-slam', center.clone().setY(0.16), {
      variant: 'silat-sapuan-slam',
      palette: CLASS_FX_PALETTES.silatWindDust,
      worldHeight: 4.0,
      duration: 0.68,
      fps: 14,
      maxFrames: 16,
    });
    this.spawnWindRingVFX(center.clone().setY(0.24), 4.6, 0xffe49e, 0.48);
    this.spawnPixelSparks(center.clone().add(new THREE.Vector3(0, 0.55, 0)), 0xffc864, 12, 7.8);

    const radius = 4.3 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(center);
      if (dist <= radius + enemy.radius) {
        const push = enemy.position.clone().sub(center).setY(0);
        if (push.lengthSq() > 0.001) push.normalize();
        else push.copy(actor.facingDir);
        this.applyHitToEnemy(actor, enemy, Math.round(actor.effectiveAtk * 2.55), 42, push, {
          knockback: 7.2,
          heavy: true,
          isFinish: false,
          statusEffect: { type: 'stun', chance: 1.0, duration: 1.5 },
        });
      }
    }
  }

  /** Silat Active 3 / Ultimate: Pukulan Tenaga Dalam (brief palm charge -> piercing energy beam) */
  private executePukulanTenagaDalam(actor: Player, direction: THREE.Vector3): void {
    const dir = direction.clone().setY(0).normalize();
    this.audio.playMagic();
    // Brief radiant cyan-gold inner energy orb charge
    this.spawnPixelFx('arcane/arcane-orb', actor.position.clone().add(new THREE.Vector3(0, 1.05, 0)), {
      variant: 'silat-tenaga-orb',
      palette: CLASS_FX_PALETTES.silatTenaga,
      worldHeight: 2.6,
      duration: 0.44,
      usePivot: false,
      fps: 16,
      maxFrames: 12,
    });
    this.spawnRotatingMagicCircle(actor.position.clone().setY(0.175), 4.2, this.vfx.finishSeal, 0x78f0ff, 0.36);

    this.scheduledEffects.push({
      delay: 0.2,
      callback: (liveEnemies) => {
        if (!actor.alive) return;
        this.audio.playFinish();
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
        this.engine.addScreenShake(0.72, 6.8);
        this.engine.triggerCinematicPulse(0.18);

        const beamOrigin = actor.position.clone().add(new THREE.Vector3(0, 1.05, 0));
        const beamLength = 12.0 * actor.attackRangeMult;
        const beamHalfWidth = 1.65;
        this.spawnTenagaDalamBeamVFX(beamOrigin, dir, beamLength);
        this.spawnPixelFx('scifi/emp-blast', actor.position.clone().addScaledVector(dir, 1.6).setY(0.16), {
          variant: 'silat-tenaga-emp',
          palette: CLASS_FX_PALETTES.silatTenaga,
          worldHeight: 5.4,
          duration: 0.78,
          fps: 16,
          maxFrames: 16,
        });
        this.spawnPixelFx('arcane/arcane-beam', actor.position.clone().addScaledVector(dir, 1.0).setY(0.16), {
          variant: 'silat-tenaga-beam',
          palette: CLASS_FX_PALETTES.silatTenaga,
          worldHeight: 4.0,
          duration: 0.65,
          direction: dir,
          fps: 16,
          maxFrames: 14,
        });

        for (const enemy of liveEnemies) {
          if (!enemy.alive) continue;
          const rel = _tmpV.subVectors(enemy.position, actor.position).setY(0);
          const forwardProj = rel.dot(dir);
          if (forwardProj < -0.5 || forwardProj > beamLength + enemy.radius) continue;
          const perpDistSq = rel.lengthSq() - forwardProj * forwardProj;
          const maxW = beamHalfWidth + enemy.radius;
          if (perpDistSq <= maxW * maxW) {
            this.applyHitToEnemy(actor, enemy, Math.round(actor.effectiveAtk * 4.75), 68, dir, {
              knockback: 15.0,
              heavy: true,
              isFinish: false,
              bonusCritChance: 0.25,
            });
          }
        }
      },
    });
  }

  /* ============================================================================
   * SUPPORT (CLERIC) ACTIVE SKILLS
   * ==========================================================================*/

  /** Support Active 1: Holy Smite (crisp golden pillar of light onto nearest enemy in range) */
  private executeHolySmite(actor: Player, targetPos: THREE.Vector3, enemies: Enemy[]): void {
    // Pick nearest living enemy within range (12.5 units) or fall back to targetPos
    let chosenEnemy: Enemy | null = null;
    let bestDist = 12.5 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const d = actor.position.distanceTo(enemy.position);
      if (d <= bestDist + enemy.radius) {
        bestDist = d;
        chosenEnemy = enemy;
      }
    }

    const smitePos = chosenEnemy ? chosenEnemy.position.clone() : targetPos.clone();
    this.audio.playMagic();
    this.audio.playHit(true);
    this.engine.addScreenShake(0.24, 9.5);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.032);

    this.spawnPixelFx('moves/holy-smite', smitePos.clone().setY(0.15), {
      variant: 'support-holy-smite',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 6.4,
      duration: 1.05,
      usePivot: false,
      fps: 16,
      maxFrames: 18,
      startTime: 0.36,
      clipDuration: 1.15,
    });
    this.spawnPixelFx('holy/smite', smitePos.clone().setY(0.15), {
      variant: 'support-smite',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 6.2,
      duration: 0.95,
      fps: 16,
      maxFrames: 18,
    });
    this.spawnRotatingMagicCircle(smitePos.clone().setY(0.175), 4.0, this.vfx.finishSeal, 0xffe97a, 0.48);
    this.spawnPixelSparks(smitePos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfff3ad, 12, 8.0);

    const splashRadius = 2.0 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const d = enemy.position.distanceTo(smitePos);
      if (enemy === chosenEnemy || d <= splashRadius + enemy.radius) {
        const isPrimary = enemy === chosenEnemy || d <= 1.25 + enemy.radius;
        const push = enemy.position.clone().sub(smitePos).setY(0);
        if (push.lengthSq() > 0.001) push.normalize();
        else push.copy(actor.facingDir);
        this.applyHitToEnemy(
          actor,
          enemy,
          Math.round(actor.effectiveAtk * (isPrimary ? 2.35 : 1.55)),
          isPrimary ? 34 : 20,
          push,
          {
            knockback: isPrimary ? 6.0 : 4.0,
            heavy: isPrimary,
            isFinish: false,
          },
        );
      }
    }
  }

  /** Support Active 2: Sacred Heal (golden magic circle restoring % Max HP to self & future nearby allies) */
  private executeSacredHeal(actor: Player, allies: Player[]): void {
    const center = actor.position.clone();
    const healRadius = 6.0;
    const healMult = 0.42 * (1 + actor.healingPowerPct);

    this.audio.playPotion(false);
    this.audio.playLevelUp();
    this.spawnPixelFx('holy/heal-aoe', center.clone().setY(0.16), {
      variant: 'support-heal-ring',
      palette: CLASS_FX_PALETTES.supportHeal,
      worldHeight: 5.4,
      duration: 1.3,
      fps: 14,
      maxFrames: 20,
    });
    this.spawnPixelFx('holy/heal', center.clone().setY(0.16), {
      variant: 'support-heal-self',
      palette: CLASS_FX_PALETTES.supportHeal,
      worldHeight: 3.6,
      duration: 1.15,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnRotatingMagicCircle(center.clone().setY(0.175), 7.6, this.vfx.finishSeal, 0xffe97a, 0.92);

    // Structured for multiplayer expansion: heals caster and any allied players inside healRadius
    for (const ally of allies) {
      if (!ally.alive) continue;
      if (ally !== actor && ally.position.distanceTo(center) > healRadius) continue;
      const rawHeal = Math.max(25, Math.round(ally.maxHp * healMult));
      const before = ally.hp;
      ally.hp = Math.min(ally.maxHp, ally.hp + rawHeal);
      const actualHeal = Math.max(1, Math.round(ally.hp - before));
      this.callbacks.onFloatingText({
        worldPos: ally.position.clone().add(new THREE.Vector3(0, ally.height + 0.38, 0)),
        text: actualHeal > 0 ? `+${rawHeal} HP` : 'FULL HP!',
        style: 'heal-hp',
      });
    }
  }

  /** Support Active 3 / Ultimate: Divine Sanctuary (8s radiant dome: Holy Shield, +20% ATK/DEF, holy DoT ticks) */
  private executeDivineSanctuary(actor: Player): void {
    const duration = 8.0;
    const radius = 5.4;
    const center = actor.position.clone();

    this.audio.playFinish();
    this.audio.playLevelUp();
    this.engine.addScreenShake(0.36, 8.0);
    this.engine.triggerCinematicPulse(0.16);

    const shieldVal = Math.round(actor.maxHp * 0.38 * (1 + actor.healingPowerPct));
    actor.grantHolyShield(shieldVal, duration);
    actor.sanctuaryBuffTimer = Math.max(actor.sanctuaryBuffTimer, duration);

    this.callbacks.onFloatingText({
      worldPos: actor.position.clone().add(new THREE.Vector3(0, actor.height + 0.5, 0)),
      text: `HOLY SHIELD +${shieldVal}`,
      style: 'heal-hp',
    });

    // Build 3D translucent golden Sanctuary Dome + rotating floor seal
    const group = new THREE.Group();
    group.position.set(center.x, 0.14, center.z);

    const domeGeo = new THREE.SphereGeometry(radius, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xffe478,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    group.add(domeMesh);

    const rimGeo = new THREE.RingGeometry(radius - 0.18, radius + 0.08, 36);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xfff0a3,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = -Math.PI / 2;
    rimMesh.position.y = 0.05;
    group.add(rimMesh);

    const ringGeo = new THREE.PlaneGeometry(radius * 2.0, radius * 2.0);
    const ringMat = new THREE.MeshBasicMaterial({
      map: this.vfx.finishSeal,
      color: 0xffe97a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.04;
    group.add(ringMesh);

    this.vfxGroup.add(group);
    this.spawnPixelFx('holy/divine-shield', center.clone().setY(0.16), {
      variant: 'support-shield-bubble',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 3.8,
      duration: 1.65,
      fps: 12,
      maxFrames: 16,
    });
    this.spawnPixelFx('holy/halo', center.clone().setY(0.25), {
      variant: 'support-sanctuary-halo',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 4.4,
      duration: 1.55,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnPixelFx('holy/feather-burst', center.clone().setY(1.45), {
      variant: 'support-sanctuary-feathers',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 5.2,
      duration: 1.45,
      usePivot: false,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnPixelSparks(center.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffe97a, 18, 9.0);

    this.sanctuaryZones.push({
      caster: actor,
      center,
      radius,
      remaining: duration,
      maxDuration: duration,
      tickTimer: 0.4,
      group,
      domeMat,
      ringMesh,
    });
  }

  /* ============================================================================
   * ASSASSIN (ROGUE) ACTIVE SKILLS
   * ==========================================================================*/

  /** Assassin Active 1: Shadow Step (instant smoke-blink behind nearest enemy + guaranteed Crit slash) */
  private executeShadowStep(
    actor: Player,
    direction: THREE.Vector3,
    enemies: Enemy[],
    world?: WorldManager,
  ): void {
    const startPos = actor.position.clone();
    this.audio.playDash();
    this.spawnPixelFx('arcane/blink-out', startPos.clone().setY(0.14), {
      variant: 'assassin-blink-out',
      palette: CLASS_FX_PALETTES.assassinShadow,
      worldHeight: 3.1,
      duration: 0.45,
      fps: 16,
      maxFrames: 14,
    });

    // Find nearest living enemy within blink range
    let target: Enemy | null = null;
    let bestDist = 11.0 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const d = actor.position.distanceTo(enemy.position);
      if (d <= bestDist + enemy.radius) {
        bestDist = d;
        target = enemy;
      }
    }

    let slashDir = direction.clone().setY(0).normalize();
    if (target) {
      // Teleport cleanly behind the target's facing direction
      const enemyForward = target.facingDir.clone().setY(0);
      if (enemyForward.lengthSq() < 0.001) {
        enemyForward.subVectors(actor.position, target.position).setY(0);
      }
      enemyForward.normalize();
      const standDist = target.radius + actor.radius + 0.55;
      actor.position.copy(target.position).addScaledVector(enemyForward, -standDist);
      actor.position.y = 0.09;
      world?.resolveCollision(actor.position, actor.radius);

      slashDir.subVectors(target.position, actor.position).setY(0);
      if (slashDir.lengthSq() > 0.001) slashDir.normalize();
      else slashDir.copy(enemyForward);
      actor.setFacingDirection(slashDir, this.engine.camera);
    } else {
      actor.position.addScaledVector(slashDir, 4.4);
      actor.position.y = 0.09;
      world?.resolveCollision(actor.position, actor.radius);
    }

    actor.invulnTimer = Math.max(actor.invulnTimer, 0.32);
    this.audio.playSwing(2);
    this.engine.addScreenShake(0.28, 10.5);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.042);

    const strikeCenter = target
      ? target.position.clone().add(new THREE.Vector3(0, 1.05, 0))
      : actor.position.clone().add(new THREE.Vector3(0, 1.05, 0));

    this.spawnPixelFx('arcane/blink-in', actor.position.clone().setY(0.14), {
      variant: 'assassin-blink-in',
      palette: CLASS_FX_PALETTES.assassinShadow,
      worldHeight: 3.1,
      duration: 0.45,
      fps: 16,
      maxFrames: 14,
    });
    this.spawnPixelFx('melee/double-slash', strikeCenter.clone().setY(0.16), {
      variant: 'assassin-backstab',
      palette: CLASS_FX_PALETTES.assassinShadow,
      worldHeight: 3.6,
      duration: 0.42,
      direction: slashDir,
      fps: 18,
      maxFrames: 14,
    });
    this.spawnPixelFx('impacts/crit-hit', strikeCenter.clone(), {
      variant: 'assassin-backstab-crit',
      palette: CLASS_FX_PALETTES.assassinShadow,
      worldHeight: 3.0,
      duration: 0.42,
      usePivot: false,
      fps: 18,
      maxFrames: 12,
    });

    const range = 3.0 * actor.attackRangeMult;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      if (enemy === target || enemy.position.distanceTo(actor.position) <= range + enemy.radius) {
        this.applyHitToEnemy(actor, enemy, Math.round(actor.effectiveAtk * 2.2), 34, slashDir, {
          knockback: 5.5,
          heavy: true,
          isFinish: false,
          guaranteedCrit: true,
        });
      }
    }
  }

  /** Assassin Active 2: Venom Fan (forward fan of 5 poisoned daggers + 5s Poison/Bleed DoT) */
  private executeVenomFan(actor: Player, origin: THREE.Vector3, direction: THREE.Vector3): void {
    const baseDir = direction.clone().setY(0).normalize();
    this.audio.playArrow();
    this.audio.playSwing(1);
    this.engine.addScreenShake(0.2, 10.5);
    this.spawnPixelFx('melee/dagger-flurry', actor.position.clone().addScaledVector(baseDir, 0.9).setY(0.16), {
      variant: 'assassin-venom-cast',
      palette: CLASS_FX_PALETTES.assassinVenom,
      worldHeight: 3.0,
      duration: 0.42,
      direction: baseDir,
      fps: 18,
      maxFrames: 12,
    });
    this.spawnPixelFx('nature/poison-cloud', actor.position.clone().addScaledVector(baseDir, 2.2).setY(0.16), {
      variant: 'assassin-venom-cloud',
      palette: CLASS_FX_PALETTES.assassinVenom,
      worldHeight: 3.6,
      duration: 0.92,
      fps: 14,
      maxFrames: 16,
    });

    const angles = [-0.46, -0.23, 0, 0.23, 0.46];
    const poisonTickDmg = Math.max(22, Math.round(actor.effectiveAtk * 0.52));

    for (const ang of angles) {
      const dir = baseDir.clone().applyAxisAngle(_upAxis, ang).normalize();
      const projFx = this.createPixelFxProjectileMesh('projectiles/arrow', 'assassin-venom-dagger', 0.72, {
        palette: ang === 0 ? CLASS_FX_PALETTES.assassinShadow : CLASS_FX_PALETTES.assassinVenom,
        fps: 16,
        maxFrames: 10,
      });
      projFx.mesh.position.copy(origin);
      this.vfxGroup.add(projFx.mesh);

      this.projectiles.push({
        actor,
        mesh: projFx.mesh,
        velocity: dir.multiplyScalar(25.0),
        life: 0.65 * actor.attackRangeMult,
        damage: Math.round(actor.effectiveAtk * 1.45),
        breakDamage: 14,
        radius: 0.44,
        color: 0x8dff72,
        piercing: true,
        hitEnemyIds: new Set<string>(),
        statusEffect: { type: 'poison', chance: 1.0, duration: 5.0, tickDamage: poisonTickDmg },
        fxSheet: projFx.sheet,
        fxTex: projFx.tex,
        fxElapsed: 0,
        fxFps: 16,
        fxDirectional: true,
        fxImpactId: 'nature/acid-splash',
        fxImpactVariant: 'venom-impact',
        fxImpactPalette: CLASS_FX_PALETTES.assassinVenom,
        disposableGeo: true,
      });
    }
  }

  /** Assassin Active 3 / Ultimate: Phantom Execution (vanishes into shadow silhouettes + rapid multi-hit execute) */
  private executePhantomExecution(actor: Player, _enemies: Enemy[]): void {
    actor.invulnTimer = Math.max(actor.invulnTimer, 0.72);
    actor.phantomVanishTimer = 0.65;
    this.audio.playFinish();
    this.engine.triggerCinematicPulse(0.2);
    this.spawnPixelFx('shadow/eclipse', actor.position.clone().setY(0.16), {
      variant: 'assassin-exec-eclipse',
      palette: CLASS_FX_PALETTES.assassinCrimson,
      worldHeight: 5.6,
      duration: 1.15,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnPixelFx('arcane/blink-out', actor.position.clone().setY(0.14), {
      variant: 'assassin-blink-out',
      palette: CLASS_FX_PALETTES.assassinShadow,
      worldHeight: 3.4,
      duration: 0.5,
      fps: 16,
      maxFrames: 14,
    });

    const slashes = 5;
    const radius = 6.2 * actor.attackRangeMult;

    for (let s = 0; s < slashes; s++) {
      const isLast = s === slashes - 1;
      this.scheduledEffects.push({
        delay: s * 0.11,
        callback: (liveEnemies) => {
          if (!actor.alive) return;
          this.audio.playSwing(isLast ? 2 : s % 2);
          this.engine.addScreenShake(isLast ? 0.58 : 0.22, isLast ? 7.5 : 11);
          if (isLast) {
            this.hitStopTimer = Math.max(this.hitStopTimer, 0.055);
          }

          const center = actor.position.clone();
          const randAngle = (s / slashes) * Math.PI * 2 + 0.35;
          const dashDir = new THREE.Vector3(Math.cos(randAngle), 0, Math.sin(randAngle));
          this.spawnPixelFx(
            isLast ? 'melee/scythe-reap' : 'melee/dagger-flurry',
            center.clone().setY(0.16),
            {
              variant: isLast ? 'assassin-exec-reap' : 'assassin-exec-flurry',
              palette: CLASS_FX_PALETTES.assassinCrimson,
              worldHeight: isLast ? 5.0 : 3.6,
              duration: isLast ? 0.68 : 0.36,
              direction: dashDir,
              fps: 18,
              maxFrames: 14,
            },
          );
          if (isLast) {
            this.spawnPixelFx('shadow/dark-explosion', center.clone().setY(0.16), {
              variant: 'assassin-exec-blast',
              palette: CLASS_FX_PALETTES.assassinCrimson,
              worldHeight: 6.4,
              duration: 0.95,
              fps: 14,
              maxFrames: 18,
            });
          }
          this.spawnShadowSilhouetteVFX(
            center.clone().addScaledVector(dashDir, 1.8),
            isLast ? 0xc77dff : 0x5c2be0,
          );

          for (const enemy of liveEnemies) {
            if (!enemy.alive) continue;
            if (enemy.position.distanceTo(center) <= radius + enemy.radius) {
              const hitDir = enemy.position.clone().sub(center).setY(0);
              if (hitDir.lengthSq() > 0.001) hitDir.normalize();
              else hitDir.copy(dashDir);

              this.spawnPixelFx('melee/double-slash', enemy.position.clone().setY(0.16), {
                variant: 'assassin-exec-hit',
                palette: CLASS_FX_PALETTES.assassinShadow,
                worldHeight: isLast ? 3.5 : 2.5,
                duration: 0.32,
                direction: hitDir,
                fps: 18,
                maxFrames: 12,
              });

              this.applyHitToEnemy(
                actor,
                enemy,
                Math.round(actor.effectiveAtk * (isLast ? 1.55 : 0.85)),
                isLast ? 26 : 10,
                hitDir,
                {
                  knockback: isLast ? 9.5 : 2.5,
                  heavy: isLast,
                  isFinish: false,
                  bonusCritChance: isLast ? 0.45 : 0.2,
                  executeThreshold: 0.4,
                  executeBonusMult: 1.5,
                },
              );
            }
          }
        },
      });
    }
  }

  /** Dramatic FINISH! execution against a BREAK! enemy */
  private executeFinishAttack(actor: Player, target: Enemy, enemies: Enemy[]): void {
    const toTarget = _tmpV.subVectors(target.position, actor.position).setY(0);
    const dist = toTarget.length();
    if (dist > 0.1) {
      toTarget.normalize();
      actor.setFacingDirection(toTarget, this.engine.camera);
      if (actor.isMeleeRole) {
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
    this.spawnPixelFx('holy/holy-pillar', target.position.clone().setY(0.16), {
      variant: 'finish-pillar',
      palette: CLASS_FX_PALETTES.warriorGold,
      worldHeight: 8.0,
      duration: 1.05,
      fps: 16,
      maxFrames: 18,
    });
    this.spawnPixelFx('impacts/crit-hit', impactCenter.clone(), {
      variant: 'finish-crit',
      palette: CLASS_FX_PALETTES.warriorGold,
      worldHeight: 4.8,
      duration: 0.55,
      usePivot: false,
      fps: 18,
      maxFrames: 14,
    });
    this.spawnPixelSparks(impactCenter, 0xffe26b, 20, 11.5);

    this.applyHitToEnemy(actor, target, Math.round(actor.effectiveAtk * 7.8), 0, actor.facingDir, {
      knockback: 14,
      heavy: true,
      isFinish: true,
    });

    for (const enemy of enemies) {
      if (!enemy.alive || enemy === target) continue;
      const d = enemy.position.distanceTo(target.position);
      if (d <= 4.8) {
        const dir = enemy.position.clone().sub(target.position).normalize();
        this.applyHitToEnemy(actor, enemy, Math.round(actor.effectiveAtk * 3.6), 42, dir, {
          knockback: 11,
          heavy: true,
          isFinish: true,
        });
      }
    }
  }

  handleEnemyAttack(evt: EnemyAttackEvent, player: Player): void {
    const isBoss = evt.attacker.isBoss;

    // 1. Ranged enemy projectiles (Goblin Archer, Venom Spider, Flame Cultist, Storm Wraith, Guardian Volley)
    if (evt.type === 'enemy-projectile') {
      const kind: EnemyProjectileKind = evt.projectileKind ?? 'arrow';
      const baseDir = (evt.direction ?? evt.attacker.facingDir).clone().setY(0).normalize();
      if (kind === 'arrow') this.audio.playArrow();
      else this.audio.playMagic();

      const angles = isBoss ? [-0.28, 0, 0.28] : [0];
      const speed =
        kind === 'arrow'
          ? 16.5
          : kind === 'lightning'
            ? 19.5
            : kind === 'fireball'
              ? 14.5
              : 13.8;
      const color =
        kind === 'arrow'
          ? 0xf0c96b
          : kind === 'poison'
            ? 0x6bff5c
            : kind === 'fireball'
              ? 0xff6a24
              : 0x5eeeff;

      for (const ang of angles) {
        const dir = baseDir.clone().applyAxisAngle(_upAxis, ang).normalize();
        const fxSpec: { id: PixelFxId; variant: string; h: number; palette?: readonly string[]; directional: boolean } =
          kind === 'arrow'
            ? { id: 'projectiles/arrow', variant: 'enemy-arrow', h: 0.72, palette: CLASS_FX_PALETTES.archerGold, directional: true }
            : kind === 'fireball'
              ? { id: 'fire/fireball', variant: 'enemy-fireball', h: isBoss ? 1.65 : 1.35, palette: CLASS_FX_PALETTES.crimsonFire, directional: true }
              : kind === 'lightning'
                ? { id: 'lightning/ball-lightning', variant: 'enemy-lightning', h: isBoss ? 1.65 : 1.3, palette: CLASS_FX_PALETTES.mageArcane, directional: false }
                : { id: 'arcane/arcane-orb', variant: 'enemy-poison', h: 1.25, palette: CLASS_FX_PALETTES.assassinVenom, directional: false };
        const projFx = this.createPixelFxProjectileMesh(fxSpec.id, fxSpec.variant, fxSpec.h, {
          palette: fxSpec.palette,
          fps: 14,
          maxFrames: 12,
        });
        projFx.mesh.position.copy(evt.origin);
        this.vfxGroup.add(projFx.mesh);

        this.enemyProjectiles.push({
          attacker: evt.attacker,
          kind,
          mesh: projFx.mesh,
          velocity: dir.multiplyScalar(speed),
          life: isBoss ? 1.6 : 1.35,
          damage: evt.damage,
          radius: kind === 'fireball' ? 0.54 : 0.44,
          color,
          knockback: evt.knockback,
          fxSheet: projFx.sheet,
          fxTex: projFx.tex,
          fxElapsed: 0,
          fxFps: 14,
          fxDirectional: fxSpec.directional,
          disposableGeo: true,
        });
      }
      this.spawnPixelSparks(evt.origin, color, isBoss ? 10 : 5, 4.5);
      return;
    }

    // 2. Specialized melee / AoE VFX per archetype
    if (evt.type === 'boss-slam') {
      this.audio.playHit(true);
      this.engine.addScreenShake(0.48, 7.5);
      this.spawnPixelFx('impacts/ground-slam', evt.origin.clone().setY(0.16), {
        variant: 'boss-slam',
        palette: CLASS_FX_PALETTES.crimsonFire,
        worldHeight: 6.2,
        duration: 1.05,
        fps: 14,
        maxFrames: 18,
      });
      this.spawnPixelFx('fire/fire-ring', evt.origin.clone().setY(0.16), {
        variant: 'boss-fire-ring',
        palette: CLASS_FX_PALETTES.crimsonFire,
        worldHeight: 5.4,
        duration: 0.95,
        fps: 14,
        maxFrames: 16,
      });
      this.spawnRotatingMagicCircle(evt.origin.clone().setY(0.17), evt.radius * 2.0, this.vfx.breakSeal, 0xff4d3b, 0.44);
    } else if (evt.type === 'boss-warcry') {
      this.audio.playBreak();
      this.engine.addScreenShake(0.42, 8.0);
      this.spawnPixelFx('fire/fire-ring', evt.origin.clone().setY(0.16), {
        variant: 'boss-warcry-ring',
        palette: CLASS_FX_PALETTES.crimsonFire,
        worldHeight: 5.8,
        duration: 0.95,
        fps: 14,
        maxFrames: 16,
      });
      this.spawnRotatingMagicCircle(evt.origin.clone().setY(0.18), evt.radius * 2.0, this.vfx.finishSeal, 0xff3b4e, 0.65);
      this.callbacks.onFloatingText({
        worldPos: evt.attacker.position.clone().add(new THREE.Vector3(0, evt.attacker.height + 0.4, 0)),
        text: 'WAR CRY! +ATK',
        style: 'status',
      });
    } else if (evt.type === 'guardian-storm') {
      this.audio.playFinish();
      this.engine.addScreenShake(0.58, 7.0);
      this.spawnPixelFx('lightning/lightning-strike', evt.origin.clone().setY(0.16), {
        variant: 'guardian-lightning',
        palette: CLASS_FX_PALETTES.mageArcane,
        worldHeight: 8.0,
        duration: 1.15,
        fps: 14,
        maxFrames: 18,
      });
      this.spawnRotatingMagicCircle(evt.origin.clone().setY(0.17), evt.radius * 2.0, this.vfx.arcaneCircle, 0x5eeeff, 0.68);
      if (evt.outerRadius) {
        this.spawnRotatingMagicCircle(evt.origin.clone().setY(0.18), evt.outerRadius * 2.0, this.vfx.finishSeal, 0xb47aff, 0.72);
      }
      this.spawnPixelSparks(evt.origin.clone().add(new THREE.Vector3(0, 1.4, 0)), 0x62f2ff, 18, 10.5);
    } else if (evt.type === 'tank-slam') {
      const isGolem = evt.attacker.archetypeId === 'crystal_golem';
      this.audio.playHit(true);
      this.engine.addScreenShake(isGolem ? 0.42 : 0.32, 8.5);
      const tint = isGolem ? 0x9b72ff : 0x56e078;
      this.spawnPixelFx('impacts/ground-slam', evt.origin.clone().setY(0.16), {
        variant: isGolem ? 'golem-slam' : 'treant-slam',
        palette: isGolem ? CLASS_FX_PALETTES.assassinShadow : CLASS_FX_PALETTES.archerWind,
        worldHeight: 4.5,
        duration: 0.85,
        fps: 14,
        maxFrames: 16,
      });
      this.spawnRotatingMagicCircle(evt.origin.clone().setY(0.17), evt.radius * 2.0, this.vfx.breakSeal, tint, 0.45);
    } else if (evt.type === 'charger-dash' || evt.type === 'boss-charge') {
      this.audio.playHit(isBoss);
      this.spawnPixelFx('spawn/poof', evt.origin.clone().setY(0.16), {
        variant: 'dust',
        palette: CLASS_FX_PALETTES.dustNeutral,
        worldHeight: 2.2,
        duration: 0.45,
        fps: 14,
        maxFrames: 12,
      });
    } else {
      this.audio.playSwing(0);
    }

    if (!player.alive || player.invulnTimer > 0) return;
    const dist = player.position.distanceTo(evt.origin);

    // Ancient Highland Guardian hits inside inner ring OR outer crystal shockwave band!
    const inHitZone =
      evt.type === 'guardian-storm' && evt.outerRadius
        ? dist <= evt.radius + player.radius ||
          (dist >= 5.2 - player.radius && dist <= evt.outerRadius + player.radius)
        : dist <= evt.radius + player.radius;

    if (inHitZone) {
      this.applyDamageToPlayer(player, evt.origin, evt.damage, evt.knockback, isBoss, undefined, evt.attacker);
    }
  }

  private applyDamageToPlayer(
    player: Player,
    origin: THREE.Vector3,
    rawDamage: number,
    knockback: number,
    isBoss: boolean,
    statusEffect?: { type: StatusType; duration: number; tickDamage?: number },
    attacker?: Enemy,
  ): void {
    if (!player.alive || player.invulnTimer > 0) return;

    // 1. Evasion / Dodge check (Silat innate + Langkah Kilat passive)
    if (player.dodgeChance > 0 && Math.random() < player.dodgeChance) {
      player.invulnTimer = 0.3;
      this.audio.playDash();
      this.spawnPixelFx('impacts/parry', player.position.clone().setY(1.05), {
        variant: 'dodge-parry',
        palette: CLASS_FX_PALETTES.silatTenaga,
        worldHeight: 2.3,
        duration: 0.38,
        usePivot: false,
        fps: 18,
        maxFrames: 12,
      });
      this.callbacks.onFloatingText({
        worldPos: player.position.clone().add(new THREE.Vector3(0, player.height + 0.2, 0)),
        text: 'DODGE!',
        style: 'status',
      });
      return;
    }

    const mitigatedDamage = applyDefenseMitigation(rawDamage, player.effectiveDef);
    player.markInCombat();
    player.invulnTimer = 0.55;

    // 2. Holy Shield absorption (Support Divine Sanctuary & Guardian Grace)
    let remainingDamage = mitigatedDamage;
    if (player.holyShieldAmount > 0 && player.holyShieldTimer > 0) {
      const absorbed = Math.min(player.holyShieldAmount, remainingDamage);
      player.holyShieldAmount -= absorbed;
      remainingDamage -= absorbed;
      if (player.holyShieldAmount <= 0) {
        player.holyShieldTimer = 0;
      }
      this.spawnPixelFx('impacts/shield-block', player.position.clone().setY(0.16), {
        variant: 'holy-shield-block',
        palette: CLASS_FX_PALETTES.supportHoly,
        worldHeight: 2.6,
        duration: 0.42,
        fps: 16,
        maxFrames: 12,
      });
      if (remainingDamage <= 0) {
        player.notifyAttackedBy(attacker);
        this.audio.playSwitch();
        this.callbacks.onFloatingText({
          worldPos: player.position.clone().add(new THREE.Vector3(0, player.height * 0.95, 0)),
          text: `SHIELD (${absorbed})`,
          style: 'heal-hp',
        });
        return;
      }
    }

    player.takeDamage(remainingDamage, attacker);
    player.sprite.triggerHitFlash(0.16);
    player.triggerHurtRecoil(0.24);

    const pushDir = player.position.clone().sub(origin).setY(0);
    if (pushDir.lengthSq() > 0.001) pushDir.normalize();
    else pushDir.set(0, 0, 1);
    player.applyKnockback(pushDir, knockback);

    this.audio.playHit(isBoss);
    this.spawnPixelSparks(player.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xff4d5a, 9, 5.5);
    this.engine.addScreenShake(isBoss ? 0.35 : 0.18, 10);

    this.callbacks.onFloatingText({
      worldPos: player.position.clone().add(new THREE.Vector3(0, player.height * 0.9, 0)),
      text: `-${remainingDamage}`,
      style: 'enemy-hit',
    });

    if (statusEffect && player.hp > 0) {
      const applied = player.status.apply(statusEffect.type, statusEffect.duration, statusEffect.tickDamage);
      if (applied) {
        this.callbacks.onFloatingText({
          worldPos: player.position.clone().add(new THREE.Vector3(0, player.height + 0.35, 0)),
          text: statusEffect.type === 'poison' ? 'POISONED!' : 'STUNNED!',
          style: 'poison',
        });
      }
    }

    // 3. Support Passive 2: Guardian Grace auto-triggers 4s Holy Shield below 30% HP (30s CD)
    if (
      player.hp > 0 &&
      player.hasGuardianGrace &&
      player.guardianGraceCooldown <= 0 &&
      player.hp / Math.max(1, player.maxHp) < 0.3
    ) {
      player.guardianGraceCooldown = 30.0;
      const graceShield = Math.round(player.maxHp * 0.32 * (1 + player.healingPowerPct));
      player.grantHolyShield(graceShield, 4.0);
      this.audio.playLevelUp();
      this.spawnPixelFx('holy/divine-shield', player.position.clone().setY(0.16), {
        variant: 'support-shield-bubble',
        palette: CLASS_FX_PALETTES.supportHoly,
        worldHeight: 3.1,
        duration: 1.25,
        fps: 12,
        maxFrames: 16,
      });
      this.spawnRotatingMagicCircle(player.position.clone().setY(0.18), 4.6, this.vfx.finishSeal, 0xffe97a, 0.72);
      this.callbacks.onFloatingText({
        worldPos: player.position.clone().add(new THREE.Vector3(0, player.height + 0.5, 0)),
        text: 'GUARDIAN GRACE!',
        style: 'heal-hp',
      });
    }

    if (player.hp <= 0) {
      player.markDefeated();
    }
  }

  private applyHitToEnemy(
    actor: Player,
    enemy: Enemy,
    baseDamage: number,
    breakDamage: number,
    hitDir: THREE.Vector3,
    opts: {
      knockback: number;
      heavy: boolean;
      isFinish: boolean;
      bonusCritChance?: number;
      guaranteedCrit?: boolean;
      bonusCritDamage?: number;
      executeThreshold?: number;
      executeBonusMult?: number;
      statusEffect?: { type: StatusType; chance: number; duration: number; tickDamage?: number };
    },
  ): void {
    const wasBroken = enemy.isBroken;
    const wasAsleep = enemy.status.has('sleep');
    const postDashBonus = actor.postDashEmpowered ? actor.postDashCritDmgBonus : 0;
    if (actor.postDashEmpowered) {
      actor.postDashEmpowered = false;
      actor.postDashEmpowerTimer = 0;
    }

    const critChance = 0.14 + actor.critRateBonus + (opts.bonusCritChance ?? 0) + (postDashBonus > 0 ? 0.2 : 0);
    const isCrit = Boolean(opts.guaranteedCrit) || Math.random() < critChance || opts.isFinish || wasAsleep;
    const critMult = 1.4 + actor.critDamageBonus + postDashBonus + (opts.bonusCritDamage ?? 0);
    let finalDamage = baseDamage * (isCrit && !opts.isFinish ? critMult : 1.0);
    if (wasBroken) finalDamage *= 1.5;

    const isExecute =
      typeof opts.executeThreshold === 'number' &&
      enemy.maxHp > 0 &&
      enemy.hp / enemy.maxHp <= opts.executeThreshold;
    if (isExecute) {
      finalDamage *= opts.executeBonusMult ?? 1.5;
    }
    // Gentle monster DEF mitigation (high-DEF Skeleton Knights, Moss Treants & Crystal Golems feel armored)
    const defMult = opts.isFinish || wasBroken ? 1.0 : 100 / (100 + Math.max(0, enemy.def) * 0.75);
    finalDamage = Math.max(1, Math.round(finalDamage * defMult * (0.94 + Math.random() * 0.12)));

    if (wasAsleep && opts.heavy) {
      enemy.status.remove('sleep');
    }

    enemy.hp = Math.max(0, enemy.hp - finalDamage);
    this.callbacks.onPlayerHitEnemy?.(enemy, finalDamage);
    enemy.sprite.triggerHitFlash(opts.heavy ? 0.16 : 0.1);
    enemy.triggerHurtRecoil(opts.heavy ? 0.28 : 0.16);
    enemy.applyKnockback(hitDir, opts.knockback);

    // Adrenaline Rush Lifesteal passive
    if (actor.lifestealPct > 0 && actor.alive && actor.hp < actor.maxHp) {
      const heal = Math.max(1, Math.round(finalDamage * actor.lifestealPct));
      actor.hp = Math.min(actor.maxHp, actor.hp + heal);
    }

    this.comboHits++;
    this.comboExpireTimer = 3.2;
    this.callbacks.onComboUpdate(this.comboHits);

    this.audio.playHit(opts.heavy || wasBroken);
    const sparkPos = enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.55, 0));
    if (isCrit || wasBroken || opts.isFinish || isExecute) {
      this.spawnPixelFx('impacts/crit-hit', sparkPos, {
        variant: 'default',
        worldHeight: opts.isFinish || isExecute ? 3.2 : 2.35,
        duration: 0.36,
        usePivot: false,
        fps: 16,
        maxFrames: 14,
      });
    } else {
      this.spawnPixelFx('impacts/hit-flash', sparkPos, {
        variant: 'default',
        worldHeight: opts.heavy ? 2.25 : 1.75,
        duration: 0.28,
        direction: hitDir,
        usePivot: false,
        fps: 16,
        maxFrames: 10,
      });
    }

    this.callbacks.onFloatingText({
      worldPos: enemy.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, enemy.height * 0.92, 0)),
      text: opts.isFinish || isExecute ? `${finalDamage}!` : isCrit ? `${finalDamage}!` : `${finalDamage}`,
      style: opts.isFinish || isExecute ? 'finish' : wasBroken ? 'break-bonus' : isCrit ? 'crit' : 'normal',
    });

    if (opts.statusEffect && enemy.alive && Math.random() < opts.statusEffect.chance) {
      const freshlyApplied = enemy.status.apply(
        opts.statusEffect.type,
        opts.statusEffect.duration,
        opts.statusEffect.tickDamage,
      );
      if (freshlyApplied) {
        const label =
          opts.statusEffect.type === 'freeze'
            ? 'FROZEN!'
            : opts.statusEffect.type === 'burn'
              ? 'BURNING!'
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
        this.spawnPixelFx('impacts/ground-slam', enemy.position.clone().setY(0.16), {
          variant: 'warrior-slam',
          palette: CLASS_FX_PALETTES.warriorGold,
          worldHeight: enemy.isBoss ? 5.8 : 3.8,
          duration: 0.85,
          fps: 14,
          maxFrames: 18,
        });
        this.spawnRotatingMagicCircle(
          enemy.position.clone().setY(0.175),
          enemy.isBoss ? 8.8 : 4.6,
          this.vfx.breakSeal,
          0xffe26b,
          0.55,
        );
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
    enemy.status.clearAll();
    if (enemy.isBoss) {
      this.spawnPixelFx('explosions/small-explosion', enemy.position.clone().setY(0.16), {
        variant: 'boss-death-blast',
        palette: CLASS_FX_PALETTES.crimsonFire,
        worldHeight: 6.4,
        duration: 1.35,
        fps: 14,
        maxFrames: 20,
      });
    } else {
      this.spawnPixelFx('spawn/poof', enemy.position.clone().setY(0.16), {
        variant: 'enemy-death-poof',
        palette: CLASS_FX_PALETTES.dustNeutral,
        worldHeight: 2.6,
        duration: 0.56,
        fps: 14,
        maxFrames: 14,
      });
    }
    this.spawnPixelSparks(sparkPos, enemy.isBoss ? 0xffcb47 : 0x9bff75, enemy.isBoss ? 22 : 10, 9.5);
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
      if (tick.type === 'poison' || tick.type === 'burn') {
        const isBurn = tick.type === 'burn';
        entity.hp = Math.max(0, entity.hp - tick.damage);
        entity.sprite.triggerHitFlash(0.08);
        const sparkPos = entity.position.clone().add(new THREE.Vector3(0, entity.height * 0.6, 0));
        this.spawnPixelSparks(sparkPos, isBurn ? 0xff7b26 : 0x76de3b, 5, 3.8);
        this.callbacks.onFloatingText({
          worldPos: entity.position.clone().add(new THREE.Vector3(0, entity.height * 0.85, 0)),
          text: `${tick.damage}`,
          style: isBurn ? 'normal' : 'poison',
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

    if (entity.status.has('freeze') && Math.random() < dt * 7) {
      this.spawnPixelSparks(
        entity.position.clone().add(
          new THREE.Vector3(
            (Math.random() - 0.5) * entity.radius,
            0.5 + Math.random() * entity.height * 0.7,
            (Math.random() - 0.5) * entity.radius,
          ),
        ),
        0x99f6ff,
        1,
        1.8,
      );
    }
  }

  update(dt: number, enemies: Enemy[], player?: Player | null): void {
    if (this.comboExpireTimer > 0) {
      this.comboExpireTimer -= dt;
      if (this.comboExpireTimer <= 0 && this.comboHits > 0) {
        this.comboHits = 0;
        this.callbacks.onComboUpdate(0);
      }
    }

    // 1. Tick scheduled multi-hit combos & charge releases (Jurus Harimau, Pukulan Tenaga Dalam, Phantom Execution)
    for (let i = this.scheduledEffects.length - 1; i >= 0; i--) {
      const fx = this.scheduledEffects[i];
      fx.delay -= dt;
      if (fx.delay <= 0) {
        this.scheduledEffects.splice(i, 1);
        fx.callback(enemies);
      }
    }

    // 2. Tick persistent Divine Sanctuary domes (Holy Shield / +20% ATK & DEF buff / periodic holy damage ticks)
    for (let i = this.sanctuaryZones.length - 1; i >= 0; i--) {
      const z = this.sanctuaryZones[i];
      z.remaining -= dt;
      z.tickTimer -= dt;
      const frac = Math.max(0, z.remaining / z.maxDuration);
      z.ringMesh.rotation.z += dt * 0.9;
      z.domeMat.opacity = (0.14 + Math.sin(z.remaining * 5.0) * 0.04) * Math.min(1, frac * 4);

      if (player && player.alive && player.position.distanceTo(z.center) <= z.radius + player.radius) {
        player.sanctuaryBuffTimer = Math.max(player.sanctuaryBuffTimer, 0.5);
      }

      if (z.tickTimer <= 0 && z.remaining > 0) {
        z.tickTimer = 1.0;
        const tickDmg = Math.max(12, Math.round(z.caster.effectiveAtk * 0.85));
        for (const enemy of enemies) {
          if (!enemy.alive) continue;
          if (enemy.position.distanceTo(z.center) <= z.radius + enemy.radius) {
            const push = enemy.position.clone().sub(z.center).setY(0);
            if (push.lengthSq() > 0.001) push.normalize();
            else push.set(0, 0, 1);
            this.spawnPixelSparks(enemy.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xffe97a, 6, 4.5);
            this.applyHitToEnemy(z.caster, enemy, tickDmg, 10, push, {
              knockback: 2.0,
              heavy: false,
              isFinish: false,
            });
          }
        }
      }

      if (z.remaining <= 0) {
        this.vfxGroup.remove(z.group);
        z.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
        });
        this.sanctuaryZones.splice(i, 1);
      }
    }

    let brokenSpotlightTarget: Enemy | null = null;
    for (const e of enemies) {
      if (e.alive && e.isBroken) {
        if (!brokenSpotlightTarget || e.isBoss) brokenSpotlightTarget = e;
      }
    }
    this.engine.setBreakSpotlight(Boolean(brokenSpotlightTarget), brokenSpotlightTarget?.position);

    // Update projectiles (including Fireball AoE splash & Eagle Eye high crit!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      if (p.fxSheet && p.fxTex) {
        p.fxElapsed = (p.fxElapsed ?? 0) + dt;
        const frame = Math.floor(p.fxElapsed * (p.fxFps ?? 15)) % p.fxSheet.frameCount;
        pixelFxManager.setTextureFrame(p.fxTex, p.fxSheet, frame);
        this.orientProjectileMesh(p.mesh, p.velocity, Boolean(p.fxDirectional));
      } else {
        p.mesh.rotation.z += dt * 9;
      }

      let hitNonPiercing = false;
      for (const enemy of enemies) {
        if (!enemy.alive || p.hitEnemyIds.has(enemy.id)) continue;
        const dx = enemy.position.x - p.mesh.position.x;
        const dz = enemy.position.z - p.mesh.position.z;
        const r = enemy.radius + p.radius;
        if (dx * dx + dz * dz <= r * r) {
          p.hitEnemyIds.add(enemy.id);
          const dir = p.velocity.clone().setY(0).normalize();
          this.applyHitToEnemy(p.actor, enemy, p.damage, p.breakDamage, dir, {
            knockback: p.piercing ? 6.0 : 4.2,
            heavy: p.piercing || Boolean(p.splashRadius),
            isFinish: false,
            bonusCritChance: p.bonusCritChance,
            statusEffect: p.statusEffect,
          });
          if (p.fxImpactId) {
            this.spawnPixelFx(p.fxImpactId, p.mesh.position.clone().setY(p.splashRadius ? 0.16 : 1.0), {
              variant: p.fxImpactVariant ?? 'proj-impact',
              palette: p.fxImpactPalette,
              worldHeight: p.splashRadius ? 4.4 : 2.6,
              duration: p.splashRadius ? 0.78 : 0.45,
              usePivot: Boolean(p.splashRadius),
              fps: 16,
              maxFrames: 16,
            });
          } else {
            this.spawnPixelSparks(p.mesh.position, p.color, p.splashRadius ? 14 : 6, p.splashRadius ? 8.0 : 5.5);
          }

          // Fireball AoE blast on impact
          if (p.splashRadius) {
            this.spawnRotatingMagicCircle(p.mesh.position.clone().setY(0.18), p.splashRadius * 2.0, this.vfx.breakSeal, 0xff7b26, 0.42);
            for (const other of enemies) {
              if (!other.alive || other === enemy) continue;
              if (other.position.distanceTo(p.mesh.position) <= p.splashRadius + other.radius) {
                const sdir = other.position.clone().sub(p.mesh.position).setY(0).normalize();
                this.applyHitToEnemy(p.actor, other, Math.round(p.damage * 0.72), Math.round(p.breakDamage * 0.6), sdir, {
                  knockback: 5.5,
                  heavy: true,
                  isFinish: false,
                });
              }
            }
          }

          if (!p.piercing) {
            hitNonPiercing = true;
            break;
          }
        }
      }

      if (hitNonPiercing || p.life <= 0) {
        this.vfxGroup.remove(p.mesh);
        if (p.disposableGeo) p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        if (p.fxSheet && p.fxTex) pixelFxManager.releaseSheetTexture(p.fxSheet, p.fxTex);
        else p.fxTex?.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Update enemy ranged projectiles (arrows, poison bolts, fireballs, lightning orbs)
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.mesh.position.addScaledVector(ep.velocity, dt);
      if (ep.fxSheet && ep.fxTex) {
        ep.fxElapsed = (ep.fxElapsed ?? 0) + dt;
        const frame = Math.floor(ep.fxElapsed * (ep.fxFps ?? 14)) % ep.fxSheet.frameCount;
        pixelFxManager.setTextureFrame(ep.fxTex, ep.fxSheet, frame);
        this.orientProjectileMesh(ep.mesh, ep.velocity, Boolean(ep.fxDirectional));
      } else if (ep.kind !== 'arrow') {
        ep.mesh.rotation.y += dt * 7;
        ep.mesh.rotation.z += dt * 5;
      }

      let consumed = false;
      if (player && player.alive) {
        const dx = player.position.x - ep.mesh.position.x;
        const dz = player.position.z - ep.mesh.position.z;
        const r = player.radius + ep.radius;
        if (dx * dx + dz * dz <= r * r) {
          consumed = true;
          if (ep.kind === 'fireball') {
            this.spawnPixelFx('explosions/small-explosion', ep.mesh.position.clone().setY(0.16), {
              variant: 'fireball-blast',
              palette: CLASS_FX_PALETTES.crimsonFire,
              worldHeight: 3.4,
              duration: 0.62,
              fps: 16,
              maxFrames: 14,
            });
            this.spawnRotatingMagicCircle(ep.mesh.position.clone().setY(0.18), 3.0, this.vfx.breakSeal, 0xff6a24, 0.35);
          } else if (ep.kind === 'poison') {
            this.spawnPixelFx('nature/acid-splash', ep.mesh.position.clone().setY(0.16), {
              variant: 'venom-impact',
              palette: CLASS_FX_PALETTES.assassinVenom,
              worldHeight: 2.6,
              duration: 0.52,
              fps: 14,
              maxFrames: 12,
            });
          } else {
            this.spawnPixelFx('impacts/hit-spark', ep.mesh.position.clone(), {
              variant: 'default',
              worldHeight: 1.8,
              duration: 0.28,
              usePivot: false,
              fps: 16,
              maxFrames: 10,
            });
          }
          const statusEffect =
            ep.kind === 'poison'
              ? { type: 'poison' as StatusType, duration: 4.5, tickDamage: Math.max(4, Math.round(ep.damage * 0.16)) }
              : undefined;
          this.applyDamageToPlayer(
            player,
            ep.mesh.position,
            ep.damage,
            ep.knockback,
            ep.attacker.isBoss,
            statusEffect,
            ep.attacker,
          );
        }
      }

      if (consumed || ep.life <= 0) {
        this.vfxGroup.remove(ep.mesh);
        if (ep.disposableGeo) ep.mesh.geometry.dispose();
        (ep.mesh.material as THREE.Material).dispose();
        if (ep.fxSheet && ep.fxTex) pixelFxManager.releaseSheetTexture(ep.fxSheet, ep.fxTex);
        else ep.fxTex?.dispose();
        this.enemyProjectiles.splice(i, 1);
      }
    }

    // Update transient VFX (pooled billboards release cleanly with zero GC churn)
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const v = this.vfxList[i];
      v.life -= dt;
      const t = 1 - Math.max(0, v.life) / v.maxLife;
      v.updateFn(t, dt);
      if (v.life <= 0) {
        if (v.onDispose) {
          v.onDispose();
        } else {
          this.vfxGroup.remove(v.mesh);
          v.disposableTextures?.forEach((tex) => tex.dispose());
          v.mesh.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry.dispose();
              (obj.material as THREE.Material).dispose();
            }
          });
        }
        this.vfxList.splice(i, 1);
      }
    }

    // Update billboard particles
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

  /* ============================================================================
   * VFX HELPERS (Level Up, Respawn, Potion, Meteor, Arrow Rain, Finish)
   * ==========================================================================*/

  spawnLevelUpVFX(worldPos: THREE.Vector3): void {
    this.spawnPixelFx('holy/holy-pillar', worldPos.clone().setY(0.16), {
      variant: 'level-up-pillar',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 8.0,
      duration: 1.45,
      fps: 14,
      maxFrames: 20,
    });
    this.spawnPixelFx('holy/feather-burst', worldPos.clone().setY(1.6), {
      variant: 'level-up-feathers',
      palette: CLASS_FX_PALETTES.supportHoly,
      worldHeight: 4.5,
      duration: 1.35,
      usePivot: false,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnRotatingMagicCircle(worldPos.clone().setY(0.18), 5.2, this.vfx.breakSeal, 0xffe46b, 1.0);
    this.spawnPixelSparks(worldPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffe46b, 14, 8.2);
  }

  spawnRespawnVFX(worldPos: THREE.Vector3, isBoss: boolean): void {
    this.spawnPixelFx('spawn/spawn-portal', worldPos.clone().setY(0.16), {
      variant: isBoss ? 'boss-respawn' : 'mob-respawn',
      palette: isBoss ? CLASS_FX_PALETTES.crimsonFire : CLASS_FX_PALETTES.archerWind,
      worldHeight: isBoss ? 6.2 : 3.4,
      duration: isBoss ? 1.25 : 0.85,
      fps: 14,
      maxFrames: 18,
    });
    this.spawnRotatingMagicCircle(
      worldPos.clone().setY(0.175),
      isBoss ? 8.2 : 3.6,
      isBoss ? this.vfx.breakSeal : this.vfx.arcaneCircle,
      isBoss ? 0xff5a45 : 0x9bff75,
      isBoss ? 0.95 : 0.65,
    );
  }

  spawnPotionVFX(worldPos: THREE.Vector3, isMana: boolean): void {
    const color = isMana ? 0x5eeeff : 0x6bff9c;
    this.spawnPixelFx('holy/heal', worldPos.clone().setY(0.16), {
      variant: isMana ? 'potion-mp' : 'potion-hp',
      palette: isMana ? CLASS_FX_PALETTES.mageIce : CLASS_FX_PALETTES.supportHeal,
      worldHeight: 3.1,
      duration: 0.9,
      fps: 14,
      maxFrames: 16,
    });
    this.spawnRotatingMagicCircle(worldPos.clone().setY(0.17), 3.0, this.vfx.arcaneCircle, color, 0.55);
  }

  spawnLootPickupVFX(worldPos: THREE.Vector3, isRare: boolean): void {
    this.spawnPixelFx('pickups/collect-burst', worldPos.clone().setY(0.95), {
      variant: isRare ? 'loot-pickup-rare' : 'loot-pickup',
      palette: isRare ? CLASS_FX_PALETTES.supportHoly : CLASS_FX_PALETTES.goldCoin,
      worldHeight: isRare ? 2.6 : 1.9,
      duration: 0.48,
      usePivot: false,
      fps: 16,
      maxFrames: 12,
    });
  }

  spawnCoinDropVFX(worldPos: THREE.Vector3): void {
    this.spawnPixelFx('spawn/coin-drop', worldPos.clone().setY(0.16), {
      variant: 'loot-coin',
      palette: CLASS_FX_PALETTES.goldCoin,
      worldHeight: 2.3,
      duration: 0.68,
      fps: 16,
      maxFrames: 14,
    });
  }

  /* ============================================================================
   * AUTHENTIC `patch-gg/pixelfx` POOLED THREE.JS SPAWNERS
   * ==========================================================================*/

  private spawnPixelFx(
    id: PixelFxId,
    worldPos: THREE.Vector3,
    opts: {
      variant?: string;
      palette?: readonly string[];
      worldHeight: number;
      duration?: number;
      direction?: THREE.Vector3;
      usePivot?: boolean;
      additive?: boolean;
      fps?: number;
      maxFrames?: number;
      startTime?: number;
      clipDuration?: number;
      cropBottomPx?: number;
      extra?: Record<string, unknown>;
    },
  ): void {
    const bakeOpts: PixelFxBakeOptions = {
      palette: opts.palette,
      fps: opts.fps,
      maxFrames: opts.maxFrames,
      startTime: opts.startTime,
      clipDuration: opts.clipDuration,
      cropBottomPx: opts.cropBottomPx,
      extra: opts.extra,
    };
    const pooled = pixelFxManager.acquireBillboard(id, {
      variant: opts.variant ?? 'default',
      worldHeight: opts.worldHeight,
      usePivot: opts.usePivot,
      additive: opts.additive,
      renderOrder: 14,
      bakeOpts,
    });

    pooled.root.position.copy(worldPos);

    // Flip directional pixelfx horizontally when the attack points to the camera's screen-left
    let flipSign: 1 | -1 = 1;
    if (opts.direction) {
      this.engine.camera.getWorldDirection(_tmpCamFwd);
      _tmpCamRight.crossVectors(_tmpCamFwd, _upAxis).normalize();
      if (_tmpCamRight.dot(opts.direction) < -0.05) {
        flipSign = -1;
      }
    }
    pooled.setFlipX(flipSign);
    const camPos = this.engine.camera.position;
    pooled.root.rotation.y = Math.atan2(camPos.x - worldPos.x, camPos.z - worldPos.z);

    this.vfxGroup.add(pooled.root);

    const sheet = pooled.sheet;
    const playDuration = opts.duration ?? Math.min(1.4, sheet.duration);
    this.vfxList.push({
      mesh: pooled.root,
      life: playDuration,
      maxLife: playDuration,
      onDispose: () => pooled.release(),
      updateFn: (t) => {
        const frameIdx = Math.min(sheet.frameCount - 1, Math.floor(t * sheet.frameCount));
        pooled.setFrame(frameIdx);
        const cp = this.engine.camera.position;
        pooled.root.rotation.y = Math.atan2(cp.x - pooled.root.position.x, cp.z - pooled.root.position.z);
        pooled.setOpacity(t > 0.82 ? Math.max(0, (1 - t) / 0.18) : 1.0);
      },
    });
  }

  private createPixelFxProjectileMesh(
    id: PixelFxId,
    variant: string,
    worldHeight: number,
    bakeOpts: PixelFxBakeOptions = {},
  ): { mesh: THREE.Mesh; sheet: BakedPixelFxSheet; tex: THREE.CanvasTexture } {
    const sheet = pixelFxManager.getSheet(id, variant, bakeOpts);
    const tex = pixelFxManager.acquireSheetTexture(sheet);
    const geo = new THREE.PlaneGeometry(worldHeight * sheet.aspect, worldHeight);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 12;
    return { mesh, sheet, tex };
  }

  private orientProjectileMesh(
    mesh: THREE.Mesh,
    velocity: THREE.Vector3,
    directional: boolean,
  ): void {
    const cam = this.engine.camera;
    if (!directional) {
      mesh.lookAt(cam.position);
      return;
    }
    // Billboard toward camera and rotate around view axis so right-facing PixelFX projectile aligns with flight vector
    mesh.lookAt(cam.position);
    cam.getWorldDirection(_tmpCamFwd);
    _tmpCamRight.crossVectors(_tmpCamFwd, _upAxis).normalize();
    _tmpCamUp.crossVectors(_tmpCamRight, _tmpCamFwd).normalize();
    const vx = velocity.dot(_tmpCamRight);
    const vy = velocity.dot(_tmpCamUp);
    mesh.rotateZ(Math.atan2(vy, vx));
  }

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

  private spawnFinishVFX(center: THREE.Vector3): void {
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

    this.spawnRotatingMagicCircle(center.clone().setY(0.18), 8.6, this.vfx.finishSeal, 0xffe46b, 0.65);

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

  private spawnPixelSparks(origin: THREE.Vector3, colorHex: number, count: number, speed: number): void {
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

  /** Silat Tendangan Sapuan: expanding 360° wind/dust sweeping ring */
  private spawnWindRingVFX(origin: THREE.Vector3, maxRadius: number, colorHex: number, duration: number): void {
    const ringGeo = new THREE.RingGeometry(0.45, 1.0, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.copy(origin);
    mesh.rotation.x = -Math.PI / 2;
    this.vfxGroup.add(mesh);

    this.vfxList.push({
      mesh,
      life: duration,
      maxLife: duration,
      updateFn: (t) => {
        const s = 0.6 + t * maxRadius;
        mesh.scale.setScalar(s);
        mesh.rotation.z = t * Math.PI * 2.5;
        ringMat.opacity = (1 - t) * 0.85;
      },
    });
  }

  /** Silat Pukulan Tenaga Dalam: piercing golden/cyan energy shockwave beam */
  private spawnTenagaDalamBeamVFX(origin: THREE.Vector3, direction: THREE.Vector3, length: number): void {
    const group = new THREE.Group();
    const angleY = Math.atan2(direction.x, direction.z);
    group.position.copy(origin);
    group.rotation.y = angleY;

    const outerGeo = new THREE.CylinderGeometry(0.48, 0.88, length, 14, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, length * 0.5);
    const outerMat = new THREE.MeshBasicMaterial({
      map: this.vfx.finishPillarTex,
      color: 0x6beeff,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    group.add(outerMesh);

    const coreGeo = new THREE.CylinderGeometry(0.24, 0.42, length, 12, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, length * 0.5);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffe97a,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    this.vfxGroup.add(group);

    for (let i = 1; i <= 5; i++) {
      const samplePos = origin.clone().addScaledVector(direction, (length * i) / 5);
      this.spawnPixelSparks(samplePos, i % 2 === 0 ? 0x6beeff : 0xffe46b, 6, 7.5);
    }

    this.vfxList.push({
      mesh: group,
      life: 0.52,
      maxLife: 0.52,
      updateFn: (t) => {
        const pulse = t < 0.2 ? 0.65 + (t / 0.2) * 0.65 : 1.3 - (t - 0.2) * 0.8;
        outerMesh.scale.set(pulse, pulse, 1);
        coreMesh.scale.set(pulse * 0.85, pulse * 0.85, 1);
        outerMat.opacity = (1 - t) * 0.88;
        coreMat.opacity = (1 - t) * 0.96;
      },
    });
  }

  /** Assassin Phantom Execution: dark translucent shadow silhouette afterimage */
  private spawnShadowSilhouetteVFX(pos: THREE.Vector3, colorHex: number): void {
    const geo = new THREE.PlaneGeometry(1.15, 2.0);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 1.05, pos.z);
    mesh.lookAt(this.engine.camera.position.x, 1.05, this.engine.camera.position.z);
    this.vfxGroup.add(mesh);

    this.vfxList.push({
      mesh,
      life: 0.26,
      maxLife: 0.26,
      updateFn: (t) => {
        mesh.scale.set(1 + t * 0.35, 1 + t * 0.12, 1);
        mat.opacity = (1 - t) * 0.62;
      },
    });
  }
}

const _tmpV = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpCamFwd = new THREE.Vector3();
const _tmpCamRight = new THREE.Vector3();
const _tmpCamUp = new THREE.Vector3();
