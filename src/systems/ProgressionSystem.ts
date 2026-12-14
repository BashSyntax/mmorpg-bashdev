import {
  ALL_EQUIP_SLOTS,
  canClassEquipItem,
  clampEnhanceLevel,
  formatEnhancedName,
  getEffectiveItemStats,
  getEnhanceRequirement,
  getItemBuyPrice,
  getItemDef,
  getItemJobRequirement,
  getItemSellPrice,
  MAX_ENHANCE_LEVEL,
  type EquipSlot,
  type ItemCategory,
  type ItemDefinition,
  type ItemRarity,
  type JobRequirement,
} from './Items';
import {
  clampSkillLevel,
  getDefaultActiveLoadout,
  getDefaultPassiveLoadout,
  getScaledPassiveEffects,
  getScaledSkillStats,
  getSkillDef,
  getSkillsForClass,
  isPlayerClass,
  MAX_SKILL_LEVEL,
  SKILL_RESET_GOLD_COST,
  type JobType,
  type PlayerClass,
  type ScaledPassiveStats,
  type ScaledSkillStats,
  type SkillDefinition,
} from './SkillsSystem';
import {
  createDefaultAutoSettings,
  createDefaultQuickSlots,
  isValidQuickSlotEntry,
  QUICK_SLOT_COUNT,
  resolveHpPotionCandidateOrder,
  resolveMpPotionCandidateOrder,
  sanitizeAutoSettings,
  sanitizeQuickSlots,
  type AutoSettingsConfig,
  type QuickSlotEntry,
} from './AutoSettings';

import {
  BASE_INVENTORY_SLOTS,
  INVENTORY_EXPAND_STEP,
  InventorySystem,
  MAX_INVENTORY_SLOTS,
  sanitizeMaxInventorySlots,
  type InventoryExpandResult,
} from './InventorySystem';

export type { JobType, InventoryExpandResult };
export { BASE_INVENTORY_SLOTS, INVENTORY_EXPAND_STEP, MAX_INVENTORY_SLOTS };

export const SAVE_STORAGE_KEY = 'aetheria_mmorpg_save_v1';
export const MAX_LEVEL = 40;
export const DEF_MITIGATION_K = 50;
export const BAG_CAPACITY = BASE_INVENTORY_SLOTS;
export const LOCKED_EXPANSION_SLOTS = INVENTORY_EXPAND_STEP;

export interface CombatPowerStats {
  atk: number;
  def: number;
  maxHp: number;
  critRate?: number;
  totalSkillLevels?: number;
  totalEnhanceLevels?: number;
}

/**
 * Unified Combat Power (CP) formula shared across Player, Monsters, and Zone recommendations.
 * Factors ATK, DEF, MaxHP, CritRate, Skill Upgrade Levels, and Gear Enhancement levels.
 */
export function calculateCombatPower(stats: CombatPowerStats): number {
  const atk = Math.max(0, stats.atk);
  const def = Math.max(0, stats.def);
  const maxHp = Math.max(0, stats.maxHp);
  const critRate = Math.max(0, stats.critRate ?? 0);
  const totalSkillLevels = Math.max(0, stats.totalSkillLevels ?? 0);
  const totalEnhanceLevels = Math.max(0, stats.totalEnhanceLevels ?? 0);
  return Math.round(
    atk * 12 +
      def * 10 +
      maxHp * 0.6 +
      critRate * 800 +
      totalSkillLevels * 25 +
      totalEnhanceLevels * 18,
  );
}

export type InventorySortMode = 'rarity-desc' | 'rarity-asc' | 'job' | 'newest';

export interface JobGrowthCurve {
  classLabel: string;
  defaultName: string;
  tagline: string;
  baseMaxHp: number;
  baseMaxMp: number;
  baseAtk: number;
  baseDef: number;
  hpPerLevel: number;
  mpPerLevel: number;
  atkPerLevel: number;
  defPerLevel: number;
  /** Optional innate class combat traits */
  baseCritBonus?: number;
  baseAttackSpeedPct?: number;
  baseMoveSpeedPct?: number;
  baseDodgeChance?: number;
}

export const JOB_CURVES: Record<PlayerClass, JobGrowthCurve> = {
  warrior: {
    classLabel: 'Warrior',
    defaultName: 'Vaelen',
    tagline: 'Melee vanguard with high HP & DEF, devastating sword combos, and crushing shield slams.',
    baseMaxHp: 340,
    baseMaxMp: 85,
    baseAtk: 30,
    baseDef: 20,
    hpPerLevel: 44,
    mpPerLevel: 10,
    atkPerLevel: 5,
    defPerLevel: 4,
  },
  mage: {
    classLabel: 'Mage',
    defaultName: 'Lyra',
    tagline: 'Elemental arcanist with vast MP reserves, explosive Fireballs, Frost Nova, and Meteor Strike.',
    baseMaxHp: 245,
    baseMaxMp: 145,
    baseAtk: 36,
    baseDef: 12,
    hpPerLevel: 28,
    mpPerLevel: 22,
    atkPerLevel: 6,
    defPerLevel: 2,
  },
  archer: {
    classLabel: 'Archer',
    defaultName: 'Rowan',
    tagline: 'Agile marksman boasting rapid attack speed, piercing volleys, and lethal Eagle Eye crits.',
    baseMaxHp: 270,
    baseMaxMp: 110,
    baseAtk: 33,
    baseDef: 14,
    hpPerLevel: 34,
    mpPerLevel: 14,
    atkPerLevel: 6,
    defPerLevel: 3,
  },
  silat: {
    classLabel: 'Silat',
    defaultName: 'Bima',
    tagline: 'Indonesian Pendekar mastering rapid melee combos, sweeping stuns, evasion, and Tenaga Dalam.',
    baseMaxHp: 300,
    baseMaxMp: 100,
    baseAtk: 32,
    baseDef: 17,
    hpPerLevel: 38,
    mpPerLevel: 12,
    atkPerLevel: 6,
    defPerLevel: 3,
    baseCritBonus: 0.06,
    baseAttackSpeedPct: 0.12,
    baseDodgeChance: 0.08,
  },
  support: {
    classLabel: 'Support',
    defaultName: 'Seraphina',
    tagline: 'Radiant Cleric with high MP, solid DEF, Holy Smite, Sacred Heal, and protective sanctuaries.',
    baseMaxHp: 285,
    baseMaxMp: 155,
    baseAtk: 28,
    baseDef: 18,
    hpPerLevel: 35,
    mpPerLevel: 24,
    atkPerLevel: 5,
    defPerLevel: 4,
  },
  assassin: {
    classLabel: 'Assassin',
    defaultName: 'Kael',
    tagline: 'High-burst Rogue with blinding speed, guaranteed backstab crits, venom fans, and executions.',
    baseMaxHp: 230,
    baseMaxMp: 115,
    baseAtk: 37,
    baseDef: 10,
    hpPerLevel: 26,
    mpPerLevel: 15,
    atkPerLevel: 7,
    defPerLevel: 2,
    baseCritBonus: 0.12,
    baseAttackSpeedPct: 0.18,
    baseMoveSpeedPct: 0.08,
  },
};

export type EquippedGear = Record<EquipSlot, string | null>;
export type EquippedGearLocks = Record<EquipSlot, boolean>;
export type EquippedGearEnhance = Record<EquipSlot, number>;

export function createEmptyEquipment(): EquippedGear {
  return {
    weapon: null,
    offhand: null,
    armor: null,
    boots: null,
    ring: null,
    necklace: null,
  };
}

export function createEmptyEquipmentLocks(): EquippedGearLocks {
  return {
    weapon: false,
    offhand: false,
    armor: false,
    boots: false,
    ring: false,
    necklace: false,
  };
}

export function createEmptyEquipmentEnhance(): EquippedGearEnhance {
  return {
    weapon: 0,
    offhand: 0,
    armor: 0,
    boots: 0,
    ring: 0,
    necklace: 0,
  };
}

export interface PlayerProgressionState {
  name: string;
  role: PlayerClass;
  level: number;
  exp: number;
  expToNextLevel: number;
  /** Final derived stats (base + gear + active passives) */
  maxHp: number;
  hp: number;
  maxMp: number;
  mp: number;
  atk: number;
  def: number;
  /** Bonus breakdown (equipment + passive contributions over bare base) */
  bonusAtk: number;
  bonusDef: number;
  bonusMaxHp: number;
  bonusMaxMp: number;
  /** Derived passive combat modifiers */
  moveSpeedMult: number;
  attackSpeedMult: number;
  dashCdMult: number;
  critRateBonus: number;
  critDamageBonus: number;
  attackRangeMult: number;
  lifestealPct: number;
  extraMpRegen: number;
  dodgeChance: number;
  knockbackResistPct: number;
  outOfHitHpRegenPct: number;
  postDashCritDmgBonus: number;
  healingPowerPct: number;
  hasGuardianGrace: boolean;
  guardianGraceShieldPct: number;
  guardianGraceCooldown: number;
  equipment: EquippedGear;
  equipmentLocked: EquippedGearLocks;
  equipmentEnhance: EquippedGearEnhance;
  activeSlots: [string | null, string | null, string | null];
  passiveSlots: [string | null, string | null];
  skillPoints: number;
  skillLevels: Record<string, number>;
  autoSettings: AutoSettingsConfig;
  quickSlots: Array<QuickSlotEntry | null>;
}

export interface LockableItemRef {
  locked?: boolean;
  isEquipped?: boolean;
}

/** Protection guard: locked or currently equipped items cannot be permanently dropped */
export function canDropItem(item: LockableItemRef | null | undefined): boolean {
  if (!item) return false;
  return item.locked !== true && item.isEquipped !== true;
}

/** Protection guard: locked (or currently equipped) items cannot be sold to merchants */
export function canSellItem(item: LockableItemRef | null | undefined): boolean {
  if (!item) return false;
  return item.locked !== true && item.isEquipped !== true;
}

/** Protection guard: locked (or currently equipped) items cannot be traded with other players */
export function canTradeItem(item: LockableItemRef | null | undefined): boolean {
  if (!item) return false;
  return item.locked !== true && item.isEquipped !== true;
}

export interface InventorySlot {
  uid: string;
  itemId: string;
  quantity: number;
  locked?: boolean;
  /** Blacksmith gear enhancement level (0..10) for equipment instances */
  enhanceLevel?: number;
  /** Monotonically increasing sequence number for deterministic Newest sorting */
  acquiredOrder?: number;
}

export interface EnhanceAttemptResult {
  ok: boolean;
  succeeded: boolean;
  itemName: string;
  prevLevel: number;
  newLevel: number;
  message: string;
}

export interface SellActionResult extends ActionResult {
  goldEarned?: number;
  soldCount?: number;
}

export interface LevelUpEvent {
  newLevel: number;
  levelsGained: number;
  skillPointsGained: number;
  hpGain: number;
  mpGain: number;
  atkGain: number;
  defGain: number;
  newlyUnlockedSkills: SkillDefinition[];
}

export interface SkillUpgradeResult extends ActionResult {
  skillId?: string;
  skillName?: string;
  newLevel?: number;
  isMaxed?: boolean;
}

export interface SkillResetResult extends ActionResult {
  refundedPoints?: number;
  goldSpent?: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  healedHp?: number;
  healedMp?: number;
  equippedItem?: ItemDefinition;
  unequippedItem?: ItemDefinition;
  /** Optional new UID to keep selection focused cleanly after Equip/Unequip */
  nextSelectUid?: string | null;
}

interface SerializedSingleCharSave {
  version: 2;
  gold: number;
  maxInventorySlots?: number;
  currentZone?: { x: number; y: number };
  character: {
    name: string;
    role: PlayerClass;
    level: number;
    exp: number;
    hp: number;
    mp: number;
    equipment: Partial<EquippedGear>;
    equipmentLocked?: Partial<EquippedGearLocks>;
    equipmentEnhance?: Partial<EquippedGearEnhance>;
    activeSlots: [string | null, string | null, string | null];
    passiveSlots: [string | null, string | null];
    skillPoints?: number;
    skillLevels?: Record<string, number>;
    autoSettings?: Partial<AutoSettingsConfig>;
    quickSlots?: Array<QuickSlotEntry | null>;
  };
  inventory: Array<{ itemId: string; quantity: number; locked?: boolean; enhanceLevel?: number }>;
  quests?: unknown;
  autoSettings?: Partial<AutoSettingsConfig>;
  quickSlots?: Array<QuickSlotEntry | null>;
}

const RARITY_RANK: Record<ItemRarity, number> = {
  legend: 5,
  epic: 4,
  rare: 3,
  uncommon: 2,
  common: 1,
};

const CATEGORY_RANK: Record<ItemCategory, number> = {
  equipment: 1,
  consumable: 2,
  material: 3,
  key: 4,
};

const JOB_RANK: Record<JobRequirement, number> = {
  warrior: 1,
  mage: 2,
  archer: 3,
  silat: 4,
  support: 5,
  assassin: 6,
  any: 7,
};

export function computeExpToNextLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return Math.round(100 * Math.pow(clamped, 1.45));
}

export function computeBaseStatsForLevel(role: PlayerClass, level: number): {
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
} {
  const curve = JOB_CURVES[role];
  const lvlDelta = Math.max(0, level - 1);
  return {
    maxHp: curve.baseMaxHp + curve.hpPerLevel * lvlDelta,
    maxMp: curve.baseMaxMp + curve.mpPerLevel * lvlDelta,
    atk: curve.baseAtk + curve.atkPerLevel * lvlDelta,
    def: curve.baseDef + curve.defPerLevel * lvlDelta,
  };
}

/** Ratio-based defense mitigation so defense scales cleanly without zeroing damage */
export function applyDefenseMitigation(rawDamage: number, targetDef: number): number {
  const effDef = Math.max(0, targetDef);
  const mult = DEF_MITIGATION_K / (DEF_MITIGATION_K + effDef);
  return Math.max(1, Math.round(rawDamage * mult));
}

/**
 * Classic Single-Character MMORPG Account Progression System.
 * Manages Hero stats, Gear + Lock states, 40-slot Bag Capacity + Sorting,
 * 3 Active + 2 Passive skills, Gold, and localStorage persistence.
 */
export class ProgressionSystem {
  public gold = 0;
  public bagCapacity = BASE_INVENTORY_SLOTS;
  public currentZone: { x: number; y: number } = { x: 0, y: 0 };
  public character: PlayerProgressionState | null = null;
  public inventory: InventorySlot[] = [];
  public readonly inventorySystem: InventorySystem;

  private uidCounter = 1;
  private readonly listeners = new Set<() => void>();
  private questSerializer: (() => unknown) | null = null;
  private loadedQuestsData: unknown = null;

  constructor(loadFromStorage = true) {
    const self = this;
    this.inventorySystem = new InventorySystem({
      get gold() {
        return self.gold;
      },
      set gold(v: number) {
        self.gold = v;
      },
      get bagCapacity() {
        return self.bagCapacity;
      },
      set bagCapacity(v: number) {
        self.bagCapacity = v;
      },
      save: () => this.save(),
      notifyChanged: () => this.emitChange(),
    });
    if (loadFromStorage) {
      this.load();
    }
  }

  public getMaxSlots(): number {
    return this.inventorySystem.getMaxSlots();
  }

  public getNextExpandCost(): number | null {
    return this.inventorySystem.getNextExpandCost();
  }

  public canExpandInventory(): boolean {
    return this.inventorySystem.canExpandInventory();
  }

  public expandInventory(): InventoryExpandResult {
    return this.inventorySystem.expandInventory();
  }

  /** Attach QuestSystem serializer so quest progress persists inside `aetheria_mmorpg_save_v1` */
  attachQuestSerializer(serializer: () => unknown): void {
    this.questSerializer = serializer;
  }

  /** Raw quest payload read during `load()` for QuestSystem hydration */
  getLoadedQuestsData(): unknown {
    return this.loadedQuestsData;
  }

  /** Persist player's active world grid tile `(gridX, gridY)` */
  setCurrentZone(x: number, y: number): void {
    this.currentZone = { x: Math.round(x), y: Math.round(y) };
    this.save();
  }

  get hasCharacter(): boolean {
    return this.character !== null;
  }

  /** Total occupied slots across equipped items (all 6 slots) & bag entries */
  get usedBagSlots(): number {
    let eqCount = 0;
    if (this.character) {
      for (const slot of ALL_EQUIP_SLOTS) {
        if (this.character.equipment[slot]) eqCount++;
      }
    }
    return this.inventory.length + eqCount;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  private nextUid(): string {
    return `inv-${this.uidCounter++}`;
  }

  /** Create and lock in a brand-new Level 1 hero from the Character Selection screen */
  createCharacter(role: PlayerClass, customName: string): PlayerProgressionState {
    const trimmed = customName.trim().slice(0, 18);
    const name = trimmed.length > 0 ? trimmed : JOB_CURVES[role].defaultName;
    const base = computeBaseStatsForLevel(role, 1);

    const starterEquipment = createEmptyEquipment();
    if (role === 'warrior') {
      starterEquipment.weapon = 'rusty_sword';
    } else if (role === 'mage') {
      starterEquipment.weapon = 'apprentice_staff';
    } else if (role === 'archer') {
      starterEquipment.weapon = 'wooden_bow';
    } else if (role === 'silat') {
      starterEquipment.weapon = 'iron_karambit';
    } else if (role === 'support') {
      starterEquipment.weapon = 'acolyte_prayer_book';
    } else if (role === 'assassin') {
      starterEquipment.weapon = 'iron_knuckle_claws';
    }

    this.gold = 100;
    this.bagCapacity = BASE_INVENTORY_SLOTS;
    this.currentZone = { x: 0, y: 0 };
    this.loadedQuestsData = null;
    this.character = {
      name,
      role,
      level: 1,
      exp: 0,
      expToNextLevel: computeExpToNextLevel(1),
      maxHp: base.maxHp,
      hp: base.maxHp,
      maxMp: base.maxMp,
      mp: base.maxMp,
      atk: base.atk,
      def: base.def,
      bonusAtk: 0,
      bonusDef: 0,
      bonusMaxHp: 0,
      bonusMaxMp: 0,
      moveSpeedMult: 1,
      attackSpeedMult: 1,
      dashCdMult: 1,
      critRateBonus: 0,
      critDamageBonus: 0,
      attackRangeMult: 1,
      lifestealPct: 0,
      extraMpRegen: 0,
      dodgeChance: 0,
      knockbackResistPct: 0,
      outOfHitHpRegenPct: 0,
      postDashCritDmgBonus: 0,
      healingPowerPct: 0,
      hasGuardianGrace: false,
      guardianGraceShieldPct: 0,
      guardianGraceCooldown: 30,
      equipment: starterEquipment,
      equipmentLocked: createEmptyEquipmentLocks(),
      equipmentEnhance: createEmptyEquipmentEnhance(),
      activeSlots: getDefaultActiveLoadout(role, 1),
      passiveSlots: [null, null],
      skillPoints: 1,
      skillLevels: {},
      autoSettings: createDefaultAutoSettings(),
      quickSlots: createDefaultQuickSlots(),
    };

    this.seedStarterBag();
    this.recomputeDerivedStats(true);
    this.save();
    this.emitChange();
    return this.character;
  }

  private seedStarterBag(): void {
    this.inventory = [];
    this.addItemInternal('health_potion', 3);
    this.addItemInternal('mana_potion', 3);
  }

  recomputeDerivedStats(fullRestore = false): void {
    const ch = this.character;
    if (!ch) return;

    const base = computeBaseStatsForLevel(ch.role, ch.level);
    const curve = JOB_CURVES[ch.role];

    let flatAtk = 0;
    let flatDef = 0;
    let flatHp = 0;
    let flatMp = 0;

    for (const eqSlot of ALL_EQUIP_SLOTS) {
      const itemId = ch.equipment[eqSlot];
      if (!itemId) continue;
      const def = getItemDef(itemId);
      if (!def?.stats) continue;
      const eff = getEffectiveItemStats(def, ch.equipmentEnhance[eqSlot] ?? 0);
      flatAtk += eff.atk ?? 0;
      flatDef += eff.def ?? 0;
      flatHp += eff.maxHp ?? 0;
      flatMp += eff.maxMp ?? 0;
    }

    let hpPct = 0;
    let mpPct = 0;
    let atkPct = 0;
    let defPct = 0;
    let moveSpeedPct = curve.baseMoveSpeedPct ?? 0;
    let attackSpeedPct = curve.baseAttackSpeedPct ?? 0;
    let dashCooldownRedPct = 0;
    let critRateBonus = curve.baseCritBonus ?? 0;
    let critDamageBonus = 0;
    let attackRangePct = 0;
    let lifestealPct = 0;
    let extraMpRegen = 0;
    let dodgeChance = curve.baseDodgeChance ?? 0;
    let knockbackResistPct = 0;
    let outOfHitHpRegenPct = 0;
    let postDashCritDmgBonus = 0;
    let healingPowerPct = 0;
    let hasGuardianGrace = false;
    let guardianGraceShieldPct = 0;
    let guardianGraceCooldown = 30;

    const seenPassives = new Set<string>();
    for (const skillId of ch.passiveSlots) {
      if (!skillId || seenPassives.has(skillId)) continue;
      const sk = getSkillDef(skillId);
      if (!sk || sk.kind !== 'passive' || sk.role !== ch.role || ch.level < sk.unlockLevel) {
        continue;
      }
      const pLvl = clampSkillLevel(ch.skillLevels[skillId] ?? 0);
      if (pLvl < 1) continue;
      seenPassives.add(skillId);
      const scaledPassive = getScaledPassiveEffects(skillId, pLvl);
      const ef = scaledPassive?.effects;
      if (!ef || !scaledPassive) continue;
      hpPct += ef.maxHpPct ?? 0;
      mpPct += ef.maxMpPct ?? 0;
      atkPct += ef.atkPct ?? 0;
      defPct += ef.defPct ?? 0;
      moveSpeedPct += ef.moveSpeedPct ?? 0;
      attackSpeedPct += ef.attackSpeedPct ?? 0;
      dashCooldownRedPct += ef.dashCooldownRedPct ?? 0;
      critRateBonus += ef.critRateBonus ?? 0;
      critDamageBonus += ef.critDamageBonus ?? 0;
      attackRangePct += ef.attackRangePct ?? 0;
      lifestealPct += ef.lifestealPct ?? 0;
      extraMpRegen += ef.mpRegenPerSec ?? 0;
      dodgeChance += ef.dodgeChanceBonus ?? 0;
      knockbackResistPct += ef.knockbackResistPct ?? 0;
      outOfHitHpRegenPct += ef.outOfHitHpRegenPct ?? 0;
      postDashCritDmgBonus += ef.postDashCritDmgBonus ?? 0;
      healingPowerPct += ef.healingPowerPct ?? 0;
      if (ef.guardianGrace) {
        hasGuardianGrace = true;
        guardianGraceShieldPct = Math.max(guardianGraceShieldPct, scaledPassive.guardianGraceShieldPct);
        guardianGraceCooldown = Math.min(guardianGraceCooldown, scaledPassive.guardianGraceCooldown);
      }
    }

    ch.maxHp = Math.round((base.maxHp + flatHp) * (1 + hpPct));
    ch.maxMp = Math.round((base.maxMp + flatMp) * (1 + mpPct));
    ch.atk = Math.round((base.atk + flatAtk) * (1 + atkPct));
    ch.def = Math.round((base.def + flatDef) * (1 + defPct));

    ch.bonusMaxHp = ch.maxHp - base.maxHp;
    ch.bonusMaxMp = ch.maxMp - base.maxMp;
    ch.bonusAtk = ch.atk - base.atk;
    ch.bonusDef = ch.def - base.def;

    ch.moveSpeedMult = 1 + moveSpeedPct;
    ch.attackSpeedMult = 1 + attackSpeedPct;
    ch.dashCdMult = Math.max(0.4, 1 - dashCooldownRedPct);
    ch.critRateBonus = critRateBonus;
    ch.critDamageBonus = critDamageBonus;
    ch.attackRangeMult = 1 + attackRangePct;
    ch.lifestealPct = lifestealPct;
    ch.extraMpRegen = extraMpRegen;
    ch.dodgeChance = Math.min(0.65, dodgeChance);
    ch.knockbackResistPct = Math.min(0.85, knockbackResistPct);
    ch.outOfHitHpRegenPct = outOfHitHpRegenPct;
    ch.postDashCritDmgBonus = postDashCritDmgBonus;
    ch.healingPowerPct = healingPowerPct;
    ch.hasGuardianGrace = hasGuardianGrace;
    ch.guardianGraceShieldPct = guardianGraceShieldPct;
    ch.guardianGraceCooldown = guardianGraceCooldown;

    ch.expToNextLevel = computeExpToNextLevel(ch.level);

    if (fullRestore) {
      ch.hp = ch.maxHp;
      ch.mp = ch.maxMp;
    } else {
      ch.hp = Math.min(ch.hp, ch.maxHp);
      ch.mp = Math.min(ch.mp, ch.maxMp);
    }
  }

  addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold += Math.round(amount);
    this.save();
    this.emitChange();
  }

  awardExp(expAmount: number): LevelUpEvent | null {
    const ch = this.character;
    if (!ch || expAmount <= 0 || ch.level >= MAX_LEVEL) return null;

    const prevLevel = ch.level;
    const prevMaxHp = ch.maxHp;
    const prevMaxMp = ch.maxMp;
    const prevAtk = ch.atk;
    const prevDef = ch.def;

    ch.exp += Math.round(expAmount);
    while (ch.level < MAX_LEVEL && ch.exp >= ch.expToNextLevel) {
      ch.exp -= ch.expToNextLevel;
      ch.level++;
      ch.expToNextLevel = computeExpToNextLevel(ch.level);
    }

    if (ch.level >= MAX_LEVEL) {
      ch.exp = 0;
    }

    if (ch.level === prevLevel) {
      this.save();
      this.emitChange();
      return null;
    }

    const levelsGained = ch.level - prevLevel;
    ch.skillPoints += levelsGained;

    const newlyUnlockedSkills = getSkillsForClass(ch.role).filter(
      (s) => s.unlockLevel > prevLevel && s.unlockLevel <= ch.level,
    );

    for (const sk of newlyUnlockedSkills) {
      if (sk.kind === 'active' && !ch.activeSlots.includes(sk.id)) {
        const emptyIdx = ch.activeSlots.indexOf(null);
        if (emptyIdx >= 0) ch.activeSlots[emptyIdx] = sk.id;
      }
    }

    this.recomputeDerivedStats(true);
    this.save();
    this.emitChange();

    return {
      newLevel: ch.level,
      levelsGained,
      skillPointsGained: levelsGained,
      hpGain: ch.maxHp - prevMaxHp,
      mpGain: ch.maxMp - prevMaxMp,
      atkGain: ch.atk - prevAtk,
      defGain: ch.def - prevDef,
      newlyUnlockedSkills,
    };
  }

  /** Direct character level-up helper (grants +1 Skill Point per level gained, matching awardExp) */
  levelUp(levels = 1): LevelUpEvent | null {
    const ch = this.character;
    if (!ch || levels <= 0 || ch.level >= MAX_LEVEL) return null;
    const count = Math.min(Math.floor(levels), MAX_LEVEL - ch.level);
    if (count <= 0) return null;

    let totalExpNeeded = 0;
    for (let i = 0; i < count; i++) {
      totalExpNeeded += computeExpToNextLevel(ch.level + i);
    }
    const expToGrant = Math.max(1, totalExpNeeded - ch.exp);
    return this.awardExp(expToGrant);
  }

  // ============================================================================
  // SKILL UPGRADE & SKILL POINT SYSTEM (0..10 MAX, +1 PT PER LEVEL, RESET RESPEC)
  // ============================================================================

  getSkillPoints(): number {
    return this.character ? this.character.skillPoints : 0;
  }

  getSkillLevel(skillId: string): number {
    const ch = this.character;
    if (!ch) return 0;
    return clampSkillLevel(ch.skillLevels[skillId] ?? 0);
  }

  getScaledSkillStats(skillId: string): ScaledSkillStats | null {
    return getScaledSkillStats(skillId, this.getSkillLevel(skillId));
  }

  getScaledPassiveStats(skillId: string): ScaledPassiveStats | null {
    return getScaledPassiveEffects(skillId, this.getSkillLevel(skillId));
  }

  getTotalSkillPointsSpent(): number {
    const ch = this.character;
    if (!ch) return 0;
    let total = 0;
    for (const [sid, lvl] of Object.entries(ch.skillLevels)) {
      const sk = getSkillDef(sid);
      if (!sk || sk.role !== ch.role) continue;
      total += clampSkillLevel(lvl);
    }
    return total;
  }

  upgradeSkill(skillId: string): SkillUpgradeResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    const sk = getSkillDef(skillId);
    if (!sk || sk.role !== ch.role) {
      return { ok: false, message: 'Invalid skill for your class.' };
    }
    if (ch.level < sk.unlockLevel) {
      return { ok: false, message: `Unlocks at Character Lv. ${sk.unlockLevel}!` };
    }

    const currentLevel = clampSkillLevel(ch.skillLevels[skillId] ?? 0);
    if (currentLevel >= MAX_SKILL_LEVEL) {
      return {
        ok: false,
        skillId: sk.id,
        skillName: sk.name,
        newLevel: currentLevel,
        isMaxed: true,
        message: `${sk.name} is already at MAX Level (${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL})!`,
      };
    }

    if (ch.skillPoints <= 0) {
      return {
        ok: false,
        skillId: sk.id,
        skillName: sk.name,
        newLevel: currentLevel,
        message: 'No Skill Points available! Level up to earn +1 Skill Point.',
      };
    }

    const nextLevel = currentLevel + 1;
    ch.skillLevels[skillId] = nextLevel;
    ch.skillPoints -= 1;

    // Auto-slot newly learned skills into the first open slot for instant usability
    if (currentLevel === 0) {
      if (sk.kind === 'active' && !ch.activeSlots.includes(sk.id)) {
        const emptyIdx = ch.activeSlots.indexOf(null);
        if (emptyIdx >= 0) ch.activeSlots[emptyIdx] = sk.id;
      } else if (sk.kind === 'passive' && !ch.passiveSlots.includes(sk.id)) {
        const emptyIdx = ch.passiveSlots.indexOf(null);
        if (emptyIdx >= 0) ch.passiveSlots[emptyIdx] = sk.id;
      }
    }

    if (sk.kind === 'passive') {
      this.recomputeDerivedStats(false);
    }

    this.save();
    this.emitChange();

    const isMaxed = nextLevel >= MAX_SKILL_LEVEL;
    const msg =
      currentLevel === 0
        ? `Learned ${sk.name} (Lv. 1/${MAX_SKILL_LEVEL})!`
        : isMaxed
          ? `${sk.name} reached MAX Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL}!`
          : `${sk.name} upgraded to Lv. ${nextLevel}/${MAX_SKILL_LEVEL}!`;

    return {
      ok: true,
      skillId: sk.id,
      skillName: sk.name,
      newLevel: nextLevel,
      isMaxed,
      message: msg,
    };
  }

  resetSkills(): SkillResetResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    const totalSpent = this.getTotalSkillPointsSpent();
    if (totalSpent <= 0) {
      return { ok: false, message: 'No Skill Points have been invested yet.' };
    }

    if (this.gold < SKILL_RESET_GOLD_COST) {
      return {
        ok: false,
        message: `Insufficient Gold (Need ${SKILL_RESET_GOLD_COST}G to reset skills).`,
      };
    }

    this.gold -= SKILL_RESET_GOLD_COST;
    ch.skillLevels = {};
    ch.passiveSlots = [null, null];
    ch.skillPoints = ch.level;
    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      refundedPoints: totalSpent,
      goldSpent: SKILL_RESET_GOLD_COST,
      message: `Skills reset! Refunded ${totalSpent} Skill Point${totalSpent === 1 ? '' : 's'} (-${SKILL_RESET_GOLD_COST}G).`,
    };
  }

  assignActiveSkill(slotIndex: 0 | 1 | 2, skillId: string | null): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    if (skillId === null) {
      ch.activeSlots[slotIndex] = null;
      this.save();
      this.emitChange();
      return { ok: true, message: `Cleared Active Slot ${slotIndex + 1}` };
    }

    const sk = getSkillDef(skillId);
    if (!sk || sk.kind !== 'active' || sk.role !== ch.role) {
      return { ok: false, message: 'Invalid active skill for your class.' };
    }
    if (ch.level < sk.unlockLevel) {
      return { ok: false, message: `Unlocks at Level ${sk.unlockLevel}!` };
    }

    const existingIdx = ch.activeSlots.indexOf(skillId);
    if (existingIdx >= 0 && existingIdx !== slotIndex) {
      ch.activeSlots[existingIdx] = ch.activeSlots[slotIndex];
    }
    ch.activeSlots[slotIndex] = skillId;
    this.save();
    this.emitChange();
    const keyLabel = slotIndex === 0 ? 'K' : slotIndex === 1 ? 'L' : 'U';
    return { ok: true, message: `Assigned ${sk.name} to [${keyLabel}]` };
  }

  assignPassiveSkill(slotIndex: 0 | 1, skillId: string | null): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    if (skillId === null) {
      ch.passiveSlots[slotIndex] = null;
      this.recomputeDerivedStats(false);
      this.save();
      this.emitChange();
      return { ok: true, message: `Cleared Passive Slot ${slotIndex + 1}` };
    }

    const sk = getSkillDef(skillId);
    if (!sk || sk.kind !== 'passive' || sk.role !== ch.role) {
      return { ok: false, message: 'Invalid passive skill for your class.' };
    }
    if (ch.level < sk.unlockLevel) {
      return { ok: false, message: `Unlocks at Level ${sk.unlockLevel}!` };
    }

    const existingIdx = ch.passiveSlots.indexOf(skillId);
    if (existingIdx >= 0 && existingIdx !== slotIndex) {
      ch.passiveSlots[existingIdx] = ch.passiveSlots[slotIndex];
    }
    ch.passiveSlots[slotIndex] = skillId;
    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();
    return { ok: true, message: `Slotted Passive: ${sk.name}` };
  }

  private addItemInternal(
    itemId: string,
    quantity = 1,
    locked = false,
    enhanceLevel = 0,
  ): InventorySlot | null {
    const def = getItemDef(itemId);
    if (!def || quantity <= 0) return null;

    if (def.stackable) {
      const existing = this.inventory.find((s) => s.itemId === itemId);
      if (existing) {
        existing.quantity += quantity;
        existing.acquiredOrder = this.uidCounter++;
        if (locked) existing.locked = true;
        return existing;
      }
      if (this.usedBagSlots >= this.bagCapacity) return null;
      const order = this.uidCounter;
      const slot: InventorySlot = {
        uid: this.nextUid(),
        itemId,
        quantity,
        locked: locked || undefined,
        acquiredOrder: order,
      };
      this.inventory.push(slot);
      return slot;
    }

    const clampedEnh = def.category === 'equipment' ? clampEnhanceLevel(enhanceLevel) : 0;
    let lastAdded: InventorySlot | null = null;
    for (let i = 0; i < quantity; i++) {
      if (this.usedBagSlots >= this.bagCapacity) break;
      const order = this.uidCounter;
      const slot: InventorySlot = {
        uid: this.nextUid(),
        itemId,
        quantity: 1,
        locked: locked || undefined,
        enhanceLevel: clampedEnh > 0 ? clampedEnh : undefined,
        acquiredOrder: order,
      };
      this.inventory.push(slot);
      lastAdded = slot;
    }
    return lastAdded;
  }

  addItem(itemId: string, quantity = 1, enhanceLevel = 0): boolean {
    const added = this.addItemInternal(itemId, quantity, false, enhanceLevel);
    if (added) {
      this.save();
      this.emitChange();
    }
    return added !== null;
  }

  /** Returns true if adding `quantity` of `itemId` fits within bagCapacity */
  canFitItem(itemId: string, quantity = 1): boolean {
    const def = getItemDef(itemId);
    if (!def || quantity <= 0) return false;
    if (def.stackable) {
      const existing = this.inventory.find((s) => s.itemId === itemId);
      if (existing) return true;
      return this.usedBagSlots + 1 <= this.bagCapacity;
    }
    return this.usedBagSlots + quantity <= this.bagCapacity;
  }

  /** Sort bag by Rarity High->Low, Rarity Low->High, Job, or Newest/Type */
  sortInventory(mode: InventorySortMode = 'rarity-desc'): void {
    this.inventory.sort((a, b) => {
      const da = getItemDef(a.itemId);
      const db = getItemDef(b.itemId);
      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;

      const rarDesc = RARITY_RANK[db.rarity] - RARITY_RANK[da.rarity];
      const catDiff = CATEGORY_RANK[da.category] - CATEGORY_RANK[db.category];

      if (mode === 'rarity-desc') {
        if (rarDesc !== 0) return rarDesc;
        if (catDiff !== 0) return catDiff;
      } else if (mode === 'rarity-asc') {
        if (rarDesc !== 0) return -rarDesc;
        if (catDiff !== 0) return catDiff;
      } else if (mode === 'job') {
        const jobDiff = JOB_RANK[getItemJobRequirement(da)] - JOB_RANK[getItemJobRequirement(db)];
        if (catDiff !== 0) return catDiff;
        if (jobDiff !== 0) return jobDiff;
        if (rarDesc !== 0) return rarDesc;
      } else {
        // 'newest': newest acquired first, then category & rarity
        const orderDiff = (b.acquiredOrder ?? 0) - (a.acquiredOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        if (catDiff !== 0) return catDiff;
      }
      return da.name.localeCompare(db.name);
    });
    this.save();
    this.emitChange();
  }

  /** Unified MMORPG Combat Power (CP) for the active character */
  computeCombatPower(): number {
    const ch = this.character;
    if (!ch) return 0;
    let totalEnhanceLevels = 0;
    for (const slot of ALL_EQUIP_SLOTS) {
      if (!ch.equipment[slot]) continue;
      totalEnhanceLevels += clampEnhanceLevel(ch.equipmentEnhance[slot]);
    }
    return calculateCombatPower({
      atk: ch.atk,
      def: ch.def,
      maxHp: ch.maxHp,
      critRate: 0.14 + ch.critRateBonus,
      totalSkillLevels: this.getTotalSkillPointsSpent(),
      totalEnhanceLevels,
    });
  }

  /** Alias preserved for EquipmentModal Gear Score / CP display */
  computeGearScore(): number {
    return this.computeCombatPower();
  }

  /** Item power heuristic used for Quick-Swap sorting and Auto-Equip Best */
  private scoreEquipmentItem(def: ItemDefinition, enhanceLevel = 0): number {
    const s = getEffectiveItemStats(def, enhanceLevel);
    return (
      (s.atk ?? 0) * 10 +
      (s.def ?? 0) * 10 +
      (s.maxHp ?? 0) * 0.25 +
      (s.maxMp ?? 0) * 0.35 +
      RARITY_RANK[def.rarity] * 2 +
      clampEnhanceLevel(enhanceLevel) * 4
    );
  }

  /** List all inventory items matching an exact equipment slot & compatible with the active hero's Job */
  getCompatibleBagItemsForSlot(slot: EquipSlot): Array<{ slot: InventorySlot; def: ItemDefinition }> {
    const ch = this.character;
    if (!ch) return [];
    const results: Array<{ slot: InventorySlot; def: ItemDefinition }> = [];
    for (const invSlot of this.inventory) {
      const def = getItemDef(invSlot.itemId);
      if (!def || def.category !== 'equipment' || def.slot !== slot) continue;
      if (!canClassEquipItem(def, ch.role)) continue;
      results.push({ slot: invSlot, def });
    }
    results.sort((a, b) => {
      const scoreDiff =
        this.scoreEquipmentItem(b.def, b.slot.enhanceLevel ?? 0) -
        this.scoreEquipmentItem(a.def, a.slot.enhanceLevel ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      const rarDiff = RARITY_RANK[b.def.rarity] - RARITY_RANK[a.def.rarity];
      if (rarDiff !== 0) return rarDiff;
      return a.def.name.localeCompare(b.def.name);
    });
    return results;
  }

  /** Protection guard: returns false if item is locked or currently equipped */
  canDropItem(item: LockableItemRef | null | undefined): boolean {
    return canDropItem(item);
  }

  /** Protection guard (Merchant Shop ready): returns false if item is locked */
  canSellItem(item: LockableItemRef | null | undefined): boolean {
    return canSellItem(item);
  }

  /** Protection guard (Multiplayer Trade ready): returns false if item is locked */
  canTradeItem(item: LockableItemRef | null | undefined): boolean {
    return canTradeItem(item);
  }

  /** Automatically equip the highest-stat gear matching the player's Job across all 6 slots (preserves 🔒 lock flags) */
  autoEquipBest(): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    let swapped = 0;
    for (const eqSlot of ALL_EQUIP_SLOTS) {
      const currentId = ch.equipment[eqSlot];
      const currentDef = currentId ? getItemDef(currentId) : null;
      const currentScore = currentDef
        ? this.scoreEquipmentItem(currentDef, ch.equipmentEnhance[eqSlot] ?? 0)
        : -1;

      let bestIdx = -1;
      let bestScore = currentScore;

      for (let i = 0; i < this.inventory.length; i++) {
        const inv = this.inventory[i];
        const def = getItemDef(inv.itemId);
        if (!def || def.category !== 'equipment' || def.slot !== eqSlot) continue;
        if (!canClassEquipItem(def, ch.role)) continue;
        const score = this.scoreEquipmentItem(def, inv.enhanceLevel ?? 0);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        const chosen = this.inventory[bestIdx];
        const prevItemId = ch.equipment[eqSlot];
        const prevLocked = Boolean(ch.equipmentLocked[eqSlot]);
        const prevEnhance = clampEnhanceLevel(ch.equipmentEnhance[eqSlot]);
        const newLocked = Boolean(chosen.locked);
        const newEnhance = clampEnhanceLevel(chosen.enhanceLevel);

        this.inventory.splice(bestIdx, 1);
        if (prevItemId) {
          this.addItemInternal(prevItemId, 1, prevLocked, prevEnhance);
        }
        ch.equipment[eqSlot] = chosen.itemId;
        ch.equipmentLocked[eqSlot] = newLocked;
        ch.equipmentEnhance[eqSlot] = newEnhance;
        swapped++;
      }
    }

    if (swapped === 0) {
      return { ok: false, message: 'Already wearing your best gear!' };
    }

    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();
    return {
      ok: true,
      message: `Auto-equipped ${swapped} best gear piece${swapped === 1 ? '' : 's'}!`,
    };
  }

  /** Unequip all equipped items back into the bag, preserving every item's 🔒 lock flag */
  unequipAll(): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    let removed = 0;
    for (const eqSlot of ALL_EQUIP_SLOTS) {
      const itemId = ch.equipment[eqSlot];
      if (!itemId) continue;
      const wasLocked = Boolean(ch.equipmentLocked[eqSlot]);
      const wasEnhance = clampEnhanceLevel(ch.equipmentEnhance[eqSlot]);
      ch.equipment[eqSlot] = null;
      ch.equipmentLocked[eqSlot] = false;
      ch.equipmentEnhance[eqSlot] = 0;
      this.addItemInternal(itemId, 1, wasLocked, wasEnhance);
      removed++;
    }

    if (removed === 0) {
      return {
        ok: false,
        message: 'No gear currently equipped.',
      };
    }

    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();
    return {
      ok: true,
      message: `Unequipped ${removed} item${removed === 1 ? '' : 's'} (locks preserved)`,
    };
  }

  /** Check whether an unequipped gear item is a direct ATK+DEF upgrade for the current hero */
  isUpgradeForCurrentHero(itemId: string, enhanceLevel = 0): boolean {
    const ch = this.character;
    if (!ch) return false;
    const def = getItemDef(itemId);
    if (!def || def.category !== 'equipment' || !def.slot) return false;
    if (!canClassEquipItem(def, ch.role)) return false;

    const candStats = getEffectiveItemStats(def, enhanceLevel);
    const candidateScore = (candStats.atk ?? 0) + (candStats.def ?? 0);
    const equippedId = ch.equipment[def.slot];
    const equippedDef = equippedId ? getItemDef(equippedId) : null;
    const eqStats = equippedDef
      ? getEffectiveItemStats(equippedDef, ch.equipmentEnhance[def.slot] ?? 0)
      : {};
    const currentScore = (eqStats.atk ?? 0) + (eqStats.def ?? 0);
    return candidateScore > currentScore;
  }

  /** Count unlocked, unequipped Common equipment items eligible for Clear Junk */
  getJunkCount(): number {
    let count = 0;
    for (const slot of this.inventory) {
      if (!this.canDropItem(slot)) continue;
      const def = getItemDef(slot.itemId);
      if (def && def.category === 'equipment' && def.rarity === 'common') {
        count++;
      }
    }
    return count;
  }

  /** Discard all unlocked, unequipped Common equipment in one action (strictly protects locked items) */
  clearJunk(): ActionResult {
    const before = this.inventory.length;
    this.inventory = this.inventory.filter((slot) => {
      if (!this.canDropItem(slot)) return true;
      const def = getItemDef(slot.itemId);
      if (def && def.category === 'equipment' && def.rarity === 'common') {
        return false;
      }
      return true;
    });
    const removed = before - this.inventory.length;
    if (removed <= 0) {
      return { ok: false, message: 'No unlocked Common gear to clear.' };
    }
    this.save();
    this.emitChange();
    return {
      ok: true,
      message: `Cleared ${removed} Common gear item${removed === 1 ? '' : 's'}!`,
    };
  }

  /** Toggle Lock state (`locked: boolean`) on a bag slot and persist to localStorage */
  toggleSlotLock(uid: string): ActionResult {
    const slot = this.inventory.find((s) => s.uid === uid);
    if (!slot) return { ok: false, message: 'Item not found.' };
    slot.locked = !slot.locked;
    this.save();
    this.emitChange();
    const def = getItemDef(slot.itemId);
    return {
      ok: true,
      message: slot.locked
        ? `Locked ${def?.name ?? 'item'} — protected from Drop, Sell & Trade`
        : `Unlocked ${def?.name ?? 'item'}`,
    };
  }

  /** Toggle Lock state on an equipped gear slot (strictly protects from Drop, Sell & Trade) */
  toggleEquippedLock(equipSlot: EquipSlot): ActionResult {
    const ch = this.character;
    if (!ch || !ch.equipment[equipSlot]) return { ok: false, message: 'Nothing equipped.' };
    ch.equipmentLocked[equipSlot] = !ch.equipmentLocked[equipSlot];
    this.save();
    this.emitChange();
    const def = getItemDef(ch.equipment[equipSlot]!);
    return {
      ok: true,
      message: ch.equipmentLocked[equipSlot]
        ? `Locked ${def?.name ?? 'gear'} — protected from Drop, Sell & Trade`
        : `Unlocked ${def?.name ?? 'gear'}`,
    };
  }

  /** Drop 1 item or an entire stack from the bag (strictly blocked for locked items!) */
  dropInventorySlot(uid: string, amount: 'one' | 'all' = 'all'): ActionResult {
    const slotIdx = this.inventory.findIndex((s) => s.uid === uid);
    if (slotIdx < 0) return { ok: false, message: 'Item not found.' };

    const slot = this.inventory[slotIdx];
    const def = getItemDef(slot.itemId);
    if (!this.canDropItem(slot)) {
      return { ok: false, message: 'Locked — cannot be dropped, sold, or traded' };
    }

    const dropQty = amount === 'one' ? 1 : slot.quantity;
    slot.quantity -= dropQty;
    if (slot.quantity <= 0) {
      this.inventory.splice(slotIdx, 1);
    }
    this.save();
    this.emitChange();
    return {
      ok: true,
      message:
        dropQty > 1
          ? `Dropped ${dropQty}× ${def?.name ?? 'item'}`
          : `Dropped ${def?.name ?? 'item'}`,
    };
  }

  getItemCount(itemId: string): number {
    let total = 0;
    for (const slot of this.inventory) {
      if (slot.itemId === itemId) total += slot.quantity;
    }
    return total;
  }

  getTotalHealthPotionCount(): number {
    return this.getItemCount('health_potion') + this.getItemCount('greater_health_potion');
  }

  getTotalManaPotionCount(): number {
    return this.getItemCount('mana_potion') + this.getItemCount('greater_mana_potion');
  }

  consumeBestHealthPotion(): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    if (ch.hp <= 0) return { ok: false, message: 'Character is defeated!' };
    if (ch.hp >= ch.maxHp) return { ok: false, message: 'HP is already full!' };

    const slot =
      this.inventory.find((s) => s.itemId === 'health_potion' && s.quantity > 0) ??
      this.inventory.find((s) => s.itemId === 'greater_health_potion' && s.quantity > 0);
    if (!slot) return { ok: false, message: 'No Health Potions left!' };
    return this.useInventorySlot(slot.uid);
  }

  consumeBestManaPotion(): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    if (ch.hp <= 0) return { ok: false, message: 'Character is defeated!' };
    if (ch.mp >= ch.maxMp) return { ok: false, message: 'MP is already full!' };

    const slot =
      this.inventory.find((s) => s.itemId === 'mana_potion' && s.quantity > 0) ??
      this.inventory.find((s) => s.itemId === 'greater_mana_potion' && s.quantity > 0);
    if (!slot) return { ok: false, message: 'No Mana Potions left!' };
    return this.useInventorySlot(slot.uid);
  }

  /** Consume a specific consumable item from inventory by its catalog itemId */
  consumeItemById(itemId: string): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    const def = getItemDef(itemId);
    if (!def || def.category !== 'consumable') {
      return { ok: false, message: 'Invalid consumable item.' };
    }
    const slot = this.inventory.find((s) => s.itemId === itemId && s.quantity > 0);
    if (!slot) return { ok: false, message: `Out of ${def.name}!` };
    return this.useInventorySlot(slot.uid);
  }

  /** Auto-HP potion consumption honoring the player's AutoSettings potion preference */
  consumeAutoHealthPotion(): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    if (ch.hp <= 0) return { ok: false, message: 'Character is defeated!' };
    if (ch.hp >= ch.maxHp) return { ok: false, message: 'HP is already full!' };

    const candidates = resolveHpPotionCandidateOrder(ch.autoSettings.hpPotionId);
    for (const id of candidates) {
      const slot = this.inventory.find((s) => s.itemId === id && s.quantity > 0);
      if (slot) {
        return this.useInventorySlot(slot.uid);
      }
    }
    return { ok: false, message: 'No configured HP Potions left!' };
  }

  /** Auto-MP potion consumption honoring the player's AutoSettings potion preference */
  consumeAutoManaPotion(): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    if (ch.hp <= 0) return { ok: false, message: 'Character is defeated!' };
    if (ch.mp >= ch.maxMp) return { ok: false, message: 'MP is already full!' };

    const candidates = resolveMpPotionCandidateOrder(ch.autoSettings.mpPotionId);
    for (const id of candidates) {
      const slot = this.inventory.find((s) => s.itemId === id && s.quantity > 0);
      if (slot) {
        return this.useInventorySlot(slot.uid);
      }
    }
    return { ok: false, message: 'No configured MP Potions left!' };
  }

  /** 1-tap Quick-Equip / Swap an equipment item from bag by its itemId (picks highest +enhance copy) */
  quickEquipByItemId(itemId: string): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    const def = getItemDef(itemId);
    if (!def || def.category !== 'equipment' || !def.slot) {
      return { ok: false, message: 'Invalid equipment item.' };
    }
    if (!canClassEquipItem(def, ch.role)) {
      const req = getItemJobRequirement(def);
      const label = req === 'any' ? 'Any' : JOB_CURVES[req].classLabel;
      return { ok: false, message: `${def.name} requires ${label}!` };
    }

    // Find best (highest enhanceLevel) copy in inventory
    let bestSlot: InventorySlot | null = null;
    let bestEnhance = -1;
    for (const s of this.inventory) {
      if (s.itemId !== itemId) continue;
      const enh = clampEnhanceLevel(s.enhanceLevel);
      if (enh > bestEnhance) {
        bestEnhance = enh;
        bestSlot = s;
      }
    }

    const currentlyEquipped = ch.equipment[def.slot] === itemId;
    if (currentlyEquipped) {
      const eqEnh = clampEnhanceLevel(ch.equipmentEnhance[def.slot]);
      if (bestSlot && bestEnhance > eqEnh) {
        return this.useInventorySlot(bestSlot.uid);
      }
      return { ok: false, message: `${formatEnhancedName(def.name, eqEnh)} is already equipped` };
    }

    if (!bestSlot) {
      return { ok: false, message: `${def.name} is not in your bag` };
    }

    return this.useInventorySlot(bestSlot.uid);
  }

  // ============================================================================
  // AUTO-BATTLE SETTINGS & 5×3 (15-SLOT) QUICK-SLOT DOCK PERSISTENCE
  // ============================================================================

  getAutoSettings(): AutoSettingsConfig {
    return this.character ? this.character.autoSettings : createDefaultAutoSettings();
  }

  updateAutoSettings(patch: Partial<AutoSettingsConfig>): AutoSettingsConfig {
    if (!this.character) return createDefaultAutoSettings();
    this.character.autoSettings = sanitizeAutoSettings({
      ...this.character.autoSettings,
      ...patch,
    });
    this.save();
    this.emitChange();
    return this.character.autoSettings;
  }

  resetAutoSettings(): AutoSettingsConfig {
    if (!this.character) return createDefaultAutoSettings();
    this.character.autoSettings = createDefaultAutoSettings();
    this.save();
    this.emitChange();
    return this.character.autoSettings;
  }

  getQuickSlots(): ReadonlyArray<QuickSlotEntry | null> {
    return this.character ? this.character.quickSlots : createDefaultQuickSlots();
  }

  setQuickSlot(slotIndex: number, entry: QuickSlotEntry | null): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    if (slotIndex < 0 || slotIndex >= QUICK_SLOT_COUNT || !Number.isInteger(slotIndex)) {
      return { ok: false, message: 'Invalid quick slot.' };
    }

    const rowLabel = `Row ${Math.floor(slotIndex / 5) + 1} · Slot ${(slotIndex % 5) + 1}`;

    if (entry === null) {
      ch.quickSlots[slotIndex] = null;
      this.save();
      this.emitChange();
      return { ok: true, message: `Cleared ${rowLabel}` };
    }

    if (!isValidQuickSlotEntry(entry, ch.role)) {
      return { ok: false, message: 'Cannot assign this entry for your class.' };
    }

    if (entry.type === 'skill') {
      const sk = getSkillDef(entry.id);
      if (!sk || ch.level < sk.unlockLevel) {
        return { ok: false, message: `Skill unlocks at Level ${sk?.unlockLevel ?? '?'}!` };
      }
    }

    // Prevent accidental duplicates by moving cleanly if already assigned to another slot
    let movedFrom = -1;
    for (let i = 0; i < QUICK_SLOT_COUNT; i++) {
      if (i === slotIndex) continue;
      const cur = ch.quickSlots[i];
      if (cur && cur.type === entry.type && cur.id === entry.id) {
        ch.quickSlots[i] = null;
        movedFrom = i;
      }
    }

    ch.quickSlots[slotIndex] = { type: entry.type, id: entry.id };
    this.save();
    this.emitChange();

    const label =
      entry.type === 'skill'
        ? (getSkillDef(entry.id)?.name ?? entry.id)
        : (getItemDef(entry.id)?.name ?? entry.id);

    return {
      ok: true,
      message:
        movedFrom >= 0
          ? `Moved ${label} to ${rowLabel}`
          : `Assigned ${label} to ${rowLabel}`,
    };
  }

  resetQuickSlots(): void {
    if (!this.character) return;
    this.character.quickSlots = createDefaultQuickSlots();
    this.save();
    this.emitChange();
  }

  useInventorySlot(uid: string): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };

    const slotIdx = this.inventory.findIndex((s) => s.uid === uid);
    if (slotIdx < 0) return { ok: false, message: 'Item not found.' };

    const slot = this.inventory[slotIdx];
    const def = getItemDef(slot.itemId);
    if (!def) return { ok: false, message: 'Unknown item.' };

    if (def.category === 'consumable') {
      if (ch.hp <= 0) return { ok: false, message: 'Cannot use potion while defeated.' };

      let healedHp = 0;
      let healedMp = 0;

      if (def.healHp || def.healHpPct) {
        if (ch.hp >= ch.maxHp) return { ok: false, message: 'HP is already full!' };
        const amount = Math.max(def.healHp ?? 0, Math.round(ch.maxHp * (def.healHpPct ?? 0)));
        const before = ch.hp;
        ch.hp = Math.min(ch.maxHp, ch.hp + amount);
        healedHp = Math.round(ch.hp - before);
      }

      if (def.healMp || def.healMpPct) {
        if (ch.mp >= ch.maxMp) return { ok: false, message: 'MP is already full!' };
        const amount = Math.max(def.healMp ?? 0, Math.round(ch.maxMp * (def.healMpPct ?? 0)));
        const before = ch.mp;
        ch.mp = Math.min(ch.maxMp, ch.mp + amount);
        healedMp = Math.round(ch.mp - before);
      }

      slot.quantity -= 1;
      const keptUid = slot.quantity > 0 ? slot.uid : null;
      if (slot.quantity <= 0) {
        this.inventory.splice(slotIdx, 1);
      }
      this.save();
      this.emitChange();
      return {
        ok: true,
        message: healedHp > 0 ? `+${healedHp} HP` : `+${healedMp} MP`,
        healedHp,
        healedMp,
        nextSelectUid: keptUid,
      };
    }

    if (def.category !== 'equipment' || !def.slot) {
      return { ok: false, message: 'Item cannot be used directly.' };
    }

    if (!canClassEquipItem(def, ch.role)) {
      const req = getItemJobRequirement(def);
      const label = req === 'any' ? 'Any' : JOB_CURVES[req].classLabel;
      return {
        ok: false,
        message: `${def.name} requires ${label}!`,
      };
    }

    const prevItemId = ch.equipment[def.slot];
    const prevLocked = ch.equipmentLocked[def.slot];
    const prevEnhance = clampEnhanceLevel(ch.equipmentEnhance[def.slot]);
    const newLocked = Boolean(slot.locked);
    const newEnhance = clampEnhanceLevel(slot.enhanceLevel);

    this.inventory.splice(slotIdx, 1);
    if (prevItemId) {
      this.addItemInternal(prevItemId, 1, prevLocked, prevEnhance);
    }

    ch.equipment[def.slot] = def.id;
    ch.equipmentLocked[def.slot] = newLocked;
    ch.equipmentEnhance[def.slot] = newEnhance;
    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      message: `Equipped ${formatEnhancedName(def.name, newEnhance)}`,
      equippedItem: def,
      unequippedItem: prevItemId ? getItemDef(prevItemId) ?? undefined : undefined,
      nextSelectUid: `__equip_${def.slot}__`,
    };
  }

  unequipSlot(equipSlot: EquipSlot): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    const currentId = ch.equipment[equipSlot];
    if (!currentId) return { ok: false, message: 'Slot is already empty.' };

    const wasLocked = ch.equipmentLocked[equipSlot];
    const wasEnhance = clampEnhanceLevel(ch.equipmentEnhance[equipSlot]);
    const def = getItemDef(currentId);
    ch.equipment[equipSlot] = null;
    ch.equipmentLocked[equipSlot] = false;
    ch.equipmentEnhance[equipSlot] = 0;
    const restoredSlot = this.addItemInternal(currentId, 1, wasLocked, wasEnhance);
    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      message: `Unequipped ${def ? formatEnhancedName(def.name, wasEnhance) : currentId}`,
      unequippedItem: def ?? undefined,
      nextSelectUid: restoredSlot?.uid ?? null,
    };
  }

  // ============================================================================
  // MERCHANT SHOP (BUY / SELL / SELL ALL JUNK WITH STRICT 🔒 LOCK PROTECTION)
  // ============================================================================

  /** Buy an item from Merchant Elara, checking Gold and Bag Capacity */
  buyFromShop(itemId: string, quantity = 1): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    const def = getItemDef(itemId);
    if (!def || quantity <= 0) return { ok: false, message: 'Invalid item.' };

    const qty = Math.max(1, Math.floor(quantity));
    const totalCost = getItemBuyPrice(def) * qty;
    if (this.gold < totalCost) {
      return { ok: false, message: `Insufficient Gold (Need ${totalCost} G)` };
    }
    if (!this.canFitItem(itemId, qty)) {
      return { ok: false, message: 'Inventory bag is full!' };
    }

    this.gold -= totalCost;
    this.addItemInternal(itemId, qty);
    this.save();
    this.emitChange();
    return {
      ok: true,
      message:
        qty > 1
          ? `Purchased ${qty}× ${def.name} (-${totalCost} G)`
          : `Purchased ${def.name} (-${totalCost} G)`,
    };
  }

  /** Sell 1 or all of a bag item to Merchant Elara (strictly enforces canSellItem) */
  sellInventorySlot(uid: string, amount: 'one' | 'all' = 'one'): SellActionResult {
    const slotIdx = this.inventory.findIndex((s) => s.uid === uid);
    if (slotIdx < 0) return { ok: false, message: 'Item not found.' };

    const slot = this.inventory[slotIdx];
    const def = getItemDef(slot.itemId);
    if (!def) return { ok: false, message: 'Unknown item.' };

    if (def.category === 'key') {
      return { ok: false, message: 'Quest/Key items cannot be sold.' };
    }

    if (!this.canSellItem({ locked: slot.locked, isEquipped: false })) {
      return { ok: false, message: 'Locked — protected from selling' };
    }

    const sellQty = amount === 'all' ? slot.quantity : 1;
    const unitPrice = getItemSellPrice(def, slot.enhanceLevel ?? 0);
    const goldEarned = unitPrice * sellQty;

    slot.quantity -= sellQty;
    const keptUid = slot.quantity > 0 ? slot.uid : null;
    if (slot.quantity <= 0) {
      this.inventory.splice(slotIdx, 1);
    }

    this.gold += goldEarned;
    this.save();
    this.emitChange();
    const label = formatEnhancedName(def.name, slot.enhanceLevel ?? 0);
    return {
      ok: true,
      goldEarned,
      soldCount: sellQty,
      nextSelectUid: keptUid,
      message:
        sellQty > 1
          ? `Sold ${sellQty}× ${label} for +${goldEarned} G`
          : `Sold ${label} for +${goldEarned} G`,
    };
  }

  /** Atomically sell multiple selected bag slots in one batch transaction (strictly protects locked/equipped/key items) */
  sellInventorySlots(uids: readonly string[]): SellActionResult {
    const uidSet = new Set(uids);
    if (uidSet.size === 0) {
      return { ok: false, message: 'No items selected.' };
    }

    let soldCount = 0;
    let soldSlots = 0;
    let goldEarned = 0;

    this.inventory = this.inventory.filter((slot) => {
      if (!uidSet.has(slot.uid)) return true;
      const def = getItemDef(slot.itemId);
      if (!def || def.category === 'key') return true;
      if (!this.canSellItem({ locked: slot.locked, isEquipped: false })) return true;

      const unitPrice = getItemSellPrice(def, slot.enhanceLevel ?? 0);
      goldEarned += unitPrice * slot.quantity;
      soldCount += slot.quantity;
      soldSlots++;
      return false;
    });

    if (soldSlots <= 0) {
      return { ok: false, message: 'No sellable items selected.' };
    }

    this.gold += goldEarned;
    this.save();
    this.emitChange();
    return {
      ok: true,
      goldEarned,
      soldCount,
      message: `Sold ${soldCount} item${soldCount === 1 ? '' : 's'} for +${goldEarned}G!`,
    };
  }

  /** Count & total Gold value of unlocked, unequipped Common equipment eligible for Sell All Junk */
  getJunkSellSummary(): { count: number; totalGold: number } {
    let count = 0;
    let totalGold = 0;
    for (const slot of this.inventory) {
      if (!this.canSellItem({ locked: slot.locked, isEquipped: false })) continue;
      const def = getItemDef(slot.itemId);
      if (def && def.category === 'equipment' && def.rarity === 'common') {
        count++;
        totalGold += getItemSellPrice(def, slot.enhanceLevel ?? 0);
      }
    }
    return { count, totalGold };
  }

  /** Sell all unlocked, unequipped Common equipment in one click */
  sellAllJunk(): SellActionResult {
    let soldCount = 0;
    let goldEarned = 0;
    this.inventory = this.inventory.filter((slot) => {
      if (!this.canSellItem({ locked: slot.locked, isEquipped: false })) return true;
      const def = getItemDef(slot.itemId);
      if (def && def.category === 'equipment' && def.rarity === 'common') {
        soldCount++;
        goldEarned += getItemSellPrice(def, slot.enhanceLevel ?? 0);
        return false;
      }
      return true;
    });

    if (soldCount <= 0) {
      return { ok: false, message: 'No unlocked Common gear to sell.' };
    }

    this.gold += goldEarned;
    this.save();
    this.emitChange();
    return {
      ok: true,
      goldEarned,
      soldCount,
      message: `Sold ${soldCount} Common item${soldCount === 1 ? '' : 's'} for +${goldEarned} G!`,
    };
  }

  // ============================================================================
  // BLACKSMITH DORAN — GEAR ENHANCEMENT (+1 TO +10, NEVER DESTROYS ON FAIL)
  // ============================================================================

  /** Consume a stackable material quantity from inventory (assumes availability already verified) */
  private consumeItemQuantity(itemId: string, quantity: number): void {
    let remaining = quantity;
    for (let i = this.inventory.length - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.inventory[i];
      if (slot.itemId !== itemId) continue;
      const take = Math.min(slot.quantity, remaining);
      slot.quantity -= take;
      remaining -= take;
      if (slot.quantity <= 0) {
        this.inventory.splice(i, 1);
      }
    }
  }

  /** Attempt to enhance an equipped or bag equipment piece by +1 (safe on failure) */
  enhanceEquipment(
    target: { kind: 'equipped'; slot: EquipSlot } | { kind: 'bag'; uid: string },
  ): EnhanceAttemptResult {
    const ch = this.character;
    if (!ch) {
      return {
        ok: false,
        succeeded: false,
        itemName: '',
        prevLevel: 0,
        newLevel: 0,
        message: 'No active character.',
      };
    }

    let itemId: string | null = null;
    let currentLevel = 0;
    let bagSlot: InventorySlot | null = null;

    if (target.kind === 'equipped') {
      itemId = ch.equipment[target.slot];
      currentLevel = clampEnhanceLevel(ch.equipmentEnhance[target.slot]);
    } else {
      bagSlot = this.inventory.find((s) => s.uid === target.uid) ?? null;
      if (bagSlot) {
        itemId = bagSlot.itemId;
        currentLevel = clampEnhanceLevel(bagSlot.enhanceLevel);
      }
    }

    const def = itemId ? getItemDef(itemId) : null;
    if (!def || def.category !== 'equipment') {
      return {
        ok: false,
        succeeded: false,
        itemName: '',
        prevLevel: 0,
        newLevel: 0,
        message: 'Select a piece of equipment to enhance.',
      };
    }

    if (currentLevel >= MAX_ENHANCE_LEVEL) {
      return {
        ok: false,
        succeeded: false,
        itemName: def.name,
        prevLevel: currentLevel,
        newLevel: currentLevel,
        message: `${def.name} is already at MAX (+${MAX_ENHANCE_LEVEL})!`,
      };
    }

    const req = getEnhanceRequirement(currentLevel);
    if (!req) {
      return {
        ok: false,
        succeeded: false,
        itemName: def.name,
        prevLevel: currentLevel,
        newLevel: currentLevel,
        message: 'Enhancement level maxed.',
      };
    }

    if (this.gold < req.goldCost) {
      return {
        ok: false,
        succeeded: false,
        itemName: def.name,
        prevLevel: currentLevel,
        newLevel: currentLevel,
        message: `Insufficient Gold (Need ${req.goldCost} G)`,
      };
    }

    for (const mat of req.materials) {
      const owned = this.getItemCount(mat.itemId);
      if (owned < mat.quantity) {
        const matDef = getItemDef(mat.itemId);
        return {
          ok: false,
          succeeded: false,
          itemName: def.name,
          prevLevel: currentLevel,
          newLevel: currentLevel,
          message: `Need ${mat.quantity}× ${matDef?.name ?? mat.itemId} (Have ${owned})`,
        };
      }
    }

    // Consume Gold & Materials
    this.gold -= req.goldCost;
    for (const mat of req.materials) {
      this.consumeItemQuantity(mat.itemId, mat.quantity);
    }

    const succeeded = req.successRate >= 1 || Math.random() < req.successRate;
    const newLevel = succeeded ? req.targetLevel : currentLevel;

    if (succeeded) {
      if (target.kind === 'equipped') {
        ch.equipmentEnhance[target.slot] = newLevel;
        this.recomputeDerivedStats(false);
      } else if (bagSlot) {
        bagSlot.enhanceLevel = newLevel;
      }
    }

    this.save();
    this.emitChange();

    return {
      ok: true,
      succeeded,
      itemName: def.name,
      prevLevel: currentLevel,
      newLevel,
      message: succeeded
        ? `ENHANCE SUCCESS! ${def.name} +${newLevel}`
        : `Enhance Failed — ${formatEnhancedName(def.name, currentLevel)} is Safe`,
    };
  }

  save(): void {
    if (typeof localStorage === 'undefined' || !this.character) return;
    try {
      const ch = this.character;
      const serializedQuests = this.questSerializer ? this.questSerializer() : this.loadedQuestsData;
      const payload: SerializedSingleCharSave = {
        version: 2,
        gold: this.gold,
        maxInventorySlots: this.getMaxSlots(),
        currentZone: { x: this.currentZone.x, y: this.currentZone.y },
        character: {
          name: ch.name,
          role: ch.role,
          level: ch.level,
          exp: ch.exp,
          hp: Math.round(ch.hp),
          mp: Math.round(ch.mp),
          equipment: { ...ch.equipment },
          equipmentLocked: { ...ch.equipmentLocked },
          equipmentEnhance: { ...ch.equipmentEnhance },
          activeSlots: [...ch.activeSlots],
          passiveSlots: [...ch.passiveSlots],
          skillPoints: Math.max(0, Math.floor(ch.skillPoints)),
          skillLevels: { ...ch.skillLevels },
          autoSettings: { ...ch.autoSettings },
          quickSlots: ch.quickSlots.map((slot) => (slot ? { ...slot } : null)),
        },
        inventory: this.inventory.map((s) => ({
          itemId: s.itemId,
          quantity: s.quantity,
          ...(s.locked ? { locked: true } : {}),
          ...(s.enhanceLevel && s.enhanceLevel > 0
            ? { enhanceLevel: clampEnhanceLevel(s.enhanceLevel) }
            : {}),
        })),
        ...(serializedQuests ? { quests: serializedQuests } : {}),
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private mode failures
    }
  }

  load(): boolean {
    if (typeof localStorage === 'undefined') return false;
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Partial<SerializedSingleCharSave>;
      if (parsed.version !== 2 || !parsed.character) return false;

      const sc = parsed.character;
      if (!isPlayerClass(sc.role)) return false;

      const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(sc.level || 1)));
      const base = computeBaseStatsForLevel(sc.role, level);

      const defaultActives = getDefaultActiveLoadout(sc.role, level);
      const defaultPassives = getDefaultPassiveLoadout(sc.role, level);

      // Sanitize saved Skill Upgrade levels (0..10) for BOTH Active & Passive class skills
      const loadedSkillLevels: Record<string, number> = {};
      let totalPointsSpent = 0;
      if (sc.skillLevels && typeof sc.skillLevels === 'object') {
        for (const [sid, rawVal] of Object.entries(sc.skillLevels)) {
          const sk = getSkillDef(sid);
          if (!sk || sk.role !== sc.role) continue;
          const clamped = clampSkillLevel(rawVal);
          if (clamped > 0) {
            loadedSkillLevels[sid] = clamped;
            totalPointsSpent += clamped;
          }
        }
      }

      // Backward-Compatible Save Migration: total earned = player.level (1 at Lv.1, +1 per level-up)
      const loadedSkillPoints = Math.max(0, level - totalPointsSpent);

      const sanitizeActiveSlot = (id: unknown): string | null => {
        if (typeof id !== 'string') return null;
        const sk = getSkillDef(id);
        if (!sk || sk.kind !== 'active' || sk.role !== sc.role) return null;
        return sk.id;
      };

      const sanitizePassiveSlot = (id: unknown): string | null => {
        if (typeof id !== 'string') return null;
        const sk = getSkillDef(id);
        if (!sk || sk.kind !== 'passive' || sk.role !== sc.role) return null;
        if (level < sk.unlockLevel || (loadedSkillLevels[sk.id] ?? 0) < 1) return null;
        return sk.id;
      };

      const activeSlots: [string | null, string | null, string | null] = Array.isArray(sc.activeSlots)
        ? [
            sanitizeActiveSlot(sc.activeSlots[0]),
            sanitizeActiveSlot(sc.activeSlots[1]),
            sanitizeActiveSlot(sc.activeSlots[2]),
          ]
        : defaultActives;

      // Ensure all 3 class active skills appear in activeSlots (dimmed/locked when Lv. 0)
      for (const defId of defaultActives) {
        if (defId && !activeSlots.includes(defId)) {
          const emptyIdx = activeSlots.indexOf(null);
          if (emptyIdx >= 0) activeSlots[emptyIdx] = defId;
        }
      }

      const passiveSlots: [string | null, string | null] = Array.isArray(sc.passiveSlots)
        ? [
            sanitizePassiveSlot(sc.passiveSlots[0]),
            sanitizePassiveSlot(sc.passiveSlots[1]),
          ]
        : [null, null];

      // Auto-slot any learned passive skills that aren't already slotted
      for (const defId of defaultPassives) {
        if (defId && (loadedSkillLevels[defId] ?? 0) >= 1 && !passiveSlots.includes(defId)) {
          const emptyIdx = passiveSlots.indexOf(null);
          if (emptyIdx >= 0) passiveSlots[emptyIdx] = defId;
        }
      }

      this.gold =
        typeof parsed.gold === 'number' && Number.isFinite(parsed.gold)
          ? Math.max(0, Math.round(parsed.gold))
          : 0;

      this.bagCapacity = sanitizeMaxInventorySlots(parsed.maxInventorySlots);

      if (
        parsed.currentZone &&
        typeof parsed.currentZone.x === 'number' &&
        typeof parsed.currentZone.y === 'number' &&
        Number.isFinite(parsed.currentZone.x) &&
        Number.isFinite(parsed.currentZone.y)
      ) {
        this.currentZone = {
          x: Math.round(parsed.currentZone.x),
          y: Math.round(parsed.currentZone.y),
        };
      } else {
        this.currentZone = { x: 0, y: 0 };
      }

      const loadedEquipment = createEmptyEquipment();
      const loadedLocks = createEmptyEquipmentLocks();
      const loadedEnhance = createEmptyEquipmentEnhance();
      for (const eqSlot of ALL_EQUIP_SLOTS) {
        const rawId = sc.equipment?.[eqSlot];
        if (typeof rawId === 'string') {
          const def = getItemDef(rawId);
          if (def && def.category === 'equipment' && def.slot === eqSlot && canClassEquipItem(def, sc.role)) {
            loadedEquipment[eqSlot] = rawId;
            loadedLocks[eqSlot] = Boolean(sc.equipmentLocked?.[eqSlot]);
            loadedEnhance[eqSlot] = clampEnhanceLevel(sc.equipmentEnhance?.[eqSlot]);
          }
        }
      }

      this.loadedQuestsData = parsed.quests ?? null;

      this.character = {
        name:
          typeof sc.name === 'string' && sc.name.trim()
            ? sc.name.trim().slice(0, 18)
            : JOB_CURVES[sc.role].defaultName,
        role: sc.role,
        level,
        exp: Math.max(0, Math.floor(sc.exp || 0)),
        expToNextLevel: computeExpToNextLevel(level),
        maxHp: base.maxHp,
        hp: base.maxHp,
        maxMp: base.maxMp,
        mp: base.maxMp,
        atk: base.atk,
        def: base.def,
        bonusAtk: 0,
        bonusDef: 0,
        bonusMaxHp: 0,
        bonusMaxMp: 0,
        moveSpeedMult: 1,
        attackSpeedMult: 1,
        dashCdMult: 1,
        critRateBonus: 0,
        critDamageBonus: 0,
        attackRangeMult: 1,
        lifestealPct: 0,
        extraMpRegen: 0,
        dodgeChance: 0,
        knockbackResistPct: 0,
        outOfHitHpRegenPct: 0,
        postDashCritDmgBonus: 0,
        healingPowerPct: 0,
        hasGuardianGrace: false,
        guardianGraceShieldPct: 0,
        guardianGraceCooldown: 30,
        equipment: loadedEquipment,
        equipmentLocked: loadedLocks,
        equipmentEnhance: loadedEnhance,
        activeSlots,
        passiveSlots,
        skillPoints: loadedSkillPoints,
        skillLevels: loadedSkillLevels,
        autoSettings: sanitizeAutoSettings(sc.autoSettings ?? parsed.autoSettings),
        quickSlots: sanitizeQuickSlots(sc.quickSlots ?? parsed.quickSlots, sc.role),
      };

      this.recomputeDerivedStats(true);

      if (typeof sc.hp === 'number' && Number.isFinite(sc.hp)) {
        this.character.hp =
          sc.hp > 0 ? Math.min(this.character.maxHp, sc.hp) : Math.round(this.character.maxHp * 0.6);
      }
      if (typeof sc.mp === 'number' && Number.isFinite(sc.mp)) {
        this.character.mp = Math.max(0, Math.min(this.character.maxMp, sc.mp));
      }

      this.inventory = [];
      if (Array.isArray(parsed.inventory)) {
        for (const entry of parsed.inventory) {
          if (entry && typeof entry.itemId === 'string' && typeof entry.quantity === 'number') {
            this.addItemInternal(
              entry.itemId,
              Math.max(1, Math.floor(entry.quantity)),
              Boolean(entry.locked),
              clampEnhanceLevel(entry.enhanceLevel),
            );
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  resetSave(): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    this.gold = 0;
    this.bagCapacity = BASE_INVENTORY_SLOTS;
    this.currentZone = { x: 0, y: 0 };
    this.character = null;
    this.inventory = [];
    this.loadedQuestsData = null;
    this.emitChange();
  }
}
