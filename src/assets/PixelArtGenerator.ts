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

export type {
  CharacterAtlasSet,
  EnvironmentAssets,
  MotionName,
  PBRPixelTileset,
  SpriteSheetAsset,
  VfxAssets,
};

export interface GameAssets {
  sprites: {
    warrior: CharacterAtlasSet;
    mage: CharacterAtlasSet;
    archer: CharacterAtlasSet;
    goblin: CharacterAtlasSet;
    minotaur: CharacterAtlasSet;
  };
  env: EnvironmentAssets;
  vfx: VfxAssets;
}

export interface AssetLoadCallbacks {
  /** Fires dynamically as each PNG sprite sheet finishes downloading via THREE.LoadingManager */
  onSpriteProgress?: (loaded: number, total: number, url: string) => void;
  /** Fires right before procedural environment & VFX textures are generated */
  onProceduralStart?: () => void;
}

/**
 * Loads 8-POV motion atlases from `public/sprites/{character}/{motion}.png` if present,
 * falling back seamlessly per motion to our 32-bit 64x64 (party/goblins) & 128x128 (Boss)
 * hue-shifted 8-POV atlases, along with 64x64 PBR terrain tilesets, props, and pixel VFX.
 */
export async function loadGameAssets(callbacks?: AssetLoadCallbacks): Promise<GameAssets> {
  const EXPECTED_SPRITE_SHEETS = 15; // 5 characters x 3 PNG motions (idle, walk, attack)
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, itemsLoaded, itemsTotal) => {
    const total = Math.max(EXPECTED_SPRITE_SHEETS, itemsTotal);
    const loaded = Math.min(total, itemsLoaded);
    callbacks?.onSpriteProgress?.(loaded, total, url);
  };

  const loaderOpts = { manager };
  const [warrior, mage, archer, goblin, minotaur] = await Promise.all([
    loadCharacterAtlasSet('warrior', createKnightAtlasSet64, loaderOpts),
    loadCharacterAtlasSet('mage', createMageAtlasSet64, loaderOpts),
    loadCharacterAtlasSet('archer', createArcherAtlasSet64, loaderOpts),
    loadCharacterAtlasSet('goblin', createGoblinAtlasSet64, loaderOpts),
    loadCharacterAtlasSet('boss-orc-horn', createMinotaurAtlasSet128, loaderOpts),
  ]);

  callbacks?.onProceduralStart?.();

  return {
    sprites: {
      warrior,
      mage,
      archer,
      goblin,
      minotaur,
    },
    env: generateEnvironmentAssets(),
    vfx: generateVfxAssets(),
  };
}
