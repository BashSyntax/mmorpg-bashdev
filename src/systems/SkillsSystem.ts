export type JobType = 'warrior' | 'mage' | 'archer' | 'silat' | 'support' | 'assassin';
export type PlayerClass = JobType;
export type SkillKind = 'active' | 'passive';

export const MAX_SKILL_LEVEL = 10;
export const MIN_SKILL_COOLDOWN = 1.5;
export const SKILL_RESET_GOLD_COST = 200;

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

export interface SkillScalingSpec {
  /** Base primary power multiplier at Upgrade Lv.0 (e.g. 1.85 = 185% ATK, or 0.42 = 42% Max HP heal) */
  basePowerMult: number;
  /** Power bonus fraction added per upgrade level (e.g. 0.13 = +13% per level -> +130% at Lv.10) */
  powerPerLevel: number;
  /** Cooldown reduction fraction per upgrade level (default 0.025 = -2.5%/lv -> -25% at Lv.10) */
  cdRedPerLevel: number;
  /** Primary metric label shown in the Skill Modal preview */
  primaryLabel: 'Damage' | 'Heal' | 'Shield';
  /** Optional suffix for primary preview (e.g. 'Max HP') */
  primarySuffix?: string;
  /** Optional base status/buff duration in seconds */
  baseDurationSec?: number;
  /** Milestone duration bonus granted at Lv.5 (and doubled at Lv.10) */
  durationMilestoneStepSec?: number;
  /** Label for the duration effect (e.g. 'Stun', 'Freeze', 'Burn', 'Poison', 'Dome') */
  durationLabel?: string;
  /** Whether AoE radius / range increases by +8% at Lv.5 and +16% at Lv.10 */
  hasAreaMilestone?: boolean;
  /** Optional milestone crit chance bonus per tier (Lv.5 & Lv.10) */
  critMilestoneStep?: number;
}

export interface ScaledSkillStats {
  skillId: string;
  upgradeLevel: number;
  maxLevel: number;
  /** Relative power multiplier over base (1.0 at Lv.0, e.g. 2.30 at Lv.10) */
  powerMult: number;
  /** Effective absolute multiplier (basePowerMult * powerMult) */
  effectiveMult: number;
  /** Rounded percentage for UI preview (e.g. 185 -> 209 -> ... -> 426) */
  effectivePct: number;
  primaryLabel: 'Damage' | 'Heal' | 'Shield';
  primarySuffix: string;
  /** Scaled cooldown in seconds, clamped to >= MIN_SKILL_COOLDOWN */
  cooldown: number;
  /** Area / radius multiplier (1.0 at Lv.0..4, 1.08 at Lv.5..9, 1.16 at Lv.10) */
  areaMult: number;
  /** Extra duration seconds gained at Lv.5 & Lv.10 milestones */
  bonusDurationSec: number;
  /** Total effective status/buff duration in seconds (0 if skill has no duration) */
  effectiveDurationSec: number;
  durationLabel: string | null;
  /** Extra crit chance gained at Lv.5 & Lv.10 milestones */
  bonusCritChance: number;
  /** Concise milestone perk text unlocked at this exact level (e.g. Lv.5 or Lv.10) */
  milestonePerk: string | null;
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
  scaling?: SkillScalingSpec;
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
    scaling: {
      basePowerMult: 1.85,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 1.8,
      durationMilestoneStepSec: 0.2,
      durationLabel: 'Stun',
      hasAreaMilestone: true,
    },
  },
  whirlwind_slash: {
    id: 'whirlwind_slash',
    role: 'warrior',
    name: 'Whirlwind Slash',
    shortName: 'WHIRLWIND',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 22,
    cooldown: 5.5,
    iconId: 'whirlwind_slash',
    description: '360° spinning steel tempest cleaving all surrounding enemies with high Break.',
    scaling: {
      basePowerMult: 2.8,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      hasAreaMilestone: true,
    },
  },
  blade_storm: {
    id: 'blade_storm',
    role: 'warrior',
    name: 'Blade Storm',
    shortName: 'BLADE STORM',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 1,
    mpCost: 36,
    cooldown: 10.0,
    iconId: 'blade_storm',
    description: 'Ultimate golden slashing energy slam that shatters the earth for massive AoE damage.',
    scaling: {
      basePowerMult: 4.6,
      powerPerLevel: 0.14,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 2.2,
      durationMilestoneStepSec: 0.3,
      durationLabel: 'Stun',
      hasAreaMilestone: true,
    },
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
    scaling: {
      basePowerMult: 2.25,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 4.5,
      durationMilestoneStepSec: 0.5,
      durationLabel: 'Burn',
      hasAreaMilestone: true,
    },
  },
  frost_nova: {
    id: 'frost_nova',
    role: 'mage',
    name: 'Frost Nova',
    shortName: 'FROST NOVA',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 26,
    cooldown: 5.5,
    iconId: 'frost_nova',
    description: 'Radial wave of glacial spikes that damages and freezes all nearby enemies.',
    scaling: {
      basePowerMult: 2.45,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 4.2,
      durationMilestoneStepSec: 0.5,
      durationLabel: 'Freeze',
      hasAreaMilestone: true,
    },
  },
  meteor_strike: {
    id: 'meteor_strike',
    role: 'mage',
    name: 'Meteor Strike',
    shortName: 'METEOR',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 1,
    mpCost: 42,
    cooldown: 10.5,
    iconId: 'meteor_strike',
    description: 'Ultimate astral cataclysm calling down a colossal flaming meteor on foes.',
    scaling: {
      basePowerMult: 4.7,
      powerPerLevel: 0.14,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 2.2,
      durationMilestoneStepSec: 0.3,
      durationLabel: 'Stun',
      hasAreaMilestone: true,
    },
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
    scaling: {
      basePowerMult: 2.25,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 5.2,
      durationMilestoneStepSec: 0.5,
      durationLabel: 'Poison',
    },
  },
  rain_of_arrows: {
    id: 'rain_of_arrows',
    role: 'archer',
    name: 'Cyclone Shot',
    shortName: 'CYCLONE',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 24,
    cooldown: 6.0,
    iconId: 'rain_of_arrows',
    description:
      'Fires a wind-charged arrow that erupts into a raging cyclone on impact, tearing through nearby enemies with slashing gales.',
    scaling: {
      basePowerMult: 2.65,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 6.0,
      durationMilestoneStepSec: 0.6,
      durationLabel: 'Poison',
      hasAreaMilestone: true,
    },
  },
  eagle_eye: {
    id: 'eagle_eye',
    role: 'archer',
    name: 'Eagle Eye',
    shortName: 'EAGLE EYE',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 1,
    mpCost: 34,
    cooldown: 9.5,
    iconId: 'eagle_eye',
    description: 'Ultimate long-range radiant arrow with +50% Crit Chance and devastating damage.',
    scaling: {
      basePowerMult: 4.35,
      powerPerLevel: 0.14,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      critMilestoneStep: 0.05,
    },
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
    scaling: {
      basePowerMult: 3.8,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      hasAreaMilestone: true,
    },
  },
  tendangan_sapuan: {
    id: 'tendangan_sapuan',
    role: 'silat',
    name: 'Tendangan Sapuan',
    shortName: 'SAPUAN',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 24,
    cooldown: 9.0,
    iconId: 'tendangan_sapuan',
    description: '360° low sweeping kick AoE dealing area damage, knockback, and 1.5s Stun inside a dust wind ring.',
    scaling: {
      basePowerMult: 2.55,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 1.5,
      durationMilestoneStepSec: 0.25,
      durationLabel: 'Stun',
      hasAreaMilestone: true,
    },
  },
  pukulan_tenaga_dalam: {
    id: 'pukulan_tenaga_dalam',
    role: 'silat',
    name: 'Pukulan Tenaga Dalam',
    shortName: 'TENAGA',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 1,
    mpCost: 38,
    cooldown: 22.0,
    iconId: 'pukulan_tenaga_dalam',
    description: 'Ultimate golden-cyan inner-energy palm blast firing a piercing line shockwave with heavy damage and knockback.',
    scaling: {
      basePowerMult: 4.75,
      powerPerLevel: 0.14,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      hasAreaMilestone: true,
    },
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
    scaling: {
      basePowerMult: 2.35,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      hasAreaMilestone: true,
    },
  },
  sacred_heal: {
    id: 'sacred_heal',
    role: 'support',
    name: 'Sacred Heal',
    shortName: 'HEAL',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 26,
    cooldown: 10.0,
    iconId: 'sacred_heal',
    description: 'Summons a glowing golden magic circle restoring a large percentage of Max HP to self (and nearby allies).',
    scaling: {
      basePowerMult: 0.42,
      powerPerLevel: 0.12,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Heal',
      primarySuffix: ' HP',
      hasAreaMilestone: true,
    },
  },
  divine_sanctuary: {
    id: 'divine_sanctuary',
    role: 'support',
    name: 'Divine Sanctuary',
    shortName: 'SANCTUARY',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 1,
    mpCost: 42,
    cooldown: 25.0,
    iconId: 'divine_sanctuary',
    description: 'Ultimate 8s radiant dome granting a damage-absorbing Holy Shield, +20% ATK & DEF, and periodic holy damage to foes inside.',
    scaling: {
      basePowerMult: 0.38,
      powerPerLevel: 0.12,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Shield',
      primarySuffix: ' HP',
      baseDurationSec: 8.0,
      durationMilestoneStepSec: 1.0,
      durationLabel: 'Dome',
      hasAreaMilestone: true,
    },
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
    scaling: {
      basePowerMult: 2.2,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      hasAreaMilestone: true,
    },
  },
  venom_fan: {
    id: 'venom_fan',
    role: 'assassin',
    name: 'Venom Fan',
    shortName: 'VENOM',
    kind: 'active',
    unlockLevel: 1,
    mpCost: 22,
    cooldown: 9.0,
    iconId: 'venom_fan',
    description: 'Throws a forward fan of poisoned daggers dealing AoE cone damage and applying a 5s Poison/Bleed DoT.',
    scaling: {
      basePowerMult: 1.45,
      powerPerLevel: 0.13,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      baseDurationSec: 5.0,
      durationMilestoneStepSec: 0.6,
      durationLabel: 'Poison',
    },
  },
  phantom_execution: {
    id: 'phantom_execution',
    role: 'assassin',
    name: 'Phantom Execution',
    shortName: 'EXECUTE',
    kind: 'active',
    isUltimate: true,
    unlockLevel: 1,
    mpCost: 40,
    cooldown: 24.0,
    iconId: 'phantom_execution',
    description: 'Ultimate shadow flurry vanishing into silhouettes to unleash rapid multi-hit slashes with bonus execute damage below 40% HP.',
    scaling: {
      basePowerMult: 4.95,
      powerPerLevel: 0.14,
      cdRedPerLevel: 0.025,
      primaryLabel: 'Damage',
      hasAreaMilestone: true,
    },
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

export function clampSkillLevel(level: unknown): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.floor(level)));
}

/**
 * Computes live scaled combat stats for any active Hero Skill at upgrade level `0..10`.
 * - Power scales smoothly by `+12%` to `+14%` per level (reaching `+120%` to `+140%` at MAX Lv. 10).
 * - Cooldown reduces by `-2.5%` per level (up to `-25%` at Lv. 10, clamped to `>= 1.5s`).
 * - Milestone tiers at `Lv. 5` and `Lv. 10` grant AoE radius (+8% / +16%), status/buff duration, or crit bonuses.
 */
export function getScaledSkillStats(skillId: string, rawUpgradeLevel = 0): ScaledSkillStats | null {
  const sk = getSkillDef(skillId);
  if (!sk || sk.kind !== 'active') return null;

  const lvl = clampSkillLevel(rawUpgradeLevel);
  const spec: SkillScalingSpec = sk.scaling ?? {
    basePowerMult: 2.0,
    powerPerLevel: 0.13,
    cdRedPerLevel: 0.025,
    primaryLabel: 'Damage',
  };

  const powerMult = 1 + spec.powerPerLevel * lvl;
  const effectiveMult = spec.basePowerMult * powerMult;
  const effectivePct = Math.round(effectiveMult * 100);

  const rawCd = sk.cooldown * (1 - spec.cdRedPerLevel * lvl);
  const clampedCd = Math.max(Math.min(sk.cooldown, MIN_SKILL_COOLDOWN), rawCd);
  const cooldown = Math.round(clampedCd * 100) / 100;

  const milestoneTier = lvl >= MAX_SKILL_LEVEL ? 2 : lvl >= 5 ? 1 : 0;
  const areaMult = spec.hasAreaMilestone ? 1 + 0.08 * milestoneTier : 1;
  const bonusDurationSec =
    spec.durationMilestoneStepSec && milestoneTier > 0
      ? Math.round(spec.durationMilestoneStepSec * milestoneTier * 100) / 100
      : 0;
  const effectiveDurationSec =
    spec.baseDurationSec !== undefined
      ? Math.round((spec.baseDurationSec + bonusDurationSec) * 100) / 100
      : 0;
  const bonusCritChance =
    spec.critMilestoneStep && milestoneTier > 0
      ? Math.round(spec.critMilestoneStep * milestoneTier * 100) / 100
      : 0;

  let milestonePerk: string | null = null;
  if (lvl === 5 || lvl === MAX_SKILL_LEVEL) {
    const parts: string[] = [];
    if (spec.hasAreaMilestone) parts.push(`+${milestoneTier * 8}% Area`);
    if (bonusDurationSec > 0 && spec.durationLabel) {
      parts.push(`+${bonusDurationSec.toFixed(bonusDurationSec % 1 === 0 ? 0 : 1)}s ${spec.durationLabel}`);
    }
    if (bonusCritChance > 0) parts.push(`+${Math.round(bonusCritChance * 100)}% Crit`);
    if (parts.length > 0) milestonePerk = parts.join(' & ');
  }

  return {
    skillId: sk.id,
    upgradeLevel: lvl,
    maxLevel: MAX_SKILL_LEVEL,
    powerMult,
    effectiveMult,
    effectivePct,
    primaryLabel: spec.primaryLabel,
    primarySuffix: spec.primarySuffix ?? '',
    cooldown,
    areaMult,
    bonusDurationSec,
    effectiveDurationSec,
    durationLabel: spec.durationLabel ?? null,
    bonusCritChance,
    milestonePerk,
  };
}

export function formatSkillLevelTag(upgradeLevel: number): string {
  const lvl = clampSkillLevel(upgradeLevel);
  if (lvl >= MAX_SKILL_LEVEL) return `Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL} MAX`;
  if (lvl <= 0) return `Lv. 0/${MAX_SKILL_LEVEL} (Base)`;
  return `Lv. ${lvl}/${MAX_SKILL_LEVEL}`;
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
