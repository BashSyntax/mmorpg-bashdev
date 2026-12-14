import {
  ALL_EQUIP_SLOTS,
  canClassEquipItem,
  clampEnhanceLevel,
  EQUIP_SLOT_LABELS,
  formatEnhancedName,
  getEffectiveItemStats,
  getItemDef,
  getItemJobRequirement,
  RARITY_LABELS,
  type EquipSlot,
  type ItemCategory,
  type ItemDefinition,
  type ItemRarity,
  type JobRequirement,
  type StatBonus,
} from '../systems/Items';
import {
  INVENTORY_EXPAND_STEP,
  JOB_CURVES,
  LOCKED_EXPANSION_SLOTS,
  type ActionResult,
  type InventoryExpandResult,
  type InventorySortMode,
  type ProgressionSystem,
} from '../systems/ProgressionSystem';
import type { ModalTabId } from './EquipmentModal';
import { renderIconHtml } from './IconMapper';
import {
  ITEM_RARITY_FILTER_OPTIONS,
  ITEM_TYPE_FILTER_OPTIONS,
  matchesItemFilter,
} from './ItemFilterBar';

export type InventoryFilterCategory = 'all' | ItemCategory;
export type RarityFilter = 'all' | ItemRarity;
export type JobFilter = 'all' | JobRequirement;

export interface InventoryModalCallbacks {
  onUseSlot: (uid: string) => ActionResult;
  onUnequipSlot: (slot: EquipSlot) => ActionResult;
  onToggleLock: (uid: string, equipSlot: EquipSlot | null) => ActionResult;
  onDropSlot: (uid: string, amount: 'one' | 'all') => ActionResult;
  onClearJunk: () => ActionResult;
  onExpandBag?: () => InventoryExpandResult;
  onSort: (mode: InventorySortMode) => void;
  onResetSave: () => void;
  onSwitchTab?: (tab: ModalTabId) => void;
  onClose: () => void;
}

interface DisplayItemEntry {
  uid: string;
  itemId: string;
  def: ItemDefinition;
  quantity: number;
  locked: boolean;
  enhanceLevel: number;
  isEquipped: boolean;
  equipSlot: EquipSlot | null;
  isUpgrade: boolean;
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

const JOB_LABELS: Record<JobRequirement, string> = {
  warrior: 'Warrior',
  mage: 'Mage',
  archer: 'Archer',
  silat: 'Silat',
  support: 'Support',
  assassin: 'Assassin',
  any: 'Universal',
};

/**
 * Classic Fantasy JRPG/MMORPG Master–Detail Inventory Screen (`I` or `C` key).
 * Features a 5-Tier Rarity Visual System (Common -> Legend shimmer), Rarity & Job Filters
 * with "My Job" shortcut, Multi-Mode Sorting, Upgrade Arrows (▲), and 2-step Clear Junk.
 */
export class InventoryModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private activeCategory: InventoryFilterCategory = 'all';
  private rarityFilter: RarityFilter = 'all';
  private jobFilter: JobFilter = 'all';
  private sortMode: InventorySortMode = 'rarity-desc';
  private selectedUid: string | null = null;
  private dropConfirmArmed = false;
  private clearJunkArmed = false;
  private confirmResetPending = false;
  private toastText = '';
  private toastIsError = false;
  private newlyUnlockedFromIdx = -1;
  private newlyUnlockedTimer: number | null = null;

  private readonly sidebarEl: HTMLElement;
  private readonly catTitleEl: HTMLElement;
  private readonly capacityEl: HTMLElement;
  private readonly expandBagBtn: HTMLButtonElement;
  private readonly typeSelect: HTMLSelectElement;
  private readonly rarityPillEl: HTMLElement;
  private readonly rarityDotEl: HTMLSpanElement;
  private readonly raritySelect: HTMLSelectElement;
  private readonly jobSelect: HTMLSelectElement;
  private readonly myJobBtn: HTMLButtonElement;
  private readonly sortSelect: HTMLSelectElement;
  private readonly filterCountEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly goldValEl: HTMLElement;
  private readonly statsStripEl: HTMLElement;
  private readonly clearJunkBtn: HTMLButtonElement;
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
        <button class="md-close-circle" id="md-inv-close" type="button" title="Close Inventory (I / Esc)" aria-label="Close">↩</button>

        <!-- COLUMN 1: LEFT VERTICAL CATEGORY SIDEBAR -->
        <aside class="md-cat-sidebar" id="md-cat-sidebar" aria-label="Item Categories"></aside>

        <!-- COLUMN 2: CENTER ICON-ONLY 5-COLUMN BAG GRID + FILTER TOOLBAR -->
        <section class="md-grid-col">
          <nav class="md-menu-tabs md-menu-tabs-compact" aria-label="Character Menus">
            <button class="md-menu-tab" data-tab="equipment" type="button">
              ${renderIconHtml('lion_shield', 'md-tab-icon')}
              <span>Character &amp; Equip</span><span class="kb-only"> [C]</span>
            </button>
            <button class="md-menu-tab is-active" data-tab="inventory" type="button">
              ${renderIconHtml('bag', 'md-tab-icon')}
              <span>Inventory</span><span class="kb-only"> [I]</span>
            </button>
            <button class="md-menu-tab" data-tab="skills" type="button">
              ${renderIconHtml('arcane_focus', 'md-tab-icon')}
              <span>Skills</span><span class="kb-only"> [V]</span>
            </button>
          </nav>

          <header class="md-grid-header">
            <div class="md-title-block">
              <h2 class="md-cat-title" id="md-cat-title">All Items</h2>
              <span class="md-cat-subtitle">Inventory</span>
            </div>
            <div class="md-header-controls">
              <span class="md-capacity-pill" id="md-capacity-pill">0 / 40 Slots</span>
              <button class="md-expand-bag-btn" id="md-expand-bag-btn" type="button" title="Permanently expand inventory capacity using Gold">+ Expand Bag (+5 Slots · 500G)</button>
            </div>
          </header>

          <!-- COMPACT FILTER & SORT TOOLBAR -->
          <div class="md-filter-toolbar" aria-label="Filter and Sort">
            <label class="md-filter-pill item-filter-pill" title="Filter by Item Type">
              <select class="md-select" id="md-type-select" aria-label="Filter by Item Type">
                ${ITEM_TYPE_FILTER_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}
              </select>
            </label>

            <label class="md-filter-pill item-filter-pill rarity-filter-all" id="md-rarity-pill" title="Filter by Rarity">
              <span class="md-rarity-dot dot-all" id="md-rarity-dot"></span>
              <select class="md-select" id="md-rarity-select" aria-label="Filter by Rarity">
                ${ITEM_RARITY_FILTER_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}
              </select>
            </label>

            <label class="md-filter-pill" title="Filter by Job">
              <select class="md-select" id="md-job-select" aria-label="Filter by Job">
                <option value="all">All Jobs</option>
                <option value="warrior">Warrior</option>
                <option value="mage">Mage</option>
                <option value="archer">Archer</option>
                <option value="silat">Silat</option>
                <option value="support">Support</option>
                <option value="assassin">Assassin</option>
                <option value="any">Universal</option>
              </select>
            </label>

            <button class="md-myjob-btn" id="md-myjob-btn" type="button" title="Filter to your active class">My Job</button>

            <label class="md-filter-pill md-sort-pill" title="Sort Inventory">
              <span class="md-sort-icon">⇅</span>
              <select class="md-select" id="md-sort-select" aria-label="Sort Inventory">
                <option value="rarity-desc">Rarity ↓</option>
                <option value="rarity-asc">Rarity ↑</option>
                <option value="job">Job</option>
                <option value="newest">Newest / Type</option>
              </select>
            </label>

            <span class="md-filter-count hidden" id="md-filter-count"></span>
          </div>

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
            <div class="md-footer-btns">
              <button class="md-clear-junk-btn" id="md-clear-junk-btn" type="button" title="Drop all unlocked, unequipped Common gear (Locked items are protected)">Clear Junk</button>
              <button class="md-reset-save-btn" id="md-reset-save-btn" type="button" title="Reset save and return to Character Select">Reset Save</button>
            </div>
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
    this.expandBagBtn = this.root.querySelector('#md-expand-bag-btn')!;
    this.typeSelect = this.root.querySelector('#md-type-select')!;
    this.rarityPillEl = this.root.querySelector('#md-rarity-pill')!;
    this.rarityDotEl = this.root.querySelector('#md-rarity-dot')!;
    this.raritySelect = this.root.querySelector('#md-rarity-select')!;
    this.jobSelect = this.root.querySelector('#md-job-select')!;
    this.myJobBtn = this.root.querySelector('#md-myjob-btn')!;
    this.sortSelect = this.root.querySelector('#md-sort-select')!;
    this.filterCountEl = this.root.querySelector('#md-filter-count')!;
    this.gridEl = this.root.querySelector('#md-slot-grid')!;

    this.typeSelect.addEventListener('change', () => {
      this.activeCategory = this.typeSelect.value as InventoryFilterCategory;
      this.resetTransientConfirms();
      this.render();
    });
    this.goldValEl = this.root.querySelector('#md-gold-val')!;
    this.statsStripEl = this.root.querySelector('#md-footer-stats')!;
    this.clearJunkBtn = this.root.querySelector('#md-clear-junk-btn')!;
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

    this.root.querySelectorAll<HTMLButtonElement>('.md-menu-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as ModalTabId;
        if (tab && tab !== 'inventory') {
          this.callbacks.onSwitchTab?.(tab);
        }
      });
    });

    this.raritySelect.addEventListener('change', () => {
      this.rarityFilter = this.raritySelect.value as RarityFilter;
      this.resetTransientConfirms();
      this.render();
    });

    this.jobSelect.addEventListener('change', () => {
      this.jobFilter = this.jobSelect.value as JobFilter;
      this.resetTransientConfirms();
      this.render();
    });

    this.myJobBtn.addEventListener('click', () => {
      const role = this.progression.character?.role;
      if (!role) return;
      this.jobFilter = this.jobFilter === role ? 'all' : role;
      this.jobSelect.value = this.jobFilter;
      this.resetTransientConfirms();
      this.render();
    });

    this.sortSelect.addEventListener('change', () => {
      this.sortMode = this.sortSelect.value as InventorySortMode;
      this.callbacks.onSort(this.sortMode);
      this.resetTransientConfirms();
      const label =
        this.sortMode === 'rarity-desc'
          ? 'Rarity (High → Low)'
          : this.sortMode === 'rarity-asc'
            ? 'Rarity (Low → High)'
            : this.sortMode === 'job'
              ? 'Job'
              : 'Newest / Type';
      this.setToast(`Sorted by ${label}`, false);
      this.render();
    });

    this.expandBagBtn.addEventListener('click', () => {
      this.handleExpandBagClick();
    });

    this.clearJunkBtn.addEventListener('click', () => {
      const junkCount = this.progression.getJunkCount();
      if (junkCount === 0) {
        this.setToast('No unlocked Common gear to clear.', true);
        return;
      }
      if (!this.clearJunkArmed) {
        this.clearJunkArmed = true;
        this.confirmResetPending = false;
        this.render();
        return;
      }
      this.clearJunkArmed = false;
      const res = this.callbacks.onClearJunk();
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.resetBtn.addEventListener('click', () => {
      if (!this.confirmResetPending) {
        this.confirmResetPending = true;
        this.clearJunkArmed = false;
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

  private resetTransientConfirms(): void {
    this.dropConfirmArmed = false;
    this.clearJunkArmed = false;
    this.confirmResetPending = false;
    this.resetBtn.textContent = 'Reset Save';
    this.resetBtn.classList.remove('is-armed');
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.resetTransientConfirms();
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.resetTransientConfirms();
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

  private matchesFilters(def: ItemDefinition): boolean {
    if (!matchesItemFilter(def, { type: this.activeCategory, rarity: this.rarityFilter })) {
      return false;
    }
    if (this.jobFilter !== 'all') {
      const req = getItemJobRequirement(def);
      if (this.jobFilter === 'any') {
        if (req !== 'any') return false;
      } else {
        // When filtering to a specific class (e.g. Warrior / "My Job"), include gear for that class + universal equipment,
        // and non-equipment items only if category isn't strictly equipment
        if (def.category === 'equipment') {
          if (req !== this.jobFilter && req !== 'any') return false;
        } else if (this.activeCategory === 'all') {
          // Keep consumables/materials/keys hidden when explicitly filtering by a specific Job so Job filter feels focused!
          return false;
        }
      }
    }
    return true;
  }

  private buildDisplayEntries(): DisplayItemEntry[] {
    const ch = this.progression.character;
    const entries: DisplayItemEntry[] = [];

    if (ch) {
      for (const eqSlot of ALL_EQUIP_SLOTS) {
        const itemId = ch.equipment[eqSlot];
        if (!itemId) continue;
        const def = getItemDef(itemId);
        if (!def || !this.matchesFilters(def)) continue;
        entries.push({
          uid: `__equip_${eqSlot}__`,
          itemId,
          def,
          quantity: 1,
          locked: Boolean(ch.equipmentLocked[eqSlot]),
          enhanceLevel: clampEnhanceLevel(ch.equipmentEnhance[eqSlot]),
          isEquipped: true,
          equipSlot: eqSlot,
          isUpgrade: false,
        });
      }
    }

    for (const slot of this.progression.inventory) {
      const def = getItemDef(slot.itemId);
      if (!def || !this.matchesFilters(def)) continue;
      const enh = clampEnhanceLevel(slot.enhanceLevel);
      entries.push({
        uid: slot.uid,
        itemId: slot.itemId,
        def,
        quantity: slot.quantity,
        locked: Boolean(slot.locked),
        enhanceLevel: enh,
        isEquipped: false,
        equipSlot: null,
        isUpgrade: this.progression.isUpgradeForCurrentHero(slot.itemId, enh),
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
          this.resetTransientConfirms();
          this.render();
        }
      });
      this.sidebarEl.appendChild(btn);
    }

    // 2. Center Header, Capacity, Expand Bag Button & Toolbar State
    const activeTabMeta = CATEGORY_TABS.find((t) => t.id === this.activeCategory) ?? CATEGORY_TABS[0];
    this.catTitleEl.textContent = activeTabMeta.title;
    const maxSlots = this.progression.getMaxSlots();
    this.capacityEl.textContent = `${this.progression.usedBagSlots} / ${maxSlots} Slots`;

    const nextExpandCost = this.progression.getNextExpandCost();
    if (nextExpandCost === null) {
      this.expandBagBtn.textContent = 'Max Capacity';
      this.expandBagBtn.disabled = true;
      this.expandBagBtn.classList.add('is-maxed');
      this.expandBagBtn.classList.remove('is-insufficient');
      this.expandBagBtn.title = `Inventory is at maximum capacity (${maxSlots} slots)`;
    } else {
      const canAfford = this.progression.canExpandInventory();
      this.expandBagBtn.disabled = false;
      this.expandBagBtn.classList.remove('is-maxed');
      this.expandBagBtn.classList.toggle('is-insufficient', !canAfford);
      this.expandBagBtn.textContent = `+ Expand Bag (+${INVENTORY_EXPAND_STEP} Slots · ${nextExpandCost.toLocaleString()}G)`;
      this.expandBagBtn.title = canAfford
        ? `Permanently unlock +${INVENTORY_EXPAND_STEP} bag slots for ${nextExpandCost.toLocaleString()}G`
        : `Requires ${nextExpandCost.toLocaleString()}G (You have ${this.progression.gold.toLocaleString()}G)`;
    }

    this.typeSelect.value = this.activeCategory;
    this.raritySelect.value = this.rarityFilter;
    this.rarityDotEl.className = `md-rarity-dot dot-${this.rarityFilter}`;
    this.rarityPillEl.className = `md-filter-pill item-filter-pill rarity-filter-${this.rarityFilter} ${
      this.rarityFilter !== 'all' ? 'is-active-filter' : ''
    }`;
    this.jobSelect.value = this.jobFilter;
    this.sortSelect.value = this.sortMode;
    this.myJobBtn.classList.toggle('is-active', this.jobFilter === ch.role);
    this.myJobBtn.textContent = `My Job (${JOB_CURVES[ch.role].classLabel})`;

    // 3. Center 5-Column Icon-Only Bag Grid
    const entries = this.buildDisplayEntries();
    const isUnfilteredAll =
      this.activeCategory === 'all' && this.rarityFilter === 'all' && this.jobFilter === 'all';
    const totalOwnedItems =
      this.progression.inventory.length +
      ALL_EQUIP_SLOTS.filter((slot) => Boolean(ch.equipment[slot])).length;
    if (!isUnfilteredAll) {
      this.filterCountEl.textContent = `Showing ${entries.length} / ${totalOwnedItems}`;
      this.filterCountEl.classList.remove('hidden');
    } else {
      this.filterCountEl.classList.add('hidden');
    }

    if (this.selectedUid && !entries.some((e) => e.uid === this.selectedUid)) {
      this.selectedUid = null;
      this.dropConfirmArmed = false;
    }

    this.gridEl.innerHTML = '';

    if (entries.length === 0 && !isUnfilteredAll) {
      const emptyState = document.createElement('div');
      emptyState.className = 'item-filter-empty-state';
      emptyState.innerHTML = `
        <span class="item-filter-empty-title">No items match this filter</span>
        <button class="shop-filter-reset-btn" type="button" id="inv-empty-reset-btn">Show All Items</button>
      `;
      emptyState.querySelector('#inv-empty-reset-btn')?.addEventListener('click', () => {
        this.activeCategory = 'all';
        this.rarityFilter = 'all';
        this.jobFilter = 'all';
        this.resetTransientConfirms();
        this.render();
      });
      this.gridEl.appendChild(emptyState);
    } else {
      for (const entry of entries) {
      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = `md-slot is-filled rarity-${entry.def.rarity} ${
        entry.uid === this.selectedUid ? 'is-selected' : ''
      } ${entry.isEquipped ? 'is-equipped' : ''} ${entry.enhanceLevel >= 7 ? 'is-high-enhance' : ''}`;
      slotBtn.dataset.uid = entry.uid;
      slotBtn.dataset.itemId = entry.itemId;
      slotBtn.dataset.rarity = entry.def.rarity;
      slotBtn.title = `${formatEnhancedName(entry.def.name, entry.enhanceLevel)} (${RARITY_LABELS[entry.def.rarity]})`;

      const lockBadge = entry.locked ? `<span class="md-badge-lock" aria-label="Locked">🔒</span>` : '';
      const equipBadge = entry.isEquipped ? `<span class="md-badge-eq" aria-label="Equipped">E</span>` : '';
      const enhanceBadge =
        entry.enhanceLevel > 0 ? `<span class="md-badge-enhance">+${entry.enhanceLevel}</span>` : '';
      const upgradeBadge = entry.isUpgrade
        ? `<span class="md-badge-upgrade" title="Stat Upgrade (Higher ATK + DEF)" aria-label="Upgrade">▲</span>`
        : '';
      const qtyBadge =
        entry.def.stackable || entry.quantity > 1
          ? `<span class="md-badge-qty">x${entry.quantity}</span>`
          : '';

      slotBtn.innerHTML = `
        ${renderIconHtml(entry.def.iconId, 'md-slot-sprite')}
        ${lockBadge}
        ${equipBadge}
        ${enhanceBadge}
        ${upgradeBadge}
        ${qtyBadge}
      `;

      slotBtn.addEventListener('click', () => {
        this.selectedUid = entry.uid;
        this.dropConfirmArmed = false;
        this.clearJunkArmed = false;
        this.setToast('', false);
        this.render();
      });
      this.gridEl.appendChild(slotBtn);
    }

    const minActiveSlots = isUnfilteredAll
      ? maxSlots
      : Math.max(15, Math.ceil(entries.length / 5) * 5);
    const emptyCount = Math.max(0, minActiveSlots - entries.length);
    for (let i = 0; i < emptyCount; i++) {
      const slotAbsoluteIdx = entries.length + i;
      const isFresh =
        isUnfilteredAll &&
        this.newlyUnlockedFromIdx >= 0 &&
        slotAbsoluteIdx >= this.newlyUnlockedFromIdx &&
        slotAbsoluteIdx < this.newlyUnlockedFromIdx + INVENTORY_EXPAND_STEP;
      const empty = document.createElement('div');
      empty.className = isFresh ? 'md-slot is-empty is-newly-unlocked' : 'md-slot is-empty';
      empty.setAttribute('aria-hidden', 'true');
      this.gridEl.appendChild(empty);
    }

      if (isUnfilteredAll && nextExpandCost !== null) {
        const remainingLocked = Math.min(LOCKED_EXPANSION_SLOTS, Math.max(0, this.progression.getMaxSlots() < 80 ? LOCKED_EXPANSION_SLOTS : 0));
        for (let i = 0; i < remainingLocked; i++) {
          const exp = document.createElement('button');
          exp.type = 'button';
          exp.className = 'md-slot is-expansion';
          exp.title = `Unlock +${INVENTORY_EXPAND_STEP} Slots for ${nextExpandCost.toLocaleString()}G`;
          exp.innerHTML = `<span class="md-exp-lock">🔒</span>`;
          exp.addEventListener('click', () => this.handleExpandBagClick());
          this.gridEl.appendChild(exp);
        }
      }
    }

    // 4. Bottom Footer Strip (Gold + Stats + Clear Junk + Reset Save)
    this.goldValEl.textContent = `${this.progression.gold}`;
    this.statsStripEl.innerHTML = `
      <span class="md-stat-chip chip-hp"><b>HP</b> ${Math.ceil(ch.hp)}/${ch.maxHp}</span>
      <span class="md-stat-chip chip-mp"><b>MP</b> ${Math.floor(ch.mp)}/${ch.maxMp}</span>
      <span class="md-stat-chip chip-atk"><b>ATK</b> ${ch.atk}</span>
      <span class="md-stat-chip chip-def"><b>DEF</b> ${ch.def}</span>
    `;

    const junkCount = this.progression.getJunkCount();
    this.clearJunkBtn.disabled = junkCount === 0;
    this.clearJunkBtn.classList.toggle('is-armed', this.clearJunkArmed);
    this.clearJunkBtn.textContent = this.clearJunkArmed
      ? `Confirm (${junkCount})?`
      : junkCount > 0
        ? `Clear Junk (${junkCount})`
        : 'Clear Junk';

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

  private handleExpandBagClick(): void {
    this.resetTransientConfirms();
    const res = this.callbacks.onExpandBag
      ? this.callbacks.onExpandBag()
      : this.progression.expandInventory();

    if (res.ok) {
      this.newlyUnlockedFromIdx = res.previousMax;
      if (this.newlyUnlockedTimer !== null) {
        window.clearTimeout(this.newlyUnlockedTimer);
      }
      this.newlyUnlockedTimer = window.setTimeout(() => {
        this.newlyUnlockedFromIdx = -1;
        this.newlyUnlockedTimer = null;
      }, 1300);
      this.setToast(res.message, false);
      this.render();
      // Gently scroll bag grid to reveal the newly unlocked golden slots
      const scrollEl = this.gridEl.parentElement;
      if (scrollEl) {
        scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: 'smooth' });
      }
    } else {
      this.setToast(res.message, true);
      this.render();
    }
  }

  private renderInspector(entry: DisplayItemEntry | null): void {
    const ch = this.progression.character;
    if (!entry || !ch) {
      this.inspectorEl.innerHTML = `
        <div class="md-inspector-empty">
          <div class="md-empty-crest">❖</div>
          <p class="md-empty-prompt">Select an item to inspect</p>
          <span class="md-empty-hint">Click or tap any slot in your bag to view stats, compare gear, lock items, or use potions.</span>
        </div>
      `;
      return;
    }

    const { def } = entry;
    const rarityLabel = RARITY_LABELS[def.rarity];
    const typeLabel =
      def.category === 'equipment'
        ? def.slot
          ? EQUIP_SLOT_LABELS[def.slot]
          : 'Equipment'
        : def.category === 'consumable'
          ? 'Consumable'
          : def.category === 'material'
            ? 'Material'
            : 'Key Item';

    const jobReq = getItemJobRequirement(def);
    const canEquip = def.category === 'equipment' ? canClassEquipItem(def, ch.role) : true;
    const wrongRole = def.category === 'equipment' && !canEquip;

    const jobBadgeHtml =
      def.category === 'equipment'
        ? `<span class="md-job-badge ${wrongRole ? 'is-incompatible' : 'is-compatible'}">Class: ${JOB_LABELS[jobReq]}</span>`
        : '';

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
      const effStats = getEffectiveItemStats(def, entry.enhanceLevel);
      const equippedId = ch.equipment[def.slot];
      const equippedDef = equippedId ? getItemDef(equippedId) : null;
      const eqStats = equippedDef
        ? getEffectiveItemStats(equippedDef, ch.equipmentEnhance[def.slot] ?? 0)
        : {};
      const rows: string[] = [];

      if (entry.isEquipped) {
        rows.push(`<div class="md-equipped-pill">✦ CURRENTLY EQUIPPED</div>`);
      }

      for (const sm of STAT_META) {
        const itemVal = effStats[sm.key] ?? 0;
        const eqVal = !entry.isEquipped ? eqStats[sm.key] ?? 0 : 0;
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

      if (wrongRole) {
        rows.push(
          `<div class="md-role-warn">Cannot equip — requires ${JOB_LABELS[jobReq]} class</div>`,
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

    const showLockBtn = def.category === 'equipment' || def.rarity !== 'common';
    const lockBtnHtml = showLockBtn
      ? `<button class="md-lock-toggle ${entry.locked ? 'is-locked' : ''}" id="md-lock-btn" type="button" title="${
          entry.locked
            ? 'Protected from Drop, Sell & Trade (Click to unlock)'
            : 'Lock item — Protected from Drop, Sell & Trade'
        }">${entry.locked ? '🔒 Locked' : '🔓 Unlock'}</button>`
      : '';

    let primaryBtnHtml = '';
    if (def.category === 'consumable') {
      primaryBtnHtml = `<button class="md-scroll-btn btn-primary" id="md-btn-primary" type="button">Use</button>`;
    } else if (def.category === 'equipment') {
      if (entry.isEquipped) {
        primaryBtnHtml = `<button class="md-scroll-btn btn-primary" id="md-btn-primary" type="button">Unequip</button>`;
      } else {
        primaryBtnHtml = `<button class="md-scroll-btn btn-primary" id="md-btn-primary" type="button" ${
          wrongRole ? `disabled title="Requires ${JOB_LABELS[jobReq]}"` : ''
        }>Equip</button>`;
      }
    }

    const canDrop = this.progression.canDropItem({
      locked: entry.locked,
      isEquipped: entry.isEquipped,
    });
    const dropBlockedReason = !canDrop
      ? entry.locked
        ? 'Locked — cannot be dropped, sold, or traded'
        : 'Unequip first'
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

    const dropHintHtml = dropBlockedReason ? `<div class="md-drop-hint">${dropBlockedReason}</div>` : '';

    this.inspectorEl.innerHTML = `
      <div class="md-preview-stage rarity-${def.rarity} ${entry.enhanceLevel >= 7 ? 'is-high-enhance' : ''}">
        <div class="md-preview-backlight"></div>
        ${renderIconHtml(def.iconId, 'md-preview-sprite')}
        ${entry.enhanceLevel > 0 ? `<span class="md-badge-enhance preview-enhance">+${entry.enhanceLevel}</span>` : ''}
        ${entry.quantity > 1 ? `<span class="md-preview-qty">x${entry.quantity}</span>` : ''}
        ${lockBtnHtml}
      </div>

      <div class="md-item-heading">
        <h3 class="md-item-name rarity-text-${def.rarity}">${formatEnhancedName(def.name, entry.enhanceLevel)}</h3>
        <div class="md-item-badges-row">
          <span class="md-rarity-pill pill-${def.rarity}">${rarityLabel} ${typeLabel}</span>
          ${jobBadgeHtml}
        </div>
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

    this.inspectorEl.querySelector('#md-lock-btn')?.addEventListener('click', () => {
      const res = this.callbacks.onToggleLock(entry.uid, entry.equipSlot);
      this.dropConfirmArmed = false;
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.inspectorEl.querySelector('#md-btn-primary')?.addEventListener('click', () => {
      this.dropConfirmArmed = false;
      const res =
        entry.isEquipped && entry.equipSlot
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
