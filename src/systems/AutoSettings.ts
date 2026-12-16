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

export type AutoSlotEntry =
  | { type: 'basic_attack' }
  | { type: 'skill'; skillId: string }
  | {
      type: 'item';
      itemId: string;
      resourceType?: 'hp' | 'fp';
      thresholdPct?: number;
    };

export interface AutoSlotGridConfig {
  rowCount: 1 | 2 | 3;
  /** Fixed length 15: Row 1 = 0..4, Row 2 = 5..9, Row 3 = 10..14 */
  slots: Array<AutoSlotEntry | null>;
}

export const AUTO_GRID_COLS = 5;
export const AUTO_GRID_MAX_ROWS = 3;
export const AUTO_GRID_SIZE = AUTO_GRID_COLS * AUTO_GRID_MAX_ROWS; // 15
export const AUTO_POTION_MIN_PCT = 10;
export const AUTO_POTION_MAX_PCT = 95;
export const AUTO_POTION_STEP_PCT = 5;

export type CustomQuickSlotContent =
  | { type: 'item'; itemId: string }
  | { type: 'skill'; skillId: string }
  | { type: 'equip'; itemId: string };

export interface CustomQuickSlotEntry {
  content: CustomQuickSlotContent | null;
  keyCode: string;
  keyLabel: string;
}

export interface CustomQuickSlotConfig {
  /** Default & minimum = 1, max = 6 on PC (5 on Mobile) */
  slotCount: number;
  /** Fixed length 6 */
  slots: CustomQuickSlotEntry[];
}

export const CUSTOM_QS_MIN = 1;
export const CUSTOM_QS_MAX_PC = 6;
export const CUSTOM_QS_MAX_MOBILE = 5;

const DEFAULT_CUSTOM_KEYS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'Digit5', label: '5' },
  { code: 'Digit6', label: '6' },
  { code: 'Digit7', label: '7' },
  { code: 'Digit8', label: '8' },
  { code: 'Digit9', label: '9' },
  { code: 'Digit0', label: '0' },
];

export const RESERVED_CUSTOM_KEYCODES = new Set<string>([
  'Escape',
  'Enter',
  'NumpadEnter',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'KeyV',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'KeyK',
  'KeyB',
  'KeyI',
  'KeyC',
  'KeyJ',
  'KeyM',
  'KeyZ',
  'KeyF',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'Tab',
]);

export function formatKeyCodeLabel(code: string): string {
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `N${code.slice(6)}`;
  if (/^F\d{1,2}$/.test(code)) return code;
  const map: Record<string, string> = {
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backquote: '`',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
  };
  return map[code] ?? code.slice(0, 3).toUpperCase();
}

export function createDefaultCustomQuickSlots(): CustomQuickSlotConfig {
  return {
    slotCount: 1,
    slots: DEFAULT_CUSTOM_KEYS.map((k) => ({
      content: null,
      keyCode: k.code,
      keyLabel: k.label,
    })),
  };
}

export function sanitizeCustomQuickSlots(raw: unknown): CustomQuickSlotConfig {
  const defaults = createDefaultCustomQuickSlots();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<CustomQuickSlotConfig>;
  const rawCount = typeof obj.slotCount === 'number' ? Math.round(obj.slotCount) : 1;
  const slotCount = Math.max(CUSTOM_QS_MIN, Math.min(CUSTOM_QS_MAX_PC, rawCount));

  const slots: CustomQuickSlotEntry[] = DEFAULT_CUSTOM_KEYS.map((k, i) => {
    const rawSlot = Array.isArray(obj.slots) ? obj.slots[i] : undefined;
    if (!rawSlot || typeof rawSlot !== 'object') {
      return { content: null, keyCode: k.code, keyLabel: k.label };
    }
    const keyCode =
      typeof rawSlot.keyCode === 'string' && rawSlot.keyCode.length > 0 && !RESERVED_CUSTOM_KEYCODES.has(rawSlot.keyCode)
        ? rawSlot.keyCode
        : k.code;
    const keyLabel =
      typeof rawSlot.keyLabel === 'string' && rawSlot.keyLabel.length > 0
        ? rawSlot.keyLabel
        : formatKeyCodeLabel(keyCode);

    let content: CustomQuickSlotContent | null = null;
    const c = rawSlot.content as Record<string, unknown> | null | undefined;
    if (c && typeof c === 'object') {
      if (c.type === 'item' && typeof c.itemId === 'string') {
        const def = getItemDef(c.itemId);
        if (def && def.category === 'consumable') {
          content = { type: 'item', itemId: def.id };
        }
      } else if (c.type === 'skill' && typeof c.skillId === 'string') {
        const sk = getSkillDef(c.skillId);
        if (sk && sk.kind === 'active') {
          content = { type: 'skill', skillId: sk.id };
        }
      } else if (c.type === 'equip' && typeof c.itemId === 'string') {
        const def = getItemDef(c.itemId);
        if (def && def.slot) {
          content = { type: 'equip', itemId: def.id };
        }
      }
    }
    return { content, keyCode, keyLabel };
  });

  return { slotCount, slots };
}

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
  /** Per-slot toggles for Skills 1-3 + Weapon Strike (Slot 4) in Auto-Battle */
  autoSkillSlots: [boolean, boolean, boolean, boolean];
  /** Customizable 5×(1..3) Auto-Battle Slot Grid */
  autoGrid: AutoSlotGridConfig;
  /** Customizable Right-Side Action Bar Quick-Slots (1..6 slots, empty by default) */
  customQuickSlots: CustomQuickSlotConfig;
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
export const POTION_COOLDOWN_SECONDS = 4.5;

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

export function clampAutoPotionPct(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(AUTO_POTION_MIN_PCT, Math.min(AUTO_POTION_MAX_PCT, value));
  return Math.round(clamped / AUTO_POTION_STEP_PCT) * AUTO_POTION_STEP_PCT;
}

export function inferItemResourceType(itemId: string): 'hp' | 'fp' | undefined {
  const def = getItemDef(itemId);
  if (!def || def.category !== 'consumable') return undefined;
  const healsHp = Boolean(def.healHp || def.healHpPct);
  const healsMp = Boolean(def.healMp || def.healMpPct);
  if (healsHp && !healsMp) return 'hp';
  if (healsMp && !healsHp) return 'fp';
  if (healsHp) return 'hp';
  return undefined;
}

export function createDefaultAutoSlotGrid(): AutoSlotGridConfig {
  const slots: Array<AutoSlotEntry | null> = new Array(AUTO_GRID_SIZE).fill(null);
  // Sensible Row 1 defaults: Slot 1 = Basic Attack, Slot 5 = HP Potion (60%)
  slots[0] = { type: 'basic_attack' };
  slots[4] = {
    type: 'item',
    itemId: 'health_potion',
    resourceType: 'hp',
    thresholdPct: 60,
  };
  return {
    rowCount: 1,
    slots,
  };
}

export function sanitizeAutoSlotGrid(raw: unknown): AutoSlotGridConfig {
  const defaults = createDefaultAutoSlotGrid();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<AutoSlotGridConfig>;
  const rawRows = obj.rowCount;
  const rowCount: 1 | 2 | 3 = rawRows === 3 ? 3 : rawRows === 2 ? 2 : 1;

  const slots: Array<AutoSlotEntry | null> = new Array(AUTO_GRID_SIZE).fill(null);
  if (Array.isArray(obj.slots)) {
    for (let i = 0; i < AUTO_GRID_SIZE; i++) {
      const entry = obj.slots[i];
      if (!entry || typeof entry !== 'object') {
        slots[i] = null;
        continue;
      }
      const typed = entry as Record<string, unknown>;
      if (typed.type === 'basic_attack') {
        slots[i] = { type: 'basic_attack' };
      } else if (typed.type === 'skill' && typeof typed.skillId === 'string') {
        const sk = getSkillDef(typed.skillId);
        if (sk && sk.kind === 'active') {
          slots[i] = { type: 'skill', skillId: sk.id };
        }
      } else if (typed.type === 'item' && typeof typed.itemId === 'string') {
        const def = getItemDef(typed.itemId);
        if (def && def.category === 'consumable') {
          const inferred = inferItemResourceType(def.id);
          const resourceType: 'hp' | 'fp' | undefined =
            typed.resourceType === 'hp' || typed.resourceType === 'fp'
              ? typed.resourceType
              : inferred;
          const defaultPct = resourceType === 'fp' ? 40 : 60;
          slots[i] = {
            type: 'item',
            itemId: def.id,
            ...(resourceType
              ? {
                  resourceType,
                  thresholdPct: clampAutoPotionPct(typed.thresholdPct, defaultPct),
                }
              : {}),
          };
        }
      }
    }
  } else {
    return defaults;
  }

  return { rowCount, slots };
}

export function getActiveAutoSlots(grid: AutoSlotGridConfig): ReadonlyArray<AutoSlotEntry | null> {
  return grid.slots.slice(0, grid.rowCount * AUTO_GRID_COLS);
}

export function createDefaultAutoSettings(): AutoSettingsConfig {
  return {
    autoHpEnabled: true,
    hpPotionId: 'auto_lowest',
    hpThresholdPct: 50,
    autoMpEnabled: true,
    mpPotionId: 'auto_lowest',
    mpThresholdPct: 30,
    autoUseSkills: true,
    autoSkillSlots: [true, true, true, true],
    autoGrid: createDefaultAutoSlotGrid(),
    customQuickSlots: createDefaultCustomQuickSlots(),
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
    autoSkillSlots:
      Array.isArray(obj.autoSkillSlots) && obj.autoSkillSlots.length >= 4
        ? [
            Boolean(obj.autoSkillSlots[0]),
            Boolean(obj.autoSkillSlots[1]),
            Boolean(obj.autoSkillSlots[2]),
            Boolean(obj.autoSkillSlots[3]),
          ]
        : [...defaults.autoSkillSlots],
    autoGrid: sanitizeAutoSlotGrid(obj.autoGrid),
    customQuickSlots: sanitizeCustomQuickSlots(obj.customQuickSlots),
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
