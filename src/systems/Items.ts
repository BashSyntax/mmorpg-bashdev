import type { PlayerClass } from './SkillsSystem';

export type ItemCategory = 'consumable' | 'equipment' | 'material' | 'key';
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
  roleRestriction?: PlayerClass;
  stackable: boolean;
  description: string;
  /** Mapped key in IconMapper (`public/icons/*.png`) */
  iconId: string;
  /** Loot drop visual style in the 3D world */
  dropVisual: 'hp-potion' | 'mp-potion' | 'bag-common' | 'bag-rare';
  stats?: StatBonus;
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
    description: 'A crimson alchemical draught brewed from sanctuary herbs. Warm to the touch and swift to mend wounds.',
    iconId: 'health_potion',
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
    description: 'Distilled cerulean aether sealed in thick crystal. Restores mental clarity and arcane stamina.',
    iconId: 'mana_potion',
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
    description: 'A potent ruby elixir prized by seasoned monster hunters. Rapidly knits even grievous battle injuries.',
    iconId: 'greater_health_potion',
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
    description: 'Concentrated starlight essence that floods the caster with surging mana reserves.',
    iconId: 'greater_mana_potion',
    dropVisual: 'mp-potion',
    healMp: 130,
    healMpPct: 0.85,
  },

  // === COMMON / UNCOMMON EQUIPMENT (GOBLIN DROPS) ===
  rusty_sword: {
    id: 'rusty_sword',
    name: 'Rusty Sword',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'A chipped iron broadsword scavenged from goblin raiders. Heavy and rough, yet still keen enough to cleave.',
    iconId: 'rusty_sword',
    dropVisual: 'bag-common',
    stats: { atk: 8 },
  },
  iron_sword: {
    id: 'iron_sword',
    name: 'Iron Sword',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'weapon',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Well-balanced tempered steel blade forged by frontier smiths for frontline defenders.',
    iconId: 'iron_sword',
    dropVisual: 'bag-common',
    stats: { atk: 14, maxHp: 20 },
  },
  apprentice_staff: {
    id: 'apprentice_staff',
    name: 'Apprentice Staff',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    roleRestriction: 'mage',
    stackable: false,
    description: 'Seasoned ashwood conduit crowned with a raw amber mana shard that steadies elemental spells.',
    iconId: 'apprentice_staff',
    dropVisual: 'bag-common',
    stats: { atk: 9, maxMp: 18 },
  },
  wooden_bow: {
    id: 'wooden_bow',
    name: 'Wooden Bow',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    roleRestriction: 'archer',
    stackable: false,
    description: 'Supple yew shortbow strung tight for swift, silent volleys through woodland ruins.',
    iconId: 'wooden_bow',
    dropVisual: 'bag-common',
    stats: { atk: 9 },
  },
  leather_armor: {
    id: 'leather_armor',
    name: 'Leather Armor',
    category: 'equipment',
    rarity: 'common',
    slot: 'armor',
    stackable: false,
    description: 'Reinforced boiled-leather cuirass stitched with brass buckles. Light enough for any class.',
    iconId: 'leather_armor',
    dropVisual: 'bag-common',
    stats: { def: 7, maxHp: 35 },
  },

  // === RARE EQUIPMENT (ORC BOSS DROPS) ===
  knight_greatsword: {
    id: 'knight_greatsword',
    name: 'Knight Greatsword',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Sanctuary-forged greatsword inlaid with golden runes. Hums with radiant power on every swing.',
    iconId: 'knight_greatsword',
    dropVisual: 'bag-rare',
    stats: { atk: 26, maxHp: 45 },
  },
  arcane_crystal_staff: {
    id: 'arcane_crystal_staff',
    name: 'Arcane Crystal Staff',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    roleRestriction: 'mage',
    stackable: false,
    description: 'Winged silver staff housing a pure sapphire focus that magnifies destructive astral arts.',
    iconId: 'arcane_crystal_staff',
    dropVisual: 'bag-rare',
    stats: { atk: 28, maxMp: 50 },
  },
  hunter_longbow: {
    id: 'hunter_longbow',
    name: 'Hunter Longbow',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    roleRestriction: 'archer',
    stackable: false,
    description: 'Steel-braced horn warbow crafted to punch clean through ironplate at extreme range.',
    iconId: 'hunter_longbow',
    dropVisual: 'bag-rare',
    stats: { atk: 25, maxHp: 25 },
  },
  orc_horn_plate: {
    id: 'orc_horn_plate',
    name: 'Orc Horn Plate',
    category: 'equipment',
    rarity: 'rare',
    slot: 'armor',
    stackable: false,
    description: 'Trophy warplate hammered from dark iron and crowned with horns of the Ironhorn Orc Warlord.',
    iconId: 'orc_horn_plate',
    dropVisual: 'bag-rare',
    stats: { def: 18, maxHp: 95 },
  },

  // === MATERIALS ===
  iron_ingot: {
    id: 'iron_ingot',
    name: 'Iron Ingot',
    category: 'material',
    rarity: 'common',
    stackable: true,
    description: 'Smelted bar of sturdy frontier iron used by town blacksmiths to reinforce weapons and plate.',
    iconId: 'iron_ingot',
    dropVisual: 'bag-common',
  },
  beast_fang: {
    id: 'beast_fang',
    name: 'Goblin Trophy Fang',
    category: 'material',
    rarity: 'common',
    stackable: true,
    description: 'Bound ivory tusk taken from a fallen raider. Merchants and craftspeople prize these.',
    iconId: 'beast_fang',
    dropVisual: 'bag-common',
  },
  mana_herb: {
    id: 'mana_herb',
    name: 'Aether Mana Leaf',
    category: 'material',
    rarity: 'uncommon',
    stackable: true,
    description: 'Luminous azure foliage that blooms around ancient ruins, prized for brewing mana elixirs.',
    iconId: 'mana_herb',
    dropVisual: 'bag-common',
  },
  orc_horn: {
    id: 'orc_horn',
    name: 'Ironhorn Trophy',
    category: 'material',
    rarity: 'rare',
    stackable: true,
    description: 'A gleaming gilded warhorn claimed from the Horned Orc Boss. Radiates fierce battlefield renown.',
    iconId: 'orc_horn',
    dropVisual: 'bag-rare',
  },

  // === KEY ITEMS ===
  iron_key: {
    id: 'iron_key',
    name: 'Sanctuary Cell Key',
    category: 'key',
    rarity: 'uncommon',
    stackable: true,
    description: 'A rusted iron key stamped with an ancient crest. Unlocks forgotten vaults beneath the ruins.',
    iconId: 'iron_key',
    dropVisual: 'bag-common',
  },
  gold_key: {
    id: 'gold_key',
    name: 'Warlord Vault Key',
    category: 'key',
    rarity: 'rare',
    stackable: true,
    description: 'An ornate gilded master key guarded by the Horned Orc Boss. Opens royal treasure chambers.',
    iconId: 'gold_key',
    dropVisual: 'bag-rare',
  },
};

export function getItemDef(itemId: string): ItemDefinition | null {
  return ITEM_CATALOG[itemId] ?? null;
}

export function formatItemStatSummary(item: ItemDefinition): string {
  if (item.category === 'consumable') {
    const parts: string[] = [];
    if (item.healHp) parts.push(`Restores ${item.healHp} HP`);
    if (item.healMp) parts.push(`Restores ${item.healMp} MP`);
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
