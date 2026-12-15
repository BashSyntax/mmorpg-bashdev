import { ALL_EQUIP_SLOTS, clampEnhanceLevel, getItemDef, type ItemDefinition } from './Items';
import type { LevelUpEvent, ProgressionSystem } from './ProgressionSystem';
import type { PlayerClass } from './SkillsSystem';

export type QuestType = 'main' | 'side' | 'daily';
export type QuestStatus =
  | 'locked'
  | 'available'
  | 'active'
  | 'ready'
  | 'completed'
  | 'completed_today';

export type QuestObjectiveKind =
  | 'talk_npc'
  | 'kill'
  | 'collect'
  | 'enhance'
  | 'visit_zone'
  | 'upgrade_skill'
  | 'reach_level';
export type QuestNpcRole = 'quest' | 'merchant' | 'blacksmith';

export interface QuestObjectiveDef {
  id: string;
  label: string;
  kind: QuestObjectiveKind;
  target: number;
  /** Target NPC role for `talk_npc` objectives */
  targetNpcRole?: QuestNpcRole;
  /** Required grid zone key (`"0,-1"`, `"1,0"`, `"0,1"`, `"-1,0"`) for `visit_zone` or zone-specific `kill` */
  targetZoneKey?: string;
  /** Require a boss kill for `kill` objectives */
  requireBoss?: boolean;
  /** Minimum enhance level required (default 1) for `enhance` objectives */
  minEnhanceLevel?: number;
  /** Grid zone key used to pin this objective on the Full Grid World Map */
  mapZoneKey: string;
}

export interface QuestRewardItemSpec {
  itemId?: string;
  classGearTier?: 'rare' | 'epic' | 'legend';
  quantity: number;
}

export interface QuestDefinition {
  id: string;
  type: QuestType;
  title: string;
  unlockLevel: number;
  /** Optional prerequisite quest ID (used for Lv.1 sequential Main chain) */
  prereqQuestId?: string;
  /** When true, automatically completes & grants rewards as soon as all objectives finish */
  autoComplete?: boolean;
  giverRole: QuestNpcRole;
  giverName: string;
  description: string;
  dialoguePrompt?: string;
  objectives: readonly QuestObjectiveDef[];
  rewardExp: number;
  rewardGold: number;
  rewardItems: readonly QuestRewardItemSpec[];
}

export interface QuestRuntimeState {
  status: QuestStatus;
  progress: Record<string, number>;
  completions: number;
}

export interface QuestUpdateNotice {
  questId: string;
  questTitle: string;
  questType: QuestType;
  becameReady: boolean;
  unlockedNew?: boolean;
  summary: string;
}

export interface QuestClaimResult {
  ok: boolean;
  message: string;
  rewardSummary?: string;
  levelUp?: LevelUpEvent | null;
  newlyUnlockedMain?: QuestDefinition[];
}

export type NpcMarkerState = 'claim' | 'talk' | 'available' | 'progress' | 'none';

export interface SerializedQuestSystemV2 {
  version: 2;
  trackedQuestId: string | null;
  completedQuestIds: string[];
  dailyCompletedDate: Record<string, string>;
  activeStates: Record<string, { status: 'active' | 'ready'; progress: Record<string, number> }>;
  completions: Record<string, number>;
}

const CLASS_RARE_REWARD: Record<PlayerClass, string> = {
  warrior: 'knight_greatsword',
  mage: 'arcane_crystal_staff',
  archer: 'hunter_longbow',
  silat: 'crimson_steel_karambit',
  support: 'sacred_silver_tome',
  assassin: 'serrated_assassin_claws',
};

const CLASS_EPIC_REWARD: Record<PlayerClass, string> = {
  warrior: 'orc_horn_plate',
  mage: 'radiant_sanctuary_amulet',
  archer: 'skyrunner_greaves',
  silat: 'pusaka_emerald_karambit',
  support: 'sunfire_holy_grimoire',
  assassin: 'venom_obsidian_claws',
};

const CLASS_LEGEND_REWARD: Record<PlayerClass, string> = {
  warrior: 'aetheria_sovereign_blade',
  mage: 'dragonfire_staff',
  archer: 'windrunner_bow',
  silat: 'nusantara_sovereign_karambit',
  support: 'seraphim_winged_codex',
  assassin: 'eclipse_phantom_claws',
};

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const QUEST_CATALOG: readonly QuestDefinition[] = [
  // ============================================================================
  // 1. MAIN QUESTS (ONE-TIME ONLY, LEVEL-GATED AUTO-UNLOCK)
  // ============================================================================
  {
    id: 'main_awaken_technique',
    type: 'main',
    title: 'Awaken Your Technique',
    unlockLevel: 1,
    autoComplete: true,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Every skill has its own Skill Level (Lv. 0/10 – 10/10) and must be upgraded to at least Skill Lv. 1 before it can be used. Stronger Active & Passive skills also have Character Level requirements before you can learn them. Open the Skills menu and spend your Skill Point to learn your first skill!',
    dialoguePrompt:
      '"Open your Skills menu [V] and spend your starting Skill Point to raise your first Active Skill from Skill Lv. 0 to Skill Lv. 1!"',
    objectives: [
      {
        id: 'learn_first_skill',
        label: 'Open Skills [V] & upgrade Skill 1 (Skill Lv. 0 → Lv. 1)',
        kind: 'upgrade_skill',
        target: 1,
        mapZoneKey: '0,0',
      },
    ],
    rewardExp: 50,
    rewardGold: 150,
    rewardItems: [{ itemId: 'health_potion', quantity: 3 }],
  },
  {
    id: 'main_path_of_mastery',
    type: 'main',
    title: 'Path of Mastery',
    unlockLevel: 1,
    prereqQuestId: 'main_awaken_technique',
    autoComplete: true,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Every Character Level-Up grants +1 Skill Point, which can either unlock newly available skills once their Character Level requirement is met or raise an existing skill’s Skill Level (up to Lv. 10 MAX) for higher damage/healing and shorter cooldowns.',
    dialoguePrompt:
      '"Reach Character Lv. 3 to unlock your 2nd Active Skill’s Req. Char Lv. 3, and invest 3 total Skill Points in the Skills menu!"',
    objectives: [
      {
        id: 'reach_char_lv3',
        label: 'Reach Character Lv. 3 (unlocks Skill 2 Req. Char Lv. 3)',
        kind: 'reach_level',
        target: 3,
        mapZoneKey: '0,-1',
      },
      {
        id: 'spend_3_sp',
        label: 'Spend 3 total Skill Points in Skills [V]',
        kind: 'upgrade_skill',
        target: 3,
        mapZoneKey: '0,0',
      },
    ],
    rewardExp: 180,
    rewardGold: 400,
    rewardItems: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'health_potion', quantity: 3 },
    ],
  },
  {
    id: 'main_welcome',
    type: 'main',
    title: 'Welcome to Aetheria',
    unlockLevel: 1,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'You have arrived in Aetheria Town Plaza. Speak with Elder Kael in front of the Guild Hall to receive your sanctuary briefing and starter forging supplies.',
    dialoguePrompt:
      '"Welcome, young adventurer! Aetheria Town is a safe sanctuary. Take these Iron Ingots, Gold, and Potions — visit Blacksmith Doran to strengthen your weapon before stepping beyond the gates!"',
    objectives: [
      {
        id: 'talk_kael',
        label: 'Talk to Elder Kael in Town Plaza',
        kind: 'talk_npc',
        targetNpcRole: 'quest',
        target: 1,
        mapZoneKey: '0,0',
      },
    ],
    rewardExp: 50,
    rewardGold: 150,
    rewardItems: [
      { itemId: 'iron_ingot', quantity: 3 },
      { itemId: 'health_potion', quantity: 3 },
    ],
  },
  {
    id: 'main_gear_up',
    type: 'main',
    title: 'Gear Up',
    unlockLevel: 1,
    prereqQuestId: 'main_welcome',
    giverRole: 'blacksmith',
    giverName: 'Blacksmith Doran',
    description:
      'Visit Blacksmith Doran at the Eastern Forge in Town and use your Iron Ingots to enhance your weapon to +1.',
    dialoguePrompt:
      '"Good steel saves lives out in the meadow! Use the Iron Ingots and Gold Elder Kael gave you at my anvil to temper your weapon to +1."',
    objectives: [
      {
        id: 'talk_doran',
        label: 'Talk to Blacksmith Doran',
        kind: 'talk_npc',
        targetNpcRole: 'blacksmith',
        target: 1,
        mapZoneKey: '0,0',
      },
      {
        id: 'enhance_1',
        label: 'Use your Iron Ingots at Blacksmith Doran to enhance your weapon to +1',
        kind: 'enhance',
        minEnhanceLevel: 1,
        target: 1,
        mapZoneKey: '0,0',
      },
    ],
    rewardExp: 80,
    rewardGold: 150,
    rewardItems: [{ itemId: 'iron_ingot', quantity: 2 }],
  },
  {
    id: 'main_first_hunt',
    type: 'main',
    title: 'First Hunt',
    unlockLevel: 2,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Step through the North Gate of Town into Emerald Meadow (Lv. 1–10) and defeat 5 meadow monsters menacing the road.',
    objectives: [
      {
        id: 'enter_meadow',
        label: 'Enter Emerald Meadow (North)',
        kind: 'visit_zone',
        targetZoneKey: '0,-1',
        target: 1,
        mapZoneKey: '0,-1',
      },
      {
        id: 'kill_meadow',
        label: 'Defeat Emerald Meadow Monsters',
        kind: 'kill',
        targetZoneKey: '0,-1',
        target: 5,
        mapZoneKey: '0,-1',
      },
    ],
    rewardExp: 150,
    rewardGold: 200,
    rewardItems: [],
  },
  {
    id: 'main_supply_run',
    type: 'main',
    title: 'Supply Run',
    unlockLevel: 5,
    giverRole: 'merchant',
    giverName: 'Merchant Elara',
    description:
      'Check in with Merchant Elara at the Western Market Stalls, then gather 3 Monster Materials from fallen foes.',
    dialoguePrompt:
      '"Ah, just the hero I needed! Our caravan needs monster materials for potion crafting and armor repairs. Bring back 3 and I will reward you handsomely."',
    objectives: [
      {
        id: 'talk_elara',
        label: 'Talk to Merchant Elara in Town',
        kind: 'talk_npc',
        targetNpcRole: 'merchant',
        target: 1,
        mapZoneKey: '0,0',
      },
      {
        id: 'collect_mats',
        label: 'Collect Monster Materials',
        kind: 'collect',
        target: 3,
        mapZoneKey: '0,-1',
      },
    ],
    rewardExp: 260,
    rewardGold: 350,
    rewardItems: [{ classGearTier: 'rare', quantity: 1 }],
  },
  {
    id: 'main_frontier',
    type: 'main',
    title: 'Into the Frontier',
    unlockLevel: 10,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Pass through the East Gate into Whispering Woods (Lv. 11–20) and clear out 8 Frontier Monsters encroaching on the forest shrine.',
    objectives: [
      {
        id: 'enter_woods',
        label: 'Enter Whispering Woods (East)',
        kind: 'visit_zone',
        targetZoneKey: '1,0',
        target: 1,
        mapZoneKey: '1,0',
      },
      {
        id: 'kill_woods',
        label: 'Defeat Frontier Monsters',
        kind: 'kill',
        targetZoneKey: '1,0',
        target: 8,
        mapZoneKey: '1,0',
      },
    ],
    rewardExp: 500,
    rewardGold: 600,
    rewardItems: [{ classGearTier: 'epic', quantity: 1 }],
  },
  {
    id: 'main_warlord',
    type: 'main',
    title: 'Bane of the Warlord',
    unlockLevel: 15,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Venture through the South Gate into Crimson Ruins (Lv. 21–30) and vanquish the Ironhorn Orc Warlord Boss.',
    objectives: [
      {
        id: 'enter_crimson',
        label: 'Enter Crimson Ruins (South)',
        kind: 'visit_zone',
        targetZoneKey: '0,1',
        target: 1,
        mapZoneKey: '0,1',
      },
      {
        id: 'kill_boss',
        label: 'Defeat Ironhorn Orc Warlord',
        kind: 'kill',
        requireBoss: true,
        targetZoneKey: '0,1',
        target: 1,
        mapZoneKey: '0,1',
      },
    ],
    rewardExp: 1000,
    rewardGold: 1200,
    rewardItems: [{ classGearTier: 'legend', quantity: 1 }],
  },

  // ============================================================================
  // 2. SIDE QUESTS (ONE-TIME ONLY, MUST BE MANUALLY ACCEPTED FROM NPC)
  // ============================================================================
  {
    id: 'side_north_gate',
    type: 'side',
    title: 'Clearing the North Road',
    unlockLevel: 1,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Traveling merchants report ambushers right outside the North Gate. Clear 6 monsters in Emerald Meadow to reopen trade.',
    dialoguePrompt:
      '"If you have time to spare, adventurer, the North Road needs clearing. I can spare potions and coin for your trouble."',
    objectives: [
      {
        id: 'kill_north',
        label: 'Defeat Emerald Meadow Monsters',
        kind: 'kill',
        targetZoneKey: '0,-1',
        target: 6,
        mapZoneKey: '0,-1',
      },
    ],
    rewardExp: 140,
    rewardGold: 180,
    rewardItems: [{ itemId: 'mana_potion', quantity: 3 }],
  },
  {
    id: 'side_forge_order',
    type: 'side',
    title: "Doran's Tempered Steel",
    unlockLevel: 3,
    giverRole: 'blacksmith',
    giverName: 'Blacksmith Doran',
    description:
      'Blacksmith Doran wants to test your smithing discipline. Collect 4 Monster Materials and enhance any gear to +2.',
    dialoguePrompt:
      '"A +1 edge is only the beginning! Gather materials and forge a piece of gear to +2, and I will share my personal ingot stash."',
    objectives: [
      {
        id: 'collect_order',
        label: 'Collect Monster Materials',
        kind: 'collect',
        target: 4,
        mapZoneKey: '0,-1',
      },
      {
        id: 'enhance_2',
        label: 'Enhance any gear to +2',
        kind: 'enhance',
        minEnhanceLevel: 2,
        target: 1,
        mapZoneKey: '0,0',
      },
    ],
    rewardExp: 240,
    rewardGold: 300,
    rewardItems: [{ itemId: 'iron_ingot', quantity: 4 }],
  },
  {
    id: 'side_highland_scout',
    type: 'side',
    title: 'Echoes of the Highlands',
    unlockLevel: 15,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Strange crystal tremors have begun beyond the West Gate. Explore Misty Highlands (Lv. 31–40) and defeat 5 Highland Monsters.',
    dialoguePrompt:
      '"Only seasoned champions survive the West Gate. Scout Misty Highlands and bring word of the crystal guardians."',
    objectives: [
      {
        id: 'enter_highlands',
        label: 'Enter Misty Highlands (West)',
        kind: 'visit_zone',
        targetZoneKey: '-1,0',
        target: 1,
        mapZoneKey: '-1,0',
      },
      {
        id: 'kill_highlands',
        label: 'Defeat Highland Monsters',
        kind: 'kill',
        targetZoneKey: '-1,0',
        target: 5,
        mapZoneKey: '-1,0',
      },
    ],
    rewardExp: 900,
    rewardGold: 1000,
    rewardItems: [{ classGearTier: 'epic', quantity: 1 }],
  },
  {
    id: 'side_caldera_expedition',
    type: 'side',
    title: 'Into the Obsidian Caldera',
    unlockLevel: 35,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'A volcanic rift has opened south of Misty Highlands. Venture into Obsidian Caldera (Lv. 41–50) and defeat 6 volcanic monsters (Ash Stalkers, Magma Golems, or Cinder Wraiths).',
    dialoguePrompt:
      '"Beyond the southern edge of Misty Highlands lies the Obsidian Caldera. Only our strongest heroes dare face the volcanic fiends within."',
    objectives: [
      {
        id: 'enter_caldera',
        label: 'Enter Obsidian Caldera (Lv. 41–50)',
        kind: 'visit_zone',
        targetZoneKey: '-1,1',
        target: 1,
        mapZoneKey: '-1,1',
      },
      {
        id: 'kill_caldera_mobs',
        label: 'Defeat Obsidian Caldera Monsters',
        kind: 'kill',
        targetZoneKey: '-1,1',
        target: 6,
        mapZoneKey: '-1,1',
      },
    ],
    rewardExp: 2400,
    rewardGold: 1600,
    rewardItems: [
      { itemId: 'iron_ingot', quantity: 5 },
      { itemId: 'greater_health_potion', quantity: 4 },
    ],
  },
  {
    id: 'side_ignis_overlord',
    type: 'side',
    title: 'Slayer of the Ignis Overlord',
    unlockLevel: 41,
    prereqQuestId: 'side_caldera_expedition',
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'The Ignis Overlord (Lv. 50) rules the northern volcanic crater of Obsidian Caldera. Dodge its Magma Eruption and Inferno Cleave telegraphs manually and vanquish the demon knight!',
    dialoguePrompt:
      '"The Ignis Overlord commands the heart of the caldera. Auto-Battle will not save you from its molten wrath—read its red warning zones and strike true!"',
    objectives: [
      {
        id: 'defeat_ignis_overlord',
        label: 'Defeat Ignis Overlord (Lv. 50 Boss)',
        kind: 'kill',
        requireBoss: true,
        targetZoneKey: '-1,1',
        target: 1,
        mapZoneKey: '-1,1',
      },
    ],
    rewardExp: 5500,
    rewardGold: 3500,
    rewardItems: [
      { itemId: 'ignis_overlord_crown', quantity: 1 },
      { itemId: 'mana_herb', quantity: 5 },
    ],
  },

  // ============================================================================
  // 3. DAILY QUESTS (ONLY REPEATABLE CATEGORY — RESETS ONCE PER LOCAL DAY)
  // ============================================================================
  {
    id: 'daily_meadow_patrol',
    type: 'daily',
    title: '[Daily] Meadow Patrol',
    unlockLevel: 1,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Daily Sanctuary Duty: Patrol Emerald Meadow (North) and defeat 8 monsters. Resets every calendar day.',
    objectives: [
      {
        id: 'kill_patrol',
        label: 'Defeat Emerald Meadow Monsters',
        kind: 'kill',
        targetZoneKey: '0,-1',
        target: 8,
        mapZoneKey: '0,-1',
      },
    ],
    rewardExp: 180,
    rewardGold: 240,
    rewardItems: [{ itemId: 'health_potion', quantity: 2 }],
  },
  {
    id: 'daily_frontier_bounty',
    type: 'daily',
    title: '[Daily] Frontier Bounty',
    unlockLevel: 8,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Daily Frontier Contract: Thin the monsters of Whispering Woods (East, Lv. 11–20) by defeating 10 foes.',
    objectives: [
      {
        id: 'kill_frontier_daily',
        label: 'Defeat Whispering Woods Monsters',
        kind: 'kill',
        targetZoneKey: '1,0',
        target: 10,
        mapZoneKey: '1,0',
      },
    ],
    rewardExp: 420,
    rewardGold: 520,
    rewardItems: [{ itemId: 'iron_ingot', quantity: 3 }],
  },
  {
    id: 'daily_boss_hunter',
    type: 'daily',
    title: '[Daily] Boss Hunter',
    unlockLevel: 12,
    giverRole: 'quest',
    giverName: 'Elder Kael',
    description:
      'Daily Warlord Bounty: Enter Crimson Ruins (South, Lv. 21–30) and defeat 1 Ironhorn Orc Warlord Boss.',
    objectives: [
      {
        id: 'kill_boss_daily',
        label: 'Defeat Orc Warlord Boss',
        kind: 'kill',
        requireBoss: true,
        targetZoneKey: '0,1',
        target: 1,
        mapZoneKey: '0,1',
      },
    ],
    rewardExp: 750,
    rewardGold: 900,
    rewardItems: [{ classGearTier: 'rare', quantity: 1 }],
  },
];

export function resolveRewardItemDef(
  spec: QuestRewardItemSpec,
  role: PlayerClass,
): ItemDefinition | null {
  const id =
    spec.itemId ??
    (spec.classGearTier === 'legend'
      ? CLASS_LEGEND_REWARD[role]
      : spec.classGearTier === 'epic'
        ? CLASS_EPIC_REWARD[role]
        : spec.classGearTier === 'rare'
          ? CLASS_RARE_REWARD[role]
          : null);
  return id ? getItemDef(id) : null;
}

/**
 * Overhauled 3-Tier MMORPG Quest System:
 * - Main Quests (`type: 'main'`): strictly one-time, auto-unlock on level threshold, supports `talk_npc` & `visit_zone`.
 * - Side Quests (`type: 'side'`): strictly one-time, NPC-initiated only (never auto-accepted).
 * - Daily Quests (`type: 'daily'`): ONLY repeatable category, tracked by local `YYYY-MM-DD` date.
 */
export class QuestSystem {
  private completedQuestIds = new Set<string>();
  private dailyCompletedDate: Record<string, string> = {};
  private activeStates = new Map<
    string,
    { status: 'active' | 'ready'; progress: Record<string, number> }
  >();
  private completions = new Map<string, number>();
  private trackedQuestId: string | null = null;
  private readonly listeners = new Set<() => void>();
  private dateProvider: () => string = () => getLocalDateKey();

  constructor(private readonly progression: ProgressionSystem) {
    this.progression.attachQuestSerializer(() => this.serialize());
    this.deserialize(this.progression.getLoadedQuestsData());
    if (this.progression.character) {
      this.syncAutoUnlockMainQuests(this.progression.character.level, false);
      this.syncEnhanceObjectives(false);
    }
  }

  /** Optional date override for deterministic daily-reset testing */
  setDateProvider(fn: () => string): void {
    this.dateProvider = fn;
  }

  getTodayKey(): string {
    return this.dateProvider();
  }

  reset(): void {
    this.completedQuestIds.clear();
    this.dailyCompletedDate = {};
    this.activeStates.clear();
    this.completions.clear();
    this.trackedQuestId = null;
    if (this.progression.character) {
      this.syncAutoUnlockMainQuests(this.progression.character.level, false);
    }
    this.emitChange();
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    for (const fn of this.listeners) fn();
  }

  getQuestDef(questId: string): QuestDefinition | null {
    return QUEST_CATALOG.find((q) => q.id === questId) ?? null;
  }

  getCompletedQuestIds(): string[] {
    return [...this.completedQuestIds];
  }

  getDailyCompletedDateMap(): Record<string, string> {
    return { ...this.dailyCompletedDate };
  }

  getQuestState(questId: string): QuestRuntimeState {
    const def = this.getQuestDef(questId);
    const completions = this.completions.get(questId) ?? 0;
    if (!def) {
      return { status: 'locked', progress: {}, completions: 0 };
    }

    const active = this.activeStates.get(questId);
    if (active) {
      return {
        status: active.status,
        progress: { ...active.progress },
        completions,
      };
    }

    const emptyProgress: Record<string, number> = {};
    for (const obj of def.objectives) emptyProgress[obj.id] = 0;

    if (def.type === 'main' || def.type === 'side') {
      if (this.completedQuestIds.has(questId)) {
        const doneProgress: Record<string, number> = {};
        for (const obj of def.objectives) doneProgress[obj.id] = obj.target;
        return { status: 'completed', progress: doneProgress, completions };
      }
      const heroLvl = this.progression.character?.level ?? 1;
      const prereqMet = !def.prereqQuestId || this.completedQuestIds.has(def.prereqQuestId);
      if (heroLvl < def.unlockLevel || !prereqMet) {
        return { status: 'locked', progress: emptyProgress, completions };
      }
      return { status: 'available', progress: emptyProgress, completions };
    }

    // Daily quest
    const today = this.getTodayKey();
    if (this.dailyCompletedDate[questId] === today) {
      const doneProgress: Record<string, number> = {};
      for (const obj of def.objectives) doneProgress[obj.id] = obj.target;
      return { status: 'completed_today', progress: doneProgress, completions };
    }
    const heroLvl = this.progression.character?.level ?? 1;
    if (heroLvl < def.unlockLevel) {
      return { status: 'locked', progress: emptyProgress, completions };
    }
    return { status: 'available', progress: emptyProgress, completions };
  }

  getAllQuests(): Array<{ def: QuestDefinition; state: QuestRuntimeState }> {
    return QUEST_CATALOG.map((def) => ({
      def,
      state: this.getQuestState(def.id),
    }));
  }

  /**
   * Automatically unlocks & activates level-eligible Main Quests without requiring an NPC visit first.
   * Returns any newly unlocked Main Quests so callers can show a golden toast banner.
   */
  syncAutoUnlockMainQuests(heroLevel: number, persist = true): QuestDefinition[] {
    const unlocked: QuestDefinition[] = [];
    let dirty = false;

    for (const def of QUEST_CATALOG) {
      if (def.type !== 'main') continue;
      if (this.completedQuestIds.has(def.id)) continue;
      if (this.activeStates.has(def.id)) continue;
      if (heroLevel < def.unlockLevel) continue;
      if (def.prereqQuestId && !this.completedQuestIds.has(def.prereqQuestId)) continue;

      const progress: Record<string, number> = {};
      for (const obj of def.objectives) progress[obj.id] = 0;

      // Auto-credit visit_zone, enhance, upgrade_skill & reach_level so existing saves never get stuck
      const curZoneKey = `${this.progression.currentZone.x},${this.progression.currentZone.y}`;
      const maxOwnedEnhance = this.getMaxOwnedEnhanceLevel();
      const totalSpentSp = this.progression.getTotalSkillPointsSpent();
      for (const obj of def.objectives) {
        if (obj.kind === 'visit_zone' && obj.targetZoneKey === curZoneKey) {
          progress[obj.id] = obj.target;
        } else if (obj.kind === 'enhance' && maxOwnedEnhance >= (obj.minEnhanceLevel ?? 1)) {
          progress[obj.id] = obj.target;
        } else if (obj.kind === 'upgrade_skill') {
          progress[obj.id] = Math.min(obj.target, totalSpentSp);
        } else if (obj.kind === 'reach_level') {
          progress[obj.id] = Math.min(obj.target, heroLevel);
        }
      }

      const allDone = def.objectives.every((o) => (progress[o.id] ?? 0) >= o.target);
      this.activeStates.set(def.id, {
        status: allDone ? 'ready' : 'active',
        progress,
      });
      unlocked.push(def);
      dirty = true;

      // Prioritize tracking Skill Tutorial quests & newest Main Quests
      const curTracked = this.getTrackedQuest();
      if (
        !curTracked ||
        def.id === 'main_awaken_technique' ||
        (curTracked.def.type !== 'main' && curTracked.state.status !== 'ready')
      ) {
        this.trackedQuestId = def.id;
      }
    }

    if (dirty) {
      if (persist) this.progression.save();
      this.emitChange();
    }
    return unlocked;
  }

  /** Per-NPC overhead marker priority: Ready `?` (Gold) > Active Talk `!`/`?` (Gold) > New Side/Daily `!` > Active `?` (Silver) */
  getNpcMarkerState(role: QuestNpcRole): NpcMarkerState {
    let hasClaim = false;
    let hasTalk = false;
    let hasAvailable = false;
    let hasProgress = false;

    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status === 'ready' && (def.giverRole === role || (role === 'quest' && def.type === 'main'))) {
        hasClaim = true;
      }
      if (st.status === 'active') {
        const needsTalkHere = def.objectives.some(
          (o) => o.kind === 'talk_npc' && o.targetNpcRole === role && (st.progress[o.id] ?? 0) < o.target,
        );
        if (needsTalkHere) hasTalk = true;
        if (def.giverRole === role) hasProgress = true;
      }
      if (st.status === 'available' && def.type !== 'main' && def.giverRole === role) {
        hasAvailable = true;
      }
    }

    if (hasClaim) return 'claim';
    if (hasTalk) return 'talk';
    if (hasAvailable) return 'available';
    if (hasProgress) return 'progress';
    return 'none';
  }

  /** Legacy alias for Elder Kael overhead marker */
  getElderMarkerState(): NpcMarkerState {
    return this.getNpcMarkerState('quest');
  }

  getReadyQuestCount(): number {
    let count = 0;
    for (const st of this.activeStates.values()) {
      if (st.status === 'ready') count++;
    }
    return count;
  }

  /** Map from grid zone key (`"0,0"`, `"0,-1"`, etc.) to active/ready quest titles pinned there */
  getZoneQuestPins(): Map<string, Array<{ questId: string; title: string; type: QuestType; ready: boolean }>> {
    const pins = new Map<string, Array<{ questId: string; title: string; type: QuestType; ready: boolean }>>();

    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status !== 'active' && st.status !== 'ready') continue;

      const zoneKeys = new Set<string>();
      if (st.status === 'ready') {
        zoneKeys.add('0,0'); // Turn-in in Aetheria Town
      } else {
        for (const obj of def.objectives) {
          if ((st.progress[obj.id] ?? 0) < obj.target) {
            zoneKeys.add(obj.mapZoneKey);
          }
        }
      }

      for (const key of zoneKeys) {
        const list = pins.get(key) ?? [];
        list.push({
          questId: def.id,
          title: def.title,
          type: def.type,
          ready: st.status === 'ready',
        });
        pins.set(key, list);
      }
    }

    return pins;
  }

  getTrackedQuest(): { def: QuestDefinition; state: QuestRuntimeState } | null {
    if (this.trackedQuestId) {
      const def = this.getQuestDef(this.trackedQuestId);
      const st = def ? this.getQuestState(def.id) : null;
      if (def && st && (st.status === 'active' || st.status === 'ready')) {
        return { def, state: st };
      }
    }
    // Priority fallback: Ready Main -> Active Main -> Ready any -> Active any
    const priorityOrder = (def: QuestDefinition, status: QuestStatus) => {
      const typeScore = def.type === 'main' ? 0 : def.type === 'side' ? 10 : 20;
      const readyScore = status === 'ready' ? 0 : 1;
      return typeScore + readyScore;
    };

    let best: { def: QuestDefinition; state: QuestRuntimeState; score: number } | null = null;
    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status !== 'active' && st.status !== 'ready') continue;
      const score = priorityOrder(def, st.status);
      if (!best || score < best.score) {
        best = { def, state: st, score };
      }
    }

    if (best) {
      this.trackedQuestId = best.def.id;
      return { def: best.def, state: best.state };
    }
    return null;
  }

  setTrackedQuest(questId: string): boolean {
    const def = this.getQuestDef(questId);
    if (!def) return false;
    const st = this.getQuestState(questId);
    if (st.status !== 'active' && st.status !== 'ready') return false;
    this.trackedQuestId = questId;
    this.progression.save();
    this.emitChange();
    return true;
  }

  /** Manually accept a Side or Daily quest from an NPC (Main quests auto-unlock) */
  acceptQuest(questId: string): { ok: boolean; message: string } {
    const def = this.getQuestDef(questId);
    if (!def) return { ok: false, message: 'Quest not found.' };
    const st = this.getQuestState(questId);

    if (st.status === 'completed') {
      return { ok: false, message: 'This quest is one-time only and already completed.' };
    }
    if (st.status === 'completed_today') {
      return { ok: false, message: 'Completed Today (Resets Tomorrow).' };
    }
    if (st.status === 'locked') {
      return { ok: false, message: `Requires Level ${def.unlockLevel}.` };
    }
    if (st.status !== 'available') {
      return { ok: false, message: 'Quest is already active.' };
    }

    const progress: Record<string, number> = {};
    const curZoneKey = `${this.progression.currentZone.x},${this.progression.currentZone.y}`;
    const maxOwnedEnhance = this.getMaxOwnedEnhanceLevel();
    const totalSpentSp = this.progression.getTotalSkillPointsSpent();
    const heroLvl = this.progression.character?.level ?? 1;
    for (const obj of def.objectives) {
      if (obj.kind === 'visit_zone' && obj.targetZoneKey === curZoneKey) {
        progress[obj.id] = obj.target;
      } else if (obj.kind === 'enhance' && maxOwnedEnhance >= (obj.minEnhanceLevel ?? 1)) {
        progress[obj.id] = obj.target;
      } else if (obj.kind === 'upgrade_skill') {
        progress[obj.id] = Math.min(obj.target, totalSpentSp);
      } else if (obj.kind === 'reach_level') {
        progress[obj.id] = Math.min(obj.target, heroLvl);
      } else {
        progress[obj.id] = 0;
      }
    }

    const allDone = def.objectives.every((o) => (progress[o.id] ?? 0) >= o.target);
    this.activeStates.set(def.id, {
      status: allDone ? 'ready' : 'active',
      progress,
    });

    if (!this.trackedQuestId || !this.getTrackedQuest()) {
      this.trackedQuestId = def.id;
    }

    this.progression.save();
    this.emitChange();
    return { ok: true, message: `Quest Accepted: ${def.title}` };
  }

  claimQuest(questId: string): QuestClaimResult {
    const ch = this.progression.character;
    if (!ch) return { ok: false, message: 'No active character.' };
    const def = this.getQuestDef(questId);
    if (!def) return { ok: false, message: 'Quest not found.' };
    const st = this.getQuestState(questId);

    if (st.status !== 'ready') {
      return { ok: false, message: 'Quest objectives are not yet complete.' };
    }

    // Verify bag space for item rewards
    for (const spec of def.rewardItems) {
      const itemDef = resolveRewardItemDef(spec, ch.role);
      if (itemDef && !this.progression.canFitItem(itemDef.id, spec.quantity)) {
        return { ok: false, message: 'Inventory bag is full! Free a slot to claim rewards.' };
      }
    }

    const rewardParts: string[] = [];
    if (def.rewardGold > 0) {
      this.progression.addGold(def.rewardGold);
      rewardParts.push(`+${def.rewardGold} G`);
    }

    let levelUp: LevelUpEvent | null = null;
    if (def.rewardExp > 0) {
      levelUp = this.progression.awardExp(def.rewardExp);
      rewardParts.push(`+${def.rewardExp} EXP`);
    }

    for (const spec of def.rewardItems) {
      const itemDef = resolveRewardItemDef(spec, ch.role);
      if (itemDef) {
        this.progression.addItem(itemDef.id, spec.quantity);
        rewardParts.push(
          spec.quantity > 1 ? `${spec.quantity}× ${itemDef.name}` : itemDef.name,
        );
      }
    }

    // Finalize strict category completion rules
    this.activeStates.delete(questId);
    this.completions.set(questId, (this.completions.get(questId) ?? 0) + 1);

    if (def.type === 'daily') {
      this.dailyCompletedDate[questId] = this.getTodayKey();
    } else {
      // Main & Side are strictly one-time only
      this.completedQuestIds.add(questId);
    }

    if (this.trackedQuestId === questId) {
      this.trackedQuestId = null;
    }

    // Check if completing this quest or leveling up unlocks new Main Quests
    const newlyUnlockedMain = this.syncAutoUnlockMainQuests(ch.level, false);
    this.getTrackedQuest();

    this.progression.save();
    this.emitChange();

    const rewardSummary = rewardParts.join(' · ');
    return {
      ok: true,
      message: `Quest Completed: ${def.title}! (${rewardSummary})`,
      rewardSummary,
      levelUp,
      newlyUnlockedMain,
    };
  }

  /** Hook: Player speaks with an NPC (`quest` Elder Kael, `merchant` Elara, `blacksmith` Doran) */
  onTalkToNpc(role: QuestNpcRole): QuestUpdateNotice[] {
    return this.advanceMatchingObjectives((obj) => obj.kind === 'talk_npc' && obj.targetNpcRole === role, 1);
  }

  /** Hook: Player enters a world grid zone (`"0,0"`, `"0,-1"`, `"1,0"`, `"0,1"`, `"-1,0"`) */
  onEnterZone(zoneKey: string): QuestUpdateNotice[] {
    return this.advanceMatchingObjectives(
      (obj) => obj.kind === 'visit_zone' && obj.targetZoneKey === zoneKey,
      1,
    );
  }

  /** Hook: Enemy slain in `zoneKey` */
  onEnemyKilled(isBoss: boolean, zoneKey: string): QuestUpdateNotice[] {
    return this.advanceMatchingObjectives((obj) => {
      if (obj.kind !== 'kill') return false;
      if (obj.requireBoss && !isBoss) return false;
      if (obj.targetZoneKey && obj.targetZoneKey !== zoneKey) return false;
      return true;
    }, 1);
  }

  /** Hook: Monster material picked up */
  onMaterialCollected(itemId: string, quantity = 1): QuestUpdateNotice[] {
    const def = getItemDef(itemId);
    if (!def || def.category !== 'material') return [];
    return this.advanceMatchingObjectives((obj) => obj.kind === 'collect', Math.max(1, quantity));
  }

  /** Hook: Skill learned or upgraded in SkillsModal (updates `upgrade_skill` & auto-completes skill tutorial quests) */
  onSkillUpgraded(): { notices: QuestUpdateNotice[]; autoClaimed: QuestClaimResult[] } {
    return this.syncSkillAndLevelObjectives(true);
  }

  /** Hook: Character leveled up (updates `reach_level` objectives and auto-completes eligible skill quests) */
  onCharacterLevelChanged(): { notices: QuestUpdateNotice[]; autoClaimed: QuestClaimResult[] } {
    return this.syncSkillAndLevelObjectives(true);
  }

  /**
   * Synchronizes all active `upgrade_skill` and `reach_level` objectives against current
   * character level and total spent Skill Points (also handles retroactive save sync & auto-complete).
   */
  syncSkillAndLevelObjectives(persist = true): {
    notices: QuestUpdateNotice[];
    autoClaimed: QuestClaimResult[];
  } {
    const ch = this.progression.character;
    if (!ch) return { notices: [], autoClaimed: [] };

    const notices: QuestUpdateNotice[] = [];
    const autoClaimed: QuestClaimResult[] = [];
    const readyAutoIds: string[] = [];
    let dirty = false;

    const totalSpentSp = this.progression.getTotalSkillPointsSpent();
    const heroLvl = ch.level;

    for (const def of QUEST_CATALOG) {
      const active = this.activeStates.get(def.id);
      if (!active) continue;

      if (active.status === 'ready') {
        if (def.autoComplete) readyAutoIds.push(def.id);
        continue;
      }

      let updatedObj: QuestObjectiveDef | null = null;
      for (const obj of def.objectives) {
        let nextVal = active.progress[obj.id] ?? 0;
        if (obj.kind === 'upgrade_skill') {
          nextVal = Math.max(nextVal, Math.min(obj.target, totalSpentSp));
        } else if (obj.kind === 'reach_level') {
          nextVal = Math.max(nextVal, Math.min(obj.target, heroLvl));
        } else {
          continue;
        }
        if (nextVal > (active.progress[obj.id] ?? 0)) {
          active.progress[obj.id] = nextVal;
          updatedObj = obj;
          dirty = true;
        }
      }

      if (updatedObj) {
        const allDone = def.objectives.every((o) => (active.progress[o.id] ?? 0) >= o.target);
        if (allDone) {
          active.status = 'ready';
          if (def.autoComplete) {
            readyAutoIds.push(def.id);
          } else {
            notices.push({
              questId: def.id,
              questTitle: def.title,
              questType: def.type,
              becameReady: true,
              summary: `Quest Ready: ${def.title} — Claim your reward!`,
            });
          }
        } else {
          notices.push({
            questId: def.id,
            questTitle: def.title,
            questType: def.type,
            becameReady: false,
            summary: `${def.title}: ${updatedObj.label} (${active.progress[updatedObj.id]}/${updatedObj.target})`,
          });
        }
      }
    }

    // Auto-claim completed skill tutorial quests & cascade check (e.g. if existing high-level save satisfies both!)
    for (const qid of readyAutoIds) {
      const claimed = this.claimQuest(qid);
      if (claimed.ok) {
        autoClaimed.push(claimed);
        dirty = false; // claimQuest already saved & emitted
        // If claiming unlocked a follow-up autoComplete quest that is also already satisfied, sync it cleanly
        if (claimed.newlyUnlockedMain && claimed.newlyUnlockedMain.length > 0) {
          const cascaded = this.syncSkillAndLevelObjectives(persist);
          notices.push(...cascaded.notices);
          autoClaimed.push(...cascaded.autoClaimed);
        }
      }
    }

    if (dirty) {
      if (persist) this.progression.save();
      this.emitChange();
    }
    return { notices, autoClaimed };
  }

  /** Hook: Gear enhanced at Blacksmith Doran (equipped OR bag gear) */
  onGearEnhanced(newLevel: number): QuestUpdateNotice[] {
    const effectiveMax = Math.max(clampEnhanceLevel(newLevel), this.getMaxOwnedEnhanceLevel());
    if (effectiveMax < 1) return [];
    return this.advanceMatchingObjectives(
      (obj) => obj.kind === 'enhance' && effectiveMax >= (obj.minEnhanceLevel ?? 1),
      1,
    );
  }

  /**
   * Anti-softlock check: scans both equipped gear and inventory bag gear and auto-completes
   * any active `enhance` objective the player already satisfies (e.g. enhanced before/during quest).
   */
  syncEnhanceObjectives(persist = true): QuestUpdateNotice[] {
    const maxOwned = this.getMaxOwnedEnhanceLevel();
    if (maxOwned < 1) return [];
    return this.advanceMatchingObjectives(
      (obj) => obj.kind === 'enhance' && maxOwned >= (obj.minEnhanceLevel ?? 1),
      1,
      persist,
    );
  }

  /** Highest enhancement level across all currently equipped and bag equipment items */
  getMaxOwnedEnhanceLevel(): number {
    let maxLvl = 0;
    const ch = this.progression.character;
    if (ch) {
      for (const eqSlot of ALL_EQUIP_SLOTS) {
        if (!ch.equipment[eqSlot]) continue;
        const lvl = clampEnhanceLevel(ch.equipmentEnhance[eqSlot]);
        if (lvl > maxLvl) maxLvl = lvl;
      }
    }
    for (const slot of this.progression.inventory) {
      const def = getItemDef(slot.itemId);
      if (!def || def.category !== 'equipment') continue;
      const lvl = clampEnhanceLevel(slot.enhanceLevel);
      if (lvl > maxLvl) maxLvl = lvl;
    }
    return maxLvl;
  }

  /** Check if an NPC has an active `talk_npc` objective or ready quest or available side quest */
  getRelevantQuestsForNpc(role: QuestNpcRole): Array<{ def: QuestDefinition; state: QuestRuntimeState }> {
    return this.getAllQuests().filter(({ def, state }) => {
      if (role === 'quest') {
        // Elder Kael shows all non-locked quests (Main, Side, Daily) so he's the central Quest Hub
        return state.status !== 'locked';
      }
      const isGiver = def.giverRole === role;
      const hasTalk = def.objectives.some((o) => o.kind === 'talk_npc' && o.targetNpcRole === role);
      return (isGiver || hasTalk) && state.status !== 'locked';
    });
  }

  private advanceMatchingObjectives(
    predicate: (obj: QuestObjectiveDef) => boolean,
    delta: number,
    persist = true,
  ): QuestUpdateNotice[] {
    const notices: QuestUpdateNotice[] = [];
    let dirty = false;

    for (const def of QUEST_CATALOG) {
      const active = this.activeStates.get(def.id);
      if (!active || active.status !== 'active') continue;

      let updatedObj: QuestObjectiveDef | null = null;
      for (const obj of def.objectives) {
        if (!predicate(obj)) continue;
        const cur = active.progress[obj.id] ?? 0;
        if (cur >= obj.target) continue;
        active.progress[obj.id] = Math.min(obj.target, cur + delta);
        updatedObj = obj;
        dirty = true;
      }

      if (updatedObj) {
        const allDone = def.objectives.every((o) => (active.progress[o.id] ?? 0) >= o.target);
        if (allDone) {
          active.status = 'ready';
          notices.push({
            questId: def.id,
            questTitle: def.title,
            questType: def.type,
            becameReady: true,
            summary: `Quest Ready: ${def.title} — Claim your reward!`,
          });
        } else {
          notices.push({
            questId: def.id,
            questTitle: def.title,
            questType: def.type,
            becameReady: false,
            summary: `${def.title}: ${updatedObj.label} (${active.progress[updatedObj.id]}/${updatedObj.target})`,
          });
        }
      }
    }

    if (dirty) {
      if (persist) this.progression.save();
      this.emitChange();
    }
    return notices;
  }

  serialize(): SerializedQuestSystemV2 {
    const activeObj: SerializedQuestSystemV2['activeStates'] = {};
    for (const [id, st] of this.activeStates.entries()) {
      activeObj[id] = { status: st.status, progress: { ...st.progress } };
    }
    const compObj: Record<string, number> = {};
    for (const [id, c] of this.completions.entries()) {
      if (c > 0) compObj[id] = c;
    }
    return {
      version: 2,
      trackedQuestId: this.trackedQuestId,
      completedQuestIds: [...this.completedQuestIds],
      dailyCompletedDate: { ...this.dailyCompletedDate },
      activeStates: activeObj,
      completions: compObj,
    };
  }

  deserialize(raw: unknown): void {
    this.completedQuestIds.clear();
    this.dailyCompletedDate = {};
    this.activeStates.clear();
    this.completions.clear();
    this.trackedQuestId = null;

    if (!raw || typeof raw !== 'object') return;
    const data = raw as Partial<SerializedQuestSystemV2>;

    // Backward-compatible: ignore old v1 quest IDs gracefully and start fresh Main auto-unlocks
    if (data.version !== 2) return;

    if (Array.isArray(data.completedQuestIds)) {
      for (const id of data.completedQuestIds) {
        if (typeof id === 'string' && this.getQuestDef(id)) {
          this.completedQuestIds.add(id);
        }
      }
    }

    if (data.dailyCompletedDate && typeof data.dailyCompletedDate === 'object') {
      for (const [id, dateStr] of Object.entries(data.dailyCompletedDate)) {
        if (typeof dateStr === 'string' && this.getQuestDef(id)) {
          this.dailyCompletedDate[id] = dateStr;
        }
      }
    }

    if (data.completions && typeof data.completions === 'object') {
      for (const [id, count] of Object.entries(data.completions)) {
        if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
          this.completions.set(id, Math.floor(count));
        }
      }
    }

    if (data.activeStates && typeof data.activeStates === 'object') {
      for (const [id, st] of Object.entries(data.activeStates)) {
        const def = this.getQuestDef(id);
        if (!def || !st || typeof st !== 'object') continue;
        if (this.completedQuestIds.has(id)) continue;
        const status = st.status === 'ready' ? 'ready' : 'active';
        const progress: Record<string, number> = {};
        for (const obj of def.objectives) {
          const v = st.progress?.[obj.id];
          progress[obj.id] =
            typeof v === 'number' && Number.isFinite(v)
              ? Math.max(0, Math.min(obj.target, Math.floor(v)))
              : 0;
        }
        this.activeStates.set(id, { status, progress });
      }
    }

    if (typeof data.trackedQuestId === 'string' && this.getQuestDef(data.trackedQuestId)) {
      this.trackedQuestId = data.trackedQuestId;
    } else {
      this.getTrackedQuest();
    }
  }
}
