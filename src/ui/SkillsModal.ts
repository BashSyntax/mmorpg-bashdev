import type {
  ActionResult,
  ProgressionSystem,
  SkillResetResult,
  SkillUpgradeResult,
} from '../systems/ProgressionSystem';
import {
  getScaledSkillStats,
  getSkillDef,
  getSkillsForClass,
  MAX_SKILL_LEVEL,
  SKILL_RESET_GOLD_COST,
} from '../systems/SkillsSystem';
import type { ModalTabId } from './EquipmentModal';
import { renderIconHtml } from './IconMapper';

export interface SkillsModalCallbacks {
  onAssignActive: (slotIndex: 0 | 1 | 2, skillId: string | null) => ActionResult;
  onAssignPassive: (slotIndex: 0 | 1, skillId: string | null) => ActionResult;
  onUpgradeSkill: (skillId: string) => SkillUpgradeResult;
  onResetSkills: () => SkillResetResult;
  onSwitchTab?: (tab: ModalTabId) => void;
  onClose: () => void;
}

const ACTIVE_KEYS: readonly string[] = ['K', 'L', 'U'];
const ACTIVE_TITLES: readonly string[] = ['SKILL 1', 'SKILL 2', 'ULTIMATE'];

/**
 * Class Skills, Upgrades & Loadout Modal (`V` key).
 * Shows available Skill Points, Reset Skills (200G), 3 Active Skill Slots (K/L/U),
 * 2 Passive Skill Slots, and all class skills with Lv. 0/10 -> 10/10 MAX upgrades
 * and live Current -> Next Level combat stat previews.
 */
export class SkillsModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private feedbackText = '';
  private feedbackIsError = false;
  private flashSkillId: string | null = null;
  private flashTimer: number | null = null;

  private readonly activeSlotsEl: HTMLElement;
  private readonly passiveSlotsEl: HTMLElement;
  private readonly skillListEl: HTMLElement;
  private readonly classHeaderEl: HTMLElement;
  private readonly pointsPillEl: HTMLElement;
  private readonly pointsValEl: HTMLElement;
  private readonly resetBtnEl: HTMLButtonElement;
  private readonly tabBadgeEl: HTMLElement;
  private readonly feedbackEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: SkillsModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay hidden';
    this.root.id = 'skills-modal';
    this.root.innerHTML = `
      <div class="inv-window skills-window" role="dialog" aria-modal="true" aria-label="Class Skills Loadout">
        <nav class="md-menu-tabs" aria-label="Character Menus">
          <button class="md-menu-tab" data-tab="equipment" type="button">
            ${renderIconHtml('lion_shield', 'md-tab-icon')}
            <span>Character &amp; Equip</span><span class="kb-only"> [C]</span>
          </button>
          <button class="md-menu-tab" data-tab="inventory" type="button">
            ${renderIconHtml('bag', 'md-tab-icon')}
            <span>Inventory</span><span class="kb-only"> [I]</span>
          </button>
          <button class="md-menu-tab is-active" data-tab="skills" type="button">
            ${renderIconHtml('arcane_focus', 'md-tab-icon')}
            <span>Skills</span><span class="kb-only"> [V]</span>
            <span class="sk-tab-sp-badge hidden" id="sk-tab-sp-badge">0</span>
          </button>
        </nav>
        <div class="inv-header sk-header">
          <div class="inv-title-group">
            <span class="inv-crest">◆</span>
            <h2 class="inv-title">SKILLS &amp; UPGRADES</h2>
            <span class="skills-class-pill" id="sk-class-pill">WARRIOR · LV.1</span>
          </div>
          <div class="sk-header-right">
            <div class="sk-points-pill" id="sk-points-pill" title="Earn +1 Skill Point every Character Level-Up">
              <span class="sk-points-star" aria-hidden="true">✦</span>
              <span class="sk-points-text">Skill Points: <strong id="sk-points-val">0</strong></span>
            </div>
            <button
              class="sk-reset-btn"
              id="sk-reset-btn"
              type="button"
              title="Reset all skill upgrades and refund spent Skill Points (${SKILL_RESET_GOLD_COST}G)"
            >↻ Reset (${SKILL_RESET_GOLD_COST}G)</button>
            <button class="inv-close-btn" id="sk-close-btn" title="Close (V / Esc)">✕</button>
          </div>
        </div>

        <div class="skills-loadout-strip">
          <div class="skills-slot-group">
            <div class="inv-section-label">ACTIVE SLOTS (3)</div>
            <div class="skills-slots-row" id="sk-active-slots"></div>
          </div>
          <div class="skills-slot-group">
            <div class="inv-section-label">PASSIVE SLOTS (2)</div>
            <div class="skills-slots-row" id="sk-passive-slots"></div>
          </div>
        </div>

        <div class="skills-catalog-body">
          <div class="inv-section-label">CLASS SKILLBOOK · UPGRADE ACTIVE SKILLS (MAX LV. ${MAX_SKILL_LEVEL})</div>
          <div class="skills-catalog-grid" id="sk-catalog-grid"></div>
        </div>

        <div class="inv-footer">
          <div class="inv-feedback" id="sk-feedback">Earn +1 Skill Point per Level-Up. Upgrade active skills up to Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL} MAX.</div>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.activeSlotsEl = this.root.querySelector('#sk-active-slots')!;
    this.passiveSlotsEl = this.root.querySelector('#sk-passive-slots')!;
    this.skillListEl = this.root.querySelector('#sk-catalog-grid')!;
    this.classHeaderEl = this.root.querySelector('#sk-class-pill')!;
    this.pointsPillEl = this.root.querySelector('#sk-points-pill')!;
    this.pointsValEl = this.root.querySelector('#sk-points-val')!;
    this.resetBtnEl = this.root.querySelector('#sk-reset-btn')!;
    this.tabBadgeEl = this.root.querySelector('#sk-tab-sp-badge')!;
    this.feedbackEl = this.root.querySelector('#sk-feedback')!;

    this.root.querySelector('#sk-close-btn')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.resetBtnEl.addEventListener('click', () => {
      const res = this.callbacks.onResetSkills();
      this.setFeedback(res.message, !res.ok);
      this.render();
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
        if (tab && tab !== 'skills') {
          this.callbacks.onSwitchTab?.(tab);
        }
      });
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.feedbackText = '';
    this.flashSkillId = null;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
    if (this.flashTimer !== null) {
      window.clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
  }

  toggle(): boolean {
    if (this.isOpen) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  private setFeedback(text: string, isError: boolean): void {
    this.feedbackText = text;
    this.feedbackIsError = isError;
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('is-error', isError);
    this.feedbackEl.classList.toggle('is-ok', !isError && text.length > 0);
  }

  private triggerUpgradeFlash(skillId: string): void {
    this.flashSkillId = skillId;
    if (this.flashTimer !== null) {
      window.clearTimeout(this.flashTimer);
    }
    this.flashTimer = window.setTimeout(() => {
      this.flashSkillId = null;
      this.flashTimer = null;
      const card = this.skillListEl.querySelector<HTMLElement>(`.sk-card[data-skill-id="${skillId}"]`);
      card?.classList.remove('sk-card-flash');
    }, 620);
  }

  render(): void {
    if (!this.isOpen) return;
    const ch = this.progression.character;
    if (!ch) return;

    const skillPoints = this.progression.getSkillPoints();
    const totalSpent = this.progression.getTotalSkillPointsSpent();

    this.classHeaderEl.textContent = `${ch.role.toUpperCase()} · LV.${ch.level}`;
    this.pointsValEl.textContent = `${skillPoints}`;
    this.pointsPillEl.classList.toggle('has-points', skillPoints > 0);

    if (skillPoints > 0) {
      this.tabBadgeEl.textContent = `${skillPoints}`;
      this.tabBadgeEl.classList.remove('hidden');
    } else {
      this.tabBadgeEl.classList.add('hidden');
    }

    const canReset = totalSpent > 0 && this.progression.gold >= SKILL_RESET_GOLD_COST;
    this.resetBtnEl.disabled = totalSpent <= 0;
    this.resetBtnEl.classList.toggle('can-reset', canReset);
    this.resetBtnEl.classList.toggle('no-gold', totalSpent > 0 && this.progression.gold < SKILL_RESET_GOLD_COST);
    this.resetBtnEl.title =
      totalSpent <= 0
        ? 'No Skill Points invested yet'
        : this.progression.gold < SKILL_RESET_GOLD_COST
          ? `Need ${SKILL_RESET_GOLD_COST}G to reset skills (Have ${this.progression.gold}G)`
          : `Refund ${totalSpent} spent Skill Point${totalSpent === 1 ? '' : 's'} for ${SKILL_RESET_GOLD_COST}G`;

    // 1. Render 3 Active Loadout Slots
    this.activeSlotsEl.innerHTML = '';
    ([0, 1, 2] as const).forEach((idx) => {
      const sk = getSkillDef(ch.activeSlots[idx]);
      const lvl = sk ? this.progression.getSkillLevel(sk.id) : 0;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `sk-loadout-slot ${sk ? 'filled' : 'empty'}`;
      el.title = sk
        ? `${sk.name} (Lv. ${lvl}/${MAX_SKILL_LEVEL}) — Click to clear slot`
        : `Empty ${ACTIVE_TITLES[idx]} slot`;
      const lvlTag =
        sk && lvl > 0
          ? `<span class="sk-slot-lvl ${lvl >= MAX_SKILL_LEVEL ? 'is-max' : ''}">${lvl >= MAX_SKILL_LEVEL ? 'MAX' : `Lv.${lvl}`}</span>`
          : '';
      el.innerHTML = `
        <span class="sk-slot-key">${ACTIVE_KEYS[idx]}</span>
        ${lvlTag}
        ${sk ? renderIconHtml(sk.iconId, 'sk-slot-icon') : '<span class="sk-slot-empty-dash">—</span>'}
        <span class="sk-slot-name">${sk ? sk.shortName : ACTIVE_TITLES[idx]}</span>
      `;
      if (sk) {
        el.addEventListener('click', () => {
          const res = this.callbacks.onAssignActive(idx, null);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
      }
      this.activeSlotsEl.appendChild(el);
    });

    // 2. Render 2 Passive Loadout Slots
    this.passiveSlotsEl.innerHTML = '';
    ([0, 1] as const).forEach((idx) => {
      const sk = getSkillDef(ch.passiveSlots[idx]);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `sk-loadout-slot is-passive ${sk ? 'filled' : 'empty'}`;
      el.title = sk ? `${sk.name} — Click to unequip passive` : `Empty Passive Slot ${idx + 1}`;
      el.innerHTML = `
        <span class="sk-slot-key">P${idx + 1}</span>
        ${sk ? renderIconHtml(sk.iconId, 'sk-slot-icon') : '<span class="sk-slot-empty-dash">—</span>'}
        <span class="sk-slot-name">${sk ? sk.shortName : `PASSIVE ${idx + 1}`}</span>
      `;
      if (sk) {
        el.addEventListener('click', () => {
          const res = this.callbacks.onAssignPassive(idx, null);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
      }
      this.passiveSlotsEl.appendChild(el);
    });

    // 3. Render Class Skillbook
    this.skillListEl.innerHTML = '';
    const skills = getSkillsForClass(ch.role);

    for (const sk of skills) {
      const unlocked = ch.level >= sk.unlockLevel;
      const activeIdx = ch.activeSlots.indexOf(sk.id);
      const passiveIdx = ch.passiveSlots.indexOf(sk.id);
      const isEquipped = activeIdx >= 0 || passiveIdx >= 0;
      const isActive = sk.kind === 'active';
      const upgradeLvl = isActive ? this.progression.getSkillLevel(sk.id) : 0;
      const isMaxed = isActive && upgradeLvl >= MAX_SKILL_LEVEL;
      const curStats = isActive ? getScaledSkillStats(sk.id, upgradeLvl) : null;
      const nextStats =
        isActive && !isMaxed ? getScaledSkillStats(sk.id, upgradeLvl + 1) : null;

      const card = document.createElement('div');
      card.dataset.skillId = sk.id;
      card.className = [
        'sk-card',
        unlocked ? 'unlocked' : 'locked',
        isEquipped ? 'equipped' : '',
        `kind-${sk.kind}`,
        isMaxed ? 'is-maxed' : '',
        this.flashSkillId === sk.id ? 'sk-card-flash' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const badgeText = !unlocked
        ? `LOCKED · LV.${sk.unlockLevel}`
        : sk.kind === 'passive'
          ? 'PASSIVE'
          : sk.isUltimate
            ? 'ULTIMATE'
            : 'ACTIVE';

      const liveCd = curStats ? curStats.cooldown.toFixed(1) : sk.cooldown.toFixed(1);
      const metaLine = isActive
        ? `${sk.mpCost} MP · ${liveCd}s CD${sk.unlockLevel > 1 ? ` · Unlocks Lv.${sk.unlockLevel}` : ' · Usable Lv.1'}`
        : `Always Active when slotted · Unlocks Lv.${sk.unlockLevel}`;

      // Active Skill Upgrade Progress + Stat Preview HTML
      let upgradeSectionHtml = '';
      if (isActive && curStats) {
        const pctWidth = Math.round((upgradeLvl / MAX_SKILL_LEVEL) * 100);
        const lvlPillText = isMaxed
          ? `★ MAX · ${MAX_SKILL_LEVEL} / ${MAX_SKILL_LEVEL}`
          : upgradeLvl === 0
            ? `Lv. 0 / ${MAX_SKILL_LEVEL} · Base`
            : `Lv. ${upgradeLvl} / ${MAX_SKILL_LEVEL}`;

        let previewHtml = '';
        if (nextStats) {
          const milestoneHtml = nextStats.milestonePerk
            ? `<span class="sk-milestone-chip">★ Lv.${upgradeLvl + 1}: ${nextStats.milestonePerk}</span>`
            : '';
          previewHtml = `
            <span class="sk-stat-pair">
              ${curStats.primaryLabel}: <b>${curStats.effectivePct}%${curStats.primarySuffix}</b>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">${nextStats.effectivePct}%${nextStats.primarySuffix}</strong>
            </span>
            <span class="sk-stat-sep">|</span>
            <span class="sk-stat-pair">
              CD: <b>${curStats.cooldown.toFixed(1)}s</b>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">${nextStats.cooldown.toFixed(1)}s</strong>
            </span>
            ${milestoneHtml}
          `;
        } else {
          const maxBonusParts: string[] = [];
          if (curStats.areaMult > 1) {
            maxBonusParts.push(`+${Math.round((curStats.areaMult - 1) * 100)}% Area`);
          }
          if (curStats.bonusDurationSec > 0 && curStats.durationLabel) {
            maxBonusParts.push(`+${curStats.bonusDurationSec}s ${curStats.durationLabel}`);
          }
          if (curStats.bonusCritChance > 0) {
            maxBonusParts.push(`+${Math.round(curStats.bonusCritChance * 100)}% Crit`);
          }
          const maxBonusHtml =
            maxBonusParts.length > 0
              ? `<span class="sk-milestone-chip is-max">★ ${maxBonusParts.join(' & ')}</span>`
              : '';
          previewHtml = `
            <span class="sk-stat-pair">
              ${curStats.primaryLabel}: <strong class="sk-max-val">${curStats.effectivePct}%${curStats.primarySuffix}</strong>
            </span>
            <span class="sk-stat-sep">|</span>
            <span class="sk-stat-pair">
              CD: <strong class="sk-max-val">${curStats.cooldown.toFixed(1)}s</strong>
            </span>
            ${maxBonusHtml}
          `;
        }

        upgradeSectionHtml = `
          <div class="sk-upgrade-row">
            <span class="sk-lvl-pill ${isMaxed ? 'is-max' : upgradeLvl === 0 ? 'is-base' : ''}">${lvlPillText}</span>
            <div class="sk-progress-track" aria-label="Skill upgrade progress ${upgradeLvl} of ${MAX_SKILL_LEVEL}">
              <div class="sk-progress-fill ${isMaxed ? 'is-max' : ''}" style="width:${pctWidth}%"></div>
            </div>
          </div>
          <div class="sk-stat-preview">${previewHtml}</div>
        `;
      }

      card.innerHTML = `
        <div class="sk-card-icon-wrap">${renderIconHtml(sk.iconId, 'sk-card-icon')}</div>
        <div class="sk-card-info">
          <div class="sk-card-top">
            <span class="sk-card-name">${sk.name}</span>
            <span class="sk-card-badge ${!unlocked ? 'badge-locked' : sk.isUltimate ? 'badge-ult' : sk.kind === 'passive' ? 'badge-passive' : 'badge-active'}">${badgeText}</span>
          </div>
          <div class="sk-card-meta">${metaLine}</div>
          <div class="sk-card-desc">${sk.description}</div>
          ${upgradeSectionHtml}
          <div class="sk-card-actions"></div>
        </div>
      `;

      const actionsWrap = card.querySelector('.sk-card-actions')!;
      if (unlocked) {
        if (isActive) {
          // Ornate + Upgrade (1 Pt) button or golden MAXED pill
          if (isMaxed) {
            const maxPill = document.createElement('span');
            maxPill.className = 'sk-maxed-pill';
            maxPill.dataset.skillId = sk.id;
            maxPill.textContent = '★ MAXED';
            actionsWrap.appendChild(maxPill);
          } else {
            const canUpgrade = skillPoints > 0;
            const upBtn = document.createElement('button');
            upBtn.type = 'button';
            upBtn.dataset.upgradeSkill = sk.id;
            upBtn.className = `sk-upgrade-btn ${canUpgrade ? 'can-upgrade' : 'no-points'}`;
            upBtn.disabled = !canUpgrade;
            upBtn.textContent = '+ Upgrade (1 Pt)';
            upBtn.title = canUpgrade
              ? `Invest 1 Skill Point to upgrade ${sk.name} to Lv. ${upgradeLvl + 1}/${MAX_SKILL_LEVEL}`
              : 'Earn Skill Points by leveling up (+1 Skill Point per Level)';
            upBtn.addEventListener('click', () => {
              const res = this.callbacks.onUpgradeSkill(sk.id);
              this.setFeedback(res.message, !res.ok);
              if (res.ok) {
                this.triggerUpgradeFlash(sk.id);
              }
              this.render();
            });
            actionsWrap.appendChild(upBtn);
          }

          const slotDivider = document.createElement('span');
          slotDivider.className = 'sk-actions-sep';
          actionsWrap.appendChild(slotDivider);

          ([0, 1, 2] as const).forEach((slotIdx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const inThisSlot = ch.activeSlots[slotIdx] === sk.id;
            btn.className = `sk-assign-btn ${inThisSlot ? 'is-assigned' : ''}`;
            btn.textContent = inThisSlot ? `✓ [${ACTIVE_KEYS[slotIdx]}]` : `Slot ${ACTIVE_KEYS[slotIdx]}`;
            btn.addEventListener('click', () => {
              const res = this.callbacks.onAssignActive(slotIdx, inThisSlot ? null : sk.id);
              this.setFeedback(res.message, !res.ok);
              this.render();
            });
            actionsWrap.appendChild(btn);
          });
        } else {
          ([0, 1] as const).forEach((slotIdx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const inThisSlot = ch.passiveSlots[slotIdx] === sk.id;
            btn.className = `sk-assign-btn ${inThisSlot ? 'is-assigned' : ''}`;
            btn.textContent = inThisSlot ? `✓ Passive ${slotIdx + 1}` : `Passive ${slotIdx + 1}`;
            btn.addEventListener('click', () => {
              const res = this.callbacks.onAssignPassive(slotIdx, inThisSlot ? null : sk.id);
              this.setFeedback(res.message, !res.ok);
              this.render();
            });
            actionsWrap.appendChild(btn);
          });
        }
      }

      this.skillListEl.appendChild(card);
    }

    if (!this.feedbackText) {
      this.feedbackEl.textContent =
        skillPoints > 0
          ? `You have ${skillPoints} unspent Skill Point${skillPoints === 1 ? '' : 's'}! Click "+ Upgrade (1 Pt)" to empower your skills.`
          : `Earn +1 Skill Point every Level-Up. Max out any active skill at Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL}.`;
      this.feedbackEl.classList.remove('is-error', 'is-ok');
    } else {
      this.feedbackEl.textContent = this.feedbackText;
      this.feedbackEl.classList.toggle('is-error', this.feedbackIsError);
      this.feedbackEl.classList.toggle('is-ok', !this.feedbackIsError);
    }
  }
}
