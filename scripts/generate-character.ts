import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { OUTLINES, PALETTE, type Ramp4 } from '../src/assets/Palette';

/* ============================================================================
 * DESCRIPTION-DRIVEN 8-POV HD-2D LOCAL CHARACTER GENERATOR
 *
 * Generates brand-new 8-directional pixel-art characters from scratch using
 * our local `.agent/skills/create-game-assets/` standards (4-tone hue-shifted
 * shading, 1px dark colored outlines, shared bottom-center anchor, true
 * anatomical handedness across all 8 angles — zero external API calls!).
 *
 * Usage:
 *   npm run gen:char -- --name=paladin --desc="knight wearing gold armor, blue cape, holding shield and sword"
 *   npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang"
 *   npm run gen:char -- --name=fire_mage --desc="fire mage wearing purple robe, pointed hat, red cape, holding fire staff"
 *   npm run gen:char -- --name=orc_boss --size=128 --desc="orc berserker with horns, bronze armor, red cape, holding heavy axe"
 * ==========================================================================*/

const COLS = 4;
const ROWS = 8;

/** Exact 8-POV row order matching src/entities/Direction8.ts (Row 0..7) */
const DIRECTIONS = [
  'south', // Row 0: S
  'south-west', // Row 1: SW
  'west', // Row 2: W
  'north-west', // Row 3: NW
  'north', // Row 4: N
  'north-east', // Row 5: NE
  'east', // Row 6: E
  'south-east', // Row 7: SE
] as const;

type DirName = (typeof DIRECTIONS)[number];
type MotionName = 'idle' | 'walk' | 'attack';
type TargetName = 'base' | MotionName;

const ALL_TARGETS: readonly TargetName[] = ['base', 'idle', 'walk', 'attack'];

/* ============================================================================
 * EXTENDED HUE-SHIFTED 4-TONE COLOR DICTIONARY (EN + ID)
 * ==========================================================================*/

const ROSE_RAMP: Ramp4 = {
  deep: '#4d193b',
  mid: '#8f2d61',
  base: '#d45087',
  light: '#ff94b8',
  spec: '#ffe0ec',
};

const COLOR_RAMPS: Record<string, Ramp4> = {
  gold: PALETTE.gold,
  silver: PALETTE.steel,
  red: PALETTE.crimsonCape,
  blue: PALETTE.royalBlue,
  green: PALETTE.rangerGreen,
  purple: PALETTE.mageIndigo,
  black: PALETTE.darkIron,
  white: PALETTE.ivory,
  bronze: PALETTE.bronze,
  brown: PALETTE.leather,
  teal: PALETTE.tealScarf,
  pink: ROSE_RAMP,
};

const COLOR_KEYWORDS: ReadonlyArray<{ key: keyof typeof COLOR_RAMPS; words: string[] }> = [
  { key: 'gold', words: ['gold', 'golden', 'emas', 'kuning', 'yellow', 'amber', 'holy', 'suci'] },
  { key: 'silver', words: ['silver', 'perak', 'steel', 'baja', 'gray', 'grey', 'abu-abu', 'abu', 'chrome'] },
  { key: 'red', words: ['red', 'merah', 'crimson', 'scarlet', 'ruby', 'api', 'fire', 'flame', 'bara'] },
  { key: 'blue', words: ['blue', 'biru', 'navy', 'cobalt', 'sapphire', 'ice', 'frost', 'es', 'cyan', 'azure'] },
  { key: 'green', words: ['green', 'hijau', 'emerald', 'zamrud', 'forest', 'venom', 'poison', 'racun', 'jade'] },
  { key: 'purple', words: ['purple', 'ungu', 'violet', 'indigo', 'arcane', 'amethyst', 'dark', 'gelap'] },
  { key: 'black', words: ['black', 'hitam', 'obsidian', 'iron', 'besi', 'shadow', 'bayangan', 'onyx'] },
  { key: 'white', words: ['white', 'putih', 'ivory', 'gading', 'snow', 'salju', 'pearl', 'cahaya'] },
  { key: 'bronze', words: ['bronze', 'perunggu', 'copper', 'tembaga', 'orange', 'oranye', 'jingga'] },
  { key: 'brown', words: ['brown', 'coklat', 'cokelat', 'leather', 'kulit', 'wood', 'kayu'] },
  { key: 'teal', words: ['teal', 'toska', 'aqua', 'turquoise'] },
  { key: 'pink', words: ['pink', 'rose', 'merah muda', 'magenta'] },
];

type WeaponType = 'sword' | 'staff' | 'axe' | 'bow' | 'dagger' | 'spear';
type OffhandType = 'shield' | 'dagger' | 'orb' | 'none';
type OutfitType = 'armor' | 'robe' | 'tunic';
type HeadgearType = 'helmet' | 'hood' | 'hat' | 'crown' | 'hair';
type SpeciesType = 'human' | 'orc' | 'demon' | 'undead';

interface CharacterTraits {
  weapon: WeaponType;
  offhand: OffhandType;
  outfit: OutfitType;
  headgear: HeadgearType;
  species: SpeciesType;
  hasCape: boolean;
  hasSpikyHair: boolean;
  hasHorns: boolean;
  hasTusks: boolean;
  armorRamp: Ramp4;
  trimRamp: Ramp4;
  clothRamp: Ramp4;
  capeRamp: Ramp4;
  hairRamp: Ramp4;
  skinRamp: Ramp4;
  weaponRamp: Ramp4;
  shieldRamp: Ramp4;
  outlineHex: string;
  vfxColors: { outer: string; mid: string; core: string };
}

function hasAnyWord(text: string, words: string[]): boolean {
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) return true;
  }
  return false;
}

/**
 * Finds a color word immediately preceding (English: "gold armor") or following
 * (Indonesian: "zirah emas") any of the given part keywords.
 */
function findColorNearPart(text: string, partKeywords: string[]): string | null {
  const lower = text.toLowerCase();
  const colorTerms = COLOR_KEYWORDS.flatMap((entry) =>
    entry.words.map((w) => ({ word: w, key: entry.key })),
  ).sort((a, b) => b.word.length - a.word.length);

  for (const part of partKeywords) {
    const partRe = new RegExp(`\\b${part}\\b`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = partRe.exec(lower)) !== null) {
      const start = Math.max(0, match.index - 26);
      const end = Math.min(lower.length, match.index + part.length + 26);
      const windowText = lower.slice(start, end);

      let bestKey: string | null = null;
      let bestDist = Infinity;
      const partLocalIdx = match.index - start;

      for (const ct of colorTerms) {
        const cRe = new RegExp(`\\b${ct.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        const cm = cRe.exec(windowText);
        if (!cm) continue;
        // Do not cross comma/semicolon clause boundaries
        const between =
          cm.index < partLocalIdx
            ? windowText.slice(cm.index + ct.word.length, partLocalIdx)
            : windowText.slice(partLocalIdx + part.length, cm.index);
        if (/[,;.]/.test(between)) continue;

        const dist = Math.abs(cm.index - partLocalIdx);
        if (dist < bestDist) {
          bestDist = dist;
          bestKey = ct.key;
        }
      }
      if (bestKey) return bestKey;
    }
  }
  return null;
}

function resolveVfxColors(colorKey: string | null, weapon: WeaponType): {
  outer: string;
  mid: string;
  core: string;
} {
  if (colorKey === 'red' || colorKey === 'bronze') {
    return { outer: '#b81d38', mid: '#ff7b3b', core: '#fff6c2' };
  }
  if (colorKey === 'gold') {
    return { outer: '#c97a16', mid: '#ffe066', core: '#fffdf2' };
  }
  if (colorKey === 'green') {
    return { outer: '#1d8a4b', mid: '#78ff5e', core: '#f2ffe6' };
  }
  if (colorKey === 'purple' || colorKey === 'black') {
    return { outer: '#5224b8', mid: '#b87aff', core: '#f5e8ff' };
  }
  if (colorKey === 'pink') {
    return { outer: '#a6245e', mid: '#ff85b3', core: '#fff0f7' };
  }
  if (weapon === 'axe') return { outer: '#b82525', mid: '#ff9642', core: '#fff6cc' };
  if (weapon === 'bow') return { outer: '#1f8a4c', mid: '#80ff66', core: '#f2ffe8' };
  if (weapon === 'staff') return { outer: '#4a2be0', mid: '#6beeff', core: '#ffffff' };
  return { outer: '#1e88e5', mid: '#78f0ff', core: '#fffef2' };
}

/**
 * Parses a natural-language EN/ID character description into structured visual traits.
 */
function parseCharacterDescription(desc: string): CharacterTraits {
  const lower = desc.toLowerCase();

  // 1. Species detection
  let species: SpeciesType = 'human';
  if (hasAnyWord(lower, ['orc', 'goblin', 'troll', 'ogre'])) species = 'orc';
  else if (hasAnyWord(lower, ['demon', 'iblis', 'minotaur', 'fiend', 'devil'])) species = 'demon';
  else if (hasAnyWord(lower, ['undead', 'skeleton', 'lich', 'vampire', 'tengkorak'])) species = 'undead';

  // 2. Weapon detection (EN + ID)
  let weapon: WeaponType = 'sword';
  if (hasAnyWord(lower, ['staff', 'tongkat', 'wand', 'scepter'])) weapon = 'staff';
  else if (hasAnyWord(lower, ['axe', 'kapak', 'battleaxe', 'greataxe', 'halberd'])) weapon = 'axe';
  else if (hasAnyWord(lower, ['bow', 'panah', 'busur', 'archer', 'pemanah', 'ranger'])) weapon = 'bow';
  else if (hasAnyWord(lower, ['spear', 'tombak', 'lance', 'lancer', 'dragoon', 'pike'])) weapon = 'spear';
  else if (hasAnyWord(lower, ['dagger', 'belati', 'knife', 'pisau', 'assassin', 'rogue', 'ninja'])) weapon = 'dagger';
  else if (hasAnyWord(lower, ['sword', 'pedang', 'broadsword', 'katana', 'blade', 'greatsword'])) weapon = 'sword';
  else if (hasAnyWord(lower, ['mage', 'penyihir', 'wizard', 'sorcerer', 'warlock', 'cleric'])) weapon = 'staff';
  else if (hasAnyWord(lower, ['berserker', 'barbarian', 'barbar', 'orc'])) weapon = 'axe';

  // 3. Offhand detection
  let offhand: OffhandType = 'none';
  if (hasAnyWord(lower, ['shield', 'perisai', 'buckler', 'tameng', 'aegis'])) {
    offhand = 'shield';
  } else if (hasAnyWord(lower, ['orb', 'tome', 'book', 'buku', 'grimoire'])) {
    offhand = 'orb';
  } else if (weapon === 'dagger' || hasAnyWord(lower, ['dual', 'kembar', 'twin'])) {
    offhand = 'dagger';
  } else if (hasAnyWord(lower, ['paladin']) && weapon === 'sword') {
    offhand = 'shield';
  }

  // 4. Outfit silhouette
  let outfit: OutfitType = 'armor';
  if (hasAnyWord(lower, ['robe', 'robes', 'jubah penyihir', 'mage', 'penyihir', 'wizard', 'cleric', 'priest'])) {
    outfit = 'robe';
  } else if (hasAnyWord(lower, ['armor', 'armour', 'zirah', 'plate', 'knight', 'ksatria', 'paladin', 'valkyrie'])) {
    outfit = 'armor';
  } else if (hasAnyWord(lower, ['tunic', 'leather', 'kulit', 'ranger', 'archer', 'pemanah', 'rogue', 'assassin', 'orc'])) {
    outfit = 'tunic';
  }

  // 5. Headgear & hair features
  let headgear: HeadgearType = 'hair';
  if (hasAnyWord(lower, ['helmet', 'helm', 'ketopong', 'visor'])) headgear = 'helmet';
  else if (hasAnyWord(lower, ['hat', 'topi', 'wizard hat', 'witch'])) headgear = 'hat';
  else if (hasAnyWord(lower, ['hood', 'tudung', 'kerudung', 'cloak hood'])) headgear = 'hood';
  else if (hasAnyWord(lower, ['crown', 'mahkota', 'tiara', 'circlet'])) headgear = 'crown';
  else if (outfit === 'robe' && !hasAnyWord(lower, ['hair', 'rambut'])) headgear = 'hat';

  const hasCape =
    hasAnyWord(lower, ['cape', 'jubah', 'cloak', 'mantle', 'scarf', 'syal']) ||
    (outfit === 'armor' && hasAnyWord(lower, ['paladin', 'knight', 'ksatria', 'king', 'raja']));

  const hasSpikyHair =
    hasAnyWord(lower, ['spiky', 'runcing', 'wild', 'anime']) || headgear === 'hair';
  const hasHorns =
    hasAnyWord(lower, ['horn', 'horns', 'tanduk', 'minotaur', 'demon', 'iblis', 'horned']) ||
    species === 'demon';
  const hasTusks = species === 'orc' || hasAnyWord(lower, ['tusk', 'tusks', 'taring']);

  // 6. Contextual part colors (EN + ID)
  const armorKey = findColorNearPart(lower, ['armor', 'armour', 'zirah', 'plate', 'robe', 'tunic', 'vest', 'baju']);
  const capeKey = findColorNearPart(lower, ['cape', 'jubah', 'cloak', 'mantle', 'scarf', 'syal']);
  const hairKey = findColorNearPart(lower, ['hair', 'rambut', 'plume', 'crest']);
  const headKey = findColorNearPart(lower, ['helmet', 'helm', 'hat', 'topi', 'hood', 'tudung']);
  const weaponKey = findColorNearPart(lower, ['sword', 'pedang', 'staff', 'tongkat', 'axe', 'kapak', 'spear', 'tombak', 'bow', 'panah', 'dagger', 'belati', 'slash', 'magic', 'fire', 'api', 'ice', 'es']);
  const shieldKey = findColorNearPart(lower, ['shield', 'perisai', 'buckler', 'tameng']);

  // Smart fallback defaults based on archetype/species
  const defaultArmorKey =
    outfit === 'robe'
      ? 'purple'
      : outfit === 'tunic'
        ? species === 'orc'
          ? 'brown'
          : 'green'
        : hasAnyWord(lower, ['paladin'])
          ? 'gold'
          : 'silver';

  const defaultCapeKey =
    armorKey === 'gold'
      ? 'blue'
      : armorKey === 'red'
        ? 'black'
        : outfit === 'robe'
          ? 'teal'
          : 'red';

  const chosenArmorKey = armorKey ?? headKey ?? defaultArmorKey;
  const chosenCapeKey = capeKey ?? defaultCapeKey;
  const chosenHairKey = hairKey ?? (species === 'orc' ? 'black' : 'black');

  const armorRamp = COLOR_RAMPS[chosenArmorKey] ?? PALETTE.steel;
  const capeRamp = COLOR_RAMPS[chosenCapeKey] ?? PALETTE.crimsonCape;
  const clothRamp =
    outfit === 'armor'
      ? COLOR_RAMPS[chosenCapeKey] ?? PALETTE.royalBlue
      : armorRamp;
  const trimRamp = chosenArmorKey === 'gold' ? PALETTE.ivory : PALETTE.gold;
  const hairRamp =
    hairKey && COLOR_RAMPS[hairKey]
      ? COLOR_RAMPS[hairKey]
      : chosenHairKey === 'black'
        ? PALETTE.darkHair
        : PALETTE.darkHair;

  const skinRamp =
    species === 'orc'
      ? PALETTE.goblinSkin
      : species === 'demon'
        ? PALETTE.minotaurFur
        : species === 'undead'
          ? PALETTE.ivory
          : PALETTE.skin;

  const weaponRamp =
    weaponKey && COLOR_RAMPS[weaponKey]
      ? COLOR_RAMPS[weaponKey]
      : weapon === 'staff'
        ? PALETTE.iceCrystal
        : PALETTE.steel;

  const shieldRamp =
    shieldKey && COLOR_RAMPS[shieldKey] ? COLOR_RAMPS[shieldKey] : capeRamp;

  const outlineHex =
    species === 'orc' || chosenArmorKey === 'green'
      ? OUTLINES.forest
      : species === 'demon' || chosenArmorKey === 'red' || chosenArmorKey === 'bronze'
        ? OUTLINES.espresso
        : chosenArmorKey === 'purple'
          ? OUTLINES.plum
          : OUTLINES.indigo;

  const vfxColors = resolveVfxColors(weaponKey ?? (hasAnyWord(lower, ['fire', 'api']) ? 'red' : hasAnyWord(lower, ['holy', 'suci', 'paladin']) ? 'gold' : null), weapon);

  return {
    weapon,
    offhand,
    outfit,
    headgear,
    species,
    hasCape,
    hasSpikyHair,
    hasHorns,
    hasTusks,
    armorRamp,
    trimRamp,
    clothRamp,
    capeRamp,
    hairRamp,
    skinRamp,
    weaponRamp,
    shieldRamp,
    outlineHex,
    vfxColors,
  };
}

/* ============================================================================
 * NODE-NATIVE INTEGER PIXEL BUFFER (SCALABLE 64 / 96 / 128px, 4-TONE SHADING)
 * ==========================================================================*/

function packRGBA(hex: string, alpha = 255): number {
  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const r = parseInt(clean.slice(0, 2), 16) & 0xff;
  const g = parseInt(clean.slice(2, 4), 16) & 0xff;
  const b = parseInt(clean.slice(4, 6), 16) & 0xff;
  return (((alpha & 0xff) << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

class ModularPixelCanvas {
  public readonly rgba: Uint8Array;
  private readonly u32: Uint32Array;
  private readonly s: number; // scale relative to 64px reference space

  constructor(public readonly size: number) {
    this.rgba = new Uint8Array(size * size * 4);
    this.u32 = new Uint32Array(this.rgba.buffer);
    this.s = size / 64;
  }

  private sx(v: number): number {
    return Math.round(v * this.s);
  }

  px(x: number, y: number, hex: string, alpha = 255): void {
    const ix = this.sx(x);
    const iy = this.sx(y);
    const sz = Math.max(1, Math.round(this.s));
    const packed = packRGBA(hex, alpha);
    for (let dy = 0; dy < sz; dy++) {
      const yy = iy + dy;
      if (yy < 1 || yy >= this.size - 1) continue;
      for (let dx = 0; dx < sz; dx++) {
        const xx = ix + dx;
        if (xx < 1 || xx >= this.size - 1) continue;
        this.u32[yy * this.size + xx] = packed;
      }
    }
  }

  rect(x: number, y: number, w: number, h: number, hex: string, alpha = 255): void {
    const x0 = Math.max(1, this.sx(x));
    const y0 = Math.max(1, this.sx(y));
    const x1 = Math.min(this.size - 1, this.sx(x + w));
    const y1 = Math.min(this.size - 1, this.sx(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const packed = packRGBA(hex, alpha);
    for (let yy = y0; yy < y1; yy++) {
      const off = yy * this.size;
      for (let xx = x0; xx < x1; xx++) this.u32[off + xx] = packed;
    }
  }

  shadedRect(x: number, y: number, w: number, h: number, ramp: Ramp4, dither = false): void {
    const x0 = Math.max(1, this.sx(x));
    const y0 = Math.max(1, this.sx(y));
    const x1 = Math.min(this.size - 1, this.sx(x + w));
    const y1 = Math.min(this.size - 1, this.sx(y + h));
    if (x1 <= x0 || y1 <= y0) return;

    const cDeep = packRGBA(ramp.deep);
    const cMid = packRGBA(ramp.mid);
    const cBase = packRGBA(ramp.base);
    const cLight = packRGBA(ramp.light);
    const cSpec = packRGBA(ramp.spec ?? ramp.light);

    const spanX = Math.max(1, x1 - x0 - 1);
    const spanY = Math.max(1, y1 - y0 - 1);

    for (let yy = y0; yy < y1; yy++) {
      const ny = (yy - y0) / spanY;
      const off = yy * this.size;
      for (let xx = x0; xx < x1; xx++) {
        const nx = (xx - x0) / spanX;
        let v = nx * 0.42 + (1 - ny) * 0.58;
        if (dither) v += ((xx + yy) & 1) === 0 ? 0.045 : -0.045;
        let col = cBase;
        if (v < 0.22) col = cDeep;
        else if (v < 0.44) col = cMid;
        else if (v > 0.76) col = cLight;
        if (ramp.spec && v > 0.91 && yy === y0) col = cSpec;
        this.u32[off + xx] = col;
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, hex: string, thickness = 1): void {
    let ix0 = this.sx(x0);
    let iy0 = this.sx(y0);
    const ix1 = this.sx(x1);
    const iy1 = this.sx(y1);
    const th = Math.max(1, Math.round(thickness * this.s));
    const half = Math.floor(th / 2);
    const packed = packRGBA(hex);

    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      for (let oy = -half; oy < th - half; oy++) {
        const yy = iy0 + oy;
        if (yy < 1 || yy >= this.size - 1) continue;
        for (let ox = -half; ox < th - half; ox++) {
          const xx = ix0 + ox;
          if (xx < 1 || xx >= this.size - 1) continue;
          this.u32[yy * this.size + xx] = packed;
        }
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  shadedEllipse(cx: number, cy: number, rx: number, ry: number, ramp: Ramp4, dither = false): void {
    const icx = this.sx(cx);
    const icy = this.sx(cy);
    const irx = Math.max(1, this.sx(rx));
    const iry = Math.max(1, this.sx(ry));

    const cDeep = packRGBA(ramp.deep);
    const cMid = packRGBA(ramp.mid);
    const cBase = packRGBA(ramp.base);
    const cLight = packRGBA(ramp.light);
    const cSpec = packRGBA(ramp.spec ?? ramp.light);

    for (let dy = -iry; dy <= iry; dy++) {
      const yy = icy + dy;
      if (yy < 1 || yy >= this.size - 1) continue;
      const ny = dy / iry;
      for (let dx = -irx; dx <= irx; dx++) {
        const xx = icx + dx;
        if (xx < 1 || xx >= this.size - 1) continue;
        const nx = dx / irx;
        const distSq = nx * nx + ny * ny;
        if (distSq > 1.0) continue;
        let shade = nx * 0.48 - ny * 0.88;
        if (dither) shade += ((xx + yy) & 1) === 0 ? 0.08 : -0.08;
        let col = cBase;
        if (shade < -0.42) col = cDeep;
        else if (shade < -0.08) col = cMid;
        else if (shade > 0.36) col = cLight;
        if (ramp.spec && shade > 0.68 && distSq < 0.72) col = cSpec;
        this.u32[yy * this.size + xx] = col;
      }
    }
  }

  shadedPoly(points: Array<[number, number]>, ramp: Ramp4, dither = false): void {
    if (points.length < 3) return;
    const scaled = points.map(([x, y]): [number, number] => [x * this.s, y * this.s]);
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const [x, y] of scaled) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const yStart = Math.max(1, Math.floor(minY));
    const yEnd = Math.min(this.size - 2, Math.ceil(maxY));

    const cDeep = packRGBA(ramp.deep);
    const cMid = packRGBA(ramp.mid);
    const cBase = packRGBA(ramp.base);
    const cLight = packRGBA(ramp.light);
    const cSpec = packRGBA(ramp.spec ?? ramp.light);

    for (let y = yStart; y <= yEnd; y++) {
      const xs: number[] = [];
      for (let i = 0; i < scaled.length; i++) {
        const [x1, y1] = scaled[i];
        const [x2, y2] = scaled[(i + 1) % scaled.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
          xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
      }
      xs.sort((a, b) => a - b);
      const ny = (y - minY) / spanY;
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.max(1, Math.round(xs[i]));
        const x1 = Math.min(this.size - 2, Math.round(xs[i + 1]));
        for (let x = x0; x <= x1; x++) {
          const nx = (x - minX) / spanX;
          let lv = nx * 0.44 + (1 - ny) * 0.56;
          if (dither) lv += ((x + y) & 1) === 0 ? 0.045 : -0.045;
          let col = cBase;
          if (lv < 0.22) col = cDeep;
          else if (lv < 0.44) col = cMid;
          else if (lv > 0.76) col = cLight;
          if (ramp.spec && lv > 0.9) col = cSpec;
          this.u32[y * this.size + x] = col;
        }
      }
    }
  }

  drawSlashSmearArc(
    cx: number,
    cy: number,
    innerR: number,
    outerR: number,
    startAngle: number,
    endAngle: number,
    outerCol: string,
    midCol: string,
    coreCol: string,
  ): void {
    const scx = cx * this.s;
    const scy = cy * this.s;
    const sIn = innerR * this.s;
    const sOut = outerR * this.s;
    const pOuter = packRGBA(outerCol);
    const pMid = packRGBA(midCol);
    const pCore = packRGBA(coreCol);
    const rMax = Math.ceil(sOut) + 1;
    const span = Math.max(0.001, endAngle - startAngle);

    for (let dy = -rMax; dy <= rMax; dy++) {
      const yy = Math.round(scy + dy);
      if (yy < 1 || yy >= this.size - 1) continue;
      for (let dx = -rMax; dx <= rMax; dx++) {
        const xx = Math.round(scx + dx);
        if (xx < 1 || xx >= this.size - 1) continue;
        const dist = Math.hypot(dx, dy);
        if (dist < sIn || dist > sOut) continue;
        let ang = Math.atan2(dy, dx);
        while (ang < startAngle - Math.PI) ang += Math.PI * 2;
        while (ang > startAngle + Math.PI) ang -= Math.PI * 2;
        if (ang < startAngle || ang > endAngle) continue;

        const tAng = (ang - startAngle) / span;
        const taper = Math.sin(Math.pow(tAng, 0.68) * Math.PI);
        const effInner = sOut - (sOut - sIn) * taper;
        if (dist < effInner) continue;

        const frac = (dist - effInner) / Math.max(0.5, sOut - effInner);
        this.u32[yy * this.size + xx] =
          frac > 0.64 && tAng > 0.22 ? pCore : frac > 0.3 ? pMid : pOuter;
      }
    }
  }

  /** Crisp 1px dark colored outline (strictly 1px at final output resolution) */
  outline1px(outlineHex: string): void {
    const packed = packRGBA(outlineHex);
    const w = this.size;
    const u32 = this.u32;
    const targets: number[] = [];

    for (let y = 0; y < w; y++) {
      const off = y * w;
      for (let x = 0; x < w; x++) {
        const idx = off + x;
        if ((u32[idx] >>> 24) > 20) continue;
        const l = x > 0 && (u32[idx - 1] >>> 24) > 20;
        const r = x + 1 < w && (u32[idx + 1] >>> 24) > 20;
        const u = y > 0 && (u32[idx - w] >>> 24) > 20;
        const d = y + 1 < w && (u32[idx + w] >>> 24) > 20;
        if (l || r || u || d) targets.push(idx);
      }
    }
    for (let i = 0; i < targets.length; i++) u32[targets[i]] = packed;
  }

  async toPngBuffer(): Promise<Buffer> {
    return sharp(Buffer.from(this.rgba), {
      raw: { width: this.size, height: this.size, channels: 4 },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
  }
}

/* ============================================================================
 * MODULAR WEAPON & SHIELD LAYER PAINTERS
 * ==========================================================================*/

function paintSword(
  p: ModularPixelCanvas,
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  bladeRamp: Ramp4,
  trimRamp: Ramp4,
  width = 4.2,
): void {
  const dx = tx - gx;
  const dy = ty - gy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  p.line(gx - ux * 4, gy - uy * 4, gx, gy, PALETTE.leather.mid, 2);
  p.rect(gx - ux * 5 - 1, gy - uy * 5 - 1, 2, 2, trimRamp.light);

  const steps = Math.ceil(len);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const taper = t > 0.78 ? (1 - t) / 0.22 : 1;
    const halfW = Math.max(0.6, width * 0.5 * taper);
    const bx = gx + ux * i;
    const by = gy + uy * i;
    for (let s = -Math.ceil(halfW); s <= Math.ceil(halfW); s++) {
      if (Math.abs(s) > halfW + 0.15) continue;
      const col =
        s < -0.6
          ? bladeRamp.deep
          : s < 0
            ? bladeRamp.mid
            : s > halfW * 0.45 && t > 0.15
              ? bladeRamp.spec ?? bladeRamp.light
              : s > 0
                ? bladeRamp.light
                : bladeRamp.base;
      p.px(bx + px * s, by + py * s, col);
    }
  }
  p.line(gx - px * 4.5, gy - py * 4.5, gx + px * 4.5, gy + py * 4.5, trimRamp.deep, 3);
  p.line(gx - px * 4.5, gy - py * 4.5, gx + px * 4.5, gy + py * 4.5, trimRamp.light, 1);
  p.rect(gx - 1, gy - 1, 2, 2, '#6beeff');
}

function paintAxe(
  p: ModularPixelCanvas,
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  bladeRamp: Ramp4,
  trimRamp: Ramp4,
): void {
  const dx = tx - gx;
  const dy = ty - gy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  p.line(gx - ux * 5, gy - uy * 5, tx, ty, PALETTE.wood.deep, 3);
  p.line(gx - ux * 5, gy - uy * 5, tx, ty, PALETTE.wood.light, 1);

  const hx = gx + ux * (len * 0.8);
  const hy = gy + uy * (len * 0.8);
  p.shadedPoly(
    [
      [hx - ux * 4 - px * 6, hy - uy * 4 - py * 6],
      [hx + ux * 4 - px * 7, hy + uy * 4 - py * 7],
      [hx + ux * 4 + px * 7, hy + uy * 4 + py * 7],
      [hx - ux * 4 + px * 6, hy - uy * 4 + py * 6],
    ],
    bladeRamp,
  );
  p.rect(hx - 1.5, hy - 1.5, 3, 3, trimRamp.light);
}

function paintSpear(
  p: ModularPixelCanvas,
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  bladeRamp: Ramp4,
  pennantRamp: Ramp4,
): void {
  const dx = tx - gx;
  const dy = ty - gy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  p.line(gx - ux * 10, gy - uy * 10, tx - ux * 5, ty - uy * 5, PALETTE.wood.deep, 3);
  p.line(gx - ux * 10, gy - uy * 10, tx - ux * 5, ty - uy * 5, PALETTE.wood.light, 1);

  const neckX = tx - ux * 7;
  const neckY = ty - uy * 7;
  p.shadedPoly(
    [
      [neckX - px * 2.5, neckY - py * 2.5],
      [tx + ux * 3, ty + uy * 3],
      [neckX + px * 2.5, neckY + py * 2.5],
    ],
    bladeRamp,
  );
  // Cloth pennant beneath spearhead
  p.shadedPoly(
    [
      [neckX, neckY],
      [neckX - ux * 4 + px * 5, neckY - uy * 4 + py * 5],
      [neckX - ux * 6, neckY - uy * 6],
    ],
    pennantRamp,
  );
}

function paintStaff(
  p: ModularPixelCanvas,
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  orbRamp: Ramp4,
  trimRamp: Ramp4,
  pulse: number,
): void {
  const dx = tx - gx;
  const dy = ty - gy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;

  p.line(gx - ux * 9, gy - uy * 9, tx, ty, PALETTE.wood.deep, 3);
  p.line(gx - ux * 9, gy - uy * 9, tx, ty, PALETTE.wood.light, 1);
  p.shadedEllipse(tx - ux * 1, ty - uy * 1, 3.5, 2.5, trimRamp);
  p.shadedEllipse(tx + ux * 2.5, ty + uy * 2.5, 4 + pulse, 4.5 + pulse, orbRamp);
  p.px(tx + ux * 2.5 - 1, ty + uy * 2.5 - 1, '#ffffff');
}

function paintShield(
  p: ModularPixelCanvas,
  sx: number,
  sy: number,
  widthFactor: number,
  shieldRamp: Ramp4,
  trimRamp: Ramp4,
): void {
  const hw = Math.max(3, Math.round(5.4 * widthFactor));
  p.shadedPoly(
    [
      [sx - hw - 1, sy - 6.5],
      [sx + hw + 1, sy - 6.5],
      [sx + hw + 1, sy + 2],
      [sx, sy + 9.5],
      [sx - hw - 1, sy + 2],
    ],
    trimRamp,
  );
  p.shadedPoly(
    [
      [sx - hw + 1, sy - 4.5],
      [sx + hw - 1, sy - 4.5],
      [sx + hw - 1, sy + 1.5],
      [sx, sy + 7.5],
      [sx - hw + 1, sy + 1.5],
    ],
    shieldRamp,
    true,
  );
  // Central heraldic cross emblem
  p.rect(sx - 1, sy - 3, 2, 8, trimRamp.light);
  p.rect(sx - Math.max(1, hw - 2), sy - 1, Math.max(3, (hw - 2) * 2 + 1), 2, trimRamp.light);
  p.px(sx, sy - 1, trimRamp.spec ?? '#ffffff');
}

/* ============================================================================
 * TRUE 8-POV MODULAR FRAME RENDERER (BASE / IDLE / WALK / ATTACK)
 * ==========================================================================*/
async function renderModularFramePng(
  traits: CharacterTraits,
  dir: DirName,
  motion: TargetName,
  frameIdx: number,
  size: number,
): Promise<Buffer> {
  const dirIdx = DIRECTIONS.indexOf(dir);
  const ang = dirIdx * (Math.PI / 4);
  const fx = -Math.sin(ang);
  const fz = Math.cos(ang);
  const rx = -fz;
  const rz = fx;
  const lx = fz;
  const lz = -fx;
  const isBack = fz < -0.25;
  const aimAngle = Math.atan2(fz * 0.6, fx);

  const isBase = motion === 'base';
  const isIdle = motion === 'idle';
  const isWalk = motion === 'walk';
  const isAtk = motion === 'attack';
  const col = isBase ? 0 : ((frameIdx % COLS) + COLS) % COLS;

  const p = new ModularPixelCanvas(size);

  const bob = isBase
    ? 0
    : isIdle
      ? [0, 1, 2, 1][col]
      : isWalk
        ? [0, -3, 0, -3][col]
        : [0, -1, 0, 1][col];

  const leanAmt = isWalk ? 3 : isAtk ? [-3, 4.5, 5.5, 2][col] : 0;
  const cx = 32 + Math.round(fx * leanAmt);
  const cy = 33 + bob + Math.round(fz * leanAmt * 0.35);

  const layers: Array<{ z: number; draw: () => void }> = [];

  // 1. FLOWING CAPE (behind on S/SW/SE, draped across back on N/NW/NE!)
  if (traits.hasCape) {
    const capeSway = isBase
      ? 0
      : isWalk
        ? [4, 7, 6, 8][col]
        : isAtk
          ? [2, 9, 10, 5][col]
          : [0, 1, 3, 1][col];
    const capeBaseX = cx - Math.round(fx * 5);
    const capeTailX = cx - Math.round(fx * (13 + capeSway * 0.85));
    const capeTailY = cy + 19 - Math.round(fz * 2.5) - (isWalk ? 3 : 0);
    const capeHW = Math.round(7.5 + Math.abs(fz) * 4.5);

    layers.push({
      z: -fz * 1.32,
      draw: () => {
        p.shadedPoly(
          [
            [capeBaseX - capeHW + 1, cy - 6],
            [capeBaseX + capeHW - 1, cy - 6],
            [capeTailX + capeHW + 1, capeTailY],
            [capeTailX + 2, capeTailY + 3 - (col % 2)],
            [capeTailX - capeHW - 1, capeTailY - 1],
          ],
          traits.capeRamp,
          true,
        );
        p.line(
          capeTailX - capeHW,
          capeTailY - 1,
          capeTailX + capeHW,
          capeTailY,
          traits.trimRamp.base,
          1,
        );
        p.line(capeBaseX - 2, cy - 3, capeTailX - 2, capeTailY - 2, traits.capeRamp.light, 1);
        if (isBack) {
          p.shadedRect(capeBaseX - 6, cy - 6, 12, 3, traits.trimRamp);
        }
      },
    });
  }

  // Quiver on back if archer/bow user
  if (traits.weapon === 'bow') {
    layers.push({
      z: -fz * 1.38,
      draw: () => {
        const bx = cx - Math.round(fx * 6);
        p.shadedRect(bx - 3, cy - 8, 6, 14, PALETTE.leather);
        p.rect(bx - 3, cy - 11, 2, 3, traits.vfxColors.mid);
        p.rect(bx, cy - 12, 2, 4, '#fffef2');
        p.rect(bx + 2, cy - 10, 2, 3, traits.vfxColors.mid);
      },
    });
  }

  // 2. DISTINCT LEFT & RIGHT LEGS + BOOTS/GREAVES
  const stepPhase = isWalk ? [-1, 0, 1, 0][col] : isAtk && col >= 1 ? 0.8 : 0;
  const legSpread = 4.2;
  const rLegX = cx + Math.round(rx * legSpread + fx * stepPhase * 6.5);
  const rLegY = cy + 14 + Math.round(fz * stepPhase * 2.5) + (isWalk && col === 1 ? -3 : 0);
  const lLegX = cx + Math.round(lx * legSpread - fx * stepPhase * 6.5);
  const lLegY = cy + 14 - Math.round(fz * stepPhase * 2.5) + (isWalk && col === 3 ? -3 : 0);

  const bootRamp = traits.outfit === 'armor' ? traits.armorRamp : PALETTE.leather;
  const pushLeg = (lxPos: number, lyPos: number, zVal: number) => {
    layers.push({
      z: zVal,
      draw: () => {
        p.shadedRect(lxPos - 3, lyPos, 6, 7, PALETTE.darkIron);
        p.shadedRect(lxPos - 3, lyPos + 5, 7, 7, bootRamp);
        p.rect(lxPos - 2, lyPos + 4, 4, 2, traits.trimRamp.light);
        p.shadedRect(lxPos - 3, lyPos + 10, 8, 3, PALETTE.darkIron);
      },
    });
  };
  pushLeg(rLegX, rLegY, rz * 0.6 + fz * stepPhase * 0.35);
  pushLeg(lLegX, lLegY, lz * 0.6 - fz * stepPhase * 0.35);

  // 3. TORSO / OUTFIT (ARMOR PLATE vs MYSTIC ROBE vs RANGER TUNIC)
  const torsoW = Math.round(13 + Math.abs(fz) * 4);
  layers.push({
    z: 0,
    draw: () => {
      if (traits.outfit === 'robe') {
        const flare = isWalk ? 3 : 0;
        p.shadedPoly(
          [
            [cx - 7, cy - 6],
            [cx + 7, cy - 6],
            [cx + 11 + flare, cy + 19],
            [cx - 11 - flare, cy + 19],
          ],
          traits.armorRamp,
          true,
        );
        p.line(cx - 11 - flare, cy + 16, cx + 11 + flare, cy + 16, traits.trimRamp.light, 2);
        if (!isBack) {
          p.shadedRect(cx - 2 + Math.round(fx * 2.5), cy - 4, 5, 19, traits.capeRamp);
        }
        p.shadedRect(cx - 7, cy + 5, 14, 3, traits.trimRamp);
      } else if (traits.outfit === 'armor') {
        // Pleated battle skirt / tabard
        p.shadedPoly(
          [
            [cx - Math.floor(torsoW / 2), cy + 7],
            [cx + Math.ceil(torsoW / 2), cy + 7],
            [cx + Math.ceil(torsoW / 2) + 2, cy + 16],
            [cx - Math.floor(torsoW / 2) - 2, cy + 16],
          ],
          traits.clothRamp,
        );
        p.line(cx, cy + 8, cx, cy + 15, traits.trimRamp.light, 1);
        // Sculpted 4-tone cuirass
        p.shadedRect(cx - Math.floor(torsoW / 2), cy - 6, torsoW, 13, traits.armorRamp, true);
        p.line(
          cx - Math.floor(torsoW / 2),
          cy - 5,
          cx + Math.floor(torsoW / 2),
          cy - 5,
          traits.trimRamp.light,
          1,
        );
        p.shadedRect(cx - Math.floor(torsoW / 2) - 1, cy + 6, torsoW + 2, 3, PALETTE.leather);
        if (!isBack) {
          const bx = cx + Math.round(fx * 2.5);
          p.shadedRect(bx - 2, cy + 5, 5, 4, traits.trimRamp);
        }
        // Layered pauldrons
        const rpx = cx + Math.round(rx * 7.5);
        const lpx = cx + Math.round(lx * 7.5);
        p.shadedEllipse(rpx, cy - 3, 5, 4, traits.armorRamp);
        p.rect(rpx - 3, cy - 2, 6, 1, traits.trimRamp.light);
        p.shadedEllipse(lpx, cy - 3, 5, 4, traits.armorRamp);
        p.rect(lpx - 3, cy - 2, 6, 1, traits.trimRamp.light);
      } else {
        // Leather tunic / brigandine
        p.shadedRect(cx - 7, cy - 6, 14, 18, traits.clothRamp);
        p.shadedRect(cx - 6, cy - 5, 12, 11, traits.armorRamp, true);
        p.shadedRect(cx - 7, cy + 6, 14, 3, traits.trimRamp);
        p.shadedEllipse(cx + Math.round(rx * 7), cy - 3, 4, 3, traits.armorRamp);
        p.shadedEllipse(cx + Math.round(lx * 7), cy - 3, 4, 3, traits.armorRamp);
      }
    },
  });

  // 4. LEFT ARM / OFFHAND (SHIELD, BOW, OFFHAND DAGGER, ORB, OR FREE ARM)
  if (traits.weapon === 'bow') {
    const ax = Math.cos(aimAngle);
    const ay = Math.sin(aimAngle);
    const bowX = cx + Math.round(isAtk ? ax * 11 : lx * 9 + fx * 3);
    const bowY = cy + Math.round(isAtk ? ay * 7 : 0);
    layers.push({
      z: isAtk ? (isBack ? -0.35 : 1.85) : lz * 1.25 + 0.25,
      draw: () => {
        const perpX = -ay;
        const perpY = ax;
        p.line(bowX + perpX * 11 - ax * 3, bowY + perpY * 11 - ay * 3, bowX + ax * 3, bowY + ay * 3, PALETTE.wood.light, 3);
        p.line(bowX + ax * 3, bowY + ay * 3, bowX - perpX * 11 - ax * 3, bowY - perpY * 11 - ay * 3, PALETTE.wood.mid, 3);
        const pull = isAtk && col <= 1 ? 7 : 1;
        p.line(bowX + perpX * 11 - ax * 3, bowY + perpY * 11 - ay * 3, bowX - ax * pull, bowY - ay * pull, '#ebe3cf', 1);
        p.line(bowX - ax * pull, bowY - ay * pull, bowX - perpX * 11 - ax * 3, bowY - perpY * 11 - ay * 3, '#ebe3cf', 1);

        if (isAtk) {
          if (col <= 1) {
            p.line(bowX - ax * pull, bowY - ay * pull, bowX + ax * 11, bowY + ay * 11, PALETTE.ivory.base, 2);
            p.rect(bowX + ax * 11 - 1, bowY + ay * 11 - 1, 4, 4, traits.vfxColors.mid);
          } else if (col === 2) {
            p.line(bowX, bowY, bowX + ax * 24, bowY + ay * 21, traits.vfxColors.mid, 4);
            p.line(bowX + ax * 3, bowY + ay * 3, bowX + ax * 25, bowY + ay * 22, traits.vfxColors.core, 1);
          }
        }
      },
    });
  } else if (traits.offhand === 'shield') {
    const shieldAdvance = isAtk ? [2, -1, 1, 0][col] : isWalk ? [-1, 0, 1, 0][col] : 0;
    const shieldX = cx + Math.round(lx * 9.2 + fx * (2 + shieldAdvance));
    const shieldY = cy + 3 + Math.round(fz * 2);
    const widthFactor = 0.62 + Math.abs(lz) * 0.4;
    layers.push({
      z: lz * 1.25 + 0.2,
      draw: () => paintShield(p, shieldX, shieldY, widthFactor, traits.shieldRamp, traits.trimRamp),
    });
  } else if (traits.offhand === 'dagger') {
    const offX = cx + Math.round(lx * 8.5 + fx * (isAtk && col === 2 ? 6 : 1));
    const offY = cy + 4 + Math.round(fz * 1.5);
    layers.push({
      z: lz * 1.2 + 0.2,
      draw: () =>
        paintSword(
          p,
          offX,
          offY,
          offX + Math.round(lx * 5 + fx * 8),
          offY - 7,
          traits.weaponRamp,
          traits.trimRamp,
          3.0,
        ),
    });
  } else if (traits.offhand === 'orb') {
    const orbX = cx + Math.round(lx * 9.5 + fx * 2);
    const orbY = cy + 1 + [0, -1, -2, -1][col];
    layers.push({
      z: lz * 1.25 + 0.25,
      draw: () => {
        p.shadedEllipse(orbX, orbY, 4, 4, traits.weaponRamp);
        p.px(orbX - 1, orbY - 1, '#ffffff');
      },
    });
  } else {
    const armSwing = isWalk ? [-3, 0, 3, 0][col] : 0;
    layers.push({
      z: lz * 1.1 + 0.15,
      draw: () => {
        const ax = cx + Math.round(lx * 8.5 + fx * armSwing);
        const ay = cy + 3 + Math.round(fz * 1.5);
        p.shadedRect(ax - 2, ay - 3, 5, 8, traits.armorRamp);
        p.shadedEllipse(ax, ay + 5, 2, 2, traits.skinRamp);
      },
    });
  }

  // 5. HEAD, FACE/VISOR, HELMET / HAT / HOOD / CROWN / SPIKY HAIR / HORNS
  const headX = cx + Math.round(fx * 1.5);
  const headY = cy - 15;
  const hairSway = isIdle ? [0, 0, 1, 0][col] : isWalk ? (col % 2 === 0 ? 1 : -1) : 0;

  layers.push({
    z: 0.48,
    draw: () => {
      p.shadedRect(headX - 4, headY + 7, 8, 3, traits.trimRamp);

      // Pointed ears for orc/goblin species
      if (traits.species === 'orc') {
        const earSpan = 7 + Math.round(Math.abs(fz) * 6);
        p.shadedPoly([[headX - 5, headY - 2], [headX - earSpan, headY - 5], [headX - 5, headY + 2]], traits.skinRamp);
        p.shadedPoly([[headX + 5, headY - 2], [headX + earSpan, headY - 5], [headX + 5, headY + 2]], traits.skinRamp);
      }

      if (traits.headgear === 'helmet') {
        // Full sculpted visored knight/paladin helmet with flowing plume!
        p.shadedEllipse(headX, headY, 8, 7.5, traits.armorRamp, true);
        p.shadedRect(headX - 7, headY + 2, 14, 5, traits.armorRamp);
        p.line(headX - 6, headY - 2, headX + 6, headY - 2, traits.trimRamp.light, 2);
        // Crest plume matching cape color
        const plumeDir = -Math.sign(fx || 1);
        p.shadedPoly(
          [
            [headX - 2, headY - 7],
            [headX + plumeDir * 8 + hairSway, headY - 12],
            [headX + plumeDir * 11 + hairSway, headY - 6],
            [headX + 3, headY - 6],
          ],
          traits.capeRamp,
        );
        if (!isBack) {
          // Dark visor slit + bright eye gleam
          const vx = headX + Math.round(fx * 2.8);
          p.rect(vx - 4, headY, 9, 2, traits.outlineHex);
          p.px(vx - 2, headY, '#7beeff');
          p.px(vx + 2, headY, '#7beeff');
        }
      } else if (traits.headgear === 'hood') {
        if (isBack) {
          p.shadedEllipse(headX, headY - 1, 8, 8, traits.capeRamp, true);
          p.shadedPoly([[headX - 6, headY + 3], [headX, headY + 11], [headX + 6, headY + 3]], traits.capeRamp);
        } else {
          p.shadedEllipse(headX, headY + 1, 6, 6, traits.skinRamp);
          const ex = headX + Math.round(fx * 3);
          p.rect(ex - 2, headY, 2, 3, '#1e2c52');
          p.px(ex - 2, headY, '#ffffff');
          if (Math.abs(fx) <= 0.85) {
            p.rect(ex + 1, headY, 2, 3, '#1e2c52');
            p.px(ex + 1, headY, '#ffffff');
          }
          p.shadedPoly(
            [
              [headX - 8, headY + 5],
              [headX - 9, headY - 5],
              [headX, headY - 10],
              [headX + 9, headY - 5],
              [headX + 8, headY + 5],
              [headX + 5, headY - 4],
              [headX - 5, headY - 4],
            ],
            traits.capeRamp,
          );
        }
      } else {
        // Face or Back of Hair (shared base for `hair`, `hat`, `crown`)
        if (isBack) {
          p.shadedEllipse(headX, headY, 8, 7, traits.hairRamp, true);
          if (traits.hasSpikyHair && traits.headgear !== 'hat') {
            p.shadedPoly([[headX - 8, headY - 3], [headX - 13 + hairSway, headY - 8], [headX - 3, headY - 7]], traits.hairRamp);
            p.shadedPoly([[headX + 8, headY - 3], [headX + 13 + hairSway, headY - 8], [headX + 3, headY - 7]], traits.hairRamp);
            p.shadedPoly([[headX - 4, headY - 7], [headX + hairSway, headY - 14], [headX + 5, headY - 7]], traits.hairRamp);
          }
          p.shadedRect(headX - 6, headY + 3, 12, 5, traits.hairRamp);
        } else {
          p.shadedEllipse(headX, headY + 1, 7, 7, traits.skinRamp);
          const ex = headX + Math.round(fx * 3.5);
          const eyeColor = traits.species === 'orc' || traits.species === 'demon' ? '#ffe047' : '#1b2d69';
          const eyeSpread = Math.abs(fx) > 0.85 ? 0 : 3;
          const drawEye = (xPos: number) => {
            p.rect(xPos, headY, 2, 3, eyeColor);
            p.px(xPos, headY, '#ffffff');
          };
          if (eyeSpread === 0) drawEye(ex);
          else {
            drawEye(ex - eyeSpread);
            drawEye(ex + eyeSpread - 1);
          }
          if (traits.hasTusks) {
            p.rect(ex - 2, headY + 4, 2, 2, PALETTE.ivory.spec!);
            p.rect(ex + 2, headY + 4, 2, 2, PALETTE.ivory.spec!);
          }

          p.shadedEllipse(headX - Math.round(fx), headY - 4, 8, 5, traits.hairRamp);
          if (traits.hasSpikyHair && traits.headgear !== 'hat') {
            const backSign = -Math.sign(fx || 1);
            p.shadedPoly([[headX + backSign * 4, headY - 7], [headX + backSign * 13 + hairSway, headY - 9], [headX + backSign * 5, headY]], traits.hairRamp);
            p.shadedPoly([[headX - 3, headY - 8], [headX - 6 + hairSway, headY - 14], [headX + 3, headY - 8]], traits.hairRamp);
            p.shadedPoly([[headX + 1, headY - 8], [headX + 6 + hairSway, headY - 14], [headX + 7, headY - 6]], traits.hairRamp);
          }
          p.rect(headX - 7, headY - 2, 2, 6, traits.hairRamp.deep);
          p.rect(headX + 6, headY - 2, 2, 6, traits.hairRamp.deep);
        }

        if (traits.headgear === 'hat') {
          const hatTipX = headX - Math.round(fx * 7) + hairSway;
          p.shadedEllipse(headX, headY - 4, 14, 4, traits.armorRamp);
          p.shadedPoly([[headX - 8, headY - 5], [hatTipX, headY - 19], [headX + 8, headY - 5]], traits.armorRamp, true);
          p.line(headX - 7, headY - 5, headX + 8, headY - 5, traits.trimRamp.light, 2);
        } else if (traits.headgear === 'crown') {
          p.shadedRect(headX - 6, headY - 8, 12, 3, PALETTE.gold);
          p.rect(headX - 6, headY - 11, 2, 3, PALETTE.gold.light);
          p.rect(headX - 1, headY - 12, 2, 4, PALETTE.gold.spec!);
          p.rect(headX + 4, headY - 11, 2, 3, PALETTE.gold.light);
        }
      }

      // Sweeping ivory horns (when `horns`/`tanduk`/`demon` detected!)
      if (traits.hasHorns) {
        const hs = Math.max(7, Math.round(Math.abs(fz) * 14 + Math.abs(fx) * 8));
        p.shadedPoly([[headX - 5, headY - 5], [headX - hs, headY - 14], [headX - hs + 4, headY - 16], [headX - 3, headY - 8]], PALETTE.ivory);
        p.shadedPoly([[headX + 5, headY - 5], [headX + hs, headY - 14], [headX + hs - 4, headY - 16], [headX + 3, headY - 8]], PALETTE.ivory);
      }
    },
  });

  // 6. RIGHT-HAND MAIN WEAPON + DIRECTIONAL ATTACK PIXEL SMEAR (ZERO SLASH ON BASE/IDLE/WALK!)
  if (traits.weapon !== 'bow') {
    const handX = cx + Math.round(rx * 9 + fx * (isWalk ? [3, 0, -3, 0][col] : 1.5));
    const handY = cy + 3 + Math.round(fz * 1.5);
    const weaponZ = isAtk && col >= 1 ? (isBack ? -0.45 : 1.95) : rz * 1.3 + 0.25;

    layers.push({
      z: weaponZ,
      draw: () => {
        const ax = Math.cos(aimAngle);
        const ay = Math.sin(aimAngle);

        if (isAtk) {
          if (traits.weapon === 'spear') {
            // Piercing linear lance thrust smear!
            if (col === 0) {
              paintSpear(p, cx + rx * 6 - ax * 5, cy - ay * 3, cx + rx * 6 + ax * 10, cy + ay * 7, traits.weaponRamp, traits.capeRamp);
            } else if (col === 1 || col === 2) {
              p.line(cx + ax * 4, cy + ay * 4, cx + ax * 28, cy + ay * 24, traits.vfxColors.outer, 6);
              p.line(cx + ax * 6, cy + ay * 6, cx + ax * 29, cy + ay * 25, traits.vfxColors.mid, 3);
              p.line(cx + ax * 8, cy + ay * 8, cx + ax * 29, cy + ay * 25, traits.vfxColors.core, 1);
              paintSpear(p, cx + rx * 4 + ax * 4, cy + ay * 3, cx + ax * 26, cy + ay * 22, traits.weaponRamp, traits.capeRamp);
            } else {
              paintSpear(p, cx + rx * 6, cy + 2, cx + rx * 6 + ax * 17, cy + ay * 14, traits.weaponRamp, traits.capeRamp);
            }
          } else if (traits.weapon === 'staff') {
            // Radiant arcane/elemental staff burst!
            const sx = cx + Math.round(rx * 10 + ax * [1, 6, 7, 3][col]);
            const sy = cy + [-3, -6, -5, -1][col] + Math.round(ay * 4);
            paintStaff(p, sx, sy + 6, sx, sy - 14, traits.weaponRamp, traits.trimRamp, col >= 1 ? 1.5 : 0);
            if (col === 1 || col === 2) {
              p.drawSlashSmearArc(
                sx + Math.round(ax * 3),
                sy - 12 + Math.round(ay * 3),
                7,
                16,
                aimAngle - Math.PI * 0.65,
                aimAngle + Math.PI * 0.65,
                traits.vfxColors.outer,
                traits.vfxColors.mid,
                traits.vfxColors.core,
              );
            }
          } else {
            // Sword / Axe / Dagger wide directional crescent cleave!
            const drawBlade = (gx: number, gy: number, tx: number, ty: number, thick = 4.4) => {
              if (traits.weapon === 'axe') paintAxe(p, gx, gy, tx, ty, traits.weaponRamp, traits.trimRamp);
              else paintSword(p, gx, gy, tx, ty, traits.weaponRamp, traits.trimRamp, traits.weapon === 'dagger' ? 3.2 : thick);
            };

            if (col === 0) {
              const gx = cx + Math.round(rx * 6 - ax * 4);
              const gy = cy - 6 - Math.round(ay * 3);
              drawBlade(gx, gy, gx - Math.round(ax * 15) + Math.round(rx * 6), gy - 15, 4);
            } else if (col === 1) {
              p.drawSlashSmearArc(
                cx + Math.round(ax * 3),
                cy + Math.round(ay * 3),
                13,
                28,
                aimAngle - Math.PI * 0.5,
                aimAngle + Math.PI * 0.44,
                traits.vfxColors.outer,
                traits.vfxColors.mid,
                traits.vfxColors.core,
              );
              const gx = cx + Math.round(ax * 7 + rx * 2.5);
              const gy = cy + Math.round(ay * 5);
              drawBlade(gx, gy, gx + Math.round(ax * 22), gy + Math.round(ay * 19), 5);
            } else if (col === 2) {
              p.drawSlashSmearArc(
                cx + Math.round(ax * 4),
                cy + Math.round(ay * 4),
                15,
                28,
                aimAngle - Math.PI * 0.24,
                aimAngle + Math.PI * 0.52,
                traits.vfxColors.outer,
                traits.vfxColors.mid,
                traits.vfxColors.core,
              );
              const gx = cx + Math.round(ax * 8 - rx * 3);
              const gy = cy + 3 + Math.round(ay * 6);
              drawBlade(gx, gy, gx + Math.round(ax * 19 - rx * 6), gy + Math.round(ay * 16), 4.2);
            } else {
              const gx = cx + Math.round(rx * 5 + ax * 4);
              const gy = cy + 4 + Math.round(ay * 4);
              drawBlade(gx, gy, gx + Math.round(ax * 16), gy + Math.round(ay * 13), 4);
            }
          }
        } else {
          // Calm base/idle/walk stance (ZERO slash arcs!)
          const idleBob = isIdle ? [0, 1, 0, -1][col] : 0;
          p.shadedEllipse(handX, handY, 3, 3, traits.armorRamp);
          if (traits.weapon === 'staff') {
            paintStaff(p, handX, handY + 5 + idleBob, handX, handY - 16 + idleBob, traits.weaponRamp, traits.trimRamp, col % 2 === 1 ? 0.6 : 0);
          } else if (traits.weapon === 'spear') {
            paintSpear(p, handX, handY + idleBob, handX + Math.round(rx * 6 + fx * 6), handY - 19 + idleBob, traits.weaponRamp, traits.capeRamp);
          } else if (traits.weapon === 'axe') {
            paintAxe(p, handX, handY + idleBob, handX + Math.round(rx * 9 + fx * 7), handY - 15 + idleBob, traits.weaponRamp, traits.trimRamp);
          } else {
            const lenScale = traits.weapon === 'dagger' ? 0.65 : 1.0;
            paintSword(
              p,
              handX,
              handY + idleBob,
              handX + Math.round((rx * 9 + fx * 8) * lenScale),
              handY - Math.round(16 * lenScale) + idleBob + Math.round(fz * 2),
              traits.weaponRamp,
              traits.trimRamp,
              traits.weapon === 'dagger' ? 3.2 : 4.2,
            );
          }
        }
      },
    });
  }

  layers.sort((a, b) => a.z - b.z);
  for (const layer of layers) layer.draw();

  p.outline1px(traits.outlineHex);
  return p.toPngBuffer();
}

/* ============================================================================
 * CLI PARSING, CACHE ISOLATION & ATLAS STITCHING
 * ==========================================================================*/

interface CliArgs {
  name: string;
  desc: string;
  size: number;
  targets: Set<TargetName>;
  force: boolean;
}

function parseCliArgs(): CliArgs {
  const args = process.argv.slice(2);
  let name = '';
  let desc = '';
  let size = 64;
  let targets = new Set<TargetName>(ALL_TARGETS);
  let force = false;

  for (const arg of args) {
    if (arg === '--force') {
      force = true;
    } else if (arg.startsWith('--name=')) {
      name = arg.slice('--name='.length).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    } else if (arg.startsWith('--desc=')) {
      desc = arg.slice('--desc='.length).trim();
    } else if (arg.startsWith('--size=')) {
      const parsed = Number(arg.slice('--size='.length));
      if (!Number.isInteger(parsed) || parsed < 32 || parsed > 256 || parsed % 4 !== 0) {
        throw new Error(`Invalid --size="${parsed}". Expected a multiple of 4 between 32 and 256 (e.g. 64, 96, 128).`);
      }
      size = parsed;
    } else if (arg.startsWith('--only=')) {
      const raw = arg.slice('--only='.length);
      const parts = raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (parts.includes('all') || parts.length === 0) {
        targets = new Set<TargetName>(ALL_TARGETS);
      } else {
        targets = new Set<TargetName>();
        for (const p of parts) {
          if (p === 'base' || p === 'idle' || p === 'walk' || p === 'attack') targets.add(p);
          else throw new Error(`Invalid --only target "${p}". Expected base, idle, walk, attack, or all.`);
        }
      }
    }
  }

  if (!name) {
    throw new Error('Missing required flag --name=<id> (e.g. --name=paladin).');
  }
  if (!desc) {
    throw new Error('Missing required flag --desc="<description>" (e.g. --desc="knight wearing gold armor, blue cape, holding shield and sword").');
  }

  return { name, desc, size, targets, force };
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function stitchAtlas(
  motion: MotionName,
  framesByDir: Map<DirName, Buffer[]>,
  size: number,
  outputDir: string,
): Promise<string> {
  await fs.mkdir(outputDir, { recursive: true });
  const atlasW = size * COLS;
  const atlasH = size * ROWS;
  const outputPath = path.join(outputDir, `${motion}.png`);

  const composites: OverlayOptions[] = [];
  for (let row = 0; row < DIRECTIONS.length; row++) {
    const dir = DIRECTIONS[row];
    const rowFrames = framesByDir.get(dir)!;
    for (let col = 0; col < COLS; col++) {
      composites.push({
        input: rowFrames[col],
        left: col * size,
        top: row * size,
      });
    }
  }

  await sharp({
    create: {
      width: atlasW,
      height: atlasH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .png({ compressionLevel: 9, palette: false })
    .toFile(outputPath);

  const meta = await sharp(outputPath).metadata();
  if (meta.width !== atlasW || meta.height !== atlasH) {
    throw new Error(`Atlas dimension mismatch: got ${meta.width}x${meta.height}, expected ${atlasW}x${atlasH}`);
  }
  return outputPath;
}

async function main(): Promise<void> {
  const cli = parseCliArgs();
  const traits = parseCharacterDescription(cli.desc);

  const charCacheDir = path.resolve(process.cwd(), '.cache/characters', cli.name);
  const outputDir = path.resolve(process.cwd(), 'public/sprites', cli.name);
  const atlasW = cli.size * COLS;
  const atlasH = cli.size * ROWS;

  console.log('====================================================================');
  console.log(`  AETHERIA — Local 8-POV Modular Character Generator (${cli.name})`);
  console.log('====================================================================');
  console.log(`Prompt:     "${cli.desc}"`);
  console.log(`Frame Size: ${cli.size}x${cli.size}px -> Atlas ${atlasW}x${atlasH}px (4 cols x 8 rows)`);
  console.log(`Targets:    ${Array.from(cli.targets).join(', ')} (force=${cli.force})`);
  console.log(
    `Traits:     species=${traits.species}, outfit=${traits.outfit}, weapon=${traits.weapon}, offhand=${traits.offhand}, headgear=${traits.headgear}, cape=${traits.hasCape}, horns=${traits.hasHorns}`,
  );
  console.log(
    `Palette:    armor=${traits.armorRamp.base}, cape=${traits.capeRamp.base}, hair=${traits.hairRamp.base}, weapon=${traits.weaponRamp.base}, outline=${traits.outlineHex}\n`,
  );

  // 1. Base static stances (8 POVs)
  if (cli.targets.has('base')) {
    const baseDir = path.join(charCacheDir, 'base');
    await fs.mkdir(baseDir, { recursive: true });
    let generated = 0;
    let cached = 0;

    for (const dir of DIRECTIONS) {
      const fp = path.join(baseDir, `${dir}.png`);
      if (!cli.force && (await fileExists(fp))) {
        cached++;
        continue;
      }
      const png = await renderModularFramePng(traits, dir, 'base', 0, cli.size);
      await fs.writeFile(fp, png);
      generated++;
    }
    console.log(
      `  [BASE]   .cache/characters/${cli.name}/base/ -> ${generated} generated, ${cached} cached`,
    );
  }

  // 2. Strictly isolated motion sheets (`idle`, `walk`, `attack`)
  const motions: MotionName[] = ['idle', 'walk', 'attack'];
  for (const motion of motions) {
    if (!cli.targets.has(motion)) continue;

    const motionDir = path.join(charCacheDir, motion);
    await fs.mkdir(motionDir, { recursive: true });
    const framesByDir = new Map<DirName, Buffer[]>();
    let generated = 0;
    let cached = 0;

    for (const dir of DIRECTIONS) {
      const rowBufs: Buffer[] = [];
      for (let col = 0; col < COLS; col++) {
        const fp = path.join(motionDir, `${dir}_${col}.png`);
        if (!cli.force && (await fileExists(fp))) {
          rowBufs.push(await fs.readFile(fp));
          cached++;
        } else {
          const png = await renderModularFramePng(traits, dir, motion, col, cli.size);
          await fs.writeFile(fp, png);
          rowBufs.push(png);
          generated++;
        }
      }
      framesByDir.set(dir, rowBufs);
    }

    const outPath = await stitchAtlas(motion, framesByDir, cli.size, outputDir);
    console.log(
      `  [${motion.toUpperCase().padEnd(6)}] ${path.relative(process.cwd(), outPath)} (${atlasW}x${atlasH}px, 32 frames: ${generated} new, ${cached} cached)`,
    );
  }

  console.log('\n====================================================================');
  console.log(`  DONE! Character "${cli.name}" ready in public/sprites/${cli.name}/`);
  console.log('====================================================================');
}

main().catch((err) => {
  console.error('\n[ERROR]', err instanceof Error ? err.message : err);
  process.exit(1);
});

