import { RARITY_LABELS } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import {
  resolveRewardItemDef,
  type QuestClaimResult,
  type QuestDefinition,
  type QuestRuntimeState,
  type QuestSystem,
} from '../systems/QuestSystem';
import { renderIconHtml } from './IconMapper';

export type QuestModalOpenMode = 'npc' | 'log';

export interface QuestModalCallbacks {
  onAcceptQuest: (questId: string) => { ok: boolean; message: string };
  onClaimQuest: (questId: string) => QuestClaimResult;
  onTrackQuest: (questId: string) => void;
  onClose: () => void;
}

/**
 * Elder Kael Quest Giver & Quest Log (`[N]`) Modal.
 * Styled in dark-espresso & ornate gold, lets players Accept starter/repeatable quests,
 * switch Tracked Quest on the HUD Mini-Tracker, and Claim EXP + Gold + Gear rewards.
 */
export class QuestModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private openMode: QuestModalOpenMode = 'npc';
  private selectedQuestId: string | null = null;
  private toastText = '';
  private toastIsError = false;

  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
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

        <header class="npc-modal-header">
          <div class="npc-header-left">
            ${renderIconHtml('quest_scroll', 'quest-header-icon')}
            <div class="npc-header-titles">
              <h2 class="npc-modal-title" id="quest-modal-title">Elder Kael · Sanctuary Quests</h2>
              <span class="npc-modal-sub" id="quest-modal-sub">Accept bounties, track objectives, and claim rewards</span>
            </div>
          </div>
        </header>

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
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(mode: QuestModalOpenMode = 'npc'): void {
    this.isOpen = true;
    this.openMode = mode;
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
  }

  toggle(mode: QuestModalOpenMode = 'log'): boolean {
    if (this.isOpen) {
      this.close();
      return false;
    }
    this.open(mode);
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
      this.titleEl.textContent = 'Elder Kael · Sanctuary Quests';
      this.subEl.textContent = '"Defend Aetheria, brave hero, and claim the Sanctuary\'s blessings."';
    } else {
      this.titleEl.textContent = 'Quest Journal';
      this.subEl.textContent = 'Switch tracked quest, inspect objectives, or claim completed bounties';
    }

    const all = this.quests.getAllQuests();
    // Sort: Ready to Claim -> Active -> Available -> Completed
    const statusOrder = { ready: 0, active: 1, available: 2, completed: 3 };
    const sorted = [...all].sort((a, b) => statusOrder[a.state.status] - statusOrder[b.state.status]);

    if (!this.selectedQuestId || !sorted.some((q) => q.def.id === this.selectedQuestId)) {
      this.selectedQuestId = sorted[0]?.def.id ?? null;
    }

    const trackedId = this.quests.getTrackedQuest()?.def.id ?? null;
    this.listEl.innerHTML = '';

    for (const { def, state } of sorted) {
      const isSelected = def.id === this.selectedQuestId;
      const isTracked = def.id === trackedId && (state.status === 'active' || state.status === 'ready');

      const badge =
        state.status === 'ready'
          ? '<span class="q-marker marker-claim">?</span>'
          : state.status === 'available'
            ? '<span class="q-marker marker-avail">!</span>'
            : state.status === 'active'
              ? '<span class="q-marker marker-active">?</span>'
              : '<span class="q-marker marker-done">✓</span>';

      const statusLabel =
        state.status === 'ready'
          ? 'Ready to Claim'
          : state.status === 'available'
            ? def.repeatable
              ? 'Repeatable'
              : 'Available'
            : state.status === 'active'
              ? isTracked
                ? 'Tracked · In Progress'
                : 'In Progress'
              : 'Completed';

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `quest-list-card status-${state.status} ${isSelected ? 'is-selected' : ''}`;
      card.dataset.questId = def.id;
      card.innerHTML = `
        <span class="q-card-marker-col">${badge}</span>
        <span class="q-card-main">
          <span class="q-card-title-row">
            <span class="q-card-title">${def.title}</span>
            ${def.repeatable ? '<span class="q-repeat-tag">↻</span>' : ''}
          </span>
          <span class="q-card-status">${statusLabel}</span>
        </span>
      `;
      card.addEventListener('click', () => {
        this.selectedQuestId = def.id;
        this.setToast('', false);
        this.render();
      });
      this.listEl.appendChild(card);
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
        const cur = state.status === 'completed' ? obj.target : state.progress[obj.id] ?? 0;
        const done = cur >= obj.target;
        return `
          <div class="q-obj-row ${done ? 'is-done' : ''}">
            <span class="q-obj-check">${done ? '✓' : '◆'}</span>
            <span class="q-obj-label">${obj.label}</span>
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

    let actionsHtml = '';
    if (state.status === 'available') {
      actionsHtml = `
        <button class="md-scroll-btn btn-primary" id="q-btn-accept" type="button">Accept Quest</button>
      `;
    } else if (state.status === 'ready') {
      actionsHtml = `
        <button class="md-scroll-btn btn-forge" id="q-btn-claim" type="button">✦ Claim Rewards</button>
      `;
    } else if (state.status === 'active') {
      actionsHtml = `
        <button class="md-scroll-btn btn-secondary-gold" id="q-btn-track" type="button" ${
          isTracked ? 'disabled' : ''
        }>${isTracked ? '✓ Tracked on HUD' : 'Track on HUD'}</button>
      `;
    } else {
      actionsHtml = `
        <div class="q-completed-pill">✦ Quest Completed</div>
      `;
    }

    this.detailEl.innerHTML = `
      <div class="q-detail-header">
        <div class="q-detail-title-row">
          <h3 class="q-detail-title">${def.title}</h3>
          ${def.repeatable ? '<span class="md-rarity-pill pill-rare">Repeatable</span>' : '<span class="md-rarity-pill pill-uncommon">Starter Quest</span>'}
        </div>
        <div class="q-detail-giver">Quest Giver: <b>${def.giverName}</b>${
          state.completions > 0 ? ` · Cleared ${state.completions}×` : ''
        }</div>
      </div>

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
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.detailEl.querySelector('#q-btn-track')?.addEventListener('click', () => {
      this.callbacks.onTrackQuest(def.id);
      this.setToast(`Now tracking: ${def.title}`, false);
      this.render();
    });
  }
}
