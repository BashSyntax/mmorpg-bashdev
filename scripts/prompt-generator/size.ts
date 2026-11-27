import { PromptValidationError, type SpriteSizeSpec } from './types.ts';

export const GRID_COLS = 4;
export const GRID_ROWS = 8;

const MIN_FRAME_PX = 16;
const MAX_FRAME_PX = 1024;
const LARGE_SPRITE_THRESHOLD_PX = 96;

interface SizePresetEntry {
  readonly label: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly scaleTier: 'standard' | 'large' | 'boss' | 'giant';
}

export const SPRITE_SIZE_PRESETS: Readonly<Record<string, SizePresetEntry>> = {
  large: {
    label: 'large (mini-boss / karakter besar)',
    frameWidth: 96,
    frameHeight: 96,
    scaleTier: 'large',
  },
  miniboss: {
    label: 'mini-boss / karakter besar',
    frameWidth: 96,
    frameHeight: 96,
    scaleTier: 'large',
  },
  boss: {
    label: 'boss besar',
    frameWidth: 128,
    frameHeight: 128,
    scaleTier: 'boss',
  },
  giant: {
    label: 'giant boss / boss raksasa',
    frameWidth: 256,
    frameHeight: 256,
    scaleTier: 'giant',
  },
  colossal: {
    label: 'giant boss / boss raksasa',
    frameWidth: 256,
    frameHeight: 256,
    scaleTier: 'giant',
  },
};

function inferScaleTier(maxDim: number): 'standard' | 'large' | 'boss' | 'giant' {
  if (maxDim >= 200) return 'giant';
  if (maxDim >= 120) return 'boss';
  if (maxDim >= LARGE_SPRITE_THRESHOLD_PX) return 'large';
  return 'standard';
}

function buildSizeSpec(
  frameWidth: number,
  frameHeight: number,
  scaleTier: 'standard' | 'large' | 'boss' | 'giant',
  presetName?: string,
): SpriteSizeSpec {
  return {
    frameWidth,
    frameHeight,
    sheetWidth: frameWidth * GRID_COLS,
    sheetHeight: frameHeight * GRID_ROWS,
    scaleTier,
    isLargeScale: Math.max(frameWidth, frameHeight) >= LARGE_SPRITE_THRESHOLD_PX,
    presetName,
  };
}

function validateDimension(value: number, rawInput: string): void {
  if (!Number.isInteger(value) || value < MIN_FRAME_PX || value > MAX_FRAME_PX) {
    throw new PromptValidationError(
      `Ukuran sprite "${rawInput}" tidak valid. Gunakan angka piksel per sel antara ${MIN_FRAME_PX}-${MAX_FRAME_PX} (contoh: 64, 96, 128, 128x160, 256) atau preset (normal, large, boss, giant).`,
    );
  }
}

/**
 * Parses an optional sprite size input (preset name, single square pixel size,
 * or `WxH` per-cell dimensions). Returns `undefined` for default/normal size.
 */
export function parseSpriteSize(rawSize?: string | number): SpriteSizeSpec | undefined {
  if (rawSize === undefined || rawSize === null) {
    return undefined;
  }

  if (typeof rawSize === 'number') {
    validateDimension(rawSize, String(rawSize));
    return buildSizeSpec(rawSize, rawSize, inferScaleTier(rawSize));
  }

  const trimmed = rawSize.trim().toLowerCase();
  if (trimmed.length === 0 || trimmed === 'default' || trimmed === 'normal') {
    return undefined;
  }

  const preset = SPRITE_SIZE_PRESETS[trimmed];
  if (preset) {
    return buildSizeSpec(preset.frameWidth, preset.frameHeight, preset.scaleTier, trimmed);
  }

  const cleaned = trimmed.replace(/px/g, '').replace(/\s+/g, '');

  const singleMatch = /^(\d+)$/.exec(cleaned);
  if (singleMatch) {
    const dim = Number(singleMatch[1]);
    validateDimension(dim, rawSize);
    return buildSizeSpec(dim, dim, inferScaleTier(dim));
  }

  const rectMatch = /^(\d+)[x×*](\d+)$/.exec(cleaned);
  if (rectMatch) {
    const width = Number(rectMatch[1]);
    const height = Number(rectMatch[2]);
    validateDimension(width, rawSize);
    validateDimension(height, rawSize);
    return buildSizeSpec(width, height, inferScaleTier(Math.max(width, height)));
  }

  throw new PromptValidationError(
    `Format ukuran sprite "${rawSize}" tidak dikenali. Contoh yang valid: default, normal, large, boss, giant, 64, 128, 128x160, 256.`,
  );
}

