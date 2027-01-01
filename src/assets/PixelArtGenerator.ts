import * as THREE from 'three';
import {
  loadCharacterAtlasSet,
  loadSpriteManifest,
  type CharacterAtlasSet,
  type MotionName,
  type SpriteSheetAsset,
} from './SpriteSheetLoader';
import {
  createArcherAtlasSet64,
  createKnightAtlasSet64,
  createMageAtlasSet64,
} from './CharacterSpritePainter';
import {
  generateEnvironmentAssets,
  type EnvironmentAssets,
  type PBRPixelTileset,
} from './EnvironmentTexturePainter';
import { generateVfxAssets, type VfxAssets } from './VfxTexturePainter';
import { pixelFxManager } from '../vfx/PixelFxManager';
import { EnvironmentAssetLoader } from '../world/EnvironmentAssetLoader';
import type { JobType } from '../systems/SkillsSystem';
import {
  NPC_SPRITE_FOLDERS,
  preloadAllNPCAtlases,
  type NPCRole,
} from '../entities/NPC';
import {
  ALL_MONSTER_ARCHETYPE_IDS,
  MONSTER_ARCHETYPES,
  preloadAllMonsterAtlases,
  type MonsterArchetypeId,
} from '../systems/EnemyRegistry';

export type {
  CharacterAtlasSet,
  EnvironmentAssets,
  MotionName,
  PBRPixelTileset,
  SpriteSheetAsset,
  VfxAssets,
};

/** Exact `public/sprites/{folder}/` mapping for every playable job */
export const JOB_SPRITE_FOLDERS: Record<JobType, string> = {
  warrior: 'warrior',
  mage: 'mage',
  archer: 'archer',
  silat: 'pendekar',
  support: 'cleric',
  assassin: 'assassin',
};

/** Baseline count of sprite sheets when manifest is unavailable */
export const EXPECTED_SPRITE_SHEETS = 24;

export interface GameAssets {
  sprites: {
    warrior: CharacterAtlasSet;
    mage: CharacterAtlasSet;
    archer: CharacterAtlasSet;
    silat: CharacterAtlasSet;
    support: CharacterAtlasSet;
    assassin: CharacterAtlasSet;
    goblin: CharacterAtlasSet;
    minotaur: CharacterAtlasSet;
  };
  /** Preloaded Town NPC 8-direction atlases (`merchant`, `blacksmith`, `quest`) */
  npcs: Record<NPCRole, CharacterAtlasSet>;
  /** Preloaded Monster & Boss 8-direction atlases (manual PNGs or cached procedural fallback) */
  monsters: Record<MonsterArchetypeId, CharacterAtlasSet>;
  env: EnvironmentAssets;
  envManual: EnvironmentAssetLoader;
  vfx: VfxAssets;
}

export interface AssetLoadCallbacks {
  /** Fires dynamically as each PNG sprite sheet finishes downloading via THREE.LoadingManager */
  onSpriteProgress?: (loaded: number, total: number, url: string) => void;
  /** Fires right before procedural environment & VFX textures are generated */
  onProceduralStart?: () => void;
}

/**
 * Loads all native 8-POV motion atlases from `public/sprites/{folder}/{motion}.png`
 * across Playable Jobs, Town NPCs, and all 15 Monsters/Bosses using `/sprites/manifest.json`
 * (zero 404 console errors for missing sheets), along with environment assets and pixel VFX.
 */
export async function loadGameAssets(callbacks?: AssetLoadCallbacks): Promise<GameAssets> {
  // Fetch manifest once upfront so progress totals are accurate and missing folders incur zero 404s
  const manifest = await loadSpriteManifest();
  let expectedSprites = EXPECTED_SPRITE_SHEETS;
  if (manifest) {
    const activeFolders = new Set<string>([
      ...Object.values(JOB_SPRITE_FOLDERS),
      ...Object.values(NPC_SPRITE_FOLDERS),
      ...ALL_MONSTER_ARCHETYPE_IDS.map((id) => MONSTER_ARCHETYPES[id].spriteFolder),
    ]);
    let manifestCount = 0;
    for (const folder of activeFolders) {
      manifestCount += (manifest[folder] ?? []).length;
    }
    if (manifestCount > 0) {
      expectedSprites = manifestCount;
    }
  }

  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, itemsLoaded, itemsTotal) => {
    const total = Math.max(expectedSprites, itemsTotal);
    const loaded = Math.min(total, itemsLoaded);
    callbacks?.onSpriteProgress?.(loaded, total, url);
  };

  const loaderOpts = { manager };
  const envManual = new EnvironmentAssetLoader();

  const [warrior, mage, archer, silat, support, assassin, npcs, monsters] = await Promise.all([
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.warrior, createKnightAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.mage, createMageAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.archer, createArcherAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.silat, createKnightAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.support, createMageAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.assassin, createArcherAtlasSet64, loaderOpts),
    preloadAllNPCAtlases(loaderOpts),
    preloadAllMonsterAtlases(loaderOpts),
    envManual.preloadAll(),
  ]);

  // Log clean active sprite summary to browser console for easy verification
  const npcSummary = (Object.keys(NPC_SPRITE_FOLDERS) as NPCRole[]).map((role) => {
    const atlas = npcs[role];
    const folder = NPC_SPRITE_FOLDERS[role];
    return atlas.hasManualPng
      ? `${folder} [${(atlas.loadedPngMotions ?? []).join(', ')}]`
      : `${folder} (procedural)`;
  });
  const manualMonsters: string[] = [];
  const proceduralMonsters: string[] = [];
  for (const id of ALL_MONSTER_ARCHETYPE_IDS) {
    const def = MONSTER_ARCHETYPES[id];
    const atlas = monsters[id];
    if (atlas.hasManualPng) {
      manualMonsters.push(`${def.name} (${def.spriteFolder}: ${(atlas.loadedPngMotions ?? []).join(', ')})`);
    } else {
      proceduralMonsters.push(`${def.name} (${def.spriteFolder})`);
    }
  }
  console.info('[SpriteRegistry] Town NPCs:', npcSummary);
  console.info(`[SpriteRegistry] Manual Monsters/Bosses (${manualMonsters.length}/${ALL_MONSTER_ARCHETYPE_IDS.length}):`, manualMonsters);
  if (proceduralMonsters.length > 0) {
    console.info(`[SpriteRegistry] Procedural Fallback Monsters (${proceduralMonsters.length}):`, proceduralMonsters);
  }

  callbacks?.onProceduralStart?.();
  pixelFxManager.prewarmCore();

  return {
    sprites: {
      warrior,
      mage,
      archer,
      silat,
      support,
      assassin,
      goblin: monsters.forest_goblin,
      minotaur: monsters.orc_warlord,
    },
    npcs,
    monsters,
    env: generateEnvironmentAssets(),
    envManual,
    vfx: generateVfxAssets(),
  };
}
