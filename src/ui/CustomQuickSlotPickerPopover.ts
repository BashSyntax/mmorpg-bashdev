import type { Player } from '../entities/Player';
import {
  formatKeyCodeLabel,
  RESERVED_CUSTOM_KEYCODES,
  type CustomQuickSlotContent,
} from '../systems/AutoSettings';
import { canClassEquipItem, getItemDef, ITEM_CATALOG } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillsForClass } from '../systems/SkillsSystem';
import { renderIconHtml } from './IconMapper';

export interface CustomQuickSlotPickerCallbacks {
  onAssignContent: (slotIndex: number, content: CustomQuickSlotContent | null) => void;
  onRebindKey: (slotIndex: number, keyCode: string, keyLabel: string) => void;
  onShowToast?: (message: string, variant?: 'info' | 'danger') => void;
}

type CustomPickerTab = 'items' | 'skills' | 'equip';

/**
 * Shared Desktop & Mobile Glassmorphism Quick-Slot Picker + PC Keybind Rebinder.
 * Supports Items (consumables), Skills (learned Active Skills), and Equip (quick-swap gear).
 */
export class CustomQuickSlotPickerPopover {
  private readonly backdrop: HTMLDivElement;
  private readonly root: HTMLDivElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly keyRowEl: HTMLDivElement;
  private readonly keyBadgeEl: HTMLElement;
  private readonly changeKeyBtn: HTMLButtonElement;
  private readonly keyHintEl: HTMLSpanElement;
  private readonly tabItemsBtn: HTMLButtonElement;
  private readonly tabSkillsBtn: HTMLButtonElement;
  private readonly tabEquipBtn: HTMLButtonElement;
  private readonly listEl: HTMLDivElement;
  private readonly clearBtn: HTMLButtonElement;

  private isOpen = false;
  private isListeningKey = false;
  private activeSlotIndex = -1;
  private activeTab: CustomPickerTab = 'items';
  private activePlayer: Player | null = null;
  private activeProgression: ProgressionSystem | null = null;

  constructor(
    parent: HTMLElement,
    private readonly callbacks: CustomQuickSlotPickerCallbacks,
  ) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'auto-picker-backdrop hidden';
    this.backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.close();
    });
    parent.appendChild(this.backdrop);

    this.root = document.createElement('div');
    this.root.className = 'auto-picker-popover cqs-picker-popover hidden';
    this.root.id = 'custom-quick-slot-picker';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Configure Custom Quick-Slot');
    this.root.innerHTML = `
      <div class="auto-picker-head">
        <span class="auto-picker-title" id="cqs-picker-title">Custom Slot 1</span>
        <button class="auto-picker-close" id="cqs-picker-close" type="button" aria-label="Close">✕</button>
      </div>

      <!-- PC ONLY: Custom Keybind Rebind Row -->
      <div class="cqs-keybind-row kb-only" id="cqs-keybind-row">
        <div class="cqs-keybind-left">
          <span class="cqs-keybind-lbl">Shortcut:</span>
          <kbd class="cqs-keybind-badge" id="cqs-keybind-badge">5</kbd>
        </div>
        <button class="cqs-rebind-btn" id="cqs-rebind-btn" type="button">Change Key</button>
        <span class="cqs-rebind-hint hidden" id="cqs-rebind-hint">Press any key... (Esc to cancel)</span>
      </div>

      <div class="cqs-picker-tabs" role="tablist">
        <button class="auto-picker-tab is-active" id="cqs-tab-items" type="button" role="tab" aria-selected="true">🧪 Items</button>
        <button class="auto-picker-tab" id="cqs-tab-skills" type="button" role="tab" aria-selected="false">⚔️ Skills</button>
        <button class="auto-picker-tab" id="cqs-tab-equip" type="button" role="tab" aria-selected="false">🛡️ Equip</button>
      </div>

      <div class="auto-picker-list" id="cqs-picker-list"></div>

      <div class="auto-picker-foot">
        <button class="auto-picker-clear" id="cqs-picker-clear" type="button">✕ Clear Slot</button>
        <button class="auto-picker-done" id="cqs-picker-done" type="button">Done</button>
      </div>
    `;

    parent.appendChild(this.root);

    this.titleEl = this.root.querySelector('#cqs-picker-title')!;
    this.keyRowEl = this.root.querySelector('#cqs-keybind-row')!;
    this.keyBadgeEl = this.root.querySelector('#cqs-keybind-badge')!;
    this.changeKeyBtn = this.root.querySelector('#cqs-rebind-btn')!;
    this.keyHintEl = this.root.querySelector('#cqs-rebind-hint')!;
    this.tabItemsBtn = this.root.querySelector('#cqs-tab-items')!;
    this.tabSkillsBtn = this.root.querySelector('#cqs-tab-skills')!;
    this.tabEquipBtn = this.root.querySelector('#cqs-tab-equip')!;
    this.listEl = this.root.querySelector('#cqs-picker-list')!;
    this.clearBtn = this.root.querySelector('#cqs-picker-clear')!;

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => e.stopPropagation());

    this.root.querySelector('#cqs-picker-close')!.addEventListener('click', () => this.close());
    this.root.querySelector('#cqs-picker-done')!.addEventListener('click', () => this.close());

    this.tabItemsBtn.addEventListener('click', () => {
      this.activeTab = 'items';
      this.render();
    });
    this.tabSkillsBtn.addEventListener('click', () => {
      this.activeTab = 'skills';
      this.render();
    });
    this.tabEquipBtn.addEventListener('click', () => {
      this.activeTab = 'equip';
      this.render();
    });

    this.clearBtn.addEventListener('click', () => {
      if (this.activeSlotIndex < 0) return;
      this.callbacks.onAssignContent(this.activeSlotIndex, null);
      this.close();
    });

    this.changeKeyBtn.addEventListener('click', () => {
      this.setListeningKey(!this.isListeningKey);
    });

    window.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        if (!this.isOpen) return;
        if (this.isListeningKey) {
          e.preventDefault();
          e.stopPropagation();
          if (e.code === 'Escape') {
            this.setListeningKey(false);
            return;
          }
          if (RESERVED_CUSTOM_KEYCODES.has(e.code)) {
            this.callbacks.onShowToast?.(
              `Key [${formatKeyCodeLabel(e.code)}] is reserved for core controls!`,
              'danger',
            );
            return;
          }
          const label = formatKeyCodeLabel(e.code);
          this.setListeningKey(false);
          this.callbacks.onRebindKey(this.activeSlotIndex, e.code, label);
          this.render();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.close();
        }
      },
      true,
    );
  }

  get openState(): boolean {
    return this.isOpen;
  }

  private setListeningKey(listening: boolean): void {
    this.isListeningKey = listening;
    this.keyRowEl.classList.toggle('is-listening', listening);
    this.changeKeyBtn.classList.toggle('hidden', listening);
    this.keyHintEl.classList.toggle('hidden', !listening);
  }

  open(slotIndex: number, player: Player, progression: ProgressionSystem): void {
    this.activeSlotIndex = slotIndex;
    this.activePlayer = player;
    this.activeProgression = progression;
    this.setListeningKey(false);

    const slot = progression.getAutoSettings().customQuickSlots.slots[slotIndex];
    if (slot?.content?.type === 'skill') this.activeTab = 'skills';
    else if (slot?.content?.type === 'equip') this.activeTab = 'equip';
    else this.activeTab = 'items';

    this.titleEl.textContent = `Custom Slot ${slotIndex + 1}`;
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.setListeningKey(false);
    this.isOpen = false;
    this.activeSlotIndex = -1;
    this.backdrop.classList.add('hidden');
    this.root.classList.add('hidden');
  }

  private render(): void {
    if (!this.activePlayer || !this.activeProgression || this.activeSlotIndex < 0) return;
    const player = this.activePlayer;
    const progression = this.activeProgression;
    const cfg = progression.getAutoSettings().customQuickSlots;
    const curSlot = cfg.slots[this.activeSlotIndex];
    const curContent = curSlot?.content ?? null;

    this.keyBadgeEl.textContent = curSlot?.keyLabel ?? `${this.activeSlotIndex + 5}`;

    this.tabItemsBtn.classList.toggle('is-active', this.activeTab === 'items');
    this.tabItemsBtn.setAttribute('aria-selected', this.activeTab === 'items' ? 'true' : 'false');
    this.tabSkillsBtn.classList.toggle('is-active', this.activeTab === 'skills');
    this.tabSkillsBtn.setAttribute('aria-selected', this.activeTab === 'skills' ? 'true' : 'false');
    this.tabEquipBtn.classList.toggle('is-active', this.activeTab === 'equip');
    this.tabEquipBtn.setAttribute('aria-selected', this.activeTab === 'equip' ? 'true' : 'false');

    this.listEl.innerHTML = '';

    if (this.activeTab === 'items') {
      const qtyByItemId = new Map<string, number>();
      for (const stack of progression.inventory) {
        qtyByItemId.set(stack.itemId, (qtyByItemId.get(stack.itemId) ?? 0) + stack.quantity);
      }
      const consumables = Object.values(ITEM_CATALOG)
        .filter((d) => d.category === 'consumable')
        .sort((a, b) => (qtyByItemId.get(b.id) ?? 0) - (qtyByItemId.get(a.id) ?? 0));

      for (const def of consumables) {
        const qty = qtyByItemId.get(def.id) ?? 0;
        const isSelected = curContent?.type === 'item' && curContent.itemId === def.id;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `auto-picker-item${isSelected ? ' is-selected' : ''}${qty <= 0 ? ' is-zero-qty' : ''}`;
        card.innerHTML = `
          ${renderIconHtml(def.iconId, 'auto-picker-icon')}
          <div class="auto-picker-meta">
            <div class="auto-picker-name">${def.name}</div>
            <div class="auto-picker-sub">${def.description}</div>
          </div>
          <span class="auto-picker-qty">×${qty}</span>
        `;
        card.addEventListener('click', () => {
          this.callbacks.onAssignContent(this.activeSlotIndex, { type: 'item', itemId: def.id });
          this.close();
        });
        this.listEl.appendChild(card);
      }
    } else if (this.activeTab === 'skills') {
      const actives = getSkillsForClass(player.role).filter((s) => s.kind === 'active');
      for (const sk of actives) {
        const skillLvl = player.getSkillLevel(sk.id);
        const isLearned = player.level >= sk.unlockLevel && skillLvl >= 1;
        const isSelected = curContent?.type === 'skill' && curContent.skillId === sk.id;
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
            this.callbacks.onAssignContent(this.activeSlotIndex, { type: 'skill', skillId: sk.id });
            this.close();
          });
        }
        this.listEl.appendChild(card);
      }
    } else {
      // Equip tab: all equippable gear currently worn OR in inventory for this class
      const equippedIds = new Set<string>();
      const ch = progression.character;
      if (ch) {
        for (const id of Object.values(ch.equipment)) {
          if (id) equippedIds.add(id);
        }
      }
      const seenIds = new Set<string>();
      const gearList: Array<{ id: string; equipped: boolean; enhance: number }> = [];

      for (const id of equippedIds) {
        const def = getItemDef(id);
        if (def && def.slot && canClassEquipItem(def, player.role)) {
          seenIds.add(id);
          const enh = ch?.equipmentEnhance?.[def.slot] ?? 0;
          gearList.push({ id, equipped: true, enhance: enh });
        }
      }
      for (const stack of progression.inventory) {
        if (seenIds.has(stack.itemId)) continue;
        const def = getItemDef(stack.itemId);
        if (def && def.slot && canClassEquipItem(def, player.role)) {
          seenIds.add(stack.itemId);
          gearList.push({ id: stack.itemId, equipped: false, enhance: stack.enhanceLevel ?? 0 });
        }
      }

      if (gearList.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'cqs-empty-note';
        empty.textContent = 'No equippable gear found in your bag.';
        this.listEl.appendChild(empty);
      } else {
        for (const g of gearList) {
          const def = getItemDef(g.id)!;
          const isSelected = curContent?.type === 'equip' && curContent.itemId === g.id;
          const enhStr = g.enhance > 0 ? ` +${g.enhance}` : '';
          const card = document.createElement('button');
          card.type = 'button';
          card.className = `auto-picker-item${isSelected ? ' is-selected' : ''}`;
          card.innerHTML = `
            ${renderIconHtml(def.iconId, 'auto-picker-icon')}
            <div class="auto-picker-meta">
              <div class="auto-picker-name">${def.name}${enhStr}</div>
              <div class="auto-picker-sub">${def.slot?.toUpperCase()} · ${def.rarity.toUpperCase()}</div>
            </div>
            ${g.equipped ? '<span class="auto-picker-tag tag-basic">EQ</span>' : '<span class="auto-picker-tag tag-skill">BAG</span>'}
          `;
          card.addEventListener('click', () => {
            this.callbacks.onAssignContent(this.activeSlotIndex, { type: 'equip', itemId: def.id });
            this.close();
          });
          this.listEl.appendChild(card);
        }
      }
    }

    this.clearBtn.classList.toggle('hidden', curContent === null);
  }
}
