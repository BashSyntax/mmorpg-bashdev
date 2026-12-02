import {
  ALL_EQUIP_SLOTS,
  clampEnhanceLevel,
  EQUIP_SLOT_LABELS,
  formatEnhancedName,
  getEffectiveItemStats,
  getEnhanceRequirement,
  getItemDef,
  MAX_ENHANCE_LEVEL,
  RARITY_LABELS,
  type EquipSlot,
  type ItemDefinition,
  type StatBonus,
} from '../systems/Items';
import type { EnhanceAttemptResult, ProgressionSystem } from '../systems/ProgressionSystem';
import { renderIconHtml } from './IconMapper';

type GearFilter = 'all' | 'equipped' | 'weapon' | 'armor';

export interface BlacksmithModalCallbacks {
  onEnhance: (
    target: { kind: 'equipped'; slot: EquipSlot } | { kind: 'bag'; uid: string },
  ) => EnhanceAttemptResult;
  onOpen?: () => void;
  onClose: () => void;
}

interface EnhanceableItemEntry {
  key: string;
  target: { kind: 'equipped'; slot: EquipSlot } | { kind: 'bag'; uid: string };
  def: ItemDefinition;
  enhanceLevel: number;
  isEquipped: boolean;
  locked: boolean;
}

const STAT_META: ReadonlyArray<{ key: keyof StatBonus; label: string }> = [
  { key: 'atk', label: 'ATK' },
  { key: 'def', label: 'DEF' },
  { key: 'maxHp', label: 'HP' },
  { key: 'maxMp', label: 'MP' },
];

/**
 * Blacksmith Doran — Gear Enhancement (+1 to +10) Forging Modal.
 * Features filterable Equipped + Bag gear list, live +X -> +(X+1) stat diff preview,
 * Gold + Material requirements, color-coded Success Rate, golden forge flash/shake
 * animation, and player-friendly zero-destruction guarantee.
 */
export class BlacksmithModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private filter: GearFilter = 'all';
  private selectedKey: string | null = null;
  private isForging = false;
  private resultBanner: { text: string; variant: 'success' | 'fail' } | null = null;
  private forgeTimeoutId: number | null = null;

  private readonly goldValEl: HTMLElement;
  private readonly filterBarEl: HTMLElement;
  private readonly gearListEl: HTMLElement;
  private readonly anvilPanelEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: BlacksmithModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay md-inv-overlay hidden';
    this.root.id = 'blacksmith-modal';
    this.root.innerHTML = `
      <div class="npc-modal-window smith-window" role="dialog" aria-modal="true" aria-label="Blacksmith Doran Forge">
        <button class="md-close-circle" id="smith-close-btn" type="button" title="Close Forge (Esc)" aria-label="Close">↩</button>

        <header class="npc-modal-header">
          <div class="npc-header-left">
            <span class="npc-header-crest" aria-hidden="true">⚒️</span>
            <div class="npc-header-titles">
              <h2 class="npc-modal-title">Blacksmith Doran</h2>
              <span class="npc-modal-sub">Sanctuary Anvil · Gear Enhancement (+1 to +10)</span>
            </div>
          </div>

          <div class="npc-header-gold">
            ${renderIconHtml('gold', 'md-footer-gold-icon')}
            <span class="md-footer-gold-val" id="smith-gold-val">0</span>
            <span class="md-footer-gold-unit">G</span>
          </div>
        </header>

        <div class="npc-modal-body smith-body">
          <!-- LEFT COLUMN: FILTERABLE EQUIPMENT LIST (EQUIPPED AT TOP, THEN BAG) -->
          <section class="smith-list-col">
            <div class="shop-toolbar smith-toolbar" id="smith-filter-bar"></div>
            <div class="smith-gear-list" id="smith-gear-list"></div>
          </section>

          <!-- RIGHT COLUMN: FORGE ANVIL ENHANCEMENT PANEL -->
          <aside class="smith-anvil-col" id="smith-anvil-panel"></aside>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.goldValEl = this.root.querySelector('#smith-gold-val')!;
    this.filterBarEl = this.root.querySelector('#smith-filter-bar')!;
    this.gearListEl = this.root.querySelector('#smith-gear-list')!;
    this.anvilPanelEl = this.root.querySelector('#smith-anvil-panel')!;

    this.root.querySelector('#smith-close-btn')!.addEventListener('click', () => {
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

  open(): void {
    this.isOpen = true;
    this.isForging = false;
    this.resultBanner = null;
    this.root.classList.remove('hidden');
    this.callbacks.onOpen?.();
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.isForging = false;
    if (this.forgeTimeoutId !== null) {
      window.clearTimeout(this.forgeTimeoutId);
      this.forgeTimeoutId = null;
    }
    this.root.classList.add('hidden');
  }

  private collectGearEntries(): EnhanceableItemEntry[] {
    const ch = this.progression.character;
    const entries: EnhanceableItemEntry[] = [];

    if (ch) {
      for (const eqSlot of ALL_EQUIP_SLOTS) {
        const itemId = ch.equipment[eqSlot];
        if (!itemId) continue;
        const def = getItemDef(itemId);
        if (!def || def.category !== 'equipment') continue;
        if (!this.matchesFilter(def, true)) continue;
        entries.push({
          key: `eq:${eqSlot}`,
          target: { kind: 'equipped', slot: eqSlot },
          def,
          enhanceLevel: clampEnhanceLevel(ch.equipmentEnhance[eqSlot]),
          isEquipped: true,
          locked: Boolean(ch.equipmentLocked[eqSlot]),
        });
      }
    }

    for (const slot of this.progression.inventory) {
      const def = getItemDef(slot.itemId);
      if (!def || def.category !== 'equipment') continue;
      if (!this.matchesFilter(def, false)) continue;
      entries.push({
        key: `bag:${slot.uid}`,
        target: { kind: 'bag', uid: slot.uid },
        def,
        enhanceLevel: clampEnhanceLevel(slot.enhanceLevel),
        isEquipped: false,
        locked: Boolean(slot.locked),
      });
    }

    return entries;
  }

  private matchesFilter(def: ItemDefinition, isEquipped: boolean): boolean {
    if (this.filter === 'all') return true;
    if (this.filter === 'equipped') return isEquipped;
    if (this.filter === 'weapon') return def.slot === 'weapon' || def.slot === 'offhand';
    return def.slot === 'armor' || def.slot === 'boots' || def.slot === 'ring' || def.slot === 'necklace';
  }

  render(): void {
    if (!this.isOpen) return;
    if (!this.progression.character) return;

    this.goldValEl.textContent = `${this.progression.gold}`;

    // 1. Filter toolbar
    const filters: Array<{ id: GearFilter; label: string }> = [
      { id: 'all', label: 'All Gear' },
      { id: 'equipped', label: 'Equipped' },
      { id: 'weapon', label: 'Weapons' },
      { id: 'armor', label: 'Armor & Acc' },
    ];
    this.filterBarEl.innerHTML = '';
    for (const f of filters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-filter-chip ${this.filter === f.id ? 'is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.filter = f.id;
        this.resultBanner = null;
        this.render();
      });
      this.filterBarEl.appendChild(btn);
    }

    // 2. Left Gear List
    const entries = this.collectGearEntries();
    if (!this.selectedKey || !entries.some((e) => e.key === this.selectedKey)) {
      this.selectedKey = entries[0]?.key ?? null;
    }

    this.gearListEl.innerHTML = '';
    if (entries.length === 0) {
      this.gearListEl.innerHTML = `
        <div class="smith-empty-list">
          No equipment found in this filter. Loot gear from Goblins or buy weapons from Merchant Elara!
        </div>
      `;
    } else {
      for (const entry of entries) {
        const eff = getEffectiveItemStats(entry.def, entry.enhanceLevel);
        const statParts: string[] = [];
        if (eff.atk) statParts.push(`ATK ${eff.atk}`);
        if (eff.def) statParts.push(`DEF ${eff.def}`);
        if (eff.maxHp) statParts.push(`HP ${eff.maxHp}`);

        const row = document.createElement('button');
        row.type = 'button';
        row.className = `smith-gear-row rarity-${entry.def.rarity} ${
          entry.key === this.selectedKey ? 'is-selected' : ''
        } ${entry.enhanceLevel >= 7 ? 'is-high-enhance' : ''}`;
        row.dataset.key = entry.key;

        row.innerHTML = `
          <span class="md-slot smith-row-icon rarity-${entry.def.rarity} ${
            entry.enhanceLevel >= 7 ? 'is-high-enhance' : ''
          }">
            ${renderIconHtml(entry.def.iconId, 'md-slot-sprite')}
            ${entry.isEquipped ? '<span class="md-badge-eq">E</span>' : ''}
            ${entry.enhanceLevel > 0 ? `<span class="md-badge-enhance">+${entry.enhanceLevel}</span>` : ''}
          </span>
          <span class="smith-row-info">
            <span class="smith-row-name rarity-text-${entry.def.rarity}">${formatEnhancedName(
              entry.def.name,
              entry.enhanceLevel,
            )}</span>
            <span class="smith-row-sub">${
              entry.def.slot ? EQUIP_SLOT_LABELS[entry.def.slot] : 'Gear'
            } · ${statParts.join(' · ')}</span>
          </span>
          <span class="smith-row-lvl">${
            entry.enhanceLevel >= MAX_ENHANCE_LEVEL ? 'MAX' : `+${entry.enhanceLevel}`
          }</span>
        `;
        row.addEventListener('click', () => {
          if (this.isForging) return;
          this.selectedKey = entry.key;
          this.resultBanner = null;
          this.render();
        });
        this.gearListEl.appendChild(row);
      }
    }

    const selected = entries.find((e) => e.key === this.selectedKey) ?? null;
    this.renderAnvilPanel(selected);
  }

  private renderAnvilPanel(entry: EnhanceableItemEntry | null): void {
    if (!entry) {
      this.anvilPanelEl.innerHTML = `
        <div class="md-inspector-empty">
          <div class="md-empty-crest">⚒️</div>
          <p class="md-empty-prompt">Select a piece of gear to forge</p>
          <span class="md-empty-hint">Enhance weapons and armor from +1 to +10 using Gold and Monster Materials.</span>
        </div>
      `;
      return;
    }

    const { def, enhanceLevel } = entry;
    const isMax = enhanceLevel >= MAX_ENHANCE_LEVEL;
    const req = getEnhanceRequirement(enhanceLevel);
    const curStats = getEffectiveItemStats(def, enhanceLevel);
    const nextStats = req ? getEffectiveItemStats(def, req.targetLevel) : curStats;

    const statDiffHtml = STAT_META.map((sm) => {
      const cur = curStats[sm.key] ?? 0;
      const nxt = nextStats[sm.key] ?? 0;
      if (cur === 0 && nxt === 0) return '';
      const gain = nxt - cur;
      return `
        <div class="smith-stat-row">
          <span class="md-stat-name">${sm.label}</span>
          <span class="smith-stat-transition">
            <span class="smith-stat-cur">${cur}</span>
            ${
              req && gain > 0
                ? `<span class="smith-stat-arrow">→</span>
                   <span class="smith-stat-next">${nxt}</span>
                   <span class="md-delta delta-up">(+${gain} ▲)</span>`
                : ''
            }
          </span>
        </div>
      `;
    })
      .filter(Boolean)
      .join('');

    let reqHtml = '';
    let canEnhance = false;
    let blockReason = '';

    if (req) {
      const hasGold = this.progression.gold >= req.goldCost;
      let hasAllMats = true;

      const matChips = req.materials
        .map((m) => {
          const matDef = getItemDef(m.itemId);
          const owned = this.progression.getItemCount(m.itemId);
          const ok = owned >= m.quantity;
          if (!ok) hasAllMats = false;
          return `
            <div class="smith-req-chip ${ok ? 'is-met' : 'is-missing'}">
              ${renderIconHtml(matDef?.iconId ?? m.itemId, 'smith-req-icon')}
              <span class="smith-req-name">${matDef?.name ?? m.itemId}</span>
              <span class="smith-req-count">${owned} / ${m.quantity}</span>
            </div>
          `;
        })
        .join('');

      canEnhance = hasGold && hasAllMats && !this.isForging;
      if (!hasGold) blockReason = `Need ${req.goldCost - this.progression.gold} more Gold`;
      else if (!hasAllMats) blockReason = 'Missing required enhancement materials';

      const pct = Math.round(req.successRate * 100);
      const rateClass = pct >= 100 ? 'rate-perfect' : pct >= 60 ? 'rate-mid' : 'rate-risk';

      reqHtml = `
        <div class="smith-reqs-box">
          <div class="smith-reqs-header">
            <span class="smith-reqs-title">REQUIRED MATERIALS</span>
            <span class="smith-rate-pill ${rateClass}">Success Rate: ${pct}%</span>
          </div>
          <div class="smith-reqs-list">
            <div class="smith-req-chip ${hasGold ? 'is-met' : 'is-missing'}">
              ${renderIconHtml('gold', 'smith-req-icon')}
              <span class="smith-req-name">Gold</span>
              <span class="smith-req-count">${this.progression.gold} / ${req.goldCost}</span>
            </div>
            ${matChips}
          </div>
          <div class="smith-safe-note">✦ Safe Forging: Failed attempts never destroy or downgrade your gear.</div>
        </div>
      `;
    } else {
      reqHtml = `
        <div class="smith-max-banner">
          ✦ MASTERWORK MAXIMUM (+${MAX_ENHANCE_LEVEL}) REACHED ✦
        </div>
      `;
    }

    const bannerHtml = this.resultBanner
      ? `<div class="smith-result-banner ${
          this.resultBanner.variant === 'success' ? 'banner-success' : 'banner-fail'
        }">${this.resultBanner.text}</div>`
      : '';

    this.anvilPanelEl.innerHTML = `
      <div class="smith-anvil-stage ${this.isForging ? 'is-forging' : ''} rarity-${def.rarity} ${
        enhanceLevel >= 7 ? 'is-high-enhance' : ''
      }">
        <div class="smith-anvil-glow"></div>
        <div class="smith-item-frame rarity-${def.rarity} ${enhanceLevel >= 7 ? 'is-high-enhance' : ''}">
          ${renderIconHtml(def.iconId, 'smith-anvil-sprite')}
          ${enhanceLevel > 0 ? `<span class="md-badge-enhance preview-enhance">+${enhanceLevel}</span>` : ''}
        </div>
        <div class="smith-lvl-track">
          <span class="smith-lvl-pill cur">+${enhanceLevel}</span>
          ${
            req
              ? `<span class="smith-lvl-arrow">→</span>
                 <span class="smith-lvl-pill next">+${req.targetLevel}</span>`
              : `<span class="smith-lvl-pill max">MAX</span>`
          }
        </div>
      </div>

      ${bannerHtml}

      <div class="smith-item-meta">
        <h3 class="md-item-name rarity-text-${def.rarity}">${formatEnhancedName(def.name, enhanceLevel)}</h3>
        <div class="md-item-badges-row">
          <span class="md-rarity-pill pill-${def.rarity}">${RARITY_LABELS[def.rarity]} ${
            def.slot ? EQUIP_SLOT_LABELS[def.slot] : 'Gear'
          }</span>
          ${entry.isEquipped ? '<span class="md-job-badge is-compatible">Equipped</span>' : ''}
        </div>
      </div>

      <div class="md-stats-box smith-stats-box">${statDiffHtml}</div>

      ${reqHtml}

      <div class="smith-actions">
        <button class="md-scroll-btn btn-forge" id="smith-enhance-btn" type="button" ${
          isMax || !canEnhance ? 'disabled' : ''
        }>${
          isMax
            ? '✦ MAX ENHANCED'
            : this.isForging
              ? '⚒️ Forging...'
              : `⚒️ Enhance to +${req!.targetLevel}`
        }</button>
        ${blockReason ? `<div class="md-drop-hint">${blockReason}</div>` : ''}
      </div>
    `;

    this.anvilPanelEl.querySelector('#smith-enhance-btn')?.addEventListener('click', () => {
      if (this.isForging || isMax) return;
      this.isForging = true;
      this.resultBanner = null;
      this.render();

      this.forgeTimeoutId = window.setTimeout(() => {
        this.forgeTimeoutId = null;
        this.isForging = false;
        const res = this.callbacks.onEnhance(entry.target);
        if (res.ok) {
          this.resultBanner = res.succeeded
            ? { text: `ENHANCE SUCCESS! +${res.newLevel}`, variant: 'success' }
            : { text: 'Enhance Failed — Item Safe', variant: 'fail' };
        } else {
          this.resultBanner = { text: res.message, variant: 'fail' };
        }
        this.render();
      }, 340);
    });
  }
}
