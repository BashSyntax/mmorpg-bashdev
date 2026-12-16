import type { Player } from '../entities/Player';
import {
  AUTO_GRID_COLS,
  AUTO_POTION_MAX_PCT,
  AUTO_POTION_MIN_PCT,
  AUTO_POTION_STEP_PCT,
  clampAutoPotionPct,
  inferItemResourceType,
  type AutoSlotEntry,
} from '../systems/AutoSettings';
import { getItemDef, ITEM_CATALOG } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillsForClass } from '../systems/SkillsSystem';
import { renderIconHtml } from './IconMapper';

export interface AutoSlotPickerCallbacks {
  onUpdateSlot: (slotIndex: number, entry: AutoSlotEntry | null) => void;
}

type PickerTab = 'skills' | 'items';

const PRESET_PCTS = [30, 50, 70, 85] as const;

/**
 * Sleek floating Glassmorphism Auto-Slot Picker & Potion % Threshold Popover.
 * Shared cleanly by both Desktop (HUD.ts) and Mobile Landscape (TouchControls.ts).
 */
export class AutoSlotPickerPopover {
  private readonly backdrop: HTMLDivElement;
  private readonly root: HTMLDivElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly tabSkillsBtn: HTMLButtonElement;
  private readonly tabItemsBtn: HTMLButtonElement;
  private readonly listEl: HTMLDivElement;
  private readonly thresholdSection: HTMLDivElement;
  private readonly thresholdTitleEl: HTMLSpanElement;
  private readonly thresholdValEl: HTMLSpanElement;
  private readonly thresholdSlider: HTMLInputElement;
  private readonly thresholdDecBtn: HTMLButtonElement;
  private readonly thresholdIncBtn: HTMLButtonElement;
  private readonly presetBtns: HTMLButtonElement[];
  private readonly clearBtn: HTMLButtonElement;

  private isOpen = false;
  private activeSlotIndex = -1;
  private activeTab: PickerTab = 'skills';
  private activePlayer: Player | null = null;
  private activeProgression: ProgressionSystem | null = null;
  private currentEntry: AutoSlotEntry | null = null;

  constructor(
    parent: HTMLElement,
    private readonly callbacks: AutoSlotPickerCallbacks,
  ) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'auto-picker-backdrop hidden';
    this.backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.close();
    });
    parent.appendChild(this.backdrop);

    this.root = document.createElement('div');
    this.root.className = 'auto-picker-popover hidden';
    this.root.id = 'auto-slot-picker';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Assign Auto-Battle Slot');
    this.root.innerHTML = `
      <div class="auto-picker-head">
        <span class="auto-picker-title" id="auto-picker-title">Row 1 · Slot 1</span>
        <button class="auto-picker-close" id="auto-picker-close" type="button" aria-label="Close">✕</button>
      </div>

      <div class="auto-picker-tabs" role="tablist">
        <button class="auto-picker-tab is-active" id="auto-picker-tab-skills" type="button" role="tab" aria-selected="true">
          ⚔️ Skills &amp; Attack
        </button>
        <button class="auto-picker-tab" id="auto-picker-tab-items" type="button" role="tab" aria-selected="false">
          🧪 Items &amp; Potions
        </button>
      </div>

      <div class="auto-picker-list" id="auto-picker-list"></div>

      <!-- Inline Potion % Threshold Controls (visible whenever editing an HP or FP/MP potion) -->
      <div class="auto-picker-threshold hidden" id="auto-picker-threshold">
        <div class="auto-thresh-head">
          <span class="auto-thresh-label" id="auto-thresh-label">Use when HP ≤</span>
          <span class="auto-thresh-val" id="auto-thresh-val">60%</span>
        </div>
        <div class="auto-thresh-controls">
          <button class="auto-thresh-step" id="auto-thresh-dec" type="button">-5%</button>
          <input
            class="auto-thresh-slider"
            id="auto-thresh-slider"
            type="range"
            min="${AUTO_POTION_MIN_PCT}"
            max="${AUTO_POTION_MAX_PCT}"
            step="${AUTO_POTION_STEP_PCT}"
            value="60"
          />
          <button class="auto-thresh-step" id="auto-thresh-inc" type="button">+5%</button>
        </div>
        <div class="auto-thresh-presets">
          ${PRESET_PCTS.map((p) => `<button class="auto-thresh-chip" data-pct="${p}" type="button">${p}%</button>`).join('')}
        </div>
      </div>

      <div class="auto-picker-foot">
        <button class="auto-picker-clear" id="auto-picker-clear" type="button">✕ Remove / Clear Slot</button>
        <button class="auto-picker-done" id="auto-picker-done" type="button">Done</button>
      </div>
    `;

    parent.appendChild(this.root);

    this.titleEl = this.root.querySelector('#auto-picker-title')!;
    this.tabSkillsBtn = this.root.querySelector('#auto-picker-tab-skills')!;
    this.tabItemsBtn = this.root.querySelector('#auto-picker-tab-items')!;
    this.listEl = this.root.querySelector('#auto-picker-list')!;
    this.thresholdSection = this.root.querySelector('#auto-picker-threshold')!;
    this.thresholdTitleEl = this.root.querySelector('#auto-thresh-label')!;
    this.thresholdValEl = this.root.querySelector('#auto-thresh-val')!;
    this.thresholdSlider = this.root.querySelector('#auto-thresh-slider')!;
    this.thresholdDecBtn = this.root.querySelector('#auto-thresh-dec')!;
    this.thresholdIncBtn = this.root.querySelector('#auto-thresh-inc')!;
    this.presetBtns = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.auto-thresh-chip'));
    this.clearBtn = this.root.querySelector('#auto-picker-clear')!;

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => e.stopPropagation());

    this.root.querySelector('#auto-picker-close')!.addEventListener('click', () => this.close());
    this.root.querySelector('#auto-picker-done')!.addEventListener('click', () => this.close());

    this.tabSkillsBtn.addEventListener('click', () => {
      this.activeTab = 'skills';
      this.render();
    });
    this.tabItemsBtn.addEventListener('click', () => {
      this.activeTab = 'items';
      this.render();
    });

    this.clearBtn.addEventListener('click', () => {
      if (this.activeSlotIndex < 0) return;
      this.currentEntry = null;
      this.callbacks.onUpdateSlot(this.activeSlotIndex, null);
      this.close();
    });

    const applyThreshold = (rawPct: number) => {
      if (this.activeSlotIndex < 0 || !this.currentEntry || this.currentEntry.type !== 'item') return;
      const pct = clampAutoPotionPct(rawPct, this.currentEntry.resourceType === 'fp' ? 40 : 60);
      this.currentEntry = {
        ...this.currentEntry,
        thresholdPct: pct,
      };
      this.callbacks.onUpdateSlot(this.activeSlotIndex, this.currentEntry);
      this.renderThresholdControls();
    };

    this.thresholdSlider.addEventListener('input', () => {
      applyThreshold(Number(this.thresholdSlider.value));
    });
    this.thresholdDecBtn.addEventListener('click', () => {
      applyThreshold(Number(this.thresholdSlider.value) - AUTO_POTION_STEP_PCT);
    });
    this.thresholdIncBtn.addEventListener('click', () => {
      applyThreshold(Number(this.thresholdSlider.value) + AUTO_POTION_STEP_PCT);
    });
    for (const btn of this.presetBtns) {
      btn.addEventListener('click', () => {
        applyThreshold(Number(btn.dataset.pct ?? 60));
      });
    }

    // Dismiss on outside click or Escape key
    document.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      if (!this.root.contains(e.target as Node)) {
        this.close();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(slotIndex: number, player: Player, progression: ProgressionSystem): void {
    this.activeSlotIndex = slotIndex;
    this.activePlayer = player;
    this.activeProgression = progression;
    const grid = progression.getAutoSettings().autoGrid;
    this.currentEntry = grid.slots[slotIndex] ? { ...grid.slots[slotIndex]! } : null;
    this.activeTab = this.currentEntry?.type === 'item' ? 'items' : 'skills';

    const row = Math.floor(slotIndex / AUTO_GRID_COLS) + 1;
    const col = (slotIndex % AUTO_GRID_COLS) + 1;
    this.titleEl.textContent = `Auto Row ${row} · Slot ${col}`;

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.activeSlotIndex = -1;
    this.backdrop.classList.add('hidden');
    this.root.classList.add('hidden');
  }

  private render(): void {
    if (!this.activePlayer || !this.activeProgression) return;
    const player = this.activePlayer;
    const progression = this.activeProgression;

    this.tabSkillsBtn.classList.toggle('is-active', this.activeTab === 'skills');
    this.tabSkillsBtn.setAttribute('aria-selected', this.activeTab === 'skills' ? 'true' : 'false');
    this.tabItemsBtn.classList.toggle('is-active', this.activeTab === 'items');
    this.tabItemsBtn.setAttribute('aria-selected', this.activeTab === 'items' ? 'true' : 'false');

    this.listEl.innerHTML = '';

    if (this.activeTab === 'skills') {
      // 1. Basic Attack card (explicitly assignable / opt-in!)
      const equippedWeaponId = progression.character?.equipment.weapon ?? null;
      const equippedWeapon = equippedWeaponId ? getItemDef(equippedWeaponId) : null;
      const basicIconId = equippedWeapon?.iconId ?? `basic_${player.role}`;
      const isBasicSelected = this.currentEntry?.type === 'basic_attack';

      const basicCard = document.createElement('button');
      basicCard.type = 'button';
      basicCard.className = `auto-picker-item${isBasicSelected ? ' is-selected' : ''}`;
      basicCard.innerHTML = `
        ${renderIconHtml(basicIconId, 'auto-picker-icon')}
        <div class="auto-picker-meta">
          <div class="auto-picker-name">Basic Attack</div>
          <div class="auto-picker-sub">Standard combo attacks</div>
        </div>
        <span class="auto-picker-tag tag-basic">BASIC</span>
      `;
      basicCard.addEventListener('click', () => {
        this.currentEntry = { type: 'basic_attack' };
        this.callbacks.onUpdateSlot(this.activeSlotIndex, this.currentEntry);
        this.close();
      });
      this.listEl.appendChild(basicCard);

      // 2. Class Active Skills (Lv. >= 1 selectable, Lv. 0 dimmed & locked)
      const actives = getSkillsForClass(player.role).filter((s) => s.kind === 'active');
      for (const sk of actives) {
        const skillLvl = player.getSkillLevel(sk.id);
        const charLevelMet = player.level >= sk.unlockLevel;
        const isLearned = charLevelMet && skillLvl >= 1;
        const isSelected = this.currentEntry?.type === 'skill' && this.currentEntry.skillId === sk.id;

        const card = document.createElement('button');
        card.type = 'button';
        card.disabled = !isLearned;
        card.className = `auto-picker-item${isSelected ? ' is-selected' : ''}${!isLearned ? ' is-locked' : ''}`;
        card.innerHTML = `
          ${renderIconHtml(sk.iconId, 'auto-picker-icon')}
          <div class="auto-picker-meta">
            <div class="auto-picker-name">${sk.name}</div>
            <div class="auto-picker-sub">${sk.mpCost} MP · ${sk.cooldown.toFixed(1)}s CD</div>
          </div>
          <span class="auto-picker-tag ${isLearned ? 'tag-skill' : 'tag-locked'}">
            ${isLearned ? `Lv.${skillLvl}` : '🔒 Lv.0'}
          </span>
        `;
        if (isLearned) {
          card.addEventListener('click', () => {
            this.currentEntry = { type: 'skill', skillId: sk.id };
            this.callbacks.onUpdateSlot(this.activeSlotIndex, this.currentEntry);
            this.close();
          });
        }
        this.listEl.appendChild(card);
      }
    } else {
      // Items & Potions tab: show all consumable item defs, prioritizing items currently in bag
      const qtyByItemId = new Map<string, number>();
      for (const stack of progression.inventory) {
        qtyByItemId.set(stack.itemId, (qtyByItemId.get(stack.itemId) ?? 0) + stack.quantity);
      }

      const consumables = Object.values(ITEM_CATALOG)
        .filter((d) => d.category === 'consumable')
        .sort((a, b) => (qtyByItemId.get(b.id) ?? 0) - (qtyByItemId.get(a.id) ?? 0));

      for (const def of consumables) {
        const qty = qtyByItemId.get(def.id) ?? 0;
        const resType = inferItemResourceType(def.id);
        const isSelected = this.currentEntry?.type === 'item' && this.currentEntry.itemId === def.id;

        const card = document.createElement('button');
        card.type = 'button';
        card.className = `auto-picker-item${isSelected ? ' is-selected' : ''}${qty <= 0 ? ' is-zero-qty' : ''}`;
        const resTag = resType === 'hp' ? 'HP' : resType === 'fp' ? 'FP/MP' : 'BUFF';
        const tagClass = resType === 'hp' ? 'tag-hp' : resType === 'fp' ? 'tag-fp' : 'tag-basic';
        card.innerHTML = `
          ${renderIconHtml(def.iconId, 'auto-picker-icon')}
          <div class="auto-picker-meta">
            <div class="auto-picker-name">${def.name}</div>
            <div class="auto-picker-sub">${def.description}</div>
          </div>
          <div class="auto-picker-right">
            <span class="auto-picker-qty">×${qty}</span>
            <span class="auto-picker-tag ${tagClass}">${resTag}</span>
          </div>
        `;
        card.addEventListener('click', () => {
          const defaultPct = resType === 'fp' ? 40 : 60;
          const keepPct =
            this.currentEntry?.type === 'item' && this.currentEntry.resourceType === resType
              ? this.currentEntry.thresholdPct
              : undefined;
          this.currentEntry = {
            type: 'item',
            itemId: def.id,
            ...(resType
              ? {
                  resourceType: resType,
                  thresholdPct: clampAutoPotionPct(keepPct, defaultPct),
                }
              : {}),
          };
          this.callbacks.onUpdateSlot(this.activeSlotIndex, this.currentEntry);
          this.render();
        });
        this.listEl.appendChild(card);
      }
    }

    this.clearBtn.classList.toggle('hidden', this.currentEntry === null);
    this.renderThresholdControls();
  }

  private renderThresholdControls(): void {
    const entry = this.currentEntry;
    if (!entry || entry.type !== 'item' || !entry.resourceType) {
      this.thresholdSection.classList.add('hidden');
      return;
    }

    const isFp = entry.resourceType === 'fp';
    const pct = clampAutoPotionPct(entry.thresholdPct, isFp ? 40 : 60);
    this.thresholdSection.classList.remove('hidden');
    this.thresholdSection.classList.toggle('is-fp', isFp);
    this.thresholdSection.classList.toggle('is-hp', !isFp);
    this.thresholdTitleEl.textContent = isFp ? 'Use when FP/MP ≤' : 'Use when HP ≤';
    this.thresholdValEl.textContent = `${pct}%`;
    this.thresholdSlider.value = `${pct}`;

    for (const btn of this.presetBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.pct) === pct);
    }
  }
}
