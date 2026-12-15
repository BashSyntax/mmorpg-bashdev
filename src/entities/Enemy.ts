import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import {
  getMonsterAtlas,
  type EnemyProjectileKind,
  type MonsterArchetypeDef,
  type MonsterArchetypeId,
  type MonsterBehavior,
} from '../systems/EnemyRegistry';
import type { WorldManager } from '../world/WorldManager';
import { getCameraYaw, resolveDirection8FromYaw } from './Direction8';
import { Entity } from './Entity';

export type EnemyKind = 'goblin' | 'minotaur';

export type EnemyAttackType =
  | 'goblin-slash'
  | 'charger-dash'
  | 'tank-slam'
  | 'boss-slam'
  | 'boss-heavy-slam'
  | 'boss-heavy-line'
  | 'boss-charge'
  | 'boss-warcry'
  | 'guardian-storm'
  | 'enemy-projectile';

export interface EnemyAttackEvent {
  attacker: Enemy;
  type: EnemyAttackType;
  origin: THREE.Vector3;
  direction?: THREE.Vector3;
  projectileKind?: EnemyProjectileKind;
  radius: number;
  outerRadius?: number;
  lineLength?: number;
  lineWidth?: number;
  isHeavyBossTelegraph?: boolean;
  heavyMaxHpPct?: number;
  damage: number;
  knockback: number;
}

type AIState = 'chase' | 'windup' | 'attack' | 'charge' | 'recover';
type WindupIntent =
  | 'melee'
  | 'charge'
  | 'ranged'
  | 'tank-slam'
  | 'boss-slam'
  | 'boss-heavy-slam'
  | 'boss-heavy-line'
  | 'boss-warcry'
  | 'guardian-storm';

export class Enemy extends Entity {
  public readonly kind: EnemyKind;
  public readonly archetypeId: MonsterArchetypeId;
  public readonly behavior: MonsterBehavior;
  public readonly projectileKind?: EnemyProjectileKind;
  public readonly level: number;
  public readonly zoneTier: 1 | 2 | 3 | 4 | 5;
  public readonly def: number;
  public readonly expReward: number;
  public readonly attackDamage: number;
  public readonly moveSpeed: number;
  public readonly attackRange: number;
  public warCryBuffTimer = 0;
  public socialAggroTimer = 0;
  private readonly surroundAngleOffset: number;

  private readonly spawnOrigin = new THREE.Vector3();
  private aiState: AIState = 'chase';
  private windupIntent: WindupIntent = 'melee';
  private pendingTelegraphChime = false;
  private stateTimer = 0;
  private windupDuration = 0.5;
  private attackCooldown = 1.0;
  private heavySkillCooldown = 5.5;
  private heavyToggleIndex = 0;
  private pendingHeavyTelegraphNotice = false;
  private readonly lockedTelegraphOrigin = new THREE.Vector3();
  private chargeDir = new THREE.Vector3(0, 0, 1);
  private bossPatternIndex = 0;

  private telegraphMesh: THREE.Mesh;
  private telegraphFillMesh: THREE.Mesh;
  private outerTelegraphMesh: THREE.Mesh | null = null;
  private chargeLineMesh: THREE.Mesh;
  private chargeLineFillMesh: THREE.Mesh;
  private bossAuraMesh: THREE.Mesh | null = null;

  private spawnFadeTimer = 0;
  private spawnFadeDuration = 0;
  private deathTimer = 0;
  private deathDuration = 0;
  private isDying = false;
  /** Minimum hold timer preventing 1-frame idle/walk/hurt state flicker */
  private locomotionAnimState: 'idle' | 'walk' | 'hurt' = 'idle';
  private locomotionHoldTimer = 0;
  /** Independent per-monster IDLE <-> PATROL <-> RETURN roam state */
  private roamState: 'idle' | 'patrol' | 'return' = 'idle';
  private roamTimer = 0.5 + Math.random() * 4.0;
  private readonly patrolSpeedFactor = (0.35 + Math.random() * 0.13) * (0.88 + Math.random() * 0.24);
  private readonly patrolTarget = new THREE.Vector3();
  private readonly lastPatrolCheckPos = new THREE.Vector3();
  private patrolStuckTimer = 0;
  private wasInCombat = false;
  private pendingAggroAlert = false;

  constructor(
    spec: MonsterArchetypeDef,
    level: number,
    id: string,
    spawnPos: THREE.Vector3,
    assets: GameAssets,
  ) {
    const isBoss = Boolean(spec.isBoss);
    const atlasSet = getMonsterAtlas(spec.id, assets);
    const isManualPng = atlasSet.idle.source === 'png';
    const cellAspect =
      atlasSet.idle.frameHeight > 0
        ? atlasSet.idle.frameWidth / atlasSet.idle.frameHeight
        : 1;

    // Gentle graduation when an archetype spans a level band (e.g., Lv. 1..3)
    const span = Math.max(1, spec.maxLevel - spec.minLevel);
    const levelRatio = Math.max(0, Math.min(1, (level - spec.minLevel) / span));
    const statMult = isBoss ? 1 : 0.92 + levelRatio * 0.16;

    const targetVisualHeight = spec.worldHeight * (isBoss ? 1 : 0.96 + levelRatio * 0.08);
    const visRatio = isManualPng
      ? THREE.MathUtils.clamp(atlasSet.idle.visibleHeightRatio ?? 0.88, 0.48, 1.0)
      : 1.0;
    const bottomPad = isManualPng
      ? THREE.MathUtils.clamp(atlasSet.idle.bottomPadRatio ?? 0.04, 0, 0.4)
      : 0;

    const planeHeight = targetVisualHeight / visRatio;
    const planeWidth = planeHeight * cellAspect;
    const spriteYOffset = -planeHeight * bottomPad;

    super({
      id,
      name: spec.name,
      team: 'enemy',
      atlasSet,
      worldWidth: planeWidth,
      worldHeight: planeHeight,
      visualHeight: targetVisualHeight,
      spriteYOffset,
      radius: spec.radius,
      maxHp: Math.round(spec.maxHp * statMult),
      maxBreak: Math.round(spec.maxBreak * statMult),
      isBoss,
      assets,
    });

    this.kind = isBoss ? 'minotaur' : 'goblin';
    this.archetypeId = spec.id;
    this.behavior = spec.behavior;
    this.projectileKind = spec.projectileKind;
    this.level = level;
    this.zoneTier = spec.zoneTier;
    this.def = Math.round(spec.def * statMult);
    this.expReward = Math.round(spec.expReward * statMult);
    this.attackDamage = Math.round(spec.attackDamage * statMult);
    this.moveSpeed = spec.moveSpeed;
    this.attackRange = spec.attackRange;

    this.breakDuration = isBoss ? 6.5 : 4.5;
    this.position.copy(spawnPos);
    if (!Number.isFinite(this.position.y) || this.position.y < 0.01) {
      this.position.y = 0.09;
    }
    this.spawnOrigin.copy(this.position);
    this.patrolTarget.copy(this.position);
    this.lastPatrolCheckPos.copy(this.position);
    // Give each monster a distinct random initial facing angle so packs look natural on spawn
    const initAng = Math.random() * Math.PI * 2;
    this.facingDir.set(Math.sin(initAng), 0, Math.cos(initAng));
    this.facingDir.set(0, 0, 1);
    this.attackCooldown = isBoss ? 1.4 : 0.7 + Math.random() * 0.85;
    this.surroundAngleOffset = ((id.charCodeAt(id.length - 1) || 0) % 8) * ((Math.PI * 2) / 8);

    // Primary circular AoE telegraph ring (Bosses use bold crimson warning circles)
    const teleRadius =
      spec.behavior === 'boss-guardian'
        ? 5.6
        : spec.behavior === 'boss-warlord'
          ? 5.2
          : spec.behavior === 'tank-aoe'
            ? spec.id === 'crystal_golem'
              ? 4.0
              : 3.5
            : 1.65;
    const teleColor = isBoss
      ? '#ff2a3c'
      : spec.id === 'moss_treant'
        ? '#6eff88'
        : spec.id === 'crystal_golem'
          ? '#a97aff'
          : '#ff3b4e';

    const teleGeo = new THREE.RingGeometry(teleRadius * 0.86, teleRadius, 36);
    const teleMat = new THREE.MeshBasicMaterial({
      color: teleColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.telegraphMesh = new THREE.Mesh(teleGeo, teleMat);
    this.telegraphMesh.rotation.x = -Math.PI / 2;
    this.telegraphMesh.position.y = 0.15;
    this.telegraphMesh.visible = false;
    this.group.add(this.telegraphMesh);

    // Expanding inner fill disc showing exact detonation timing (0% -> 100%)
    const fillGeo = new THREE.CircleGeometry(teleRadius, 36);
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#ff1f38',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.telegraphFillMesh = new THREE.Mesh(fillGeo, fillMat);
    this.telegraphFillMesh.rotation.x = -Math.PI / 2;
    this.telegraphFillMesh.position.y = 0.145;
    this.telegraphFillMesh.visible = false;
    this.group.add(this.telegraphFillMesh);

    // Secondary outer crystal/lightning shockwave ring for Ancient Highland Guardian
    if (spec.behavior === 'boss-guardian') {
      const outerGeo = new THREE.RingGeometry(5.8, 8.4, 40);
      const outerMat = new THREE.MeshBasicMaterial({
        color: '#ff3b5c',
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.outerTelegraphMesh = new THREE.Mesh(outerGeo, outerMat);
      this.outerTelegraphMesh.rotation.x = -Math.PI / 2;
      this.outerTelegraphMesh.position.y = 0.16;
      this.outerTelegraphMesh.visible = false;
      this.group.add(this.outerTelegraphMesh);
    }

    // Directional red-line telegraph for Charger mobs & Boss Heavy Line Shockwave / Charge
    const lineLen = isBoss ? 11.5 : 7.0;
    const lineWidth = isBoss ? 3.2 : 1.35;
    const lineGeo = new THREE.PlaneGeometry(lineWidth, lineLen);
    lineGeo.rotateX(-Math.PI / 2);
    lineGeo.translate(0, 0, lineLen * 0.5);
    const lineMat = new THREE.MeshBasicMaterial({
      color: '#ff2438',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chargeLineMesh = new THREE.Mesh(lineGeo, lineMat);
    this.chargeLineMesh.position.y = 0.155;
    this.chargeLineMesh.visible = false;
    this.group.add(this.chargeLineMesh);

    const lineFillGeo = new THREE.PlaneGeometry(lineWidth * 0.92, lineLen);
    lineFillGeo.rotateX(-Math.PI / 2);
    lineFillGeo.translate(0, 0, lineLen * 0.5);
    const lineFillMat = new THREE.MeshBasicMaterial({
      color: '#ff4252',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chargeLineFillMesh = new THREE.Mesh(lineFillGeo, lineFillMat);
    this.chargeLineFillMesh.position.y = 0.162;
    this.chargeLineFillMesh.visible = false;
    this.group.add(this.chargeLineFillMesh);

    // Signature pulsing ground boss aura for Zone Bosses & World Bosses
    if (isBoss) {
      const auraSize = spec.radius * 3.1;
      const auraGeo = new THREE.PlaneGeometry(auraSize, auraSize);
      const auraColor = spec.behavior === 'boss-guardian' ? 0x5be4ff : 0xff4b3e;
      const auraMat = new THREE.MeshBasicMaterial({
        map: assets.vfx.selectionRing,
        color: auraColor,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.bossAuraMesh = new THREE.Mesh(auraGeo, auraMat);
      this.bossAuraMesh.rotation.x = -Math.PI / 2;
      this.bossAuraMesh.position.y = 0.08;
      this.group.add(this.bossAuraMesh);
    }
  }

  /** Effective damage factoring Orc Warlord's temporary War Cry buff */
  getEffectiveDamage(): number {
    return this.warCryBuffTimer > 0 ? Math.round(this.attackDamage * 1.25) : this.attackDamage;
  }

  /** Smooth fade-in + rise animation when auto-respawned by SpawnerSystem */
  startSpawnFadeIn(duration = 0.65): void {
    this.spawnFadeDuration = duration;
    this.spawnFadeTimer = duration;
    this.invulnTimer = Math.max(this.invulnTimer, duration * 0.65);
    this.sprite.setFadeOpacity(0.05);
    this.sprite.setScaleMultiplier(0.75, 0.35);
  }

  /** Plays the manual `death.png` animation (if present) or hurt/idle + smooth fade-out on defeat */
  beginDeathSequence(): void {
    if (this.isDying) return;
    this.isDying = true;
    this.alive = false;
    this.hideTelegraphs();
    this.velocity.set(0, 0, 0);
    if (this.bossAuraMesh) this.bossAuraMesh.visible = false;
    this.breakRing.visible = false;

    const hasDeathSheet = this.sprite.hasMotion('death');
    // 6-frame death anim at ~0.14s/frame (~7.1 fps = 0.85s) + ~0.45s fallen hold & smooth fade-out
    this.deathDuration = hasDeathSheet ? (this.isBoss ? 1.45 : 1.25) : this.isBoss ? 0.55 : 0.4;
    this.deathTimer = this.deathDuration;
    this.sprite.setFadeOpacity(0.99);
    this.sprite.play(hasDeathSheet ? 'death' : 'hurt', {
      fps: hasDeathSheet ? 7.1 : 5,
      loop: false,
      restart: true,
    });
  }

  /** Updates the non-blocking death animation & fade; returns `true` when ready to remove & dispose */
  updateDeath(dt: number, camera: THREE.Camera): boolean {
    if (!this.isDying) return true;
    this.deathTimer = Math.max(0, this.deathTimer - dt);
    const progress = 1 - this.deathTimer / Math.max(0.01, this.deathDuration);

    // Hold full opacity through the collapse + brief fallen hold (~60%), then fade out smoothly
    const fadeT = progress < 0.6 ? 0 : (progress - 0.6) / 0.4;
    this.sprite.setFadeOpacity(Math.max(0, 1 - fadeT));
    if (!this.sprite.hasMotion('death')) {
      this.sprite.setScaleMultiplier(1 + fadeT * 0.08, Math.max(0.25, 1 - fadeT * 0.45));
    }

    const camYaw = getCameraYaw(camera);
    if (this.facingDir.x * this.facingDir.x + this.facingDir.z * this.facingDir.z > 1e-6) {
      const worldFacingYaw = Math.atan2(this.facingDir.x, this.facingDir.z);
      this.direction8 = resolveDirection8FromYaw(camYaw, worldFacingYaw, this.direction8);
      this.sprite.setDirection8(this.direction8);
    }
    this.sprite.update(dt);
    this.sprite.billboardToCameraYaw(camYaw);
    return this.deathTimer <= 0;
  }

  /** Returns true once when a Zone Boss begins winding up a red telegraphed heavy skill */
  consumeHeavyTelegraphNotice(): boolean {
    if (!this.pendingHeavyTelegraphNotice) return false;
    this.pendingHeavyTelegraphNotice = false;
    return true;
  }

  /** Whether this Boss is currently in Phase 2 Enrage (< 40% HP for Ignis Overlord, < 50% for other bosses) */
  get isEnraged(): boolean {
    const threshold = this.behavior === 'boss-ignis' ? 0.4 : 0.5;
    return this.isBoss && this.maxHp > 0 && this.hp / this.maxHp < threshold;
  }

  /** Returns true once when this monster newly aggros via proximity (for crisp red `!` popup) */
  consumeAggroAlert(): boolean {
    if (!this.pendingAggroAlert) return false;
    this.pendingAggroAlert = false;
    return true;
  }

  /** Current out-of-combat roam state (for diagnostics/verification) */
  get currentRoamState(): 'idle' | 'patrol' | 'return' {
    return this.roamState;
  }

  /**
   * Forces this enemy into active CHASE / COMBAT state and resets its leash/social aggro timer.
   * Returns `true` if the enemy was previously idle/unalerted (so CombatSystem can pop a red `!`).
   */
  alertToCombat(duration = 12.0): boolean {
    if (!this.alive || this.isDying) return false;
    const wasIdle = !this.wasInCombat && this.socialAggroTimer <= 0 && this.hp >= this.maxHp;
    this.wasInCombat = true;
    this.pendingAggroAlert = false; // Caller (CombatSystem) handles `!` for on-hit social alerts
    this.socialAggroTimer = Math.max(this.socialAggroTimer, duration);
    this.roamState = 'idle';
    if (this.aiState === 'recover') {
      this.aiState = 'chase';
      this.stateTimer = 0;
    }
    return wasIdle;
  }

  private isPatrolPointValid(x: number, z: number, world: WorldManager): boolean {
    const limit = Math.max(10, world.arenaHalfSize - 4.5);
    if (Math.abs(x) > limit || Math.abs(z) > limit) return false;

    // Keep roaming monsters clear of zone portals
    for (const p of world.portals) {
      const dx = x - p.position.x;
      const dz = z - p.position.z;
      if (dx * dx + dz * dz < 9.0 * 9.0) return false;
    }

    // Keep clear of solid circle obstacles
    const pad = this.radius + 0.5;
    for (const o of world.obstacles) {
      const dx = x - o.x;
      const dz = z - o.z;
      const minR = o.radius + pad;
      if (dx * dx + dz * dz < minR * minR) return false;
    }

    // Keep clear of solid box obstacles
    for (const b of world.boxObstacles) {
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
        return false;
      }
    }

    return true;
  }

  /** Picks a unique random patrol waypoint within 3.5-5.5u of spawnOrigin (>= 2.0u from self, >= 5.5u from other monsters/homes) */
  private pickRandomPatrolWaypoint(
    world: WorldManager,
    allEnemies?: readonly Enemy[],
  ): boolean {
    const minRadius = this.isBoss ? 2.2 : 3.5;
    const maxRadius = this.isBoss ? 4.5 : 5.5;
    const minPersonalSpaceSq = 5.5 * 5.5;

    for (let attempt = 0; attempt < 14; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const distFromHome = minRadius + Math.random() * (maxRadius - minRadius);
      const wx = this.spawnOrigin.x + Math.cos(ang) * distFromHome;
      const wz = this.spawnOrigin.z + Math.sin(ang) * distFromHome;

      const distFromSelf = Math.hypot(wx - this.position.x, wz - this.position.z);
      if (distFromSelf < 2.0) continue;
      if (!this.isPatrolPointValid(wx, wz, world)) continue;

      // Reject candidate waypoints closer than 5.5u to any other living monster's current pos or home anchor
      if (allEnemies && allEnemies.length > 1) {
        let tooCloseToOther = false;
        for (const other of allEnemies) {
          if (other === this || !other.alive) continue;
          const dPosX = wx - other.position.x;
          const dPosZ = wz - other.position.z;
          if (dPosX * dPosX + dPosZ * dPosZ < minPersonalSpaceSq) {
            tooCloseToOther = true;
            break;
          }
          const dHomeX = wx - other.spawnOrigin.x;
          const dHomeZ = wz - other.spawnOrigin.z;
          if (dHomeX * dHomeX + dHomeZ * dHomeZ < minPersonalSpaceSq) {
            tooCloseToOther = true;
            break;
          }
        }
        if (tooCloseToOther) continue;
      }

      this.patrolTarget.set(wx, this.position.y, wz);
      this.lastPatrolCheckPos.copy(this.position);
      this.patrolStuckTimer = 0;
      return true;
    }
    return false;
  }

  /**
   * Guaranteed Assist / Social Aggro broadcast triggered on hit:
   * Alerts every living enemy within `hitRadius` (default 12.5u) of `hitEnemy` OR within
   * `playerRadius` (default 8.0u) of `attacker` so neighboring monsters sprint in to surround the player.
   * Returns the array of newly alerted allies (for popping crisp red `!` indicators).
   */
  static alertNearbyAllies(
    hitEnemy: Enemy,
    attacker: Entity,
    allEnemies: readonly Enemy[],
    hitRadius = 12.5,
    playerRadius = 8.0,
  ): Enemy[] {
    const newlyAlerted: Enemy[] = [];
    const hitRadSq = hitRadius * hitRadius;
    const playerRadSq = playerRadius * playerRadius;

    for (const mate of allEnemies) {
      if (mate === hitEnemy || !mate.alive || mate.isDying || mate.isBoss) continue;
      const dHitX = mate.position.x - hitEnemy.position.x;
      const dHitZ = mate.position.z - hitEnemy.position.z;
      const dPlyX = mate.position.x - attacker.position.x;
      const dPlyZ = mate.position.z - attacker.position.z;
      if (dHitX * dHitX + dHitZ * dHitZ <= hitRadSq || dPlyX * dPlyX + dPlyZ * dPlyZ <= playerRadSq) {
        const wasIdle = mate.alertToCombat(12.0);
        if (wasIdle) {
          newlyAlerted.push(mate);
        }
      }
    }
    return newlyAlerted;
  }

  override dispose(): void {
    super.dispose();
    const extras = [
      this.telegraphMesh,
      this.telegraphFillMesh,
      this.outerTelegraphMesh,
      this.chargeLineMesh,
      this.chargeLineFillMesh,
      this.bossAuraMesh,
    ];
    for (const m of extras) {
      if (!m) continue;
      m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material.dispose();
      }
    }
  }

  override enterBreak(): void {
    super.enterBreak();
    this.aiState = 'chase';
    this.stateTimer = 0;
    this.hideTelegraphs();
    this.sprite.play('hurt', { fps: 4, loop: true, restart: true });
  }

  private playLocomotionMotion(desired: 'idle' | 'walk' | 'hurt', fps: number): void {
    if (desired !== this.locomotionAnimState) {
      // Allow immediate entry into hurt, but enforce a short hold between idle/walk transitions
      const canSwitch = desired === 'hurt' || this.locomotionHoldTimer <= 0;
      if (canSwitch) {
        this.locomotionAnimState = desired;
        this.locomotionHoldTimer = desired === 'hurt' ? 0.14 : 0.16;
      }
    }
    this.sprite.play(this.locomotionAnimState, { fps, loop: true });
  }

  private hideTelegraphs(): void {
    this.telegraphMesh.visible = false;
    this.telegraphFillMesh.visible = false;
    this.chargeLineMesh.visible = false;
    this.chargeLineFillMesh.visible = false;
    if (this.outerTelegraphMesh) {
      this.outerTelegraphMesh.visible = false;
    }
  }

  updateEnemy(
    dt: number,
    party: Entity[],
    camera: THREE.Camera,
    world: WorldManager,
    allEnemies?: readonly Enemy[],
  ): EnemyAttackEvent | null {
    if (!this.alive) {
      this.hideTelegraphs();
      this.velocity.set(0, 0, 0);
      this.updateBase(dt, camera, world);
      return null;
    }

    if (this.warCryBuffTimer > 0) {
      this.warCryBuffTimer = Math.max(0, this.warCryBuffTimer - dt);
    }
    if (this.socialAggroTimer > 0) {
      this.socialAggroTimer = Math.max(0, this.socialAggroTimer - dt);
    }
    if (this.locomotionHoldTimer > 0) {
      this.locomotionHoldTimer = Math.max(0, this.locomotionHoldTimer - dt);
    }

    // Handle smooth respawn fade-in animation before engaging AI
    if (this.spawnFadeTimer > 0) {
      this.spawnFadeTimer = Math.max(0, this.spawnFadeTimer - dt);
      const t = 1 - this.spawnFadeTimer / Math.max(0.01, this.spawnFadeDuration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.sprite.setFadeOpacity(eased);
      this.sprite.setScaleMultiplier(0.75 + 0.25 * eased, 0.35 + 0.65 * eased);
      if (this.spawnFadeTimer <= 0) {
        this.sprite.setFadeOpacity(1);
        this.sprite.setScaleMultiplier(1, 1);
      }
      this.velocity.set(0, 0, 0);
      this.sprite.play('idle', { fps: 5, loop: true });
      this.updateBase(dt, camera, world);
      return null;
    }

    if (this.bossAuraMesh) {
      const auraPulse = 1 + Math.sin(this.animTime * 3.4) * 0.07;
      this.bossAuraMesh.scale.setScalar(auraPulse);
      this.bossAuraMesh.rotation.z = this.animTime * 0.55;
    }

    let attackEvent: EnemyAttackEvent | null = null;

    if (this.isBroken || this.status.isIncapacitated()) {
      this.velocity.set(0, 0, 0);
      this.hideTelegraphs();
      this.sprite.play('hurt', { fps: 4, loop: true });
      this.updateBase(dt, camera, world);
      return null;
    }

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.isBoss && this.heavySkillCooldown > 0) {
      this.heavySkillCooldown = Math.max(0, this.heavySkillCooldown - dt);
    }

    // Proximity aggro (6.0-7.5u for regular mobs so players can watch patrols safely) & clean leash (15-18u)
    const aggroRange = this.isBoss ? 11.5 : this.behavior === 'ranged' ? 7.5 : 6.8;
    const leashRange = this.isBoss ? 24.0 : 17.5;
    const distFromHome = this.position.distanceTo(this.spawnOrigin);

    let target: Entity | null = null;
    let bestDist = Infinity;
    if (!world.currentZone.isSafeZone && distFromHome <= leashRange) {
      for (const member of party) {
        if (!member.alive) continue;
        const d = this.position.distanceTo(member.position);
        const engaged = (this.wasInCombat || this.hp < this.maxHp || this.socialAggroTimer > 0) && d < leashRange * 0.95;
        if (!engaged && d > aggroRange) continue;
        if (d < bestDist) {
          bestDist = d;
          target = member;
        }
      }
    }

    // Immediate proximity aggro transition: cancel PATROL/IDLE and flag crisp red `!` alert
    if (target && !this.wasInCombat) {
      this.wasInCombat = true;
      this.pendingAggroAlert = true;
      this.roamState = 'idle';
      this.aiState = 'chase';
    }

    // Continuous Social Aggro relay: alerted monsters pull neighboring allies within 12.0 world units
    if (target && !this.isBoss && allEnemies && allEnemies.length > 1) {
      const socialRadiusSq = 12.0 * 12.0;
      for (const mate of allEnemies) {
        if (mate === this || !mate.alive || mate.isBoss || mate.socialAggroTimer > 3.5) continue;
        const dx = mate.position.x - this.position.x;
        const dz = mate.position.z - this.position.z;
        if (dx * dx + dz * dz <= socialRadiusSq) {
          mate.socialAggroTimer = 10.0;
        }
      }
    }

    if (!target) {
      this.wasInCombat = false;
      this.socialAggroTimer = 0;
      this.aiState = 'chase';
      this.hideTelegraphs();

      const speedMult = this.status.getSpeedMultiplier();
      const maxTerritoryRadius = this.isBoss ? 5.2 : 7.2;

      // If leashed far outside territory, return home first before resuming independent patrol
      if (distFromHome > maxTerritoryRadius + 1.2) {
        this.roamState = 'return';
      } else if (this.roamState === 'return' && distFromHome <= maxTerritoryRadius * 0.72) {
        this.roamState = 'idle';
        this.roamTimer = 1.5 + Math.random() * 2.5;
      }

      if (this.roamState === 'return') {
        const toHome = _tmpDir.subVectors(this.spawnOrigin, this.position);
        toHome.y = 0;
        const homeDist = toHome.length();
        if (homeDist > 0.2) {
          const returnSpeed = Math.max(2.6, this.moveSpeed * 0.92) * speedMult;
          this.facingDir.copy(toHome).divideScalar(homeDist);
          this.velocity.copy(this.facingDir).multiplyScalar(returnSpeed);
          this.playLocomotionMotion('walk', this.isBoss ? 6 : 8);
          if (this.hp < this.maxHp) {
            this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.1 * dt);
          }
        } else {
          this.roamState = 'idle';
          this.roamTimer = 1.5 + Math.random() * 3.0;
          this.velocity.set(0, 0, 0);
          this.playLocomotionMotion('idle', 4.5);
        }
      } else if (this.roamState === 'patrol') {
        const toWp = _tmpDir.subVectors(this.patrolTarget, this.position);
        toWp.y = 0;
        const wpDist = toWp.length();

        // Check stuck condition (> 1.5s without meaningful progress)
        this.patrolStuckTimer += dt;
        const movedSinceCheck = Math.hypot(
          this.position.x - this.lastPatrolCheckPos.x,
          this.position.z - this.lastPatrolCheckPos.z,
        );
        if (movedSinceCheck >= 0.35) {
          this.lastPatrolCheckPos.copy(this.position);
          this.patrolStuckTimer = 0;
        }

        if (wpDist <= 0.45 || this.patrolStuckTimer > 1.5) {
          // Arrived at waypoint or blocked -> pause naturally in IDLE for 1.5s-4.5s
          this.roamState = 'idle';
          this.roamTimer = 1.5 + Math.random() * 3.0;
          this.patrolStuckTimer = 0;
          this.velocity.set(0, 0, 0);
          this.playLocomotionMotion('idle', 4.5);
        } else {
          const patrolSpeed = Math.max(1.1, this.moveSpeed * this.patrolSpeedFactor) * speedMult;
          this.facingDir.copy(toWp).divideScalar(wpDist);
          this.velocity.copy(this.facingDir).multiplyScalar(patrolSpeed);
          this.playLocomotionMotion('walk', this.isBoss ? 5.2 : 6.2);
          if (this.hp < this.maxHp) {
            this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.05 * dt);
          }
        }
      } else {
        // IDLE pause between randomized patrol legs
        this.velocity.set(0, 0, 0);
        this.playLocomotionMotion('idle', 4.5);
        if (this.hp < this.maxHp) {
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.06 * dt);
        }
        this.roamTimer -= dt;
        if (this.roamTimer <= 0) {
          if (this.pickRandomPatrolWaypoint(world, allEnemies)) {
            this.roamState = 'patrol';
          } else {
            this.roamTimer = 1.5 + Math.random() * 2.5;
          }
        }
      }

      // Personal-space separation (>= 5.5u) during IDLE & PATROL so roaming monsters stay spread out
      if (allEnemies && allEnemies.length > 1) {
        let roamSepX = 0;
        let roamSepZ = 0;
        for (const other of allEnemies) {
          if (other === this || !other.alive || other.wasInCombat) continue;
          const dx = this.position.x - other.position.x;
          const dz = this.position.z - other.position.z;
          const minRoamSep = Math.max(5.8, this.radius + other.radius + 4.5);
          const dSq = dx * dx + dz * dz;
          if (dSq > 0.0001 && dSq < minRoamSep * minRoamSep) {
            const d = Math.sqrt(dSq);
            const push = ((minRoamSep - d) / minRoamSep) * 3.6;
            roamSepX += (dx / d) * push;
            roamSepZ += (dz / d) * push;
          }
        }
        if (roamSepX !== 0 || roamSepZ !== 0) {
          this.velocity.x += roamSepX;
          this.velocity.z += roamSepZ;
        }
      }

      this.updateBase(dt, camera, world);
      return null;
    }

    const toTarget = _tmpDir.subVectors(target.position, this.position);
    toTarget.y = 0;
    const dist = toTarget.length();
    if (dist > 0.35 && this.aiState !== 'charge' && this.aiState !== 'attack' && this.aiState !== 'windup') {
      this.facingDir.copy(toTarget).divideScalar(dist);
    }

    const speedMult = this.status.getSpeedMultiplier();
    const chaseBoost = this.socialAggroTimer > 0 && !this.isBoss ? 1.14 : 1.0;
    const baseSpeed = this.moveSpeed * speedMult * chaseBoost;
    const isHurt = this.hurtAnimTimer > 0.05;

    if (this.aiState === 'chase') {
      this.hideTelegraphs();

      if (this.behavior === 'ranged') {
        if (dist <= this.attackRange && this.attackCooldown <= 0) {
          this.beginWindup('ranged', 0.52, toTarget, dist, camera, 5.5);
        } else if (dist < 4.0) {
          // Ranged mobs softly step back if player closes in while on cooldown
          this.velocity.copy(toTarget).normalize().multiplyScalar(-baseSpeed * 0.65);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 8);
        } else if (dist > this.attackRange * 0.8) {
          this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 8.5);
        } else {
          this.velocity.set(0, 0, 0);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 5);
        }
      } else if (this.behavior === 'charger') {
        if (dist <= this.attackRange && dist >= 2.6 && this.attackCooldown <= 0) {
          // Telegraph red-line dash attack!
          this.beginWindup('charge', 0.62, toTarget, dist, camera, 4.0);
        } else if (dist < 2.6 && this.attackCooldown <= 0) {
          this.beginWindup('melee', 0.42, toTarget, dist, camera, 5.5);
        } else if (dist > Math.max(1.55, this.radius + target.radius + 0.25)) {
          this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 9.5);
        } else {
          this.velocity.set(0, 0, 0);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 5);
        }
      } else if (this.behavior === 'tank-aoe') {
        if (dist <= this.attackRange + 0.4 && this.attackCooldown <= 0) {
          this.beginWindup('tank-slam', 0.84, toTarget, dist, camera, 2.6);
        } else if (dist > Math.max(1.85, this.radius + target.radius + 0.3)) {
          this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 6.5);
        } else {
          this.velocity.set(0, 0, 0);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 4.5);
        }
      } else if (this.behavior === 'boss-warlord') {
        const enraged = this.isEnraged;
        if (this.heavySkillCooldown <= 0 && this.attackCooldown <= 0 && dist <= 11.2) {
          const useLine = this.heavyToggleIndex % 2 === 1 && dist > 3.2;
          this.heavyToggleIndex++;
          this.heavySkillCooldown = enraged ? 4.4 : 6.2;
          this.pendingHeavyTelegraphNotice = true;
          this.lockedTelegraphOrigin.copy(this.position);
          if (useLine) {
            this.beginWindup('boss-heavy-line', enraged ? 1.3 : 1.48, toTarget, dist, camera, 1.8);
          } else {
            this.beginWindup('boss-heavy-slam', enraged ? 1.32 : 1.52, toTarget, dist, camera, 1.8);
          }
        } else {
          const pattern = this.bossPatternIndex % 3;
          if (pattern === 2 && dist <= 9.5 && this.attackCooldown <= 0) {
            this.beginWindup('boss-warcry', 0.72, toTarget, dist, camera, 2.2);
          } else if (pattern === 1 && dist > 4.2 && dist < 12.0 && this.attackCooldown <= 0) {
            this.beginWindup('charge', 0.68, toTarget, dist, camera, 2.2);
          } else if (dist <= this.attackRange && this.attackCooldown <= 0) {
            this.beginWindup('boss-slam', 0.84, toTarget, dist, camera, 1.9);
          } else if (dist > Math.max(2.3, this.radius + target.radius + 0.35)) {
            this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
            this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 6.5);
          } else {
            this.velocity.set(0, 0, 0);
            this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 4.5);
          }
        }
      } else if (this.behavior === 'boss-ignis') {
        // Ignis Overlord (Lv. 50 Zone Boss) — 3 telegraphed attacks requiring active manual dodging:
        // 1. Magma Eruption (boss-heavy-slam): 1.25s wind-up (1.0s Phase 2 < 40% HP)
        // 2. Inferno Cleave (boss-heavy-line): 1.15s wind-up (0.95s Phase 2)
        // 3. Phase 2 (< 40% HP) Ring of Fire Pulse (guardian-storm): 1.0s wind-up
        const phase2 = this.isEnraged;
        if (this.heavySkillCooldown <= 0 && this.attackCooldown <= 0 && dist <= 13.0) {
          const cycle = this.heavyToggleIndex % (phase2 ? 3 : 2);
          this.heavyToggleIndex++;
          this.heavySkillCooldown = phase2 ? 3.8 : 5.2;
          this.pendingHeavyTelegraphNotice = true;
          this.lockedTelegraphOrigin.copy(this.position);
          if (cycle === 2 && phase2) {
            this.beginWindup('guardian-storm', 1.0, toTarget, dist, camera, 2.0);
          } else if (cycle === 1 && dist > 3.0) {
            this.beginWindup('boss-heavy-line', phase2 ? 0.95 : 1.15, toTarget, dist, camera, 2.0);
          } else {
            this.beginWindup('boss-heavy-slam', phase2 ? 1.0 : 1.25, toTarget, dist, camera, 2.0);
          }
        } else {
          const pattern = this.bossPatternIndex % 3;
          if (pattern === 0 && dist <= 11.5 && this.attackCooldown <= 0) {
            this.beginWindup('ranged', 0.6, toTarget, dist, camera, 2.6);
          } else if (dist <= this.attackRange + 0.5 && this.attackCooldown <= 0) {
            this.beginWindup('boss-slam', 0.78, toTarget, dist, camera, 2.1);
          } else if (dist > Math.max(2.5, this.radius + target.radius + 0.35)) {
            this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
            this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 6.5);
          } else {
            this.velocity.set(0, 0, 0);
            this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 4.5);
          }
        }
      } else if (this.behavior === 'boss-guardian') {
        const enraged = this.isEnraged;
        if (this.heavySkillCooldown <= 0 && this.attackCooldown <= 0 && dist <= 12.0) {
          const useLine = this.heavyToggleIndex % 2 === 1 && dist > 3.5;
          this.heavyToggleIndex++;
          this.heavySkillCooldown = enraged ? 4.2 : 5.8;
          this.pendingHeavyTelegraphNotice = true;
          this.lockedTelegraphOrigin.copy(this.position);
          if (useLine) {
            this.beginWindup('boss-heavy-line', enraged ? 1.28 : 1.45, toTarget, dist, camera, 1.8);
          } else {
            this.beginWindup('boss-heavy-slam', enraged ? 1.32 : 1.5, toTarget, dist, camera, 1.8);
          }
        } else {
          const pattern = this.bossPatternIndex % 3;
          if (pattern === 0 && dist <= 9.5 && this.attackCooldown <= 0) {
            this.beginWindup('guardian-storm', 1.05, toTarget, dist, camera, 1.8);
          } else if (pattern === 1 && dist <= 13.5 && this.attackCooldown <= 0) {
            this.beginWindup('ranged', 0.66, toTarget, dist, camera, 2.4);
          } else if (dist <= this.attackRange + 0.5 && this.attackCooldown <= 0) {
            this.beginWindup('boss-slam', 0.88, toTarget, dist, camera, 1.9);
          } else if (dist > Math.max(2.5, this.radius + target.radius + 0.35)) {
            this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
            this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 6.0);
          } else {
            this.velocity.set(0, 0, 0);
            this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 4.5);
          }
        }
      } else {
        // Standard melee: allow 4-6 alerted packmates to surround & swing simultaneously within 1.6-2.2u
        const effectiveReach = Math.max(this.attackRange, 2.05);
        const meleeStopDist = Math.max(1.45, Math.min(effectiveReach * 0.86, this.radius + target.radius + 0.35));
        if (dist <= effectiveReach && this.attackCooldown <= 0) {
          this.beginWindup('melee', 0.38, toTarget, dist, camera, 5.8);
        } else if (dist > meleeStopDist) {
          this.velocity.copy(toTarget).normalize().multiplyScalar(baseSpeed);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'walk', 9);
        } else {
          this.velocity.set(0, 0, 0);
          this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 5);
        }
      }
    } else if (this.aiState === 'windup') {
      this.velocity.set(0, 0, 0);
      const pulse = 0.56 + Math.sin(this.animTime * 24) * 0.28;
      const progress = Math.max(0.05, Math.min(1, 1 - this.stateTimer / Math.max(0.05, this.windupDuration)));

      if (this.windupIntent === 'charge' || this.windupIntent === 'boss-heavy-line') {
        const yaw = Math.atan2(this.chargeDir.x, this.chargeDir.z);
        this.chargeLineMesh.visible = true;
        this.chargeLineMesh.rotation.y = yaw;
        (this.chargeLineMesh.material as THREE.MeshBasicMaterial).opacity =
          this.windupIntent === 'boss-heavy-line' ? Math.min(0.88, pulse * 1.15) : pulse;

        if (this.windupIntent === 'boss-heavy-line') {
          this.chargeLineFillMesh.visible = true;
          this.chargeLineFillMesh.rotation.y = yaw;
          this.chargeLineFillMesh.scale.set(1, 1, progress);
          (this.chargeLineFillMesh.material as THREE.MeshBasicMaterial).opacity = 0.32 + progress * 0.46;
        }
      } else if (this.windupIntent === 'boss-heavy-slam') {
        this.telegraphMesh.visible = true;
        (this.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.95, pulse * 1.25);
        this.telegraphFillMesh.visible = true;
        this.telegraphFillMesh.scale.setScalar(progress);
        (this.telegraphFillMesh.material as THREE.MeshBasicMaterial).opacity = 0.28 + progress * 0.48;
      } else if (this.windupIntent === 'guardian-storm') {
        this.telegraphMesh.visible = true;
        (this.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
        this.telegraphFillMesh.visible = true;
        this.telegraphFillMesh.scale.setScalar(progress);
        (this.telegraphFillMesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + progress * 0.38;
        if (this.outerTelegraphMesh) {
          this.outerTelegraphMesh.visible = true;
          (this.outerTelegraphMesh.material as THREE.MeshBasicMaterial).opacity = pulse * 0.92;
        }
      } else if (this.windupIntent !== 'ranged') {
        this.telegraphMesh.visible = true;
        (this.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
      }

      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.hideTelegraphs();
        attackEvent = this.resolveWindupExecution(camera);
      }
    } else if (this.aiState === 'charge') {
      this.facingDir.copy(this.chargeDir);
      this.sprite.play('walk', { fps: 14, loop: true });
      const dashSpeed = this.isBoss ? 12.2 : this.archetypeId === 'shadow_wolf' ? 13.4 : 11.4;
      this.velocity.copy(this.chargeDir).multiplyScalar(dashSpeed * speedMult);
      this.stateTimer -= dt;

      const hitDist = this.isBoss ? 2.5 : 1.75;
      if (dist < hitDist) {
        attackEvent = {
          attacker: this,
          type: this.isBoss ? 'boss-charge' : 'charger-dash',
          origin: this.position.clone(),
          direction: this.chargeDir.clone(),
          radius: hitDist + 0.25,
          damage: Math.round(this.getEffectiveDamage() * (this.isBoss ? 0.9 : 1.15)),
          knockback: this.isBoss ? 12.5 : 9.0,
        };
        this.aiState = 'recover';
        this.stateTimer = this.isBoss ? 0.68 : 0.55;
        this.attackCooldown = this.isBoss ? 2.0 : 2.3;
      } else if (this.stateTimer <= 0) {
        this.aiState = 'recover';
        this.stateTimer = 0.55;
        this.attackCooldown = this.isBoss ? 1.85 : 2.0;
      }
    } else if (this.aiState === 'attack') {
      const isSkillIntent =
        (this.windupIntent === 'tank-slam' ||
          this.windupIntent === 'boss-warcry' ||
          this.windupIntent === 'guardian-storm' ||
          this.windupIntent === 'boss-heavy-slam' ||
          this.windupIntent === 'boss-heavy-line' ||
          this.windupIntent === 'ranged') &&
        this.sprite.hasMotion('skill');
      this.sprite.play(isSkillIntent ? 'skill' : 'attack', {
        fps: this.isBoss ? 9.5 : 10,
        loop: false,
      });
      this.velocity.set(0, 0, 0);
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        const wasHeavyBoss =
          this.windupIntent === 'boss-heavy-slam' || this.windupIntent === 'boss-heavy-line';
        this.aiState = 'recover';
        this.stateTimer = wasHeavyBoss
          ? 1.25
          : this.isBoss
            ? 0.65
            : this.behavior === 'ranged'
              ? 0.38
              : 0.32;
        this.attackCooldown = wasHeavyBoss
          ? 1.45
          : this.isBoss
            ? 1.55
            : this.behavior === 'tank-aoe'
              ? 1.45
              : this.behavior === 'ranged'
                ? 1.25
                : 0.82;
      }
    } else if (this.aiState === 'recover') {
      this.velocity.set(0, 0, 0);
      this.playLocomotionMotion(isHurt ? 'hurt' : 'idle', 5);
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.aiState = 'chase';
      }
    }

    // Clean boids separation + angular surround steering so 4-6 packmates encircle & hit simultaneously
    if (this.aiState === 'chase' && allEnemies && allEnemies.length > 1) {
      let sepX = 0;
      let sepZ = 0;
      for (const other of allEnemies) {
        if (other === this || !other.alive) continue;
        const dx = this.position.x - other.position.x;
        const dz = this.position.z - other.position.z;
        const minSep = this.radius + other.radius + 0.28;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = ((minSep - d) / minSep) * 2.5;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
      }
      if (!this.isBoss && this.behavior !== 'ranged' && dist > 1.35 && dist < 5.5) {
        const perpX = -toTarget.z / Math.max(0.1, dist);
        const perpZ = toTarget.x / Math.max(0.1, dist);
        const sideBias = Math.sin(this.surroundAngleOffset) * 1.1;
        sepX += perpX * sideBias;
        sepZ += perpZ * sideBias;
      }
      this.velocity.x += sepX;
      this.velocity.z += sepZ;
    }

    this.updateBase(dt, camera, world);
    return attackEvent;
  }

  public consumeTelegraphChime(): boolean {
    if (!this.pendingTelegraphChime) return false;
    this.pendingTelegraphChime = false;
    return true;
  }

  private beginWindup(
    intent: WindupIntent,
    duration: number,
    toTarget: THREE.Vector3,
    dist: number,
    camera: THREE.Camera,
    fps: number,
  ): void {
    this.aiState = 'windup';
    this.windupIntent = intent;
    if (
      intent === 'boss-heavy-slam' ||
      intent === 'boss-heavy-line' ||
      intent === 'guardian-storm'
    ) {
      this.pendingTelegraphChime = true;
    }
    this.windupDuration = Math.max(0.1, duration);
    this.stateTimer = duration;
    this.velocity.set(0, 0, 0);
    if (dist > 0.01) {
      this.chargeDir.copy(toTarget).divideScalar(dist);
      this.setFacingDirection(this.chargeDir, camera);
    }
    const useSkillSheet =
      (intent === 'tank-slam' ||
        intent === 'boss-warcry' ||
        intent === 'guardian-storm' ||
        intent === 'boss-heavy-slam' ||
        intent === 'boss-heavy-line' ||
        intent === 'charge' ||
        intent === 'ranged') &&
      this.sprite.hasMotion('skill');
    this.sprite.play(useSkillSheet ? 'skill' : 'attack', { fps, loop: false, restart: true });
  }

  private resolveWindupExecution(camera: THREE.Camera): EnemyAttackEvent | null {
    if (this.windupIntent === 'charge') {
      this.aiState = 'charge';
      this.stateTimer = this.isBoss ? 0.62 : 0.48;
      if (this.isBoss) this.bossPatternIndex++;
      this.setFacingDirection(this.chargeDir, camera);
      this.sprite.play('walk', { fps: 14, loop: true });
      return null;
    }

    this.aiState = 'attack';
    this.stateTimer = 0.28;
    if (this.isBoss) this.bossPatternIndex++;
    this.sprite.setFrameColumn(2);

    const dmg = this.getEffectiveDamage();

    if (this.windupIntent === 'ranged') {
      return {
        attacker: this,
        type: 'enemy-projectile',
        origin: this.position.clone().add(new THREE.Vector3(0, this.height * 0.56, 0)),
        direction: this.chargeDir.clone(),
        projectileKind: this.projectileKind ?? 'lightning',
        radius: 0.48,
        damage: dmg,
        knockback: 4.5,
      };
    }

    if (this.windupIntent === 'tank-slam') {
      const isGolem = this.archetypeId === 'crystal_golem';
      return {
        attacker: this,
        type: 'tank-slam',
        origin: this.position.clone(),
        radius: isGolem ? 4.1 : 3.55,
        damage: Math.round(dmg * 1.18),
        knockback: isGolem ? 14.5 : 9.5,
      };
    }

    if (this.windupIntent === 'boss-warcry') {
      this.warCryBuffTimer = 6.5;
      return {
        attacker: this,
        type: 'boss-warcry',
        origin: this.position.clone(),
        radius: 5.2,
        damage: Math.round(dmg * 0.65),
        knockback: 11.0,
      };
    }

    if (this.windupIntent === 'guardian-storm') {
      return {
        attacker: this,
        type: 'guardian-storm',
        origin: this.position.clone(),
        radius: 4.5,
        outerRadius: 8.3,
        damage: Math.round(dmg * 1.18),
        knockback: 13.5,
      };
    }

    if (this.windupIntent === 'boss-heavy-slam') {
      const heavyRadius = this.behavior === 'boss-guardian' ? 5.6 : 5.2;
      return {
        attacker: this,
        type: 'boss-heavy-slam',
        origin: this.lockedTelegraphOrigin.clone(),
        radius: heavyRadius,
        isHeavyBossTelegraph: true,
        heavyMaxHpPct: this.behavior === 'boss-guardian' ? 0.72 : 0.68,
        damage: Math.round(dmg * 2.2),
        knockback: 16.5,
      };
    }

    if (this.windupIntent === 'boss-heavy-line') {
      return {
        attacker: this,
        type: 'boss-heavy-line',
        origin: this.lockedTelegraphOrigin.clone(),
        direction: this.chargeDir.clone(),
        radius: 1.6,
        lineLength: 11.5,
        lineWidth: 3.2,
        isHeavyBossTelegraph: true,
        heavyMaxHpPct: this.behavior === 'boss-guardian' ? 0.75 : 0.72,
        damage: Math.round(dmg * 2.35),
        knockback: 17.0,
      };
    }

    if (this.windupIntent === 'boss-slam') {
      return {
        attacker: this,
        type: 'boss-slam',
        origin: this.position.clone(),
        radius: 4.25,
        damage: dmg,
        knockback: 13.0,
      };
    }

    // Default melee slash
    return {
      attacker: this,
      type: 'goblin-slash',
      origin: this.position.clone(),
      radius: Math.max(1.85, this.attackRange + 0.15),
      damage: dmg,
      knockback: 6.2,
    };
  }
}

const _tmpDir = new THREE.Vector3();
