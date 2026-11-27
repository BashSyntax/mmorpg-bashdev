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

/**
 * Loads 8-POV motion atlases from `public/sprites/{character}/{motion}.png` if present,
 * falling back seamlessly per motion to our 32-bit 64x64 (party/goblins) & 128x128 (Boss)
 * hue-shifted 8-POV atlases, along with 64x64 PBR terrain tilesets, props, and pixel VFX.
 */
export async function loadGameAssets(): Promise<GameAssets> {
  const [warrior, mage, archer, goblin, minotaur] = await Promise.all([
    loadCharacterAtlasSet('warrior', createKnightAtlasSet64),
    loadCharacterAtlasSet('mage', createMageAtlasSet64),
    loadCharacterAtlasSet('archer', createArcherAtlasSet64),
    loadCharacterAtlasSet('goblin', createGoblinAtlasSet64),
    loadCharacterAtlasSet('boss-orc-horn', createMinotaurAtlasSet128),
  ]);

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
