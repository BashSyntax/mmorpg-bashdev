import type { Player } from '../entities/Player';
import {
  POTION_COOLDOWN_SECONDS,
  QUICK_SLOT_COLS,
  QUICK_SLOT_COUNT,
  QUICK_SLOT_ROWS,
  type QuickSlotEntry,
} from '../systems/AutoSettings';
import { canClassEquipItem, clampEnhanceLevel, getItemDef } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillDef, MAX_SKILL_LEVEL } from '../systems/SkillsSystem';
import { applyIconToElement } from './IconMapper';

const AUTO_SWORDS_SVG = `<svg class="auto-swords-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="M5 14l4 4"/><path d="M7 17l-3 3"/><path d="M3 19l2 2"/></svg>`;

export interface QuickSlotBarCallbacks {
  onActivateSlot: (slotIndex: number, entry: QuickSlotEntry) => void;
  onOpenConfig: (initialSlotIndex?: number) => void;
  onToggleAutoCombat: () => void;
  onOpenAutoSettings: () => void;
}

interface QuickSlotButtonUI {
  btn: HTMLButtonElement;
  keyEl: HTMLSpanElement;
  iconEl: HTMLSpanElement;
  plusEl: HTMLSpanElement;
  topRightEl: HTMLSpanElement;
  bottomLeftEl: HTMLSpanElement;
  bottomRightEl: HTMLSpanElement;
  cdSweepEl: HTMLDivElement;
  cdTextEl: HTMLSpanElement;
  lastIconId: string;
}

/**
 * Modular 5×3 (15-Slot) Bottom-Center Quick-Slot Dock for both Android Mobile Landscape & PC.
 * - Compact Mode (default): 1 active row of 5 ornate slots (zero center-character obstruction).
 * - Expanded Mode (`▲ / ▼`): Smoothly expands upward to show all 3 rows × 5 columns (15 slots).
 * - Left micro-controls: Expand (`▲/▼`), Row Switcher (`R1/R2/R3`), Edit (`✏️`).
 * - Right controls: Dedicated `⚔️ AUTO` button (`Z` on PC) + `⚙️` Auto-Battle Settings button.
 */
export class QuickSlotBar {
  public readonly root: HTMLDivElement;
  private readonly expandBtn: HTMLButtonElement;
  private readonly rowBtn: HTMLButtonElement;
  private readonly editBtn: HTMLButtonElement;
  private readonly autoBtn: HTMLButtonElement;
  private readonly autoLabelEl: HTMLSpanElement;
  private readonly settingsBtn: HTMLButtonElement;
  private readonly rowEls: HTMLDivElement[] = [];
  private readonly slotUIs: QuickSlotButtonUI[] = [];

  private expanded = false;
  private activeRow: 0 | 1 | 2 = 0;
  private visible = true;
  private latestSlots: Array<QuickSlotEntry | null> = new Array(QUICK_SLOT_COUNT).fill(null);

  constructor(
    parent: HTMLElement,
    private readonly callbacks: QuickSlotBarCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'quick-slot-dock';
    this.root.id = 'quick-slot-dock';
    this.root.setAttribute('aria-label', 'Quick-Slot Bar and Auto Controls');

    this.root.innerHTML = `
      <!-- LEFT UTILITY MICRO-CONTROLS -->
      <div class="qs-left-controls">
        <div class="qs-micro-stack">
          <button
            class="qs-micro-btn qs-expand-btn"
            id="qs-expand-btn"
            type="button"
            aria-expanded="false"
            aria-label="Expand or collapse 5x3 quick-slot bar"
            title="Expand / Collapse 5×3 Quick-Slots"
          >▲</button>
          <button
            class="qs-micro-btn qs-row-btn"
            id="qs-row-btn"
            type="button"
            aria-label="Switch active quick-slot row"
            title="Cycle Active Row (R1 / R2 / R3)"
          >R1</button>
        </div>
        <button
          class="qs-micro-btn qs-edit-btn"
          id="qs-edit-btn"
          type="button"
          aria-label="Edit Quick-Slots"
          title="Configure 15 Quick-Slots"
        >✏️</button>
      </div>

      <!-- CENTER 5×3 QUICK-SLOT ROWS (ROWS 3, 2, 1 STACKED SO EXPANSION GROWS CLEANLY UPWARD) -->
      <div class="qs-rows-host" id="qs-rows-host"></div>

      <!-- RIGHT UTILITY CONTROLS: AUTO TOGGLE + AUTO SETTINGS GEAR -->
      <div class="qs-divider" aria-hidden="true"></div>
      <div class="qs-right-controls">
        <button
          class="qs-auto-btn"
          id="qs-auto-btn"
          type="button"
          aria-label="Toggle Auto-Combat"
          aria-pressed="false"
          title="Toggle Auto-Combat (Z)"
        >
          <span class="auto-spin-ring" aria-hidden="true"></span>
          <span class="qs-auto-inner">
            <span class="qs-auto-kbd kb-only">Z</span>
            <span class="auto-btn-icon" aria-hidden="true">${AUTO_SWORDS_SVG}</span>
            <span class="qs-auto-label" id="qs-auto-label">AUTO</span>
          </span>
        </button>

        <button
          class="qs-settings-btn"
          id="qs-settings-btn"
          type="button"
          aria-label="Open Auto-Battle Settings"
          title="Auto-Battle &amp; Potion Settings"
        >⚙️</button>
      </div>
    `;

    parent.appendChild(this.root);

    this.expandBtn = this.root.querySelector('#qs-expand-btn')!;
    this.rowBtn = this.root.querySelector('#qs-row-btn')!;
    this.editBtn = this.root.querySelector('#qs-edit-btn')!;
    this.autoBtn = this.root.querySelector('#qs-auto-btn')!;
    this.autoLabelEl = this.root.querySelector('#qs-auto-label')!;
    this.settingsBtn = this.root.querySelector('#qs-settings-btn')!;

    const rowsHost = this.root.querySelector<HTMLElement>('#qs-rows-host')!;
    // Build Row 0, Row 1, Row 2 in DOM; CSS flex-direction: column-reverse puts Row 1 at bottom
    // and smoothly reveals Rows 2 & 3 above it when expanded!
    for (let row = 0; row < QUICK_SLOT_ROWS; row++) {
      const rowEl = document.createElement('div');
      rowEl.className = `qs-row qs-row-${row}`;
      rowEl.dataset.row = `${row}`;

      const rowTag = document.createElement('span');
      rowTag.className = 'qs-row-tag';
      rowTag.textContent = `R${row + 1}`;
      rowEl.appendChild(rowTag);

      for (let col = 0; col < QUICK_SLOT_COLS; col++) {
        const slotIndex = row * QUICK_SLOT_COLS + col;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qs-slot is-empty-slot';
        btn.id = `qs-slot-${slotIndex}`;
        btn.dataset.slotIndex = `${slotIndex}`;
        btn.setAttribute('aria-label', `Quick Slot Row ${row + 1} Column ${col + 1}`);
        btn.innerHTML = `
          <span class="qs-slot-key kb-only">${col + 1}</span>
          <span class="pixel-icon qs-slot-icon hidden" aria-hidden="true"></span>
          <span class="qs-slot-plus" aria-hidden="true">+</span>
          <span class="qs-badge-tr hidden"></span>
          <span class="qs-badge-bl hidden"></span>
          <span class="qs-badge-br hidden"></span>
          <div class="qs-cd-radial hidden">
            <span class="qs-cd-text"></span>
          </div>
        `;
        rowEl.appendChild(btn);

        const ui: QuickSlotButtonUI = {
          btn,
          keyEl: btn.querySelector('.qs-slot-key')!,
          iconEl: btn.querySelector('.qs-slot-icon')!,
          plusEl: btn.querySelector('.qs-slot-plus')!,
          topRightEl: btn.querySelector('.qs-badge-tr')!,
          bottomLeftEl: btn.querySelector('.qs-badge-bl')!,
          bottomRightEl: btn.querySelector('.qs-badge-br')!,
          cdSweepEl: btn.querySelector('.qs-cd-radial')!,
          cdTextEl: btn.querySelector('.qs-cd-text')!,
          lastIconId: '',
        };
        this.slotUIs.push(ui);

        this.bindIsolatedButton(btn, () => this.handleSlotActivated(slotIndex));
      }

      rowsHost.appendChild(rowEl);
      this.rowEls.push(rowEl);
    }

    this.bindControls();
    this.syncRowAndExpandState();
  }

  private bindIsolatedButton(btn: HTMLButtonElement, onTrigger: () => void): void {
    let activePointerId: number | null = null;
    btn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      activePointerId = e.pointerId;
      try {
        btn.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic events
      }
      btn.classList.add('is-pressed');
    });
    btn.addEventListener('pointermove', (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId === activePointerId) {
        e.preventDefault();
        e.stopPropagation();
      }
    });
    btn.addEventListener('pointerup', (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      const wasActive = activePointerId !== null;
      activePointerId = null;
      btn.classList.remove('is-pressed');
      if (wasActive) {
        e.preventDefault();
        e.stopPropagation();
        onTrigger();
      }
    });
    const cancel = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      btn.classList.remove('is-pressed');
    };
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('lostpointercapture', cancel);

    // Fallback for keyboard Enter/Space or synthetic DOM `.click()` calls in automated tests
    btn.addEventListener('click', (e: MouseEvent) => {
      e.stopPropagation();
      if (e.detail === 0) {
        onTrigger();
      }
    });
  }

  private bindControls(): void {
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());

    this.bindIsolatedButton(this.expandBtn, () => {
      this.setExpanded(!this.expanded);
    });

    this.bindIsolatedButton(this.rowBtn, () => {
      this.activeRow = ((this.activeRow + 1) % QUICK_SLOT_ROWS) as 0 | 1 | 2;
      this.syncRowAndExpandState();
    });

    this.bindIsolatedButton(this.editBtn, () => {
      this.callbacks.onOpenConfig(this.activeRow * QUICK_SLOT_COLS);
    });

    this.bindIsolatedButton(this.autoBtn, () => {
      this.callbacks.onToggleAutoCombat();
    });

    this.bindIsolatedButton(this.settingsBtn, () => {
      this.callbacks.onOpenAutoSettings();
    });
  }

  private handleSlotActivated(slotIndex: number): void {
    const entry = this.latestSlots[slotIndex] ?? null;
    if (!entry) {
      this.callbacks.onOpenConfig(slotIndex);
      return;
    }
    this.callbacks.onActivateSlot(slotIndex, entry);
  }

  /** Trigger column 0..4 of the currently active row (PC hotkeys 1–5) */
  triggerActiveRowCol(col: 0 | 1 | 2 | 3 | 4): void {
    const slotIndex = this.activeRow * QUICK_SLOT_COLS + col;
    this.handleSlotActivated(slotIndex);
  }

  get isExpanded(): boolean {
    return this.expanded;
  }

  get currentRow(): 0 | 1 | 2 {
    return this.activeRow;
  }

  setExpanded(expanded: boolean): void {
    this.expanded = expanded;
    this.syncRowAndExpandState();
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.root.classList.toggle('hidden', !visible);
    if (!visible && this.expanded) {
      this.setExpanded(false);
    }
  }

  setAutoCombatActive(active: boolean): void {
    this.autoBtn.classList.toggle('is-auto-on', active);
    this.autoBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    this.autoLabelEl.textContent = active ? 'ON' : 'AUTO';
  }

  private syncRowAndExpandState(): void {
    this.root.classList.toggle('is-expanded', this.expanded);
    document.body.classList.toggle('qs-expanded', this.expanded && this.visible);
    this.expandBtn.textContent = this.expanded ? '▼' : '▲';
    this.expandBtn.setAttribute('aria-expanded', this.expanded ? 'true' : 'false');
    this.rowBtn.textContent = `R${this.activeRow + 1}`;
    this.rowBtn.classList.toggle('is-secondary', this.expanded);

    for (let row = 0; row < QUICK_SLOT_ROWS; row++) {
      const isActiveRow = row === this.activeRow;
      this.rowEls[row].classList.toggle('is-active-row', isActiveRow);
      this.rowEls[row].classList.toggle('is-hidden-row', !this.expanded && !isActiveRow);
    }
  }

  update(
    player: Player | null,
    hasBrokenEnemyInRange: boolean,
    progression: ProgressionSystem,
    autoCombatActive: boolean,
  ): void {
    this.setAutoCombatActive(autoCombatActive);
    if (!player || !progression.character) return;

    const ch = progression.character;
    const slots = progression.getQuickSlots();
    this.latestSlots = [...slots];

    for (let i = 0; i < QUICK_SLOT_COUNT; i++) {
      const ui = this.slotUIs[i];
      const entry = slots[i] ?? null;
      const row = Math.floor(i / QUICK_SLOT_COLS);
      const col = i % QUICK_SLOT_COLS;
      const isHotkeyRow = row === this.activeRow;
      ui.keyEl.classList.toggle('hidden', !isHotkeyRow);

      // Reset dynamic state classes
      ui.btn.classList.remove(
        'is-empty-slot',
        'is-depleted',
        'is-locked',
        'is-no-mp',
        'is-cooling',
        'is-finish-ready',
        'is-equipped',
        'type-item',
        'type-skill',
        'type-equipment',
        'rarity-common',
        'rarity-uncommon',
        'rarity-rare',
        'rarity-epic',
        'rarity-legend',
      );

      if (!entry) {
        ui.btn.classList.add('is-empty-slot');
        ui.iconEl.classList.add('hidden');
        ui.plusEl.classList.remove('hidden');
        ui.topRightEl.classList.add('hidden');
        ui.bottomLeftEl.classList.add('hidden');
        ui.bottomRightEl.classList.add('hidden');
        ui.cdSweepEl.classList.add('hidden');
        ui.btn.title = `Empty Quick-Slot (R${row + 1}·${col + 1}) — Tap to assign`;
        continue;
      }

      ui.plusEl.classList.add('hidden');
      ui.iconEl.classList.remove('hidden');

      if (entry.type === 'item') {
        ui.btn.classList.add('type-item');
        const def = getItemDef(entry.id);
        const iconId = def?.iconId ?? entry.id;
        if (ui.lastIconId !== iconId) {
          ui.lastIconId = iconId;
          applyIconToElement(ui.iconEl, iconId);
        }

        const qty = progression.getItemCount(entry.id);
        ui.btn.classList.toggle('is-depleted', qty === 0);
        ui.topRightEl.classList.add('hidden');
        ui.bottomLeftEl.classList.add('hidden');
        ui.bottomRightEl.className = 'qs-badge-br badge-qty';
        ui.bottomRightEl.textContent = `x${qty}`;

        const isMpPot = Boolean(def && (def.healMp || def.healMpPct) && !(def.healHp || def.healHpPct));
        const cdRemain = isMpPot ? player.mpPotionCooldown : player.hpPotionCooldown;
        if (cdRemain > 0) {
          const deg = Math.min(360, (cdRemain / POTION_COOLDOWN_SECONDS) * 360);
          ui.btn.classList.add('is-cooling');
          ui.cdSweepEl.classList.remove('hidden');
          ui.cdSweepEl.style.background = `conic-gradient(rgba(12, 7, 4, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
          ui.cdTextEl.textContent = cdRemain.toFixed(1);
        } else {
          ui.cdSweepEl.classList.add('hidden');
        }
        ui.btn.title = def ? `${def.name} (x${qty})` : entry.id;
      } else if (entry.type === 'skill') {
        ui.btn.classList.add('type-skill');
        const sk = getSkillDef(entry.id);
        const iconId = sk?.iconId ?? entry.id;
        if (ui.lastIconId !== iconId) {
          ui.lastIconId = iconId;
          applyIconToElement(ui.iconEl, iconId);
        }

        const charLevelMet = Boolean(sk && sk.role === player.role && player.level >= sk.unlockLevel);
        const skLvl = sk ? player.getSkillLevel(sk.id) : 0;
        const learned = charLevelMet && skLvl >= 1;
        ui.bottomLeftEl.classList.add('hidden');

        if (!sk || !learned) {
          ui.btn.classList.add('is-locked');
          ui.topRightEl.classList.add('hidden');
          ui.bottomRightEl.className = 'qs-badge-br badge-lock';
          ui.bottomRightEl.textContent = !sk
            ? 'LOCK'
            : !charLevelMet
              ? `🔒L${sk.unlockLevel}`
              : '🔒';
          ui.cdSweepEl.classList.add('hidden');
          ui.btn.title = !sk
            ? 'Locked Skill'
            : !charLevelMet
              ? `${sk.name} (Locked · Unlocks Character Lv.${sk.unlockLevel})`
              : `${sk.name} (Lv. 0/${MAX_SKILL_LEVEL} · Unlearned) — Learn in Skills menu first!`;
        } else {
          const isSlot0 = player.activeSlots[0] === sk.id;
          const isFinishReady = isSlot0 && hasBrokenEnemyInRange;
          const cd = player.getSkillCooldown(sk.id);

          ui.topRightEl.classList.add('hidden');
          if (isFinishReady) {
            ui.btn.classList.add('is-finish-ready');
            ui.bottomRightEl.className = 'qs-badge-br badge-fin';
            ui.bottomRightEl.textContent = 'FIN!';
            ui.cdSweepEl.classList.add('hidden');
          } else {
            const hasMp = player.mp >= sk.mpCost;
            ui.btn.classList.toggle('is-no-mp', !hasMp);
            ui.btn.classList.toggle('is-cooling', cd.remain > 0);
            ui.bottomRightEl.className = `qs-badge-br badge-mp${hasMp ? '' : ' no-mp'}`;
            ui.bottomRightEl.textContent = `${sk.mpCost}MP`;

            if (cd.remain > 0) {
              const deg = Math.min(360, (cd.remain / cd.max) * 360);
              ui.cdSweepEl.classList.remove('hidden');
              ui.cdSweepEl.style.background = `conic-gradient(rgba(12, 7, 4, 0.84) ${deg.toFixed(1)}deg, transparent 0deg)`;
              ui.cdTextEl.textContent = cd.remain.toFixed(1);
            } else {
              ui.cdSweepEl.classList.add('hidden');
            }
          }
          const skLvl = player.getSkillLevel(sk.id);
          const scaled = player.getScaledSkillStats(sk.id);
          const scaledCd = (scaled?.cooldown ?? sk.cooldown).toFixed(1);
          const lvlLabel =
            skLvl >= MAX_SKILL_LEVEL
              ? `Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL} MAX`
              : skLvl > 0
                ? `Lv. ${skLvl}/${MAX_SKILL_LEVEL}`
                : `Lv. 0/${MAX_SKILL_LEVEL} Base`;
          ui.btn.title = `${sk.name} [${lvlLabel}] (${sk.mpCost} MP · ${scaledCd}s CD) — ${sk.description}`;
        }
      } else {
        // equipment quick-swap slot
        ui.btn.classList.add('type-equipment');
        const def = getItemDef(entry.id);
        const iconId = def?.iconId ?? entry.id;
        if (ui.lastIconId !== iconId) {
          ui.lastIconId = iconId;
          applyIconToElement(ui.iconEl, iconId);
        }

        if (def) {
          ui.btn.classList.add(`rarity-${def.rarity}`);
        }

        const compatible = Boolean(def && canClassEquipItem(def, player.role));
        const isEquipped = Boolean(def?.slot && ch.equipment[def.slot] === entry.id);

        let bagBestEnhance = -1;
        for (const inv of progression.inventory) {
          if (inv.itemId === entry.id) {
            bagBestEnhance = Math.max(bagBestEnhance, clampEnhanceLevel(inv.enhanceLevel));
          }
        }
        const owned = isEquipped || bagBestEnhance >= 0;
        const displayEnhance =
          isEquipped && def?.slot
            ? clampEnhanceLevel(ch.equipmentEnhance[def.slot])
            : Math.max(0, bagBestEnhance);

        ui.btn.classList.toggle('is-equipped', isEquipped);
        ui.btn.classList.toggle('is-locked', !compatible);
        ui.btn.classList.toggle('is-depleted', compatible && !owned);
        ui.cdSweepEl.classList.add('hidden');
        ui.bottomRightEl.classList.add('hidden');

        if (isEquipped) {
          ui.topRightEl.className = 'qs-badge-tr badge-equipped';
          ui.topRightEl.textContent = 'E';
        } else {
          ui.topRightEl.classList.add('hidden');
        }

        if (displayEnhance > 0 && owned) {
          ui.bottomLeftEl.className = 'qs-badge-bl badge-enh';
          ui.bottomLeftEl.textContent = `+${displayEnhance}`;
        } else {
          ui.bottomLeftEl.classList.add('hidden');
        }

        ui.btn.title = def
          ? `${def.name}${displayEnhance > 0 ? ` +${displayEnhance}` : ''} (${isEquipped ? 'Equipped' : owned ? 'Tap to Quick-Equip' : 'Not in bag'})`
          : entry.id;
      }
    }
  }

  dispose(): void {
    document.body.classList.remove('qs-expanded');
    this.root.remove();
  }
}
