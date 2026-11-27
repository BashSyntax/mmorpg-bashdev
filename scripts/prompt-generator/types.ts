/**
 * Core types and validation errors for the Sprite Sheet Prompt Generator.
 */

export const SUPPORTED_ANIMATION_TYPES = [
  'idle',
  'walk',
  'run',
  'attack',
  'skill',
  'defend',
  'hurt',
  'death',
] as const;

export type AnimationType = (typeof SUPPORTED_ANIMATION_TYPES)[number];

export interface DirectionSpec {
  readonly row: number;
  readonly code: 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';
  readonly labelId: string;
  readonly labelEn: string;
  readonly isBackView: boolean;
}

export interface SpriteSizeSpec {
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly scaleTier: 'standard' | 'large' | 'boss' | 'giant';
  readonly isLargeScale: boolean;
  readonly presetName?: string;
}

export interface GeneratePromptOptions {
  readonly size?: string | number;
}

export interface AnimationTemplateConfig {
  readonly type: AnimationType;
  readonly menuIndex: number;
  readonly displayName: string;
  readonly animationHeading: string;
  readonly requiresValue: boolean;
  readonly defaultValue?: string;
  readonly interactivePromptLabel: string;
  readonly isMasterReference?: boolean;
  readonly seamlessLoop: boolean;
  readonly buildPrompt: (
    value: string,
    hasCustomValue: boolean,
    sizeSpec?: SpriteSizeSpec,
  ) => string;
}

export class PromptValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PromptValidationError';
  }
}

