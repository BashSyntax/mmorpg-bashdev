import { canClassEquipItem, getItemDef } from './Items';
import { getSkillDef, type PlayerClass } from './SkillsSystem';

export type HpPotionPreference =
  | 'auto_lowest'
  | 'auto_highest'
  | 'health_potion'
  | 'greater_health_potion';

export type MpPotionPreference =
  | 'auto_lowest'
  | 'auto_highest'
  | 'mana_potion'
  | 'greater_mana_potion';

export interface AutoSettingsConfig {
  autoHpEnabled: boolean;
  hpPotionId: HpPotionPreference;
  /** 10..90 in 5% steps (default 50) */
  hpThresholdPct: number;
  autoMpEnabled: boolean;
  mpPotionId: MpPotionPreference;
  /** 10..90 in 5% steps (default 30) */
  mpThresholdPct: number;
  autoUseSkills: boolean;
  autoLoot: boolean;
  autoRetaliate: boolean;
  useAutoPotionInManual: boolean;
}

export type QuickSlotEntryType = 'item' | 'skill' | 'equipment';

export interface QuickSlotEntry {
  type: QuickSlotEntryType;
  id: string;
}

export const QUICK_SLOT_COLS = 5;
export const QUICK_SLOT_ROWS = 3;
export const QUICK_SLOT_COUNT = QUICK_SLOT_COLS * QUICK_SLOT_ROWS; // 15

export const AUTO_THRESHOLD_MIN = 10;
export const AUTO_THRESHOLD_MAX = 90;
export const AUTO_THRESHOLD_STEP = 5;

/** Shared cooldown (seconds) per potion category (HP / MP) for manual & auto drinking */
export const POTION_COOLDOWN_SECONDS = 1.5;

export const HP_POTION_OPTIONS: ReadonlyArray<{ value: HpPotionPreference; label: string; itemId?: string }> = [
  { value: 'auto_lowest', label: 'Auto (Lowest Tier First)' },
  { value: 'auto_highest', label: 'Auto (Highest Tier First)' },
  { value: 'health_potion', label: 'Health Potion', itemId: 'health_potion' },
  { value: 'greater_health_potion', label: 'Greater Health Potion', itemId: 'greater_health_potion' },
];

export const MP_POTION_OPTIONS: ReadonlyArray<{ value: MpPotionPreference; label: string; itemId?: string }> = [
  { value: 'auto_lowest', label: 'Auto (Lowest Tier First)' },
  { value: 'auto_highest', label: 'Auto (Highest Tier First)' },
  { value: 'mana_potion', label: 'Mana Potion', itemId: 'mana_potion' },
  { value: 'greater_mana_potion', label: 'Greater Mana Potion', itemId: 'greater_mana_potion' },
];

export function createDefaultAutoSettings(): AutoSettingsConfig {
  return {
    autoHpEnabled: true,
    hpPotionId: 'auto_lowest',
    hpThresholdPct: 50,
    autoMpEnabled: true,
    mpPotionId: 'auto_lowest',
    mpThresholdPct: 30,
    autoUseSkills: true,
    autoLoot: true,
    autoRetaliate: true,
    useAutoPotionInManual: false,
  };
}

export function clampAutoThreshold(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(AUTO_THRESHOLD_MIN, Math.min(AUTO_THRESHOLD_MAX, value));
  return Math.round(clamped / AUTO_THRESHOLD_STEP) * AUTO_THRESHOLD_STEP;
}

function isHpPotionPreference(value: unknown): value is HpPotionPreference {
  return (
    value === 'auto_lowest' ||
    value === 'auto_highest' ||
    value === 'health_potion' ||
    value === 'greater_health_potion'
  );
}

function isMpPotionPreference(value: unknown): value is MpPotionPreference {
  return (
    value === 'auto_lowest' ||
    value === 'auto_highest' ||
    value === 'mana_potion' ||
    value === 'greater_mana_potion'
  );
}

export function sanitizeAutoSettings(raw: unknown): AutoSettingsConfig {
  const defaults = createDefaultAutoSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<AutoSettingsConfig>;
  return {
    autoHpEnabled: typeof obj.autoHpEnabled === 'boolean' ? obj.autoHpEnabled : defaults.autoHpEnabled,
    hpPotionId: isHpPotionPreference(obj.hpPotionId) ? obj.hpPotionId : defaults.hpPotionId,
    hpThresholdPct: clampAutoThreshold(obj.hpThresholdPct, defaults.hpThresholdPct),
    autoMpEnabled: typeof obj.autoMpEnabled === 'boolean' ? obj.autoMpEnabled : defaults.autoMpEnabled,
    mpPotionId: isMpPotionPreference(obj.mpPotionId) ? obj.mpPotionId : defaults.mpPotionId,
    mpThresholdPct: clampAutoThreshold(obj.mpThresholdPct, defaults.mpThresholdPct),
    autoUseSkills: typeof obj.autoUseSkills === 'boolean' ? obj.autoUseSkills : defaults.autoUseSkills,
    autoLoot: typeof obj.autoLoot === 'boolean' ? obj.autoLoot : defaults.autoLoot,
    autoRetaliate: typeof obj.autoRetaliate === 'boolean' ? obj.autoRetaliate : defaults.autoRetaliate,
    useAutoPotionInManual:
      typeof obj.useAutoPotionInManual === 'boolean'
        ? obj.useAutoPotionInManual
        : defaults.useAutoPotionInManual,
  };
}

export function resolveHpPotionCandidateOrder(pref: HpPotionPreference): readonly string[] {
  switch (pref) {
    case 'health_potion':
      return ['health_potion'];
    case 'greater_health_potion':
      return ['greater_health_potion'];
    case 'auto_highest':
      return ['greater_health_potion', 'health_potion'];
    case 'auto_lowest':
    default:
      return ['health_potion', 'greater_health_potion'];
  }
}

export function resolveMpPotionCandidateOrder(pref: MpPotionPreference): readonly string[] {
  switch (pref) {
    case 'mana_potion':
      return ['mana_potion'];
    case 'greater_mana_potion':
      return ['greater_mana_potion'];
    case 'auto_highest':
      return ['greater_mana_potion', 'mana_potion'];
    case 'auto_lowest':
    default:
      return ['mana_potion', 'greater_mana_potion'];
  }
}

/**
 * Default 5×3 (15-slot) Quick-Slot Bar:
 * - Row 1 Slot 0: Health Potion
 * - Row 1 Slot 1: Mana Potion
 * - Slots 2..14: empty
 */
export function createDefaultQuickSlots(): Array<QuickSlotEntry | null> {
  const slots: Array<QuickSlotEntry | null> = new Array(QUICK_SLOT_COUNT).fill(null);
  slots[0] = { type: 'item', id: 'health_potion' };
  slots[1] = { type: 'item', id: 'mana_potion' };
  return slots;
}

export function isValidQuickSlotEntry(entry: unknown, role?: PlayerClass): entry is QuickSlotEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Partial<QuickSlotEntry>;
  if (typeof e.id !== 'string' || !e.id) return false;

  if (e.type === 'item') {
    const def = getItemDef(e.id);
    return Boolean(def && def.category === 'consumable');
  }
  if (e.type === 'equipment') {
    const def = getItemDef(e.id);
    if (!def || def.category !== 'equipment' || !def.slot) return false;
    return role ? canClassEquipItem(def, role) : true;
  }
  if (e.type === 'skill') {
    const sk = getSkillDef(e.id);
    if (!sk || sk.kind !== 'active') return false;
    return role ? sk.role === role : true;
  }
  return false;
}

export function sanitizeQuickSlots(
  raw: unknown,
  role?: PlayerClass,
): Array<QuickSlotEntry | null> {
  if (!Array.isArray(raw)) {
    return createDefaultQuickSlots();
  }
  const out: Array<QuickSlotEntry | null> = new Array(QUICK_SLOT_COUNT).fill(null);
  const limit = Math.min(QUICK_SLOT_COUNT, raw.length);
  for (let i = 0; i < limit; i++) {
    const candidate = raw[i];
    if (isValidQuickSlotEntry(candidate, role)) {
      out[i] = { type: candidate.type, id: candidate.id };
    }
  }
  return out;
}
