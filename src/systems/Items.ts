import type { JobType, PlayerClass } from './SkillsSystem';

export type { JobType };
export type ItemCategory = 'consumable' | 'equipment' | 'material' | 'key';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legend';
export type JobRequirement = JobType | 'any';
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
  pendekar_wraps: {
    id: 'pendekar_wraps',
    name: 'Pendekar Wraps',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Woven batik hand wraps reinforced with rattan bindings for crisp palm and knuckle strikes.',
    iconId: 'pendekar_wraps',
    dropVisual: 'bag-common',
    stats: { atk: 8, def: 2 },
  },
  acolyte_mace: {
    id: 'acolyte_mace',
    name: 'Acolyte Mace',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Sanctuary brass mace engraved with prayer seals that channel steady holy light.',
    iconId: 'acolyte_mace',
    dropVisual: 'bag-common',
    stats: { atk: 7, maxMp: 22 },
  },
  steel_dagger: {
    id: 'steel_dagger',
    name: 'Steel Dagger',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Lightly balanced forged steel blade built for blindingly fast backstabs and silent takedowns.',
    iconId: 'dagger',
    dropVisual: 'bag-common',
    stats: { atk: 9 },
  },
  acolyte_prayer_book: {
    id: 'acolyte_prayer_book',
    name: 'Acolyte Prayer Book',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Leather-bound sanctuary hymnal inscribed with golden benedictions for novice clerics.',
    iconId: 'acolyte_prayer_book',
    dropVisual: 'bag-common',
    stats: { atk: 8, maxMp: 24 },
  },
  iron_knuckle_claws: {
    id: 'iron_knuckle_claws',
    name: 'Iron Knuckle Claws',
    category: 'equipment',
    rarity: 'common',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Leather-strapped triple iron claws built for lightning-fast slashes and lethal ambushes.',
    iconId: 'iron_knuckle_claws',
    dropVisual: 'bag-common',
    stats: { atk: 10 },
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
  iron_karambit: {
    id: 'iron_karambit',
    name: 'Iron Karambit',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Curved claw-shaped Indonesian blade forged for rapid close-quarters hooking and slashing combos.',
    iconId: 'iron_karambit',
    dropVisual: 'bag-common',
    stats: { atk: 15, def: 3 },
  },
  silver_scepter: {
    id: 'silver_scepter',
    name: 'Silver Scepter',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Polished silver cleric scepter that amplifies sacred prayers and fortifies holy shields.',
    iconId: 'silver_scepter',
    dropVisual: 'bag-common',
    stats: { atk: 13, def: 4, maxMp: 35 },
  },
  venom_dirk: {
    id: 'venom_dirk',
    name: 'Venom Dirk',
    category: 'equipment',
    rarity: 'uncommon',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Grooved assassin dirk coated in forest toxin to inflict lethal lacerations and lingering venom.',
    iconId: 'venom_dirk',
    dropVisual: 'bag-common',
    stats: { atk: 16, maxMp: 12 },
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
  golok_pusaka: {
    id: 'golok_pusaka',
    name: 'Golok Pusaka',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Heirloom Silat war-blade tempered with pamor steel. Channels inner energy into every sweeping strike.',
    iconId: 'golok_pusaka',
    dropVisual: 'bag-rare',
    stats: { atk: 25, def: 4, maxHp: 35 },
  },
  radiant_staff: {
    id: 'radiant_staff',
    name: 'Radiant Staff',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Sun-blessed sanctuary staff crowned with a golden halo prism that bolsters smites and healing.',
    iconId: 'radiant_staff',
    dropVisual: 'bag-rare',
    stats: { atk: 22, def: 6, maxMp: 55 },
  },
  shadowfang_blade: {
    id: 'shadowfang_blade',
    name: 'Shadowfang Blade',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Obsidian-edged fang dagger that drinks starlight to unleash merciless critical ambushes.',
    iconId: 'shadowfang_blade',
    dropVisual: 'bag-rare',
    stats: { atk: 26, maxMp: 20 },
  },
  crimson_steel_karambit: {
    id: 'crimson_steel_karambit',
    name: 'Crimson Steel Karambit',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Razor-honed silver karambit wrapped in crimson silk cord, favored by seasoned Silat masters.',
    iconId: 'crimson_steel_karambit',
    dropVisual: 'bag-rare',
    stats: { atk: 25, def: 4, maxHp: 35 },
  },
  sacred_silver_tome: {
    id: 'sacred_silver_tome',
    name: 'Sacred Silver Tome',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Ivory-and-silver sanctuary scripture clasped with a holy cross that magnifies prayers and smites.',
    iconId: 'sacred_silver_tome',
    dropVisual: 'bag-rare',
    stats: { atk: 22, def: 6, maxMp: 58 },
  },
  serrated_assassin_claws: {
    id: 'serrated_assassin_claws',
    name: 'Serrated Assassin Claws',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Armored steel gauntlet fitted with triple serrated blades engineered to rend vital points.',
    iconId: 'serrated_assassin_claws',
    dropVisual: 'bag-rare',
    stats: { atk: 26, maxMp: 22 },
  },
  pendekar_silat_tunic: {
    id: 'pendekar_silat_tunic',
    name: 'Pendekar Silat Tunic',
    category: 'equipment',
    rarity: 'rare',
    slot: 'armor',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Obsidian batik martial tunic bound with a crimson waist sash for agile footwork and guard.',
    iconId: 'pendekar_silat_tunic',
    dropVisual: 'bag-rare',
    stats: { def: 15, atk: 5, maxHp: 75 },
  },
  cleric_holy_vestment: {
    id: 'cleric_holy_vestment',
    name: 'Cleric Holy Vestment',
    category: 'equipment',
    rarity: 'rare',
    slot: 'armor',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'White-and-gold cathedral vestments woven with radiant wards that bolster vitality and mana.',
    iconId: 'cleric_holy_vestment',
    dropVisual: 'bag-rare',
    stats: { def: 16, maxHp: 65, maxMp: 55 },
  },
  rogue_shadow_cloak: {
    id: 'rogue_shadow_cloak',
    name: 'Rogue Shadow Cloak',
    category: 'equipment',
    rarity: 'rare',
    slot: 'armor',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Hooded midnight leather cloak with concealed throwing knives tailored for unseen lethal strikes.',
    iconId: 'rogue_shadow_cloak',
    dropVisual: 'bag-rare',
    stats: { def: 12, atk: 8, maxHp: 55 },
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
  tiger_fang_claws: {
    id: 'tiger_fang_claws',
    name: 'Tiger Fang Claws',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Gilded martial arts gauntlets fitted with curved tiger-claw blades that shred armor in a blur.',
    iconId: 'tiger_fang_claws',
    dropVisual: 'bag-rare',
    stats: { atk: 34, def: 6, maxHp: 55 },
  },
  sanctuary_crosier: {
    id: 'sanctuary_crosier',
    name: 'Sanctuary Crosier',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Ornate cathedral crosier humming with radiant wards that empower holy domains and shields.',
    iconId: 'sanctuary_crosier',
    dropVisual: 'bag-rare',
    stats: { atk: 31, def: 10, maxMp: 80, maxHp: 45 },
  },
  nightstalker_twinblade: {
    id: 'nightstalker_twinblade',
    name: 'Nightstalker Twinblade',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Paired twilight-forged rogue blades balanced for phantom executions and lethal venom flurries.',
    iconId: 'nightstalker_twinblade',
    dropVisual: 'bag-rare',
    stats: { atk: 35, maxHp: 35, maxMp: 25 },
  },
  pusaka_emerald_karambit: {
    id: 'pusaka_emerald_karambit',
    name: 'Pusaka Emerald Karambit',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Gilded black-steel heirloom karambit set with a Nusantara emerald pulsing with Tenaga Dalam.',
    iconId: 'pusaka_emerald_karambit',
    dropVisual: 'bag-rare',
    stats: { atk: 34, def: 6, maxHp: 60 },
  },
  sunfire_holy_grimoire: {
    id: 'sunfire_holy_grimoire',
    name: 'Sunfire Holy Grimoire',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Royal sapphire-and-gold solar grimoire whose radiant hymns empower sanctuaries and shields.',
    iconId: 'sunfire_holy_grimoire',
    dropVisual: 'bag-rare',
    stats: { atk: 31, def: 10, maxMp: 85, maxHp: 45 },
  },
  venom_obsidian_claws: {
    id: 'venom_obsidian_claws',
    name: 'Venom Obsidian Claws',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Dark obsidian-plated gauntlet claws dripping with virulent emerald venom for devastating bursts.',
    iconId: 'venom_obsidian_claws',
    dropVisual: 'bag-rare',
    stats: { atk: 36, maxHp: 35, maxMp: 25 },
  },
  radiant_sanctuary_amulet: {
    id: 'radiant_sanctuary_amulet',
    name: 'Radiant Sanctuary Amulet',
    category: 'equipment',
    rarity: 'epic',
    slot: 'necklace',
    jobRequirement: 'any',
    stackable: false,
    description: 'Sunburst golden medallion forged in the High Sanctuary. Grants balanced protection and mana clarity.',
    iconId: 'radiant_sanctuary_amulet',
    dropVisual: 'bag-rare',
    stats: { atk: 12, def: 10, maxHp: 70, maxMp: 55 },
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
  nusantara_sovereign_keris: {
    id: 'nusantara_sovereign_keris',
    name: 'Nusantara Sovereign Keris',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Mythic royal Nusantara keris-karambit forged from meteoric iron. Resonates with supreme Tenaga Dalam.',
    iconId: 'nusantara_sovereign_keris',
    dropVisual: 'bag-rare',
    stats: { atk: 43, def: 10, maxHp: 100 },
  },
  seraphim_relic_staff: {
    id: 'seraphim_relic_staff',
    name: 'Seraphim Relic Staff',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Celestial relic staff blessed by six-winged seraphim, radiating unbreakable sanctuaries and divine light.',
    iconId: 'seraphim_relic_staff',
    dropVisual: 'bag-rare',
    stats: { atk: 40, def: 14, maxMp: 120, maxHp: 75 },
  },
  eclipse_phantom_dagger: {
    id: 'eclipse_phantom_dagger',
    name: 'Eclipse Phantom Dagger',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Mythic moon-eclipsed shadow blade that severs fate in a single unseen critical flash.',
    iconId: 'eclipse_phantom_dagger',
    dropVisual: 'bag-rare',
    stats: { atk: 46, maxHp: 60, maxMp: 40 },
  },
  nusantara_sovereign_karambit: {
    id: 'nusantara_sovereign_karambit',
    name: 'Nusantara Sovereign Karambit',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'silat',
    roleRestriction: 'silat',
    stackable: false,
    description: 'Mythic radiant gold karambit of the ancient archipelago sovereigns, blazing with pure Tenaga Dalam.',
    iconId: 'nusantara_sovereign_karambit',
    dropVisual: 'bag-rare',
    stats: { atk: 44, def: 10, maxHp: 105 },
  },
  seraphim_winged_codex: {
    id: 'seraphim_winged_codex',
    name: 'Seraphim Winged Codex',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'support',
    roleRestriction: 'support',
    stackable: false,
    description: 'Celestial winged scripture radiating immortal light that sanctifies allies and smites darkness.',
    iconId: 'seraphim_winged_codex',
    dropVisual: 'bag-rare',
    stats: { atk: 41, def: 14, maxMp: 125, maxHp: 75 },
  },
  eclipse_phantom_claws: {
    id: 'eclipse_phantom_claws',
    name: 'Eclipse Phantom Claws',
    category: 'equipment',
    rarity: 'legend',
    slot: 'weapon',
    jobRequirement: 'assassin',
    roleRestriction: 'assassin',
    stackable: false,
    description: 'Mythic spiked shadow claws wreathed in crimson eclipse mist, tearing through foes in a phantom blink.',
    iconId: 'eclipse_phantom_claws',
    dropVisual: 'bag-rare',
    stats: { atk: 46, maxHp: 60, maxMp: 40 },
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
    name: 'Bone Fang',
    category: 'material',
    rarity: 'common',
    stackable: true,
    description: 'Jagged bone fang taken from fallen goblin raiders. Used by Blacksmith Doran for mid-tier gear forging.',
    iconId: 'beast_fang',
    dropVisual: 'bag-common',
  },
  mana_herb: {
    id: 'mana_herb',
    name: 'Glowing Blue Herb',
    category: 'material',
    rarity: 'uncommon',
    stackable: true,
    description: 'Luminous azure sanctuary herb pulsing with aether. Essential for high-tier (+7 to +10) gear enhancement.',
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

  // === OBSIDIAN CALDERA (LV. 41–50) ENDGAME VOLCANIC GEAR ===
  obsidian_greatsword: {
    id: 'obsidian_greatsword',
    name: 'Obsidian Greatsword',
    category: 'equipment',
    rarity: 'rare',
    slot: 'weapon',
    jobRequirement: 'warrior',
    stackable: false,
    description: 'Forged from volcanic glass cooled in magma fissures. Cuts cleanly through heavy stone.',
    iconId: 'knight_greatsword',
    dropVisual: 'bag-rare',
    stats: { atk: 64, maxHp: 140 },
  },
  ignis_caldera_blade: {
    id: 'ignis_caldera_blade',
    name: 'Ignis Caldera Blade',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'any',
    stackable: false,
    description: 'A searing obsidian blade veined with living caldera fire, prized by endgame slayers.',
    iconId: 'aetheria_sovereign_blade',
    dropVisual: 'bag-rare',
    stats: { atk: 92, def: 18, maxHp: 240 },
  },
  caldera_inferno_staff: {
    id: 'caldera_inferno_staff',
    name: 'Caldera Inferno Staff',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'mage',
    stackable: false,
    description: 'Crowned with an ever-burning cinder crystal that amplifies volcanic arcane devastation.',
    iconId: 'dragonfire_staff',
    dropVisual: 'bag-rare',
    stats: { atk: 96, maxMp: 160, maxHp: 120 },
  },
  ash_stalker_longbow: {
    id: 'ash_stalker_longbow',
    name: 'Ash Stalker Longbow',
    category: 'equipment',
    rarity: 'epic',
    slot: 'weapon',
    jobRequirement: 'archer',
    stackable: false,
    description: 'Carved from charred bone and obsidian sinew. Fires blistering ember-tipped shafts.',
    iconId: 'windrunner_bow',
    dropVisual: 'bag-rare',
    stats: { atk: 90, maxHp: 180 },
  },
  obsidian_plate_mail: {
    id: 'obsidian_plate_mail',
    name: 'Obsidian Plate Mail',
    category: 'equipment',
    rarity: 'epic',
    slot: 'armor',
    jobRequirement: 'any',
    stackable: false,
    description: 'Layered dark basalt plates tempered by caldera heat. Grants formidable resilience.',
    iconId: 'orc_horn_plate',
    dropVisual: 'bag-rare',
    stats: { def: 64, maxHp: 380 },
  },
  magma_core_ring: {
    id: 'magma_core_ring',
    name: 'Magma Core Ring',
    category: 'equipment',
    rarity: 'epic',
    slot: 'ring',
    jobRequirement: 'any',
    stackable: false,
    description: 'An obsidian signet enclosing a pulsing drop of molten core fire.',
    iconId: 'ruby_ring',
    dropVisual: 'bag-rare',
    stats: { atk: 46, def: 34, maxHp: 240 },
  },
  ignis_overlord_crown: {
    id: 'ignis_overlord_crown',
    name: "Ignis Overlord's Signet",
    category: 'equipment',
    rarity: 'legend',
    slot: 'necklace',
    jobRequirement: 'any',
    stackable: false,
    description: 'Claimed from the Ignis Overlord of Obsidian Caldera. Radiates supreme volcanic sovereignty.',
    iconId: 'heart_of_aetheria',
    dropVisual: 'bag-rare',
    stats: { atk: 78, def: 58, maxHp: 460, maxMp: 140 },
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

export function formatItemStatSummary(item: ItemDefinition, enhanceLevel = 0): string {
  if (item.category === 'consumable') {
    const parts: string[] = [];
    if (item.healHp) parts.push(`Restores ${item.healHp} HP`);
    if (item.healMp) parts.push(`Restores ${item.healMp} MP`);
    return parts.join(' · ');
  }
  const s = getEffectiveItemStats(item, enhanceLevel);
  if (!s) return '';
  const parts: string[] = [];
  if (s.atk) parts.push(`+${s.atk} ATK`);
  if (s.def) parts.push(`+${s.def} DEF`);
  if (s.maxHp) parts.push(`+${s.maxHp} HP`);
  if (s.maxMp) parts.push(`+${s.maxMp} MP`);
  return parts.join(' · ');
}

// ============================================================================
// GEAR ENHANCEMENT (+1 TO +10) & MERCHANT ECONOMY HELPERS
// ============================================================================

export const MAX_ENHANCE_LEVEL = 10;

/** Success rates for enhancing from +0->+1 (index 0) up to +9->+10 (index 9) */
export const ENHANCE_SUCCESS_RATES: readonly number[] = [
  1.0, // +1
  1.0, // +2
  1.0, // +3
  0.8, // +4
  0.7, // +5
  0.6, // +6
  0.5, // +7
  0.4, // +8
  0.3, // +9
  0.25, // +10
];

export interface EnhanceMaterialCost {
  itemId: string;
  quantity: number;
}

export interface EnhanceRequirement {
  targetLevel: number;
  goldCost: number;
  materials: EnhanceMaterialCost[];
  successRate: number;
}

export function clampEnhanceLevel(level: unknown): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(MAX_ENHANCE_LEVEL, Math.floor(level)));
}

/**
 * Computes effective equipment stats at a given enhancement level (+0 to +10).
 * Each +1 scales ATK and DEF by +12% + 2 flat, and scales HP/MP bonuses by +8%.
 */
export function getEffectiveItemStats(item: ItemDefinition, enhanceLevel = 0): StatBonus {
  const base = item.stats;
  if (!base) return {};
  const lvl = clampEnhanceLevel(enhanceLevel);
  if (lvl === 0) {
    return {
      ...(base.atk ? { atk: base.atk } : {}),
      ...(base.def ? { def: base.def } : {}),
      ...(base.maxHp ? { maxHp: base.maxHp } : {}),
      ...(base.maxMp ? { maxMp: base.maxMp } : {}),
    };
  }
  const out: StatBonus = {};
  if (base.atk && base.atk > 0) {
    out.atk = base.atk + Math.round(base.atk * 0.12 * lvl) + lvl * 2;
  }
  if (base.def && base.def > 0) {
    out.def = base.def + Math.round(base.def * 0.12 * lvl) + lvl * 2;
  }
  if (base.maxHp && base.maxHp > 0) {
    out.maxHp = base.maxHp + Math.round(base.maxHp * 0.08 * lvl);
  }
  if (base.maxMp && base.maxMp > 0) {
    out.maxMp = base.maxMp + Math.round(base.maxMp * 0.08 * lvl);
  }
  return out;
}

export function getEnhanceRequirement(currentLevel: number): EnhanceRequirement | null {
  const lvl = clampEnhanceLevel(currentLevel);
  if (lvl >= MAX_ENHANCE_LEVEL) return null;
  const targetLevel = lvl + 1;
  const successRate = ENHANCE_SUCCESS_RATES[lvl] ?? 0.25;

  const goldTable = [80, 140, 220, 320, 440, 580, 750, 950, 1200, 1500];
  const goldCost = goldTable[lvl] ?? 1500;

  const materials: EnhanceMaterialCost[] = [];
  if (targetLevel <= 3) {
    materials.push({ itemId: 'iron_ingot', quantity: targetLevel });
  } else if (targetLevel <= 6) {
    materials.push({ itemId: 'iron_ingot', quantity: targetLevel - 1 });
    materials.push({ itemId: 'beast_fang', quantity: targetLevel - 3 });
  } else {
    materials.push({ itemId: 'iron_ingot', quantity: targetLevel - 2 });
    materials.push({ itemId: 'mana_herb', quantity: targetLevel - 5 });
  }

  return {
    targetLevel,
    goldCost,
    materials,
    successRate,
  };
}

export function formatEnhancedName(name: string, enhanceLevel = 0): string {
  const lvl = clampEnhanceLevel(enhanceLevel);
  return lvl > 0 ? `${name} +${lvl}` : name;
}

const FIXED_BUY_PRICES: Record<string, number> = {
  health_potion: 35,
  mana_potion: 35,
  greater_health_potion: 95,
  greater_mana_potion: 95,
  iron_ingot: 60,
  beast_fang: 55,
  mana_herb: 85,
  orc_horn: 260,
  iron_key: 120,
  gold_key: 320,
};

const RARITY_BASE_PRICE: Record<ItemRarity, number> = {
  common: 85,
  uncommon: 210,
  rare: 460,
  epic: 920,
  legend: 1850,
};

export function getItemBuyPrice(item: ItemDefinition): number {
  if (FIXED_BUY_PRICES[item.id] !== undefined) {
    return FIXED_BUY_PRICES[item.id];
  }
  const base = RARITY_BASE_PRICE[item.rarity] ?? 100;
  const s = item.stats;
  if (!s) return base;
  const statValue = (s.atk ?? 0) * 5 + (s.def ?? 0) * 5 + (s.maxHp ?? 0) * 0.4 + (s.maxMp ?? 0) * 0.5;
  return Math.max(40, Math.round((base + statValue) / 5) * 5);
}

/**
 * Merchant sell price: ~45% of base value, scaling up with rarity & +enhanceLevel (+15% per level).
 */
export function getItemSellPrice(item: ItemDefinition, enhanceLevel = 0): number {
  const buy = getItemBuyPrice(item);
  const lvl = clampEnhanceLevel(enhanceLevel);
  const rarityMult =
    item.rarity === 'legend'
      ? 0.5
      : item.rarity === 'epic'
        ? 0.48
        : item.rarity === 'rare'
          ? 0.46
          : 0.44;
  const enhMult = 1 + lvl * 0.15;
  return Math.max(5, Math.round(buy * rarityMult * enhMult));
}

/** Curated Merchant Elara inventory: consumables, crafting mats, and Common/Uncommon/Rare gear for all 6 jobs */
export const MERCHANT_STOCK_IDS: readonly string[] = [
  // Consumables
  'health_potion',
  'greater_health_potion',
  'mana_potion',
  'greater_mana_potion',
  // Crafting Material
  'iron_ingot',
  // Common Starter Weapons (all 6 jobs)
  'rusty_sword',
  'apprentice_staff',
  'wooden_bow',
  'pendekar_wraps',
  'acolyte_prayer_book',
  'iron_knuckle_claws',
  // Common Universal Gear
  'leather_armor',
  'leather_boots',
  'bronze_ring',
  // Uncommon Weapons & Armor
  'iron_sword',
  'iron_karambit',
  'silver_scepter',
  'venom_dirk',
  'parrying_dagger',
  'steel_plate',
  'fang_amulet',
  // Rare Weapons (all 6 jobs)
  'knight_greatsword',
  'arcane_crystal_staff',
  'hunter_longbow',
  'crimson_steel_karambit',
  'sacred_silver_tome',
  'serrated_assassin_claws',
  // Rare Armors & Accessories
  'pendekar_silat_tunic',
  'cleric_holy_vestment',
  'rogue_shadow_cloak',
  'lion_shield',
  'winged_greaves',
];
