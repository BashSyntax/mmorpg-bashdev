export type IconSheetName = 'items' | 'equip' | 'skills';

export interface SpriteIconSpec {
  sheet: IconSheetName;
  /** 0..3 row index in the 4x4 grid */
  row: number;
  /** 0..3 column index in the 4x4 grid */
  col: number;
}

const SHEET_URLS: Record<IconSheetName, string> = {
  items: '/icons/items.png',
  equip: '/icons/equip.png',
  skills: '/icons/skills.png',
};

/**
 * Exact 4x4 grid coordinates for every Item, Equipment, Skill, Class, and HUD icon.
 * Each PNG sheet in `public/icons/` is tightly packed as a 512x512 (4x4 @ 128x128) atlas.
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

  // === EQUIPMENT (public/icons/equip.png) ===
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

  // === CLASS SKILLS (public/icons/skills.png) ===
  // Warrior
  shield_bash: { sheet: 'skills', row: 0, col: 0 },
  whirlwind_slash: { sheet: 'skills', row: 0, col: 1 },
  blade_storm: { sheet: 'skills', row: 0, col: 2 },
  iron_will: { sheet: 'skills', row: 0, col: 3 },
  adrenaline_rush: { sheet: 'skills', row: 3, col: 3 },
  // Mage
  fireball: { sheet: 'skills', row: 1, col: 0 },
  frost_nova: { sheet: 'skills', row: 1, col: 1 },
  meteor_strike: { sheet: 'skills', row: 1, col: 2 },
  arcane_focus: { sheet: 'skills', row: 1, col: 3 },
  mana_flow: { sheet: 'items', row: 2, col: 3 },
  // Archer
  piercing_shot: { sheet: 'skills', row: 2, col: 0 },
  rain_of_arrows: { sheet: 'skills', row: 2, col: 1 },
  eagle_eye: { sheet: 'skills', row: 2, col: 2 },
  swift_reflexes: { sheet: 'skills', row: 2, col: 3 },
  eagle_eye_focus: { sheet: 'skills', row: 3, col: 2 },

  // === UTILITY / HUD / BASIC ATTACKS ===
  dash: { sheet: 'skills', row: 3, col: 0 },
  basic_warrior: { sheet: 'equip', row: 0, col: 1 },
  basic_mage: { sheet: 'equip', row: 1, col: 0 },
  basic_archer: { sheet: 'equip', row: 1, col: 2 },
  class_warrior: { sheet: 'skills', row: 3, col: 1 },
  class_mage: { sheet: 'skills', row: 1, col: 3 },
  class_archer: { sheet: 'equip', row: 1, col: 2 },
  slot_weapon_empty: { sheet: 'equip', row: 0, col: 1 },
  slot_armor_empty: { sheet: 'equip', row: 2, col: 1 },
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
  const url = SHEET_URLS[spec.sheet];
  const posX = (spec.col / 3) * 100;
  const posY = (spec.row / 3) * 100;
  return `background-color:transparent;background-image:url('${url}');background-size:400% 400%;background-position:${posX.toFixed(4)}% ${posY.toFixed(4)}%;`;
}

/** Apply a mapped 4x4 pixel-art sprite icon directly onto an existing DOM element */
export function applyIconToElement(el: HTMLElement, iconId: string): void {
  const spec = getIconSpec(iconId);
  el.style.backgroundColor = 'transparent';
  el.style.backgroundImage = `url('${SHEET_URLS[spec.sheet]}')`;
  el.style.backgroundSize = '400% 400%';
  el.style.backgroundPosition = `${((spec.col / 3) * 100).toFixed(4)}% ${((spec.row / 3) * 100).toFixed(4)}%`;
}

/** Render a self-contained crisp pixel-art icon `<span>` HTML string */
export function renderIconHtml(iconId: string, extraClass = ''): string {
  const cls = extraClass ? `pixel-icon ${extraClass}` : 'pixel-icon';
  return `<span class="${cls}" style="${getIconBackgroundStyle(iconId)}" aria-hidden="true"></span>`;
}
