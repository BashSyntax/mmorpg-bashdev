import { getItemDef, type ItemDefinition } from './Items';
import type { LevelUpEvent, ProgressionSystem } from './ProgressionSystem';
import type { PlayerClass } from './SkillsSystem';

export type QuestStatus = 'available' | 'active' | 'ready' | 'completed';
export type QuestObjectiveKind = 'kill_goblin' | 'kill_boss' | 'collect_material' | 'enhance_gear';

export interface QuestObjectiveDef {
  id: string;
  label: string;
  kind: QuestObjectiveKind;
  target: number;
}

export interface QuestRewardItemSpec {
  itemId?: string;
  classGearTier?: 'rare' | 'epic';
  quantity: number;
}

export interface QuestDefinition {
  id: string;
  title: string;
  giverName: string;
  repeatable: boolean;
  description: string;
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
  becameReady: boolean;
  summary: string;
}

export interface QuestClaimResult {
  ok: boolean;
  message: string;
  rewardSummary?: string;
  levelUp?: LevelUpEvent | null;
}

export type ElderMarkerState = 'claim' | 'available' | 'progress' | 'none';

export interface SerializedQuestSystem {
  trackedQuestId: string | null;
  states: Record<string, QuestRuntimeState>;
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

export const QUEST_CATALOG: readonly QuestDefinition[] = [
  {
    id: 'goblin_menace',
    title: 'Goblin Menace',
    giverName: 'Elder Kael',
    repeatable: false,
    description:
      'Goblin raiders are encroaching on the northern ruins. Clear out 5 Goblin Raiders to secure the sanctuary perimeter.',
    objectives: [
      { id: 'goblins', label: 'Goblins Defeated', kind: 'kill_goblin', target: 5 },
    ],
    rewardExp: 120,
    rewardGold: 150,
    rewardItems: [{ itemId: 'health_potion', quantity: 3 }],
  },
  {
    id: 'first_forging',
    title: 'First Forging',
    giverName: 'Elder Kael',
    repeatable: false,
    description:
      'Visit Blacksmith Doran at the eastern forge and temper any piece of weapon or armor to +1 or higher.',
    objectives: [
      { id: 'enhance', label: 'Gear Enhanced (+1)', kind: 'enhance_gear', target: 1 },
    ],
    rewardExp: 100,
    rewardGold: 200,
    rewardItems: [{ itemId: 'iron_ingot', quantity: 3 }],
  },
  {
    id: 'hunters_spoils',
    title: "Hunter's Spoils",
    giverName: 'Elder Kael',
    repeatable: true,
    description:
      'Thin the goblin packs and salvage monster forging materials for the sanctuary smithy. Rewarded with class-matched Rare gear.',
    objectives: [
      { id: 'goblins', label: 'Goblins Defeated', kind: 'kill_goblin', target: 8 },
      { id: 'materials', label: 'Monster Materials', kind: 'collect_material', target: 2 },
    ],
    rewardExp: 220,
    rewardGold: 300,
    rewardItems: [{ classGearTier: 'rare', quantity: 1 }],
  },
  {
    id: 'bane_of_orc_boss',
    title: 'Bane of the Orc Boss',
    giverName: 'Elder Kael',
    repeatable: true,
    description:
      'Vanquish the towering Ironhorn Orc Boss commanding the northern shrine. Earn renown, Gold, and class-matched Epic gear.',
    objectives: [
      { id: 'boss', label: 'Orc Boss Defeated', kind: 'kill_boss', target: 1 },
    ],
    rewardExp: 600,
    rewardGold: 750,
    rewardItems: [{ classGearTier: 'epic', quantity: 1 }],
  },
];

export function resolveRewardItemDef(
  spec: QuestRewardItemSpec,
  role: PlayerClass,
): ItemDefinition | null {
  const id =
    spec.itemId ??
    (spec.classGearTier === 'epic'
      ? CLASS_EPIC_REWARD[role]
      : spec.classGearTier === 'rare'
        ? CLASS_RARE_REWARD[role]
        : null);
  return id ? getItemDef(id) : null;
}

/**
 * Manages Aetheria MMORPG Quests, automatic combat/loot/blacksmith progress hooks,
 * HUD Mini-Tracker active quest tracking, Elder Kael overhead marker state,
 * and unified `aetheria_mmorpg_save_v1` persistence.
 */
export class QuestSystem {
  private states = new Map<string, QuestRuntimeState>();
  private trackedQuestId: string | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly progression: ProgressionSystem) {
    this.initDefaultStates();
    this.progression.attachQuestSerializer(() => this.serialize());
    this.deserialize(this.progression.getLoadedQuestsData());
  }

  private initDefaultStates(): void {
    this.states.clear();
    for (const def of QUEST_CATALOG) {
      const progress: Record<string, number> = {};
      for (const obj of def.objectives) progress[obj.id] = 0;
      this.states.set(def.id, {
        status: 'available',
        progress,
        completions: 0,
      });
    }
    this.trackedQuestId = null;
  }

  reset(): void {
    this.initDefaultStates();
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

  getQuestState(questId: string): QuestRuntimeState {
    let st = this.states.get(questId);
    if (!st) {
      const def = this.getQuestDef(questId);
      const progress: Record<string, number> = {};
      if (def) {
        for (const obj of def.objectives) progress[obj.id] = 0;
      }
      st = { status: 'available', progress, completions: 0 };
      this.states.set(questId, st);
    }
    return st;
  }

  getAllQuests(): Array<{ def: QuestDefinition; state: QuestRuntimeState }> {
    return QUEST_CATALOG.map((def) => ({
      def,
      state: this.getQuestState(def.id),
    }));
  }

  /** Priority: Glowing Gold `?` (ready to claim) > Gold `!` (new available) > Silver `?` (in progress) */
  getElderMarkerState(): ElderMarkerState {
    let hasReady = false;
    let hasAvailable = false;
    let hasActive = false;

    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status === 'ready') hasReady = true;
      else if (st.status === 'available') hasAvailable = true;
      else if (st.status === 'active') hasActive = true;
    }

    if (hasReady) return 'claim';
    if (hasAvailable) return 'available';
    if (hasActive) return 'progress';
    return 'none';
  }

  getReadyQuestCount(): number {
    let count = 0;
    for (const def of QUEST_CATALOG) {
      if (this.getQuestState(def.id).status === 'ready') count++;
    }
    return count;
  }

  getTrackedQuest(): { def: QuestDefinition; state: QuestRuntimeState } | null {
    if (this.trackedQuestId) {
      const def = this.getQuestDef(this.trackedQuestId);
      const st = def ? this.getQuestState(def.id) : null;
      if (def && st && (st.status === 'active' || st.status === 'ready')) {
        return { def, state: st };
      }
    }
    // Auto-fallback: pick first ready quest, then first active quest
    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status === 'ready') {
        this.trackedQuestId = def.id;
        return { def, state: st };
      }
    }
    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status === 'active') {
        this.trackedQuestId = def.id;
        return { def, state: st };
      }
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

  acceptQuest(questId: string): { ok: boolean; message: string } {
    const def = this.getQuestDef(questId);
    if (!def) return { ok: false, message: 'Quest not found.' };
    const st = this.getQuestState(questId);
    if (st.status !== 'available') {
      return { ok: false, message: 'Quest is already active or completed.' };
    }

    st.status = 'active';
    for (const obj of def.objectives) {
      st.progress[obj.id] = 0;
    }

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

    // Verify bag capacity for reward items first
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

    st.completions++;
    if (def.repeatable) {
      st.status = 'available';
      for (const obj of def.objectives) st.progress[obj.id] = 0;
    } else {
      st.status = 'completed';
    }

    if (this.trackedQuestId === questId) {
      this.trackedQuestId = null;
      this.getTrackedQuest(); // Auto-select next active quest if any
    }

    this.progression.save();
    this.emitChange();

    const rewardSummary = rewardParts.join(' · ');
    return {
      ok: true,
      message: `Quest Completed: ${def.title}! (${rewardSummary})`,
      rewardSummary,
      levelUp,
    };
  }

  /** Hook called by CombatSystem / main when an enemy is slain */
  onEnemyKilled(isBoss: boolean): QuestUpdateNotice[] {
    return this.advanceObjectives(isBoss ? 'kill_boss' : 'kill_goblin', 1);
  }

  /** Hook called by LootSystem when the player picks up a monster material */
  onMaterialCollected(itemId: string, quantity = 1): QuestUpdateNotice[] {
    const def = getItemDef(itemId);
    if (!def || def.category !== 'material') return [];
    return this.advanceObjectives('collect_material', Math.max(1, quantity));
  }

  /** Hook called by BlacksmithModal when an enhancement succeeds */
  onGearEnhanced(newLevel: number): QuestUpdateNotice[] {
    if (newLevel < 1) return [];
    return this.advanceObjectives('enhance_gear', 1);
  }

  private advanceObjectives(kind: QuestObjectiveKind, delta: number): QuestUpdateNotice[] {
    const notices: QuestUpdateNotice[] = [];
    let dirty = false;

    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      if (st.status !== 'active') continue;

      let updatedObj: QuestObjectiveDef | null = null;
      for (const obj of def.objectives) {
        if (obj.kind !== kind) continue;
        const cur = st.progress[obj.id] ?? 0;
        if (cur >= obj.target) continue;
        st.progress[obj.id] = Math.min(obj.target, cur + delta);
        updatedObj = obj;
        dirty = true;
      }

      if (updatedObj) {
        const allDone = def.objectives.every((o) => (st.progress[o.id] ?? 0) >= o.target);
        if (allDone) {
          st.status = 'ready';
          notices.push({
            questId: def.id,
            questTitle: def.title,
            becameReady: true,
            summary: `Quest Ready: ${def.title} — Return to Elder Kael!`,
          });
        } else {
          notices.push({
            questId: def.id,
            questTitle: def.title,
            becameReady: false,
            summary: `${def.title}: ${updatedObj.label} (${st.progress[updatedObj.id]}/${updatedObj.target})`,
          });
        }
      }
    }

    if (dirty) {
      this.progression.save();
      this.emitChange();
    }
    return notices;
  }

  serialize(): SerializedQuestSystem {
    const statesObj: Record<string, QuestRuntimeState> = {};
    for (const def of QUEST_CATALOG) {
      const st = this.getQuestState(def.id);
      statesObj[def.id] = {
        status: st.status,
        progress: { ...st.progress },
        completions: st.completions,
      };
    }
    return {
      trackedQuestId: this.trackedQuestId,
      states: statesObj,
    };
  }

  deserialize(raw: unknown): void {
    this.initDefaultStates();
    if (!raw || typeof raw !== 'object') return;
    const data = raw as Partial<SerializedQuestSystem>;
    if (data.states && typeof data.states === 'object') {
      for (const def of QUEST_CATALOG) {
        const saved = data.states[def.id];
        if (!saved || typeof saved !== 'object') continue;
        const validStatuses: QuestStatus[] = ['available', 'active', 'ready', 'completed'];
        const status: QuestStatus = validStatuses.includes(saved.status)
          ? saved.status
          : 'available';
        const progress: Record<string, number> = {};
        for (const obj of def.objectives) {
          const val = saved.progress?.[obj.id];
          progress[obj.id] =
            typeof val === 'number' && Number.isFinite(val)
              ? Math.max(0, Math.min(obj.target, Math.floor(val)))
              : 0;
        }
        const completions =
          typeof saved.completions === 'number' && Number.isFinite(saved.completions)
            ? Math.max(0, Math.floor(saved.completions))
            : 0;
        this.states.set(def.id, { status, progress, completions });
      }
    }
    if (typeof data.trackedQuestId === 'string' && this.getQuestDef(data.trackedQuestId)) {
      this.trackedQuestId = data.trackedQuestId;
    } else {
      this.getTrackedQuest();
    }
  }
}
