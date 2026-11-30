import type { ActionResult, ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillDef, getSkillsForClass } from '../systems/SkillsSystem';
import type { ModalTabId } from './EquipmentModal';
import { renderIconHtml } from './IconMapper';

export interface SkillsModalCallbacks {
  onAssignActive: (slotIndex: 0 | 1 | 2, skillId: string | null) => ActionResult;
  onAssignPassive: (slotIndex: 0 | 1, skillId: string | null) => ActionResult;
  onSwitchTab?: (tab: ModalTabId) => void;
  onClose: () => void;
}

const ACTIVE_KEYS: readonly string[] = ['K', 'L', 'U'];
const ACTIVE_TITLES: readonly string[] = ['SKILL 1', 'SKILL 2', 'ULTIMATE'];

/**
 * Class Skills & Loadout Modal (`V` key).
 * Shows 3 Active Skill Slots (K/L/U), 2 Passive Skill Slots, and all class skills
 * with illustrated pixel-art icons, unlock levels, MP costs, cooldowns, and slot assignment.
 */
export class SkillsModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private feedbackText = '';
  private feedbackIsError = false;

  private readonly activeSlotsEl: HTMLElement;
  private readonly passiveSlotsEl: HTMLElement;
  private readonly skillListEl: HTMLElement;
  private readonly classHeaderEl: HTMLElement;
  private readonly feedbackEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: SkillsModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay hidden';
    this.root.id = 'skills-modal';
    this.root.innerHTML = `
      <div class="inv-window skills-window" role="dialog" aria-modal="true" aria-label="Class Skills Loadout">
        <nav class="md-menu-tabs" aria-label="Character Menus">
          <button class="md-menu-tab" data-tab="equipment" type="button">
            ${renderIconHtml('lion_shield', 'md-tab-icon')}
            <span>Character &amp; Equip</span><span class="kb-only"> [C]</span>
          </button>
          <button class="md-menu-tab" data-tab="inventory" type="button">
            ${renderIconHtml('bag', 'md-tab-icon')}
            <span>Inventory</span><span class="kb-only"> [I]</span>
          </button>
          <button class="md-menu-tab is-active" data-tab="skills" type="button">
            ${renderIconHtml('arcane_focus', 'md-tab-icon')}
            <span>Skills</span><span class="kb-only"> [V]</span>
          </button>
        </nav>
        <div class="inv-header">
          <div class="inv-title-group">
            <span class="inv-crest">◆</span>
            <h2 class="inv-title">SKILLS &amp; LOADOUT</h2>
            <span class="skills-class-pill" id="sk-class-pill">WARRIOR · LV.1</span>
          </div>
          <button class="inv-close-btn" id="sk-close-btn" title="Close (V / Esc)">✕</button>
        </div>

        <div class="skills-loadout-strip">
          <div class="skills-slot-group">
            <div class="inv-section-label">ACTIVE SLOTS (3)</div>
            <div class="skills-slots-row" id="sk-active-slots"></div>
          </div>
          <div class="skills-slot-group">
            <div class="inv-section-label">PASSIVE SLOTS (2)</div>
            <div class="skills-slots-row" id="sk-passive-slots"></div>
          </div>
        </div>

        <div class="skills-catalog-body">
          <div class="inv-section-label">CLASS SKILLBOOK</div>
          <div class="skills-catalog-grid" id="sk-catalog-grid"></div>
        </div>

        <div class="inv-footer">
          <div class="inv-feedback" id="sk-feedback">Assign unlocked Active Skills to [K], [L], [U] and Passives to Passive Slots.</div>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.activeSlotsEl = this.root.querySelector('#sk-active-slots')!;
    this.passiveSlotsEl = this.root.querySelector('#sk-passive-slots')!;
    this.skillListEl = this.root.querySelector('#sk-catalog-grid')!;
    this.classHeaderEl = this.root.querySelector('#sk-class-pill')!;
    this.feedbackEl = this.root.querySelector('#sk-feedback')!;

    this.root.querySelector('#sk-close-btn')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) {
        this.close();
        this.callbacks.onClose();
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('.md-menu-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as ModalTabId;
        if (tab && tab !== 'skills') {
          this.callbacks.onSwitchTab?.(tab);
        }
      });
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.feedbackText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
  }

  toggle(): boolean {
    if (this.isOpen) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  private setFeedback(text: string, isError: boolean): void {
    this.feedbackText = text;
    this.feedbackIsError = isError;
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('is-error', isError);
    this.feedbackEl.classList.toggle('is-ok', !isError && text.length > 0);
  }

  render(): void {
    if (!this.isOpen) return;
    const ch = this.progression.character;
    if (!ch) return;

    this.classHeaderEl.textContent = `${ch.role.toUpperCase()} · LV.${ch.level}`;

    // 1. Render 3 Active Loadout Slots
    this.activeSlotsEl.innerHTML = '';
    ([0, 1, 2] as const).forEach((idx) => {
      const sk = getSkillDef(ch.activeSlots[idx]);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `sk-loadout-slot ${sk ? 'filled' : 'empty'}`;
      el.title = sk ? `${sk.name} — Click to clear slot` : `Empty ${ACTIVE_TITLES[idx]} slot`;
      el.innerHTML = `
        <span class="sk-slot-key">${ACTIVE_KEYS[idx]}</span>
        ${sk ? renderIconHtml(sk.iconId, 'sk-slot-icon') : '<span class="sk-slot-empty-dash">—</span>'}
        <span class="sk-slot-name">${sk ? sk.shortName : ACTIVE_TITLES[idx]}</span>
      `;
      if (sk) {
        el.addEventListener('click', () => {
          const res = this.callbacks.onAssignActive(idx, null);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
      }
      this.activeSlotsEl.appendChild(el);
    });

    // 2. Render 2 Passive Loadout Slots
    this.passiveSlotsEl.innerHTML = '';
    ([0, 1] as const).forEach((idx) => {
      const sk = getSkillDef(ch.passiveSlots[idx]);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `sk-loadout-slot is-passive ${sk ? 'filled' : 'empty'}`;
      el.title = sk ? `${sk.name} — Click to unequip passive` : `Empty Passive Slot ${idx + 1}`;
      el.innerHTML = `
        <span class="sk-slot-key">P${idx + 1}</span>
        ${sk ? renderIconHtml(sk.iconId, 'sk-slot-icon') : '<span class="sk-slot-empty-dash">—</span>'}
        <span class="sk-slot-name">${sk ? sk.shortName : `PASSIVE ${idx + 1}`}</span>
      `;
      if (sk) {
        el.addEventListener('click', () => {
          const res = this.callbacks.onAssignPassive(idx, null);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
      }
      this.passiveSlotsEl.appendChild(el);
    });

    // 3. Render Class Skillbook
    this.skillListEl.innerHTML = '';
    const skills = getSkillsForClass(ch.role);

    for (const sk of skills) {
      const unlocked = ch.level >= sk.unlockLevel;
      const activeIdx = ch.activeSlots.indexOf(sk.id);
      const passiveIdx = ch.passiveSlots.indexOf(sk.id);
      const isEquipped = activeIdx >= 0 || passiveIdx >= 0;

      const card = document.createElement('div');
      card.className = `sk-card ${unlocked ? 'unlocked' : 'locked'} ${isEquipped ? 'equipped' : ''} kind-${sk.kind}`;

      const badgeText = !unlocked
        ? `LOCKED · LV.${sk.unlockLevel}`
        : sk.kind === 'passive'
          ? 'PASSIVE'
          : sk.isUltimate
            ? 'ULTIMATE'
            : 'ACTIVE';

      const metaLine =
        sk.kind === 'active'
          ? `${sk.mpCost} MP · ${sk.cooldown.toFixed(1)}s CD · Unlocks Lv.${sk.unlockLevel}`
          : `Always Active when slotted · Unlocks Lv.${sk.unlockLevel}`;

      card.innerHTML = `
        <div class="sk-card-icon-wrap">${renderIconHtml(sk.iconId, 'sk-card-icon')}</div>
        <div class="sk-card-info">
          <div class="sk-card-top">
            <span class="sk-card-name">${sk.name}</span>
            <span class="sk-card-badge ${!unlocked ? 'badge-locked' : sk.isUltimate ? 'badge-ult' : sk.kind === 'passive' ? 'badge-passive' : 'badge-active'}">${badgeText}</span>
          </div>
          <div class="sk-card-meta">${metaLine}</div>
          <div class="sk-card-desc">${sk.description}</div>
          <div class="sk-card-actions"></div>
        </div>
      `;

      const actionsWrap = card.querySelector('.sk-card-actions')!;
      if (unlocked) {
        if (sk.kind === 'active') {
          ([0, 1, 2] as const).forEach((slotIdx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const inThisSlot = ch.activeSlots[slotIdx] === sk.id;
            btn.className = `sk-assign-btn ${inThisSlot ? 'is-assigned' : ''}`;
            btn.textContent = inThisSlot ? `✓ [${ACTIVE_KEYS[slotIdx]}]` : `Slot ${ACTIVE_KEYS[slotIdx]}`;
            btn.addEventListener('click', () => {
              const res = this.callbacks.onAssignActive(slotIdx, inThisSlot ? null : sk.id);
              this.setFeedback(res.message, !res.ok);
              this.render();
            });
            actionsWrap.appendChild(btn);
          });
        } else {
          ([0, 1] as const).forEach((slotIdx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const inThisSlot = ch.passiveSlots[slotIdx] === sk.id;
            btn.className = `sk-assign-btn ${inThisSlot ? 'is-assigned' : ''}`;
            btn.textContent = inThisSlot ? `✓ Passive ${slotIdx + 1}` : `Passive ${slotIdx + 1}`;
            btn.addEventListener('click', () => {
              const res = this.callbacks.onAssignPassive(slotIdx, inThisSlot ? null : sk.id);
              this.setFeedback(res.message, !res.ok);
              this.render();
            });
            actionsWrap.appendChild(btn);
          });
        }
      }

      this.skillListEl.appendChild(card);
    }

    if (!this.feedbackText) {
      this.feedbackEl.textContent = 'Assign unlocked Active Skills to [K], [L], [U] and Passives to Passive Slots.';
      this.feedbackEl.classList.remove('is-error', 'is-ok');
    } else {
      this.feedbackEl.textContent = this.feedbackText;
      this.feedbackEl.classList.toggle('is-error', this.feedbackIsError);
      this.feedbackEl.classList.toggle('is-ok', !this.feedbackIsError);
    }
  }
}
