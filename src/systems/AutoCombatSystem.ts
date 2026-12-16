import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { WorldManager } from '../world/WorldManager';
import {
  computeNavPath2D,
  PostKillLootController,
  type AutoNavHudState,
  type NavPoint2D,
} from './AutoNavigationSystem';
import type { LootSystem } from './LootSystem';
import {
  getActiveAutoSlots,
  type AutoSettingsConfig,
  type AutoSlotEntry,
} from './AutoSettings';
import { getSkillDef } from './SkillsSystem';
import { ZONE_ROSTERS } from './SpawnerSystem';

export interface AutoCombatStepResult {
  moveDir: THREE.Vector3 | null;
  aimDir: THREE.Vector3 | null;
  lockedTarget: Enemy | null;
  triggerBasicAttack: boolean;
  triggerSkillSlot: 0 | 1 | 2 | null;
  toastMessage?: string;
}

const IDLE_RESULT: AutoCombatStepResult = {
  moveDir: null,
  aimDir: null,
  lockedTarget: null,
  triggerBasicAttack: false,
  triggerSkillSlot: null,
};

/**
 * Dedicated Full-Map Auto-Combat State Machine:
 * - Full current hunting map search range with 2D A* obstacle-avoiding pathfinding.
 * - Tracks every monster that hits the player in `aggroAttackers`.
 * - Strict Target Locking & Priority:
 *   1. Finish `currentTarget` first — never switch mid-fight while actively attacking it.
 *   2. Instant Retaliation when idle or walking to a far monster (not yet attacking) if hit first.
 *   3. Next target after current target dies:
 *      - Priority 1: Lowest current HP monster in `aggroAttackers` (tie-broken by closest distance).
 *      - Priority 2: Nearest alive monster across the entire current map.
 * - Class-appropriate engagement range (melee vs ranged) + active skill weaving + Support Sacred Heal.
 * - Seamless manual movement override (pauses auto-walk while WASD/Joystick is held, resumes on release).
 */
export class AutoCombatSystem {
  private enabled = false;
  private currentTarget: Enemy | null = null;
  private hasAttackedCurrentTarget = false;
  public readonly aggroAttackers = new Set<Enemy>();
  private readonly lootCtrl = new PostKillLootController();

  private waypoints: NavPoint2D[] = [];
  private waypointIndex = 0;
  private activeTargetPoint: NavPoint2D | null = null;

  private repathTimer = 0;
  private lastGoalX = Infinity;
  private lastGoalZ = Infinity;
  private stuckCheckTimer = 0;
  private lastProgressX = 0;
  private lastProgressZ = 0;
  private manualPauseTimer = 0;

  private readonly outDir = new THREE.Vector3();
  private readonly outAim = new THREE.Vector3();

  get isEnabled(): boolean {
    return this.enabled;
  }

  get target(): Enemy | null {
    return this.currentTarget;
  }

  get isAttackingCurrentTarget(): boolean {
    return this.hasAttackedCurrentTarget && Boolean(this.currentTarget?.alive);
  }

  get isLooting(): boolean {
    return this.enabled && this.lootCtrl.isLooting;
  }

  get currentLootDropId(): string | null {
    return this.lootCtrl.currentDropId;
  }

  get skippedLootDropIds(): ReadonlySet<string> {
    return this.lootCtrl.skippedDropIds;
  }

  get fullBagSkippedLootIds(): ReadonlySet<string> {
    return this.lootCtrl.fullBagSkippedIds;
  }

  /** Toggle Auto-Combat ON/OFF with Safe Zone guard */
  toggle(
    world: WorldManager,
    playerPos?: THREE.Vector3,
  ): { ok: boolean; enabled: boolean; message?: string } {
    if (this.enabled) {
      this.disable(false);
      return { ok: true, enabled: false };
    }

    if (world.currentZone.isSafeZone) {
      this.disable(true);
      return {
        ok: false,
        enabled: false,
        message: 'No monsters in Town — enter a Hunting Zone to use Auto-Combat',
      };
    }

    this.enabled = true;
    this.manualPauseTimer = 0;
    this.clearPath();
    if (playerPos) {
      this.resetStuckMonitor(playerPos);
    }
    return { ok: true, enabled: true };
  }

  /** Cleanly turn Auto-Combat OFF */
  disable(clearAggro = false): boolean {
    const wasEnabled = this.enabled;
    this.enabled = false;
    this.currentTarget = null;
    this.hasAttackedCurrentTarget = false;
    this.manualPauseTimer = 0;
    this.clearPath();
    this.lootCtrl.interrupt();
    if (clearAggro) {
      this.aggroAttackers.clear();
      this.lootCtrl.resetAll();
    }
    return wasEnabled;
  }

  /** Reset attacker set, loot skip state & pathfinding on zone change; auto-turn OFF if entering Safe Zone (Town) */
  onZoneChanged(world: WorldManager): void {
    this.aggroAttackers.clear();
    this.currentTarget = null;
    this.hasAttackedCurrentTarget = false;
    this.manualPauseTimer = 0;
    this.clearPath();
    this.lootCtrl.resetAll();
    if (world.currentZone.isSafeZone) {
      this.enabled = false;
    }
  }

  /**
   * Hook called whenever any monster hits the player.
   * - Always records `attacker` in `aggroAttackers`.
   * - Rule 1: If already actively attacking an alive `currentTarget` (or currently finishing post-kill LOOTING),
   *   do NOT switch mid-fight/mid-loot — record `attacker` for Priority 1 lowest-HP retaliation next!
   * - Rule 2: If idle or walking to a far monster (not yet attacking), immediately switch to `attacker` and retaliate.
   */
  onPlayerDamaged(attacker: Enemy | null | undefined, autoRetaliate = true): void {
    if (!attacker || !attacker.alive) return;
    if (!autoRetaliate) return;
    this.aggroAttackers.add(attacker);

    if (!this.enabled) return;

    // Finish collecting immediate post-kill loot before retaliating against recorded aggroAttackers
    if (this.lootCtrl.isLooting) {
      return;
    }

    // Rule 1: Finish current target first (no mid-fight switching)
    if (this.currentTarget && this.currentTarget.alive && this.hasAttackedCurrentTarget) {
      return;
    }

    // Rule 2: Instant retaliation when not actively attacking another monster
    if (this.currentTarget !== attacker) {
      this.currentTarget = attacker;
      this.hasAttackedCurrentTarget = false;
      this.clearPath();
    }
  }

  /** Marks `currentTarget` as actively engaged once the player deals damage to it */
  onPlayerHitEnemy(enemy: Enemy): void {
    if (this.enabled && this.currentTarget === enemy && enemy.alive) {
      this.hasAttackedCurrentTarget = true;
    }
  }

  /**
   * Remove dead monsters from `aggroAttackers`, release target lock if `currentTarget` died,
   * and immediately enter the post-kill `LOOTING` phase so dropped items are collected before moving on!
   */
  onEnemyKilled(enemy: Enemy, autoLoot = true): void {
    this.aggroAttackers.delete(enemy);
    const wasCurrentTarget = this.currentTarget === enemy;
    if (wasCurrentTarget) {
      this.currentTarget = null;
      this.hasAttackedCurrentTarget = false;
      this.clearPath();
    }
    // Enter LOOTING right after finishing our target (or when idle / already looting);
    // if still locked on another alive target (AoE side-kill), finish current target first and sweep all drops after!
    if (autoLoot && this.enabled && (wasCurrentTarget || !this.currentTarget || !this.currentTarget.alive)) {
      this.lootCtrl.beginPostKillLoot(enemy.position);
    }
  }

  /** Pause auto-walk & interrupt LOOTING while manual WASD / Joystick movement is held */
  notifyManualMovement(): void {
    this.manualPauseTimer = 0.22;
    this.clearPath();
    this.lootCtrl.interrupt();
  }

  /**
   * Rule 3: Select next target when `currentTarget` is null / dead.
   * - Priority 1: Lowest current HP alive monster in `aggroAttackers` (tie-broken by closest distance).
   * - Priority 2: Nearest alive monster across the entire current map.
   */
  selectNextTarget(
    playerPos: THREE.Vector3,
    enemies: readonly Enemy[],
    autoRetaliate = true,
  ): Enemy | null {
    this.pruneDeadAttackers(enemies);

    // Priority 1: Retaliate against aggroed attackers (Lowest HP first, tie-broken by closest distance)
    if (autoRetaliate && this.aggroAttackers.size > 0) {
      let bestAttacker: Enemy | null = null;
      let lowestHp = Infinity;
      let bestDist = Infinity;

      for (const attacker of this.aggroAttackers) {
        if (!attacker.alive) continue;
        const dist = Math.hypot(attacker.position.x - playerPos.x, attacker.position.z - playerPos.z);
        if (attacker.hp < lowestHp || (attacker.hp === lowestHp && dist < bestDist)) {
          lowestHp = attacker.hp;
          bestDist = dist;
          bestAttacker = attacker;
        }
      }
      if (bestAttacker) return bestAttacker;
    }

    // Priority 2: Full-map scan for the nearest alive monster
    let nearest: Enemy | null = null;
    let nearestDist = Infinity;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.position.x - playerPos.x, enemy.position.z - playerPos.z);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = enemy;
      }
    }
    return nearest;
  }

  /** Main per-frame Auto-Combat tick (with immediate Post-Kill LOOTING sub-state) */
  step(
    dt: number,
    player: Player,
    world: WorldManager,
    enemies: readonly Enemy[],
    manualMoveHeld: boolean,
    loot: LootSystem | null = null,
    autoSettings?: AutoSettingsConfig,
  ): AutoCombatStepResult {
    if (!this.enabled || !player.alive) {
      return IDLE_RESULT;
    }

    if (world.currentZone.isSafeZone) {
      this.disable(true);
      return IDLE_RESULT;
    }

    const allowSkills = autoSettings?.autoUseSkills ?? true;
    const allowLoot = autoSettings?.autoLoot ?? true;
    const allowRetaliate = autoSettings?.autoRetaliate ?? true;
    const activeAutoSlots: ReadonlyArray<AutoSlotEntry | null> = autoSettings?.autoGrid
      ? getActiveAutoSlots(autoSettings.autoGrid)
      : [{ type: 'basic_attack' }];

    const hasBasicAttackSlotted = activeAutoSlots.some((s) => s?.type === 'basic_attack');
    const slottedSkillIds: string[] = [];
    for (const s of activeAutoSlots) {
      if (s?.type === 'skill') slottedSkillIds.push(s.skillId);
    }
    const hasAnySlottedLearnedSkill =
      allowSkills && slottedSkillIds.some((id) => player.isSkillLearned(id));
    const hasAnyCombatAction = hasBasicAttackSlotted || hasAnySlottedLearnedSkill;

    this.pruneDeadAttackers(enemies);

    // Seamless manual movement override: manual WASD / Joystick takes immediate priority & interrupts LOOTING
    if (manualMoveHeld) {
      this.notifyManualMovement();
      return IDLE_RESULT;
    }

    if (this.manualPauseTimer > 0) {
      this.manualPauseTimer = Math.max(0, this.manualPauseTimer - dt);
      if (this.manualPauseTimer > 0) {
        return IDLE_RESULT;
      }
    }

    // Support Smart Auto-Heal: cast Sacred Heal automatically when HP < 60% ONLY if slotted in Auto Grid
    if (
      allowSkills &&
      player.role === 'support' &&
      player.hp / Math.max(1, player.maxHp) < 0.6 &&
      slottedSkillIds.includes('sacred_heal')
    ) {
      const healSlot = this.findReadySkillSlotById(player, 'sacred_heal');
      if (healSlot !== null) {
        return {
          moveDir: null,
          aimDir: null,
          lockedTarget: this.currentTarget,
          triggerBasicAttack: false,
          triggerSkillSlot: healSlot,
        };
      }
    }

    // Edge Case: Only potions/items slotted (zero Basic Attack & zero learned skills) → never charge into monsters!
    if (!hasAnyCombatAction) {
      this.currentTarget = null;
      this.hasAttackedCurrentTarget = false;
      this.clearPath();
      return IDLE_RESULT;
    }

    // Release target lock if currentTarget died or left active zone
    if (this.currentTarget && (!this.currentTarget.alive || !enemies.includes(this.currentTarget))) {
      const deadPos = this.currentTarget.position;
      this.aggroAttackers.delete(this.currentTarget);
      this.currentTarget = null;
      this.hasAttackedCurrentTarget = false;
      this.clearPath();
      if (allowLoot && loot) {
        this.lootCtrl.beginPostKillLoot(deadPos);
      }
    }

    // Post-Kill LOOTING Sub-State: collect nearby drops BEFORE walking away to the next monster!
    let lootToast: string | undefined;
    if (!allowLoot && this.lootCtrl.isLooting) {
      this.lootCtrl.interrupt();
    }
    if (allowLoot && !this.currentTarget && this.lootCtrl.isLooting) {
      const lootStep = this.lootCtrl.step(dt, player.position, world, loot);
      lootToast = lootStep.toastMessage;
      if (lootStep.active) {
        return {
          moveDir: lootStep.moveDir,
          aimDir: null,
          lockedTarget: null,
          triggerBasicAttack: false,
          triggerSkillSlot: null,
          toastMessage: lootToast,
        };
      }
    }

    // Acquire next target according to Priority 1 (Aggro Lowest-HP) -> Priority 2 (Nearest Full-Map)
    if (!this.currentTarget) {
      this.currentTarget = this.selectNextTarget(player.position, enemies, allowRetaliate);
      this.hasAttackedCurrentTarget = false;
      this.clearPath();
    }

    const target = this.currentTarget;

    // If every monster on the map is currently respawning, walk cleanly toward the spawn area and stand by
    if (!target) {
      const waitSpot = this.getZoneWaitSpot(world.currentZone.key);
      this.activeTargetPoint = waitSpot;
      const distWait = Math.hypot(waitSpot.x - player.position.x, waitSpot.z - player.position.z);
      if (distWait <= 3.0) {
        this.waypoints = [];
        return lootToast ? { ...IDLE_RESULT, toastMessage: lootToast } : IDLE_RESULT;
      }
      const dir = this.stepPathTo(dt, player.position, waitSpot.x, waitSpot.z, world, 0.85);
      return {
        moveDir: dir,
        aimDir: null,
        lockedTarget: null,
        triggerBasicAttack: false,
        triggerSkillSlot: null,
        toastMessage: lootToast,
      };
    }

    this.activeTargetPoint = { x: target.position.x, z: target.position.z };

    const dx = target.position.x - player.position.x;
    const dz = target.position.z - player.position.z;
    const dist = Math.hypot(dx, dz);

    // Class-appropriate engagement range (close melee vs safe ranged)
    const engageRange = player.isMeleeRole
      ? (1.9 + target.radius) * player.attackRangeMult
      : ((player.role === 'archer' ? 9.2 : 8.0) + target.radius * 0.5) * player.attackRangeMult;

    // Walk into class-appropriate range using A* obstacle-avoiding pathfinding
    if (dist > engageRange) {
      const dir = this.stepPathTo(dt, player.position, target.position.x, target.position.z, world, 0.45);
      return {
        moveDir: dir,
        aimDir: null,
        lockedTarget: target,
        triggerBasicAttack: false,
        triggerSkillSlot: null,
        toastMessage: lootToast,
      };
    }

    // Within attack range! Engage target & lock onto it until it dies (Rule 1)
    this.waypoints = [];
    this.waypointIndex = 0;
    this.hasAttackedCurrentTarget = true;

    const aimDir = dist > 0.001 ? this.outAim.set(dx / dist, 0, dz / dist) : this.outAim.set(0, 0, 1);

    // Priority 2: Slotted Skills (Row 1 -> Row 3, Left -> Right strictly in Auto Grid order)
    if (allowSkills && player.attackCooldown <= 0.05) {
      // Trigger FINISH! on Slot 0 if locked target is BREAK! and Slot 0's skill is slotted in Auto Grid
      const slot0Id = player.activeSlots[0];
      if (
        target.isBroken &&
        slot0Id &&
        slottedSkillIds.includes(slot0Id) &&
        player.isSkillLearned(slot0Id)
      ) {
        return {
          moveDir: null,
          aimDir,
          lockedTarget: target,
          triggerBasicAttack: false,
          triggerSkillSlot: 0,
          toastMessage: lootToast,
        };
      }

      const readySkill = this.pickFirstReadySlottedSkill(player, slottedSkillIds, dist, target.radius);
      if (readySkill !== null) {
        return {
          moveDir: null,
          aimDir,
          lockedTarget: target,
          triggerBasicAttack: false,
          triggerSkillSlot: readySkill,
          toastMessage: lootToast,
        };
      }
    }

    // Priority 3: Strict Basic Attack Opt-In Rule — NEVER fire Basic Attack unless Basic Attack is slotted!
    return {
      moveDir: null,
      aimDir,
      lockedTarget: target,
      triggerBasicAttack: hasBasicAttackSlotted && player.attackCooldown <= 0,
      triggerSkillSlot: null,
      toastMessage: lootToast,
    };
  }

  /** Optional Minimap path overlay when Auto-Combat is active (keeps center HUD clutter-free) */
  getMinimapOverlayState(world: WorldManager): AutoNavHudState | null {
    if (!this.enabled) return null;
    if (this.lootCtrl.isLooting && this.lootCtrl.targetPoint) {
      return {
        active: true,
        mode: 'hunt',
        icon: '⚔️',
        label: 'Auto-Combat: Looting drops...',
        viaZoneName: null,
        targetZoneKey: world.currentZone.key,
        targetZoneName: world.currentZone.name,
        waypoints: this.lootCtrl.activeWaypoints,
        activeWaypointIndex: this.lootCtrl.activeWaypointIndex,
        targetPoint: this.lootCtrl.targetPoint,
      };
    }
    if (!this.activeTargetPoint) return null;
    return {
      active: true,
      mode: 'hunt',
      icon: '⚔️',
      label: this.currentTarget ? `Auto-Combat: ${this.currentTarget.name}` : 'Auto-Combat: Searching...',
      viaZoneName: null,
      targetZoneKey: world.currentZone.key,
      targetZoneName: world.currentZone.name,
      waypoints: this.waypoints,
      activeWaypointIndex: this.waypointIndex,
      targetPoint: this.activeTargetPoint,
    };
  }

  private pruneDeadAttackers(enemies: readonly Enemy[]): void {
    for (const attacker of [...this.aggroAttackers]) {
      if (!attacker.alive || !enemies.includes(attacker)) {
        this.aggroAttackers.delete(attacker);
      }
    }
  }

  private findReadySkillSlotById(
    player: Player,
    skillId: string,
    autoSkillSlots: readonly boolean[] = [true, true, true, true],
  ): 0 | 1 | 2 | null {
    for (const idx of [0, 1, 2] as const) {
      if (!autoSkillSlots[idx]) continue;
      if (player.activeSlots[idx] !== skillId) continue;
      if (!player.isSkillLearned(skillId)) continue;
      const sk = getSkillDef(skillId);
      if (!sk) continue;
      if (player.skillCooldowns[idx] <= 0 && player.mp >= sk.mpCost) {
        return idx;
      }
    }
    return null;
  }

  private pickFirstReadySlottedSkill(
    player: Player,
    slottedSkillIds: readonly string[],
    distToTarget: number,
    targetRadius: number,
  ): 0 | 1 | 2 | null {
    for (const skillId of slottedSkillIds) {
      if (!skillId || skillId === 'sacred_heal') continue;
      if (!player.isSkillLearned(skillId)) continue;
      const slotIdx = player.activeSlots.indexOf(skillId);
      if (slotIdx < 0 || slotIdx > 2) continue;
      const sk = getSkillDef(skillId);
      if (!sk) continue;
      if (player.skillCooldowns[slotIdx] > 0 || player.mp < sk.mpCost) continue;
      // Avoid casting close-range Frost Nova when kiting far away
      if (skillId === 'frost_nova' && distToTarget > (4.6 + targetRadius) * player.attackRangeMult) {
        continue;
      }
      return slotIdx as 0 | 1 | 2;
    }
    return null;
  }

  private getZoneWaitSpot(zoneKey: string): NavPoint2D {
    const roster = ZONE_ROSTERS[zoneKey] ?? [];
    const first = roster[0];
    return first ? { x: first.pos[0], z: first.pos[1] } : { x: 0, z: 0 };
  }

  private clearPath(): void {
    this.waypoints = [];
    this.waypointIndex = 0;
    this.activeTargetPoint = null;
    this.repathTimer = 0;
    this.lastGoalX = Infinity;
    this.lastGoalZ = Infinity;
    this.stuckCheckTimer = 0;
  }

  private resetStuckMonitor(playerPos: THREE.Vector3): void {
    this.stuckCheckTimer = 0;
    this.lastProgressX = playerPos.x;
    this.lastProgressZ = playerPos.z;
  }

  private stepPathTo(
    dt: number,
    playerPos: THREE.Vector3,
    goalX: number,
    goalZ: number,
    world: WorldManager,
    repathInterval: number,
  ): THREE.Vector3 | null {
    this.repathTimer -= dt;
    const goalMoved = Math.hypot(goalX - this.lastGoalX, goalZ - this.lastGoalZ);
    if (this.repathTimer <= 0 || goalMoved > 2.2 || this.waypoints.length === 0) {
      this.repathTimer = repathInterval;
      this.lastGoalX = goalX;
      this.lastGoalZ = goalZ;
      this.waypoints = computeNavPath2D(
        playerPos.x,
        playerPos.z,
        goalX,
        goalZ,
        world.arenaHalfSize,
        world.obstacles,
        world.boxObstacles,
      );
      this.waypointIndex = 0;
    }

    while (this.waypointIndex < this.waypoints.length - 1) {
      const wp = this.waypoints[this.waypointIndex];
      if (Math.hypot(wp.x - playerPos.x, wp.z - playerPos.z) <= 1.35) {
        this.waypointIndex++;
      } else {
        break;
      }
    }

    // Stuck-recovery re-path around rocks/trees/ruins
    this.stuckCheckTimer += dt;
    if (this.stuckCheckTimer >= 0.85) {
      const moved = Math.hypot(playerPos.x - this.lastProgressX, playerPos.z - this.lastProgressZ);
      this.lastProgressX = playerPos.x;
      this.lastProgressZ = playerPos.z;
      this.stuckCheckTimer = 0;
      if (moved < 0.5) {
        this.waypoints = computeNavPath2D(
          playerPos.x,
          playerPos.z,
          goalX,
          goalZ,
          world.arenaHalfSize,
          world.obstacles,
          world.boxObstacles,
        );
        this.waypointIndex = 0;
      }
    }

    const activeWp = this.waypoints[this.waypointIndex] ?? { x: goalX, z: goalZ };
    const dx = activeWp.x - playerPos.x;
    const dz = activeWp.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) return null;

    return this.outDir.set(dx / dist, 0, dz / dist);
  }
}
