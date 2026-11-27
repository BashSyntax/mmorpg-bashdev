import { formatItemStatSummary, getItemDef, type EquipSlot } from '../systems/Items';
import { JOB_CURVES, type ActionResult, type ProgressionSystem } from '../systems/ProgressionSystem';
import { renderIconHtml } from './IconMapper';

export interface InventoryModalCallbacks {
  onUseSlot: (uid: string) => ActionResult;
  onUnequipSlot: (slot: EquipSlot) => ActionResult;
  onResetSave: () => void;
  onClose: () => void;
}

/**
 * Single-Character JRPG Character, Equipment & Inventory Modal (`I` or `C` key).
 * Uses illustrated 4x4 pixel-art icons from IconMapper across Gold, Gear, and Bag Grid.
 */
export class InventoryModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private feedbackText = '';
  private feedbackIsError = false;
  private confirmResetPending = false;

  private readonly goldEl: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly equipEl: HTMLElement;
  private readonly bagEl: HTMLElement;
  private readonly bagCountEl: HTMLElement;
  private readonly feedbackEl: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: InventoryModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay hidden';
    this.root.id = 'inventory-modal';
    this.root.innerHTML = `
      <div class="inv-window" role="dialog" aria-modal="true" aria-label="Character, Equipment and Inventory">
        <div class="inv-header">
          <div class="inv-title-group">
            <span class="inv-crest">◆</span>
            <h2 class="inv-title">CHARACTER &amp; INVENTORY</h2>
          </div>
          <div class="inv-header-right">
            <div class="inv-gold-pill" id="inv-gold-display">
              ${renderIconHtml('gold', 'inv-gold-icon')}
              <span id="inv-gold-val">0</span>
              <span class="gold-unit">GOLD</span>
            </div>
            <button class="inv-close-btn" id="inv-close-btn" title="Close (I / C / Esc)">✕</button>
          </div>
        </div>

        <div class="inv-body">
          <div class="inv-left-col">
            <div class="inv-section-label">CHARACTER STATS</div>
            <div class="inv-stats-card" id="inv-stats-card"></div>

            <div class="inv-section-label">EQUIPPED GEAR</div>
            <div class="inv-equip-slots" id="inv-equip-slots"></div>
          </div>

          <div class="inv-right-col">
            <div class="inv-bag-header">
              <div class="inv-section-label">ADVENTURER BAG</div>
              <span class="inv-bag-count" id="inv-bag-count">0 items</span>
            </div>
            <div class="inv-bag-grid" id="inv-bag-grid"></div>
          </div>
        </div>

        <div class="inv-footer">
          <div class="inv-feedback" id="inv-feedback">Click an item to Use or Equip · Click Equipped gear to Unequip</div>
          <div class="inv-footer-actions">
            <button class="inv-reset-btn" id="inv-reset-save-btn" title="Delete save and return to Character Select">New Character / Reset Save</button>
          </div>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.goldEl = this.root.querySelector('#inv-gold-val')!;
    this.statsEl = this.root.querySelector('#inv-stats-card')!;
    this.equipEl = this.root.querySelector('#inv-equip-slots')!;
    this.bagEl = this.root.querySelector('#inv-bag-grid')!;
    this.bagCountEl = this.root.querySelector('#inv-bag-count')!;
    this.feedbackEl = this.root.querySelector('#inv-feedback')!;
    this.resetBtn = this.root.querySelector('#inv-reset-save-btn')!;

    this.root.querySelector('#inv-close-btn')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) {
        this.close();
        this.callbacks.onClose();
      }
    });

    this.resetBtn.addEventListener('click', () => {
      if (!this.confirmResetPending) {
        this.confirmResetPending = true;
        this.resetBtn.textContent = 'Confirm Reset Save?';
        this.resetBtn.classList.add('confirm-armed');
        return;
      }
      this.confirmResetPending = false;
      this.resetBtn.textContent = 'New Character / Reset Save';
      this.resetBtn.classList.remove('confirm-armed');
      this.close();
      this.callbacks.onResetSave();
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.confirmResetPending = false;
    this.resetBtn.textContent = 'New Character / Reset Save';
    this.resetBtn.classList.remove('confirm-armed');
    this.feedbackText = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.confirmResetPending = false;
    this.resetBtn.textContent = 'New Character / Reset Save';
    this.resetBtn.classList.remove('confirm-armed');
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

  setFeedback(text: string, isError: boolean): void {
    this.feedbackText = text;
    this.feedbackIsError = isError;
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('is-error', isError);
    this.feedbackEl.classList.toggle('is-ok', !isError && text.length > 0);
  }

  render(): void {
    if (!this.isOpen) return;
    const ch = this.progression.character;
    if (!ch) return;

    this.goldEl.textContent = `${this.progression.gold}`;

    const jobLabel = JOB_CURVES[ch.role].classLabel;
    const expPct = ch.expToNextLevel > 0 ? Math.min(100, (ch.exp / ch.expToNextLevel) * 100) : 100;
    const bonusSpan = (val: number) => (val > 0 ? `<span class="stat-bonus">(+${val})</span>` : '');
    const critPct = Math.round((0.14 + ch.critRateBonus) * 100);
    const spdPct = Math.round(ch.moveSpeedMult * 100);

    this.statsEl.innerHTML = `
      <div class="inv-char-banner">
        <div class="inv-char-id-wrap">
          ${renderIconHtml(`class_${ch.role}`, 'inv-avatar-icon')}
          <div>
            <div class="inv-char-name">${ch.name}</div>
            <div class="inv-char-job">${jobLabel}</div>
          </div>
        </div>
        <div class="inv-lvl-badge">LVL ${ch.level}</div>
      </div>
      <div class="inv-exp-mini">
        <div class="inv-exp-track">
          <div class="inv-exp-fill" style="width:${expPct.toFixed(1)}%"></div>
        </div>
        <div class="inv-exp-text">EXP ${ch.exp} / ${ch.expToNextLevel}</div>
      </div>
      <div class="inv-stat-grid">
        <div class="inv-stat-row">
          <span class="stat-key">HP</span>
          <span class="stat-val stat-hp">${Math.ceil(ch.hp)} / ${ch.maxHp} ${bonusSpan(ch.bonusMaxHp)}</span>
        </div>
        <div class="inv-stat-row">
          <span class="stat-key">MP</span>
          <span class="stat-val stat-mp">${Math.floor(ch.mp)} / ${ch.maxMp} ${bonusSpan(ch.bonusMaxMp)}</span>
        </div>
        <div class="inv-stat-row">
          <span class="stat-key">ATK</span>
          <span class="stat-val stat-atk">${ch.atk} ${bonusSpan(ch.bonusAtk)}</span>
        </div>
        <div class="inv-stat-row">
          <span class="stat-key">DEF</span>
          <span class="stat-val stat-def">${ch.def} ${bonusSpan(ch.bonusDef)}</span>
        </div>
        <div class="inv-stat-row">
          <span class="stat-key">CRIT / SPD</span>
          <span class="stat-val">${critPct}% · ${spdPct}%</span>
        </div>
      </div>
    `;

    // Equipped Weapon & Armor Slots
    this.equipEl.innerHTML = '';
    const equipDefs: Array<{ slot: EquipSlot; label: string; emptyIcon: string }> = [
      { slot: 'weapon', label: 'WEAPON', emptyIcon: 'slot_weapon_empty' },
      { slot: 'armor', label: 'ARMOR', emptyIcon: 'slot_armor_empty' },
    ];
    for (const eq of equipDefs) {
      const equippedId = ch.equipment[eq.slot];
      const def = equippedId ? getItemDef(equippedId) : null;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `inv-equip-slot ${def ? `rarity-${def.rarity} has-item` : 'is-empty'}`;
      card.title = def ? `Click to unequip ${def.name}` : `No ${eq.label.toLowerCase()} equipped`;
      card.innerHTML = def
        ? `
          <div class="equip-slot-icon">${renderIconHtml(def.iconId, 'inv-item-sprite')}</div>
          <div class="equip-slot-info">
            <div class="equip-slot-type">${eq.label}</div>
            <div class="equip-slot-name">${def.name}</div>
            <div class="equip-slot-stats">${formatItemStatSummary(def)}</div>
          </div>
          <span class="equip-unequip-tag">UNEQUIP</span>
        `
        : `
          <div class="equip-slot-icon muted">${renderIconHtml(eq.emptyIcon, 'inv-item-sprite')}</div>
          <div class="equip-slot-info">
            <div class="equip-slot-type">${eq.label}</div>
            <div class="equip-slot-empty">Empty Slot</div>
          </div>
        `;
      if (def) {
        card.addEventListener('click', () => {
          const res = this.callbacks.onUnequipSlot(eq.slot);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
      }
      this.equipEl.appendChild(card);
    }

    // Bag Grid
    const slots = this.progression.inventory;
    this.bagCountEl.textContent = `${slots.length} slot${slots.length === 1 ? '' : 's'}`;
    this.bagEl.innerHTML = '';

    if (slots.length === 0) {
      this.bagEl.innerHTML = `<div class="inv-bag-empty">Bag is empty. Defeat Goblins or the Orc Boss for loot!</div>`;
    } else {
      for (const slot of slots) {
        const def = getItemDef(slot.itemId);
        if (!def) continue;
        const wrongRole = Boolean(def.roleRestriction && def.roleRestriction !== ch.role);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `inv-bag-item rarity-${def.rarity} ${wrongRole ? 'role-mismatch' : ''}`;
        btn.dataset.itemId = def.id;
        btn.title = `${def.name} — ${def.description}`;

        const roleTag = def.roleRestriction
          ? `<span class="bag-role-tag">${JOB_CURVES[def.roleRestriction].classLabel}</span>`
          : def.category === 'consumable'
            ? `<span class="bag-role-tag tag-use">USE</span>`
            : `<span class="bag-role-tag">ANY</span>`;

        const qtyBadge =
          slot.quantity > 1 || def.stackable ? `<span class="bag-qty">×${slot.quantity}</span>` : '';

        btn.innerHTML = `
          <div class="bag-item-top">
            ${renderIconHtml(def.iconId, 'bag-sprite-icon')}
            <div class="bag-badges">
              ${roleTag}
              ${qtyBadge}
            </div>
          </div>
          <div class="bag-item-name">${def.name}</div>
          <div class="bag-item-stat">${formatItemStatSummary(def)}</div>
        `;

        btn.addEventListener('click', () => {
          const res = this.callbacks.onUseSlot(slot.uid);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
        this.bagEl.appendChild(btn);
      }
    }

    if (!this.feedbackText) {
      this.feedbackEl.textContent = 'Click an item to Use or Equip · Click Equipped gear to Unequip';
      this.feedbackEl.classList.remove('is-error', 'is-ok');
    } else {
      this.feedbackEl.textContent = this.feedbackText;
      this.feedbackEl.classList.toggle('is-error', this.feedbackIsError);
      this.feedbackEl.classList.toggle('is-ok', !this.feedbackIsError);
    }
  }
}
