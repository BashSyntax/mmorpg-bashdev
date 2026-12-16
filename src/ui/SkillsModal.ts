import type {
  ActionResult,
  ProgressionSystem,
  SkillResetResult,
  SkillUpgradeResult,
} from '../systems/ProgressionSystem';
import {
  getScaledPassiveEffects,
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
 * Class Skills, Learning, Upgrades & Loadout Modal (`V` key).
 * Supports upgrading BOTH Active AND Passive skills from Lv. 0/10 (Unlearned)
 * up to Lv. 10/10 (MAX) with staged Character Level requirements and live stat previews.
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
            <span>Skills</span><span class="kb-only"> [K]</span>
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
            <div class="sk-points-pill" id="sk-points-pill" title="1 Skill Point at Lv.1, +1 Skill Point every Character Level-Up">
              <span class="sk-points-star" aria-hidden="true">✦</span>
              <span class="sk-points-text">Skill Points: <strong id="sk-points-val">1</strong></span>
            </div>
            <button
              class="sk-reset-btn"
              id="sk-reset-btn"
              type="button"
              title="Reset all Active &amp; Passive skills to Lv. 0 and refund all Skill Points (${SKILL_RESET_GOLD_COST}G)"
            >↻ Reset (${SKILL_RESET_GOLD_COST}G)</button>
            <button class="inv-close-btn" id="sk-close-btn" title="Close (V / Esc)">✕</button>
          </div>
        </div>

        <div class="sk-guide-banner" id="sk-guide-banner" role="note" aria-label="Skill Level and Character Level Guide">
          <div class="sk-guide-row">
            <span class="sk-guide-key">• Skill Level (0–10):</span>
            <span class="sk-guide-text">Skills start at <b>Lv. 0 (Inactive)</b>. Upgrade to <b>Skill Lv. 1</b> to activate/use, up to <b>Lv. 10 (MAX)</b> to boost power &amp; reduce cooldown.</span>
          </div>
          <div class="sk-guide-row">
            <span class="sk-guide-key">• Char Level Req:</span>
            <span class="sk-guide-text">Each skill requires a minimum <b>Character Level</b> (<b>Req. Char Lv.</b>) to learn. Gain <b>+1 Skill Point</b> every Character Level.</span>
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
          <div class="inv-section-label">CLASS SKILLBOOK · ACTIVE &amp; PASSIVE SKILLS (LV. 0 → LV. ${MAX_SKILL_LEVEL} MAX)</div>
          <div class="skills-catalog-grid" id="sk-catalog-grid"></div>
        </div>

        <div class="inv-footer">
          <div class="inv-feedback" id="sk-feedback">Learn skills at Lv. 1+ to activate them. Earn +1 Skill Point every Character Level-Up!</div>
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
          : `Reset all skills to Lv. 0 and refund ${totalSpent} Skill Point${totalSpent === 1 ? '' : 's'} for ${SKILL_RESET_GOLD_COST}G`;

    // 1. Render 3 Active Loadout Slots
    this.activeSlotsEl.innerHTML = '';
    ([0, 1, 2] as const).forEach((idx) => {
      const sk = getSkillDef(ch.activeSlots[idx]);
      const lvl = sk ? this.progression.getSkillLevel(sk.id) : 0;
      const isLearned = Boolean(sk && ch.level >= sk.unlockLevel && lvl >= 1);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `sk-loadout-slot ${sk ? (isLearned ? 'filled' : 'filled is-unlearned') : 'empty'}`;
      el.title = sk
        ? isLearned
          ? `${sk.name} (Lv. ${lvl}/${MAX_SKILL_LEVEL}) — Click to clear slot`
          : `${sk.name} (Unlearned · Lv. 0/${MAX_SKILL_LEVEL})`
        : `Empty ${ACTIVE_TITLES[idx]} slot`;
      const lvlTag = sk
        ? isLearned
          ? `<span class="sk-slot-lvl ${lvl >= MAX_SKILL_LEVEL ? 'is-max' : ''}">${lvl >= MAX_SKILL_LEVEL ? 'MAX' : `Lv.${lvl}`}</span>`
          : `<span class="sk-slot-lvl is-unlearned">${ch.level < sk.unlockLevel ? `🔒L${sk.unlockLevel}` : '🔒'}</span>`
        : '';
      el.innerHTML = `
        <span class="sk-slot-key">${ACTIVE_KEYS[idx]}</span>
        ${lvlTag}
        ${sk ? renderIconHtml(sk.iconId, 'sk-slot-icon') : '<span class="sk-slot-empty-dash">—</span>'}
        <span class="sk-slot-name">${sk ? sk.shortName : ACTIVE_TITLES[idx]}</span>
      `;
      if (sk && isLearned) {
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
      const lvl = sk ? this.progression.getSkillLevel(sk.id) : 0;
      const isLearned = Boolean(sk && ch.level >= sk.unlockLevel && lvl >= 1);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `sk-loadout-slot is-passive ${sk && isLearned ? 'filled' : 'empty'}`;
      el.title =
        sk && isLearned
          ? `${sk.name} (Lv. ${lvl}/${MAX_SKILL_LEVEL}) — Click to unequip passive`
          : `Empty Passive Slot ${idx + 1}`;
      const lvlTag =
        sk && isLearned
          ? `<span class="sk-slot-lvl ${lvl >= MAX_SKILL_LEVEL ? 'is-max' : ''}">${lvl >= MAX_SKILL_LEVEL ? 'MAX' : `Lv.${lvl}`}</span>`
          : '';
      el.innerHTML = `
        <span class="sk-slot-key">P${idx + 1}</span>
        ${lvlTag}
        ${sk && isLearned ? renderIconHtml(sk.iconId, 'sk-slot-icon') : '<span class="sk-slot-empty-dash">—</span>'}
        <span class="sk-slot-name">${sk && isLearned ? sk.shortName : `PASSIVE ${idx + 1}`}</span>
      `;
      if (sk && isLearned) {
        el.addEventListener('click', () => {
          const res = this.callbacks.onAssignPassive(idx, null);
          this.setFeedback(res.message, !res.ok);
          this.render();
        });
      }
      this.passiveSlotsEl.appendChild(el);
    });

    // 3. Render Class Skillbook (ALL Active + Passive skills with Lv.0 -> Lv.10 MAX upgrades)
    this.skillListEl.innerHTML = '';
    const skills = getSkillsForClass(ch.role);

    for (const sk of skills) {
      const charLevelMet = ch.level >= sk.unlockLevel;
      const isActive = sk.kind === 'active';
      const upgradeLvl = this.progression.getSkillLevel(sk.id);
      const isLearned = upgradeLvl >= 1;
      const isMaxed = upgradeLvl >= MAX_SKILL_LEVEL;
      const activeIdx = ch.activeSlots.indexOf(sk.id);
      const passiveIdx = ch.passiveSlots.indexOf(sk.id);
      const isEquipped = isLearned && (activeIdx >= 0 || passiveIdx >= 0);

      const card = document.createElement('div');
      card.dataset.skillId = sk.id;
      card.className = [
        'sk-card',
        charLevelMet ? 'unlocked' : 'locked',
        isLearned ? 'is-learned' : 'is-unlearned',
        isEquipped ? 'equipped' : '',
        `kind-${sk.kind}`,
        isMaxed ? 'is-maxed' : '',
        this.flashSkillId === sk.id ? 'sk-card-flash' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const badgeText =
        sk.kind === 'passive' ? 'PASSIVE' : sk.isUltimate ? 'ULTIMATE' : 'ACTIVE';

      const reqPillHtml = charLevelMet
        ? `<span class="sk-req-pill is-met" title="Character Level requirement met">✓ Req. Char Lv. ${sk.unlockLevel}</span>`
        : `<span class="sk-req-pill is-locked" title="Reach Character Lv. ${sk.unlockLevel} to unlock">🔒 Req. Char Lv. ${sk.unlockLevel}</span>`;

      const curActiveStats = isActive ? getScaledSkillStats(sk.id, upgradeLvl) : null;
      const nextActiveStats =
        isActive && !isMaxed ? getScaledSkillStats(sk.id, upgradeLvl + 1) : null;
      const curPassiveStats = !isActive ? getScaledPassiveEffects(sk.id, upgradeLvl) : null;
      const nextPassiveStats =
        !isActive && !isMaxed ? getScaledPassiveEffects(sk.id, upgradeLvl + 1) : null;

      const liveCd = curActiveStats ? curActiveStats.cooldown.toFixed(1) : sk.cooldown.toFixed(1);
      const metaLine = isActive
        ? `${sk.mpCost} MP · ${liveCd}s CD`
        : `Passive Aura · Always active when learned & slotted`;

      // Explicit Skill Level pill + 10-step progress bar + Current -> Next stat preview
      const pctWidth = Math.round((upgradeLvl / MAX_SKILL_LEVEL) * 100);
      const lvlPillText = isMaxed
        ? `★ Skill Lv. ${MAX_SKILL_LEVEL} / ${MAX_SKILL_LEVEL} · MAX`
        : upgradeLvl === 0
          ? `Skill Lv. 0 / ${MAX_SKILL_LEVEL} · Inactive`
          : `Skill Lv. ${upgradeLvl} / ${MAX_SKILL_LEVEL} · Active`;

      let previewHtml = '';
      if (isActive && curActiveStats) {
        if (upgradeLvl === 0 && nextActiveStats) {
          previewHtml = `
            <span class="sk-stat-pair">
              <span class="sk-inactive-val">Inactive</span>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">Lv. 1: ${nextActiveStats.primaryLabel} ${nextActiveStats.effectivePct}%${nextActiveStats.primarySuffix} · CD ${nextActiveStats.cooldown.toFixed(1)}s</strong>
            </span>
          `;
        } else if (nextActiveStats) {
          const milestoneHtml = nextActiveStats.milestonePerk
            ? `<span class="sk-milestone-chip">★ Lv.${upgradeLvl + 1}: ${nextActiveStats.milestonePerk}</span>`
            : '';
          previewHtml = `
            <span class="sk-stat-pair">
              ${curActiveStats.primaryLabel}: <b>${curActiveStats.effectivePct}%${curActiveStats.primarySuffix}</b>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">${nextActiveStats.effectivePct}%${nextActiveStats.primarySuffix}</strong>
            </span>
            <span class="sk-stat-sep">|</span>
            <span class="sk-stat-pair">
              CD: <b>${curActiveStats.cooldown.toFixed(1)}s</b>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">${nextActiveStats.cooldown.toFixed(1)}s</strong>
            </span>
            ${milestoneHtml}
          `;
        } else {
          const maxBonusParts: string[] = [];
          if (curActiveStats.areaMult > 1) {
            maxBonusParts.push(`+${Math.round((curActiveStats.areaMult - 1) * 100)}% Area`);
          }
          if (curActiveStats.bonusDurationSec > 0 && curActiveStats.durationLabel) {
            maxBonusParts.push(`+${curActiveStats.bonusDurationSec}s ${curActiveStats.durationLabel}`);
          }
          if (curActiveStats.bonusCritChance > 0) {
            maxBonusParts.push(`+${Math.round(curActiveStats.bonusCritChance * 100)}% Crit`);
          }
          const maxBonusHtml =
            maxBonusParts.length > 0
              ? `<span class="sk-milestone-chip is-max">★ ${maxBonusParts.join(' & ')}</span>`
              : '';
          previewHtml = `
            <span class="sk-stat-pair">
              ${curActiveStats.primaryLabel}: <strong class="sk-max-val">${curActiveStats.effectivePct}%${curActiveStats.primarySuffix}</strong>
            </span>
            <span class="sk-stat-sep">|</span>
            <span class="sk-stat-pair">
              CD: <strong class="sk-max-val">${curActiveStats.cooldown.toFixed(1)}s</strong>
            </span>
            ${maxBonusHtml}
          `;
        }
      } else if (!isActive && curPassiveStats) {
        if (upgradeLvl === 0 && nextPassiveStats) {
          previewHtml = `
            <span class="sk-stat-pair">
              <span class="sk-inactive-val">Inactive</span>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">Lv. 1: ${nextPassiveStats.summary}</strong>
            </span>
          `;
        } else if (nextPassiveStats) {
          previewHtml = `
            <span class="sk-stat-pair">
              <b>${curPassiveStats.summary}</b>
              <span class="sk-arrow">→</span>
              <strong class="sk-next-val">${nextPassiveStats.summary}</strong>
            </span>
          `;
        } else {
          previewHtml = `
            <span class="sk-stat-pair">
              <strong class="sk-max-val">${curPassiveStats.summary}</strong>
            </span>
          `;
        }
      }

      const upgradeSectionHtml = `
        <div class="sk-upgrade-row">
          <span class="sk-lvl-pill ${isMaxed ? 'is-max' : upgradeLvl === 0 ? 'is-base' : ''}">${lvlPillText}</span>
          <div class="sk-progress-track" aria-label="Skill upgrade progress ${upgradeLvl} of ${MAX_SKILL_LEVEL}">
            <div class="sk-progress-fill ${isMaxed ? 'is-max' : ''}" style="width:${pctWidth}%"></div>
          </div>
        </div>
        <div class="sk-stat-preview">${previewHtml}</div>
      `;

      card.innerHTML = `
        <div class="sk-card-icon-wrap">${renderIconHtml(sk.iconId, 'sk-card-icon')}</div>
        <div class="sk-card-info">
          <div class="sk-card-top">
            <span class="sk-card-name">${sk.name}</span>
            <div class="sk-card-badges">
              ${reqPillHtml}
              <span class="sk-card-badge ${sk.isUltimate ? 'badge-ult' : sk.kind === 'passive' ? 'badge-passive' : 'badge-active'}">${badgeText}</span>
            </div>
          </div>
          <div class="sk-card-meta">${metaLine}</div>
          <div class="sk-card-desc">${sk.description}</div>
          ${upgradeSectionHtml}
          <div class="sk-card-actions"></div>
        </div>
      `;

      const actionsWrap = card.querySelector('.sk-card-actions')!;

      // Primary Learn / Upgrade / Locked / Maxed CTA
      if (!charLevelMet) {
        const lockedBtn = document.createElement('button');
        lockedBtn.type = 'button';
        lockedBtn.disabled = true;
        lockedBtn.dataset.lockedSkill = sk.id;
        lockedBtn.className = 'sk-req-locked-btn';
        lockedBtn.textContent = `🔒 Req. Char Lv. ${sk.unlockLevel}`;
        lockedBtn.title = `Reach Character Level ${sk.unlockLevel} to learn ${sk.name}`;
        actionsWrap.appendChild(lockedBtn);
      } else if (isMaxed) {
        const maxPill = document.createElement('span');
        maxPill.className = 'sk-maxed-pill';
        maxPill.dataset.skillId = sk.id;
        maxPill.textContent = '★ MAXED';
        actionsWrap.appendChild(maxPill);
      } else {
        const canSpend = skillPoints > 0;
        const isLearnStep = upgradeLvl === 0;
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.dataset.upgradeSkill = sk.id;
        upBtn.className = `sk-upgrade-btn ${isLearnStep ? 'is-learn-btn' : ''} ${canSpend ? 'can-upgrade' : 'no-points'}`;
        upBtn.disabled = !canSpend;
        upBtn.textContent = isLearnStep ? 'Learn (1 Pt)' : '+ Upgrade (1 Pt)';
        upBtn.title = canSpend
          ? isLearnStep
            ? `Spend 1 Skill Point to learn ${sk.name} (Lv. 1/${MAX_SKILL_LEVEL})`
            : `Invest 1 Skill Point to upgrade ${sk.name} to Lv. ${upgradeLvl + 1}/${MAX_SKILL_LEVEL}`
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

      // Slot assignment buttons once learned (Lv. 1+)
      if (charLevelMet && isLearned) {
        const slotDivider = document.createElement('span');
        slotDivider.className = 'sk-actions-sep';
        actionsWrap.appendChild(slotDivider);

        if (isActive) {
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
          ? `You have ${skillPoints} unspent Skill Point${skillPoints === 1 ? '' : 's'}! Learn or upgrade Active & Passive skills above.`
          : `Earn +1 Skill Point every Character Level-Up. Both Active & Passive skills scale up to Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL} MAX.`;
      this.feedbackEl.classList.remove('is-error', 'is-ok');
    } else {
      this.feedbackEl.textContent = this.feedbackText;
      this.feedbackEl.classList.toggle('is-error', this.feedbackIsError);
      this.feedbackEl.classList.toggle('is-ok', !this.feedbackIsError);
    }
  }
}
