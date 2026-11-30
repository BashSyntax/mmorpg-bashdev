import type { PlayerClass } from './SkillsSystem';

export type ItemCategory = 'consumable' | 'equipment' | 'material' | 'key';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legend';
export type JobRequirement = PlayerClass | 'any';
export type EquipSlot = 'weapon' | 'offhand' | 'armor' | 'boots' | 'ring' | 'necklace';

export const ALL_EQUIP_SLOTS: readonly EquipSlot[] = [
  'weapon',
  'offhand',
  'armor',
  'boots',
  'ring',
  'necklace',
];

export const EQUIP_SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: 'Weapon',
  offhand: 'Off-Hand',
  armor: 'Armor',
  boots: 'Boots',
  ring: 'Ring',
  necklace: 'Necklace',
};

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
  /** Explicit job requirement for equipment ('warrior' | 'mage' | 'archer' | 'any') */
  jobRequirement?: JobRequirement;
  /** Legacy convenience alias for class-locked items */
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

export const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legend: 'Legend',
};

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

  // === COMMON EQUIPMENT ===
  rusty_sword: {
    id: 'rusty_sword',
    name: 'Rusty Sword',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'warrior',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'A chipped iron broadsword scavenged from goblin raiders. Heavy and rough, yet still keen enough to cleave.',
    iconId: 'rusty_sword',
    dropVisual: 'bag-common',
    stats: { atk: 8 },
  },
  apprentice_staff: {
    id: 'apprentice_staff',
    name: 'Apprentice Staff',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'mage',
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
    jobRequirement: 'archer',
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
    jobRequirement: 'any',
    stackable: false,
    description: 'Reinforced boiled-leather cuirass stitched with brass buckles. Light enough for any class.',
    iconId: 'leather_armor',
    dropVisual: 'bag-common',
    stats: { def: 7, maxHp: 35 },
  },
  leather_boots: {
    id: 'leather_boots',
    name: 'Leather Boots',
    category: 'equipment',
    rarity: 'common',
    slot: 'boots',
    jobRequirement: 'any',
    stackable: false,
    description: 'Sturdy laced frontier boots reinforced at the heel for long marches across rocky ruins.',
    iconId: 'leather_boots',
    dropVisual: 'bag-common',
    stats: { def: 5, maxHp: 25 },
  },
  bronze_ring: {
    id: 'bronze_ring',
    name: 'Amber Signet Ring',
    category: 'equipment',
    rarity: 'common',
    slot: 'ring',
    jobRequirement: 'any',
    stackable: false,
    description: 'Polished bronze band inlaid with a warm amber stone that steadies focus in battle.',
    iconId: 'bronze_ring',
    dropVisual: 'bag-common',
    stats: { atk: 4, maxMp: 14 },
  },

  // === UNCOMMON EQUIPMENT ===
  iron_sword: {
    id: 'iron_sword',
    name: 'Iron Sword',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'weapon',
    jobRequirement: 'warrior',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Well-balanced tempered steel blade forged by frontier smiths for frontline defenders.',
    iconId: 'iron_sword',
    dropVisual: 'bag-common',
    stats: { atk: 14, maxHp: 20 },
  },
  parrying_dagger: {
    id: 'parrying_dagger',
    name: 'Parrying Dagger',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'offhand',
    jobRequirement: 'any',
    stackable: false,
    description: 'Razor-edged main-gauche worn in the off-hand to deflect blows and punish openings.',
    iconId: 'dagger',
    dropVisual: 'bag-common',
    stats: { atk: 8, def: 6 },
  },
  steel_plate: {
    id: 'steel_plate',
    name: 'Steel Vanguard Plate',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'armor',
    jobRequirement: 'any',
    stackable: false,
    description: 'Polished articulated steel cuirass lined with crimson cloth for agile protection.',
    iconId: 'steel_plate',
    dropVisual: 'bag-common',
    stats: { def: 12, maxHp: 60 },
  },
  fang_amulet: {
    id: 'fang_amulet',
    name: 'Beast Fang Amulet',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'necklace',
    jobRequirement: 'any',
    stackable: false,
    description: 'Crimson bloodstone lashed with hunter fangs. Stirs primal ferocity in its bearer.',
    iconId: 'fang_amulet',
    dropVisual: 'bag-common',
    stats: { atk: 7, def: 4, maxHp: 30 },
  },

  // === RARE EQUIPMENT ===
  knight_greatsword: {
    id: 'knight_greatsword',
    name: 'Knight Greatsword',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'warrior',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Sanctuary-forged greatsword inlaid with golden runes. Hums with radiant power on every swing.',
    iconId: 'knight_greatsword',
    dropVisual: 'bag-rare',
    stats: { atk: 24, maxHp: 45 },
  },
  arcane_crystal_staff: {
    id: 'arcane_crystal_staff',
    name: 'Arcane Crystal Staff',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'mage',
    roleRestriction: 'mage',
    stackable: false,
    description: 'Winged silver staff housing a pure sapphire focus that magnifies destructive astral arts.',
    iconId: 'arcane_crystal_staff',
    dropVisual: 'bag-rare',
    stats: { atk: 26, maxMp: 50 },
  },
  hunter_longbow: {
    id: 'hunter_longbow',
    name: 'Hunter Longbow',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'archer',
    roleRestriction: 'archer',
    stackable: false,
    description: 'Steel-braced horn warbow crafted to punch clean through ironplate at extreme range.',
    iconId: 'hunter_longbow',
    dropVisual: 'bag-rare',
    stats: { atk: 24, maxHp: 25 },
  },
  lion_shield: {
    id: 'lion_shield',
    name: 'Lion Crest Shield',
    category: 'equipment',
    rarity: 'rare',
    slot: 'offhand',
    jobRequirement: 'any',
    stackable: false,
    description: 'Gilded royal kite shield embossed with the golden lion of Aetheria. Turns aside crushing strikes.',
    iconId: 'lion_shield',
    dropVisual: 'bag-rare',
    stats: { def: 15, maxHp: 65 },
  },
  winged_greaves: {
    id: 'winged_greaves',
    name: 'Knight Greaves',
    category: 'equipment',
    rarity: 'rare',
    slot: 'boots',
    jobRequirement: 'any',
    stackable: false,
    description: 'Feather-trimmed silver sabatons blessed for swift footwork and steadfast footing.',
    iconId: 'winged_greaves',
    dropVisual: 'bag-rare',
    stats: { def: 12, atk: 4, maxHp: 55 },
  },
  emerald_amulet: {
    id: 'emerald_amulet',
    name: 'Emerald Necklace',
    category: 'equipment',
    rarity: 'rare',
    slot: 'necklace',
    jobRequirement: 'any',
    stackable: false,
    description: 'Cut sanctuary emerald suspended on a silver chain, harmonizing vitality and mana flow.',
    iconId: 'emerald_amulet',
    dropVisual: 'bag-rare',
    stats: { atk: 10, def: 8, maxHp: 50, maxMp: 35 },
  },

  // === EPIC EQUIPMENT (ORC BOSS TROPHY GEAR) ===
  orc_horn_plate: {
    id: 'orc_horn_plate',
    name: 'Orc Horn Plate',
    category: 'equipment',
    rarity: 'epic',
    slot: 'armor',
    jobRequirement: 'any',
    stackable: false,
    description: 'Trophy warplate hammered from obsidian iron and crowned with horns of the Ironhorn Orc Warlord.',
    iconId: 'orc_horn_plate',
    dropVisual: 'bag-rare',
    stats: { def: 20, maxHp: 110 },
  },
  ruby_ring: {
    id: 'ruby_ring',
    name: 'Ruby Ring',
    category: 'equipment',
    rarity: 'epic',
    slot: 'ring',
    jobRequirement: 'any',
    stackable: false,
    description: 'Ornate royal gold band crowned with a blazing crimson ruby that ignites battle prowess.',
    iconId: 'ruby_ring',
    dropVisual: 'bag-rare',
    stats: { atk: 14, def: 6, maxHp: 65 },
  },
  skyrunner_greaves: {
    id: 'skyrunner_greaves',
    name: 'Skyrunner Greaves',
    category: 'equipment',
    rarity: 'epic',
    slot: 'boots',
    jobRequirement: 'any',
    stackable: false,
    description: 'Tempest-tempered silver greaves etched with gale runes for effortless leaps in combat.',
    iconId: 'winged_greaves',
    dropVisual: 'bag-rare',
    stats: { def: 17, atk: 8, maxHp: 85 },
  },

  // === LEGEND EQUIPMENT (MYTHIC RELIC GEAR) ===
  aetheria_sovereign_blade: {
    id: 'aetheria_sovereign_blade',
    name: 'Aetheria Sovereign Blade',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'warrior',
    roleRestriction: 'warrior',
    stackable: false,
    description: 'Mythic royal greatsword quenched in starlight. Legends say its radiant edge can cleave a mountain.',
    iconId: 'knight_greatsword',
    dropVisual: 'bag-rare',
    stats: { atk: 42, def: 8, maxHp: 120 },
  },
  dragonfire_staff: {
    id: 'dragonfire_staff',
    name: 'Dragonfire Staff',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'mage',
    roleRestriction: 'mage',
    stackable: false,
    description: 'Ancient celestial scepter crystallized from dragonflame, channeling boundless astral devastation.',
    iconId: 'arcane_crystal_staff',
    dropVisual: 'bag-rare',
    stats: { atk: 45, def: 6, maxMp: 110 },
  },
  windrunner_bow: {
    id: 'windrunner_bow',
    name: 'Windrunner Bow',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'archer',
    roleRestriction: 'archer',
    stackable: false,
    description: 'Gale-blessed relic longbow whose arrows strike like lightning before the bowstring stills.',
    iconId: 'hunter_longbow',
    dropVisual: 'bag-rare',
    stats: { atk: 41, def: 6, maxHp: 75 },
  },
  aegis_of_aetheria: {
    id: 'aegis_of_aetheria',
    name: 'Aegis of Aetheria',
    category: 'equipment',
    rarity: 'legend',
    slot: 'offhand',
    jobRequirement: 'any',
    stackable: false,
    description: 'Immortal golden bulwark forged for the first Sovereign. Wards off catastrophe with radiant light.',
    iconId: 'lion_shield',
    dropVisual: 'bag-rare',
    stats: { def: 26, atk: 8, maxHp: 130 },
  },
  heart_of_aetheria: {
    id: 'heart_of_aetheria',
    name: 'Heart of Aetheria',
    category: 'equipment',
    rarity: 'legend',
    slot: 'necklace',
    jobRequirement: 'any',
    stackable: false,
    description: 'Radiant emerald relic pulsing with ancient sanctuary aether. Elevates every aspect of its wielder.',
    iconId: 'emerald_amulet',
    dropVisual: 'bag-rare',
    stats: { atk: 18, def: 14, maxHp: 110, maxMp: 75 },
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
    rarity: 'epic',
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

export function getItemJobRequirement(item: ItemDefinition): JobRequirement {
  if (item.jobRequirement) return item.jobRequirement;
  if (item.roleRestriction) return item.roleRestriction;
  return 'any';
}

export function canClassEquipItem(item: ItemDefinition, role: PlayerClass): boolean {
  const req = getItemJobRequirement(item);
  return req === 'any' || req === role;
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
