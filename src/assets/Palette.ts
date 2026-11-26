/**
 * Unified 32-Bit HD-2D JRPG Hue-Shifted Color Palette
 *
 * Rules (from .agent/skills/create-game-assets):
 * - NEVER shade by adding flat black or white.
 * - Shift shadows toward cool blues/indigos/purples.
 * - Shift highlights toward warm sunlit yellows/creams.
 * - Outlines use 1px colored dark tones (indigo, espresso, forest slate), never #000000.
 */

export interface Ramp4 {
  /** Cool-shifted deep crevice / underside shadow */
  deep: string;
  /** Secondary shadow / back-side midtone */
  mid: string;
  /** Primary local color */
  base: string;
  /** Warm sunlit highlight */
  light: string;
  /** Crisp 1px metallic / hair / gem specular */
  spec?: string;
}

export const OUTLINES = {
  indigo: '#15152e',
  espresso: '#241419',
  forest: '#13211d',
  plum: '#1c122e',
  stone: '#1e1b29',
} as const;

export const PALETTE = {
  // Character skin & hair
  skin: {
    deep: '#8f555c',
    mid: '#c48372',
    base: '#f0bfa1',
    light: '#ffe4c9',
    spec: '#fff7eb',
  } satisfies Ramp4,

  darkHair: {
    deep: '#151936',
    mid: '#242e57',
    base: '#39497a',
    light: '#647db5',
    spec: '#b3cbff',
  } satisfies Ramp4,

  silverHair: {
    deep: '#515a82',
    mid: '#8493b8',
    base: '#bfd0e8',
    light: '#ebf3ff',
    spec: '#ffffff',
  } satisfies Ramp4,

  auburnHair: {
    deep: '#4d2028',
    mid: '#80392d',
    base: '#b85c37',
    light: '#e89454',
    spec: '#ffd796',
  } satisfies Ramp4,

  // Metals & trim (cool blue shadows -> warm cream/gold highlights)
  steel: {
    deep: '#2b3352',
    mid: '#57688c',
    base: '#9ab0cc',
    light: '#dce9f7',
    spec: '#fffef2',
  } satisfies Ramp4,

  darkIron: {
    deep: '#1c2033',
    mid: '#343c54',
    base: '#596582',
    light: '#91a0bd',
    spec: '#dae4f5',
  } satisfies Ramp4,

  gold: {
    deep: '#633524',
    mid: '#a66824',
    base: '#dea535',
    light: '#ffe16b',
    spec: '#fffbd4',
  } satisfies Ramp4,

  bronze: {
    deep: '#3d1d24',
    mid: '#78422c',
    base: '#ba773d',
    light: '#ebb663',
    spec: '#fff3ba',
  } satisfies Ramp4,

  // Cloth, capes & armor accents
  royalBlue: {
    deep: '#131d4f',
    mid: '#203f91',
    base: '#336ad1',
    light: '#6eaaf5',
    spec: '#c4e8ff',
  } satisfies Ramp4,

  mageIndigo: {
    deep: '#191342',
    mid: '#2f2475',
    base: '#4e3da8',
    light: '#816ee0',
    spec: '#cbc2ff',
  } satisfies Ramp4,

  tealScarf: {
    deep: '#124659',
    mid: '#1b7a85',
    base: '#2ec2b8',
    light: '#7ef5e3',
    spec: '#dbfff8',
  } satisfies Ramp4,

  rangerGreen: {
    deep: '#12332c',
    mid: '#1f5e44',
    base: '#358f59',
    light: '#6dc774',
    spec: '#ccf5a6',
  } satisfies Ramp4,

  crimsonCape: {
    deep: '#421226',
    mid: '#7d1d34',
    base: '#bd3343',
    light: '#eb6567',
    spec: '#ffb5a8',
  } satisfies Ramp4,

  leather: {
    deep: '#331d21',
    mid: '#5c3629',
    base: '#8c5838',
    light: '#c28857',
    spec: '#ebbf86',
  } satisfies Ramp4,

  wood: {
    deep: '#361f20',
    mid: '#613928',
    base: '#915c37',
    light: '#c78c56',
    spec: '#edd098',
  } satisfies Ramp4,

  // Monsters & natural materials
  goblinSkin: {
    deep: '#213d29',
    mid: '#3f6e33',
    base: '#6da644',
    light: '#abd966',
    spec: '#e5f7a1',
  } satisfies Ramp4,

  minotaurFur: {
    deep: '#361620',
    mid: '#612926',
    base: '#944332',
    light: '#c96b4b',
    spec: '#f0a078',
  } satisfies Ramp4,

  ivory: {
    deep: '#615459',
    mid: '#99897c',
    base: '#d9c9b0',
    light: '#f5ebd6',
    spec: '#fffdf5',
  } satisfies Ramp4,

  hoof: {
    deep: '#181424',
    mid: '#2c263b',
    base: '#4a435c',
    light: '#766e8a',
  } satisfies Ramp4,

  iceCrystal: {
    deep: '#165a9e',
    mid: '#269be0',
    base: '#5ce3ff',
    light: '#b8faff',
    spec: '#ffffff',
  } satisfies Ramp4,

  // Environment terrain ramps
  grass: {
    deep: '#224737',
    mid: '#386b40',
    base: '#558f48',
    light: '#8ec25b',
    spec: '#d7eb88',
  } satisfies Ramp4,

  dirtSand: {
    deep: '#543c3c',
    mid: '#85644e',
    base: '#b8926a',
    light: '#dec08c',
    spec: '#f5e4b8',
  } satisfies Ramp4,

  cliffRock: {
    deep: '#2c2536',
    mid: '#52444d',
    base: '#7d6864',
    light: '#ab9484',
    spec: '#d9c5ae',
  } satisfies Ramp4,

  cobbleStone: {
    deep: '#2e2d3d',
    mid: '#545363',
    base: '#827e87',
    light: '#b3aba8',
    spec: '#e3dacd',
  } satisfies Ramp4,
} as const;

