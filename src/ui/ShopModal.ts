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
 * Merchant Elara — Dark-Espresso & Ornate Gold Master–Detail Shop Modal.
 * Supports Buy (consumables, materials, and 6-job Common/Uncommon/Rare gear) and
 * Sell (strict `canSellItem` lock protection + 2-step Sell All Junk).
 */
export class ShopModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private mode: ShopModeTab = 'buy';
  private buyFilter: BuyCategoryFilter = 'all';
  private myJobOnly = false;
  private selectedBuyId: string | null = 'health_potion';
  private selectedSellUid: string | null = null;
  private readonly selectedSellUids = new Set<string>();
  private toastText = '';
  private toastIsError = false;

  private readonly goldValEl: HTMLElement;
  private readonly capacityEl: HTMLElement;
  private readonly buyTabBtn: HTMLButtonElement;
  private readonly sellTabBtn: HTMLButtonElement;
  private readonly filterBarEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly batchBarEl: HTMLElement;
  private readonly batchSummaryEl: HTMLElement;
  private readonly sellSelectedBtn: HTMLButtonElement;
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

        <!-- BODY: LEFT MASTER GRID | RIGHT DETAIL INSPECTOR -->
        <div class="npc-modal-body shop-body">
          <section class="shop-grid-col">
            <div class="shop-toolbar" id="shop-filter-bar"></div>

            <div class="md-grid-scroll">
              <div class="md-slot-grid shop-slot-grid" id="shop-slot-grid"></div>
            </div>

            <footer class="md-grid-footer shop-footer">
              <span class="md-capacity-pill" id="shop-capacity-pill">Bag 0/40</span>
              <div class="shop-batch-bar hidden" id="shop-batch-bar">
                <span class="shop-batch-summary" id="shop-batch-summary">Selected: 0 items · Total: +0G</span>
                <button class="shop-sell-selected-btn" id="shop-sell-selected-btn" type="button" disabled>Sell Selected (+0G)</button>
              </div>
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

    this.goldValEl = this.root.querySelector('#shop-gold-val')!;
    this.capacityEl = this.root.querySelector('#shop-capacity-pill')!;
    this.buyTabBtn = this.root.querySelector('#shop-tab-buy')!;
    this.sellTabBtn = this.root.querySelector('#shop-tab-sell')!;
    this.filterBarEl = this.root.querySelector('#shop-filter-bar')!;
    this.gridEl = this.root.querySelector('#shop-slot-grid')!;
    this.batchBarEl = this.root.querySelector('#shop-batch-bar')!;
    this.batchSummaryEl = this.root.querySelector('#shop-batch-summary')!;
    this.sellSelectedBtn = this.root.querySelector('#shop-sell-selected-btn')!;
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
        this.selectedSellUids.clear();
        this.setToast('', false);
        this.render();
      }
    });

    this.sellTabBtn.addEventListener('click', () => {
      if (this.mode !== 'sell') {
        this.mode = 'sell';
        this.selectedSellUids.clear();
        this.setToast('', false);
        this.render();
      }
    });

    this.sellSelectedBtn.addEventListener('click', () => {
      if (this.selectedSellUids.size === 0) return;
      const uids = [...this.selectedSellUids];
      const res = this.callbacks.onSellBatch(uids);
      if (res.ok) {
        this.selectedSellUids.clear();
      }
      this.setToast(res.message, !res.ok);
      this.render();
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(initialTab: ShopModeTab = 'buy'): void {
    this.isOpen = true;
    this.mode = initialTab;
    this.selectedSellUids.clear();
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.selectedSellUids.clear();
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

    if (this.mode === 'buy') {
      this.batchBarEl.classList.add('hidden');
      this.renderBuyToolbar(ch.role);
      this.renderBuyGrid();
    } else {
      this.batchBarEl.classList.remove('hidden');
      const entries = this.getSellEntries();
      this.pruneSelectedSellUids(entries);
      this.renderSellToolbar(entries);
      this.renderSellGrid(entries);
      this.renderBatchFooter(entries);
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

  private pruneSelectedSellUids(entries: SellEntry[]): void {
    const valid = new Set<string>();
    for (const entry of entries) {
      if (this.isEntrySellable(entry)) valid.add(entry.uid);
    }
    for (const uid of this.selectedSellUids) {
      if (!valid.has(uid)) this.selectedSellUids.delete(uid);
    }
  }

  private renderSellToolbar(entries: SellEntry[]): void {
    const commonSellable = entries.filter(
      (e) => this.isEntrySellable(e) && e.def.rarity === 'common',
    );
    const hasSelection = this.selectedSellUids.size > 0;

    this.filterBarEl.innerHTML = `
      <span class="shop-sell-hint">Tap items to select · <b>🔒</b> &amp; <b>E</b> protected</span>
      <div class="shop-sell-toolbar-actions">
        <button class="shop-quick-sel-btn" id="shop-select-common-btn" type="button" ${
          commonSellable.length === 0 ? 'disabled' : ''
        } title="Select all unequipped, unlocked Common items">Select Common${
          commonSellable.length > 0 ? ` (${commonSellable.length})` : ''
        }</button>
        <button class="shop-quick-sel-btn is-clear" id="shop-clear-sel-btn" type="button" ${
          !hasSelection ? 'disabled' : ''
        } title="Clear all selected items">Clear</button>
      </div>
    `;

    this.filterBarEl.querySelector('#shop-select-common-btn')?.addEventListener('click', () => {
      for (const entry of commonSellable) {
        this.selectedSellUids.add(entry.uid);
      }
      if (commonSellable.length > 0 && !this.selectedSellUid) {
        this.selectedSellUid = commonSellable[0].uid;
      }
      this.setToast('', false);
      this.render();
    });

    this.filterBarEl.querySelector('#shop-clear-sel-btn')?.addEventListener('click', () => {
      this.selectedSellUids.clear();
      this.setToast('', false);
      this.render();
    });
  }

  private renderBatchFooter(entries: SellEntry[]): void {
    let selectedItems = 0;
    let totalGold = 0;
    for (const entry of entries) {
      if (!this.selectedSellUids.has(entry.uid)) continue;
      if (!this.isEntrySellable(entry)) continue;
      selectedItems += entry.quantity;
      totalGold += getItemSellPrice(entry.def, entry.enhanceLevel) * entry.quantity;
    }

    const hasSel = this.selectedSellUids.size > 0 && selectedItems > 0;
    this.batchSummaryEl.textContent = `Selected: ${selectedItems} item${
      selectedItems === 1 ? '' : 's'
    } · Total: +${totalGold}G`;
    this.sellSelectedBtn.disabled = !hasSel;
    this.sellSelectedBtn.classList.toggle('has-selection', hasSel);
    this.sellSelectedBtn.textContent = hasSel
      ? `Sell Selected (+${totalGold}G)`
      : 'Sell Selected (+0G)';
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

  private renderSellGrid(entries: SellEntry[]): void {
    if (this.selectedSellUid && !entries.some((e) => e.uid === this.selectedSellUid)) {
      this.selectedSellUid = entries[0]?.uid ?? null;
    } else if (!this.selectedSellUid && entries.length > 0) {
      this.selectedSellUid = entries[0].uid;
    }

    this.gridEl.innerHTML = '';

    for (const entry of entries) {
      const sellVal = getItemSellPrice(entry.def, entry.enhanceLevel);
      const sellable = this.isEntrySellable(entry);
      const isBatchSelected = sellable && this.selectedSellUids.has(entry.uid);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `md-slot is-filled shop-slot rarity-${entry.def.rarity} ${
        entry.uid === this.selectedSellUid ? 'is-selected' : ''
      } ${isBatchSelected ? 'is-batch-selected' : ''} ${
        entry.isEquipped ? 'is-equipped' : ''
      } ${entry.enhanceLevel >= 7 ? 'is-high-enhance' : ''} ${
        !sellable ? 'is-protected' : ''
      }`;
      btn.dataset.uid = entry.uid;
      btn.dataset.itemId = entry.itemId;
      btn.title = `${formatEnhancedName(entry.def.name, entry.enhanceLevel)} — Sell: ${sellVal} G`;

      const lockBadge = entry.locked ? `<span class="md-badge-lock" aria-label="Locked">🔒</span>` : '';
      const equipBadge = entry.isEquipped ? `<span class="md-badge-eq" aria-label="Equipped">E</span>` : '';
      const checkBadge = isBatchSelected
        ? `<span class="shop-check-badge" aria-label="Selected for batch sell">✓</span>`
        : '';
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
        ${checkBadge}
        ${enhBadge}
        ${qtyBadge}
        <span class="shop-slot-price">${sellVal}G</span>
      `;
      btn.addEventListener('click', () => {
        this.selectedSellUid = entry.uid;
        if (sellable) {
          if (this.selectedSellUids.has(entry.uid)) {
            this.selectedSellUids.delete(entry.uid);
          } else {
            this.selectedSellUids.add(entry.uid);
          }
        }
        this.setToast('', false);
        this.render();
      });
      this.gridEl.appendChild(btn);
    }

    const minEmpty = Math.max(0, 15 - entries.length);
    for (let i = 0; i < minEmpty; i++) {
      const empty = document.createElement('div');
      empty.className = 'md-slot is-empty';
      empty.setAttribute('aria-hidden', 'true');
      this.gridEl.appendChild(empty);
    }

    const selected = entries.find((e) => e.uid === this.selectedSellUid) ?? null;
    this.renderSellInspector(selected);
  }

  private renderSellInspector(entry: SellEntry | null): void {
    if (!entry) {
      this.inspectorEl.innerHTML = `
        <div class="md-inspector-empty">
          <div class="md-empty-crest">🪙</div>
          <p class="md-empty-prompt">Your bag is empty</p>
          <span class="md-empty-hint">Defeat Goblins and the Orc Boss to gather loot to sell for Gold!</span>
        </div>
      `;
      return;
    }

    const { def, enhanceLevel } = entry;
    const unitSell = getItemSellPrice(def, enhanceLevel);
    const totalSell = unitSell * entry.quantity;
    const sellable = this.isEntrySellable(entry);

    const protectedMsg = entry.locked
      ? 'Locked — protected from selling'
      : entry.isEquipped
        ? 'Equipped — unequip first before selling'
        : def.category === 'key'
          ? 'Quest/Key item — cannot be sold'
          : '';

    const displayName = formatEnhancedName(def.name, enhanceLevel);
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

    const statsBlockHtml = this.buildItemStatsHtml(def, enhanceLevel, entry.isEquipped);

    this.inspectorEl.innerHTML = `
      <div class="md-preview-stage rarity-${def.rarity} ${enhanceLevel >= 7 ? 'is-high-enhance' : ''}">
        <div class="md-preview-backlight"></div>
        ${renderIconHtml(def.iconId, 'md-preview-sprite')}
        ${enhanceLevel > 0 ? `<span class="md-badge-enhance preview-enhance">+${enhanceLevel}</span>` : ''}
        ${entry.quantity > 1 ? `<span class="md-preview-qty">x${entry.quantity}</span>` : ''}
        ${entry.locked ? `<span class="md-lock-toggle is-locked">🔒 Locked</span>` : ''}
      </div>

      <div class="md-item-heading">
        <h3 class="md-item-name rarity-text-${def.rarity}">${displayName}</h3>
        <div class="md-item-badges-row">
          <span class="md-rarity-pill pill-${def.rarity}">${RARITY_LABELS[def.rarity]} ${typeLabel}</span>
          ${entry.isEquipped ? '<span class="md-job-badge is-compatible">Equipped</span>' : ''}
        </div>
      </div>

      <p class="md-item-desc">${def.description}</p>

      ${statsBlockHtml}

      <div class="shop-price-banner">
        <span class="shop-price-lbl">SELL VALUE</span>
        <span class="shop-price-val">${renderIconHtml('gold', 'shop-inline-coin')} ${unitSell} G${
          entry.quantity > 1 ? ` (All: ${totalSell} G)` : ''
        }</span>
      </div>

      <div class="md-actions-area">
        <div class="md-actions-row">
          <button class="md-scroll-btn btn-primary" id="shop-btn-sell-one" type="button" ${
            sellable ? '' : 'disabled'
          }>Sell${entry.quantity > 1 ? ' 1' : ''} (+${unitSell}G)</button>
          ${
            entry.quantity > 1
              ? `<button class="md-scroll-btn btn-secondary-gold" id="shop-btn-sell-all" type="button" ${
                  sellable ? '' : 'disabled'
                }>Sell All (+${totalSell}G)</button>`
              : ''
          }
        </div>
        ${protectedMsg ? `<div class="md-drop-hint is-lock-warn">${protectedMsg}</div>` : ''}
      </div>
    `;

    this.inspectorEl.querySelector('#shop-btn-sell-one')?.addEventListener('click', () => {
      const res = this.callbacks.onSellSlot(entry.uid, 'one');
      if (res.nextSelectUid === null) this.selectedSellUids.delete(entry.uid);
      if (res.nextSelectUid !== undefined) this.selectedSellUid = res.nextSelectUid;
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.inspectorEl.querySelector('#shop-btn-sell-all')?.addEventListener('click', () => {
      const res = this.callbacks.onSellSlot(entry.uid, 'all');
      if (res.ok) this.selectedSellUids.delete(entry.uid);
      if (res.nextSelectUid !== undefined) this.selectedSellUid = res.nextSelectUid;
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
