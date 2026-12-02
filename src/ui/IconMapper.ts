export type IconSheetName = 'items' | 'equip' | 'equip2' | 'skills' | 'skills2';

export interface SpriteIconSpec {
  sheet: IconSheetName;
  /** 0..3 row index in the 4x4 grid */
  row: number;
  /** 0..3 column index in the 4x4 grid */
  col: number;
  /** Optional CSS filter for styled variants */
  filter?: string;
}

export const ICON_SHEET_URLS: Record<IconSheetName, string> = {
  items: '/icons/items.png',
  equip: '/icons/equip.png',
  equip2: '/icons/equip-2.png',
  skills: '/icons/skills.png',
  skills2: '/icons/skills-2.png',
};

/**
 * Preloads all 4×4 pixel-art icon sheets (`items.png`, `equip.png`, `equip-2.png`,
 * `skills.png`, `skills-2.png`) into the browser image cache during startup so PC Hotbar,
 * Mobile Touch Controls, Inventory, Equipment, Skills Modal, and Character Select render
 * crisp icons immediately without pop-in.
 */
export async function preloadIconSheets(): Promise<void> {
  if (typeof Image === 'undefined') return;
  const urls = Object.values(ICON_SHEET_URLS);
  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
        }),
    ),
  );
}

/**
 * Exact 4x4 grid coordinates for every Item, Equipment, Skill, Class, and HUD icon.
 * Each PNG sheet in `public/icons/` is tightly packed as a 4x4 atlas (`background-size: 400% 400%`).
 */
export const ICON_MAP: Record<string, SpriteIconSpec> = {
  // === ITEMS (public/icons/items.png) ===
  health_potion: { sheet: 'items', row: 0, col: 0 },
  greater_health_potion: { sheet: 'items', row: 0, col: 1 },
  mana_potion: { sheet: 'items', row: 0, col: 2 },
  greater_mana_potion: { sheet: 'items', row: 0, col: 3 },
  gold: { sheet: 'items', row: 1, col: 0 },
  bag: { sheet: 'items', row: 1, col: 1 },
  orc_horn: { sheet: 'items', row: 1, col: 2 },
  arcane_elixir: { sheet: 'items', row: 1, col: 3 },
  iron_ingot: { sheet: 'items', row: 2, col: 0 },
  beast_fang: { sheet: 'items', row: 2, col: 1 },
  quest_scroll: { sheet: 'items', row: 2, col: 2 },
  mana_herb: { sheet: 'items', row: 2, col: 3 },
  iron_key: { sheet: 'items', row: 3, col: 0 },
  gold_key: { sheet: 'items', row: 3, col: 1 },
  bronze_ring: { sheet: 'items', row: 3, col: 2 },
  fang_amulet: { sheet: 'items', row: 3, col: 3 },

  // === CORE EQUIPMENT (public/icons/equip.png) ===
  rusty_sword: { sheet: 'equip', row: 0, col: 0 },
  iron_sword: { sheet: 'equip', row: 0, col: 1 },
  knight_greatsword: { sheet: 'equip', row: 0, col: 2 },
  apprentice_staff: { sheet: 'equip', row: 0, col: 3 },
  arcane_crystal_staff: { sheet: 'equip', row: 1, col: 0 },
  wooden_bow: { sheet: 'equip', row: 1, col: 1 },
  hunter_longbow: { sheet: 'equip', row: 1, col: 2 },
  dagger: { sheet: 'equip', row: 1, col: 3 },
  leather_armor: { sheet: 'equip', row: 2, col: 0 },
  steel_plate: { sheet: 'equip', row: 2, col: 1 },
  orc_horn_plate: { sheet: 'equip', row: 2, col: 2 },
  lion_shield: { sheet: 'equip', row: 2, col: 3 },
  leather_boots: { sheet: 'equip', row: 3, col: 0 },
  winged_greaves: { sheet: 'equip', row: 3, col: 1 },
  ruby_ring: { sheet: 'equip', row: 3, col: 2 },
  emerald_amulet: { sheet: 'equip', row: 3, col: 3 },

  // === EXPANSION EQUIPMENT (public/icons/equip-2.png — transparent 4x4 borderless atlas) ===
  // Row 0 — Karambit (Silat / Pendekar Weapons)
  iron_karambit: { sheet: 'equip2', row: 0, col: 0 },
  crimson_steel_karambit: { sheet: 'equip2', row: 0, col: 1 },
  pusaka_emerald_karambit: { sheet: 'equip2', row: 0, col: 2 },
  nusantara_sovereign_karambit: { sheet: 'equip2', row: 0, col: 3 },
  // Row 1 — Holy Book (Support / Cleric Weapons)
  acolyte_prayer_book: { sheet: 'equip2', row: 1, col: 0 },
  sacred_silver_tome: { sheet: 'equip2', row: 1, col: 1 },
  sunfire_holy_grimoire: { sheet: 'equip2', row: 1, col: 2 },
  seraphim_winged_codex: { sheet: 'equip2', row: 1, col: 3 },
  // Row 2 — Claws / Cakar (Assassin / Rogue Weapons)
  iron_knuckle_claws: { sheet: 'equip2', row: 2, col: 0 },
  serrated_assassin_claws: { sheet: 'equip2', row: 2, col: 1 },
  venom_obsidian_claws: { sheet: 'equip2', row: 2, col: 2 },
  eclipse_phantom_claws: { sheet: 'equip2', row: 2, col: 3 },
  // Row 3 — Class Armors & Accessory
  pendekar_silat_tunic: { sheet: 'equip2', row: 3, col: 0 },
  cleric_holy_vestment: { sheet: 'equip2', row: 3, col: 1 },
  rogue_shadow_cloak: { sheet: 'equip2', row: 3, col: 2 },
  radiant_sanctuary_amulet: { sheet: 'equip2', row: 3, col: 3 },

  // Backward-compatible legacy equipment icon aliases mapped cleanly onto equip-2.png
  pendekar_wraps: { sheet: 'equip2', row: 0, col: 0 },
  golok_pusaka: { sheet: 'equip2', row: 0, col: 1 },
  tiger_fang_claws: { sheet: 'equip2', row: 0, col: 2 },
  nusantara_sovereign_keris: { sheet: 'equip2', row: 0, col: 3 },
  acolyte_mace: { sheet: 'equip2', row: 1, col: 0 },
  silver_scepter: { sheet: 'equip2', row: 1, col: 0 },
  radiant_staff: { sheet: 'equip2', row: 1, col: 1 },
  sanctuary_crosier: { sheet: 'equip2', row: 1, col: 2 },
  seraphim_relic_staff: { sheet: 'equip2', row: 1, col: 3 },
  steel_dagger: { sheet: 'equip', row: 1, col: 3 },
  venom_dirk: { sheet: 'equip2', row: 2, col: 0 },
  shadowfang_blade: { sheet: 'equip2', row: 2, col: 1 },
  nightstalker_twinblade: { sheet: 'equip2', row: 2, col: 2 },
  eclipse_phantom_dagger: { sheet: 'equip2', row: 2, col: 3 },

  // === CORE CLASS SKILLS (public/icons/skills.png) ===
  // Row 0 — Warrior: (0,0) Shield Bash | (0,1) Whirlwind Slash | (0,2) Blade Storm | (0,3) Iron Will
  shield_bash: { sheet: 'skills', row: 0, col: 0 },
  whirlwind_slash: { sheet: 'skills', row: 0, col: 1 },
  blade_storm: { sheet: 'skills', row: 0, col: 2 },
  iron_will: { sheet: 'skills', row: 0, col: 3 },
  // Row 1 — Mage: (1,0) Fireball | (1,1) Frost Nova | (1,2) Meteor Strike | (1,3) Arcane Focus
  fireball: { sheet: 'skills', row: 1, col: 0 },
  frost_nova: { sheet: 'skills', row: 1, col: 1 },
  meteor_strike: { sheet: 'skills', row: 1, col: 2 },
  arcane_focus: { sheet: 'skills', row: 1, col: 3 },
  // Row 2 — Archer: (2,0) Piercing Shot | (2,1) Rain of Arrows | (2,2) Eagle Eye | (2,3) Swift Reflexes
  piercing_shot: { sheet: 'skills', row: 2, col: 0 },
  rain_of_arrows: { sheet: 'skills', row: 2, col: 1 },
  eagle_eye: { sheet: 'skills', row: 2, col: 2 },
  swift_reflexes: { sheet: 'skills', row: 2, col: 3 },
  // Row 3 — Shared Utility & Core Passives: (3,0) Dash (all 6 jobs) | (3,1) War Cry / Adrenaline | (3,2) Lifesteal / Focus | (3,3) Vitality Heart
  dash: { sheet: 'skills', row: 3, col: 0 },
  war_cry: { sheet: 'skills', row: 3, col: 1 },
  adrenaline_rush: { sheet: 'skills', row: 3, col: 1 },
  lifesteal_blade: { sheet: 'skills', row: 3, col: 2 },
  eagle_eye_focus: { sheet: 'skills', row: 3, col: 2 },
  vitality_heart: { sheet: 'skills', row: 3, col: 3 },
  mana_flow: { sheet: 'items', row: 2, col: 3 },

  // === EXPANSION CLASS SKILLS (public/icons/skills-2.png — dedicated 4x4 atlas, zero fallbacks) ===
  // Row 0 — Silat (Pendekar): (0,0) Jurus Harimau | (0,1) Tendangan Sapuan | (0,2) Pukulan Tenaga Dalam | (0,3) Kuda-Kuda Kokoh
  jurus_harimau: { sheet: 'skills2', row: 0, col: 0 },
  tendangan_sapuan: { sheet: 'skills2', row: 0, col: 1 },
  pukulan_tenaga_dalam: { sheet: 'skills2', row: 0, col: 2 },
  kuda_kuda_kokoh: { sheet: 'skills2', row: 0, col: 3 },
  // Row 1 — Support (Cleric): (1,0) Holy Smite | (1,1) Sacred Heal | (1,2) Divine Sanctuary | (1,3) Blessing of Light
  holy_smite: { sheet: 'skills2', row: 1, col: 0 },
  sacred_heal: { sheet: 'skills2', row: 1, col: 1 },
  divine_sanctuary: { sheet: 'skills2', row: 1, col: 2 },
  blessing_of_light: { sheet: 'skills2', row: 1, col: 3 },
  // Row 2 — Assassin (Rogue): (2,0) Shadow Step | (2,1) Venom Fan | (2,2) Phantom Execution | (2,3) Lethal Precision
  shadow_step: { sheet: 'skills2', row: 2, col: 0 },
  venom_fan: { sheet: 'skills2', row: 2, col: 1 },
  phantom_execution: { sheet: 'skills2', row: 2, col: 2 },
  lethal_precision: { sheet: 'skills2', row: 2, col: 3 },
  // Row 3 — Secondary Passives & Crest: (3,0) Langkah Kilat | (3,1) Guardian Grace | (3,2) Shadow Agility | (3,3) Utility Crest
  langkah_kilat: { sheet: 'skills2', row: 3, col: 0 },
  guardian_grace: { sheet: 'skills2', row: 3, col: 1 },
  shadow_agility: { sheet: 'skills2', row: 3, col: 2 },
  utility_crest: { sheet: 'skills2', row: 3, col: 3 },

  // === UTILITY / HUD / BASIC ATTACKS ===
  basic_warrior: { sheet: 'equip', row: 0, col: 1 },
  basic_mage: { sheet: 'equip', row: 1, col: 0 },
  basic_archer: { sheet: 'equip', row: 1, col: 2 },
  basic_silat: { sheet: 'equip2', row: 0, col: 0 },
  basic_support: { sheet: 'equip2', row: 1, col: 0 },
  basic_assassin: { sheet: 'equip2', row: 2, col: 0 },
  class_warrior: { sheet: 'skills', row: 3, col: 1 },
  class_mage: { sheet: 'skills', row: 1, col: 3 },
  class_archer: { sheet: 'equip', row: 1, col: 2 },
  class_silat: { sheet: 'skills2', row: 0, col: 0 },
  class_support: { sheet: 'skills2', row: 1, col: 2 },
  class_assassin: { sheet: 'skills2', row: 2, col: 2 },
  slot_weapon_empty: { sheet: 'equip', row: 0, col: 1 },
  slot_offhand_empty: { sheet: 'equip', row: 2, col: 3 },
  slot_armor_empty: { sheet: 'equip', row: 2, col: 1 },
  slot_boots_empty: { sheet: 'equip', row: 3, col: 0 },
  slot_ring_empty: { sheet: 'equip', row: 3, col: 2 },
  slot_necklace_empty: { sheet: 'equip', row: 3, col: 3 },
};

export function getIconSpec(iconId: string): SpriteIconSpec {
  return ICON_MAP[iconId] ?? { sheet: 'items', row: 1, col: 1 };
}

/**
 * Returns inline CSS style declarations mapping a 4x4 sprite cell cleanly via background-position.
 * With `background-size: 400% 400%`, columns 0..3 map to `0%, 33.3333%, 66.6667%, 100%`.
 */
export function getIconBackgroundStyle(iconId: string): string {
  const spec = getIconSpec(iconId);
  const url = ICON_SHEET_URLS[spec.sheet];
  const posX = (spec.col / 3) * 100;
  const posY = (spec.row / 3) * 100;
  const filterDecl = spec.filter ? `filter:${spec.filter};` : '';
  return `background-color:transparent;background-image:url('${url}');background-size:400% 400%;background-position:${posX.toFixed(4)}% ${posY.toFixed(4)}%;image-rendering:pixelated;${filterDecl}`;
}

/** Apply a mapped 4x4 pixel-art sprite icon directly onto an existing DOM element */
export function applyIconToElement(el: HTMLElement, iconId: string): void {
  const spec = getIconSpec(iconId);
  el.style.backgroundColor = 'transparent';
  el.style.backgroundImage = `url('${ICON_SHEET_URLS[spec.sheet]}')`;
  el.style.backgroundSize = '400% 400%';
  el.style.backgroundPosition = `${((spec.col / 3) * 100).toFixed(4)}% ${((spec.row / 3) * 100).toFixed(4)}%`;
  el.style.imageRendering = 'pixelated';
  el.style.filter = spec.filter ?? '';
}

/** Render a self-contained crisp pixel-art icon `<span>` HTML string */
export function renderIconHtml(iconId: string, extraClass = ''): string {
  const cls = extraClass ? `pixel-icon ${extraClass}` : 'pixel-icon';
  return `<span class="${cls}" style="${getIconBackgroundStyle(iconId)}" aria-hidden="true"></span>`;
}
