import { getItemDef, type EquipSlot, type ItemDefinition } from './Items';
import {
  getDefaultActiveLoadout,
  getDefaultPassiveLoadout,
  getSkillDef,
  getSkillsForClass,
  type PlayerClass,
  type SkillDefinition,
} from './SkillsSystem';

export const SAVE_STORAGE_KEY = 'aetheria_mmorpg_save_v1';
export const MAX_LEVEL = 30;
export const DEF_MITIGATION_K = 50;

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
};

export interface EquippedGear {
  weapon: string | null;
  armor: string | null;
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
  attackRangeMult: number;
  lifestealPct: number;
  extraMpRegen: number;
  equipment: EquippedGear;
  activeSlots: [string | null, string | null, string | null];
  passiveSlots: [string | null, string | null];
}

export interface InventorySlot {
  uid: string;
  itemId: string;
  quantity: number;
}

export interface LevelUpEvent {
  newLevel: number;
  hpGain: number;
  mpGain: number;
  atkGain: number;
  defGain: number;
  newlyUnlockedSkills: SkillDefinition[];
}

export interface ActionResult {
  ok: boolean;
  message: string;
  healedHp?: number;
  healedMp?: number;
  equippedItem?: ItemDefinition;
  unequippedItem?: ItemDefinition;
}

interface SerializedSingleCharSave {
  version: 2;
  gold: number;
  character: {
    name: string;
    role: PlayerClass;
    level: number;
    exp: number;
    hp: number;
    mp: number;
    equipment: EquippedGear;
    activeSlots: [string | null, string | null, string | null];
    passiveSlots: [string | null, string | null];
  };
  inventory: Array<{ itemId: string; quantity: number }>;
}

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
 * Stores one player hero (class, custom name, level, EXP, derived stats, gear,
 * 3 Active + 2 Passive skill loadout, Gold, and Inventory bag) in localStorage.
 */
export class ProgressionSystem {
  public gold = 0;
  public character: PlayerProgressionState | null = null;
  public inventory: InventorySlot[] = [];

  private uidCounter = 1;
  private readonly listeners = new Set<() => void>();

  constructor(loadFromStorage = true) {
    if (loadFromStorage) {
      this.load();
    }
  }

  get hasCharacter(): boolean {
    return this.character !== null;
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

    this.gold = 0;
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
      attackRangeMult: 1,
      lifestealPct: 0,
      extraMpRegen: 0,
      equipment: { weapon: null, armor: null },
      activeSlots: getDefaultActiveLoadout(role, 1),
      passiveSlots: getDefaultPassiveLoadout(role, 1),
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

  /**
   * Pattern 1 (Modifier Stack): Recomputes all derived stats from base level stats +
   * flat equipment modifiers + percentage passive modifiers so equipping/unequipping
   * gear or swapping passives NEVER drifts and NEVER grants free heals.
   */
  recomputeDerivedStats(fullRestore = false): void {
    const ch = this.character;
    if (!ch) return;

    const base = computeBaseStatsForLevel(ch.role, ch.level);

    // 1. Flat equipment bonuses
    let flatAtk = 0;
    let flatDef = 0;
    let flatHp = 0;
    let flatMp = 0;

    for (const itemId of [ch.equipment.weapon, ch.equipment.armor]) {
      if (!itemId) continue;
      const def = getItemDef(itemId);
      if (!def?.stats) continue;
      flatAtk += def.stats.atk ?? 0;
      flatDef += def.stats.def ?? 0;
      flatHp += def.stats.maxHp ?? 0;
      flatMp += def.stats.maxMp ?? 0;
    }

    // 2. Equipped passive skill modifiers (deduplicated)
    let hpPct = 0;
    let mpPct = 0;
    let atkPct = 0;
    let defPct = 0;
    let moveSpeedPct = 0;
    let attackSpeedPct = 0;
    let dashCooldownRedPct = 0;
    let critRateBonus = 0;
    let attackRangePct = 0;
    let lifestealPct = 0;
    let extraMpRegen = 0;

    const seenPassives = new Set<string>();
    for (const skillId of ch.passiveSlots) {
      if (!skillId || seenPassives.has(skillId)) continue;
      const sk = getSkillDef(skillId);
      if (!sk || sk.kind !== 'passive' || sk.role !== ch.role || ch.level < sk.unlockLevel) {
        continue;
      }
      seenPassives.add(skillId);
      const ef = sk.passiveEffects;
      if (!ef) continue;
      hpPct += ef.maxHpPct ?? 0;
      mpPct += ef.maxMpPct ?? 0;
      atkPct += ef.atkPct ?? 0;
      defPct += ef.defPct ?? 0;
      moveSpeedPct += ef.moveSpeedPct ?? 0;
      attackSpeedPct += ef.attackSpeedPct ?? 0;
      dashCooldownRedPct += ef.dashCooldownRedPct ?? 0;
      critRateBonus += ef.critRateBonus ?? 0;
      attackRangePct += ef.attackRangePct ?? 0;
      lifestealPct += ef.lifestealPct ?? 0;
      extraMpRegen += ef.mpRegenPerSec ?? 0;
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
    ch.attackRangeMult = 1 + attackRangePct;
    ch.lifestealPct = lifestealPct;
    ch.extraMpRegen = extraMpRegen;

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

  /** Award EXP to the player character; auto-unlocks & auto-slots new skills on Level Up */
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

    // Detect newly unlocked class skills and auto-slot them into empty loadout slots
    const newlyUnlockedSkills = getSkillsForClass(ch.role).filter(
      (s) => s.unlockLevel > prevLevel && s.unlockLevel <= ch.level,
    );

    for (const sk of newlyUnlockedSkills) {
      if (sk.kind === 'active' && !ch.activeSlots.includes(sk.id)) {
        const emptyIdx = ch.activeSlots.indexOf(null);
        if (emptyIdx >= 0) ch.activeSlots[emptyIdx] = sk.id;
      } else if (sk.kind === 'passive' && !ch.passiveSlots.includes(sk.id)) {
        const emptyIdx = ch.passiveSlots.indexOf(null);
        if (emptyIdx >= 0) ch.passiveSlots[emptyIdx] = sk.id;
      }
    }

    this.recomputeDerivedStats(true);
    this.save();
    this.emitChange();

    return {
      newLevel: ch.level,
      hpGain: ch.maxHp - prevMaxHp,
      mpGain: ch.maxMp - prevMaxMp,
      atkGain: ch.atk - prevAtk,
      defGain: ch.def - prevDef,
      newlyUnlockedSkills,
    };
  }

  /** Assign an unlocked Active Skill to slot 0 (K), 1 (L), or 2 (U) */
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

    // If already in another active slot, swap cleanly so no duplicate active skills exist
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

  /** Assign or clear an unlocked Passive Skill in slot 0 or 1 */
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

  private addItemInternal(itemId: string, quantity = 1): boolean {
    const def = getItemDef(itemId);
    if (!def || quantity <= 0) return false;

    if (def.stackable) {
      const existing = this.inventory.find((s) => s.itemId === itemId);
      if (existing) {
        existing.quantity += quantity;
      } else {
        this.inventory.push({ uid: this.nextUid(), itemId, quantity });
      }
    } else {
      for (let i = 0; i < quantity; i++) {
        this.inventory.push({ uid: this.nextUid(), itemId, quantity: 1 });
      }
    }
    return true;
  }

  addItem(itemId: string, quantity = 1): boolean {
    const added = this.addItemInternal(itemId, quantity);
    if (added) {
      this.save();
      this.emitChange();
    }
    return added;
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
      };
    }

    if (!def.slot) return { ok: false, message: 'Item cannot be equipped.' };

    if (def.roleRestriction && def.roleRestriction !== ch.role) {
      return {
        ok: false,
        message: `${def.name} requires ${JOB_CURVES[def.roleRestriction].classLabel}!`,
      };
    }

    const prevItemId = ch.equipment[def.slot];
    this.inventory.splice(slotIdx, 1);
    if (prevItemId) {
      this.addItemInternal(prevItemId, 1);
    }

    ch.equipment[def.slot] = def.id;
    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      message: `Equipped ${def.name}`,
      equippedItem: def,
      unequippedItem: prevItemId ? getItemDef(prevItemId) ?? undefined : undefined,
    };
  }

  unequipSlot(equipSlot: EquipSlot): ActionResult {
    const ch = this.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    const currentId = ch.equipment[equipSlot];
    if (!currentId) return { ok: false, message: 'Slot is already empty.' };

    const def = getItemDef(currentId);
    ch.equipment[equipSlot] = null;
    this.addItemInternal(currentId, 1);
    this.recomputeDerivedStats(false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      message: `Unequipped ${def?.name ?? currentId}`,
      unequippedItem: def ?? undefined,
    };
  }

  save(): void {
    if (typeof localStorage === 'undefined' || !this.character) return;
    try {
      const ch = this.character;
      const payload: SerializedSingleCharSave = {
        version: 2,
        gold: this.gold,
        character: {
          name: ch.name,
          role: ch.role,
          level: ch.level,
          exp: ch.exp,
          hp: Math.round(ch.hp),
          mp: Math.round(ch.mp),
          equipment: { ...ch.equipment },
          activeSlots: [...ch.activeSlots],
          passiveSlots: [...ch.passiveSlots],
        },
        inventory: this.inventory.map((s) => ({ itemId: s.itemId, quantity: s.quantity })),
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
      // Only load v2 single-character saves; legacy party saves start cleanly at Character Select
      if (parsed.version !== 2 || !parsed.character) return false;

      const sc = parsed.character;
      if (sc.role !== 'warrior' && sc.role !== 'mage' && sc.role !== 'archer') return false;

      const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(sc.level || 1)));
      const base = computeBaseStatsForLevel(sc.role, level);

      const defaultActives = getDefaultActiveLoadout(sc.role, level);
      const defaultPassives = getDefaultPassiveLoadout(sc.role, level);

      const sanitizeSkill = (id: unknown, kind: 'active' | 'passive'): string | null => {
        if (typeof id !== 'string') return null;
        const sk = getSkillDef(id);
        if (!sk || sk.kind !== kind || sk.role !== sc.role || level < sk.unlockLevel) return null;
        return sk.id;
      };

      const activeSlots: [string | null, string | null, string | null] = Array.isArray(sc.activeSlots)
        ? [
            sanitizeSkill(sc.activeSlots[0], 'active'),
            sanitizeSkill(sc.activeSlots[1], 'active'),
            sanitizeSkill(sc.activeSlots[2], 'active'),
          ]
        : defaultActives;

      const passiveSlots: [string | null, string | null] = Array.isArray(sc.passiveSlots)
        ? [
            sanitizeSkill(sc.passiveSlots[0], 'passive'),
            sanitizeSkill(sc.passiveSlots[1], 'passive'),
          ]
        : defaultPassives;

      this.gold =
        typeof parsed.gold === 'number' && Number.isFinite(parsed.gold)
          ? Math.max(0, Math.round(parsed.gold))
          : 0;

      this.character = {
        name: typeof sc.name === 'string' && sc.name.trim() ? sc.name.trim().slice(0, 18) : JOB_CURVES[sc.role].defaultName,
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
        attackRangeMult: 1,
        lifestealPct: 0,
        extraMpRegen: 0,
        equipment: {
          weapon: sc.equipment?.weapon && getItemDef(sc.equipment.weapon) ? sc.equipment.weapon : null,
          armor: sc.equipment?.armor && getItemDef(sc.equipment.armor) ? sc.equipment.armor : null,
        },
        activeSlots,
        passiveSlots,
      };

      this.recomputeDerivedStats(true);

      if (typeof sc.hp === 'number' && Number.isFinite(sc.hp)) {
        this.character.hp = sc.hp > 0 ? Math.min(this.character.maxHp, sc.hp) : Math.round(this.character.maxHp * 0.6);
      }
      if (typeof sc.mp === 'number' && Number.isFinite(sc.mp)) {
        this.character.mp = Math.max(0, Math.min(this.character.maxMp, sc.mp));
      }

      this.inventory = [];
      if (Array.isArray(parsed.inventory)) {
        for (const entry of parsed.inventory) {
          if (entry && typeof entry.itemId === 'string' && typeof entry.quantity === 'number') {
            this.addItemInternal(entry.itemId, Math.max(1, Math.floor(entry.quantity)));
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Clear localStorage save so the player returns to the Character Selection screen */
  resetSave(): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    this.gold = 0;
    this.character = null;
    this.inventory = [];
    this.emitChange();
  }
}
