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

export interface StandaloneIconSpec {
  /** Custom standalone icon URL or inline SVG data URI (rendered at 100% 100%, centered) */
  fallbackUrl: string;
  /** Optional external PNG override URLs checked at startup; first valid image takes priority */
  overrideUrls?: readonly string[];
  /** Optional CSS filter for styled variants */
  filter?: string;
}

export type IconSpec = SpriteIconSpec | StandaloneIconSpec;

function isStandaloneIcon(spec: IconSpec): spec is StandaloneIconSpec {
  return 'fallbackUrl' in spec;
}

/**
 * Crisp pixel-styled Cyclone Shot icon (matching the bronze-framed 16-bit JRPG skill atlas):
 * glowing emerald-cyan swirling wind vortex pierced through the center by a sleek silver arrow.
 */
const CYCLONE_SHOT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" shape-rendering="crispEdges">
  <defs>
    <radialGradient id="bg" cx="50%" cy="46%" r="60%">
      <stop offset="0%" stop-color="#18646a"/>
      <stop offset="55%" stop-color="#103944"/>
      <stop offset="100%" stop-color="#0b1f2a"/>
    </radialGradient>
    <radialGradient id="glow" cx="50%" cy="46%" r="44%">
      <stop offset="0%" stop-color="#52ffda" stop-opacity="0.54"/>
      <stop offset="58%" stop-color="#16c2a2" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#103944" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Ornate Pixel-Art Bronze Frame (matching skills.png atlas cells) -->
  <rect x="0" y="0" width="64" height="64" fill="#18151a"/>
  <rect x="1" y="1" width="62" height="62" fill="#8f8065"/>
  <rect x="1" y="1" width="62" height="2" fill="#cfc2a3"/>
  <rect x="1" y="1" width="2" height="62" fill="#cfc2a3"/>
  <rect x="1" y="61" width="62" height="2" fill="#4f4536"/>
  <rect x="61" y="1" width="2" height="62" fill="#4f4536"/>
  <rect x="3" y="3" width="58" height="58" fill="#1b181e"/>
  <rect x="4" y="4" width="56" height="56" fill="url(#bg)"/>
  <rect x="4" y="4" width="56" height="56" fill="url(#glow)"/>

  <!-- Corner Brackets with Rivets (matching skills.png) -->
  <rect x="2" y="2" width="10" height="4" fill="#a89879"/>
  <rect x="2" y="2" width="4" height="10" fill="#a89879"/>
  <rect x="3" y="3" width="2" height="2" fill="#2e2822"/>
  <rect x="52" y="2" width="10" height="4" fill="#a89879"/>
  <rect x="58" y="2" width="4" height="10" fill="#a89879"/>
  <rect x="59" y="3" width="2" height="2" fill="#2e2822"/>
  <rect x="2" y="58" width="10" height="4" fill="#7d6e55"/>
  <rect x="2" y="52" width="4" height="10" fill="#7d6e55"/>
  <rect x="3" y="59" width="2" height="2" fill="#2e2822"/>
  <rect x="52" y="58" width="10" height="4" fill="#7d6e55"/>
  <rect x="58" y="52" width="4" height="10" fill="#7d6e55"/>
  <rect x="59" y="59" width="2" height="2" fill="#2e2822"/>

  <!-- Back Layer: Swirling Emerald-Cyan Cyclone Vortex -->
  <g shape-rendering="geometricPrecision" fill="none" stroke-linecap="round">
    <!-- Top wide gale rim -->
    <path d="M11 21 C15 9, 49 9, 53 20 C56 28, 45 34, 32 34" stroke="#0c7870" stroke-width="5.8" opacity="0.88"/>
    <path d="M12 20 C17 10, 47 10, 52 19" stroke="#28e4bc" stroke-width="3.4"/>
    <path d="M16 17 C22 11, 42 11, 48 17" stroke="#b5fff2" stroke-width="1.9"/>

    <!-- Mid-upper vortex coil (behind arrow) -->
    <path d="M15 30 C14 22, 50 21, 49 29" stroke="#0d897f" stroke-width="5.2" opacity="0.92"/>
    <path d="M16 29 C18 23, 46 22, 48 28" stroke="#30f4ca" stroke-width="2.6"/>

    <!-- Mid-lower tapered funnel -->
    <path d="M20 39 C20 34, 44 34, 44 39 C44 44, 22 44, 22 39" stroke="#0c7a72" stroke-width="4.6"/>
    <path d="M21 39 C23 35, 41 35, 43 39" stroke="#42f7cf" stroke-width="2.3"/>

    <!-- Lower cyclone funnel & spinning base tip -->
    <path d="M24 46 C26 43, 39 43, 40 46 C40 49, 27 50, 26 47" stroke="#15ad92" stroke-width="3.6"/>
    <path d="M27 51.5 C29 49.5, 36 49.5, 37 51.5 C37 53.5, 30 54.5, 29 52.5" stroke="#5effde" stroke-width="2.3"/>
    <path d="M30 55.5 C31.5 54.8, 34 54.8, 34.5 55.8" stroke="#d0fff7" stroke-width="1.8"/>
  </g>

  <!-- Sleek Silver Arrow Piercing Diagonally Through the Vortex Center -->
  <g shape-rendering="geometricPrecision">
    <!-- Feathered fletching at tail (bottom-left, cleanly inside frame) -->
    <polygon points="10,43 19,43 16.5,48.5 22,48.5 22,54 12.5,54 15,48.5" fill="#0b141a"/>
    <polygon points="11.5,44.2 17.8,44.2 16,47.8 12.8,47.8" fill="#8ef2df"/>
    <polygon points="11.5,44.2 16.2,44.2 15.2,46.2 12.3,46.2" fill="#e8fffb"/>
    <polygon points="16.2,49.4 20.8,49.4 20.8,52.8 14,52.8" fill="#5ecbb8"/>
    <polygon points="17.2,49.4 20.8,49.4 20.8,51.1 15.5,51.1" fill="#c2fff3"/>

    <!-- Arrow shaft outline & gleaming silver core -->
    <line x1="14.5" y1="48.5" x2="47.5" y2="15.5" stroke="#0b141a" stroke-width="6.2" stroke-linecap="round"/>
    <line x1="15.5" y1="47.5" x2="46.5" y2="16.5" stroke="#9ab1c4" stroke-width="3.4" stroke-linecap="round"/>
    <line x1="15.5" y1="47" x2="46" y2="16.5" stroke="#f0f8ff" stroke-width="1.4" stroke-linecap="round"/>

    <!-- Broad razor silver arrowhead (top-right) -->
    <polygon points="54.5,9.5 38,13.5 43.2,20.8 50.5,26" fill="#0b141a"/>
    <polygon points="52.8,11.2 40.5,14.5 44.6,19.4" fill="#ffffff"/>
    <polygon points="52.8,11.2 44.6,19.4 49.4,23.5" fill="#99b1c4"/>
    <polygon points="50.8,13.2 44.6,19.4 46.8,20.8" fill="#dcf0ff"/>
  </g>

  <!-- Front Layer: Wind Vortex Ribbons Wrapping Over the Arrow Shaft -->
  <g shape-rendering="geometricPrecision" fill="none" stroke-linecap="round">
    <!-- Upper-front gale ribbon sweeping across the shaft -->
    <path d="M11 21 C12 29, 32 33.5, 50 27 C54 25.5, 55.5 22, 53 18.5" stroke="#09383c" stroke-width="5.2" opacity="0.72"/>
    <path d="M12 21 C14 28.5, 32 32.5, 49.5 26.2 C53 24.8, 54.5 22, 52.5 19.2" stroke="#18d4ae" stroke-width="3.2"/>
    <path d="M16.5 24.5 C24 29.5, 38.5 30, 49.5 25.5" stroke="#d0fff7" stroke-width="1.6"/>

    <!-- Mid-front tight cyclone band wrapping around arrow -->
    <path d="M18 32.5 C21 38.5, 38 39.5, 46 33.5" stroke="#0a4042" stroke-width="4.4" opacity="0.72"/>
    <path d="M19 32.5 C23 38, 37 38.5, 45 33.5" stroke="#3af7ce" stroke-width="2.5"/>
    <path d="M23 35 C29 37.5, 37 37, 43 34" stroke="#e6fffb" stroke-width="1.3"/>

    <!-- Lower-front wind ribbon -->
    <path d="M23 41.5 C27 45.5, 39 45.5, 42 41.5" stroke="#22e2b9" stroke-width="2.2"/>
    <path d="M26 43 C30 44.7, 36 44.5, 39.5 42.5" stroke="#c8fff5" stroke-width="1.1"/>
  </g>

  <!-- Crisp Pixel Wind Sparks & Swirling Gale Flecks -->
  <rect x="10" y="13" width="2" height="2" fill="#b5fff2"/>
  <rect x="52" y="34" width="2" height="2" fill="#4af7d0"/>
  <rect x="48" y="45" width="2" height="2" fill="#b5fff2"/>
  <rect x="13" y="36" width="2" height="2" fill="#52f5d2"/>
  <rect x="27" y="9" width="3" height="2" fill="#d0fff7"/>
  <rect x="39" y="51" width="2" height="2" fill="#32e0ba"/>
</svg>`;

const CYCLONE_SHOT_SVG_DATA_URI = `data:image/svg+xml,${encodeURIComponent(CYCLONE_SHOT_SVG).replace(/'/g, '%27')}`;

/** Resolved standalone PNG overrides discovered at startup (iconId -> verified image URL) */
const resolvedOverrideUrls = new Map<string, string>();

export const ICON_SHEET_URLS: Record<IconSheetName, string> = {
  items: '/icons/items.png',
  equip: '/icons/equip.png',
  equip2: '/icons/equip-2.png',
  skills: '/icons/skills.png',
  skills2: '/icons/skills-2.png',
};

/** Probe whether an optional external PNG override exists and decodes as an actual image */
async function probeImageUrl(url: string): Promise<boolean> {
  if (typeof Image === 'undefined') return false;
  if (typeof fetch === 'function') {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || !contentType.toLowerCase().startsWith('image/')) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

/**
 * Preloads all 4×4 pixel-art icon sheets (`items.png`, `equip.png`, `equip-2.png`,
 * `skills.png`, `skills-2.png`) and probes optional standalone PNG overrides (such as
 * `/icons/skills/cyclone-shot.png`) into the browser cache during startup so PC Hotbar,
 * Mobile Touch Controls, Inventory, Equipment, Skills Modal, and Character Select render
 * crisp icons immediately without pop-in.
 */
export async function preloadIconSheets(): Promise<void> {
  if (typeof Image === 'undefined') return;
  const sheetLoads = Object.values(ICON_SHEET_URLS).map(
    (url) =>
      new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = url;
      }),
  );

  const overrideChecks = Object.entries(ICON_MAP).map(async ([iconId, spec]) => {
    if (!isStandaloneIcon(spec) || !spec.overrideUrls?.length) return;
    for (const url of spec.overrideUrls) {
      if (await probeImageUrl(url)) {
        resolvedOverrideUrls.set(iconId, url);
        return;
      }
    }
  });

  await Promise.all([...sheetLoads, ...overrideChecks]);
}

/**
 * Exact 4x4 grid coordinates (or standalone custom icons) for every Item, Equipment, Skill, Class, and HUD icon.
 * Each PNG sheet in `public/icons/` is tightly packed as a 4x4 atlas (`background-size: 400% 400%`).
 */
export const ICON_MAP: Record<string, IconSpec> = {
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
  // Row 2 — Archer: (2,0) Piercing Shot | (2,1) Cyclone Shot (custom standalone icon w/ PNG override) | (2,2) Eagle Eye | (2,3) Swift Reflexes
  piercing_shot: { sheet: 'skills', row: 2, col: 0 },
  rain_of_arrows: {
    fallbackUrl: CYCLONE_SHOT_SVG_DATA_URI,
    overrideUrls: ['/icons/skills/cyclone-shot.png', '/icons/cyclone-shot.png'],
  },
  cyclone_shot: {
    fallbackUrl: CYCLONE_SHOT_SVG_DATA_URI,
    overrideUrls: ['/icons/skills/cyclone-shot.png', '/icons/cyclone-shot.png'],
  },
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

export function getIconSpec(iconId: string): IconSpec {
  return ICON_MAP[iconId] ?? { sheet: 'items', row: 1, col: 1 };
}

/** Resolve the effective URL for a standalone icon (verified PNG override if present, else crisp SVG fallback) */
function resolveStandaloneIconUrl(iconId: string, spec: StandaloneIconSpec): string {
  return resolvedOverrideUrls.get(iconId) ?? spec.fallbackUrl;
}

/**
 * Returns inline CSS style declarations mapping either a standalone icon (`100% 100%`)
 * or a 4x4 sprite cell cleanly via background-position (`400% 400%`).
 */
export function getIconBackgroundStyle(iconId: string): string {
  const spec = getIconSpec(iconId);
  const filterDecl = spec.filter ? `filter:${spec.filter};` : '';
  if (isStandaloneIcon(spec)) {
    const url = resolveStandaloneIconUrl(iconId, spec);
    return `background-color:transparent;background-image:url('${url}');background-size:100% 100%;background-position:center center;background-repeat:no-repeat;image-rendering:pixelated;${filterDecl}`;
  }
  const url = ICON_SHEET_URLS[spec.sheet];
  const posX = (spec.col / 3) * 100;
  const posY = (spec.row / 3) * 100;
  return `background-color:transparent;background-image:url('${url}');background-size:400% 400%;background-position:${posX.toFixed(4)}% ${posY.toFixed(4)}%;image-rendering:pixelated;${filterDecl}`;
}

/** Apply a mapped pixel-art sprite or standalone custom icon directly onto an existing DOM element */
export function applyIconToElement(el: HTMLElement, iconId: string): void {
  const spec = getIconSpec(iconId);
  el.style.backgroundColor = 'transparent';
  if (isStandaloneIcon(spec)) {
    el.style.backgroundImage = `url('${resolveStandaloneIconUrl(iconId, spec)}')`;
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundPosition = 'center center';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.imageRendering = 'pixelated';
    el.style.filter = spec.filter ?? '';
    return;
  }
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
