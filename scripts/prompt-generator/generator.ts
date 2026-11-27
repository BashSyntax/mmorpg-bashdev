import { parseSpriteSize } from './size.ts';
import { ANIMATION_TEMPLATES } from './templates.ts';
import {
  PromptValidationError,
  SUPPORTED_ANIMATION_TYPES,
  type AnimationTemplateConfig,
  type AnimationType,
  type GeneratePromptOptions,
} from './types.ts';

/**
 * Checks whether a string matches one of the supported animation types.
 */
export function isAnimationType(raw: string): raw is AnimationType {
  return (SUPPORTED_ANIMATION_TYPES as readonly string[]).includes(raw);
}

/**
 * Normalizes and validates an animation type input.
 * Throws `PromptValidationError` with a clear message if invalid.
 */
export function normalizeAnimationType(rawType: string): AnimationType {
  if (typeof rawType !== 'string' || rawType.trim().length === 0) {
    throw new PromptValidationError(
      `Jenis animasi tidak boleh kosong. Jenis yang didukung: ${SUPPORTED_ANIMATION_TYPES.join(', ')}.`,
    );
  }

  const normalized = rawType.trim().toLowerCase();
  if (!isAnimationType(normalized)) {
    throw new PromptValidationError(
      `Jenis animasi "${rawType}" tidak valid. Jenis yang didukung: ${SUPPORTED_ANIMATION_TYPES.join(', ')}.`,
    );
  }

  return normalized;
}

/**
 * Returns the template configuration for a validated animation type.
 */
export function getAnimationConfig(type: AnimationType): AnimationTemplateConfig {
  return ANIMATION_TEMPLATES[type];
}

/**
 * Generates a standardized 32-bit JRPG 4x8 sprite sheet AI prompt.
 *
 * - `idle`, `attack`, and `skill` require a non-empty `value`.
 * - `walk`, `run`, `defend`, `hurt`, and `death` accept an optional `value`
 *   and fall back to sensible character-agnostic defaults.
 * - `options.size` is optional; omit (or pass `default`/`normal`) for standard
 *   character scale, or specify a preset (`large`, `boss`, `giant`) / pixel size
 *   (`128`, `128x160`, `256`) for larger characters and bosses.
 */
export function generatePrompt(
  type: string,
  value?: string,
  options?: GeneratePromptOptions,
): string {
  const validType = normalizeAnimationType(type);
  const config = ANIMATION_TEMPLATES[validType];
  const trimmedValue = typeof value === 'string' ? value.trim() : '';

  if (config.requiresValue && trimmedValue.length === 0) {
    throw new PromptValidationError(
      `Parameter value wajib diisi untuk animasi "${validType}". (${config.interactivePromptLabel})`,
    );
  }

  const sizeSpec = parseSpriteSize(options?.size);
  const hasCustomValue = trimmedValue.length > 0;
  const resolvedValue = hasCustomValue ? trimmedValue : (config.defaultValue ?? '');

  return config.buildPrompt(resolvedValue, hasCustomValue, sizeSpec);
}

