import type { CharacterAtlasSet, GameAssets, MotionName, SpriteSheetAsset } from '../assets/PixelArtGenerator';
import { OUTLINES, PALETTE, type Ramp4 } from '../assets/Palette';
import { createPixelCanvas, PixelPainter } from '../assets/PixelCanvas';
import {
  ALL_MOTIONS,
  buildGridTexture,
  loadCharacterAtlasSet,
  type SpriteSheetOptions,
} from '../assets/SpriteSheetLoader';

export type MonsterArchetypeId =
  | 'meadow_slime'
  | 'forest_goblin'
  | 'wild_boar'
  | 'goblin_archer'
  | 'shadow_wolf'
  | 'hobgoblin_marauder'
  | 'moss_treant'
  | 'venom_spider'
  | 'skeleton_knight'
  | 'flame_cultist'
  | 'orc_berserker'
  | 'orc_warlord'
  | 'crystal_golem'
  | 'storm_wraith'
  | 'ancient_highland_guardian'
  | 'ash_stalker'
  | 'magma_golem'
  | 'cinder_wraith'
  | 'ignis_overlord';

export type MonsterBehavior =
  | 'melee'
  | 'charger'
  | 'ranged'
  | 'tank-aoe'
  | 'boss-warlord'
  | 'boss-guardian'
  | 'boss-ignis';

export type EnemyProjectileKind = 'arrow' | 'poison' | 'fireball' | 'lightning';

export interface MonsterArchetypeDef {
  id: MonsterArchetypeId;
  name: string;
  zoneKey: '0,-1' | '1,0' | '0,1' | '-1,0' | '-1,1';
  zoneTier: 1 | 2 | 3 | 4 | 5;
  minLevel: number;
  maxLevel: number;
  behavior: MonsterBehavior;
  projectileKind?: EnemyProjectileKind;
  isBoss?: boolean;
  maxHp: number;
  maxBreak: number;
  def: number;
  attackDamage: number;
  moveSpeed: number;
  attackRange: number;
  expReward: number;
  worldHeight: number;
  radius: number;
  /** Exact folder name inside `public/sprites/<spriteFolder>/` for automatic manual PNG detection */
  spriteFolder: string;
}

export const MONSTER_ARCHETYPES: Record<MonsterArchetypeId, MonsterArchetypeDef> = {
  // === EMERALD MEADOW (0, -1) · LV. 1–10 (Starter Tier · ~250–600 CP) ===
  meadow_slime: {
    id: 'meadow_slime',
    name: 'Meadow Slime',
    zoneKey: '0,-1',
    zoneTier: 1,
    minLevel: 1,
    maxLevel: 3,
    behavior: 'melee',
    maxHp: 210,
    maxBreak: 48,
    def: 5,
    attackDamage: 44,
    moveSpeed: 3.1,
    attackRange: 1.9,
    expReward: 32,
    worldHeight: 1.25,
    radius: 0.54,
    spriteFolder: 'meadow-slime',
  },
  forest_goblin: {
    id: 'forest_goblin',
    name: 'Forest Goblin',
    zoneKey: '0,-1',
    zoneTier: 1,
    minLevel: 4,
    maxLevel: 6,
    behavior: 'melee',
    maxHp: 340,
    maxBreak: 64,
    def: 9,
    attackDamage: 68,
    moveSpeed: 4.3,
    attackRange: 2.05,
    expReward: 48,
    worldHeight: 1.85,
    radius: 0.56,
    spriteFolder: 'goblin',
  },
  wild_boar: {
    id: 'wild_boar',
    name: 'Wild Boar',
    zoneKey: '0,-1',
    zoneTier: 1,
    minLevel: 6,
    maxLevel: 8,
    behavior: 'charger',
    maxHp: 485,
    maxBreak: 84,
    def: 14,
    attackDamage: 84,
    moveSpeed: 3.85,
    attackRange: 6.5,
    expReward: 64,
    worldHeight: 1.65,
    radius: 0.68,
    spriteFolder: 'wild-boar',
  },
  goblin_archer: {
    id: 'goblin_archer',
    name: 'Goblin Archer',
    zoneKey: '0,-1',
    zoneTier: 1,
    minLevel: 8,
    maxLevel: 10,
    behavior: 'ranged',
    projectileKind: 'arrow',
    maxHp: 420,
    maxBreak: 68,
    def: 11,
    attackDamage: 78,
    moveSpeed: 3.7,
    attackRange: 11.0,
    expReward: 74,
    worldHeight: 1.9,
    radius: 0.54,
    spriteFolder: 'goblin-archer',
  },

  // === WHISPERING WOODS (1, 0) · LV. 11–20 (Mid-Early Tier · ~1,100–1,900 CP) ===
  shadow_wolf: {
    id: 'shadow_wolf',
    name: 'Shadow Wolf',
    zoneKey: '1,0',
    zoneTier: 2,
    minLevel: 11,
    maxLevel: 14,
    behavior: 'charger',
    maxHp: 980,
    maxBreak: 118,
    def: 24,
    attackDamage: 125,
    moveSpeed: 5.0,
    attackRange: 6.8,
    expReward: 125,
    worldHeight: 1.72,
    radius: 0.64,
    spriteFolder: 'shadow-wolf',
  },
  hobgoblin_marauder: {
    id: 'hobgoblin_marauder',
    name: 'Hobgoblin Marauder',
    zoneKey: '1,0',
    zoneTier: 2,
    minLevel: 14,
    maxLevel: 16,
    behavior: 'melee',
    maxHp: 1380,
    maxBreak: 145,
    def: 32,
    attackDamage: 148,
    moveSpeed: 4.05,
    attackRange: 2.25,
    expReward: 158,
    worldHeight: 2.25,
    radius: 0.72,
    spriteFolder: 'hobgoblin-marauder',
  },
  moss_treant: {
    id: 'moss_treant',
    name: 'Moss Treant',
    zoneKey: '1,0',
    zoneTier: 2,
    minLevel: 16,
    maxLevel: 18,
    behavior: 'tank-aoe',
    maxHp: 1960,
    maxBreak: 180,
    def: 46,
    attackDamage: 168,
    moveSpeed: 2.75,
    attackRange: 3.2,
    expReward: 195,
    worldHeight: 2.95,
    radius: 0.94,
    spriteFolder: 'moss-treant',
  },
  venom_spider: {
    id: 'venom_spider',
    name: 'Venom Spider',
    zoneKey: '1,0',
    zoneTier: 2,
    minLevel: 18,
    maxLevel: 20,
    behavior: 'ranged',
    projectileKind: 'poison',
    maxHp: 1290,
    maxBreak: 125,
    def: 28,
    attackDamage: 156,
    moveSpeed: 4.1,
    attackRange: 10.5,
    expReward: 210,
    worldHeight: 1.65,
    radius: 0.68,
    spriteFolder: 'venom-spider',
  },

  // === CRIMSON RUINS (0, 1) · LV. 21–30 (Mid-High Tier · ~2,600–3,500 CP + Zone Boss) ===
  skeleton_knight: {
    id: 'skeleton_knight',
    name: 'Skeleton Knight',
    zoneKey: '0,1',
    zoneTier: 3,
    minLevel: 21,
    maxLevel: 24,
    behavior: 'melee',
    maxHp: 2920,
    maxBreak: 200,
    def: 65,
    attackDamage: 235,
    moveSpeed: 3.85,
    attackRange: 2.2,
    expReward: 265,
    worldHeight: 2.22,
    radius: 0.64,
    spriteFolder: 'skeleton-knight',
  },
  flame_cultist: {
    id: 'flame_cultist',
    name: 'Flame Cultist',
    zoneKey: '0,1',
    zoneTier: 3,
    minLevel: 24,
    maxLevel: 27,
    behavior: 'ranged',
    projectileKind: 'fireball',
    maxHp: 2600,
    maxBreak: 175,
    def: 44,
    attackDamage: 265,
    moveSpeed: 3.6,
    attackRange: 12.0,
    expReward: 310,
    worldHeight: 2.15,
    radius: 0.58,
    spriteFolder: 'flame-cultist',
  },
  orc_berserker: {
    id: 'orc_berserker',
    name: 'Orc Berserker',
    zoneKey: '0,1',
    zoneTier: 3,
    minLevel: 27,
    maxLevel: 29,
    behavior: 'melee',
    maxHp: 4120,
    maxBreak: 235,
    def: 60,
    attackDamage: 295,
    moveSpeed: 4.5,
    attackRange: 2.4,
    expReward: 365,
    worldHeight: 2.55,
    radius: 0.82,
    spriteFolder: 'orc-berserker',
  },
  orc_warlord: {
    id: 'orc_warlord',
    name: 'Orc Warlord',
    zoneKey: '0,1',
    zoneTier: 3,
    minLevel: 30,
    maxLevel: 30,
    behavior: 'boss-warlord',
    isBoss: true,
    maxHp: 28500,
    maxBreak: 460,
    def: 92,
    attackDamage: 460,
    moveSpeed: 3.65,
    attackRange: 4.0,
    expReward: 1250,
    worldHeight: 4.7,
    radius: 1.42,
    spriteFolder: 'boss-orc-horn',
  },

  // === MISTY HIGHLANDS (-1, 0) · LV. 31–40 (High Tier · ~5,400–6,000+ CP + World Boss) ===
  crystal_golem: {
    id: 'crystal_golem',
    name: 'Crystal Golem',
    zoneKey: '-1,0',
    zoneTier: 4,
    minLevel: 31,
    maxLevel: 35,
    behavior: 'tank-aoe',
    maxHp: 7950,
    maxBreak: 315,
    def: 98,
    attackDamage: 420,
    moveSpeed: 2.95,
    attackRange: 3.35,
    expReward: 540,
    worldHeight: 3.2,
    radius: 1.02,
    spriteFolder: 'crystal-golem',
  },
  storm_wraith: {
    id: 'storm_wraith',
    name: 'Storm Wraith',
    zoneKey: '-1,0',
    zoneTier: 4,
    minLevel: 35,
    maxLevel: 38,
    behavior: 'ranged',
    projectileKind: 'lightning',
    maxHp: 6750,
    maxBreak: 270,
    def: 72,
    attackDamage: 460,
    moveSpeed: 4.4,
    attackRange: 12.8,
    expReward: 620,
    worldHeight: 2.45,
    radius: 0.68,
    spriteFolder: 'storm-wraith',
  },
  ancient_highland_guardian: {
    id: 'ancient_highland_guardian',
    name: 'Ancient Highland Guardian',
    zoneKey: '-1,0',
    zoneTier: 4,
    minLevel: 40,
    maxLevel: 40,
    behavior: 'boss-guardian',
    isBoss: true,
    maxHp: 54000,
    maxBreak: 610,
    def: 134,
    attackDamage: 690,
    moveSpeed: 3.45,
    attackRange: 4.5,
    expReward: 2200,
    worldHeight: 5.0,
    radius: 1.55,
    spriteFolder: 'ancient-highland-guardian',
  },

  // === OBSIDIAN CALDERA (-1, 1) · LV. 41–50 (Endgame Volcanic Tier · ~8,600+ CP + Zone Boss) ===
  ash_stalker: {
    id: 'ash_stalker',
    name: 'Ash Stalker',
    zoneKey: '-1,1',
    zoneTier: 5,
    minLevel: 41,
    maxLevel: 43,
    behavior: 'charger',
    maxHp: 11200,
    maxBreak: 340,
    def: 112,
    attackDamage: 540,
    moveSpeed: 5.1,
    attackRange: 7.0,
    expReward: 840,
    worldHeight: 1.85,
    radius: 0.68,
    spriteFolder: 'ash-stalker',
  },
  magma_golem: {
    id: 'magma_golem',
    name: 'Magma Golem',
    zoneKey: '-1,1',
    zoneTier: 5,
    minLevel: 44,
    maxLevel: 46,
    behavior: 'tank-aoe',
    maxHp: 14800,
    maxBreak: 410,
    def: 148,
    attackDamage: 610,
    moveSpeed: 2.95,
    attackRange: 3.45,
    expReward: 980,
    worldHeight: 3.25,
    radius: 1.05,
    spriteFolder: 'magma-golem',
  },
  cinder_wraith: {
    id: 'cinder_wraith',
    name: 'Cinder Wraith',
    zoneKey: '-1,1',
    zoneTier: 5,
    minLevel: 47,
    maxLevel: 49,
    behavior: 'ranged',
    projectileKind: 'fireball',
    maxHp: 12600,
    maxBreak: 320,
    def: 108,
    attackDamage: 640,
    moveSpeed: 4.3,
    attackRange: 13.0,
    expReward: 1080,
    worldHeight: 2.55,
    radius: 0.68,
    spriteFolder: 'cinder-wraith',
  },
  ignis_overlord: {
    id: 'ignis_overlord',
    name: 'Ignis Overlord',
    zoneKey: '-1,1',
    zoneTier: 5,
    minLevel: 50,
    maxLevel: 50,
    behavior: 'boss-ignis',
    isBoss: true,
    maxHp: 88000,
    maxBreak: 760,
    def: 176,
    attackDamage: 860,
    moveSpeed: 3.6,
    attackRange: 4.6,
    expReward: 3800,
    worldHeight: 5.2,
    radius: 1.58,
    spriteFolder: 'ignis-overlord',
  },
};

export const ALL_MONSTER_ARCHETYPE_IDS = Object.keys(MONSTER_ARCHETYPES) as MonsterArchetypeId[];

// ============================================================================
// PROCEDURAL 64x64 HD-2D PIXEL-ART MONSTER SILHOUETTE GENERATOR (CACHED)
// ============================================================================

const RAMP_SLIME: Ramp4 = { deep: '#0e4729', mid: '#1d7d47', base: '#38c770', light: '#7ef2a6', spec: '#d9ffe6' };
const RAMP_BOAR: Ramp4 = { deep: '#24150e', mid: '#472a1c', base: '#6e432e', light: '#996449', spec: '#c99375' };
const RAMP_WOLF: Ramp4 = { deep: '#121526', mid: '#232a47', base: '#3b4570', light: '#6473a8', spec: '#a8b7e6' };
const RAMP_HOB: Ramp4 = { deep: '#3b1414', mid: '#6e2320', base: '#a63a30', light: '#d66254', spec: '#ff9e8f' };
const RAMP_BARK: Ramp4 = { deep: '#241810', mid: '#452f1e', base: '#6b4b32', light: '#946e4e', spec: '#bf9975' };
const RAMP_MOSS: Ramp4 = { deep: '#14381e', mid: '#266133', base: '#41944c', light: '#74c975', spec: '#b9f5b0' };
const RAMP_SPIDER: Ramp4 = { deep: '#120e1a', mid: '#241c33', base: '#3d3054', light: '#655185', spec: '#a08ac4' };
const RAMP_BONE: Ramp4 = { deep: '#5c5852', mid: '#8f8a80', base: '#c7c1b4', light: '#eae4d5', spec: '#ffffff' };
const RAMP_CULTIST: Ramp4 = { deep: '#360c14', mid: '#691724', base: '#a62636', light: '#e04f58', spec: '#ff9c9e' };
const RAMP_CRYSTAL: Ramp4 = { deep: '#2b1a5c', mid: '#51329e', base: '#7d54e0', light: '#b18eff', spec: '#e3d4ff' };
const RAMP_CYAN: Ramp4 = { deep: '#0e3c5c', mid: '#1b6d9e', base: '#36a8e0', light: '#7ee0ff', spec: '#d9f8ff' };
const RAMP_ORC_SKIN: Ramp4 = { deep: '#1f3618', mid: '#385e29', base: '#578c3d', light: '#81ba5f', spec: '#b8e897' };

const atlasCache = new Map<MonsterArchetypeId, CharacterAtlasSet>();

function buildProceduralMonsterAtlas(id: MonsterArchetypeId): CharacterAtlasSet {
  const fw = 64;
  const fh = 64;
  const cols = 4;
  const rows = 8;
  const result = {} as CharacterAtlasSet;

  for (const motion of ALL_MOTIONS) {
    const sw = fw * cols;
    const sh = fh * rows;
    const { canvas, ctx } = createPixelCanvas(sw, sh);
    const p = new PixelPainter(ctx, sw, sh);

    for (let dir = 0; dir < rows; dir++) {
      const flip = dir === 2 || dir === 3 || dir === 1 ? -1 : 1;
      for (let col = 0; col < cols; col++) {
        p.setCell(col, dir, fw, fh);
        paintMonsterCell(p, id, motion, col, flip);
        p.outlineCell(OUTLINES.indigo);
      }
    }

    p.flush();
    const asset: SpriteSheetAsset = {
      texture: buildGridTexture(canvas, cols, rows),
      cols,
      rows,
      frameWidth: fw,
      frameHeight: fh,
      source: 'procedural',
    };
    result[motion] = asset;
  }

  return result;
}

function paintMonsterCell(
  p: PixelPainter,
  id: MonsterArchetypeId,
  motion: MotionName,
  col: number,
  flip: number,
): void {
  const cx = 32;
  const baseY = 58;
  const isAtk = motion === 'attack';
  const isWalk = motion === 'walk';
  const bob = isWalk ? [0, -3, 0, -2][col] : isAtk ? [0, -2, 2, 0][col] : [0, -1, -2, -1][col];
  const lunge = isAtk && col >= 1 ? flip * (col === 2 ? 5 : 2) : 0;

  if (id === 'meadow_slime') {
    const squashX = isWalk || isAtk ? [15, 13, 17, 14][col] : [14, 15, 16, 15][col];
    const squashY = isWalk || isAtk ? [10, 14, 9, 12][col] : [11, 10, 9, 10][col];
    p.shadedEllipse(cx + lunge, baseY - squashY + bob, squashX, squashY, RAMP_SLIME, true);
    p.rect(cx - 5 + lunge, baseY - squashY - 2 + bob, 3, 3, '#10291a');
    p.rect(cx + 3 + lunge, baseY - squashY - 2 + bob, 3, 3, '#10291a');
    p.px(cx - 5 + lunge, baseY - squashY - 2 + bob, '#ffffff');
    p.px(cx + 3 + lunge, baseY - squashY - 2 + bob, '#ffffff');
    p.ellipse(cx - 6 + lunge, baseY - squashY * 1.45 + bob, 3, 2, RAMP_SLIME.spec!);
    return;
  }

  if (id === 'wild_boar') {
    const legShift = isWalk ? [3, -3, 3, -3][col] : 0;
    p.shadedRect(cx - 12 + legShift, baseY - 10, 5, 10, RAMP_BOAR);
    p.shadedRect(cx + 7 - legShift, baseY - 10, 5, 10, RAMP_BOAR);
    p.shadedEllipse(cx + lunge, baseY - 18 + bob, 16, 11, RAMP_BOAR, true);
    // Bristled spine ridge
    p.shadedPoly([[cx - 12 + lunge, baseY - 27 + bob], [cx + 2 + lunge, baseY - 33 + bob], [cx + 12 + lunge, baseY - 26 + bob]], RAMP_BOAR);
    // Snout & curved ivory tusks
    const headX = cx + flip * 12 + lunge;
    p.shadedEllipse(headX, baseY - 16 + bob, 7, 6, RAMP_BOAR);
    p.line(headX + flip * 4, baseY - 13 + bob, headX + flip * 11, baseY - 19 + bob, '#fff9e6', 2);
    p.rect(headX + flip * 2, baseY - 19 + bob, 2, 2, '#ff4545');
    return;
  }

  if (id === 'goblin_archer') {
    const legShift = isWalk ? [3, -2, -3, 2][col] : 0;
    p.shadedRect(cx - 6 + legShift, baseY - 11, 4, 11, PALETTE.leather);
    p.shadedRect(cx + 2 - legShift, baseY - 11, 4, 11, PALETTE.leather);
    p.shadedRect(cx - 8, baseY - 27 + bob, 16, 17, RAMP_MOSS, true);
    // Hooded goblin head & pointed ears
    p.shadedEllipse(cx, baseY - 35 + bob, 7, 7, RAMP_ORC_SKIN);
    p.shadedPoly([[cx - 11, baseY - 35 + bob], [cx - 6, baseY - 38 + bob], [cx - 6, baseY - 33 + bob]], RAMP_ORC_SKIN);
    p.shadedPoly([[cx + 11, baseY - 35 + bob], [cx + 6, baseY - 38 + bob], [cx + 6, baseY - 33 + bob]], RAMP_ORC_SKIN);
    p.shadedEllipse(cx, baseY - 39 + bob, 8, 4, RAMP_MOSS);
    p.rect(cx - 3, baseY - 35 + bob, 2, 2, '#ffdb4d');
    p.rect(cx + 2, baseY - 35 + bob, 2, 2, '#ffdb4d');
    // Curved bow held forward
    const bx = cx + flip * 12 + lunge;
    p.line(bx, baseY - 34 + bob, bx + flip * 4, baseY - 22 + bob, PALETTE.leather.light, 2);
    p.line(bx + flip * 4, baseY - 22 + bob, bx, baseY - 10 + bob, PALETTE.leather.light, 2);
    p.line(bx, baseY - 34 + bob, bx, baseY - 10 + bob, '#f2eadc', 1);
    if (isAtk) {
      p.line(bx - flip * 4, baseY - 22 + bob, bx + flip * 10, baseY - 22 + bob, '#ffe078', 2);
    }
    return;
  }

  if (id === 'shadow_wolf') {
    const stride = isWalk ? [4, -4, 4, -4][col] : 0;
    p.shadedRect(cx - 14 + stride, baseY - 13, 4, 13, RAMP_WOLF);
    p.shadedRect(cx + 10 - stride, baseY - 13, 4, 13, RAMP_WOLF);
    p.shadedEllipse(cx + lunge, baseY - 20 + bob, 16, 9, RAMP_WOLF, true);
    // Pointed wolf ears & glowing cyan eyes
    const hx = cx + flip * 13 + lunge;
    p.shadedEllipse(hx, baseY - 24 + bob, 7, 6, RAMP_WOLF);
    p.shadedPoly([[hx - 3, baseY - 28 + bob], [hx - 5, baseY - 36 + bob], [hx + 1, baseY - 29 + bob]], RAMP_WOLF);
    p.shadedPoly([[hx + 2, baseY - 28 + bob], [hx + 5, baseY - 36 + bob], [hx + 6, baseY - 28 + bob]], RAMP_WOLF);
    p.rect(hx + flip * 2, baseY - 25 + bob, 3, 2, '#62f2ff');
    // Flowing shadow tail
    p.shadedPoly([[cx - flip * 14, baseY - 21 + bob], [cx - flip * 24, baseY - 28 + bob], [cx - flip * 18, baseY - 17 + bob]], RAMP_WOLF);
    return;
  }

  if (id === 'hobgoblin_marauder' || id === 'orc_berserker') {
    const skin = id === 'hobgoblin_marauder' ? RAMP_HOB : RAMP_ORC_SKIN;
    const legShift = isWalk ? [3, -2, -3, 2][col] : 0;
    p.shadedRect(cx - 9 + legShift, baseY - 13, 7, 13, PALETTE.steel);
    p.shadedRect(cx + 2 - legShift, baseY - 13, 7, 13, PALETTE.steel);
    p.shadedRect(cx - 12, baseY - 33 + bob, 24, 21, PALETTE.steel, true);
    p.shadedEllipse(cx - 12, baseY - 30 + bob, 5, 5, RAMP_CULTIST);
    p.shadedEllipse(cx + 12, baseY - 30 + bob, 5, 5, RAMP_CULTIST);
    p.shadedEllipse(cx, baseY - 41 + bob, 8, 7, skin);
    p.rect(cx - 4, baseY - 42 + bob, 2, 2, '#ffea5c');
    p.rect(cx + 2, baseY - 42 + bob, 2, 2, '#ffea5c');
    // Heavy cleaver / war-axe
    const wx = cx + flip * 14 + lunge;
    p.line(wx, baseY - 22 + bob, wx + flip * 4, baseY - 46 + bob, PALETTE.leather.mid, 2);
    p.shadedRect(wx - 2 + flip * 3, baseY - 48 + bob, 11, 8, PALETTE.steel, true);
    return;
  }

  if (id === 'moss_treant') {
    // Towering gnarled trunk + glowing emerald moss canopy
    p.shadedRect(cx - 12, baseY - 12, 9, 12, RAMP_BARK);
    p.shadedRect(cx + 3, baseY - 12, 9, 12, RAMP_BARK);
    p.shadedRect(cx - 11, baseY - 38 + bob, 22, 28, RAMP_BARK, true);
    // Lush mossy crown
    p.shadedEllipse(cx, baseY - 44 + bob, 18, 12, RAMP_MOSS, true);
    p.shadedEllipse(cx - 13, baseY - 38 + bob, 8, 7, RAMP_MOSS);
    p.shadedEllipse(cx + 13, baseY - 38 + bob, 8, 7, RAMP_MOSS);
    // Glowing ancient eyes & forest core
    p.rect(cx - 5, baseY - 32 + bob, 3, 3, '#88ff9e');
    p.rect(cx + 2, baseY - 32 + bob, 3, 3, '#88ff9e');
    p.shadedEllipse(cx, baseY - 22 + bob, 4, 4, RAMP_SLIME);
    return;
  }

  if (id === 'venom_spider') {
    const legLift = isWalk ? [0, -3, 0, -2][col] : 0;
    // 6 arched arachnid legs
    for (let i = -1; i <= 1; i++) {
      const ly = baseY - 14 + i * 3 + bob;
      p.line(cx - 8, ly, cx - 22, ly - 5 + legLift, RAMP_SPIDER.base, 2);
      p.line(cx - 22, ly - 5 + legLift, cx - 26, baseY - 2, RAMP_SPIDER.deep, 2);
      p.line(cx + 8, ly, cx + 22, ly - 5 - legLift, RAMP_SPIDER.base, 2);
      p.line(cx + 22, ly - 5 - legLift, cx + 26, baseY - 2, RAMP_SPIDER.deep, 2);
    }
    p.shadedEllipse(cx, baseY - 20 + bob, 13, 10, RAMP_SPIDER, true);
    // Glowing toxic abdomen markings + venomous eyes
    p.shadedEllipse(cx, baseY - 23 + bob, 6, 4, RAMP_SLIME);
    p.rect(cx - 5, baseY - 15 + bob, 2, 2, '#7aff62');
    p.rect(cx - 1, baseY - 14 + bob, 2, 2, '#7aff62');
    p.rect(cx + 3, baseY - 15 + bob, 2, 2, '#7aff62');
    return;
  }

  if (id === 'skeleton_knight') {
    const legShift = isWalk ? [3, -2, -3, 2][col] : 0;
    p.shadedRect(cx - 6 + legShift, baseY - 13, 4, 13, RAMP_BONE);
    p.shadedRect(cx + 2 - legShift, baseY - 13, 4, 13, RAMP_BONE);
    p.shadedRect(cx - 9, baseY - 31 + bob, 18, 18, PALETTE.steel, true);
    // Ivory skull with glowing crimson eyes
    p.shadedEllipse(cx, baseY - 40 + bob, 7, 7, RAMP_BONE);
    p.rect(cx - 4, baseY - 41 + bob, 3, 3, '#1a0c14');
    p.rect(cx + 1, baseY - 41 + bob, 3, 3, '#1a0c14');
    p.px(cx - 3, baseY - 40 + bob, '#ff4d6a');
    p.px(cx + 2, baseY - 40 + bob, '#ff4d6a');
    // Shield & Longsword
    p.shadedRect(cx - flip * 14, baseY - 30 + bob, 8, 13, PALETTE.steel);
    p.line(cx + flip * 12 + lunge, baseY - 22 + bob, cx + flip * 18 + lunge, baseY - 46 + bob, PALETTE.steel.light, 3);
    return;
  }

  if (id === 'flame_cultist') {
    p.shadedPoly([[cx - 11, baseY - 34 + bob], [cx + 11, baseY - 34 + bob], [cx + 15, baseY - 3], [cx - 15, baseY - 3]], RAMP_CULTIST, true);
    p.shadedRect(cx - 3, baseY - 32 + bob, 6, 26, PALETTE.gold);
    // Pointed cultist hood with blazing eyes
    p.shadedPoly([[cx - 9, baseY - 34 + bob], [cx, baseY - 52 + bob], [cx + 9, baseY - 34 + bob]], RAMP_CULTIST);
    p.rect(cx - 4, baseY - 39 + bob, 8, 4, '#1c0a0d');
    p.px(cx - 2, baseY - 38 + bob, '#ffae38');
    p.px(cx + 2, baseY - 38 + bob, '#ffae38');
    // Blazing fire orb in outstretched hand
    p.shadedEllipse(cx + flip * 14 + lunge, baseY - 26 + bob, 5, 5, PALETTE.gold);
    p.ellipse(cx + flip * 14 + lunge, baseY - 26 + bob, 3, 3, '#fff9c4');
    return;
  }

  if (id === 'crystal_golem') {
    p.shadedRect(cx - 12, baseY - 14, 9, 14, RAMP_CRYSTAL);
    p.shadedRect(cx + 3, baseY - 14, 9, 14, RAMP_CRYSTAL);
    p.shadedPoly([[cx - 16, baseY - 40 + bob], [cx + 16, baseY - 40 + bob], [cx + 11, baseY - 13 + bob], [cx - 11, baseY - 13 + bob]], RAMP_CRYSTAL, true);
    // Crystalline shoulder spikes & glowing cyan core
    p.shadedPoly([[cx - 17, baseY - 36 + bob], [cx - 22, baseY - 52 + bob], [cx - 8, baseY - 40 + bob]], RAMP_CYAN);
    p.shadedPoly([[cx + 17, baseY - 36 + bob], [cx + 22, baseY - 52 + bob], [cx + 8, baseY - 40 + bob]], RAMP_CYAN);
    p.shadedEllipse(cx, baseY - 27 + bob, 5, 6, RAMP_CYAN);
    p.rect(cx - 4, baseY - 44 + bob, 8, 4, '#8af4ff');
    return;
  }

  if (id === 'storm_wraith') {
    const hover = Math.round(Math.sin(col * Math.PI * 0.5) * 3);
    p.shadedPoly([[cx - 12, baseY - 42 + hover], [cx + 12, baseY - 42 + hover], [cx + 8, baseY - 14 + hover], [cx, baseY - 6 + hover], [cx - 8, baseY - 14 + hover]], RAMP_WOLF, true);
    p.shadedEllipse(cx, baseY - 46 + hover, 9, 8, RAMP_CYAN);
    p.rect(cx - 4, baseY - 46 + hover, 3, 2, '#ffffff');
    p.rect(cx + 2, baseY - 46 + hover, 3, 2, '#ffffff');
    // Crackling lightning arcs
    p.line(cx - 16, baseY - 34 + hover, cx - 10, baseY - 24 + hover, '#7ef4ff', 2);
    p.line(cx + 16, baseY - 34 + hover, cx + 10, baseY - 24 + hover, '#7ef4ff', 2);
    return;
  }

  // ancient_highland_guardian (Lv. 40 World Boss Titan!)
  p.shadedRect(cx - 14, baseY - 16, 10, 16, PALETTE.steel);
  p.shadedRect(cx + 4, baseY - 16, 10, 16, PALETTE.steel);
  p.shadedPoly([[cx - 20, baseY - 46 + bob], [cx + 20, baseY - 46 + bob], [cx + 14, baseY - 15 + bob], [cx - 14, baseY - 15 + bob]], RAMP_CRYSTAL, true);
  p.shadedRect(cx - 16, baseY - 45 + bob, 32, 4, PALETTE.gold);
  // Crowned crystal horns & radiant storm core
  p.shadedPoly([[cx - 10, baseY - 46 + bob], [cx - 18, baseY - 61 + bob], [cx - 3, baseY - 48 + bob]], RAMP_CYAN);
  p.shadedPoly([[cx + 10, baseY - 46 + bob], [cx + 18, baseY - 61 + bob], [cx + 3, baseY - 48 + bob]], RAMP_CYAN);
  p.shadedEllipse(cx, baseY - 31 + bob, 7, 8, RAMP_CYAN);
  p.ellipse(cx, baseY - 31 + bob, 4, 4, '#ffffff');
  p.rect(cx - 6, baseY - 51 + bob, 12, 4, '#ffe878');
}

/**
 * Preloads all 15 Monster & Boss sprite atlases from `public/sprites/<spriteFolder>/`
 * using `/sprites/manifest.json` for zero-404 auto-detection:
 * - Monsters with manual `.png` sheets load into a shared GPU cache (with partial-animation reuse).
 * - Monsters without manual `.png` folders yet seamlessly build & cache procedural 8-POV atlases.
 */
export async function preloadAllMonsterAtlases(
  options?: SpriteSheetOptions,
): Promise<Record<MonsterArchetypeId, CharacterAtlasSet>> {
  const entries = await Promise.all(
    ALL_MONSTER_ARCHETYPE_IDS.map(async (id) => {
      const def = MONSTER_ARCHETYPES[id];
      const atlas = await loadCharacterAtlasSet(
        def.spriteFolder,
        () => buildProceduralMonsterAtlas(id),
        options,
      );
      atlasCache.set(id, atlas);
      return [id, atlas] as const;
    }),
  );

  return Object.fromEntries(entries) as Record<MonsterArchetypeId, CharacterAtlasSet>;
}

/** Resolves the shared Sprite Atlas for any of the 15 monster archetypes (manual PNG or cached procedural) */
export function getMonsterAtlas(id: MonsterArchetypeId, assets: GameAssets): CharacterAtlasSet {
  const preloaded = assets.monsters?.[id];
  if (preloaded) return preloaded;

  let cached = atlasCache.get(id);
  if (!cached) {
    cached = buildProceduralMonsterAtlas(id);
    atlasCache.set(id, cached);
  }
  return cached;
}
