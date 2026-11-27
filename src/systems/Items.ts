import type { PartyRole } from '../entities/PartyMember';

export type ItemCategory = 'consumable' | 'weapon' | 'armor';
export type ItemRarity = 'common' | 'uncommon' | 'rare';
export type EquipSlot = 'weapon' | 'armor';

export interface StatBonus {
  atk?: number;
  def?: number;
  maxHp?: number;
  maxMp?: number;
}

export interface ItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  slot?: EquipSlot;
  roleRestriction?: PartyRole;
  stackable: boolean;
  description: string;
  iconGlyph: string;
  /** Loot drop visual style in the 3D world */
  dropVisual: 'hp-potion' | 'mp-potion' | 'bag-common' | 'bag-rare';
  stats?: StatBonus;
  /** Flat + percent heal for consumables */
  healHp?: number;
  healHpPct?: number;
  healMp?: number;
  healMpPct?: number;
}

export const ITEM_CATALOG: Record<string, ItemDefinition> = {
  // === CONSUMABLES ===
  health_potion: {
    id: 'health_potion',
    name: 'Health Potion',
    category: 'consumable',
    rarity: 'common',
    stackable: true,
    description: 'Restores 150 HP (or 45% Max HP).',
    iconGlyph: '🧪',
    dropVisual: 'hp-potion',
    healHp: 150,
    healHpPct: 0.45,
  },
  mana_potion: {
    id: 'mana_potion',
    name: 'Mana Potion',
    category: 'consumable',
    rarity: 'common',
    stackable: true,
    description: 'Restores 65 MP (or 50% Max MP).',
    iconGlyph: '💧',
    dropVisual: 'mp-potion',
    healMp: 65,
    healMpPct: 0.5,
  },
  greater_health_potion: {
    id: 'greater_health_potion',
    name: 'Greater Health Potion',
    category: 'consumable',
    rarity: 'rare',
    stackable: true,
    description: 'Restores 340 HP (or 80% Max HP).',
    iconGlyph: '❤️‍🔥',
    dropVisual: 'hp-potion',
    healHp: 340,
    healHpPct: 0.8,
  },
  greater_mana_potion: {
    id: 'greater_mana_potion',
    name: 'Greater Mana Potion',
    category: 'consumable',
    rarity: 'rare',
    stackable: true,
    description: 'Restores 130 MP (or 85% Max MP).',
    iconGlyph: '🔷',
    dropVisual: 'mp-potion',
    healMp: 130,
    healMpPct: 0.85,
  },

  // === COMMON / UNCOMMON GEAR (GOBLIN DROPS) ===
  rusty_sword: {
    id: 'rusty_sword',
    name: 'Rusty Sword',
    category: 'weapon',
    rarity: 'common',
    slot: 'weapon',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'A notched iron blade scavenged from goblin raiders.',
    iconGlyph: '🗡️',
    dropVisual: 'bag-common',
    stats: { atk: 8 },
  },
  iron_sword: {
    id: 'iron_sword',
    name: 'Iron Sword',
    category: 'weapon',
    rarity: 'uncommon',
    slot: 'weapon',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Well-balanced tempered steel broadsword.',
    iconGlyph: '⚔️',
    dropVisual: 'bag-common',
    stats: { atk: 14, maxHp: 20 },
  },
  apprentice_staff: {
    id: 'apprentice_staff',
    name: 'Apprentice Staff',
    category: 'weapon',
    rarity: 'common',
    slot: 'weapon',
    roleRestriction: 'mage',
    stackable: false,
    description: 'Ashwood conduit tipped with a humming mana shard.',
    iconGlyph: '🪄',
    dropVisual: 'bag-common',
    stats: { atk: 9, maxMp: 18 },
  },
  wooden_bow: {
    id: 'wooden_bow',
    name: 'Wooden Bow',
    category: 'weapon',
    rarity: 'common',
    slot: 'weapon',
    roleRestriction: 'archer',
    stackable: false,
    description: 'Supple yew shortbow strung for rapid volleys.',
    iconGlyph: '🏹',
    dropVisual: 'bag-common',
    stats: { atk: 9 },
  },
  leather_armor: {
    id: 'leather_armor',
    name: 'Leather Armor',
    category: 'armor',
    rarity: 'common',
    slot: 'armor',
    stackable: false,
    description: 'Reinforced boiled-leather cuirass wearable by any job.',
    iconGlyph: '🦺',
    dropVisual: 'bag-common',
    stats: { def: 7, maxHp: 35 },
  },

  // === RARE GEAR (ORC BOSS DROPS) ===
  knight_greatsword: {
    id: 'knight_greatsword',
    name: 'Knight Greatsword',
    category: 'weapon',
    rarity: 'rare',
    slot: 'weapon',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Sanctuary-forged greatsword humming with radiant steel.',
    iconGlyph: '⚔️',
    dropVisual: 'bag-rare',
    stats: { atk: 26, maxHp: 45 },
  },
  arcane_crystal_staff: {
    id: 'arcane_crystal_staff',
    name: 'Arcane Crystal Staff',
    category: 'weapon',
    rarity: 'rare',
    slot: 'weapon',
    roleRestriction: 'mage',
    stackable: false,
    description: 'Crystalline focus amplifying astral bursts and MP reserves.',
    iconGlyph: '🔮',
    dropVisual: 'bag-rare',
    stats: { atk: 28, maxMp: 50 },
  },
  hunter_longbow: {
    id: 'hunter_longbow',
    name: 'Hunter Longbow',
    category: 'weapon',
    rarity: 'rare',
    slot: 'weapon',
    roleRestriction: 'archer',
    stackable: false,
    description: 'Horn-laminated warbow capable of piercing heavy plate.',
    iconGlyph: '🏹',
    dropVisual: 'bag-rare',
    stats: { atk: 25, maxHp: 25 },
  },
  orc_horn_plate: {
    id: 'orc_horn_plate',
    name: 'Orc Horn Plate',
    category: 'armor',
    rarity: 'rare',
    slot: 'armor',
    stackable: false,
    description: 'Trophy warplate forged from the Ironhorn Orc Warlord.',
    iconGlyph: '🛡️',
    dropVisual: 'bag-rare',
    stats: { def: 18, maxHp: 95 },
  },
};

export function getItemDef(itemId: string): ItemDefinition | null {
  return ITEM_CATALOG[itemId] ?? null;
}

export function formatItemStatSummary(item: ItemDefinition): string {
  if (item.category === 'consumable') {
    const parts: string[] = [];
    if (item.healHp) parts.push(`+${item.healHp} HP`);
    if (item.healMp) parts.push(`+${item.healMp} MP`);
    return parts.join(' · ');
  }
  const s = item.stats;
  if (!s) return '';
  const parts: string[] = [];
  if (s.atk) parts.push(`+${s.atk} ATK`);
  if (s.def) parts.push(`+${s.def} DEF`);
  if (s.maxHp) parts.push(`+${s.maxHp} HP`);
  if (s.maxMp) parts.push(`+${s.maxMp} MP`);
  return parts.join(' · ');
}
