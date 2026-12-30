import type { GameAssets } from '../assets/PixelArtGenerator';
import {
  clampEnhanceLevel,
  EQUIP_SLOT_LABELS,
  formatEnhancedName,
  getEffectiveItemStats,
  getItemDef,
  getItemJobRequirement,
  RARITY_LABELS,
  type EquipSlot,
  type JobRequirement,
  type StatBonus,
} from '../systems/Items';
import {
  JOB_CURVES,
  type ActionResult,
  type ProgressionSystem,
} from '../systems/ProgressionSystem';
import { getSkillDef } from '../systems/SkillsSystem';
import { renderIconHtml } from './IconMapper';

export type ModalTabId = 'equipment' | 'inventory' | 'skills';

export interface EquipmentModalCallbacks {
  onEquipFromBag: (uid: string) => ActionResult;
  onUnequipSlot: (slot: EquipSlot) => ActionResult;
  onToggleEquippedLock: (slot: EquipSlot) => ActionResult;
  onAutoEquipBest: () => ActionResult;
  onUnequipAll: () => ActionResult;
  onSwitchTab: (tab: ModalTabId) => void;
  onClose: () => void;
}

const LEFT_SLOTS: readonly EquipSlot[] = ['weapon', 'offhand', 'armor'];
const RIGHT_SLOTS: readonly EquipSlot[] = ['boots', 'ring', 'necklace'];

const EMPTY_SLOT_ICONS: Record<EquipSlot, string> = {
  weapon: 'slot_weapon_empty',
  offhand: 'slot_offhand_empty',
  armor: 'slot_armor_empty',
  boots: 'slot_boots_empty',
  ring: 'slot_ring_empty',
  necklace: 'slot_necklace_empty',
};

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
 * Dedicated Character & Equipment Paper-Doll Modal (`C` key).
 * Matches the Espresso & Gold Master-Detail Inventory aesthetic, 5-Tier Rarity
 * borders/tints/Legend shimmer, animated South-facing character preview,
 * 6 paper-doll slots, live Total Stats + Gear Score, Auto-Equip Best, Unequip All,
 * and an interactive Right Slot Inspector & Quick-Swap Bag Drawer.
 */
export class EquipmentModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private selectedSlot: EquipSlot = 'weapon';
  private unequipAllArmed = false;
  private toastText = '';
  private toastIsError = false;

  private readonly charNameEl: HTMLElement;
  private readonly charJobEl: HTMLElement;
  private readonly charLevelEl: HTMLElement;
  private readonly gearScoreEl: HTMLElement;
  private readonly leftSlotsEl: HTMLElement;
  private readonly rightSlotsEl: HTMLElement;
  private readonly spriteCanvas: HTMLCanvasElement;
  private readonly statsGridEl: HTMLElement;
  private readonly passivesEl: HTMLElement;
  private readonly autoEquipBtn: HTMLButtonElement;
  private readonly unequipAllBtn: HTMLButtonElement;
  private readonly equippedInspectorEl: HTMLElement;
  private readonly quickSwapTitleEl: HTMLElement;
  private readonly quickSwapListEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  private rafId: number | null = null;
  private animTime = 0;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly assets: GameAssets,
    private readonly callbacks: EquipmentModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay md-inv-overlay hidden';
    this.root.id = 'equipment-modal';
    this.root.innerHTML = `
      <div class="eq-window" role="dialog" aria-modal="true" aria-label="Character and Equipment">
        <button class="md-close-circle" id="eq-close-btn" type="button" title="Close Character &amp; Equipment (C / Esc)" aria-label="Close">↩</button>

        <!-- TOP QUICK TAB SWITCHER -->
        <nav class="md-menu-tabs" aria-label="Character Menus">
          <button class="md-menu-tab is-active" data-tab="equipment" type="button">
            ${renderIconHtml('lion_shield', 'md-tab-icon')}
            <span>Character &amp; Equip</span><span class="kb-only"> [C]</span>
          </button>
          <button class="md-menu-tab" data-tab="inventory" type="button">
            ${renderIconHtml('bag', 'md-tab-icon')}
            <span>Inventory</span><span class="kb-only"> [I]</span>
          </button>
          <button class="md-menu-tab" data-tab="skills" type="button">
            ${renderIconHtml('arcane_focus', 'md-tab-icon')}
            <span>Skills</span><span class="kb-only"> [K]</span>
          </button>
        </nav>

        <!-- MAIN 2-COLUMN BODY: PAPER-DOLL + STATS (LEFT/CENTER) | INSPECTOR + QUICK-SWAP (RIGHT) -->
        <div class="eq-body">
          <!-- LEFT & CENTER: PAPER-DOLL SHOWCASE + TOTAL STATS -->
          <section class="eq-stage-col">
            <header class="eq-hero-banner">
              <div class="eq-hero-identity">
                <h2 class="eq-hero-name" id="eq-hero-name">Vaelen</h2>
                <span class="eq-hero-job" id="eq-hero-job">WARRIOR</span>
                <span class="eq-hero-lvl" id="eq-hero-lvl">LV.1</span>
              </div>
              <div class="eq-gear-score" title="Composite Combat Power &amp; Gear Score">
                <span class="eq-gs-label">CP</span>
                <span class="eq-gs-val" id="eq-gs-val">0</span>
              </div>
            </header>

            <div class="eq-paperdoll-grid">
              <div class="eq-slot-col" id="eq-left-slots"></div>

              <div class="eq-char-stage">
                <div class="eq-stage-aura"></div>
                <canvas class="eq-char-canvas" id="eq-char-canvas" width="112" height="112"></canvas>
                <div class="eq-rune-pedestal" aria-hidden="true">
                  <div class="eq-rune-ring"></div>
                  <div class="eq-rune-core"></div>
                </div>
              </div>

              <div class="eq-slot-col" id="eq-right-slots"></div>
            </div>

            <footer class="eq-stats-panel">
              <div class="eq-stats-grid" id="eq-stats-grid"></div>
              <div class="eq-bottom-bar">
                <div class="eq-passives-strip" id="eq-passives-strip"></div>
                <div class="eq-bulk-actions">
                  <button class="eq-action-chip btn-auto-equip" id="eq-auto-equip-btn" type="button" title="Equip highest-stat gear matching your class (preserves 🔒 locks)">✦ Auto-Equip Best</button>
                  <button class="eq-action-chip btn-unequip-all" id="eq-unequip-all-btn" type="button" title="Return all equipped gear to your bag (preserves 🔒 locks)">Unequip All</button>
                </div>
              </div>
            </footer>
          </section>

          <!-- RIGHT PANEL: SLOT INSPECTOR (TOP) + QUICK SWAP FROM BAG (BOTTOM) -->
          <aside class="eq-right-col">
            <div class="eq-equipped-inspector" id="eq-equipped-inspector"></div>

            <div class="eq-quickswap-section">
              <div class="eq-quickswap-header">
                <span class="eq-quickswap-title" id="eq-quickswap-title">QUICK SWAP · WEAPON</span>
                <span class="eq-quickswap-sub">Tap to equip</span>
              </div>
              <div class="eq-quickswap-list" id="eq-quickswap-list"></div>
            </div>

            <div class="md-inspector-toast" id="eq-toast"></div>
          </aside>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.charNameEl = this.root.querySelector('#eq-hero-name')!;
    this.charJobEl = this.root.querySelector('#eq-hero-job')!;
    this.charLevelEl = this.root.querySelector('#eq-hero-lvl')!;
    this.gearScoreEl = this.root.querySelector('#eq-gs-val')!;
    this.leftSlotsEl = this.root.querySelector('#eq-left-slots')!;
    this.rightSlotsEl = this.root.querySelector('#eq-right-slots')!;
    this.spriteCanvas = this.root.querySelector('#eq-char-canvas')!;
    this.statsGridEl = this.root.querySelector('#eq-stats-grid')!;
    this.passivesEl = this.root.querySelector('#eq-passives-strip')!;
    this.autoEquipBtn = this.root.querySelector('#eq-auto-equip-btn')!;
    this.unequipAllBtn = this.root.querySelector('#eq-unequip-all-btn')!;
    this.equippedInspectorEl = this.root.querySelector('#eq-equipped-inspector')!;
    this.quickSwapTitleEl = this.root.querySelector('#eq-quickswap-title')!;
    this.quickSwapListEl = this.root.querySelector('#eq-quickswap-list')!;
    this.toastEl = this.root.querySelector('#eq-toast')!;

    this.root.querySelector('#eq-close-btn')!.addEventListener('click', () => {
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
        if (tab && tab !== 'equipment') {
          this.callbacks.onSwitchTab(tab);
        }
      });
    });

    this.autoEquipBtn.addEventListener('click', () => {
      this.unequipAllArmed = false;
      const res = this.callbacks.onAutoEquipBest();
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.unequipAllBtn.addEventListener('click', () => {
      if (!this.unequipAllArmed) {
        this.unequipAllArmed = true;
        this.render();
        return;
      }
      this.unequipAllArmed = false;
      const res = this.callbacks.onUnequipAll();
      this.setToast(res.message, !res.ok);
      this.render();
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(initialSlot?: EquipSlot): void {
    if (initialSlot) {
      this.selectedSlot = initialSlot;
    }
    this.isOpen = true;
    this.unequipAllArmed = false;
    this.toastText = '';
    this.root.classList.remove('hidden');
    this.render();
    this.startPreviewLoop();
  }

  close(): void {
    this.isOpen = false;
    this.unequipAllArmed = false;
    this.root.classList.add('hidden');
    this.stopPreviewLoop();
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

  private startPreviewLoop(): void {
    if (this.rafId !== null) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (!this.isOpen) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.animTime += dt;
      this.drawHeroPreview();
      this.rafId = requestAnimationFrame(tick);
    };
    this.drawHeroPreview();
    this.rafId = requestAnimationFrame(tick);
  }

  private stopPreviewLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** Draw animated front-facing (Row 0 South or flip-strip) idle sprite of the active hero */
  private drawHeroPreview(): void {
    const ch = this.progression.character;
    if (!ch) return;
    const ctx = this.spriteCanvas.getContext('2d');
    if (!ctx) return;

    const atlas = this.assets.sprites[ch.role].idle;

    const img = atlas.texture.image as CanvasImageSource | undefined;
    ctx.clearRect(0, 0, this.spriteCanvas.width, this.spriteCanvas.height);
    if (!img) return;

    const cols = Math.max(1, atlas.cols);
    let col = Math.floor(this.animTime * 4.8) % cols;
    const durs = atlas.frameDurationsMs;
    if (durs && durs.length === cols) {
      let total = 0;
      for (let i = 0; i < durs.length; i++) total += Math.max(16, durs[i]);
      let rem = total > 0 ? (this.animTime * 1000) % total : 0;
      col = 0;
      for (let i = 0; i < durs.length; i++) {
        const d = Math.max(16, durs[i]);
        if (rem < d) {
          col = i;
          break;
        }
        rem -= d;
      }
    }

    const bounds = atlas.contentBounds;
    const sx = Math.round(col * atlas.frameWidth + (bounds ? bounds[0] : 0));
    const sy = bounds ? bounds[1] : 0;
    const sw = Math.round(bounds ? bounds[2] : atlas.frameWidth);
    const sh = Math.round(bounds ? bounds[3] : atlas.frameHeight);

    const maxH = this.spriteCanvas.height - 8;
    const maxW = this.spriteCanvas.width - 4;
    const aspect = sw / Math.max(1, sh);
    let destH = maxH;
    let destW = Math.round(destH * aspect);
    if (destW > maxW) {
      destW = maxW;
      destH = Math.round(destW / Math.max(0.01, aspect));
    }
    const dx = Math.round((this.spriteCanvas.width - destW) / 2);
    const dy = Math.round(this.spriteCanvas.height - destH - 4);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, destW, destH);
  }

  render(): void {
    if (!this.isOpen) return;
    const ch = this.progression.character;
    if (!ch) return;

    // 1. Hero Identity & Gear Score Banner
    this.charNameEl.textContent = ch.name;
    this.charJobEl.textContent = JOB_CURVES[ch.role].classLabel.toUpperCase();
    this.charJobEl.className = `eq-hero-job role-${ch.role}`;
    this.charLevelEl.textContent = `LV.${ch.level}`;
    this.gearScoreEl.textContent = `${this.progression.computeGearScore()}`;

    // 2. Render 6 Paper-Doll Slots (3 left, 3 right)
    this.renderSlotColumn(this.leftSlotsEl, LEFT_SLOTS);
    this.renderSlotColumn(this.rightSlotsEl, RIGHT_SLOTS);

    // 3. Render Bottom Total Stats Strip
    const fmtBonus = (val: number) =>
      val > 0 ? `<span class="eq-stat-bonus">(+${val})</span>` : '';
    const critPct = Math.round((0.14 + ch.critRateBonus) * 100);
    const speedPct = Math.round(ch.moveSpeedMult * 100);

    this.statsGridEl.innerHTML = `
      <div class="eq-stat-cell stat-hp">
        <span class="eq-stat-lbl">HP</span>
        <span class="eq-stat-num">${ch.maxHp} ${fmtBonus(ch.bonusMaxHp)}</span>
      </div>
      <div class="eq-stat-cell stat-mp">
        <span class="eq-stat-lbl">MP</span>
        <span class="eq-stat-num">${ch.maxMp} ${fmtBonus(ch.bonusMaxMp)}</span>
      </div>
      <div class="eq-stat-cell stat-atk">
        <span class="eq-stat-lbl">ATK</span>
        <span class="eq-stat-num">${ch.atk} ${fmtBonus(ch.bonusAtk)}</span>
      </div>
      <div class="eq-stat-cell stat-def">
        <span class="eq-stat-lbl">DEF</span>
        <span class="eq-stat-num">${ch.def} ${fmtBonus(ch.bonusDef)}</span>
      </div>
      <div class="eq-stat-cell stat-crit">
        <span class="eq-stat-lbl">CRIT</span>
        <span class="eq-stat-num">${critPct}%${ch.critRateBonus > 0 ? ` <span class="eq-stat-bonus">(+${Math.round(ch.critRateBonus * 100)}%)</span>` : ''}</span>
      </div>
      <div class="eq-stat-cell stat-spd">
        <span class="eq-stat-lbl">SPD</span>
        <span class="eq-stat-num">${speedPct}%${ch.moveSpeedMult > 1 ? ` <span class="eq-stat-bonus">(+${Math.round((ch.moveSpeedMult - 1) * 100)}%)</span>` : ''}</span>
      </div>
    `;

    // Active Passive Icons
    const passiveChips = ch.passiveSlots
      .map((id) => getSkillDef(id))
      .filter((sk): sk is NonNullable<typeof sk> => sk !== null)
      .map(
        (sk) =>
          `<span class="eq-passive-pip" title="Passive: ${sk.name} — ${sk.description}">${renderIconHtml(sk.iconId, 'eq-passive-icon')}</span>`,
      )
      .join('');
    this.passivesEl.innerHTML = passiveChips
      ? `<span class="eq-passives-lbl">PASSIVES</span>${passiveChips}`
      : `<span class="eq-passives-lbl is-dim">NO PASSIVES</span>`;

    // Update Unequip All button confirmation state
    const hasAnyEquipped = Object.values(ch.equipment).some((id) => id !== null);
    this.unequipAllBtn.disabled = !hasAnyEquipped;
    this.unequipAllBtn.classList.toggle('is-armed', this.unequipAllArmed);
    this.unequipAllBtn.textContent = this.unequipAllArmed ? 'Confirm Unequip?' : 'Unequip All';

    // 4. Right Panel: Top Equipped Inspector + Bottom Quick-Swap Drawer
    this.renderEquippedInspector();
    this.renderQuickSwapList();

    // Toast
    if (this.toastText) {
      this.toastEl.textContent = this.toastText;
      this.toastEl.classList.toggle('is-error', this.toastIsError);
      this.toastEl.classList.toggle('is-ok', !this.toastIsError);
    } else {
      this.toastEl.textContent = '';
      this.toastEl.classList.remove('is-error', 'is-ok');
    }
  }

  private renderSlotColumn(container: HTMLElement, slots: readonly EquipSlot[]): void {
    const ch = this.progression.character;
    if (!ch) return;
    container.innerHTML = '';

    for (const eqSlot of slots) {
      const itemId = ch.equipment[eqSlot];
      const def = itemId ? getItemDef(itemId) : null;
      const locked = Boolean(ch.equipmentLocked[eqSlot]);
      const enhanceLvl = clampEnhanceLevel(ch.equipmentEnhance[eqSlot]);
      const isSelected = this.selectedSlot === eqSlot;
      const slotLabel = EQUIP_SLOT_LABELS[eqSlot];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.slot = eqSlot;
      btn.className = `md-slot eq-doll-slot ${
        def ? `is-filled rarity-${def.rarity}` : 'is-empty eq-slot-placeholder'
      } ${isSelected ? 'is-selected' : ''} ${def && enhanceLvl >= 7 ? 'is-high-enhance' : ''}`;
      btn.title = def
        ? `${slotLabel}: ${formatEnhancedName(def.name, enhanceLvl)} (${RARITY_LABELS[def.rarity]})`
        : `Empty ${slotLabel} Slot — Click to equip from bag`;

      if (def) {
        const lockBadge = locked ? `<span class="md-badge-lock" aria-label="Locked">🔒</span>` : '';
        const enhBadge =
          enhanceLvl > 0 ? `<span class="md-badge-enhance">+${enhanceLvl}</span>` : '';
        btn.innerHTML = `
          ${renderIconHtml(def.iconId, 'md-slot-sprite')}
          ${lockBadge}
          ${enhBadge}
        `;
      } else {
        btn.innerHTML = `
          ${renderIconHtml(EMPTY_SLOT_ICONS[eqSlot], 'eq-empty-silhouette')}
          <span class="eq-empty-label">${slotLabel}</span>
        `;
      }

      btn.addEventListener('click', () => {
        this.selectedSlot = eqSlot;
        this.unequipAllArmed = false;
        this.setToast('', false);
        this.render();
      });

      container.appendChild(btn);
    }
  }

  private renderEquippedInspector(): void {
    const ch = this.progression.character;
    if (!ch) return;
    const slot = this.selectedSlot;
    const slotLabel = EQUIP_SLOT_LABELS[slot];
    const equippedId = ch.equipment[slot];
    const def = equippedId ? getItemDef(equippedId) : null;
    const locked = Boolean(ch.equipmentLocked[slot]);
    const enhanceLvl = clampEnhanceLevel(ch.equipmentEnhance[slot]);

    if (!def) {
      this.equippedInspectorEl.innerHTML = `
        <div class="eq-inspector-empty">
          <div class="eq-empty-preview">
            ${renderIconHtml(EMPTY_SLOT_ICONS[slot], 'eq-empty-preview-icon')}
          </div>
          <h3 class="eq-empty-title">Empty ${slotLabel} Slot</h3>
          <p class="eq-empty-sub">Select a compatible ${slotLabel.toLowerCase()} from Quick Swap below to equip it.</p>
        </div>
      `;
      return;
    }

    const jobReq = getItemJobRequirement(def);
    const effStats = getEffectiveItemStats(def, enhanceLvl);
    const statRows = STAT_META.map((sm) => {
      const val = effStats[sm.key] ?? 0;
      if (!val) return '';
      return `
        <div class="eq-insp-stat">
          <span class="md-stat-name">${sm.label}</span>
          <span class="md-stat-val">+${val}</span>
        </div>
      `;
    })
      .filter(Boolean)
      .join('');

    this.equippedInspectorEl.innerHTML = `
      <div class="eq-insp-top">
        <div class="md-preview-stage eq-preview-compact rarity-${def.rarity} ${
          enhanceLvl >= 7 ? 'is-high-enhance' : ''
        }">
          <div class="md-preview-backlight"></div>
          ${renderIconHtml(def.iconId, 'eq-preview-sprite')}
          ${enhanceLvl > 0 ? `<span class="md-badge-enhance">+${enhanceLvl}</span>` : ''}
          <button class="md-lock-toggle ${locked ? 'is-locked' : ''}" id="eq-lock-btn" type="button" title="${
            locked
              ? 'Protected from Drop, Sell & Trade (Click to unlock)'
              : 'Lock gear — Protected from Drop, Sell & Trade'
          }">${locked ? '🔒 Lock' : '🔓'}</button>
        </div>
        <div class="eq-insp-meta">
          <h3 class="md-item-name eq-insp-name rarity-text-${def.rarity}">${formatEnhancedName(
            def.name,
            enhanceLvl,
          )}</h3>
          <div class="md-item-badges-row">
            <span class="md-rarity-pill pill-${def.rarity}">${RARITY_LABELS[def.rarity]} ${slotLabel}</span>
            <span class="md-job-badge is-compatible">Class: ${JOB_LABELS[jobReq]}</span>
          </div>
          <p class="eq-insp-desc">${def.description}</p>
        </div>
      </div>

      <div class="eq-insp-bottom">
        <div class="eq-insp-stats-row">${statRows}</div>
        <button class="md-scroll-btn btn-primary eq-unequip-btn" id="eq-unequip-btn" type="button">Unequip</button>
      </div>
    `;

    this.equippedInspectorEl.querySelector('#eq-lock-btn')?.addEventListener('click', () => {
      const res = this.callbacks.onToggleEquippedLock(slot);
      this.setToast(res.message, !res.ok);
      this.render();
    });

    this.equippedInspectorEl.querySelector('#eq-unequip-btn')?.addEventListener('click', () => {
      this.unequipAllArmed = false;
      const res = this.callbacks.onUnequipSlot(slot);
      this.setToast(res.message, !res.ok);
      this.render();
    });
  }

  private renderQuickSwapList(): void {
    const ch = this.progression.character;
    if (!ch) return;
    const slot = this.selectedSlot;
    const slotLabel = EQUIP_SLOT_LABELS[slot];
    const equippedId = ch.equipment[slot];
    const equippedDef = equippedId ? getItemDef(equippedId) : null;

    const candidates = this.progression.getCompatibleBagItemsForSlot(slot);
    this.quickSwapTitleEl.textContent = `QUICK SWAP · ${slotLabel.toUpperCase()} (${candidates.length})`;
    this.quickSwapListEl.innerHTML = '';

    if (candidates.length === 0) {
      this.quickSwapListEl.innerHTML = `
        <div class="eq-swap-empty">
          No compatible ${slotLabel.toLowerCase()} in bag for ${JOB_CURVES[ch.role].classLabel}. Defeat Goblins or the Orc Boss to loot gear!
        </div>
      `;
      return;
    }

    const eqEffStats = equippedDef
      ? getEffectiveItemStats(equippedDef, ch.equipmentEnhance[slot] ?? 0)
      : {};

    for (const { slot: invSlot, def } of candidates) {
      const candEnh = clampEnhanceLevel(invSlot.enhanceLevel);
      const candStats = getEffectiveItemStats(def, candEnh);
      const deltaChips: string[] = [];
      for (const sm of STAT_META) {
        const candVal = candStats[sm.key] ?? 0;
        const eqVal = eqEffStats[sm.key] ?? 0;
        const diff = candVal - eqVal;
        if (diff > 0) {
          deltaChips.push(`<span class="eq-delta-chip is-up">${sm.label} +${diff} ▲</span>`);
        } else if (diff < 0) {
          deltaChips.push(`<span class="eq-delta-chip is-down">${sm.label} ${diff} ▼</span>`);
        } else if (candVal > 0) {
          deltaChips.push(`<span class="eq-delta-chip is-even">${sm.label} +${candVal}</span>`);
        }
      }

      const row = document.createElement('button');
      row.type = 'button';
      row.className = `eq-swap-card rarity-${def.rarity}`;
      row.dataset.uid = invSlot.uid;
      row.title = `Click to equip ${formatEnhancedName(def.name, candEnh)}`;
      row.innerHTML = `
        <span class="md-slot eq-swap-icon-box rarity-${def.rarity} ${
          candEnh >= 7 ? 'is-high-enhance' : ''
        }">
          ${renderIconHtml(def.iconId, 'md-slot-sprite')}
          ${invSlot.locked ? '<span class="md-badge-lock">🔒</span>' : ''}
          ${candEnh > 0 ? `<span class="md-badge-enhance">+${candEnh}</span>` : ''}
        </span>
        <span class="eq-swap-info">
          <span class="eq-swap-name rarity-text-${def.rarity}">${formatEnhancedName(
            def.name,
            candEnh,
          )}</span>
          <span class="eq-swap-deltas">${deltaChips.join('')}</span>
        </span>
        <span class="eq-swap-cta">Equip</span>
      `;

      row.addEventListener('click', () => {
        this.unequipAllArmed = false;
        const res = this.callbacks.onEquipFromBag(invSlot.uid);
        this.setToast(res.message, !res.ok);
        this.render();
      });

      this.quickSwapListEl.appendChild(row);
    }
  }
}
