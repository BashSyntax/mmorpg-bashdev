export type PlayerClass = 'warrior' | 'mage' | 'archer';
export type SkillKind = 'active' | 'passive';

export interface PassiveEffects {
  maxHpPct?: number;
  maxMpPct?: number;
  atkPct?: number;
  defPct?: number;
  moveSpeedPct?: number;
  lifestealPct?: number;
  mpRegenPerSec?: number;
  attackSpeedPct?: number;
  dashCooldownRedPct?: number;
  critRateBonus?: number;
  attackRangePct?: number;
}

export interface SkillDefinition {
  id: string;
  role: PlayerClass;
  name: string;
  shortName: string;
  kind: SkillKind;
  isUltimate?: boolean;
  unlockLevel: number;
  mpCost: number;
  cooldown: number;
  iconId: string;
  description: string;
  passiveEffects?: PassiveEffects;
}

export const SKILL_CATALOG: Record<string, SkillDefinition> = {
  // === WARRIOR SKILLS ===
  shield_bash: {
    id: 'shield_bash',
    role: 'warrior',
    name: 'Shield Bash',
    shortName: 'BASH',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 14,
    cooldown: 3.5,
    iconId: 'shield_bash',
    description: 'Forward shield smash dealing heavy impact, knockback, and a brief stun.',
  },
  whirlwind_slash: {
    id: 'whirlwind_slash',
    role: 'warrior',
    name: 'Whirlwind Slash',
    shortName: 'WHIRLWIND',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 22,
    cooldown: 5.5,
    iconId: 'whirlwind_slash',
    description: '360° spinning steel tempest cleaving all surrounding enemies with high Break.',
  },
  blade_storm: {
    id: 'blade_storm',
    role: 'warrior',
    name: 'Blade Storm',
    shortName: 'BLADE STORM',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 5,
    mpCost: 36,
    cooldown: 10.0,
    iconId: 'blade_storm',
    description: 'Ultimate golden slashing energy slam that shatters the earth for massive AoE damage.',
  },
  iron_will: {
    id: 'iron_will',
    role: 'warrior',
    name: 'Iron Will',
    shortName: 'IRON WILL',
    kind: 'passive',
    unlockLevel: 1,
    mpCost: 0,
    cooldown: 0,
    iconId: 'iron_will',
    description: 'Fortifies body and armor: +20% Max HP and +15% DEF.',
    passiveEffects: { maxHpPct: 0.2, defPct: 0.15 },
  },
  adrenaline_rush: {
    id: 'adrenaline_rush',
    role: 'warrior',
    name: 'Adrenaline Rush',
    shortName: 'ADRENALINE',
    kind: 'passive',
    unlockLevel: 8,
    mpCost: 0,
    cooldown: 0,
    iconId: 'adrenaline_rush',
    description: 'Battle fervor grants +10% Movement Speed and +5% Lifesteal on attacks.',
    passiveEffects: { moveSpeedPct: 0.1, lifestealPct: 0.05 },
  },

  // === MAGE SKILLS ===
  fireball: {
    id: 'fireball',
    role: 'mage',
    name: 'Fireball',
    shortName: 'FIREBALL',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 16,
    cooldown: 2.8,
    iconId: 'fireball',
    description: 'Launches a blazing orb that erupts into a fiery splash explosion on impact.',
  },
  frost_nova: {
    id: 'frost_nova',
    role: 'mage',
    name: 'Frost Nova',
    shortName: 'FROST NOVA',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 26,
    cooldown: 5.5,
    iconId: 'frost_nova',
    description: 'Radial wave of glacial spikes that damages and freezes all nearby enemies.',
  },
  meteor_strike: {
    id: 'meteor_strike',
    role: 'mage',
    name: 'Meteor Strike',
    shortName: 'METEOR',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 5,
    mpCost: 42,
    cooldown: 10.5,
    iconId: 'meteor_strike',
    description: 'Ultimate astral cataclysm calling down a colossal flaming meteor on foes.',
  },
  arcane_focus: {
    id: 'arcane_focus',
    role: 'mage',
    name: 'Arcane Focus',
    shortName: 'ARCANE',
    kind: 'passive',
    unlockLevel: 1,
    mpCost: 0,
    cooldown: 0,
    iconId: 'arcane_focus',
    description: 'Sharpens astral attunement: +30% Max MP and +10% Magic ATK.',
    passiveEffects: { maxMpPct: 0.3, atkPct: 0.1 },
  },
  mana_flow: {
    id: 'mana_flow',
    role: 'mage',
    name: 'Mana Flow',
    shortName: 'MANA FLOW',
    kind: 'passive',
    unlockLevel: 8,
    mpCost: 0,
    cooldown: 0,
    iconId: 'mana_flow',
    description: 'Channels ambient aether for +8 MP/s continuous passive MP regeneration.',
    passiveEffects: { mpRegenPerSec: 8 },
  },

  // === ARCHER SKILLS ===
  piercing_shot: {
    id: 'piercing_shot',
    role: 'archer',
    name: 'Piercing Shot',
    shortName: 'PIERCE',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 15,
    cooldown: 3.0,
    iconId: 'piercing_shot',
    description: 'High-velocity wind-spiraled arrow piercing cleanly through multiple enemies.',
  },
  rain_of_arrows: {
    id: 'rain_of_arrows',
    role: 'archer',
    name: 'Rain of Arrows',
    shortName: 'ARROW RAIN',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 24,
    cooldown: 6.0,
    iconId: 'rain_of_arrows',
    description: 'Fires a skyward volley that showers a target zone with venomous arrows.',
  },
  eagle_eye: {
    id: 'eagle_eye',
    role: 'archer',
    name: 'Eagle Eye',
    shortName: 'EAGLE EYE',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 5,
    mpCost: 34,
    cooldown: 9.5,
    iconId: 'eagle_eye',
    description: 'Ultimate long-range radiant arrow with +50% Crit Chance and devastating damage.',
  },
  swift_reflexes: {
    id: 'swift_reflexes',
    role: 'archer',
    name: 'Swift Reflexes',
    shortName: 'REFLEXES',
    kind: 'passive',
    unlockLevel: 1,
    mpCost: 0,
    cooldown: 0,
    iconId: 'swift_reflexes',
    description: 'Hones hunter agility: +15% Attack Speed and +15% Dash Cooldown Reduction.',
    passiveEffects: { attackSpeedPct: 0.15, dashCooldownRedPct: 0.15 },
  },
  eagle_eye_focus: {
    id: 'eagle_eye_focus',
    role: 'archer',
    name: 'Eagle Eye Focus',
    shortName: 'FOCUS',
    kind: 'passive',
    unlockLevel: 8,
    mpCost: 0,
    cooldown: 0,
    iconId: 'eagle_eye_focus',
    description: 'Deadly precision grants +10% Crit Rate and +10% Attack Range.',
    passiveEffects: { critRateBonus: 0.1, attackRangePct: 0.1 },
  },
};

export function getSkillDef(skillId: string | null | undefined): SkillDefinition | null {
  if (!skillId) return null;
  return SKILL_CATALOG[skillId] ?? null;
}

export function getSkillsForClass(role: PlayerClass): SkillDefinition[] {
  return Object.values(SKILL_CATALOG).filter((s) => s.role === role);
}

export function getDefaultActiveLoadout(role: PlayerClass, level: number): [string | null, string | null, string | null] {
  const actives = getSkillsForClass(role).filter((s) => s.kind === 'active');
  return [
    actives[0] && level >= actives[0].unlockLevel ? actives[0].id : null,
    actives[1] && level >= actives[1].unlockLevel ? actives[1].id : null,
    actives[2] && level >= actives[2].unlockLevel ? actives[2].id : null,
  ];
}

export function getDefaultPassiveLoadout(role: PlayerClass, level: number): [string | null, string | null] {
  const passives = getSkillsForClass(role).filter((s) => s.kind === 'passive');
  return [
    passives[0] && level >= passives[0].unlockLevel ? passives[0].id : null,
    passives[1] && level >= passives[1].unlockLevel ? passives[1].id : null,
  ];
}
