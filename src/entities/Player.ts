import * as THREE from 'three';
import type { CharacterAtlasSet, GameAssets } from '../assets/PixelArtGenerator';
import type { InputManager } from '../core/Input';
import type { WorldManager } from '../world/WorldManager';
import type { ActiveLadder } from '../world/ElevationSystem';
import {
  Direction8,
  direction8ToWorldVector,
  getCameraGroundBasis,
  getCameraYaw,
  resolveDirection8,
} from './Direction8';
import { CAMERA_FIXED_PITCH } from '../core/CameraController';
import { Entity } from './Entity';
import type { Enemy } from './Enemy';
import { calculateCombatPower, type PlayerProgressionState } from '../systems/ProgressionSystem';
import {
  clampSkillLevel,
  getScaledSkillStats,
  getSkillDef,
  type PlayerClass,
  type ScaledSkillStats,
} from '../systems/SkillsSystem';

export type PlayerActionRequest =
  | {
      type: 'dash';
      actor: Player;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'jump';
      actor: Player;
    }
  | {
      type: 'charge-ready';
      actor: Player;
    }
  | {
      type: 'air-attack';
      actor: Player;
      origin: THREE.Vector3;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'charged-heavy';
      actor: Player;
      origin: THREE.Vector3;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'no-mp';
      actor: Player;
    }
  | {
      type: 'skill-locked';
      actor: Player;
      skillId: string;
      skillName: string;
      reason: 'unlearned' | 'char-level';
      requiredLevel: number;
    }
  | {
      type: 'warrior-melee';
      actor: Player;
      comboStep: number;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'mage-bolt';
      actor: Player;
      origin: THREE.Vector3;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'archer-shot';
      actor: Player;
      origin: THREE.Vector3;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'silat-melee';
      actor: Player;
      comboStep: number;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'support-bolt';
      actor: Player;
      origin: THREE.Vector3;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'assassin-melee';
      actor: Player;
      comboStep: number;
      direction: THREE.Vector3;
      direction8: Direction8;
    }
  | {
      type: 'class-skill';
      actor: Player;
      slotIndex: 0 | 1 | 2;
      skillId: string;
      origin: THREE.Vector3;
      direction: THREE.Vector3;
      direction8: Direction8;
      targetPos: THREE.Vector3;
      /** Optional strictly locked target from Auto-Combat (prevents mid-fight switching) */
      lockedTarget?: Enemy | null;
    };

export interface MageStaffOrbAnchor {
  /** Peak cast/release horizontal offset from sprite center in [-0.5, +0.5] (+ = sprite right) */
  readonly offsetRight: number;
  /** Peak cast/release vertical offset from sprite cell bottom in [0.0, 1.0] (+ = sprite up) */
  readonly offsetUp: number;
  /** Depth bias toward camera along billboard normal (+ = in front of sprite plane, prevents Z-fighting) */
  readonly depthBias: number;
  /** Pixel-measured crystal orb centers for each column (`f0..f7`) of `public/sprites/mage/attack.png` */
  readonly attackFrames: readonly { readonly offsetRight: number; readonly offsetUp: number }[];
  /** Pixel-measured crystal orb center in `public/sprites/mage/idle.png` / `walk.png` */
  readonly idle: { readonly offsetRight: number; readonly offsetUp: number };
}

/**
 * Pixel-accurate crystal orb & `f4` arcane release burst anchors measured directly from
 * `public/sprites/mage/attack.png` (1152x720, 8 cols x 5 rows of 144x144, anchor=[72,136])
 * and `idle.png` across all 8 display directions (`0: S .. 7: SE`).
 */
export const MAGE_STAFF_ORB_ANCHORS: Readonly<Record<Direction8, MageStaffOrbAnchor>> = {
  [Direction8.S]: {
    offsetRight: 0.021,
    offsetUp: 0.519,
    depthBias: 0.12,
    attackFrames: [
      { offsetRight: -0.192, offsetUp: 0.53 },
      { offsetRight: -0.203, offsetUp: 0.55 },
      { offsetRight: -0.205, offsetUp: 0.623 },
      { offsetRight: -0.083, offsetUp: 0.586 },
      { offsetRight: 0.021, offsetUp: 0.519 },
      { offsetRight: 0.09, offsetUp: 0.477 },
      { offsetRight: 0.074, offsetUp: 0.489 },
      { offsetRight: -0.076, offsetUp: 0.51 },
    ],
    idle: { offsetRight: -0.192, offsetUp: 0.53 },
  },
  [Direction8.SW]: {
    offsetRight: -0.144,
    offsetUp: 0.411,
    depthBias: 0.12,
    attackFrames: [
      { offsetRight: 0.109, offsetUp: 0.521 },
      { offsetRight: 0.118, offsetUp: 0.591 },
      { offsetRight: 0.115, offsetUp: 0.662 },
      { offsetRight: 0.08, offsetUp: 0.656 },
      { offsetRight: -0.144, offsetUp: 0.411 },
      { offsetRight: -0.058, offsetUp: 0.494 },
      { offsetRight: 0.126, offsetUp: 0.623 },
      { offsetRight: 0.118, offsetUp: 0.591 },
    ],
    idle: { offsetRight: 0.109, offsetUp: 0.521 },
  },
  [Direction8.W]: {
    offsetRight: -0.188,
    offsetUp: 0.571,
    depthBias: 0.12,
    attackFrames: [
      { offsetRight: -0.169, offsetUp: 0.535 },
      { offsetRight: -0.169, offsetUp: 0.535 },
      { offsetRight: -0.156, offsetUp: 0.708 },
      { offsetRight: -0.174, offsetUp: 0.665 },
      { offsetRight: -0.188, offsetUp: 0.571 },
      { offsetRight: -0.199, offsetUp: 0.533 },
      { offsetRight: -0.172, offsetUp: 0.611 },
      { offsetRight: -0.169, offsetUp: 0.535 },
    ],
    idle: { offsetRight: -0.169, offsetUp: 0.535 },
  },
  [Direction8.NW]: {
    offsetRight: -0.186,
    offsetUp: 0.693,
    depthBias: 0.1,
    attackFrames: [
      { offsetRight: -0.184, offsetUp: 0.548 },
      { offsetRight: -0.198, offsetUp: 0.618 },
      { offsetRight: -0.198, offsetUp: 0.68 },
      { offsetRight: -0.179, offsetUp: 0.698 },
      { offsetRight: -0.186, offsetUp: 0.693 },
      { offsetRight: -0.191, offsetUp: 0.67 },
      { offsetRight: -0.195, offsetUp: 0.578 },
      { offsetRight: -0.186, offsetUp: 0.556 },
    ],
    idle: { offsetRight: -0.184, offsetUp: 0.548 },
  },
  [Direction8.N]: {
    offsetRight: 0.142,
    offsetUp: 0.687,
    depthBias: 0.08,
    attackFrames: [
      { offsetRight: 0.158, offsetUp: 0.553 },
      { offsetRight: 0.156, offsetUp: 0.568 },
      { offsetRight: 0.15, offsetUp: 0.618 },
      { offsetRight: 0.138, offsetUp: 0.686 },
      { offsetRight: 0.142, offsetUp: 0.687 },
      { offsetRight: 0.139, offsetUp: 0.688 },
      { offsetRight: 0.141, offsetUp: 0.665 },
      { offsetRight: 0.155, offsetUp: 0.572 },
    ],
    idle: { offsetRight: 0.158, offsetUp: 0.553 },
  },
  [Direction8.NE]: {
    offsetRight: 0.186,
    offsetUp: 0.693,
    depthBias: 0.1,
    attackFrames: [
      { offsetRight: 0.184, offsetUp: 0.548 },
      { offsetRight: 0.198, offsetUp: 0.618 },
      { offsetRight: 0.198, offsetUp: 0.68 },
      { offsetRight: 0.179, offsetUp: 0.698 },
      { offsetRight: 0.186, offsetUp: 0.693 },
      { offsetRight: 0.191, offsetUp: 0.67 },
      { offsetRight: 0.195, offsetUp: 0.578 },
      { offsetRight: 0.186, offsetUp: 0.556 },
    ],
    idle: { offsetRight: 0.184, offsetUp: 0.548 },
  },
  [Direction8.E]: {
    offsetRight: 0.188,
    offsetUp: 0.571,
    depthBias: 0.12,
    attackFrames: [
      { offsetRight: 0.169, offsetUp: 0.535 },
      { offsetRight: 0.169, offsetUp: 0.535 },
      { offsetRight: 0.156, offsetUp: 0.708 },
      { offsetRight: 0.174, offsetUp: 0.665 },
      { offsetRight: 0.188, offsetUp: 0.571 },
      { offsetRight: 0.199, offsetUp: 0.533 },
      { offsetRight: 0.172, offsetUp: 0.611 },
      { offsetRight: 0.169, offsetUp: 0.535 },
    ],
    idle: { offsetRight: 0.169, offsetUp: 0.535 },
  },
  [Direction8.SE]: {
    offsetRight: 0.144,
    offsetUp: 0.411,
    depthBias: 0.12,
    attackFrames: [
      { offsetRight: -0.109, offsetUp: 0.521 },
      { offsetRight: -0.118, offsetUp: 0.591 },
      { offsetRight: -0.115, offsetUp: 0.662 },
      { offsetRight: -0.08, offsetUp: 0.656 },
      { offsetRight: 0.144, offsetUp: 0.411 },
      { offsetRight: 0.058, offsetUp: 0.494 },
      { offsetRight: -0.126, offsetUp: 0.623 },
      { offsetRight: -0.118, offsetUp: 0.591 },
    ],
    idle: { offsetRight: -0.109, offsetUp: 0.521 },
  },
};

const MAGE_ORB_PITCH_TAN = Math.tan(CAMERA_FIXED_PITCH);

/**
 * Pixel-measured world anchor offsets for Cleric's (`support`, 200x200 8-dir flip-strip kit)
 * open winged-cross spellbook / `f4` radiant golden cross-star release burst across all 8 directions.
 */
const CLERIC_BOOK_CAST_ANCHORS: Record<
  Direction8,
  { offsetRight: number; offsetUp: number; depthBias: number }
> = {
  [Direction8.S]:  { offsetRight:  0.0,   offsetUp: 0.265, depthBias: 0.14 },
  [Direction8.SW]: { offsetRight: -0.2,   offsetUp: 0.34,  depthBias: 0.14 },
  [Direction8.W]:  { offsetRight: -0.21,  offsetUp: 0.345, depthBias: 0.14 },
  [Direction8.NW]: { offsetRight: -0.145, offsetUp: 0.425, depthBias: 0.1 },
  [Direction8.N]:  { offsetRight:  0.0,   offsetUp: 0.465, depthBias: 0.08 },
  [Direction8.NE]: { offsetRight:  0.145, offsetUp: 0.425, depthBias: 0.1 },
  [Direction8.E]:  { offsetRight:  0.21,  offsetUp: 0.345, depthBias: 0.14 },
  [Direction8.SE]: { offsetRight:  0.2,   offsetUp: 0.34,  depthBias: 0.14 },
};

export interface PlayerClassVisualSpec {
  role: PlayerClass;
  classLabel: string;
  worldHeight: number;
  /** Optional visible head height for HP bars, status icons, and floating damage text */
  visualHeight?: number;
  pngYOffset: number;
  radius: number;
  baseMoveSpeed: number;
  dashSpeed: number;
  ringColor: number;
  dashGlowColor: number;
}

export const PLAYER_CLASS_SPECS: Record<PlayerClass, PlayerClassVisualSpec> = {
  warrior: {
    role: 'warrior',
    classLabel: 'Warrior',
    // Calibrated for 168x168 normalized flip-strip cells (97px upright body / 168px cell):
    // 3.55 * (97 / 168) = 2.0497u visible height (~111px in Town beside Archer 108px & Assassin 109px).
    // Foot baseline at anchorY=162 (6px bottom pad = 0.1268u) + pngYOffset(-0.110) + 0.02 = +0.0368u === Archer (+0.0369u).
    worldHeight: 3.55,
    visualHeight: 2.22,
    pngYOffset: -0.11,
    radius: 0.58,
    baseMoveSpeed: 6.7,
    dashSpeed: 17.0,
    ringColor: 0xffbf47,
    dashGlowColor: 0xc95a14,
  },
  mage: {
    role: 'mage',
    classLabel: 'Mage',
    // Calibrated for 144x144 normalized 8-dir flip-strip cells (86px body crown / 103px w/ hat):
    // 3.03 / 144 = 0.0210417 u/px — exact 1x pixel density match to Archer (0.02097 u/px) & Warrior (0.02113 u/px).
    // Foot baseline at anchorY=136 (8px bottom pad = 0.1683u) + pngYOffset(-0.151) + 0.02 = +0.0373u === Archer/Warrior.
    worldHeight: 3.03,
    visualHeight: 2.26,
    pngYOffset: -0.151,
    radius: 0.5,
    baseMoveSpeed: 6.3,
    dashSpeed: 16.2,
    ringColor: 0x6beeff,
    dashGlowColor: 0x5c3bc4,
  },
  archer: {
    role: 'archer',
    classLabel: 'Archer',
    // Calibrated for 144x144 normalized flip-strip cells (95px body / 144px cell):
    // 3.02 * (95 / 144) = 1.9924u visible height === Assassin (2.26 * 0.8816 = 1.9925u).
    // Foot baseline at anchorY=142 (2px bottom pad = 0.0419u) + pngYOffset(-0.025) + 0.02 = +0.0369u === Assassin (+0.0371u).
    worldHeight: 3.02,
    visualHeight: 2.16,
    pngYOffset: -0.025,
    radius: 0.5,
    baseMoveSpeed: 7.1,
    dashSpeed: 17.8,
    ringColor: 0x6ce8de,
    dashGlowColor: 0x2f9996,
  },
  silat: {
    role: 'silat',
    classLabel: 'Silat',
    worldHeight: 2.28,
    pngYOffset: -0.045,
    radius: 0.54,
    baseMoveSpeed: 7.0,
    dashSpeed: 18.2,
    ringColor: 0xff9b3d,
    dashGlowColor: 0xc94a1f,
  },
  support: {
    role: 'support',
    classLabel: 'Support',
    // Calibrated for 200x200 normalized 8-dir Cleric flip-strip cells (96px hood height / 200px cell):
    // 4.21 / 200 = 0.02105 u/px === Mage (0.02104 u/px) & Archer (0.02097 u/px) (zero mixels!).
    // Foot baseline at anchorY=192 (8px bottom pad = 0.1684u) + pngYOffset(-0.151) + 0.02 = +0.0374u === Archer/Warrior/Mage.
    worldHeight: 4.21,
    visualHeight: 2.16,
    pngYOffset: -0.151,
    radius: 0.5,
    baseMoveSpeed: 6.4,
    dashSpeed: 16.4,
    ringColor: 0xffe985,
    dashGlowColor: 0xd9a82b,
  },
  assassin: {
    role: 'assassin',
    classLabel: 'Assassin',
    // Calibrated for 168x168 normalized 8-dir Assassin flip-strip cells (95px body / 168px cell):
    // 3.54 / 168 = 0.02107 u/px === Warrior (0.02107 u/px), Cleric (0.02105 u/px), Mage (0.02104 u/px) (zero mixels!).
    // Foot baseline at anchorY=160 (8px bottom pad = 0.1686u) + pngYOffset(-0.151) + 0.02 = +0.0376u === Archer/Warrior/Mage/Cleric.
    worldHeight: 3.54,
    visualHeight: 2.16,
    pngYOffset: -0.151,
    radius: 0.48,
    baseMoveSpeed: 7.5,
    dashSpeed: 19.2,
    ringColor: 0xb46bff,
    dashGlowColor: 0x5f2bc9,
  },
};

export interface PlayerUpdateContext {
  dt: number;
  input: InputManager;
  camera: THREE.Camera;
  world: WorldManager;
  enemies: Enemy[];
  hasBrokenEnemyNearby: boolean;
  uiOpen: boolean;
  /** Optional world-space normalized walk direction driven by AutoNavigationSystem / AutoCombatSystem */
  autoMoveDir?: THREE.Vector3 | null;
  /** Optional world-space target aim direction during Auto-Hunt / Auto-Combat */
  autoAimDir?: THREE.Vector3 | null;
  /** Optional strictly locked target enemy for Auto-Combat (ensures no mid-fight aim switch) */
  autoTarget?: Enemy | null;
  /** Trigger basic attack automatically during Auto-Hunt / Auto-Combat */
  autoBasicAttack?: boolean;
  /** Trigger an active skill slot (0, 1, or 2) automatically during Auto-Hunt / Auto-Combat */
  autoSkillSlot?: 0 | 1 | 2 | null;
}

/**
 * Single-Character Player Hero (Warrior, Mage, or Archer).
 * Zero AI companion logic — 100% direct player control via PC Keyboard/Mouse or Mobile Touch.
 */
export class Player extends Entity {
  public readonly role: PlayerClass;
  public readonly spec: PlayerClassVisualSpec;
  public customName: string;

  // RPG Progression & Derived Stats (synced from ProgressionSystem)
  public level = 1;
  public exp = 0;
  public expToNextLevel = 100;
  public maxMp = 100;
  public mp = 100;
  public atk = 30;
  public def = 15;
  public combatPower = 0;

  // Derived Passive Modifiers
  public moveSpeedMult = 1;
  public attackSpeedMult = 1;
  public dashCdMult = 1;
  public critRateBonus = 0;
  public critDamageBonus = 0;
  public attackRangeMult = 1;
  public lifestealPct = 0;
  public extraMpRegen = 0;
  public dodgeChance = 0;
  public knockbackResistPct = 0;
  public outOfHitHpRegenPct = 0;
  public postDashCritDmgBonus = 0;
  public healingPowerPct = 0;
  public hasGuardianGrace = false;
  public guardianGraceShieldPct = 0;
  public guardianGraceMaxCooldown = 30;

  // Dynamic Combat Buffs & Passive Timers
  public holyShieldAmount = 0;
  public holyShieldMax = 0;
  public holyShieldTimer = 0;
  public sanctuaryBuffTimer = 0;
  public guardianGraceCooldown = 0;
  public postDashEmpowered = false;
  public postDashEmpowerTimer = 0;
  public timeSinceLastHit = 10;
  public phantomVanishTimer = 0;

  // Active Skill Loadout (Slots 0=[K], 1=[L], 2=[U]) & Passive Slots
  public activeSlots: [string | null, string | null, string | null] = [null, null, null];
  public passiveSlots: [string | null, string | null] = [null, null];
  public skillPoints = 0;
  public skillLevels: Record<string, number> = {};
  public readonly skillCooldowns: [number, number, number] = [0, 0, 0];
  public readonly skillMaxCooldowns: [number, number, number] = [1, 1, 1];
  public readonly skillCooldownById = new Map<string, number>();
  public hpPotionCooldown = 0;
  public mpPotionCooldown = 0;

  public readonly baseDashCooldown = 0.85;
  public dashCooldown = 0;
  public dashTimer = 0;
  public attackCooldown = 0;
  public comboStep = 0;
  public comboResetTimer = 0;
  public combatCooldownTimer = 0;

  private readonly dashDir = new THREE.Vector3(0, 0, -1);
  private actionAnimTimer = 0;
  private actionAnimMotion: 'attack' | 'skill' = 'attack';
  private actionAnimPlaybackRate = 1.0;
  private attackFacingLockTimer = 0;
  private hurtAnimDuration = 0.24;
  private deathFallbackTimer = 0;
  /** Deferred projectile/skill release synced to the `a4` release event frame on flip-strip Archer */
  private pendingRelease: {
    action: PlayerActionRequest;
    motion: 'attack' | 'skill';
    aimDir: THREE.Vector3;
    released: boolean;
    fallbackTimer: number;
  } | null = null;
  private readonly pendingFrameActions: PlayerActionRequest[] = [];
  private onDamagedListener: ((attacker: Enemy, amount: number) => void) | null = null;
  private readonly selectionRing: THREE.Mesh;
  private readonly holyShieldMesh: THREE.Mesh;
  private readonly chargeRingMesh: THREE.Mesh;
  private readonly chargeRingMat: THREE.MeshBasicMaterial;
  private readonly chargeSparkMesh: THREE.Mesh;
  private readonly chargeSparkMat: THREE.MeshBasicMaterial;
  private readonly enhanceAuraMesh: THREE.Mesh;
  private readonly enhanceAuraMat: THREE.MeshBasicMaterial;
  private readonly enhanceOrbitGroup: THREE.Group;
  private maxEquippedEnhance = 0;

  // Jump & Air Attack physics state
  private jumpVelocity = 0;
  private airAttackUsed = false;
  private airHangTimer = 0;

  // Hold-to-Charge Heavy Attack state (0.65s full charge threshold)
  private chargeHoldTimer = 0;
  private chargeFullFlashTimer = 0;
  private wasAttackHeld = false;

  // Climbable Wooden Ladder state (smooth vertical climb + melee invulnerability mid-climb)
  private ladderClimb: {
    startPos: THREE.Vector3;
    rungBottom: THREE.Vector3;
    rungTop: THREE.Vector3;
    endPos: THREE.Vector3;
    direction: 'up' | 'down';
    elapsed: number;
    duration: number;
  } | null = null;

  constructor(state: PlayerProgressionState, assets: GameAssets) {
    const spec = PLAYER_CLASS_SPECS[state.role];
    const atlasSet: CharacterAtlasSet = assets.sprites[state.role];

    const cellAspect =
      atlasSet.idle.frameHeight > 0 ? atlasSet.idle.frameWidth / atlasSet.idle.frameHeight : 1;
    const worldHeight = spec.worldHeight;
    const worldWidth = worldHeight * cellAspect;
    const spriteYOffset = atlasSet.idle.source === 'png' ? spec.pngYOffset : 0;

    super({
      id: `player-${state.role}`,
      name: state.name,
      team: 'party',
      atlasSet,
      worldWidth,
      worldHeight,
      visualHeight: spec.visualHeight,
      spriteYOffset,
      radius: spec.radius,
      maxHp: state.maxHp,
      assets,
    });

    this.role = state.role;
    this.spec = spec;
    this.customName = state.name;
    this.applyProgressionState(state, true);

    // Sync deferred projectile, melee cleave & skill launches to the exact `a4` event frame on flip-strip kits
    if (this.sprite.isFlipStrip) {
      this.sprite.setFrameEventListener((eventName, _frameIndex, motionState) => {
        if (eventName !== 'release' && eventName !== 'hit') return;
        const pending = this.pendingRelease;
        if (!pending || pending.released || pending.motion !== motionState) return;
        this.emitPendingRelease(pending);
      });
    }

    // Spawn cleanly in Aetheria Town Grand Central Plaza (Alun-Alun) facing the Fountain
    this.position.set(0, 0.08, 7.2);
    this.facingDir.set(0, 0, -1);
    this.direction8 = Direction8.N;

    // Subtle, refined warm-gold hero ground ring (calm HD-2D morning palette)
    const ringSize = spec.radius * 3.05;
    const ringGeo = new THREE.PlaneGeometry(ringSize, ringSize);
    const ringMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.selectionRing,
      color: 0xe6c888,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.085;
    this.group.add(this.selectionRing);

    // Translucent radiant Holy Shield protective aura (Support Divine Sanctuary / Guardian Grace)
    const shieldGeo = new THREE.SphereGeometry(spec.radius * 2.1, 18, 12);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0xffe478,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: false,
    });
    this.holyShieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    this.holyShieldMesh.position.y = this.height * 0.48;
    this.holyShieldMesh.visible = false;
    this.group.add(this.holyShieldMesh);

    // Hold-to-Charge Heavy Attack class-colored charge ring + gathering spark aura
    const chargeGeo = new THREE.PlaneGeometry(spec.radius * 4.4, spec.radius * 4.4);
    this.chargeRingMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.selectionRing,
      color: spec.ringColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chargeRingMesh = new THREE.Mesh(chargeGeo, this.chargeRingMat);
    this.chargeRingMesh.rotation.x = -Math.PI / 2;
    this.chargeRingMesh.position.y = 0.14;
    this.chargeRingMesh.visible = false;
    this.group.add(this.chargeRingMesh);

    const sparkGeo = new THREE.PlaneGeometry(spec.radius * 3.5, spec.radius * 3.5);
    this.chargeSparkMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.arcaneCircle,
      color: 0xfff5c0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chargeSparkMesh = new THREE.Mesh(sparkGeo, this.chargeSparkMat);
    this.chargeSparkMesh.rotation.x = -Math.PI / 2;
    this.chargeSparkMesh.position.y = 0.16;
    this.chargeSparkMesh.visible = false;
    this.group.add(this.chargeSparkMesh);

    // Blacksmith High-Enhancement Gear Aura (+7..+8 cyan/gold shimmer; +9..+10 golden/crimson orbiting embers)
    const enhGeo = new THREE.PlaneGeometry(spec.radius * 4.2, spec.radius * 4.2);
    this.enhanceAuraMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.arcaneCircle,
      color: 0x6cecff,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.enhanceAuraMesh = new THREE.Mesh(enhGeo, this.enhanceAuraMat);
    this.enhanceAuraMesh.rotation.x = -Math.PI / 2;
    this.enhanceAuraMesh.position.y = 0.11;
    this.enhanceAuraMesh.visible = false;
    this.group.add(this.enhanceAuraMesh);

    this.enhanceOrbitGroup = new THREE.Group();
    const orbGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < 4; i++) {
      const orbMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffd65c : 0xff5440,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const ang = (i / 4) * Math.PI * 2;
      orb.position.set(Math.cos(ang) * 0.86, 0.72 + (i % 2) * 0.34, Math.sin(ang) * 0.86);
      this.enhanceOrbitGroup.add(orb);
    }
    this.enhanceOrbitGroup.visible = false;
    this.group.add(this.enhanceOrbitGroup);
  }

  get isAirborne(): boolean {
    return this.jumpHeight > 0.04 || this.jumpVelocity > 0;
  }

  get chargeProgress(): number {
    return THREE.MathUtils.clamp((this.chargeHoldTimer - 0.22) / (0.65 - 0.22), 0, 1);
  }

  get isMeleeRole(): boolean {
    return this.role === 'warrior' || this.role === 'silat' || this.role === 'assassin';
  }

  get effectiveAtk(): number {
    return this.sanctuaryBuffTimer > 0 ? Math.round(this.atk * 1.2) : this.atk;
  }

  get effectiveDef(): number {
    return this.sanctuaryBuffTimer > 0 ? Math.round(this.def * 1.2) : this.def;
  }

  get moveSpeed(): number {
    return this.spec.baseMoveSpeed * this.moveSpeedMult;
  }

  get dashMaxCooldown(): number {
    return this.baseDashCooldown * this.dashCdMult;
  }

  get isOutOfCombat(): boolean {
    return this.combatCooldownTimer <= 0;
  }

  getSkillLevel(skillId: string): number {
    return clampSkillLevel(this.skillLevels[skillId] ?? 0);
  }

  isSkillLearned(skillId: string | null | undefined): boolean {
    if (!skillId) return false;
    const sk = getSkillDef(skillId);
    if (!sk || sk.role !== this.role) return false;
    return this.level >= sk.unlockLevel && this.getSkillLevel(skillId) >= 1;
  }

  getScaledSkillStats(skillId: string): ScaledSkillStats | null {
    return getScaledSkillStats(skillId, this.getSkillLevel(skillId));
  }

  /** Synchronized remaining & max cooldown for any Active Skill (whether in K/L/U or Quick-Slot Bar) */
  getSkillCooldown(skillId: string): { remain: number; max: number } {
    const sk = getSkillDef(skillId);
    const scaled = this.getScaledSkillStats(skillId);
    const max = Math.max(0.1, scaled?.cooldown ?? sk?.cooldown ?? 1);
    const slotIdx = this.activeSlots.indexOf(skillId);
    const slotCd = slotIdx >= 0 ? this.skillCooldowns[slotIdx] : 0;
    const mapCd = this.skillCooldownById.get(skillId) ?? 0;
    return {
      remain: Math.max(slotCd, mapCd),
      max: slotIdx >= 0 ? Math.max(0.1, this.skillMaxCooldowns[slotIdx]) : max,
    };
  }

  grantHolyShield(amount: number, duration: number): void {
    const val = Math.max(1, Math.round(amount));
    this.holyShieldAmount = Math.max(this.holyShieldAmount, val);
    this.holyShieldMax = Math.max(this.holyShieldMax, this.holyShieldAmount);
    this.holyShieldTimer = Math.max(this.holyShieldTimer, duration);
  }

  override applyKnockback(direction: THREE.Vector3, force: number): void {
    const resistMult = Math.max(0.15, 1 - this.knockbackResistPct);
    super.applyKnockback(direction, force * resistMult);
  }

  override triggerHurtRecoil(duration = 0.24): void {
    this.hurtAnimDuration = Math.max(0.14, duration);
    super.triggerHurtRecoil(duration);
  }

  private emitPendingRelease(pending: NonNullable<Player['pendingRelease']>): void {
    if (pending.released) return;
    pending.released = true;
    const act = pending.action;
    if (
      act.type === 'archer-shot' ||
      act.type === 'mage-bolt' ||
      act.type === 'support-bolt' ||
      act.type === 'class-skill' ||
      act.type === 'air-attack' ||
      act.type === 'charged-heavy'
    ) {
      act.origin.copy(this.getProjectileOrigin(pending.aimDir));
      if (act.type === 'air-attack') {
        act.origin.y += this.jumpHeight;
      }
      if (act.type === 'charged-heavy' && this.isMeleeRole) {
        this.knockback.addScaledVector(pending.aimDir, 7.8);
      }
    } else if (act.type === 'warrior-melee') {
      this.knockback.addScaledVector(pending.aimDir, act.comboStep === 2 ? 7.2 : 4.0);
    } else if (act.type === 'assassin-melee') {
      this.knockback.addScaledVector(pending.aimDir, act.comboStep === 2 ? 6.0 : 3.8);
    }
    this.pendingFrameActions.push(act);
    this.pendingRelease = null;
  }

  applyProgressionState(state: PlayerProgressionState, syncVitals = true): void {
    this.customName = state.name;
    this.level = state.level;
    this.exp = state.exp;
    this.expToNextLevel = state.expToNextLevel;
    this.maxHp = state.maxHp;
    this.maxMp = state.maxMp;
    this.atk = state.atk;
    this.def = state.def;
    this.moveSpeedMult = state.moveSpeedMult;
    this.attackSpeedMult = state.attackSpeedMult;
    this.dashCdMult = state.dashCdMult;
    this.critRateBonus = state.critRateBonus;
    this.critDamageBonus = state.critDamageBonus;
    this.attackRangeMult = state.attackRangeMult;
    this.lifestealPct = state.lifestealPct;
    this.extraMpRegen = state.extraMpRegen;
    this.dodgeChance = state.dodgeChance;
    this.knockbackResistPct = state.knockbackResistPct;
    this.outOfHitHpRegenPct = state.outOfHitHpRegenPct;
    this.postDashCritDmgBonus = state.postDashCritDmgBonus;
    this.healingPowerPct = state.healingPowerPct;
    this.hasGuardianGrace = state.hasGuardianGrace;
    this.guardianGraceShieldPct = state.guardianGraceShieldPct;
    this.guardianGraceMaxCooldown = state.guardianGraceCooldown;
    this.activeSlots = [...state.activeSlots];
    this.passiveSlots = [...state.passiveSlots];
    this.skillPoints = state.skillPoints;
    this.skillLevels = { ...state.skillLevels };
    let totalSkillLvls = 0;
    for (const v of Object.values(state.skillLevels)) {
      totalSkillLvls += clampSkillLevel(v);
    }
    let totalEnhanceLvls = 0;
    let maxEnh = 0;
    for (const [slot, itemId] of Object.entries(state.equipment)) {
      if (itemId) {
        const enh = state.equipmentEnhance[slot as keyof typeof state.equipmentEnhance] ?? 0;
        totalEnhanceLvls += enh;
        if (enh > maxEnh) maxEnh = enh;
      }
    }
    this.maxEquippedEnhance = maxEnh;
    this.combatPower = calculateCombatPower({
      atk: state.atk,
      def: state.def,
      maxHp: state.maxHp,
      critRate: 0.14 + state.critRateBonus,
      totalSkillLevels: totalSkillLvls,
      totalEnhanceLevels: totalEnhanceLvls,
    });

    for (let i = 0; i < 3; i++) {
      const sid = this.activeSlots[i];
      const sk = getSkillDef(sid);
      const scaledCd = sid ? this.getScaledSkillStats(sid)?.cooldown : null;
      this.skillMaxCooldowns[i] = scaledCd ?? (sk ? sk.cooldown : 1);
    }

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

  setOnDamagedListener(listener: ((attacker: Enemy, amount: number) => void) | null): void {
    this.onDamagedListener = listener;
  }

  /** Record direct HP damage taken from an optional enemy attacker and notify Auto-Combat retaliation tracking */
  takeDamage(amount: number, attacker?: Enemy | null): number {
    const dmg = Math.max(0, amount);
    this.timeSinceLastHit = 0;
    this.hp = Math.max(0, this.hp - dmg);
    if (attacker && attacker.alive) {
      this.onDamagedListener?.(attacker, dmg);
    }
    return dmg;
  }

  /** Notify attacker tracking when an enemy hit connects (e.g. absorbed by Holy Shield) */
  notifyAttackedBy(attacker?: Enemy | null): void {
    if (attacker && attacker.alive) {
      this.onDamagedListener?.(attacker, 0);
    }
  }

  reviveAtTown(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.mp = this.maxMp;
    this.combatCooldownTimer = 0;
    this.status.clearAll();
    this.position.set(0, 0.08, 7.2);
    this.facingDir.set(0, 0, -1);
    this.direction8 = Direction8.N;
    this.velocity.set(0, 0, 0);
    this.knockback.set(0, 0, 0);
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.attackCooldown = 0;
    this.skillCooldowns[0] = 0;
    this.skillCooldowns[1] = 0;
    this.skillCooldowns[2] = 0;
    this.skillCooldownById.clear();
    this.hpPotionCooldown = 0;
    this.mpPotionCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.invulnTimer = 0.6;
    this.hurtAnimTimer = 0;
    this.deathFallbackTimer = 0;
    this.actionAnimTimer = 0;
    this.actionAnimPlaybackRate = 1.0;
    this.attackFacingLockTimer = 0;
    this.pendingRelease = null;
    this.pendingFrameActions.length = 0;
    this.holyShieldAmount = 0;
    this.holyShieldMax = 0;
    this.holyShieldTimer = 0;
    this.sanctuaryBuffTimer = 0;
    this.guardianGraceCooldown = 0;
    this.postDashEmpowered = false;
    this.postDashEmpowerTimer = 0;
    this.timeSinceLastHit = 10;
    this.phantomVanishTimer = 0;
    this.holyShieldMesh.visible = false;
    this.group.visible = true;
    this.selectionRing.visible = true;
    this.sprite.setTiltZ(0);
    this.sprite.setFadeOpacity(1);
    this.sprite.setScaleMultiplier(1, 1);
    this.sprite.setEmissiveGlow(0x000000, 1.0);
    this.sprite.play('idle', { restart: true });
  }

  markDefeated(): void {
    this.alive = false;
    this.dashTimer = 0;
    this.velocity.set(0, 0, 0);
    this.actionAnimTimer = 0;
    this.pendingRelease = null;
    this.pendingFrameActions.length = 0;
    this.selectionRing.visible = false;
    if (this.sprite.hasDedicatedDeath && this.sprite.hasMotion('death')) {
      this.group.visible = true;
      this.sprite.setEmissiveGlow(0x000000, 1.0);
      this.sprite.play('death', { fps: 7, loop: false, restart: true });
    } else if (this.sprite.isFlipStrip) {
      // Zero-cost clean defeat fallback: lock onto Gale-Clockwork idle frame and smoothly tilt-down + fade
      this.group.visible = true;
      this.deathFallbackTimer = 0.0001;
      this.sprite.setEmissiveGlow(0x000000, 1.0);
      this.sprite.play('idle', { fps: 0, loop: false, restart: true, startCol: 0 });
    } else {
      this.group.visible = false;
    }
  }

  /**
   * Computes the exact camera-aligned 3D world position of the crystal orb at the tip of the
   * Mage's staff across all 8 displayed sprite directions (`0: S .. 7: SE`) and 360° camera yaw.
   *
   * - When `useCastReleaseAnchor` is false (default, for live frame-tracked cast glows), tracks
   *   the active `attack`/`skill` animation column (`c0..c3`) or `idle` pose pixel-accurately.
   * - When `useCastReleaseAnchor` is true (for projectile spawns), uses the peak cast/release
   *   crystal position (`c1`) so spells visibly launch straight out of the extended crystal orb.
   */
  public getMageStaffOrbWorldPosition(
    cameraYaw: number,
    options?: { useCastReleaseAnchor?: boolean; out?: THREE.Vector3 },
  ): THREE.Vector3 {
    const out = options?.out ?? new THREE.Vector3();
    const currentDisplayDir = this.sprite.getDirection8();
    const anchor = MAGE_STAFF_ORB_ANCHORS[currentDisplayDir] ?? MAGE_STAFF_ORB_ANCHORS[Direction8.S];

    let offsetRight = anchor.offsetRight;
    let offsetUp = anchor.offsetUp;
    if (!options?.useCastReleaseAnchor) {
      const state = this.sprite.getCurrentState();
      if (state === 'attack' || state === 'skill') {
        const col = Math.max(0, Math.min(anchor.attackFrames.length - 1, this.sprite.getFrameColumn()));
        const frameAnchor = anchor.attackFrames[col];
        offsetRight = frameAnchor.offsetRight;
        offsetUp = frameAnchor.offsetUp;
      } else {
        offsetRight = anchor.idle.offsetRight;
        offsetUp = anchor.idle.offsetUp;
      }
    }

    const { width: spriteWidth, height: spriteHeight } = this.sprite.getWorldDimensions();
    // Sprite billboard plane uses `mesh.rotation.y = cameraYaw`:
    //   local +X (sprite right)     = ( cos(cameraYaw), 0, -sin(cameraYaw))
    //   local +Z (toward camera)    = ( sin(cameraYaw), 0,  cos(cameraYaw))
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);
    const fwdCamX = Math.sin(cameraYaw);
    const fwdCamZ = Math.cos(cameraYaw);

    const localRight = offsetRight * spriteWidth;
    const localUp = offsetUp * spriteHeight;
    // Shift depthBias along the camera elevation ray so the 28° perspective projection keeps
    // 0px vertical parallax drop while still sitting `depthBias` units in front of the sprite plane
    const depthBias = anchor.depthBias;
    const pitchCompY = depthBias * MAGE_ORB_PITCH_TAN;

    const baseX = this.position.x + this.sprite.mesh.position.x;
    const baseY = this.position.y + this.sprite.mesh.position.y;
    const baseZ = this.position.z + this.sprite.mesh.position.z;

    return out.set(
      baseX + rightX * localRight + fwdCamX * depthBias,
      baseY + localUp + pitchCompY,
      baseZ + rightZ * localRight + fwdCamZ * depthBias,
    );
  }

  /**
   * Returns the exact world-space position of Cleric's (`support`) blazing open spellbook /
   * `f4` radiant cross-star release burst across all 8 displayed sprite directions and camera yaw.
   */
  public getClericBookCastWorldPosition(
    cameraYaw: number,
    options?: { out?: THREE.Vector3 },
  ): THREE.Vector3 {
    const out = options?.out ?? new THREE.Vector3();
    const currentDisplayDir = this.sprite.getDirection8();
    const anchor = CLERIC_BOOK_CAST_ANCHORS[currentDisplayDir] ?? CLERIC_BOOK_CAST_ANCHORS[Direction8.S];
    const { width: spriteWidth, height: spriteHeight } = this.sprite.getWorldDimensions();

    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);
    const fwdCamX = Math.sin(cameraYaw);
    const fwdCamZ = Math.cos(cameraYaw);

    const localRight = anchor.offsetRight * spriteWidth;
    const localUp = anchor.offsetUp * spriteHeight;
    const depthBias = anchor.depthBias;
    const pitchCompY = depthBias * MAGE_ORB_PITCH_TAN;

    const baseX = this.position.x + this.sprite.mesh.position.x;
    const baseY = this.position.y + this.sprite.mesh.position.y;
    const baseZ = this.position.z + this.sprite.mesh.position.z;

    return out.set(
      baseX + rightX * localRight + fwdCamX * depthBias,
      baseY + localUp + pitchCompY,
      baseZ + rightZ * localRight + fwdCamZ * depthBias,
    );
  }

  private getProjectileOrigin(aimDir: THREE.Vector3, camera?: THREE.Camera): THREE.Vector3 {
    if (this.role === 'mage') {
      const cameraYaw = camera ? getCameraYaw(camera) : this.sprite.mesh.rotation.y;
      return this.getMageStaffOrbWorldPosition(cameraYaw, { useCastReleaseAnchor: true });
    }
    if (this.role === 'support' && this.sprite.isFlipStrip) {
      const cameraYaw = camera ? getCameraYaw(camera) : this.sprite.mesh.rotation.y;
      return this.getClericBookCastWorldPosition(cameraYaw);
    }
    if (this.role === 'archer' && this.sprite.isFlipStrip) {
      // Match directional bow release height (overhead N arch, waist-level S crescent, shoulder-level E/W/diagonals)
      const dir8 = this.sprite.getDirection8();
      const bowY = dir8 === Direction8.N ? 1.24 : dir8 === Direction8.S ? 0.94 : 1.06;
      return this.position
        .clone()
        .add(new THREE.Vector3(0, bowY, 0))
        .addScaledVector(aimDir, 0.78);
    }
    const heightOffset = this.role === 'support' ? 1.08 : 1.02;
    return this.position
      .clone()
      .add(new THREE.Vector3(0, heightOffset, 0))
      .addScaledVector(aimDir, 0.58);
  }

  private resolveLockedAttackDirection(
    moveWorld: THREE.Vector3,
    enemies: Enemy[],
    camera: THREE.Camera,
    maxLockDist: number,
    preferBroken: boolean,
    forcedTarget?: Enemy | null,
  ): { worldDir: THREE.Vector3; dir8: Direction8; target: Enemy | null } {
    const hasMoveInput = moveWorld.lengthSq() > 0.01;
    let lockedTarget: Enemy | null = null;

    if (forcedTarget && forcedTarget.alive) {
      lockedTarget = forcedTarget;
    } else {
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
          if (dot < 0.25) continue;
        }

        const score = enemy.isBroken ? dist * 0.45 : dist;
        if (score < bestScore) {
          bestScore = score;
          lockedTarget = enemy;
        }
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
      this.isMeleeRole
        ? direction8ToWorldVector(dir8, camera, new THREE.Vector3())
        : rawDir.clone().normalize();
    this.facingDir.copy(alignedWorld);
    this.direction8 = dir8;
    this.sprite.setDirection8(dir8);
    return { worldDir: alignedWorld, dir8, target: lockedTarget };
  }

  get isClimbing(): boolean {
    return this.ladderClimb !== null;
  }

  /** Initiates a smooth vertical climb up or down a wooden ladder, protecting against melee clipping mid-climb */
  startLadderClimb(ladder: ActiveLadder, direction: 'up' | 'down'): boolean {
    if (!this.alive || this.ladderClimb) return false;
    const rungBottom = new THREE.Vector3(ladder.x, ladder.bottomPos.y + 0.09, ladder.wallZ + 0.42);
    const rungTop = new THREE.Vector3(ladder.x, ladder.topPos.y + 0.09, ladder.wallZ + 0.42);
    const endPos = (direction === 'up' ? ladder.topPos : ladder.bottomPos).clone();
    endPos.y += 0.09;

    const verticalSpan = Math.abs(ladder.topPos.y - ladder.bottomPos.y);
    const duration = Math.max(0.62, 0.38 + verticalSpan * 0.18);

    this.ladderClimb = {
      startPos: this.position.clone(),
      rungBottom,
      rungTop,
      endPos,
      direction,
      elapsed: 0,
      duration,
    };
    this.velocity.set(0, 0, 0);
    this.knockback.set(0, 0, 0);
    this.dashTimer = 0;
    this.invulnTimer = Math.max(this.invulnTimer, duration + 0.15);
    this.facingDir.set(0, 0, -1); // Face the cliff/ladder rungs while climbing
    this.sprite.play('walk', { fps: 9.0, loop: true });
    return true;
  }

  cancelLadderClimb(): void {
    this.ladderClimb = null;
  }

  updatePlayer(ctx: PlayerUpdateContext): PlayerActionRequest[] {
    const { dt, input, camera, world, enemies, hasBrokenEnemyNearby, uiOpen } = ctx;
    const actions: PlayerActionRequest[] = [];

    if (!this.alive) {
      this.ladderClimb = null;
      this.velocity.set(0, 0, 0);
      this.selectionRing.visible = false;
      this.updateBase(dt, camera, world);
      if (this.sprite.isFlipStrip && !this.sprite.hasDedicatedDeath && this.deathFallbackTimer > 0) {
        this.deathFallbackTimer += dt;
        const t = THREE.MathUtils.clamp(this.deathFallbackTimer / 0.55, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        // Tilt down backward away from current facing direction & fade out cleanly on the current directional idle pose
        const dir = this.sprite.getDirection8();
        const facingLeft = dir === Direction8.W || dir === Direction8.SW || dir === Direction8.NW;
        const tiltSign = facingLeft ? -1 : 1;
        this.sprite.setTiltZ(tiltSign * eased * 1.38);
        this.sprite.setFadeOpacity(1 - 0.68 * eased);
        this.sprite.mesh.position.y += eased * 0.16;
      }
      return actions;
    }

    // Active wooden ladder climb: smooth 3-segment motion (mount -> climb with bob -> dismount)
    if (this.ladderClimb) {
      const c = this.ladderClimb;
      c.elapsed += dt;
      const p = THREE.MathUtils.clamp(c.elapsed / c.duration, 0, 1);
      const rungStart = c.direction === 'up' ? c.rungBottom : c.rungTop;
      const rungEnd = c.direction === 'up' ? c.rungTop : c.rungBottom;

      if (p < 0.16) {
        const t = p / 0.16;
        this.position.lerpVectors(c.startPos, rungStart, t * t * (3 - 2 * t));
      } else if (p < 0.84) {
        const t = (p - 0.16) / 0.68;
        this.position.lerpVectors(rungStart, rungEnd, t);
        // Clean rhythmic climbing bob on the sprite while ascending/descending rungs
        const bob = Math.abs(Math.sin(t * Math.PI * 5.0)) * 0.08;
        this.position.y += bob;
      } else {
        const t = (p - 0.84) / 0.16;
        this.position.lerpVectors(rungEnd, c.endPos, t * t * (3 - 2 * t));
      }

      this.invulnTimer = Math.max(this.invulnTimer, 0.12);
      this.velocity.set(0, 0, 0);
      this.knockback.set(0, 0, 0);
      this.facingDir.set(0, 0, -1);
      this.direction8 = resolveDirection8(this.facingDir, camera, this.direction8);
      this.sprite.setDirection8(this.direction8);
      this.sprite.update(dt);
      this.sprite.billboardToCameraYaw(getCameraYaw(camera));

      if (p >= 1) {
        this.position.copy(c.endPos);
        this.position.y = world.getTerrainHeight(this.position.x, this.position.z) + 0.09;
        this.ladderClimb = null;
        this.sprite.play('idle', { loop: true });
      }
      return actions;
    }

    // Tick cooldowns
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.hpPotionCooldown > 0) this.hpPotionCooldown = Math.max(0, this.hpPotionCooldown - dt);
    if (this.mpPotionCooldown > 0) this.mpPotionCooldown = Math.max(0, this.mpPotionCooldown - dt);
    for (let i = 0; i < 3; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
    }
    for (const [sid, rem] of this.skillCooldownById.entries()) {
      const next = Math.max(0, rem - dt);
      if (next <= 0) this.skillCooldownById.delete(sid);
      else this.skillCooldownById.set(sid, next);
    }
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
    if (this.guardianGraceCooldown > 0) {
      this.guardianGraceCooldown = Math.max(0, this.guardianGraceCooldown - dt);
    }
    if (this.sanctuaryBuffTimer > 0) {
      this.sanctuaryBuffTimer = Math.max(0, this.sanctuaryBuffTimer - dt);
    }
    if (this.phantomVanishTimer > 0) {
      this.phantomVanishTimer = Math.max(0, this.phantomVanishTimer - dt);
    }
    if (this.postDashEmpowerTimer > 0) {
      this.postDashEmpowerTimer -= dt;
      if (this.postDashEmpowerTimer <= 0) {
        this.postDashEmpowered = false;
      }
    }
    this.timeSinceLastHit += dt;

    // Holy Shield expiration & pulsing 3D golden dome visual
    if (this.holyShieldTimer > 0 && this.holyShieldAmount > 0) {
      this.holyShieldTimer = Math.max(0, this.holyShieldTimer - dt);
      if (this.holyShieldTimer <= 0) {
        this.holyShieldAmount = 0;
        this.holyShieldMax = 0;
      }
    }
    const shieldActive = this.holyShieldAmount > 0 && this.holyShieldTimer > 0;
    this.holyShieldMesh.visible = shieldActive;
    if (shieldActive) {
      const spulse = 1 + Math.sin(this.animTime * 6.5) * 0.04;
      this.holyShieldMesh.scale.setScalar(spulse);
      this.holyShieldMesh.rotation.y = this.animTime * 0.9;
    }

    // Passive regeneration (out-of-combat HP/MP + Kuda-Kuda Kokoh out-of-hit HP regen + Mana Flow MP regen)
    if (this.combatCooldownTimer <= 0) {
      if (this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * (0.08 + this.outOfHitHpRegenPct) * dt);
      }
      if (this.mp < this.maxMp) {
        this.mp = Math.min(this.maxMp, this.mp + (this.maxMp * 0.14 + this.extraMpRegen) * dt);
      }
    } else {
      if (this.outOfHitHpRegenPct > 0 && this.timeSinceLastHit >= 2.5 && this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * this.outOfHitHpRegenPct * dt);
      }
      if (this.mp < this.maxMp) {
        this.mp = Math.min(this.maxMp, this.mp + (2.5 + this.extraMpRegen) * dt);
      }
    }

    // Update ground selection ring pulse & +7..+10 Blacksmith Enhancement Gear Aura
    this.selectionRing.visible = true;
    const idlePulse = 1 + Math.sin(this.animTime * 4.5) * 0.055;
    this.selectionRing.scale.setScalar(idlePulse);
    this.selectionRing.rotation.z = this.animTime * 0.65;

    if (this.maxEquippedEnhance >= 7) {
      const isMythic = this.maxEquippedEnhance >= 9;
      this.enhanceAuraMesh.visible = true;
      this.enhanceAuraMat.color.setHex(isMythic ? 0xffb84a : 0x6ae8ff);
      this.enhanceAuraMat.opacity = isMythic
        ? 0.52 + Math.sin(this.animTime * 5.2) * 0.14
        : 0.36 + Math.sin(this.animTime * 4.0) * 0.1;
      this.enhanceAuraMesh.rotation.z = -this.animTime * (isMythic ? 1.5 : 0.9);
      const auraScale = isMythic ? 1.08 + Math.sin(this.animTime * 5.2) * 0.06 : 0.96;
      this.enhanceAuraMesh.scale.setScalar(auraScale);

      this.enhanceOrbitGroup.visible = isMythic;
      if (isMythic) {
        this.enhanceOrbitGroup.rotation.y = this.animTime * 2.2;
        this.enhanceOrbitGroup.position.y = this.jumpHeight + Math.sin(this.animTime * 3.5) * 0.08;
      }
    } else {
      this.enhanceAuraMesh.visible = false;
      this.enhanceOrbitGroup.visible = false;
    }

    if (uiOpen) {
      this.velocity.set(0, 0, 0);
      this.chargeHoldTimer = 0;
      this.wasAttackHeld = false;
      this.chargeRingMesh.visible = false;
      this.chargeSparkMesh.visible = false;
      this.sprite.setEmissiveGlow(0x000000, 1.0);
      this.selectMotionAnimation(10, 5.5);
      this.updateBase(dt, camera, world);
      return actions;
    }

    // Parabolic Jump & Air Hang-Time Physics (Space on PC / Jump button on Mobile)
    if (
      input.consumeJump() &&
      !this.isAirborne &&
      !this.status.isIncapacitated()
    ) {
      this.jumpVelocity = 9.4;
      this.jumpHeight = 0.05;
      this.airAttackUsed = false;
      this.airHangTimer = 0;
      this.chargeHoldTimer = 0;
      this.chargeRingMesh.visible = false;
      this.chargeSparkMesh.visible = false;
      actions.push({ type: 'jump', actor: this });
    }

    if (this.airHangTimer > 0) {
      this.airHangTimer = Math.max(0, this.airHangTimer - dt);
      this.jumpHeight = Math.max(0, this.jumpHeight + this.jumpVelocity * dt * 0.25);
    } else if (this.jumpHeight > 0 || this.jumpVelocity !== 0) {
      this.jumpVelocity -= 26.0 * dt;
      this.jumpHeight += this.jumpVelocity * dt;
      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
        this.airAttackUsed = false;
      }
    }

    // Camera-relative 8-way manual movement, or world-space auto-walk direction when idle
    const rawInput = input.getMoveVector(_rawInput);
    const { forward, right } = getCameraGroundBasis(camera);
    const moveWorld = _moveWorld
      .set(0, 0, 0)
      .addScaledVector(right, rawInput.x)
      .addScaledVector(forward, -rawInput.z);
    let moveMag = Math.min(1, moveWorld.length());
    if (moveMag > 0.001) {
      moveWorld.divideScalar(moveWorld.length());
    } else if (ctx.autoMoveDir && ctx.autoMoveDir.lengthSq() > 0.001) {
      moveWorld.set(ctx.autoMoveDir.x, 0, ctx.autoMoveDir.z).normalize();
      moveMag = 1;
    }

    if (moveMag > 0.05 && this.attackFacingLockTimer <= 0) {
      this.facingDir.copy(moveWorld);
    } else if (ctx.autoAimDir && ctx.autoAimDir.lengthSq() > 0.001 && this.attackFacingLockTimer <= 0) {
      this.facingDir.set(ctx.autoAimDir.x, 0, ctx.autoAimDir.z).normalize();
    }

    // Dash (`Space` / Touch Dash)
    if (input.consumeDash() && this.dashCooldown <= 0 && !this.status.isIncapacitated()) {
      // Preserve paid skill cast if dashed right before `a4`, otherwise allow snappy basic-attack dash-cancel
      if (this.pendingRelease && !this.pendingRelease.released) {
        if (this.pendingRelease.action.type === 'class-skill') {
          this.emitPendingRelease(this.pendingRelease);
        } else {
          this.pendingRelease = null;
        }
      }
      this.actionAnimTimer = 0;
      this.dashDir.copy(moveMag > 0.05 ? moveWorld : this.facingDir).normalize();
      this.facingDir.copy(this.dashDir);
      const dir8 = resolveDirection8(this.dashDir, camera, this.direction8);
      this.direction8 = dir8;
      this.dashTimer = 0.2;
      this.dashCooldown = this.dashMaxCooldown;
      this.invulnTimer = 0.28;
      if (this.postDashCritDmgBonus > 0) {
        this.postDashEmpowered = true;
        this.postDashEmpowerTimer = 4.0;
      }
      actions.push({
        type: 'dash',
        actor: this,
        direction: this.dashDir.clone(),
        direction8: dir8,
      });
    }

    // Check 3 Active Skill Slots: [K] Slot 0, [L] Slot 1, [U] Slot 2 (plus Auto-Hunt & Quick-Slot Bar skill trigger)
    let castedSkill = false;
    const quickSkillId = input.consumeVirtualSkillById();
    if (!this.status.isIncapacitated()) {
      for (const slotIdx of [0, 1, 2] as const) {
        const skillId = this.activeSlots[slotIdx];
        const manualPress =
          input.consumeSkillSlot(slotIdx) || (quickSkillId !== null && quickSkillId === skillId);
        const autoPress = ctx.autoSkillSlot === slotIdx;
        if (!manualPress && !autoPress) continue;
        const sk = getSkillDef(skillId);
        if (!sk) continue;

        // Enforce staged Character Level requirement and minimum Lv. 1 learned requirement
        if (this.level < sk.unlockLevel) {
          if (manualPress) {
            actions.push({
              type: 'skill-locked',
              actor: this,
              skillId: sk.id,
              skillName: sk.name,
              reason: 'char-level',
              requiredLevel: sk.unlockLevel,
            });
            castedSkill = true;
            break;
          }
          continue;
        }
        if (this.getSkillLevel(sk.id) < 1) {
          if (manualPress) {
            actions.push({
              type: 'skill-locked',
              actor: this,
              skillId: sk.id,
              skillName: sk.name,
              reason: 'unlearned',
              requiredLevel: sk.unlockLevel,
            });
            castedSkill = true;
            break;
          }
          continue;
        }

        const forcedAutoTarget = !manualPress && autoPress ? ctx.autoTarget ?? null : null;
        const isFinishTrigger =
          slotIdx === 0 && (forcedAutoTarget ? forcedAutoTarget.isBroken : hasBrokenEnemyNearby);
        const cdInfo = this.getSkillCooldown(sk.id);
        const ready = cdInfo.remain <= 0 || isFinishTrigger;
        if (!ready) continue;

        if (!isFinishTrigger && this.mp < sk.mpCost) {
          actions.push({ type: 'no-mp', actor: this });
          castedSkill = true;
          break;
        }

        const scaledCd = this.getScaledSkillStats(sk.id)?.cooldown ?? sk.cooldown;
        if (!isFinishTrigger) {
          this.mp = Math.max(0, this.mp - sk.mpCost);
          this.skillCooldowns[slotIdx] = scaledCd;
          this.skillMaxCooldowns[slotIdx] = scaledCd;
          this.skillCooldownById.set(sk.id, scaledCd);
        } else {
          const finCd = Math.min(scaledCd, 2.5);
          this.skillCooldowns[slotIdx] = finCd;
          this.skillMaxCooldowns[slotIdx] = scaledCd;
          this.skillCooldownById.set(sk.id, finCd);
        }

        this.markInCombat();
        const isLongRangeSkill = !this.isMeleeRole || sk.id === 'shadow_step' || sk.id === 'pukulan_tenaga_dalam' || sk.id === 'venom_fan';
        const lockDist = (isLongRangeSkill ? 12.2 : 7.8) * this.attackRangeMult;
        const { worldDir, dir8, target } = this.resolveLockedAttackDirection(
          moveMag > 0.05 ? moveWorld : _zeroVec,
          enemies,
          camera,
          lockDist,
          isFinishTrigger,
          forcedAutoTarget,
        );
        const targetPos = target
          ? target.position.clone()
          : this.position.clone().addScaledVector(worldDir, this.isMeleeRole ? 3.2 : 5.8);

        const skillAction: PlayerActionRequest = {
          type: 'class-skill',
          actor: this,
          slotIndex: slotIdx,
          skillId: sk.id,
          origin: this.getProjectileOrigin(worldDir, camera),
          direction: worldDir,
          direction8: dir8,
          targetPos,
          lockedTarget: forcedAutoTarget,
        };

        if (
          (this.role === 'archer' ||
            this.role === 'warrior' ||
            this.role === 'mage' ||
            this.role === 'support' ||
            this.role === 'assassin') &&
          this.sprite.isFlipStrip
        ) {
          // Native 1.0x timing preserving full peak charge hold (`a3`/`f3`) and release/impact burst (`a4`/`f4`)
          const skillRate = 1.0;
          const clipDur = this.sprite.getClipDurationSec('skill', skillRate);
          const releaseTime = this.sprite.getEventTimeSec('skill', 'release', skillRate) ?? 0.45;
          this.attackCooldown = Math.max(releaseTime + 0.18, 0.56) / this.attackSpeedMult;
          this.actionAnimTimer = clipDur;
          this.actionAnimMotion = 'skill';
          this.actionAnimPlaybackRate = skillRate;
          this.attackFacingLockTimer = releaseTime + 0.16;
          this.pendingRelease = {
            action: skillAction,
            motion: 'skill',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: releaseTime + 0.08,
          };
          this.sprite.play('skill', { playbackRate: skillRate, loop: false, restart: true });
        } else {
          this.attackCooldown = 0.3 / this.attackSpeedMult;
          this.actionAnimTimer = 0.36;
          this.actionAnimMotion = this.sprite.hasMotion('skill') ? 'skill' : 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = 0.3;
          this.sprite.play(this.actionAnimMotion, { fps: 12, loop: false, restart: true });
          actions.push(skillAction);
        }
        castedSkill = true;
        break;
      }

      // Direct Quick-Slot Bar skill cast for unlocked Active Skills not currently in activeSlots[0..2]
      if (!castedSkill && quickSkillId !== null && !this.activeSlots.includes(quickSkillId)) {
        const sk = getSkillDef(quickSkillId);
        if (sk && sk.kind === 'active' && sk.role === this.role) {
          if (this.level < sk.unlockLevel) {
            actions.push({
              type: 'skill-locked',
              actor: this,
              skillId: sk.id,
              skillName: sk.name,
              reason: 'char-level',
              requiredLevel: sk.unlockLevel,
            });
            castedSkill = true;
          } else if (this.getSkillLevel(sk.id) < 1) {
            actions.push({
              type: 'skill-locked',
              actor: this,
              skillId: sk.id,
              skillName: sk.name,
              reason: 'unlearned',
              requiredLevel: sk.unlockLevel,
            });
            castedSkill = true;
          } else {
            const cdInfo = this.getSkillCooldown(sk.id);
            if (cdInfo.remain <= 0) {
              if (this.mp < sk.mpCost) {
                actions.push({ type: 'no-mp', actor: this });
                castedSkill = true;
              } else {
                const scaledCd = this.getScaledSkillStats(sk.id)?.cooldown ?? sk.cooldown;
                this.mp = Math.max(0, this.mp - sk.mpCost);
                this.skillCooldownById.set(sk.id, scaledCd);
                this.markInCombat();
                const isLongRangeSkill =
                  !this.isMeleeRole ||
                  sk.id === 'shadow_step' ||
                  sk.id === 'pukulan_tenaga_dalam' ||
                  sk.id === 'venom_fan';
                const lockDist = (isLongRangeSkill ? 12.2 : 7.8) * this.attackRangeMult;
                const { worldDir, dir8, target } = this.resolveLockedAttackDirection(
                  moveMag > 0.05 ? moveWorld : _zeroVec,
                  enemies,
                  camera,
                  lockDist,
                  false,
                  null,
                );
                const targetPos = target
                  ? target.position.clone()
                  : this.position.clone().addScaledVector(worldDir, this.isMeleeRole ? 3.2 : 5.8);

                const quickSkillAction: PlayerActionRequest = {
                  type: 'class-skill',
                  actor: this,
                  slotIndex: 1,
                  skillId: sk.id,
                  origin: this.getProjectileOrigin(worldDir, camera),
                  direction: worldDir,
                  direction8: dir8,
                  targetPos,
                  lockedTarget: null,
                };

                if (
                  (this.role === 'archer' || this.role === 'warrior' || this.role === 'mage' || this.role === 'support') &&
                  this.sprite.isFlipStrip
                ) {
                  const skillRate = 1.0;
                  const clipDur = this.sprite.getClipDurationSec('skill', skillRate);
                  const releaseTime =
                    this.sprite.getEventTimeSec('skill', 'release', skillRate) ?? 0.45;
                  this.attackCooldown = Math.max(releaseTime + 0.18, 0.56) / this.attackSpeedMult;
                  this.actionAnimTimer = clipDur;
                  this.actionAnimMotion = 'skill';
                  this.actionAnimPlaybackRate = skillRate;
                  this.attackFacingLockTimer = releaseTime + 0.16;
                  this.pendingRelease = {
                    action: quickSkillAction,
                    motion: 'skill',
                    aimDir: worldDir.clone(),
                    released: false,
                    fallbackTimer: releaseTime + 0.08,
                  };
                  this.sprite.play('skill', { playbackRate: skillRate, loop: false, restart: true });
                } else {
                  this.attackCooldown = 0.3 / this.attackSpeedMult;
                  this.actionAnimTimer = 0.36;
                  this.actionAnimMotion = this.sprite.hasMotion('skill') ? 'skill' : 'attack';
                  this.actionAnimPlaybackRate = 1.0;
                  this.attackFacingLockTimer = 0.3;
                  this.sprite.play(this.actionAnimMotion, { fps: 12, loop: false, restart: true });
                  actions.push(quickSkillAction);
                }
                castedSkill = true;
              }
            }
          }
        }
      }
    }

    // Basic Attack, Air Attack & Hold-to-Charge Heavy Attack (0.65s full charge)
    const manualBasicPress = input.consumeAttack();
    const attackHeld = input.isAttackHeld() && !this.status.isIncapacitated();
    let firedHeavyOrAir = false;

    // 1. Mid-Air Attack (snappy Aerial Slash / Aerial Shot with brief micro hang-time, 1.25x damage)
    if (
      !castedSkill &&
      manualBasicPress &&
      this.jumpHeight > 0.22 &&
      !this.airAttackUsed &&
      !this.status.isIncapacitated()
    ) {
      this.airAttackUsed = true;
      this.airHangTimer = 0.13;
      this.jumpVelocity = Math.max(this.jumpVelocity, 1.4);
      this.markInCombat();
      const lockDist = (this.isMeleeRole ? 5.6 : 13.0) * this.attackRangeMult;
      const { worldDir, dir8 } = this.resolveLockedAttackDirection(
        moveMag > 0.05 ? moveWorld : _zeroVec,
        enemies,
        camera,
        lockDist,
        false,
        null,
      );
      const airAction: PlayerActionRequest = {
        type: 'air-attack',
        actor: this,
        origin: this.getProjectileOrigin(worldDir, camera).add(new THREE.Vector3(0, this.jumpHeight, 0)),
        direction: worldDir,
        direction8: dir8,
      };
      if (
        (this.role === 'archer' ||
          this.role === 'warrior' ||
          this.role === 'mage' ||
          this.role === 'support' ||
          this.role === 'assassin') &&
        this.sprite.isFlipStrip
      ) {
        const rate = 1.6 * Math.max(0.85, this.attackSpeedMult);
        this.attackCooldown = 0.32 / this.attackSpeedMult;
        this.actionAnimTimer = 0.42 / Math.max(0.85, this.attackSpeedMult);
        this.actionAnimMotion = 'attack';
        this.actionAnimPlaybackRate = rate;
        this.attackFacingLockTimer = 0.26;
        this.pendingRelease = {
          action: airAction,
          motion: 'attack',
          aimDir: worldDir.clone(),
          released: false,
          fallbackTimer: 0.2,
        };
        this.sprite.play('attack', {
          playbackRate: rate,
          loop: false,
          restart: true,
          startCol: this.role === 'mage' || this.role === 'support' || this.role === 'assassin' ? 2 : 3,
        });
      } else {
        this.attackCooldown = 0.24 / this.attackSpeedMult;
        this.actionAnimTimer = 0.28;
        this.actionAnimMotion = 'attack';
        this.actionAnimPlaybackRate = 1.0;
        this.attackFacingLockTimer = 0.22;
        this.sprite.play('attack', { fps: 16, loop: false, restart: true });
        actions.push(airAction);
      }
      firedHeavyOrAir = true;
    }

    // 2. Hold-to-Charge Heavy Attack (only for manual hold on ground; Auto-Battle uses normal Basic + Skills)
    if (!this.isAirborne && !castedSkill && attackHeld) {
      const prevTimer = this.chargeHoldTimer;
      this.chargeHoldTimer += dt;
      if (prevTimer < 0.65 && this.chargeHoldTimer >= 0.65) {
        this.chargeFullFlashTimer = 0.22;
        actions.push({ type: 'charge-ready', actor: this });
      }
    } else if (this.wasAttackHeld && !attackHeld) {
      // Released Basic Attack button
      if (!this.isAirborne && !castedSkill && this.chargeHoldTimer >= 0.65 && !this.status.isIncapacitated()) {
        this.markInCombat();
        const lockDist = (this.isMeleeRole ? 6.2 : 13.5) * this.attackRangeMult;
        const { worldDir, dir8 } = this.resolveLockedAttackDirection(
          moveMag > 0.05 ? moveWorld : _zeroVec,
          enemies,
          camera,
          lockDist,
          false,
          null,
        );
        const heavyAction: PlayerActionRequest = {
          type: 'charged-heavy',
          actor: this,
          origin: this.getProjectileOrigin(worldDir, camera),
          direction: worldDir,
          direction8: dir8,
        };
        if (
          (this.role === 'archer' ||
            this.role === 'warrior' ||
            this.role === 'mage' ||
            this.role === 'support' ||
            this.role === 'assassin') &&
          this.sprite.isFlipStrip
        ) {
          // Already charged 0.65s: snap into peak charge hold (`f3`/`a3`) -> immediate explosive release (`f4`/`a4`)
          const rate = 1.35 * Math.max(0.85, this.attackSpeedMult);
          this.attackCooldown = 0.44 / this.attackSpeedMult;
          this.actionAnimTimer = 0.46 / Math.max(0.85, this.attackSpeedMult);
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = rate;
          this.attackFacingLockTimer = 0.34;
          this.pendingRelease = {
            action: heavyAction,
            motion: 'attack',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: 0.18,
          };
          this.sprite.play('attack', {
            playbackRate: rate,
            loop: false,
            restart: true,
            startCol: this.role === 'mage' || this.role === 'support' || this.role === 'assassin' ? 3 : 4,
          });
        } else {
          this.attackCooldown = 0.42 / this.attackSpeedMult;
          this.actionAnimTimer = 0.4;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = 0.34;
          this.sprite.play('attack', { fps: 13, loop: false, restart: true });
          if (this.isMeleeRole) {
            this.knockback.addScaledVector(worldDir, 7.8);
          }
          actions.push(heavyAction);
        }
        firedHeavyOrAir = true;
      }
      this.chargeHoldTimer = 0;
    } else if (!attackHeld) {
      this.chargeHoldTimer = 0;
    }
    this.wasAttackHeld = attackHeld;

    // Update glowing Charge Ring & Gathering Spark Aura visuals
    if (this.chargeFullFlashTimer > 0) {
      this.chargeFullFlashTimer = Math.max(0, this.chargeFullFlashTimer - dt);
    }
    const chargeProg = this.chargeProgress;
    if (chargeProg > 0.01 && !this.isAirborne) {
      const fullyCharged = chargeProg >= 0.999;
      this.chargeRingMesh.visible = true;
      this.chargeSparkMesh.visible = true;

      const pulse = fullyCharged ? 1.12 + Math.sin(this.animTime * 18) * 0.1 : 0.65 + chargeProg * 0.42;
      this.chargeRingMesh.scale.setScalar(pulse);
      this.chargeRingMesh.rotation.z = this.animTime * (fullyCharged ? 3.8 : 1.8);
      this.chargeRingMat.opacity = fullyCharged ? 0.92 : 0.25 + chargeProg * 0.55;
      this.chargeRingMat.color.setHex(
        this.chargeFullFlashTimer > 0 ? 0xffffff : fullyCharged ? 0xffe46b : this.spec.ringColor,
      );

      // Gathering spark ring contracts inward while charging, then radiates smoothly when ready
      const sparkScale = fullyCharged
        ? 0.95 + Math.sin(this.animTime * 15) * 0.12
        : 1.55 - chargeProg * 0.72;
      this.chargeSparkMesh.scale.setScalar(sparkScale);
      this.chargeSparkMesh.rotation.z = -this.animTime * 4.5;
      this.chargeSparkMat.opacity = fullyCharged ? 0.85 : 0.22 + chargeProg * 0.52;
    } else {
      this.chargeRingMesh.visible = false;
      this.chargeSparkMesh.visible = false;
    }

    // 3. Standard Instant Basic Attack (fires immediately on tap with zero input delay!)
    if (
      !castedSkill &&
      !firedHeavyOrAir &&
      (manualBasicPress || Boolean(ctx.autoBasicAttack)) &&
      this.attackCooldown <= 0 &&
      !this.status.isIncapacitated()
    ) {
      this.markInCombat();
      const forcedAutoTarget = !manualBasicPress && ctx.autoBasicAttack ? ctx.autoTarget ?? null : null;
      const lockDist = (this.isMeleeRole ? 4.9 : 12.2) * this.attackRangeMult;
      const { worldDir, dir8 } = this.resolveLockedAttackDirection(
        moveMag > 0.05 ? moveWorld : _zeroVec,
        enemies,
        camera,
        lockDist,
        false,
        forcedAutoTarget,
      );

      if (this.role === 'warrior') {
        const step = this.comboStep;
        this.comboStep = (this.comboStep + 1) % 3;
        this.comboResetTimer = 0.8;
        const meleeAction: PlayerActionRequest = {
          type: 'warrior-melee',
          actor: this,
          comboStep: step,
          direction: worldDir,
          direction8: dir8,
        };
        if (this.sprite.isFlipStrip) {
          // Snappy 1.30x Sunforge Cleave playback (1.15x on combo finisher), registering melee hit & VFX on `a4`
          const attackRate = (step === 2 ? 1.15 : 1.3) * Math.max(0.85, this.attackSpeedMult);
          const clipDur = this.sprite.getClipDurationSec('attack', attackRate);
          const hitTime =
            this.sprite.getEventTimeSec('attack', 'hit', attackRate) ??
            this.sprite.getEventTimeSec('attack', 'release', attackRate) ??
            0.346;
          this.attackCooldown = hitTime + (step === 2 ? 0.22 : 0.14) / Math.max(0.85, this.attackSpeedMult);
          this.actionAnimTimer = clipDur;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = attackRate;
          this.attackFacingLockTimer = hitTime + 0.14;
          this.pendingRelease = {
            action: meleeAction,
            motion: 'attack',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: hitTime + 0.08,
          };
          this.sprite.play('attack', { playbackRate: attackRate, loop: false, restart: true });
        } else {
          this.attackCooldown = (step === 2 ? 0.36 : 0.22) / this.attackSpeedMult;
          this.actionAnimTimer = step === 2 ? 0.34 : 0.25;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = step === 2 ? 0.28 : 0.18;
          this.sprite.play('attack', { fps: step === 2 ? 12 : 16, loop: false, restart: true });
          this.knockback.addScaledVector(worldDir, step === 2 ? 7.2 : 4.0);
          actions.push(meleeAction);
        }
      } else if (this.role === 'silat') {
        const step = this.comboStep;
        this.comboStep = (this.comboStep + 1) % 3;
        this.comboResetTimer = 0.75;
        this.attackCooldown = (step === 2 ? 0.28 : 0.17) / this.attackSpeedMult;
        this.actionAnimTimer = step === 2 ? 0.28 : 0.2;
        this.attackFacingLockTimer = step === 2 ? 0.24 : 0.16;
        this.sprite.play('attack', { fps: step === 2 ? 15 : 18, loop: false, restart: true });
        this.knockback.addScaledVector(worldDir, step === 2 ? 6.5 : 4.2);
        actions.push({
          type: 'silat-melee',
          actor: this,
          comboStep: step,
          direction: worldDir,
          direction8: dir8,
        });
      } else if (this.role === 'assassin') {
        const step = this.comboStep;
        this.comboStep = (this.comboStep + 1) % 3;
        this.comboResetTimer = 0.7;
        const meleeAction: PlayerActionRequest = {
          type: 'assassin-melee',
          actor: this,
          comboStep: step,
          direction: worldDir,
          direction8: dir8,
        };
        if (this.sprite.isFlipStrip) {
          // Razor-fast 1.35x Eclipse Slash playback (1.22x combo finisher), syncing hit & crescent VFX strictly to `f4`
          const attackRate = (step === 2 ? 1.22 : 1.35) * Math.max(0.85, this.attackSpeedMult);
          const clipDur = this.sprite.getClipDurationSec('attack', attackRate);
          const hitTime =
            this.sprite.getEventTimeSec('attack', 'hit', attackRate) ??
            this.sprite.getEventTimeSec('attack', 'release', attackRate) ??
            0.274;
          this.attackCooldown = hitTime + (step === 2 ? 0.16 : 0.1) / Math.max(0.85, this.attackSpeedMult);
          this.actionAnimTimer = clipDur;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = attackRate;
          this.attackFacingLockTimer = hitTime + 0.12;
          this.pendingRelease = {
            action: meleeAction,
            motion: 'attack',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: hitTime + 0.08,
          };
          this.sprite.play('attack', { playbackRate: attackRate, loop: false, restart: true });
        } else {
          this.attackCooldown = (step === 2 ? 0.24 : 0.15) / this.attackSpeedMult;
          this.actionAnimTimer = step === 2 ? 0.24 : 0.17;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = step === 2 ? 0.2 : 0.14;
          this.sprite.play('attack', { fps: step === 2 ? 17 : 20, loop: false, restart: true });
          this.knockback.addScaledVector(worldDir, step === 2 ? 6.0 : 3.8);
          actions.push(meleeAction);
        }
      } else if (this.role === 'mage') {
        const boltAction: PlayerActionRequest = {
          type: 'mage-bolt',
          actor: this,
          origin: this.getProjectileOrigin(worldDir, camera),
          direction: worldDir,
          direction8: dir8,
        };
        if (this.sprite.isFlipStrip) {
          // Snappy 1.30x basic cast playback, firing ranged arcane bolt & orb burst VFX cleanly on `f4` release
          const attackRate = 1.3 * Math.max(0.85, this.attackSpeedMult);
          const clipDur = this.sprite.getClipDurationSec('attack', attackRate);
          const releaseTime = this.sprite.getEventTimeSec('attack', 'release', attackRate) ?? 0.302;
          this.attackCooldown = releaseTime + 0.15 / Math.max(0.85, this.attackSpeedMult);
          this.actionAnimTimer = clipDur;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = attackRate;
          this.attackFacingLockTimer = releaseTime + 0.14;
          this.pendingRelease = {
            action: boltAction,
            motion: 'attack',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: releaseTime + 0.08,
          };
          this.sprite.play('attack', { playbackRate: attackRate, loop: false, restart: true });
        } else {
          this.attackCooldown = 0.33 / this.attackSpeedMult;
          this.actionAnimTimer = 0.26;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = 0.22;
          this.sprite.play('attack', { fps: 14, loop: false, restart: true });
          actions.push(boltAction);
        }
      } else if (this.role === 'support') {
        const holyBoltAction: PlayerActionRequest = {
          type: 'support-bolt',
          actor: this,
          origin: this.getProjectileOrigin(worldDir, camera),
          direction: worldDir,
          direction8: dir8,
        };
        if (this.sprite.isFlipStrip) {
          // Snappy 1.30x radiant cast playback, launching holy sunburst bolt cleanly on `f4` release
          const attackRate = 1.3 * Math.max(0.85, this.attackSpeedMult);
          const clipDur = this.sprite.getClipDurationSec('attack', attackRate);
          const releaseTime = this.sprite.getEventTimeSec('attack', 'release', attackRate) ?? 0.302;
          this.attackCooldown = releaseTime + 0.15 / Math.max(0.85, this.attackSpeedMult);
          this.actionAnimTimer = clipDur;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = attackRate;
          this.attackFacingLockTimer = releaseTime + 0.14;
          this.pendingRelease = {
            action: holyBoltAction,
            motion: 'attack',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: releaseTime + 0.08,
          };
          this.sprite.play('attack', { playbackRate: attackRate, loop: false, restart: true });
        } else {
          this.attackCooldown = 0.3 / this.attackSpeedMult;
          this.actionAnimTimer = 0.25;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = 0.2;
          this.sprite.play('attack', { fps: 14, loop: false, restart: true });
          actions.push(holyBoltAction);
        }
      } else {
        const shotAction: PlayerActionRequest = {
          type: 'archer-shot',
          actor: this,
          origin: this.getProjectileOrigin(worldDir),
          direction: worldDir,
          direction8: dir8,
        };
        if (this.sprite.isFlipStrip) {
          // Snappy ~1.35x playback of Piercing Gale-Gear Shot, firing arrow cleanly on `a4` release
          const attackRate = 1.35 * Math.max(0.85, this.attackSpeedMult);
          const clipDur = this.sprite.getClipDurationSec('attack', attackRate);
          const releaseTime = this.sprite.getEventTimeSec('attack', 'release', attackRate) ?? 0.333;
          this.attackCooldown = releaseTime + 0.14 / Math.max(0.85, this.attackSpeedMult);
          this.actionAnimTimer = clipDur;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = attackRate;
          this.attackFacingLockTimer = releaseTime + 0.12;
          this.pendingRelease = {
            action: shotAction,
            motion: 'attack',
            aimDir: worldDir.clone(),
            released: false,
            fallbackTimer: releaseTime + 0.08,
          };
          this.sprite.play('attack', { playbackRate: attackRate, loop: false, restart: true });
        } else {
          this.attackCooldown = 0.24 / this.attackSpeedMult;
          this.actionAnimTimer = 0.22;
          this.actionAnimMotion = 'attack';
          this.actionAnimPlaybackRate = 1.0;
          this.attackFacingLockTimer = 0.18;
          this.sprite.play('attack', { fps: 16, loop: false, restart: true });
          actions.push(shotAction);
        }
      }
    }

    // Apply movement velocity
    const speedMult = this.status.getSpeedMultiplier();
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.velocity.copy(this.dashDir).multiplyScalar(this.spec.dashSpeed);
      this.sprite.setEmissiveGlow(this.spec.dashGlowColor, 0.8);
    } else if (moveMag > 0.05) {
      if (this.phantomVanishTimer > 0) {
        this.sprite.setEmissiveGlow(0x5b28c4, 1.1);
      } else if (this.postDashEmpowered) {
        this.sprite.setEmissiveGlow(0x9e5b14, 0.55);
      } else if (
        this.role === 'archer' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 4 || this.sprite.getFrameColumn() === 5)
      ) {
        this.sprite.setEmissiveGlow(0x22787a, 0.65);
      } else if (
        this.role === 'warrior' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 4 || this.sprite.getFrameColumn() === 5)
      ) {
        this.sprite.setEmissiveGlow(0x9e4b0a, 0.62);
      } else if (
        this.role === 'mage' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 3 || this.sprite.getFrameColumn() === 4)
      ) {
        this.sprite.setEmissiveGlow(0x287ea8, 0.58);
      } else if (
        this.role === 'support' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 3 || this.sprite.getFrameColumn() === 4)
      ) {
        this.sprite.setEmissiveGlow(0xa88218, 0.56);
      } else if (
        this.role === 'assassin' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 3 || this.sprite.getFrameColumn() === 4)
      ) {
        this.sprite.setEmissiveGlow(0x7d32c8, 0.62);
      } else {
        this.sprite.setEmissiveGlow(0x000000, 1.0);
      }
      // Allow crisp movement recovery once flip-strip release (`f4`/`a4`) has already executed
      const recoveryCol =
        this.role === 'mage' || this.role === 'support' || this.role === 'assassin' ? 6 : 7;
      const inFlipStripRecovery =
        (this.role === 'archer' ||
          this.role === 'warrior' ||
          this.role === 'mage' ||
          this.role === 'support' ||
          this.role === 'assassin') &&
        this.sprite.isFlipStrip &&
        this.actionAnimMotion === 'attack' &&
        this.pendingRelease === null &&
        this.sprite.getFrameColumn() >= recoveryCol;
      if (inFlipStripRecovery) {
        this.actionAnimTimer = 0;
      }
      const attackSlow = this.actionAnimTimer > 0 ? 0.45 : 1.0;
      this.velocity.copy(moveWorld).multiplyScalar(this.moveSpeed * moveMag * speedMult * attackSlow);
    } else {
      if (this.phantomVanishTimer > 0) {
        this.sprite.setEmissiveGlow(0x5b28c4, 1.1);
      } else if (this.postDashEmpowered) {
        this.sprite.setEmissiveGlow(0x9e5b14, 0.55);
      } else if (
        this.role === 'archer' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 4 || this.sprite.getFrameColumn() === 5)
      ) {
        this.sprite.setEmissiveGlow(0x22787a, 0.65);
      } else if (
        this.role === 'warrior' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 4 || this.sprite.getFrameColumn() === 5)
      ) {
        this.sprite.setEmissiveGlow(0x9e4b0a, 0.62);
      } else if (
        this.role === 'mage' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 3 || this.sprite.getFrameColumn() === 4)
      ) {
        this.sprite.setEmissiveGlow(0x287ea8, 0.58);
      } else if (
        this.role === 'support' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 3 || this.sprite.getFrameColumn() === 4)
      ) {
        this.sprite.setEmissiveGlow(0xa88218, 0.56);
      } else if (
        this.role === 'assassin' &&
        this.sprite.isFlipStrip &&
        this.actionAnimTimer > 0 &&
        this.actionAnimMotion === 'skill' &&
        (this.sprite.getFrameColumn() === 3 || this.sprite.getFrameColumn() === 4)
      ) {
        this.sprite.setEmissiveGlow(0x7d32c8, 0.62);
      } else {
        this.sprite.setEmissiveGlow(0x000000, 1.0);
      }
      this.velocity.set(0, 0, 0);
    }

    this.selectMotionAnimation(this.dashTimer > 0 ? 15 : 10, 5.5);
    this.updateBase(dt, camera, world);

    // Safety fallback & drain of frame-synced `a4` release events on the exact same frame
    if (this.pendingRelease && !this.pendingRelease.released) {
      this.pendingRelease.fallbackTimer -= dt;
      if (this.pendingRelease.fallbackTimer <= 0) {
        this.emitPendingRelease(this.pendingRelease);
      }
    }
    if (this.pendingFrameActions.length > 0) {
      for (let i = 0; i < this.pendingFrameActions.length; i++) {
        actions.push(this.pendingFrameActions[i]);
      }
      this.pendingFrameActions.length = 0;
    }

    // Crisp knockback tilt fallback for clip-kit characters without a dedicated hurt clip (keeps current facing direction row)
    if (this.sprite.isFlipStrip && !this.sprite.hasDedicatedHurt) {
      if (this.hurtAnimTimer > 0) {
        const p = THREE.MathUtils.clamp(this.hurtAnimTimer / Math.max(0.1, this.hurtAnimDuration), 0, 1);
        const dir = this.sprite.getDirection8();
        const facingLeft = dir === Direction8.W || dir === Direction8.SW || dir === Direction8.NW;
        const tiltSign = facingLeft ? -1 : 1;
        this.sprite.setTiltZ(tiltSign * p * 0.24);
      } else {
        this.sprite.setTiltZ(0);
      }
    }

    return actions;
  }

  private selectMotionAnimation(walkFps: number, idleFps: number): void {
    if (this.sprite.isFlipStrip) {
      if (this.actionAnimTimer > 0) {
        this.sprite.play(this.actionAnimMotion, {
          playbackRate: this.actionAnimPlaybackRate,
          loop: false,
        });
      } else if (this.hurtAnimTimer > 0) {
        if (this.sprite.hasDedicatedHurt) {
          this.sprite.play('hurt', { playbackRate: 1.0, loop: false });
        } else {
          // Zero-cost fallback: crisp hit-flash + knockback tilt using Gale-Clockwork idle pose
          this.sprite.play('idle', { fps: 0, loop: false, startCol: 0 });
        }
      } else if (this.velocity.lengthSq() > 0.25) {
        const walkRate = this.dashTimer > 0 ? 1.45 : THREE.MathUtils.clamp(this.moveSpeedMult, 0.85, 1.35);
        this.sprite.play('walk', { playbackRate: walkRate, loop: true });
      } else {
        this.sprite.play('idle', { playbackRate: 1.0, loop: true });
      }
      return;
    }

    if (this.actionAnimTimer > 0) {
      this.sprite.play(this.actionAnimMotion, {
        fps: this.actionAnimMotion === 'skill' ? 12 : 13,
        loop: false,
      });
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
    this.holyShieldMesh.geometry.dispose();
    (this.holyShieldMesh.material as THREE.Material).dispose();
    this.chargeRingMesh.geometry.dispose();
    this.chargeRingMat.dispose();
    this.chargeSparkMesh.geometry.dispose();
    this.chargeSparkMat.dispose();
    this.enhanceAuraMesh.geometry.dispose();
    this.enhanceAuraMat.dispose();
    const orbitDisposedGeos = new Set<THREE.BufferGeometry>();
    const orbitDisposedMats = new Set<THREE.Material>();
    this.enhanceOrbitGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !orbitDisposedGeos.has(obj.geometry)) {
          orbitDisposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const m = obj.material as THREE.Material;
        if (m && !orbitDisposedMats.has(m)) {
          orbitDisposedMats.add(m);
          m.dispose();
        }
      }
    });
    super.dispose();
  }
}

const _rawInput = new THREE.Vector3();
const _moveWorld = new THREE.Vector3();
const _tmpRawDir = new THREE.Vector3();
const _zeroVec = new THREE.Vector3(0, 0, 0);
