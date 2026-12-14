import {
  ALL_EQUIP_SLOTS,
  canClassEquipItem,
  clampEnhanceLevel,
  EQUIP_SLOT_LABELS,
  formatEnhancedName,
  getEffectiveItemStats,
  getItemBuyPrice,
  getItemDef,
  getItemJobRequirement,
  getItemSellPrice,
  MERCHANT_STOCK_IDS,
  RARITY_LABELS,
  type EquipSlot,
  type ItemDefinition,
  type JobRequirement,
  type StatBonus,
} from '../systems/Items';
import {
  canSellItem,
  JOB_CURVES,
  type ActionResult,
  type ProgressionSystem,
  type SellActionResult,
} from '../systems/ProgressionSystem';
import { renderIconHtml } from './IconMapper';
import {
  createDefaultItemFilter,
  createDualFilterBar,
  isItemFilterActive,
  matchesItemFilter,
  SELL_TYPE_FILTER_OPTIONS,
  type ItemFilterState,
} from './ItemFilterBar';

export type ShopModeTab = 'buy' | 'sell';
type BuyCategoryFilter = 'all' | 'consumable' | 'equipment' | 'material';

export interface ShopModalCallbacks {
  onBuy: (itemId: string, quantity: number) => ActionResult;
  onSellSlot: (uid: string, amount: 'one' | 'all') => SellActionResult;
  onSellBatch: (uids: string[]) => SellActionResult;
  onSellAllJunk: () => SellActionResult;
  onClose: () => void;
}

interface SellEntry {
  uid: string;
  itemId: string;
  def: ItemDefinition;
  quantity: number;
  locked: boolean;
  isEquipped: boolean;
  equipSlot: EquipSlot | null;
  enhanceLevel: number;
}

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
 * Merchant Elara — Dark-Espresso & Ornate Gold Shop Modal.
 * - Buy tab: Master stock grid + Detail Inspector.
 * - Sell tab: Two-Panel Sell Flow (Your Bag ↔ NPC Sell Tray) using unique item instance UIDs
 *   with strict lock/equipped/key protection and zero sticky selection state.
 */
export class ShopModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private mode: ShopModeTab = 'buy';
  private buyFilter: BuyCategoryFilter = 'all';
  private myJobOnly = false;
  private selectedBuyId: string | null = 'health_potion';
  private sellTray: string[] = [];
  private sellFilter: ItemFilterState = createDefaultItemFilter();
  private toastText = '';
  private toastIsError = false;

  private readonly bodyEl: HTMLElement;
  private readonly goldValEl: HTMLElement;
  private readonly capacityEl: HTMLElement;
  private readonly buyTabBtn: HTMLButtonElement;
  private readonly sellTabBtn: HTMLButtonElement;
  private readonly filterBarEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly inspectorEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: ShopModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay md-inv-overlay hidden';
    this.root.id = 'shop-modal';
    this.root.innerHTML = `
      <div class="npc-modal-window shop-window" role="dialog" aria-modal="true" aria-label="Merchant Elara Shop">
        <button class="md-close-circle" id="shop-close-btn" type="button" title="Close Shop (Esc)" aria-label="Close">↩</button>

        <!-- HEADER: MERCHANT TITLE, BUY|SELL TABS, LIVE GOLD -->
        <header class="npc-modal-header">
          <div class="npc-header-left">
            <span class="npc-header-crest" aria-hidden="true">🪙</span>
            <div class="npc-header-titles">
              <h2 class="npc-modal-title">Merchant Elara</h2>
              <span class="npc-modal-sub">Sanctuary Provisions &amp; Armory</span>
            </div>
          </div>

          <div class="shop-mode-tabs" role="tablist" aria-label="Shop Mode">
            <button class="shop-mode-tab is-active" id="shop-tab-buy" type="button" role="tab" aria-selected="true">Buy</button>
            <button class="shop-mode-tab" id="shop-tab-sell" type="button" role="tab" aria-selected="false">Sell</button>
          </div>

          <div class="npc-header-gold">
            ${renderIconHtml('gold', 'md-footer-gold-icon')}
            <span class="md-footer-gold-val" id="shop-gold-val">0</span>
            <span class="md-footer-gold-unit">G</span>
          </div>
        </header>

        <!-- BODY: LEFT MASTER GRID / YOUR BAG | RIGHT INSPECTOR / NPC SELL TRAY -->
        <div class="npc-modal-body shop-body" id="shop-body">
          <section class="shop-grid-col">
            <div class="shop-toolbar" id="shop-filter-bar"></div>

            <div class="md-grid-scroll">
              <div class="md-slot-grid shop-slot-grid" id="shop-slot-grid"></div>
            </div>

            <footer class="md-grid-footer shop-footer">
              <span class="md-capacity-pill" id="shop-capacity-pill">Bag 0/40</span>
            </footer>
          </section>

          <aside class="md-inspector-col shop-inspector-col">
            <div class="md-inspector-body" id="shop-inspector-body"></div>
            <div class="md-inspector-toast" id="shop-toast"></div>
          </aside>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.bodyEl = this.root.querySelector('#shop-body')!;
    this.goldValEl = this.root.querySelector('#shop-gold-val')!;
    this.capacityEl = this.root.querySelector('#shop-capacity-pill')!;
    this.buyTabBtn = this.root.querySelector('#shop-tab-buy')!;
    this.sellTabBtn = this.root.querySelector('#shop-tab-sell')!;
    this.filterBarEl = this.root.querySelector('#shop-filter-bar')!;
    this.gridEl = this.root.querySelector('#shop-slot-grid')!;
    this.inspectorEl = this.root.querySelector('#shop-inspector-body')!;
    this.toastEl = this.root.querySelector('#shop-toast')!;

    this.root.querySelector('#shop-close-btn')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) {
        this.close();
        this.callbacks.onClose();
      }
    });

    this.buyTabBtn.addEventListener('click', () => {
      if (this.mode !== 'buy') {
        this.mode = 'buy';
        this.sellTray = [];
        this.sellFilter = createDefaultItemFilter();
        this.setToast('', false);
        this.render();
      }
    });

    this.sellTabBtn.addEventListener('click', () => {
      if (this.mode !== 'sell') {
        this.mode = 'sell';
        this.sellTray = [];
        this.sellFilter = createDefaultItemFilter();
        this.setToast('', false);
        this.render();
      }
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(initialTab: ShopModeTab = 'buy'): void {
    this.isOpen = true;
    this.mode = initialTab;
    this.sellTray = [];
    this.sellFilter = createDefaultItemFilter();
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.sellTray = [];
    this.sellFilter = createDefaultItemFilter();
    this.root.classList.add('hidden');
  }

  private setToast(text: string, isError: boolean): void {
    this.toastText = text;
    this.toastIsError = isError;
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('is-error', isError);
    this.toastEl.classList.toggle('is-ok', !isError && text.length > 0);
  }

  private getBuyCatalog(): ItemDefinition[] {
    const ch = this.progression.character;
    const out: ItemDefinition[] = [];
    for (const id of MERCHANT_STOCK_IDS) {
      const def = getItemDef(id);
      if (!def) continue;
      if (this.buyFilter !== 'all' && def.category !== this.buyFilter) continue;
      if (this.myJobOnly && ch && def.category === 'equipment' && !canClassEquipItem(def, ch.role)) {
        continue;
      }
      out.push(def);
    }
    return out;
  }

  private getSellEntries(): SellEntry[] {
    const ch = this.progression.character;
    const entries: SellEntry[] = [];

    // Bag items first (sellable items prominent), followed by Equipped items (clearly marked E / protected)
    for (const slot of this.progression.inventory) {
      const def = getItemDef(slot.itemId);
      if (!def) continue;
      entries.push({
        uid: slot.uid,
        itemId: slot.itemId,
        def,
        quantity: slot.quantity,
        locked: Boolean(slot.locked),
        isEquipped: false,
        equipSlot: null,
        enhanceLevel: clampEnhanceLevel(slot.enhanceLevel),
      });
    }

    if (ch) {
      for (const eqSlot of ALL_EQUIP_SLOTS) {
        const itemId = ch.equipment[eqSlot];
        if (!itemId) continue;
        const def = getItemDef(itemId);
        if (!def) continue;
        entries.push({
          uid: `__equip_${eqSlot}__`,
          itemId,
          def,
          quantity: 1,
          locked: Boolean(ch.equipmentLocked[eqSlot]),
          isEquipped: true,
          equipSlot: eqSlot,
          enhanceLevel: clampEnhanceLevel(ch.equipmentEnhance[eqSlot]),
        });
      }
    }

    return entries;
  }

  render(): void {
    if (!this.isOpen) return;
    const ch = this.progression.character;
    if (!ch) return;

    this.goldValEl.textContent = `${this.progression.gold}`;
    this.capacityEl.textContent = `Bag ${this.progression.usedBagSlots}/${this.progression.bagCapacity}`;

    this.buyTabBtn.classList.toggle('is-active', this.mode === 'buy');
    this.buyTabBtn.setAttribute('aria-selected', this.mode === 'buy' ? 'true' : 'false');
    this.sellTabBtn.classList.toggle('is-active', this.mode === 'sell');
    this.sellTabBtn.setAttribute('aria-selected', this.mode === 'sell' ? 'true' : 'false');

    this.bodyEl.classList.toggle('is-sell-mode', this.mode === 'sell');
    this.inspectorEl.classList.toggle('is-sell-tray-panel', this.mode === 'sell');

    if (this.mode === 'buy') {
      this.renderBuyToolbar(ch.role);
      this.renderBuyGrid();
    } else {
      const entries = this.getSellEntries();
      this.pruneSellTray(entries);
      this.renderSellBagToolbar(entries);
      this.renderSellBagGrid(entries);
      this.renderSellTrayPanel(entries);
    }

    if (this.toastText) {
      this.toastEl.textContent = this.toastText;
      this.toastEl.classList.toggle('is-error', this.toastIsError);
      this.toastEl.classList.toggle('is-ok', !this.toastIsError);
    } else {
      this.toastEl.textContent = '';
      this.toastEl.classList.remove('is-error', 'is-ok');
    }
  }

  private renderBuyToolbar(role: keyof typeof JOB_CURVES): void {
    const filters: Array<{ id: BuyCategoryFilter; label: string }> = [
      { id: 'all', label: 'All Stock' },
      { id: 'consumable', label: 'Potions' },
      { id: 'equipment', label: 'Gear' },
      { id: 'material', label: 'Materials' },
    ];
    this.filterBarEl.innerHTML = '';

    for (const f of filters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-filter-chip ${this.buyFilter === f.id ? 'is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.buyFilter = f.id;
        this.render();
      });
      this.filterBarEl.appendChild(btn);
    }

    const myJobBtn = document.createElement('button');
    myJobBtn.type = 'button';
    myJobBtn.className = `md-myjob-btn shop-myjob-btn ${this.myJobOnly ? 'is-active' : ''}`;
    myJobBtn.textContent = `My Job (${JOB_CURVES[role].classLabel})`;
    myJobBtn.addEventListener('click', () => {
      this.myJobOnly = !this.myJobOnly;
      this.render();
    });
    this.filterBarEl.appendChild(myJobBtn);
  }

  private isEntrySellable(entry: SellEntry): boolean {
    return (
      entry.def.category !== 'key' &&
      canSellItem({ locked: entry.locked, isEquipped: entry.isEquipped })
    );
  }

  private pruneSellTray(entries: SellEntry[]): void {
    const valid = new Set<string>();
    for (const entry of entries) {
      if (this.isEntrySellable(entry)) valid.add(entry.uid);
    }
    const seen = new Set<string>();
    this.sellTray = this.sellTray.filter((uid) => {
      if (!valid.has(uid) || seen.has(uid)) return false;
      seen.add(uid);
      return true;
    });
  }

  private renderSellBagToolbar(entries: SellEntry[]): void {
    const stagedSet = new Set(this.sellTray);
    const unstagedEntries = entries.filter((e) => !stagedSet.has(e.uid));
    const filteredEntries = unstagedEntries.filter((e) =>
      matchesItemFilter(e.def, this.sellFilter),
    );
    const filterActive = isItemFilterActive(this.sellFilter);

    this.filterBarEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'shop-bag-toolbar-row';
    topRow.innerHTML = `
      <span class="shop-panel-heading">Your Bag</span>
      <span class="shop-panel-count" id="shop-bag-showing-count">Showing ${filteredEntries.length} / ${unstagedEntries.length}</span>
      <span class="shop-sell-hint">Tap → Sell Tray</span>
    `;
    this.filterBarEl.appendChild(topRow);

    const filterRow = document.createElement('div');
    filterRow.className = 'shop-bag-filter-row';

    const dualBar = createDualFilterBar({
      state: this.sellFilter,
      typeOptions: SELL_TYPE_FILTER_OPTIONS,
      idPrefix: 'shop-sell',
      onChange: (next) => {
        // Non-destructive: never clears items already staged in this.sellTray
        this.sellFilter = next;
        this.render();
      },
    });
    filterRow.appendChild(dualBar);

    if (filterActive) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'shop-filter-reset-btn';
      resetBtn.id = 'shop-sell-filter-reset';
      resetBtn.textContent = 'Reset';
      resetBtn.title = 'Reset Type and Rarity filters to All';
      resetBtn.addEventListener('click', () => {
        this.sellFilter = createDefaultItemFilter();
        this.render();
      });
      filterRow.appendChild(resetBtn);
    }

    this.filterBarEl.appendChild(filterRow);
  }

  private renderBuyGrid(): void {
    const stock = this.getBuyCatalog();
    if (!this.selectedBuyId || !stock.some((d) => d.id === this.selectedBuyId)) {
      this.selectedBuyId = stock[0]?.id ?? null;
    }

    this.gridEl.innerHTML = '';
    for (const def of stock) {
      const price = getItemBuyPrice(def);
      const canAfford = this.progression.gold >= price;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `md-slot is-filled shop-slot rarity-${def.rarity} ${
        def.id === this.selectedBuyId ? 'is-selected' : ''
      } ${!canAfford ? 'is-unaffordable' : ''}`;
      btn.dataset.itemId = def.id;
      btn.title = `${def.name} — ${price} G`;

      const upgradeBadge = this.progression.isUpgradeForCurrentHero(def.id, 0)
        ? `<span class="md-badge-upgrade" title="Stat Upgrade">▲</span>`
        : '';

      btn.innerHTML = `
        ${renderIconHtml(def.iconId, 'md-slot-sprite')}
        ${upgradeBadge}
        <span class="shop-slot-price">${price}G</span>
      `;
      btn.addEventListener('click', () => {
        this.selectedBuyId = def.id;
        this.setToast('', false);
        this.render();
      });
      this.gridEl.appendChild(btn);
    }

    const selected = stock.find((d) => d.id === this.selectedBuyId) ?? null;
    this.renderBuyInspector(selected);
  }

  private renderBuyInspector(def: ItemDefinition | null): void {
    const ch = this.progression.character;
    if (!def || !ch) {
      this.inspectorEl.innerHTML = `
        <div class="md-inspector-empty">
          <div class="md-empty-crest">🪙</div>
          <p class="md-empty-prompt">Select an item to purchase</p>
        </div>
      `;
      return;
    }

    const unitPrice = getItemBuyPrice(def);
    const bulkPrice = unitPrice * 5;
    const canBuy1 = this.progression.gold >= unitPrice && this.progression.canFitItem(def.id, 1);
    const canBuy5 = this.progression.gold >= bulkPrice && this.progression.canFitItem(def.id, 5);
    const ownedCount = this.progression.getItemCount(def.id);

    const buyDisabledReason = !this.progression.canFitItem(def.id, 1)
      ? 'Bag is full — sell or clear items first'
      : this.progression.gold < unitPrice
        ? `Need ${unitPrice - this.progression.gold} more Gold`
        : '';

    const typeLabel =
      def.category === 'equipment'
        ? def.slot
          ? EQUIP_SLOT_LABELS[def.slot]
          : 'Equipment'
        : def.category === 'consumable'
          ? 'Consumable'
          : 'Material';

    const jobReq = getItemJobRequirement(def);
    const wrongRole = def.category === 'equipment' && !canClassEquipItem(def, ch.role);
    const jobBadgeHtml =
      def.category === 'equipment'
        ? `<span class="md-job-badge ${wrongRole ? 'is-incompatible' : 'is-compatible'}">Class: ${JOB_LABELS[jobReq]}</span>`
        : `<span class="md-job-badge is-compatible">Owned: ${ownedCount}</span>`;

    const statsBlockHtml = this.buildItemStatsHtml(def, 0, false);

    this.inspectorEl.innerHTML = `
      <div class="md-preview-stage rarity-${def.rarity}">
        <div class="md-preview-backlight"></div>
        ${renderIconHtml(def.iconId, 'md-preview-sprite')}
      </div>

      <div class="md-item-heading">
        <h3 class="md-item-name rarity-text-${def.rarity}">${def.name}</h3>
        <div class="md-item-badges-row">
          <span class="md-rarity-pill pill-${def.rarity}">${RARITY_LABELS[def.rarity]} ${typeLabel}</span>
          ${jobBadgeHtml}
        </div>
      </div>

      <p class="md-item-desc">${def.description}</p>

      ${statsBlockHtml}

      <div class="shop-price-banner">
        <span class="shop-price-lbl">UNIT PRICE</span>
        <span class="shop-price-val">${renderIconHtml('gold', 'shop-inline-coin')} ${unitPrice} G</span>
      </div>

      <div class="md-actions-area">
        <div class="md-actions-row">
          <button class="md-scroll-btn btn-primary" id="shop-btn-buy-1" type="button" ${
            canBuy1 ? '' : 'disabled'
          }>Buy (${unitPrice}G)</button>
          <button class="md-scroll-btn btn-secondary-gold" id="shop-btn-buy-5" type="button" ${
            canBuy5 ? '' : 'disabled'
          }>Buy ×5 (${bulkPrice}G)</button>
        </div>
        ${buyDisabledReason ? `<div class="md-drop-hint">${buyDisabledReason}</div>` : ''}
      </div>
    `;

    this.inspectorEl.querySelector('#shop-btn-buy-1')?.addEventListener('click', () => {
      const res = this.callbacks.onBuy(def.id, 1);
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.inspectorEl.querySelector('#shop-btn-buy-5')?.addEventListener('click', () => {
      const res = this.callbacks.onBuy(def.id, 5);
      this.setToast(res.message, !res.ok);
      this.render();
    });
  }

  private renderSellBagGrid(entries: SellEntry[]): void {
    const stagedSet = new Set(this.sellTray);
    // Hide items currently staged in the NPC Sell Tray, then apply combined Type + Rarity AND filter
    const unstagedEntries = entries.filter((entry) => !stagedSet.has(entry.uid));
    const visibleBagEntries = unstagedEntries.filter((entry) =>
      matchesItemFilter(entry.def, this.sellFilter),
    );

    this.gridEl.innerHTML = '';

    if (visibleBagEntries.length === 0 && unstagedEntries.length > 0 && isItemFilterActive(this.sellFilter)) {
      const emptyState = document.createElement('div');
      emptyState.className = 'item-filter-empty-state';
      emptyState.innerHTML = `
        <span class="item-filter-empty-title">No items match this filter</span>
        <button class="shop-filter-reset-btn" type="button" id="shop-empty-reset-btn">Show All Items</button>
      `;
      emptyState.querySelector('#shop-empty-reset-btn')?.addEventListener('click', () => {
        this.sellFilter = createDefaultItemFilter();
        this.render();
      });
      this.gridEl.appendChild(emptyState);
      return;
    }

    for (const entry of visibleBagEntries) {
      const sellVal = getItemSellPrice(entry.def, entry.enhanceLevel);
      const totalVal = sellVal * entry.quantity;
      const sellable = this.isEntrySellable(entry);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `md-slot is-filled shop-slot rarity-${entry.def.rarity} ${
        entry.isEquipped ? 'is-equipped' : ''
      } ${entry.enhanceLevel >= 7 ? 'is-high-enhance' : ''} ${
        !sellable ? 'is-protected' : 'is-stageable'
      }`;
      btn.dataset.uid = entry.uid;
      btn.dataset.itemId = entry.itemId;
      btn.title = sellable
        ? `Tap to stage ${formatEnhancedName(entry.def.name, entry.enhanceLevel)} (+${totalVal} G)`
        : entry.locked
          ? `${formatEnhancedName(entry.def.name, entry.enhanceLevel)} — Locked`
          : entry.isEquipped
            ? `${formatEnhancedName(entry.def.name, entry.enhanceLevel)} — Equipped`
            : `${entry.def.name} — Quest/Key Item`;

      const lockBadge = entry.locked ? `<span class="md-badge-lock" aria-label="Locked">🔒</span>` : '';
      const equipBadge = entry.isEquipped ? `<span class="md-badge-eq" aria-label="Equipped">E</span>` : '';
      const enhBadge =
        entry.enhanceLevel > 0 ? `<span class="md-badge-enhance">+${entry.enhanceLevel}</span>` : '';
      const qtyBadge =
        entry.def.stackable || entry.quantity > 1
          ? `<span class="md-badge-qty">x${entry.quantity}</span>`
          : '';

      btn.innerHTML = `
        ${renderIconHtml(entry.def.iconId, 'md-slot-sprite')}
        ${lockBadge}
        ${equipBadge}
        ${enhBadge}
        ${qtyBadge}
        <span class="shop-slot-price">${totalVal}G</span>
      `;
      btn.addEventListener('click', () => {
        if (!sellable) {
          const reason = entry.locked
            ? 'Locked — unlock in Inventory before selling.'
            : entry.isEquipped
              ? 'Equipped — unequip before selling.'
              : 'Quest/Key items cannot be sold.';
          this.setToast(reason, true);
          return;
        }
        if (!this.sellTray.includes(entry.uid)) {
          this.sellTray.push(entry.uid);
        }
        this.setToast('', false);
        this.render();
      });
      this.gridEl.appendChild(btn);
    }

    const minEmpty = Math.max(0, 15 - visibleBagEntries.length);
    for (let i = 0; i < minEmpty; i++) {
      const empty = document.createElement('div');
      empty.className = 'md-slot is-empty';
      empty.setAttribute('aria-hidden', 'true');
      this.gridEl.appendChild(empty);
    }
  }

  private renderSellTrayPanel(entries: SellEntry[]): void {
    const entryByUid = new Map<string, SellEntry>();
    for (const entry of entries) {
      entryByUid.set(entry.uid, entry);
    }

    const stagedEntries: SellEntry[] = [];
    for (const uid of this.sellTray) {
      const entry = entryByUid.get(uid);
      if (entry && this.isEntrySellable(entry)) {
        stagedEntries.push(entry);
      }
    }

    const stagedSet = new Set(this.sellTray);
    const filterActive = isItemFilterActive(this.sellFilter);
    const filteredSellable = entries.filter(
      (e) =>
        this.isEntrySellable(e) &&
        !stagedSet.has(e.uid) &&
        matchesItemFilter(e.def, this.sellFilter),
    );
    const unstagedCommon = entries.filter(
      (e) => this.isEntrySellable(e) && e.def.rarity === 'common' && !stagedSet.has(e.uid),
    );
    const canAddFiltered = filterActive && filteredSellable.length > 0;

    let totalItems = 0;
    let totalGold = 0;
    for (const entry of stagedEntries) {
      totalItems += entry.quantity;
      totalGold += getItemSellPrice(entry.def, entry.enhanceLevel) * entry.quantity;
    }

    const hasItems = stagedEntries.length > 0;

    this.inspectorEl.innerHTML = `
      <div class="shop-tray-header">
        <div class="shop-tray-title-group">
          <h3 class="shop-tray-title">NPC Sell Tray</h3>
          <span class="shop-tray-sub">Sell to Merchant · Tap item to return</span>
        </div>
        <div class="shop-sell-toolbar-actions">
          <button class="shop-quick-sel-btn is-filtered" id="shop-tray-add-filtered" type="button" ${
            canAddFiltered ? '' : 'disabled'
          } title="${
            filterActive
              ? 'Move all sellable items matching the active Type & Rarity filters into the Sell Tray'
              : 'Choose a Type or Rarity filter first to safely use Add Filtered'
          }">Add Filtered${canAddFiltered ? ` (${filteredSellable.length})` : ''}</button>
          <button class="shop-quick-sel-btn" id="shop-tray-add-common" type="button" ${
            unstagedCommon.length === 0 ? 'disabled' : ''
          } title="Move all unequipped, unlocked Common items into the Sell Tray">Add Common${
            unstagedCommon.length > 0 ? ` (${unstagedCommon.length})` : ''
          }</button>
          <button class="shop-quick-sel-btn is-clear" id="shop-tray-clear" type="button" ${
            !hasItems ? 'disabled' : ''
          } title="Return all staged items back to Your Bag">Clear</button>
        </div>
      </div>

      <div class="shop-tray-list" id="shop-tray-list"></div>

      <div class="shop-tray-footer">
        <div class="shop-tray-summary" id="shop-tray-summary">
          Items: <b>${totalItems}</b> · Total: <b class="shop-tray-gold">+${totalGold} G</b>
        </div>
        <button class="shop-sell-selected-btn shop-tray-sell-btn ${
          hasItems ? 'has-selection' : ''
        }" id="shop-tray-sell-btn" type="button" ${hasItems ? '' : 'disabled'}>
          Sell (+${totalGold} G)
        </button>
      </div>
    `;

    const listEl = this.inspectorEl.querySelector<HTMLElement>('#shop-tray-list')!;
    if (!hasItems) {
      listEl.innerHTML = `
        <div class="shop-tray-empty">
          <div class="shop-tray-empty-icon">🪙</div>
          <p class="shop-tray-empty-title">Sell Tray is empty</p>
          <span class="shop-tray-empty-hint">Tap items in <b>Your Bag</b> or click <b>Add Common</b> to stage items for sale.</span>
        </div>
      `;
    } else {
      for (const entry of stagedEntries) {
        const unitSell = getItemSellPrice(entry.def, entry.enhanceLevel);
        const rowTotal = unitSell * entry.quantity;
        const displayName = formatEnhancedName(entry.def.name, entry.enhanceLevel);

        const row = document.createElement('button');
        row.type = 'button';
        row.className = `shop-tray-item rarity-${entry.def.rarity}`;
        row.dataset.uid = entry.uid;
        row.title = `Tap to return ${displayName} to Your Bag`;
        row.innerHTML = `
          <span class="shop-tray-item-icon rarity-${entry.def.rarity}">
            ${renderIconHtml(entry.def.iconId, 'shop-tray-sprite')}
            ${entry.enhanceLevel > 0 ? `<span class="md-badge-enhance">+${entry.enhanceLevel}</span>` : ''}
          </span>
          <span class="shop-tray-item-info">
            <span class="shop-tray-item-name rarity-text-${entry.def.rarity}">${displayName}${
              entry.quantity > 1 ? ` <span class="shop-tray-item-qty">×${entry.quantity}</span>` : ''
            }</span>
            <span class="shop-tray-item-meta">${RARITY_LABELS[entry.def.rarity]} · ${
              entry.quantity > 1 ? `${unitSell}G ea` : 'Tap to return'
            }</span>
          </span>
          <span class="shop-tray-item-right">
            <span class="shop-tray-item-price">+${rowTotal} G</span>
            <span class="shop-tray-item-undo" aria-hidden="true">↩</span>
          </span>
        `;
        row.addEventListener('click', () => {
          this.sellTray = this.sellTray.filter((uid) => uid !== entry.uid);
          this.setToast('', false);
          this.render();
        });
        listEl.appendChild(row);
      }
    }

    this.inspectorEl.querySelector('#shop-tray-add-filtered')?.addEventListener('click', () => {
      if (!canAddFiltered) return;
      for (const entry of filteredSellable) {
        if (!this.sellTray.includes(entry.uid)) {
          this.sellTray.push(entry.uid);
        }
      }
      this.setToast('', false);
      this.render();
    });

    this.inspectorEl.querySelector('#shop-tray-add-common')?.addEventListener('click', () => {
      for (const entry of unstagedCommon) {
        if (!this.sellTray.includes(entry.uid)) {
          this.sellTray.push(entry.uid);
        }
      }
      this.setToast('', false);
      this.render();
    });

    this.inspectorEl.querySelector('#shop-tray-clear')?.addEventListener('click', () => {
      this.sellTray = [];
      this.setToast('', false);
      this.render();
    });

    this.inspectorEl.querySelector('#shop-tray-sell-btn')?.addEventListener('click', () => {
      if (this.sellTray.length === 0) return;
      const uidsToSell = [...this.sellTray];
      const res = this.callbacks.onSellBatch(uidsToSell);
      // Unconditionally clear tray & any stale state after commit
      this.sellTray = [];
      this.setToast(res.message, !res.ok);
      this.render();
    });
  }

  private buildItemStatsHtml(def: ItemDefinition, enhanceLevel: number, isEquipped: boolean): string {
    const ch = this.progression.character;
    if (!ch) return '';

    if (def.category === 'consumable') {
      const lines: string[] = [];
      if (def.healHp) {
        const pct = def.healHpPct ? ` (${Math.round(def.healHpPct * 100)}% HP)` : '';
        lines.push(`<div class="md-effect-line effect-heal">✦ Restores ${def.healHp} HP${pct}</div>`);
      }
      if (def.healMp) {
        const pct = def.healMpPct ? ` (${Math.round(def.healMpPct * 100)}% MP)` : '';
        lines.push(`<div class="md-effect-line effect-mana">✦ Restores ${def.healMp} MP${pct}</div>`);
      }
      return `<div class="md-stats-box">${lines.join('')}</div>`;
    }

    if (def.category === 'equipment' && def.slot) {
      const eff = getEffectiveItemStats(def, enhanceLevel);
      const eqId = ch.equipment[def.slot];
      const eqDef = eqId ? getItemDef(eqId) : null;
      const eqEff = eqDef ? getEffectiveItemStats(eqDef, ch.equipmentEnhance[def.slot] ?? 0) : {};
      const rows: string[] = [];

      if (isEquipped) {
        rows.push(`<div class="md-equipped-pill">✦ CURRENTLY EQUIPPED</div>`);
      }

      for (const sm of STAT_META) {
        const itemVal = eff[sm.key] ?? 0;
        const eqVal = !isEquipped ? eqEff[sm.key] ?? 0 : 0;
        if (itemVal === 0 && eqVal === 0) continue;

        let deltaHtml = '';
        if (!isEquipped) {
          const delta = itemVal - eqVal;
          if (delta > 0) deltaHtml = `<span class="md-delta delta-up">(+${delta} ▲)</span>`;
          else if (delta < 0) deltaHtml = `<span class="md-delta delta-down">(${delta} ▼)</span>`;
          else deltaHtml = `<span class="md-delta delta-even">(=)</span>`;
        }
        rows.push(`
          <div class="md-stat-compare-row">
            <span class="md-stat-name">${sm.label}</span>
            <span class="md-stat-val">${itemVal > 0 ? `+${itemVal}` : '0'} ${deltaHtml}</span>
          </div>
        `);
      }

      if (!canClassEquipItem(def, ch.role)) {
        const req = getItemJobRequirement(def);
        rows.push(`<div class="md-role-warn">Requires ${JOB_LABELS[req]} class to equip</div>`);
      }
      return `<div class="md-stats-box">${rows.join('')}</div>`;
    }

    return `
      <div class="md-stats-box">
        <div class="md-effect-line effect-lore">✦ ${
          def.category === 'key' ? 'Sanctuary Key Item' : 'Blacksmith Forging Material'
        }</div>
      </div>
    `;
  }
}
