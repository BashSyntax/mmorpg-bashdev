export type JobType = 'warrior' | 'mage' | 'archer' | 'silat' | 'support' | 'assassin';
export type PlayerClass = JobType;
export type SkillKind = 'active' | 'passive';

export const ALL_PLAYER_CLASSES: readonly JobType[] = [
  'warrior',
  'mage',
  'archer',
  'silat',
  'support',
  'assassin',
];

export function isPlayerClass(value: unknown): value is JobType {
  return (
    value === 'warrior' ||
    value === 'mage' ||
    value === 'archer' ||
    value === 'silat' ||
    value === 'support' ||
    value === 'assassin'
  );
}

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
  critDamageBonus?: number;
  attackRangePct?: number;
  dodgeChanceBonus?: number;
  knockbackResistPct?: number;
  outOfHitHpRegenPct?: number;
  postDashCritDmgBonus?: number;
  healingPowerPct?: number;
  guardianGrace?: boolean;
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
    name: 'Cyclone Shot',
    shortName: 'CYCLONE',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 24,
    cooldown: 6.0,
    iconId: 'rain_of_arrows',
    description:
      'Fires a wind-charged arrow that erupts into a raging cyclone on impact, tearing through nearby enemies with slashing gales.',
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

  // === SILAT (PENDEKAR — MELEE COMBO & COUNTER) SKILLS ===
  jurus_harimau: {
    id: 'jurus_harimau',
    role: 'silat',
    name: 'Jurus Harimau',
    shortName: 'HARIMAU',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 14,
    cooldown: 4.0,
    iconId: 'jurus_harimau',
    description: 'Forward martial lunge unleashing a rapid 3-hit tiger claw/palm combo with escalating 3rd-strike impact.',
  },
  tendangan_sapuan: {
    id: 'tendangan_sapuan',
    role: 'silat',
    name: 'Tendangan Sapuan',
    shortName: 'SAPUAN',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 24,
    cooldown: 9.0,
    iconId: 'tendangan_sapuan',
    description: '360° low sweeping kick AoE dealing area damage, knockback, and 1.5s Stun inside a dust wind ring.',
  },
  pukulan_tenaga_dalam: {
    id: 'pukulan_tenaga_dalam',
    role: 'silat',
    name: 'Pukulan Tenaga Dalam',
    shortName: 'TENAGA',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 8,
    mpCost: 38,
    cooldown: 22.0,
    iconId: 'pukulan_tenaga_dalam',
    description: 'Ultimate golden-cyan inner-energy palm blast firing a piercing line shockwave with heavy damage and knockback.',
  },
  kuda_kuda_kokoh: {
    id: 'kuda_kuda_kokoh',
    role: 'silat',
    name: 'Kuda-Kuda Kokoh',
    shortName: 'KUDA-KUDA',
    kind: 'passive',
    unlockLevel: 5,
    mpCost: 0,
    cooldown: 0,
    iconId: 'kuda_kuda_kokoh',
    description: 'Unshakable martial stance granting +15% DEF, reduced incoming knockback, and steady out-of-hit HP regeneration.',
    passiveEffects: { defPct: 0.15, knockbackResistPct: 0.55, outOfHitHpRegenPct: 0.025 },
  },
  langkah_kilat: {
    id: 'langkah_kilat',
    role: 'silat',
    name: 'Langkah Kilat',
    shortName: 'KILAT',
    kind: 'passive',
    unlockLevel: 12,
    mpCost: 0,
    cooldown: 0,
    iconId: 'langkah_kilat',
    description: 'Lightning footwork: +12% Attack Speed, +10% Evasion/Dodge chance, and +25% Crit Damage on next attack after Dash.',
    passiveEffects: { attackSpeedPct: 0.12, dodgeChanceBonus: 0.1, postDashCritDmgBonus: 0.25 },
  },

  // === SUPPORT (CLERIC — HEALER & BUFFER) SKILLS ===
  holy_smite: {
    id: 'holy_smite',
    role: 'support',
    name: 'Holy Smite',
    shortName: 'SMITE',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 14,
    cooldown: 3.5,
    iconId: 'holy_smite',
    description: 'Calls down a crisp pillar of golden radiance onto the nearest enemy in range for reliable holy damage.',
  },
  sacred_heal: {
    id: 'sacred_heal',
    role: 'support',
    name: 'Sacred Heal',
    shortName: 'HEAL',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 26,
    cooldown: 10.0,
    iconId: 'sacred_heal',
    description: 'Summons a glowing golden magic circle restoring a large percentage of Max HP to self (and nearby allies).',
  },
  divine_sanctuary: {
    id: 'divine_sanctuary',
    role: 'support',
    name: 'Divine Sanctuary',
    shortName: 'SANCTUARY',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 8,
    mpCost: 42,
    cooldown: 25.0,
    iconId: 'divine_sanctuary',
    description: 'Ultimate 8s radiant dome granting a damage-absorbing Holy Shield, +20% ATK & DEF, and periodic holy damage to foes inside.',
  },
  blessing_of_light: {
    id: 'blessing_of_light',
    role: 'support',
    name: 'Blessing of Light',
    shortName: 'BLESSING',
    kind: 'passive',
    unlockLevel: 5,
    mpCost: 0,
    cooldown: 0,
    iconId: 'blessing_of_light',
    description: 'Radiant devotion granting +20% Healing Power and +15% Max MP.',
    passiveEffects: { healingPowerPct: 0.2, maxMpPct: 0.15 },
  },
  guardian_grace: {
    id: 'guardian_grace',
    role: 'support',
    name: 'Guardian Grace',
    shortName: 'GRACE',
    kind: 'passive',
    unlockLevel: 12,
    mpCost: 0,
    cooldown: 0,
    iconId: 'guardian_grace',
    description: 'Automatically triggers a protective 4s Holy Shield when HP drops below 30% (30s cooldown).',
    passiveEffects: { guardianGrace: true },
  },

  // === ASSASSIN (ROGUE — HIGH-BURST MELEE DPS) SKILLS ===
  shadow_step: {
    id: 'shadow_step',
    role: 'assassin',
    name: 'Shadow Step',
    shortName: 'SHADOW',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 15,
    cooldown: 5.0,
    iconId: 'shadow_step',
    description: 'Instant smoke-blink behind the nearest enemy in range followed by a guaranteed Critical Strike backstab.',
  },
  venom_fan: {
    id: 'venom_fan',
    role: 'assassin',
    name: 'Venom Fan',
    shortName: 'VENOM',
    kind: 'active',
    unlockLevel: 3,
    mpCost: 22,
    cooldown: 9.0,
    iconId: 'venom_fan',
    description: 'Throws a forward fan of poisoned daggers dealing AoE cone damage and applying a 5s Poison/Bleed DoT.',
  },
  phantom_execution: {
    id: 'phantom_execution',
    role: 'assassin',
    name: 'Phantom Execution',
    shortName: 'EXECUTE',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 8,
    mpCost: 40,
    cooldown: 24.0,
    iconId: 'phantom_execution',
    description: 'Ultimate shadow flurry vanishing into silhouettes to unleash rapid multi-hit slashes with bonus execute damage below 40% HP.',
  },
  lethal_precision: {
    id: 'lethal_precision',
    role: 'assassin',
    name: 'Lethal Precision',
    shortName: 'LETHAL',
    kind: 'passive',
    unlockLevel: 5,
    mpCost: 0,
    cooldown: 0,
    iconId: 'lethal_precision',
    description: 'Mastery of vital strikes granting +15% Crit Rate and +25% Crit Damage.',
    passiveEffects: { critRateBonus: 0.15, critDamageBonus: 0.25 },
  },
  shadow_agility: {
    id: 'shadow_agility',
    role: 'assassin',
    name: 'Shadow Agility',
    shortName: 'AGILITY',
    kind: 'passive',
    unlockLevel: 12,
    mpCost: 0,
    cooldown: 0,
    iconId: 'shadow_agility',
    description: 'Phantom swiftness granting +12% Movement Speed and -25% Dash Cooldown.',
    passiveEffects: { moveSpeedPct: 0.12, dashCooldownRedPct: 0.25 },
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
