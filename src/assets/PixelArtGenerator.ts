import * as THREE from 'three';
import {
  loadCharacterAtlasSet,
  type CharacterAtlasSet,
  type MotionName,
  type SpriteSheetAsset,
} from './SpriteSheetLoader';
import {
  createArcherAtlasSet64,
  createGoblinAtlasSet64,
  createKnightAtlasSet64,
  createMageAtlasSet64,
  createMinotaurAtlasSet128,
} from './CharacterSpritePainter';
import {
  generateEnvironmentAssets,
  type EnvironmentAssets,
  type PBRPixelTileset,
} from './EnvironmentTexturePainter';
import { generateVfxAssets, type VfxAssets } from './VfxTexturePainter';
import { EnvironmentAssetLoader } from '../world/EnvironmentAssetLoader';
import type { JobType } from '../systems/SkillsSystem';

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
  assassin: 'rogue',
};

/** 8 character atlases (6 playable jobs + Goblin + Orc Boss) × 3 PNG motions (`idle`, `walk`, `attack`) */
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
 * Loads native 8-POV motion atlases from `public/sprites/{folder}/{motion}.png`
 * (`warrior`, `mage`, `archer`, `pendekar`, `cleric`, `rogue`, `goblin`, `boss-orc-horn`)
 * with 100% original HD colors preserved (zero color-tint fallbacks), along with
 * 64x64 PBR terrain tilesets, props, and pixel VFX.
 */
export async function loadGameAssets(callbacks?: AssetLoadCallbacks): Promise<GameAssets> {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, itemsLoaded, itemsTotal) => {
    const total = Math.max(EXPECTED_SPRITE_SHEETS, itemsTotal);
    const loaded = Math.min(total, itemsLoaded);
    callbacks?.onSpriteProgress?.(loaded, total, url);
  };

  const loaderOpts = { manager };
  const envManual = new EnvironmentAssetLoader();
  const [warrior, mage, archer, silat, support, assassin, goblin, minotaur] = await Promise.all([
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.warrior, createKnightAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.mage, createMageAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.archer, createArcherAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.silat, createKnightAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.support, createMageAtlasSet64, loaderOpts),
    loadCharacterAtlasSet(JOB_SPRITE_FOLDERS.assassin, createArcherAtlasSet64, loaderOpts),
    loadCharacterAtlasSet('goblin', createGoblinAtlasSet64, loaderOpts),
    loadCharacterAtlasSet('boss-orc-horn', createMinotaurAtlasSet128, loaderOpts),
    envManual.preloadAll(),
  ]);

  callbacks?.onProceduralStart?.();

  return {
    sprites: {
      warrior,
      mage,
      archer,
      silat,
      support,
      assassin,
      goblin,
      minotaur,
    },
    env: generateEnvironmentAssets(),
    envManual,
    vfx: generateVfxAssets(),
  };
}
