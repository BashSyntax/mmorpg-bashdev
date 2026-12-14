import { RARITY_LABELS, type ItemCategory, type ItemDefinition, type ItemRarity } from '../systems/Items';

export type ItemTypeFilter = 'all' | ItemCategory;
export type ItemRarityFilter = 'all' | ItemRarity;

export interface ItemFilterState {
  type: ItemTypeFilter;
  rarity: ItemRarityFilter;
}

export interface FilterOption<T extends string> {
  value: T;
  label: string;
}

export const ITEM_TYPE_FILTER_OPTIONS: ReadonlyArray<FilterOption<ItemTypeFilter>> = [
  { value: 'all', label: 'All Types' },
  { value: 'equipment', label: 'Equip' },
  { value: 'consumable', label: 'Consumable' },
  { value: 'material', label: 'Material' },
  { value: 'key', label: 'Key' },
];

export const SELL_TYPE_FILTER_OPTIONS: ReadonlyArray<FilterOption<ItemTypeFilter>> = [
  { value: 'all', label: 'All Types' },
  { value: 'equipment', label: 'Equip' },
  { value: 'consumable', label: 'Consumable' },
  { value: 'material', label: 'Material' },
];

export const ITEM_RARITY_FILTER_OPTIONS: ReadonlyArray<FilterOption<ItemRarityFilter>> = [
  { value: 'all', label: 'All Rarities' },
  { value: 'common', label: RARITY_LABELS.common },
  { value: 'uncommon', label: RARITY_LABELS.uncommon },
  { value: 'rare', label: RARITY_LABELS.rare },
  { value: 'epic', label: RARITY_LABELS.epic },
  { value: 'legend', label: RARITY_LABELS.legend },
];

export function createDefaultItemFilter(): ItemFilterState {
  return { type: 'all', rarity: 'all' };
}

/** Combined AND filtering across Item Type (category) and Rarity */
export function matchesItemFilter(
  def: Pick<ItemDefinition, 'category' | 'rarity'>,
  filter: ItemFilterState,
): boolean {
  if (filter.type !== 'all' && def.category !== filter.type) {
    return false;
  }
  if (filter.rarity !== 'all' && def.rarity !== filter.rarity) {
    return false;
  }
  return true;
}

export function isItemFilterActive(filter: ItemFilterState): boolean {
  return filter.type !== 'all' || filter.rarity !== 'all';
}

export interface DualFilterBarOptions {
  state: ItemFilterState;
  typeOptions?: ReadonlyArray<FilterOption<ItemTypeFilter>>;
  idPrefix: string;
  onChange: (next: ItemFilterState) => void;
}

/**
 * Builds a reusable, compact Type + Rarity dual filter bar (with rarity color dot & border accent)
 * shared by ShopModal ("Your Bag") and InventoryModal.
 */
export function createDualFilterBar(options: DualFilterBarOptions): HTMLDivElement {
  const {
    state,
    typeOptions = SELL_TYPE_FILTER_OPTIONS,
    idPrefix,
    onChange,
  } = options;

  const wrap = document.createElement('div');
  wrap.className = 'item-dual-filter-bar';
  wrap.setAttribute('aria-label', 'Item Type and Rarity Filters');

  // 1. Item Type select pill
  const typePill = document.createElement('label');
  typePill.className = `md-filter-pill item-filter-pill ${state.type !== 'all' ? 'is-active-filter' : ''}`;
  typePill.title = 'Filter by Item Type';

  const typeSelect = document.createElement('select');
  typeSelect.className = 'md-select';
  typeSelect.id = `${idPrefix}-type-select`;
  typeSelect.setAttribute('aria-label', 'Filter by Item Type');
  for (const opt of typeOptions) {
    const el = document.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    if (opt.value === state.type) el.selected = true;
    typeSelect.appendChild(el);
  }
  typeSelect.addEventListener('change', () => {
    onChange({ ...state, type: typeSelect.value as ItemTypeFilter });
  });
  typePill.appendChild(typeSelect);
  wrap.appendChild(typePill);

  // 2. Rarity select pill with live color dot & rarity border accent
  const rarityPill = document.createElement('label');
  rarityPill.className = `md-filter-pill item-filter-pill rarity-filter-${state.rarity} ${
    state.rarity !== 'all' ? 'is-active-filter' : ''
  }`;
  rarityPill.title = 'Filter by Rarity';

  const dot = document.createElement('span');
  dot.className = `md-rarity-dot dot-${state.rarity}`;
  rarityPill.appendChild(dot);

  const raritySelect = document.createElement('select');
  raritySelect.className = 'md-select';
  raritySelect.id = `${idPrefix}-rarity-select`;
  raritySelect.setAttribute('aria-label', 'Filter by Rarity');
  for (const opt of ITEM_RARITY_FILTER_OPTIONS) {
    const el = document.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    if (opt.value === state.rarity) el.selected = true;
    raritySelect.appendChild(el);
  }
  raritySelect.addEventListener('change', () => {
    onChange({ ...state, rarity: raritySelect.value as ItemRarityFilter });
  });
  rarityPill.appendChild(raritySelect);
  wrap.appendChild(rarityPill);

  return wrap;
}
