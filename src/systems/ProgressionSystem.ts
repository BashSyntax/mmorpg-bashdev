import type { PartyRole } from '../entities/PartyMember';
import { getItemDef, type EquipSlot, type ItemDefinition } from './Items';

export const SAVE_STORAGE_KEY = 'aetheria_mmorpg_save_v1';
export const MAX_LEVEL = 30;
export const DEF_MITIGATION_K = 50;

export interface JobGrowthCurve {
  baseMaxHp: number;
  baseMaxMp: number;
  baseAtk: number;
  baseDef: number;
  hpPerLevel: number;
  mpPerLevel: number;
  atkPerLevel: number;
  defPerLevel: number;
  skillMpCost: number;
}

export const JOB_CURVES: Record<PartyRole, JobGrowthCurve> = {
  warrior: {
    baseMaxHp: 320,
    baseMaxMp: 80,
    baseAtk: 28,
    baseDef: 18,
    hpPerLevel: 42,
    mpPerLevel: 10,
    atkPerLevel: 5,
    defPerLevel: 4,
    skillMpCost: 22,
  },
  mage: {
    baseMaxHp: 230,
    baseMaxMp: 140,
    baseAtk: 34,
    baseDef: 11,
    hpPerLevel: 26,
    mpPerLevel: 22,
    atkPerLevel: 6,
    defPerLevel: 2,
    skillMpCost: 30,
  },
  archer: {
    baseMaxHp: 255,
    baseMaxMp: 105,
    baseAtk: 31,
    baseDef: 13,
    hpPerLevel: 32,
    mpPerLevel: 14,
    atkPerLevel: 6,
    defPerLevel: 3,
    skillMpCost: 24,
  },
};

export interface EquippedGear {
  weapon: string | null;
  armor: string | null;
}

export interface CharacterProgressionState {
  role: PartyRole;
  level: number;
  exp: number;
  expToNextLevel: number;
  /** Derived totals (base + equipment modifiers) */
  maxHp: number;
  hp: number;
  maxMp: number;
  mp: number;
  atk: number;
  def: number;
  /** Equipment bonus breakdown for UI tooltips */
  bonusAtk: number;
  bonusDef: number;
  bonusMaxHp: number;
  bonusMaxMp: number;
  equipment: EquippedGear;
}

export interface InventorySlot {
  uid: string;
  itemId: string;
  quantity: number;
}

export interface LevelUpEvent {
  role: PartyRole;
  newLevel: number;
  hpGain: number;
  mpGain: number;
  atkGain: number;
  defGain: number;
}

export interface UseItemResult {
  ok: boolean;
  message: string;
  healedHp?: number;
  healedMp?: number;
  equippedItem?: ItemDefinition;
  unequippedItem?: ItemDefinition;
}

interface SerializedSaveV1 {
  version: 1;
  gold: number;
  characters: Record<
    PartyRole,
    {
      level: number;
      exp: number;
      hp: number;
      mp: number;
      equipment: EquippedGear;
    }
  >;
  inventory: Array<{ itemId: string; quantity: number }>;
}

const ALL_ROLES: readonly PartyRole[] = ['warrior', 'mage', 'archer'];

export function computeExpToNextLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return Math.round(100 * Math.pow(clamped, 1.45));
}

export function computeBaseStatsForLevel(role: PartyRole, level: number): {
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

/** Ratio-based defense mitigation so defense scales smoothly without zeroing damage */
export function applyDefenseMitigation(rawDamage: number, targetDef: number): number {
  const effDef = Math.max(0, targetDef);
  const mult = DEF_MITIGATION_K / (DEF_MITIGATION_K + effDef);
  return Math.max(1, Math.round(rawDamage * mult));
}

/**
 * Manages party RPG progression (LVL, EXP, HP, MP, ATK, DEF),
 * Modifier-stack equipment stats, Gold, Inventory bag, and localStorage persistence.
 */
export class ProgressionSystem {
  public gold = 0;
  public readonly characters: Record<PartyRole, CharacterProgressionState>;
  public inventory: InventorySlot[] = [];

  private uidCounter = 1;
  private readonly listeners = new Set<() => void>();

  constructor(loadFromStorage = true) {
    this.characters = {
      warrior: this.createFreshCharacter('warrior'),
      mage: this.createFreshCharacter('mage'),
      archer: this.createFreshCharacter('archer'),
    };
    this.seedStarterBag();

    if (loadFromStorage) {
      this.load();
    }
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

  private createFreshCharacter(role: PartyRole): CharacterProgressionState {
    const base = computeBaseStatsForLevel(role, 1);
    return {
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
      equipment: { weapon: null, armor: null },
    };
  }

  private seedStarterBag(): void {
    this.inventory = [];
    this.addItemInternal('health_potion', 3);
    this.addItemInternal('mana_potion', 3);
  }

  /**
   * Pattern 1 (Modifier Stack): Base stats are computed solely from level;
   * equipment bonuses are summed fresh every time so equip/unequip never drifts.
   */
  recomputeDerivedStats(role: PartyRole, fullRestore = false): void {
    const ch = this.characters[role];
    const base = computeBaseStatsForLevel(role, ch.level);

    let bonusAtk = 0;
    let bonusDef = 0;
    let bonusMaxHp = 0;
    let bonusMaxMp = 0;

    const equippedIds = [ch.equipment.weapon, ch.equipment.armor];
    for (const itemId of equippedIds) {
      if (!itemId) continue;
      const def = getItemDef(itemId);
      if (!def?.stats) continue;
      bonusAtk += def.stats.atk ?? 0;
      bonusDef += def.stats.def ?? 0;
      bonusMaxHp += def.stats.maxHp ?? 0;
      bonusMaxMp += def.stats.maxMp ?? 0;
    }

    ch.bonusAtk = bonusAtk;
    ch.bonusDef = bonusDef;
    ch.bonusMaxHp = bonusMaxHp;
    ch.bonusMaxMp = bonusMaxMp;

    ch.maxHp = base.maxHp + bonusMaxHp;
    ch.maxMp = base.maxMp + bonusMaxMp;
    ch.atk = base.atk + bonusAtk;
    ch.def = base.def + bonusDef;
    ch.expToNextLevel = computeExpToNextLevel(ch.level);

    if (fullRestore) {
      ch.hp = ch.maxHp;
      ch.mp = ch.maxMp;
    } else {
      // Keep absolute HP/MP clamped so swapping gear is never a free heal
      ch.hp = Math.min(ch.hp, ch.maxHp);
      ch.mp = Math.min(ch.mp, ch.maxMp);
    }
  }

  getCharacter(role: PartyRole): CharacterProgressionState {
    return this.characters[role];
  }

  getSkillMpCost(role: PartyRole): number {
    return JOB_CURVES[role].skillMpCost;
  }

  addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold += Math.round(amount);
    this.save();
    this.emitChange();
  }

  /** Award shared EXP to all 3 party members and return any Level Up events triggered */
  awardPartyExp(expAmount: number): LevelUpEvent[] {
    if (expAmount <= 0) return [];
    const levelUps: LevelUpEvent[] = [];

    for (const role of ALL_ROLES) {
      const ch = this.characters[role];
      if (ch.level >= MAX_LEVEL) continue;

      ch.exp += Math.round(expAmount);
      let gainedLevels = 0;
      const prevMaxHp = ch.maxHp;
      const prevMaxMp = ch.maxMp;
      const prevAtk = ch.atk;
      const prevDef = ch.def;

      while (ch.level < MAX_LEVEL && ch.exp >= ch.expToNextLevel) {
        ch.exp -= ch.expToNextLevel;
        ch.level++;
        gainedLevels++;
        ch.expToNextLevel = computeExpToNextLevel(ch.level);
      }

      if (ch.level >= MAX_LEVEL) {
        ch.exp = 0;
      }

      if (gainedLevels > 0) {
        this.recomputeDerivedStats(role, true);
        levelUps.push({
          role,
          newLevel: ch.level,
          hpGain: ch.maxHp - prevMaxHp,
          mpGain: ch.maxMp - prevMaxMp,
          atkGain: ch.atk - prevAtk,
          defGain: ch.def - prevDef,
        });
      }
    }

    this.save();
    this.emitChange();
    return levelUps;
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

  /** Consume a Health Potion (`Q` hotkey) on the given party member */
  consumeBestHealthPotion(role: PartyRole): UseItemResult {
    const ch = this.characters[role];
    if (ch.hp <= 0) return { ok: false, message: 'Character is downed!' };
    if (ch.hp >= ch.maxHp) return { ok: false, message: 'HP is already full!' };

    // Prefer standard Health Potion first, fall back to Greater Health Potion
    const slot =
      this.inventory.find((s) => s.itemId === 'health_potion' && s.quantity > 0) ??
      this.inventory.find((s) => s.itemId === 'greater_health_potion' && s.quantity > 0);
    if (!slot) {
      return { ok: false, message: 'No Health Potions left!' };
    }
    return this.useInventorySlot(slot.uid, role);
  }

  /** Consume a Mana Potion (`E` hotkey) on the given party member */
  consumeBestManaPotion(role: PartyRole): UseItemResult {
    const ch = this.characters[role];
    if (ch.hp <= 0) return { ok: false, message: 'Character is downed!' };
    if (ch.mp >= ch.maxMp) return { ok: false, message: 'MP is already full!' };

    const slot =
      this.inventory.find((s) => s.itemId === 'mana_potion' && s.quantity > 0) ??
      this.inventory.find((s) => s.itemId === 'greater_mana_potion' && s.quantity > 0);
    if (!slot) {
      return { ok: false, message: 'No Mana Potions left!' };
    }
    return this.useInventorySlot(slot.uid, role);
  }

  /** Click an item in the bag: either consume it (potion) or equip it (weapon/armor) */
  useInventorySlot(uid: string, role: PartyRole): UseItemResult {
    const slotIdx = this.inventory.findIndex((s) => s.uid === uid);
    if (slotIdx < 0) return { ok: false, message: 'Item not found.' };

    const slot = this.inventory[slotIdx];
    const def = getItemDef(slot.itemId);
    if (!def) return { ok: false, message: 'Unknown item.' };

    const ch = this.characters[role];

    if (def.category === 'consumable') {
      if (ch.hp <= 0) return { ok: false, message: 'Cannot use potion while downed.' };

      let healedHp = 0;
      let healedMp = 0;

      if (def.healHp || def.healHpPct) {
        if (ch.hp >= ch.maxHp) return { ok: false, message: 'HP is already full!' };
        const amount = Math.max(
          def.healHp ?? 0,
          Math.round(ch.maxHp * (def.healHpPct ?? 0)),
        );
        const before = ch.hp;
        ch.hp = Math.min(ch.maxHp, ch.hp + amount);
        healedHp = Math.round(ch.hp - before);
      }

      if (def.healMp || def.healMpPct) {
        if (ch.mp >= ch.maxMp) return { ok: false, message: 'MP is already full!' };
        const amount = Math.max(
          def.healMp ?? 0,
          Math.round(ch.maxMp * (def.healMpPct ?? 0)),
        );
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

    // Equipment: Weapon or Armor
    if (!def.slot) return { ok: false, message: 'Item cannot be equipped.' };

    if (def.roleRestriction && def.roleRestriction !== role) {
      const label =
        def.roleRestriction === 'warrior'
          ? 'Warrior'
          : def.roleRestriction === 'mage'
            ? 'Mage'
            : 'Archer';
      return {
        ok: false,
        message: `${def.name} requires ${label}!`,
      };
    }

    const prevItemId = ch.equipment[def.slot];
    // Remove newly equipped item from bag
    this.inventory.splice(slotIdx, 1);
    // Return previously equipped item (if any) back to bag
    if (prevItemId) {
      this.addItemInternal(prevItemId, 1);
    }

    ch.equipment[def.slot] = def.id;
    this.recomputeDerivedStats(role, false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      message: `Equipped ${def.name}`,
      equippedItem: def,
      unequippedItem: prevItemId ? getItemDef(prevItemId) ?? undefined : undefined,
    };
  }

  unequipSlot(role: PartyRole, equipSlot: EquipSlot): UseItemResult {
    const ch = this.characters[role];
    const currentId = ch.equipment[equipSlot];
    if (!currentId) return { ok: false, message: 'Slot is already empty.' };

    const def = getItemDef(currentId);
    ch.equipment[equipSlot] = null;
    this.addItemInternal(currentId, 1);
    this.recomputeDerivedStats(role, false);
    this.save();
    this.emitChange();

    return {
      ok: true,
      message: `Unequipped ${def?.name ?? currentId}`,
      unequippedItem: def ?? undefined,
    };
  }

  save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload: SerializedSaveV1 = {
        version: 1,
        gold: this.gold,
        characters: {
          warrior: {
            level: this.characters.warrior.level,
            exp: this.characters.warrior.exp,
            hp: Math.round(this.characters.warrior.hp),
            mp: Math.round(this.characters.warrior.mp),
            equipment: { ...this.characters.warrior.equipment },
          },
          mage: {
            level: this.characters.mage.level,
            exp: this.characters.mage.exp,
            hp: Math.round(this.characters.mage.hp),
            mp: Math.round(this.characters.mage.mp),
            equipment: { ...this.characters.mage.equipment },
          },
          archer: {
            level: this.characters.archer.level,
            exp: this.characters.archer.exp,
            hp: Math.round(this.characters.archer.hp),
            mp: Math.round(this.characters.archer.mp),
            equipment: { ...this.characters.archer.equipment },
          },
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
      const parsed = JSON.parse(raw) as Partial<SerializedSaveV1>;
      if (parsed.version !== 1 || !parsed.characters) return false;

      this.gold = typeof parsed.gold === 'number' && Number.isFinite(parsed.gold)
        ? Math.max(0, Math.round(parsed.gold))
        : 0;

      for (const role of ALL_ROLES) {
        const saved = parsed.characters[role];
        const ch = this.characters[role];
        if (!saved) continue;

        ch.level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(saved.level || 1)));
        ch.exp = Math.max(0, Math.floor(saved.exp || 0));
        ch.equipment = {
          weapon: saved.equipment?.weapon && getItemDef(saved.equipment.weapon) ? saved.equipment.weapon : null,
          armor: saved.equipment?.armor && getItemDef(saved.equipment.armor) ? saved.equipment.armor : null,
        };
        this.recomputeDerivedStats(role, true);

        // Restore saved HP/MP (ensure at least 50% HP on fresh reload if saved while downed)
        if (typeof saved.hp === 'number' && Number.isFinite(saved.hp)) {
          ch.hp = saved.hp > 0 ? Math.min(ch.maxHp, saved.hp) : Math.round(ch.maxHp * 0.5);
        }
        if (typeof saved.mp === 'number' && Number.isFinite(saved.mp)) {
          ch.mp = Math.max(0, Math.min(ch.maxMp, saved.mp));
        }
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

  /** Clear localStorage save and reset all characters, gold, gear, and starter bag */
  resetSave(): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }

    this.gold = 0;
    for (const role of ALL_ROLES) {
      this.characters[role] = this.createFreshCharacter(role);
    }
    this.seedStarterBag();
    this.save();
    this.emitChange();
  }
}
