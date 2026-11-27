import {
  getItemDef,
  type EquipSlot,
  type ItemCategory,
  type ItemDefinition,
  type StatBonus,
} from '../systems/Items';
import {
  JOB_CURVES,
  LOCKED_EXPANSION_SLOTS,
  type ActionResult,
  type InventorySortMode,
  type ProgressionSystem,
} from '../systems/ProgressionSystem';
import { renderIconHtml } from './IconMapper';

export type InventoryFilterCategory = 'all' | ItemCategory;

export interface InventoryModalCallbacks {
  onUseSlot: (uid: string) => ActionResult;
  onUnequipSlot: (slot: EquipSlot) => ActionResult;
  onToggleLock: (uid: string, equipSlot: EquipSlot | null) => ActionResult;
  onDropSlot: (uid: string, amount: 'one' | 'all') => ActionResult;
  onSort: (mode: InventorySortMode) => void;
  onResetSave: () => void;
  onClose: () => void;
}

interface DisplayItemEntry {
  uid: string;
  itemId: string;
  def: ItemDefinition;
  quantity: number;
  locked: boolean;
  isEquipped: boolean;
  equipSlot: EquipSlot | null;
}

const CATEGORY_TABS: ReadonlyArray<{
  id: InventoryFilterCategory;
  title: string;
  iconId?: string;
  symbol?: string;
}> = [
  { id: 'all', title: 'All Items', symbol: '∞' },
  { id: 'consumable', title: 'Consumables', iconId: 'health_potion' },
  { id: 'equipment', title: 'Equipment', iconId: 'iron_sword' },
  { id: 'material', title: 'Materials', iconId: 'mana_herb' },
  { id: 'key', title: 'Key Items', iconId: 'gold_key' },
];

const STAT_META: ReadonlyArray<{ key: keyof StatBonus; label: string }> = [
  { key: 'atk', label: 'ATK' },
  { key: 'def', label: 'DEF' },
  { key: 'maxHp', label: 'HP' },
  { key: 'maxMp', label: 'MP' },
];

/**
 * Classic Fantasy JRPG/MMORPG Master–Detail Inventory Screen (`I` or `C` key).
 * 3-Column layout:
 *  1. Left Vertical Category Sidebar (All, Consumables, Equipment, Materials, Key Items)
 *  2. Center Clean Icon-Only 5-Column Bag Grid + Capacity + Sort + Cracked Expansion Slots + Gold/Stats footer
 *  3. Right Dynamic Item Inspector (Zoomed preview, Lock toggle, Stat Comparison deltas, Use/Equip & 2-step Drop)
 */
export class InventoryModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private activeCategory: InventoryFilterCategory = 'all';
  private sortMode: InventorySortMode = 'rarity';
  private selectedUid: string | null = null;
  private dropConfirmArmed = false;
  private confirmResetPending = false;
  private toastText = '';
  private toastIsError = false;

  private readonly sidebarEl: HTMLElement;
  private readonly catTitleEl: HTMLElement;
  private readonly capacityEl: HTMLElement;
  private readonly sortBtn: HTMLButtonElement;
  private readonly gridEl: HTMLElement;
  private readonly goldValEl: HTMLElement;
  private readonly statsStripEl: HTMLElement;
  private readonly inspectorEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: InventoryModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay md-inv-overlay hidden';
    this.root.id = 'inventory-modal';
    this.root.innerHTML = `
      <div class="md-inv-window" role="dialog" aria-modal="true" aria-label="Inventory">
        <!-- Top-right ornate circular Back / Close button -->
        <button class="md-close-circle" id="md-inv-close" type="button" title="Close Inventory (I / Esc)" aria-label="Close">↩</button>

        <!-- COLUMN 1: LEFT VERTICAL CATEGORY SIDEBAR -->
        <aside class="md-cat-sidebar" id="md-cat-sidebar" aria-label="Item Categories"></aside>

        <!-- COLUMN 2: CENTER ICON-ONLY 5-COLUMN BAG GRID -->
        <section class="md-grid-col">
          <header class="md-grid-header">
            <div class="md-title-block">
              <h2 class="md-cat-title" id="md-cat-title">All Items</h2>
              <span class="md-cat-subtitle">Inventory</span>
            </div>
            <div class="md-header-controls">
              <span class="md-capacity-pill" id="md-capacity-pill">Capacity 0/40</span>
              <button class="md-sort-btn" id="md-sort-btn" type="button" title="Sort Bag (Rarity / Type)">⇅ Rarity</button>
            </div>
          </header>

          <div class="md-grid-scroll">
            <div class="md-slot-grid" id="md-slot-grid"></div>
          </div>

          <footer class="md-grid-footer">
            <div class="md-footer-gold">
              ${renderIconHtml('gold', 'md-footer-gold-icon')}
              <span class="md-footer-gold-val" id="md-gold-val">0</span>
              <span class="md-footer-gold-unit">G</span>
            </div>
            <div class="md-footer-stats" id="md-footer-stats"></div>
            <button class="md-reset-save-btn" id="md-reset-save-btn" type="button" title="Reset save and return to Character Select">Reset Save</button>
          </footer>
        </section>

        <!-- COLUMN 3: RIGHT DYNAMIC ITEM INSPECTOR & ACTIONS -->
        <aside class="md-inspector-col">
          <div class="md-inspector-body" id="md-inspector-body"></div>
          <div class="md-inspector-toast" id="md-inspector-toast"></div>
        </aside>
      </div>
    `;

    parent.appendChild(this.root);

    this.sidebarEl = this.root.querySelector('#md-cat-sidebar')!;
    this.catTitleEl = this.root.querySelector('#md-cat-title')!;
    this.capacityEl = this.root.querySelector('#md-capacity-pill')!;
    this.sortBtn = this.root.querySelector('#md-sort-btn')!;
    this.gridEl = this.root.querySelector('#md-slot-grid')!;
    this.goldValEl = this.root.querySelector('#md-gold-val')!;
    this.statsStripEl = this.root.querySelector('#md-footer-stats')!;
    this.inspectorEl = this.root.querySelector('#md-inspector-body')!;
    this.toastEl = this.root.querySelector('#md-inspector-toast')!;
    this.resetBtn = this.root.querySelector('#md-reset-save-btn')!;

    this.root.querySelector('#md-inv-close')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) {
        this.close();
        this.callbacks.onClose();
      }
    });

    this.sortBtn.addEventListener('click', () => {
      this.sortMode = this.sortMode === 'rarity' ? 'type' : 'rarity';
      this.callbacks.onSort(this.sortMode);
      this.dropConfirmArmed = false;
      this.setToast(`Sorted by ${this.sortMode === 'rarity' ? 'Rarity' : 'Type'}`, false);
      this.render();
    });

    this.resetBtn.addEventListener('click', () => {
      if (!this.confirmResetPending) {
        this.confirmResetPending = true;
        this.resetBtn.textContent = 'Confirm?';
        this.resetBtn.classList.add('is-armed');
        return;
      }
      this.confirmResetPending = false;
      this.resetBtn.textContent = 'Reset Save';
      this.resetBtn.classList.remove('is-armed');
      this.close();
      this.callbacks.onResetSave();
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.dropConfirmArmed = false;
    this.confirmResetPending = false;
    this.resetBtn.textContent = 'Reset Save';
    this.resetBtn.classList.remove('is-armed');
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.dropConfirmArmed = false;
    this.confirmResetPending = false;
    this.resetBtn.textContent = 'Reset Save';
    this.resetBtn.classList.remove('is-armed');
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

  private setToast(text: string, isError: boolean): void {
    this.toastText = text;
    this.toastIsError = isError;
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('is-error', isError);
    this.toastEl.classList.toggle('is-ok', !isError && text.length > 0);
  }

  private buildDisplayEntries(): DisplayItemEntry[] {
    const ch = this.progression.character;
    const entries: DisplayItemEntry[] = [];

    // Equipped items appear at the top of the grid with the gold `E` badge
    if (ch) {
      for (const eqSlot of ['weapon', 'armor'] as const) {
        const itemId = ch.equipment[eqSlot];
        if (!itemId) continue;
        const def = getItemDef(itemId);
        if (!def) continue;
        if (this.activeCategory !== 'all' && def.category !== this.activeCategory) continue;
        entries.push({
          uid: `__equip_${eqSlot}__`,
          itemId,
          def,
          quantity: 1,
          locked: Boolean(ch.equipmentLocked[eqSlot]),
          isEquipped: true,
          equipSlot: eqSlot,
        });
      }
    }

    for (const slot of this.progression.inventory) {
      const def = getItemDef(slot.itemId);
      if (!def) continue;
      if (this.activeCategory !== 'all' && def.category !== this.activeCategory) continue;
      entries.push({
        uid: slot.uid,
        itemId: slot.itemId,
        def,
        quantity: slot.quantity,
        locked: Boolean(slot.locked),
        isEquipped: false,
        equipSlot: null,
      });
    }

    return entries;
  }

  render(): void {
    if (!this.isOpen) return;
    const ch = this.progression.character;
    if (!ch) return;

    // 1. Left Vertical Category Sidebar
    this.sidebarEl.innerHTML = '';
    for (const tab of CATEGORY_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `md-cat-btn ${this.activeCategory === tab.id ? 'is-active' : ''}`;
      btn.title = tab.title;
      btn.setAttribute('aria-label', tab.title);
      btn.dataset.cat = tab.id;
      btn.innerHTML = tab.iconId
        ? renderIconHtml(tab.iconId, 'md-cat-icon')
        : `<span class="md-cat-symbol">${tab.symbol ?? '∞'}</span>`;
      btn.addEventListener('click', () => {
        if (this.activeCategory !== tab.id) {
          this.activeCategory = tab.id;
          this.dropConfirmArmed = false;
          this.render();
        }
      });
      this.sidebarEl.appendChild(btn);
    }

    // 2. Center Header & Capacity
    const activeTabMeta = CATEGORY_TABS.find((t) => t.id === this.activeCategory) ?? CATEGORY_TABS[0];
    this.catTitleEl.textContent = activeTabMeta.title;
    this.capacityEl.textContent = `Capacity ${this.progression.usedBagSlots}/${this.progression.bagCapacity}`;
    this.sortBtn.textContent = this.sortMode === 'rarity' ? '⇅ Rarity' : '⇅ Type';

    // 3. Center 5-Column Icon-Only Bag Grid
    const entries = this.buildDisplayEntries();
    if (this.selectedUid && !entries.some((e) => e.uid === this.selectedUid)) {
      this.selectedUid = null;
      this.dropConfirmArmed = false;
    }

    this.gridEl.innerHTML = '';

    for (const entry of entries) {
      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = `md-slot is-filled rarity-${entry.def.rarity} ${
        entry.uid === this.selectedUid ? 'is-selected' : ''
      } ${entry.isEquipped ? 'is-equipped' : ''}`;
      slotBtn.dataset.uid = entry.uid;
      slotBtn.dataset.itemId = entry.itemId;
      slotBtn.title = entry.def.name;

      const lockBadge = entry.locked ? `<span class="md-badge-lock" aria-label="Locked">🔒</span>` : '';
      const equipBadge = entry.isEquipped ? `<span class="md-badge-eq" aria-label="Equipped">E</span>` : '';
      const qtyBadge =
        entry.def.stackable || entry.quantity > 1
          ? `<span class="md-badge-qty">x${entry.quantity}</span>`
          : '';

      slotBtn.innerHTML = `
        ${renderIconHtml(entry.def.iconId, 'md-slot-sprite')}
        ${lockBadge}
        ${equipBadge}
        ${qtyBadge}
      `;

      slotBtn.addEventListener('click', () => {
        this.selectedUid = entry.uid;
        this.dropConfirmArmed = false;
        this.setToast('', false);
        this.render();
      });
      this.gridEl.appendChild(slotBtn);
    }

    // Empty active slots (fill full 40-slot bag in 'All' view, or neat 5-col rows in filtered views)
    const minActiveSlots =
      this.activeCategory === 'all'
        ? this.progression.bagCapacity
        : Math.max(20, Math.ceil(entries.length / 5) * 5);
    const emptyCount = Math.max(0, minActiveSlots - entries.length);
    for (let i = 0; i < emptyCount; i++) {
      const empty = document.createElement('div');
      empty.className = 'md-slot is-empty';
      empty.setAttribute('aria-hidden', 'true');
      this.gridEl.appendChild(empty);
    }

    // 5 visually cracked/locked expansion slots at the bottom in 'All' view
    if (this.activeCategory === 'all') {
      for (let i = 0; i < LOCKED_EXPANSION_SLOTS; i++) {
        const exp = document.createElement('div');
        exp.className = 'md-slot is-expansion';
        exp.title = 'Locked Expansion Slot (Future Bag Upgrade)';
        exp.innerHTML = `<span class="md-exp-lock">🔒</span>`;
        this.gridEl.appendChild(exp);
      }
    }

    // 4. Bottom Footer Strip (Gold + Compact Active Player Stats)
    this.goldValEl.textContent = `${this.progression.gold}`;
    this.statsStripEl.innerHTML = `
      <span class="md-stat-chip chip-hp"><b>HP</b> ${Math.ceil(ch.hp)}/${ch.maxHp}</span>
      <span class="md-stat-chip chip-mp"><b>MP</b> ${Math.floor(ch.mp)}/${ch.maxMp}</span>
      <span class="md-stat-chip chip-atk"><b>ATK</b> ${ch.atk}</span>
      <span class="md-stat-chip chip-def"><b>DEF</b> ${ch.def}</span>
    `;

    // 5. Right Dynamic Item Inspector Panel
    const selected = entries.find((e) => e.uid === this.selectedUid) ?? null;
    this.renderInspector(selected);

    if (this.toastText) {
      this.toastEl.textContent = this.toastText;
      this.toastEl.classList.toggle('is-error', this.toastIsError);
      this.toastEl.classList.toggle('is-ok', !this.toastIsError);
    } else {
      this.toastEl.textContent = '';
      this.toastEl.classList.remove('is-error', 'is-ok');
    }
  }

  private renderInspector(entry: DisplayItemEntry | null): void {
    const ch = this.progression.character;
    if (!entry || !ch) {
      this.inspectorEl.innerHTML = `
        <div class="md-inspector-empty">
          <div class="md-empty-crest">❖</div>
          <p class="md-empty-prompt">Select an item to inspect</p>
          <span class="md-empty-hint">Click or tap any slot in your bag to view stats, lock gear, or use potions.</span>
        </div>
      `;
      return;
    }

    const { def } = entry;
    const rarityLabel =
      def.rarity === 'rare' ? 'Rare' : def.rarity === 'uncommon' ? 'Uncommon' : 'Common';
    const typeLabel =
      def.category === 'equipment'
        ? def.slot === 'weapon'
          ? 'Weapon'
          : 'Armor'
        : def.category === 'consumable'
          ? 'Consumable'
          : def.category === 'material'
            ? 'Material'
            : 'Key Item';
    const roleLabel = def.roleRestriction ? ` · ${JOB_CURVES[def.roleRestriction].classLabel}` : '';
    const wrongRole = Boolean(def.roleRestriction && def.roleRestriction !== ch.role);

    // Build Stat & Live Comparison HTML
    let statsBlockHtml = '';
    if (def.category === 'consumable') {
      const lines: string[] = [];
      if (def.healHp) {
        const pct = def.healHpPct ? ` (or ${Math.round(def.healHpPct * 100)}% Max HP)` : '';
        lines.push(`<div class="md-effect-line effect-heal">✦ Restores ${def.healHp} HP${pct}</div>`);
      }
      if (def.healMp) {
        const pct = def.healMpPct ? ` (or ${Math.round(def.healMpPct * 100)}% Max MP)` : '';
        lines.push(`<div class="md-effect-line effect-mana">✦ Restores ${def.healMp} MP${pct}</div>`);
      }
      statsBlockHtml = `<div class="md-stats-box">${lines.join('')}</div>`;
    } else if (def.category === 'equipment' && def.slot) {
      const equippedId = ch.equipment[def.slot];
      const equippedDef = equippedId ? getItemDef(equippedId) : null;
      const rows: string[] = [];

      if (entry.isEquipped) {
        rows.push(`<div class="md-equipped-pill">✦ CURRENTLY EQUIPPED</div>`);
      }

      for (const sm of STAT_META) {
        const itemVal = def.stats?.[sm.key] ?? 0;
        const eqVal = !entry.isEquipped && equippedDef ? equippedDef.stats?.[sm.key] ?? 0 : 0;
        if (itemVal === 0 && eqVal === 0) continue;

        let deltaHtml = '';
        if (!entry.isEquipped) {
          const delta = itemVal - eqVal;
          if (delta > 0) {
            deltaHtml = `<span class="md-delta delta-up">(+${delta} ▲)</span>`;
          } else if (delta < 0) {
            deltaHtml = `<span class="md-delta delta-down">(${delta} ▼)</span>`;
          } else {
            deltaHtml = `<span class="md-delta delta-even">(=)</span>`;
          }
        }

        const valLabel = itemVal > 0 ? `+${itemVal}` : '0';
        rows.push(`
          <div class="md-stat-compare-row">
            <span class="md-stat-name">${sm.label}</span>
            <span class="md-stat-val">${valLabel} ${deltaHtml}</span>
          </div>
        `);
      }

      if (wrongRole && def.roleRestriction) {
        rows.push(
          `<div class="md-role-warn">Requires ${JOB_CURVES[def.roleRestriction].classLabel}</div>`,
        );
      }

      statsBlockHtml = `<div class="md-stats-box">${rows.join('')}</div>`;
    } else {
      statsBlockHtml = `
        <div class="md-stats-box">
          <div class="md-effect-line effect-lore">✦ ${
            def.category === 'key' ? 'Special Key Item' : 'Crafting & Trophy Material'
          }</div>
        </div>
      `;
    }

    // Lock toggle button (available for Equipment & Rare/Uncommon items, or any slot)
    const showLockBtn = def.category === 'equipment' || def.rarity !== 'common';
    const lockBtnHtml = showLockBtn
      ? `<button class="md-lock-toggle ${entry.locked ? 'is-locked' : ''}" id="md-lock-btn" type="button" title="${
          entry.locked ? 'Unlock item' : 'Lock item to protect from dropping'
        }">${entry.locked ? '🔒 Locked' : '🔓 Unlock'}</button>`
      : '';

    // Primary & Drop Action Buttons (Ornate Scroll Style)
    let primaryBtnHtml = '';
    if (def.category === 'consumable') {
      primaryBtnHtml = `<button class="md-scroll-btn btn-primary" id="md-btn-primary" type="button">Use</button>`;
    } else if (def.category === 'equipment') {
      if (entry.isEquipped) {
        primaryBtnHtml = `<button class="md-scroll-btn btn-primary" id="md-btn-primary" type="button">Unequip</button>`;
      } else {
        primaryBtnHtml = `<button class="md-scroll-btn btn-primary" id="md-btn-primary" type="button" ${
          wrongRole ? 'disabled' : ''
        }>Equip</button>`;
      }
    }

    const dropBlockedReason = entry.isEquipped
      ? 'Unequip first'
      : entry.locked
        ? 'Unlock first to drop'
        : null;

    let dropSectionHtml = '';
    if (dropBlockedReason) {
      dropSectionHtml = `
        <button class="md-scroll-btn btn-drop" id="md-btn-drop" type="button" disabled title="${dropBlockedReason}">Drop</button>
      `;
    } else if (this.dropConfirmArmed) {
      if (entry.quantity > 1) {
        dropSectionHtml = `
          <div class="md-drop-confirm-row">
            <button class="md-scroll-btn btn-drop-confirm" id="md-btn-drop-one" type="button">Drop 1</button>
            <button class="md-scroll-btn btn-drop-confirm" id="md-btn-drop-all" type="button">Drop All (${entry.quantity})</button>
          </div>
        `;
      } else {
        dropSectionHtml = `
          <button class="md-scroll-btn btn-drop-confirm" id="md-btn-drop-all" type="button">Confirm?</button>
        `;
      }
    } else {
      dropSectionHtml = `
        <button class="md-scroll-btn btn-drop" id="md-btn-drop" type="button">Drop</button>
      `;
    }

    const dropHintHtml = dropBlockedReason
      ? `<div class="md-drop-hint">${dropBlockedReason}</div>`
      : '';

    this.inspectorEl.innerHTML = `
      <div class="md-preview-stage rarity-${def.rarity}">
        <div class="md-preview-backlight"></div>
        ${renderIconHtml(def.iconId, 'md-preview-sprite')}
        ${entry.quantity > 1 ? `<span class="md-preview-qty">x${entry.quantity}</span>` : ''}
        ${lockBtnHtml}
      </div>

      <div class="md-item-heading">
        <h3 class="md-item-name rarity-text-${def.rarity}">${def.name}</h3>
        <div class="md-item-meta">${rarityLabel} ${typeLabel}${roleLabel}</div>
      </div>

      <p class="md-item-desc">${def.description}</p>

      ${statsBlockHtml}

      <div class="md-actions-area">
        <div class="md-actions-row">
          ${primaryBtnHtml}
          ${dropSectionHtml}
        </div>
        ${dropHintHtml}
      </div>
    `;

    // Wire Inspector Buttons
    this.inspectorEl.querySelector('#md-lock-btn')?.addEventListener('click', () => {
      const res = this.callbacks.onToggleLock(entry.uid, entry.equipSlot);
      this.dropConfirmArmed = false;
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.inspectorEl.querySelector('#md-btn-primary')?.addEventListener('click', () => {
      this.dropConfirmArmed = false;
      const res = entry.isEquipped && entry.equipSlot
        ? this.callbacks.onUnequipSlot(entry.equipSlot)
        : this.callbacks.onUseSlot(entry.uid);
      if (res.nextSelectUid !== undefined) {
        this.selectedUid = res.nextSelectUid;
      }
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.inspectorEl.querySelector('#md-btn-drop')?.addEventListener('click', () => {
      this.dropConfirmArmed = true;
      this.render();
    });

    this.inspectorEl.querySelector('#md-btn-drop-one')?.addEventListener('click', () => {
      const res = this.callbacks.onDropSlot(entry.uid, 'one');
      this.dropConfirmArmed = false;
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.inspectorEl.querySelector('#md-btn-drop-all')?.addEventListener('click', () => {
      const res = this.callbacks.onDropSlot(entry.uid, 'all');
      this.dropConfirmArmed = false;
      this.selectedUid = null;
      this.setToast(res.message, !res.ok);
      this.render();
    });
  }
}
