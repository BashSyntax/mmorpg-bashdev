import { RARITY_LABELS } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import {
  resolveRewardItemDef,
  type QuestClaimResult,
  type QuestDefinition,
  type QuestNpcRole,
  type QuestRuntimeState,
  type QuestSystem,
  type QuestType,
} from '../systems/QuestSystem';
import { resolveQuestAutoGoal } from '../systems/AutoNavigationSystem';
import { ZONE_CATALOG } from '../world/WorldManager';
import { renderIconHtml } from './IconMapper';

export type QuestModalOpenMode = 'npc' | 'log';
type QuestCategoryFilter = 'all' | QuestType;

export const QUEST_STATUS_PRIORITY: Record<QuestRuntimeState['status'], number> = {
  ready: 0,
  active: 1,
  available: 2,
  locked: 3,
  completed_today: 4,
  completed: 5,
};

function isFinishedQuestStatus(status: QuestRuntimeState['status']): boolean {
  return status === 'completed' || status === 'completed_today';
}

/**
 * Resolves which quest should be focused in QuestModal:
 * 1. Explicit `focusedQuestId` (e.g., clicked from HUD Quest Tracker) if present & unfinished.
 * 2. User-clicked `selectedQuestId` if still present (never auto-retains a finished quest when an unfinished one exists).
 * 3. Top entry in strict priority order: Ready to Turn In -> In Progress -> Available -> Finished.
 */
export function resolveFocusedQuestId(
  sorted: ReadonlyArray<{ def: QuestDefinition; state: QuestRuntimeState }>,
  focusedQuestId: string | null,
  selectedQuestId: string | null,
  userManuallySelected: boolean,
): string | null {
  if (sorted.length === 0) return null;
  const hasUnfinished = sorted.some((q) => !isFinishedQuestStatus(q.state.status));

  if (focusedQuestId) {
    const match = sorted.find((q) => q.def.id === focusedQuestId);
    if (match && (!hasUnfinished || !isFinishedQuestStatus(match.state.status))) {
      return match.def.id;
    }
  }

  if (selectedQuestId) {
    const match = sorted.find((q) => q.def.id === selectedQuestId);
    if (match && (userManuallySelected || !hasUnfinished || !isFinishedQuestStatus(match.state.status))) {
      return match.def.id;
    }
  }

  let best = sorted[0];
  let bestPrio = QUEST_STATUS_PRIORITY[best.state.status];
  for (let i = 1; i < sorted.length; i++) {
    const prio = QUEST_STATUS_PRIORITY[sorted[i].state.status];
    if (prio < bestPrio) {
      best = sorted[i];
      bestPrio = prio;
    }
  }
  return best.def.id;
}

export interface QuestModalCallbacks {
  onAcceptQuest: (questId: string) => { ok: boolean; message: string };
  onClaimQuest: (questId: string) => QuestClaimResult;
  onTrackQuest: (questId: string) => void;
  onAutoNavigateQuest: (questId: string) => void;
  onOpenNpcService?: (role: 'merchant' | 'blacksmith') => void;
  onClose: () => void;
}

const NPC_TITLES: Record<QuestNpcRole, { title: string; sub: string }> = {
  quest: {
    title: 'Elder Kael · Sanctuary Quests',
    sub: '"Speak with me anytime for Main briefings, Side bounties, and Daily patrols."',
  },
  merchant: {
    title: 'Merchant Elara · Quest Dialogue',
    sub: '"A quick word before we trade? Here is what I need help with."',
  },
  blacksmith: {
    title: 'Blacksmith Doran · Forge Quest',
    sub: '"Hammer and steel! Let\'s talk smithing business before we hit the anvil."',
  },
};

/**
 * Overhauled 3-Tier Quest Modal (Main / Side / Daily + NPC Dialogue Mode).
 * - MAIN (Gold): One-time only, auto-unlocks by level.
 * - SIDE (Amber): One-time only, manually accepted from NPC.
 * - DAILY (Cyan): Only repeatable category, resets once per local calendar day.
 */
export class QuestModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private openMode: QuestModalOpenMode = 'npc';
  private npcRole: QuestNpcRole = 'quest';
  private categoryFilter: QuestCategoryFilter = 'all';
  private focusedQuestId: string | null = null;
  private selectedQuestId: string | null = null;
  private userManuallySelected = false;
  private needsScrollToSelected = false;
  private toastText = '';
  private toastIsError = false;

  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
  private readonly serviceBtn: HTMLButtonElement;
  private readonly tabsEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly detailEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly quests: QuestSystem,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: QuestModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay md-inv-overlay hidden';
    this.root.id = 'quest-modal';
    this.root.innerHTML = `
      <div class="npc-modal-window quest-window" role="dialog" aria-modal="true" aria-label="Sanctuary Quests">
        <button class="md-close-circle" id="quest-close-btn" type="button" title="Close Quests (N / Esc)" aria-label="Close">↩</button>

        <header class="npc-modal-header quest-modal-header">
          <div class="npc-header-left">
            ${renderIconHtml('quest_scroll', 'quest-header-icon')}
            <div class="npc-header-titles">
              <h2 class="npc-modal-title" id="quest-modal-title">Elder Kael · Sanctuary Quests</h2>
              <span class="npc-modal-sub" id="quest-modal-sub">Main Story · Side Quests · Daily Bounties</span>
            </div>
          </div>

          <div class="quest-header-actions">
            <button class="md-scroll-btn btn-secondary-gold quest-service-btn hidden" id="quest-service-btn" type="button">Open Shop</button>
          </div>
        </header>

        <div class="quest-cat-bar" id="quest-cat-bar" role="tablist" aria-label="Quest Categories"></div>

        <div class="npc-modal-body quest-body">
          <section class="quest-list-col" id="quest-list-col"></section>
          <aside class="md-inspector-col quest-detail-col">
            <div class="md-inspector-body" id="quest-detail-body"></div>
            <div class="md-inspector-toast" id="quest-toast"></div>
          </aside>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.titleEl = this.root.querySelector('#quest-modal-title')!;
    this.subEl = this.root.querySelector('#quest-modal-sub')!;
    this.serviceBtn = this.root.querySelector('#quest-service-btn')!;
    this.tabsEl = this.root.querySelector('#quest-cat-bar')!;
    this.listEl = this.root.querySelector('#quest-list-col')!;
    this.detailEl = this.root.querySelector('#quest-detail-body')!;
    this.toastEl = this.root.querySelector('#quest-toast')!;

    this.root.querySelector('#quest-close-btn')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) {
        this.close();
        this.callbacks.onClose();
      }
    });

    this.serviceBtn.addEventListener('click', () => {
      if (this.npcRole === 'merchant' || this.npcRole === 'blacksmith') {
        const target = this.npcRole;
        this.close();
        this.callbacks.onOpenNpcService?.(target);
      }
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(mode: QuestModalOpenMode = 'npc', npcRole: QuestNpcRole = 'quest', focusQuestId?: string | null): void {
    this.isOpen = true;
    this.openMode = mode;
    this.npcRole = npcRole;
    this.categoryFilter = 'all';
    this.focusedQuestId = focusQuestId ?? null;
    this.selectedQuestId = null;
    this.userManuallySelected = false;
    this.needsScrollToSelected = true;
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.focusedQuestId = null;
    this.selectedQuestId = null;
    this.userManuallySelected = false;
    this.needsScrollToSelected = false;
    this.root.classList.add('hidden');
  }

  toggle(mode: QuestModalOpenMode = 'log'): boolean {
    if (this.isOpen) {
      this.close();
      return false;
    }
    this.open(mode, 'quest');
    return true;
  }

  private setToast(text: string, isError: boolean): void {
    this.toastText = text;
    this.toastIsError = isError;
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('is-error', isError);
    this.toastEl.classList.toggle('is-ok', !isError && text.length > 0);
  }

  render(): void {
    if (!this.isOpen) return;
    if (!this.progression.character) return;

    if (this.openMode === 'npc') {
      const meta = NPC_TITLES[this.npcRole];
      this.titleEl.textContent = meta.title;
      this.subEl.textContent = meta.sub;
      if (this.npcRole === 'merchant') {
        this.serviceBtn.textContent = '🪙 Open Shop';
        this.serviceBtn.classList.remove('hidden');
      } else if (this.npcRole === 'blacksmith') {
        this.serviceBtn.textContent = '⚒️ Open Forge';
        this.serviceBtn.classList.remove('hidden');
      } else {
        this.serviceBtn.classList.add('hidden');
      }
    } else {
      this.titleEl.textContent = 'Quest Journal';
      this.subEl.textContent = 'Main Story (Auto-Unlock) · Side Quests (NPC) · Daily Bounties (Resets Daily)';
      this.serviceBtn.classList.add('hidden');
    }

    // Category Tabs
    const tabs: Array<{ id: QuestCategoryFilter; label: string }> = [
      { id: 'all', label: 'All Quests' },
      { id: 'main', label: '★ Main' },
      { id: 'side', label: '◆ Side' },
      { id: 'daily', label: '↻ Daily' },
    ];
    this.tabsEl.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quest-cat-tab tab-${t.id} ${this.categoryFilter === t.id ? 'is-active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.categoryFilter = t.id;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }

    const baseList =
      this.openMode === 'npc' && this.npcRole !== 'quest'
        ? this.quests.getRelevantQuestsForNpc(this.npcRole)
        : this.quests.getAllQuests();

    const filtered = baseList.filter(({ def, state }) => {
      if (this.categoryFilter !== 'all' && def.type !== this.categoryFilter) return false;
      // In Quest Log, hide locked side quests unless viewing All/Side, or show with Lv lock clearly
      if (this.openMode === 'npc' && state.status === 'locked') return false;
      return true;
    });

    const typeOrder: Record<QuestType, number> = { main: 0, side: 1, daily: 2 };

    const sorted = [...filtered].sort((a, b) => {
      const sDiff = QUEST_STATUS_PRIORITY[a.state.status] - QUEST_STATUS_PRIORITY[b.state.status];
      if (sDiff !== 0) return sDiff;
      const tDiff = typeOrder[a.def.type] - typeOrder[b.def.type];
      if (tDiff !== 0) return tDiff;
      return a.def.unlockLevel - b.def.unlockLevel;
    });

    this.selectedQuestId = resolveFocusedQuestId(
      sorted,
      this.focusedQuestId,
      this.selectedQuestId,
      this.userManuallySelected,
    );

    const trackedId = this.quests.getTrackedQuest()?.def.id ?? null;
    this.listEl.innerHTML = '';

    if (sorted.length === 0) {
      this.listEl.innerHTML = `<div class="smith-empty-list">No quests in this category right now.</div>`;
    }

    for (const { def, state } of sorted) {
      const isSelected = def.id === this.selectedQuestId;
      const isTracked = def.id === trackedId && (state.status === 'active' || state.status === 'ready');

      const badge =
        state.status === 'ready'
          ? '<span class="q-marker marker-claim">?</span>'
          : state.status === 'available'
            ? `<span class="q-marker ${def.type === 'daily' ? 'marker-daily' : 'marker-avail'}">!</span>`
            : state.status === 'active'
              ? '<span class="q-marker marker-active">?</span>'
              : state.status === 'locked'
                ? '<span class="q-marker marker-locked">🔒</span>'
                : '<span class="q-marker marker-done">✓</span>';

      const statusLabel =
        state.status === 'ready'
          ? 'Ready to Claim'
          : state.status === 'available'
            ? def.type === 'daily'
              ? 'Available Today'
              : `Accept from ${def.giverName}`
            : state.status === 'active'
              ? isTracked
                ? 'Tracked · In Progress'
                : 'In Progress'
              : state.status === 'locked'
                ? `Unlocks at Lv. ${def.unlockLevel}`
                : state.status === 'completed_today'
                  ? 'Completed Today'
                  : 'Completed';

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `quest-list-card status-${state.status} qtype-${def.type} ${
        isSelected ? 'is-selected' : ''
      }`;
      card.dataset.questId = def.id;
      card.innerHTML = `
        <span class="q-card-marker-col">${badge}</span>
        <span class="q-card-main">
          <span class="q-card-title-row">
            <span class="q-type-tag tag-${def.type}">${def.type.toUpperCase()}</span>
            <span class="q-card-title">${def.title}</span>
          </span>
          <span class="q-card-status">${statusLabel}</span>
        </span>
      `;
      card.addEventListener('click', () => {
        this.focusedQuestId = null;
        this.selectedQuestId = def.id;
        this.userManuallySelected = true;
        this.setToast('', false);
        this.render();
      });
      this.listEl.appendChild(card);
    }

    if (this.needsScrollToSelected && this.selectedQuestId) {
      this.needsScrollToSelected = false;
      const activeCard = this.listEl.querySelector<HTMLElement>(
        `.quest-list-card[data-quest-id="${this.selectedQuestId}"]`,
      );
      activeCard?.scrollIntoView({ block: 'nearest' });
    }

    const selectedEntry = sorted.find((q) => q.def.id === this.selectedQuestId) ?? null;
    this.renderDetail(selectedEntry?.def ?? null, selectedEntry?.state ?? null, trackedId);

    if (this.toastText) {
      this.toastEl.textContent = this.toastText;
      this.toastEl.classList.toggle('is-error', this.toastIsError);
      this.toastEl.classList.toggle('is-ok', !this.toastIsError);
    } else {
      this.toastEl.textContent = '';
      this.toastEl.classList.remove('is-error', 'is-ok');
    }
  }

  private renderDetail(
    def: QuestDefinition | null,
    state: QuestRuntimeState | null,
    trackedId: string | null,
  ): void {
    const ch = this.progression.character;
    if (!def || !state || !ch) {
      this.detailEl.innerHTML = `
        <div class="md-inspector-empty">
          <div class="md-empty-crest">📜</div>
          <p class="md-empty-prompt">Select a quest to inspect</p>
        </div>
      `;
      return;
    }

    const isTracked = trackedId === def.id && (state.status === 'active' || state.status === 'ready');

    const objectivesHtml = def.objectives
      .map((obj) => {
        const cur =
          state.status === 'completed' || state.status === 'completed_today'
            ? obj.target
            : state.progress[obj.id] ?? 0;
        const done = cur >= obj.target;
        const zoneName = ZONE_CATALOG[obj.mapZoneKey]?.name;
        return `
          <div class="q-obj-row ${done ? 'is-done' : ''}">
            <span class="q-obj-check">${done ? '✓' : '◆'}</span>
            <span class="q-obj-label">${obj.label}${
              zoneName && obj.mapZoneKey !== '0,0' ? ` <em class="q-obj-zone">(${zoneName})</em>` : ''
            }</span>
            <span class="q-obj-count">${cur} / ${obj.target}</span>
          </div>
        `;
      })
      .join('');

    const rewardItemsHtml = def.rewardItems
      .map((spec) => {
        const item = resolveRewardItemDef(spec, ch.role);
        if (!item) return '';
        return `
          <div class="q-reward-chip rarity-${item.rarity}">
            ${renderIconHtml(item.iconId, 'q-reward-icon')}
            <span class="q-reward-text">
              <span class="rarity-text-${item.rarity}">${
                spec.quantity > 1 ? `${spec.quantity}× ` : ''
              }${item.name}</span>
              <span class="q-reward-sub">${RARITY_LABELS[item.rarity]}</span>
            </span>
          </div>
        `;
      })
      .join('');

    const dialogueHtml =
      this.openMode === 'npc' && def.dialoguePrompt
        ? `<blockquote class="q-dialogue-box"><b>${def.giverName}:</b> ${def.dialoguePrompt}</blockquote>`
        : '';

    const typePill =
      def.type === 'main'
        ? '<span class="q-type-tag tag-main">MAIN · ONE-TIME</span>'
        : def.type === 'side'
          ? '<span class="q-type-tag tag-side">SIDE · ONE-TIME</span>'
          : '<span class="q-type-tag tag-daily">DAILY · RESETS DAILY</span>';

    const autoGoal = resolveQuestAutoGoal(def, state);
    const autoBtnIcon = autoGoal?.mode === 'hunt' ? '⚔️' : '🧭';
    const autoBtnHtml = autoGoal
      ? `<button class="md-scroll-btn btn-forge" id="q-btn-autonav" type="button">${autoBtnIcon} ${autoGoal.buttonLabel}</button>`
      : '';

    let actionsHtml = '';
    if (state.status === 'available') {
      if (this.openMode === 'log' && def.type === 'side') {
        actionsHtml = `
          ${autoBtnHtml}
          <div class="q-npc-req-pill">Speak with <b>${def.giverName}</b> in Aetheria Town to accept this Side Quest.</div>
        `;
      } else {
        actionsHtml = `
          <button class="md-scroll-btn btn-primary" id="q-btn-accept" type="button">Accept Quest</button>
        `;
      }
    } else if (state.status === 'ready') {
      actionsHtml =
        this.openMode === 'log'
          ? `
            <button class="md-scroll-btn btn-forge" id="q-btn-claim" type="button">✦ Claim Rewards</button>
            ${autoBtnHtml}
          `
          : `
            <button class="md-scroll-btn btn-forge" id="q-btn-claim" type="button">✦ Claim Rewards</button>
          `;
    } else if (state.status === 'active') {
      actionsHtml = `
        ${autoBtnHtml}
        <button class="md-scroll-btn btn-secondary-gold" id="q-btn-track" type="button" ${
          isTracked ? 'disabled' : ''
        }>${isTracked ? '✓ Tracked on HUD' : 'Track on HUD'}</button>
      `;
    } else if (state.status === 'completed_today') {
      actionsHtml = `
        <div class="q-completed-pill is-daily-done">✓ Completed Today (Resets Tomorrow)</div>
      `;
    } else if (state.status === 'locked') {
      actionsHtml = `
        <div class="q-npc-req-pill">🔒 Unlocks automatically at <b>Level ${def.unlockLevel}</b>${
          def.prereqQuestId ? ' (after previous Main Quest)' : ''
        }</div>
      `;
    } else {
      actionsHtml = `
        <div class="q-completed-pill">✦ Completed (One-Time Quest)</div>
      `;
    }

    this.detailEl.innerHTML = `
      <div class="q-detail-header">
        <div class="q-detail-title-row">
          <h3 class="q-detail-title">${def.title}</h3>
          ${typePill}
        </div>
        <div class="q-detail-giver">Lv. ${def.unlockLevel}+ · Quest Contact: <b>${def.giverName}</b></div>
      </div>

      ${dialogueHtml}
      <p class="md-item-desc q-detail-desc">${def.description}</p>

      <div class="q-section-box">
        <div class="q-section-lbl">OBJECTIVES</div>
        <div class="q-obj-list">${objectivesHtml}</div>
      </div>

      <div class="q-section-box">
        <div class="q-section-lbl">REWARDS</div>
        <div class="q-rewards-grid">
          <div class="q-reward-chip reward-exp">
            <span class="q-reward-glyph">✦</span>
            <span class="q-reward-text">
              <span>+${def.rewardExp} EXP</span>
              <span class="q-reward-sub">Experience</span>
            </span>
          </div>
          <div class="q-reward-chip reward-gold">
            ${renderIconHtml('gold', 'q-reward-icon')}
            <span class="q-reward-text">
              <span>+${def.rewardGold} Gold</span>
              <span class="q-reward-sub">Currency</span>
            </span>
          </div>
          ${rewardItemsHtml}
        </div>
      </div>

      <div class="md-actions-area q-actions-area">
        ${actionsHtml}
      </div>
    `;

    this.detailEl.querySelector('#q-btn-accept')?.addEventListener('click', () => {
      const res = this.callbacks.onAcceptQuest(def.id);
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.detailEl.querySelector('#q-btn-claim')?.addEventListener('click', () => {
      const res = this.callbacks.onClaimQuest(def.id);
      if (res.ok) {
        this.focusedQuestId = null;
        this.selectedQuestId = null;
        this.userManuallySelected = false;
        this.needsScrollToSelected = true;
      }
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.detailEl.querySelector('#q-btn-track')?.addEventListener('click', () => {
      this.callbacks.onTrackQuest(def.id);
      this.setToast(`Now tracking: ${def.title}`, false);
      this.render();
    });

    this.detailEl.querySelector('#q-btn-autonav')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onAutoNavigateQuest(def.id);
    });
  }
}
