import {
  QUICK_SLOT_COLS,
  QUICK_SLOT_COUNT,
  QUICK_SLOT_ROWS,
  type QuickSlotEntry,
} from '../systems/AutoSettings';
import {
  ALL_EQUIP_SLOTS,
  canClassEquipItem,
  clampEnhanceLevel,
  EQUIP_SLOT_LABELS,
  formatEnhancedName,
  formatItemStatSummary,
  getItemDef,
  type ItemDefinition,
} from '../systems/Items';
import type { ActionResult, ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillDef, getSkillsForClass } from '../systems/SkillsSystem';
import { renderIconHtml } from './IconMapper';

export type QuickSlotPickerTab = 'items' | 'skills' | 'equipment';

export interface QuickSlotConfigModalCallbacks {
  onAssignSlot: (slotIndex: number, entry: QuickSlotEntry | null) => ActionResult;
  onResetDefaults: () => void;
  onClose: () => void;
}

/**
 * 5×3 (15-Slot) Quick-Slot Assignment Modal.
 * Left/Top: Full 3-row × 5-column grid (Row 1 / Row 2 / Row 3) with Clear Slot action.
 * Right/Bottom: 3-Tab Picker (Items, Skills, Equipment) for 1-tap instant assignment & save.
 */
export class QuickSlotConfigModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private selectedSlot = 0;
  private activeTab: QuickSlotPickerTab = 'items';
  private feedbackText = 'Tap a slot on the left, then pick an Item, Skill, or Equipment piece.';
  private feedbackIsError = false;

  private readonly gridContainerEl: HTMLElement;
  private readonly selectedTitleEl: HTMLElement;
  private readonly selectedSubEl: HTMLElement;
  private readonly clearSlotBtn: HTMLButtonElement;
  private readonly pickerListEl: HTMLElement;
  private readonly feedbackEl: HTMLElement;
  private readonly tabBtns: Record<QuickSlotPickerTab, HTMLButtonElement>;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: QuickSlotConfigModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay hidden';
    this.root.id = 'quickslot-config-modal';
    this.root.innerHTML = `
      <div class="inv-window qsc-window" role="dialog" aria-modal="true" aria-label="Configure Quick-Slots">
        <div class="inv-header qsc-header">
          <div class="inv-title-group">
            <span class="inv-crest">✏️</span>
            <h2 class="inv-title">QUICK-SLOT BAR SETUP (5×3)</h2>
          </div>
          <button class="inv-close-btn" id="qsc-close-btn" type="button" title="Close (Esc)">✕</button>
        </div>

        <div class="qsc-body">
          <!-- LEFT / TOP PANEL: FULL 5×3 (15-SLOT) GRID -->
          <div class="qsc-grid-panel">
            <div class="qsc-panel-head">
              <span class="inv-section-label">15 QUICK-SLOTS</span>
              <button class="qsc-reset-btn" id="qsc-reset-btn" type="button" title="Reset to default potions">↺ Default</button>
            </div>

            <div class="qsc-rows-wrap" id="qsc-rows-wrap"></div>

            <div class="qsc-selected-card">
              <div class="qsc-selected-meta">
                <div class="qsc-selected-title" id="qsc-selected-title">Row 1 · Slot 1</div>
                <div class="qsc-selected-sub" id="qsc-selected-sub">Empty Slot</div>
              </div>
              <button class="qsc-clear-btn" id="qsc-clear-btn" type="button">Clear Slot</button>
            </div>
          </div>

          <!-- RIGHT / BOTTOM PANEL: 3-TAB PICKER (ITEMS / SKILLS / EQUIPMENT) -->
          <div class="qsc-picker-panel">
            <div class="qsc-tabs" role="tablist">
              <button class="qsc-tab is-active" id="qsc-tab-items" data-tab="items" type="button" role="tab">
                ${renderIconHtml('health_potion', 'qsc-tab-icon')}
                <span>Items</span>
              </button>
              <button class="qsc-tab" id="qsc-tab-skills" data-tab="skills" type="button" role="tab">
                ${renderIconHtml('shield_bash', 'qsc-tab-icon')}
                <span>Skills</span>
              </button>
              <button class="qsc-tab" id="qsc-tab-equipment" data-tab="equipment" type="button" role="tab">
                ${renderIconHtml('lion_shield', 'qsc-tab-icon')}
                <span>Equipment</span>
              </button>
            </div>

            <div class="qsc-picker-list" id="qsc-picker-list"></div>
          </div>
        </div>

        <div class="inv-footer qsc-footer">
          <div class="inv-feedback" id="qsc-feedback"></div>
          <button class="auto-done-btn" id="qsc-done-btn" type="button">Done</button>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.gridContainerEl = this.root.querySelector('#qsc-rows-wrap')!;
    this.selectedTitleEl = this.root.querySelector('#qsc-selected-title')!;
    this.selectedSubEl = this.root.querySelector('#qsc-selected-sub')!;
    this.clearSlotBtn = this.root.querySelector('#qsc-clear-btn')!;
    this.pickerListEl = this.root.querySelector('#qsc-picker-list')!;
    this.feedbackEl = this.root.querySelector('#qsc-feedback')!;
    this.tabBtns = {
      items: this.root.querySelector('#qsc-tab-items')!,
      skills: this.root.querySelector('#qsc-tab-skills')!,
      equipment: this.root.querySelector('#qsc-tab-equipment')!,
    };

    this.bindEvents();
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(initialSlotIndex?: number): void {
    if (
      typeof initialSlotIndex === 'number' &&
      initialSlotIndex >= 0 &&
      initialSlotIndex < QUICK_SLOT_COUNT
    ) {
      this.selectedSlot = initialSlotIndex;
    }
    this.isOpen = true;
    this.feedbackIsError = false;
    this.feedbackText = `Selected Row ${Math.floor(this.selectedSlot / QUICK_SLOT_COLS) + 1} · Slot ${(this.selectedSlot % QUICK_SLOT_COLS) + 1} — tap an item, skill, or gear to assign.`;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.add('hidden');
  }

  private bindEvents(): void {
    const handleClose = () => {
      this.close();
      this.callbacks.onClose();
    };

    this.root.querySelector('#qsc-close-btn')!.addEventListener('click', handleClose);
    this.root.querySelector('#qsc-done-btn')!.addEventListener('click', handleClose);
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) handleClose();
    });

    this.clearSlotBtn.addEventListener('click', () => {
      const res = this.callbacks.onAssignSlot(this.selectedSlot, null);
      this.feedbackText = res.message;
      this.feedbackIsError = !res.ok;
      this.render();
    });

    this.root.querySelector('#qsc-reset-btn')!.addEventListener('click', () => {
      this.callbacks.onResetDefaults();
      this.feedbackText = 'Restored default Quick-Slots (Row 1: Health Potion, Mana Potion)';
      this.feedbackIsError = false;
      this.render();
    });

    (['items', 'skills', 'equipment'] as const).forEach((tab) => {
      this.tabBtns[tab].addEventListener('click', () => {
        this.activeTab = tab;
        this.render();
      });
    });
  }

  private renderSlotCellContent(entry: QuickSlotEntry | null): {
    html: string;
    extraClass: string;
    title: string;
  } {
    const ch = this.progression.character;
    if (!entry) {
      return {
        html: `<span class="qsc-slot-plus">+</span>`,
        extraClass: 'is-empty-slot',
        title: 'Empty Slot',
      };
    }

    if (entry.type === 'item') {
      const def = getItemDef(entry.id);
      const count = this.progression.getItemCount(entry.id);
      return {
        html: `
          ${renderIconHtml(def?.iconId ?? entry.id, 'qsc-slot-icon')}
          <span class="qsc-slot-badge badge-qty">x${count}</span>
        `,
        extraClass: `type-item${count === 0 ? ' is-depleted' : ''}`,
        title: def ? `${def.name} (x${count})` : entry.id,
      };
    }

    if (entry.type === 'skill') {
      const sk = getSkillDef(entry.id);
      const unlocked = Boolean(sk && ch && sk.role === ch.role && ch.level >= sk.unlockLevel);
      return {
        html: `
          ${renderIconHtml(sk?.iconId ?? entry.id, 'qsc-slot-icon')}
          <span class="qsc-slot-badge badge-mp">${sk ? `${sk.mpCost}MP` : ''}</span>
        `,
        extraClass: `type-skill${unlocked ? '' : ' is-depleted'}`,
        title: sk ? `${sk.name} (${sk.mpCost} MP) — ${sk.description}` : entry.id,
      };
    }

    // equipment
    const def = getItemDef(entry.id);
    const eqSlot = def?.slot;
    const isEquipped = Boolean(ch && eqSlot && ch.equipment[eqSlot] === entry.id);
    let enhance = 0;
    if (isEquipped && ch && eqSlot) {
      enhance = clampEnhanceLevel(ch.equipmentEnhance[eqSlot]);
    } else {
      for (const inv of this.progression.inventory) {
        if (inv.itemId === entry.id) {
          enhance = Math.max(enhance, clampEnhanceLevel(inv.enhanceLevel));
        }
      }
    }
    const rarityClass = def ? `rarity-${def.rarity}` : '';
    return {
      html: `
        ${renderIconHtml(def?.iconId ?? entry.id, 'qsc-slot-icon')}
        ${isEquipped ? `<span class="qsc-slot-eq-badge">E</span>` : ''}
        ${enhance > 0 ? `<span class="qsc-slot-enh-badge">+${enhance}</span>` : ''}
      `,
      extraClass: `type-equipment ${rarityClass}`,
      title: def ? formatEnhancedName(def.name, enhance) : entry.id,
    };
  }

  private getSlotSummary(entry: QuickSlotEntry | null): string {
    if (!entry) return 'Empty Slot — pick an item, skill, or gear to assign';
    if (entry.type === 'item') {
      const def = getItemDef(entry.id);
      const count = this.progression.getItemCount(entry.id);
      return `${def?.name ?? entry.id} · Consumable (x${count})`;
    }
    if (entry.type === 'skill') {
      const sk = getSkillDef(entry.id);
      return sk ? `${sk.name} · Active Skill (${sk.mpCost} MP · ${sk.cooldown}s CD)` : entry.id;
    }
    const def = getItemDef(entry.id);
    const slotLbl = def?.slot ? EQUIP_SLOT_LABELS[def.slot] : 'Gear';
    return `${def?.name ?? entry.id} · Quick-Swap ${slotLbl}`;
  }

  private findAssignedSlotIndex(type: QuickSlotEntry['type'], id: string): number {
    const slots = this.progression.getQuickSlots();
    return slots.findIndex((s) => s !== null && s.type === type && s.id === id);
  }

  private assignEntry(entry: QuickSlotEntry): void {
    const res = this.callbacks.onAssignSlot(this.selectedSlot, entry);
    this.feedbackText = res.message;
    this.feedbackIsError = !res.ok;
    this.render();
  }

  render(): void {
    const slots = this.progression.getQuickSlots();
    const ch = this.progression.character;

    // 1. Render 3×5 Grid
    this.gridContainerEl.innerHTML = '';
    for (let row = 0; row < QUICK_SLOT_ROWS; row++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'qsc-row-group';

      const lbl = document.createElement('div');
      lbl.className = 'qsc-row-label';
      lbl.textContent = `Row ${row + 1}`;
      rowEl.appendChild(lbl);

      const cells = document.createElement('div');
      cells.className = 'qsc-row-cells';

      for (let col = 0; col < QUICK_SLOT_COLS; col++) {
        const idx = row * QUICK_SLOT_COLS + col;
        const entry = slots[idx] ?? null;
        const rendered = this.renderSlotCellContent(entry);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `qsc-grid-slot ${rendered.extraClass}${idx === this.selectedSlot ? ' is-selected' : ''}`;
        btn.dataset.slotIndex = `${idx}`;
        btn.title = `Row ${row + 1} · Slot ${col + 1}: ${rendered.title}`;
        btn.innerHTML = `
          <span class="qsc-slot-num">${col + 1}</span>
          ${rendered.html}
        `;
        btn.addEventListener('click', () => {
          this.selectedSlot = idx;
          this.feedbackIsError = false;
          this.feedbackText = `Selected Row ${row + 1} · Slot ${col + 1}`;
          this.render();
        });
        cells.appendChild(btn);
      }

      rowEl.appendChild(cells);
      this.gridContainerEl.appendChild(rowEl);
    }

    // 2. Selected Slot Summary
    const selRow = Math.floor(this.selectedSlot / QUICK_SLOT_COLS) + 1;
    const selCol = (this.selectedSlot % QUICK_SLOT_COLS) + 1;
    const selEntry = slots[this.selectedSlot] ?? null;
    this.selectedTitleEl.textContent = `Row ${selRow} · Slot ${selCol}`;
    this.selectedSubEl.textContent = this.getSlotSummary(selEntry);
    this.clearSlotBtn.disabled = selEntry === null;

    // 3. Tabs
    (['items', 'skills', 'equipment'] as const).forEach((tab) => {
      const active = tab === this.activeTab;
      this.tabBtns[tab].classList.toggle('is-active', active);
      this.tabBtns[tab].setAttribute('aria-selected', active ? 'true' : 'false');
    });

    // 4. Picker List
    this.pickerListEl.innerHTML = '';

    if (this.activeTab === 'items') {
      // List all consumables/potions currently in the player's inventory
      const consumables: Array<{ def: ItemDefinition; count: number }> = [];
      const seen = new Set<string>();
      for (const inv of this.progression.inventory) {
        if (seen.has(inv.itemId)) continue;
        const def = getItemDef(inv.itemId);
        if (!def || def.category !== 'consumable') continue;
        seen.add(inv.itemId);
        consumables.push({ def, count: this.progression.getItemCount(inv.itemId) });
      }

      if (consumables.length === 0) {
        this.pickerListEl.innerHTML = `<div class="qsc-empty-hint">No consumables in inventory. Buy potions from Merchant Elara in Aetheria Town.</div>`;
      } else {
        for (const { def, count } of consumables) {
          const assignedIdx = this.findAssignedSlotIndex('item', def.id);
          const card = document.createElement('button');
          card.type = 'button';
          card.className = `qsc-pick-card rarity-${def.rarity}${assignedIdx === this.selectedSlot ? ' is-current' : ''}`;
          card.dataset.pickType = 'item';
          card.dataset.pickId = def.id;
          card.innerHTML = `
            <span class="qsc-pick-icon-box">${renderIconHtml(def.iconId, 'qsc-pick-icon')}</span>
            <span class="qsc-pick-info">
              <span class="qsc-pick-name">${def.name} <em class="qsc-pick-qty">x${count}</em></span>
              <span class="qsc-pick-sub">${formatItemStatSummary(def)}</span>
            </span>
            ${
              assignedIdx >= 0
                ? `<span class="qsc-assigned-pill">R${Math.floor(assignedIdx / 5) + 1}·${(assignedIdx % 5) + 1}</span>`
                : `<span class="qsc-assign-cta">Assign</span>`
            }
          `;
          card.addEventListener('click', () => this.assignEntry({ type: 'item', id: def.id }));
          this.pickerListEl.appendChild(card);
        }
      }
    } else if (this.activeTab === 'skills') {
      const actives = ch
        ? getSkillsForClass(ch.role).filter((s) => s.kind === 'active' && ch.level >= s.unlockLevel)
        : [];
      if (actives.length === 0) {
        this.pickerListEl.innerHTML = `<div class="qsc-empty-hint">No unlocked Active Skills available.</div>`;
      } else {
        for (const sk of actives) {
          const assignedIdx = this.findAssignedSlotIndex('skill', sk.id);
          const card = document.createElement('button');
          card.type = 'button';
          card.className = `qsc-pick-card${sk.isUltimate ? ' rarity-legend' : ' rarity-rare'}${assignedIdx === this.selectedSlot ? ' is-current' : ''}`;
          card.dataset.pickType = 'skill';
          card.dataset.pickId = sk.id;
          card.title = `${sk.name}: ${sk.description}`;
          card.innerHTML = `
            <span class="qsc-pick-icon-box">${renderIconHtml(sk.iconId, 'qsc-pick-icon')}</span>
            <span class="qsc-pick-info">
              <span class="qsc-pick-name">${sk.name}</span>
              <span class="qsc-pick-sub">${sk.mpCost} MP · ${sk.cooldown}s CD${sk.isUltimate ? ' · Ultimate' : ''}</span>
              <span class="qsc-pick-desc">${sk.description}</span>
            </span>
            ${
              assignedIdx >= 0
                ? `<span class="qsc-assigned-pill">R${Math.floor(assignedIdx / 5) + 1}·${(assignedIdx % 5) + 1}</span>`
                : `<span class="qsc-assign-cta">Assign</span>`
            }
          `;
          card.addEventListener('click', () => this.assignEntry({ type: 'skill', id: sk.id }));
          this.pickerListEl.appendChild(card);
        }
      }
    } else {
      // Equipment tab: all job-compatible gear from Equipped slots & Inventory
      interface EquipChoice {
        def: ItemDefinition;
        enhance: number;
        equipped: boolean;
      }
      const map = new Map<string, EquipChoice>();

      if (ch) {
        // Equipped first
        for (const eqSlot of ALL_EQUIP_SLOTS) {
          const id = ch.equipment[eqSlot];
          if (!id) continue;
          const def = getItemDef(id);
          if (!def || !canClassEquipItem(def, ch.role)) continue;
          map.set(id, {
            def,
            enhance: clampEnhanceLevel(ch.equipmentEnhance[eqSlot]),
            equipped: true,
          });
        }
        // Bag gear
        for (const inv of this.progression.inventory) {
          const def = getItemDef(inv.itemId);
          if (!def || def.category !== 'equipment' || !def.slot) continue;
          if (!canClassEquipItem(def, ch.role)) continue;
          const enh = clampEnhanceLevel(inv.enhanceLevel);
          const existing = map.get(def.id);
          if (!existing || (!existing.equipped && enh > existing.enhance)) {
            map.set(def.id, { def, enhance: enh, equipped: existing?.equipped ?? false });
          }
        }
      }

      const choices = [...map.values()];
      if (choices.length === 0) {
        this.pickerListEl.innerHTML = `<div class="qsc-empty-hint">No job-compatible equipment found in Equipped slots or Bag.</div>`;
      } else {
        for (const { def, enhance, equipped } of choices) {
          const assignedIdx = this.findAssignedSlotIndex('equipment', def.id);
          const slotLbl = def.slot ? EQUIP_SLOT_LABELS[def.slot] : 'Gear';
          const card = document.createElement('button');
          card.type = 'button';
          card.className = `qsc-pick-card rarity-${def.rarity}${assignedIdx === this.selectedSlot ? ' is-current' : ''}`;
          card.dataset.pickType = 'equipment';
          card.dataset.pickId = def.id;
          card.innerHTML = `
            <span class="qsc-pick-icon-box rarity-${def.rarity}">
              ${renderIconHtml(def.iconId, 'qsc-pick-icon')}
              ${equipped ? `<span class="qsc-slot-eq-badge">E</span>` : ''}
              ${enhance > 0 ? `<span class="qsc-slot-enh-badge">+${enhance}</span>` : ''}
            </span>
            <span class="qsc-pick-info">
              <span class="qsc-pick-name">${formatEnhancedName(def.name, enhance)}</span>
              <span class="qsc-pick-sub">${slotLbl} · ${formatItemStatSummary(def, enhance)}</span>
            </span>
            ${
              assignedIdx >= 0
                ? `<span class="qsc-assigned-pill">R${Math.floor(assignedIdx / 5) + 1}·${(assignedIdx % 5) + 1}</span>`
                : `<span class="qsc-assign-cta">Assign</span>`
            }
          `;
          card.addEventListener('click', () => this.assignEntry({ type: 'equipment', id: def.id }));
          this.pickerListEl.appendChild(card);
        }
      }
    }

    // 5. Feedback footer
    this.feedbackEl.textContent = this.feedbackText;
    this.feedbackEl.classList.toggle('is-error', this.feedbackIsError);
  }

  dispose(): void {
    this.root.remove();
  }
}
