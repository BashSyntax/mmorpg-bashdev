import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import type { Player } from '../entities/Player';
import type { Enemy } from '../entities/Enemy';
import type { FloatingNumberEvent } from '../combat/CombatSystem';
import type { DayNightState, TimePhaseId } from '../systems/DayNightCycle';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { getItemDef } from '../systems/Items';
import type { ControlModeSetting, ResolvedControlMode } from '../systems/Settings';
import { getSkillDef } from '../systems/SkillsSystem';
import { applyIconToElement, renderIconHtml } from './IconMapper';

const TIME_PHASE_ICONS: Record<TimePhaseId, string> = {
  day: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="4.5"/><line x1="12" y1="19.5" x2="12" y2="22"/><line x1="2" y1="12" x2="4.5" y2="12"/><line x1="19.5" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="6.7" y2="6.7"/><line x1="17.3" y1="17.3" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="17.3" y2="6.7"/><line x1="6.7" y1="17.3" x2="4.9" y2="19.1"/></g></svg>`,
  sunset: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16a7 7 0 0 1 14 0" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="2.5" y1="18.5" x2="21.5" y2="18.5"/><line x1="6" y1="21.5" x2="18" y2="21.5"/><line x1="12" y1="4" x2="12" y2="6.5"/><line x1="5.2" y1="7.5" x2="6.9" y2="9.2"/><line x1="18.8" y1="7.5" x2="17.1" y2="9.2"/></g></svg>`,
  night: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" fill="currentColor"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/><circle cx="14.5" cy="4.2" r="0.85" fill="currentColor"/></svg>`,
  morning: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17a6 6 0 0 1 12 0" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="19.5" x2="21" y2="19.5"/><line x1="12" y1="3.5" x2="12" y2="7"/><polyline points="9.5 6 12 3.5 14.5 6" fill="none"/><line x1="4.8" y1="10.2" x2="6.8" y2="11.4"/><line x1="19.2" y1="10.2" x2="17.2" y2="11.4"/></g></svg>`,
};

interface FloatingItem {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  age: number;
  duration: number;
  riseSpeed: number;
}

interface SkillSlotUI {
  btn: HTMLButtonElement;
  icon: HTMLElement;
  name: HTMLSpanElement;
  mp: HTMLSpanElement;
  cdSweep: HTMLDivElement;
  cdText: HTMLSpanElement;
}

export interface HUDCallbacks {
  onRestart: () => void;
  onToggleMute: () => boolean;
  onAdvanceTime: () => void;
  onHotbarBasicAttack: () => void;
  onHotbarSkill: (slotIndex: 0 | 1 | 2) => void;
  onHotbarDash: () => void;
  onUseHealthPotion: () => void;
  onUseManaPotion: () => void;
  onToggleCharacter: () => void;
  onToggleInventory: () => void;
  onToggleSkills: () => void;
  onSetControlMode: (mode: ControlModeSetting) => void;
  onToggleFullscreen: () => void;
}

/**
 * Single-Character Classic MMORPG HUD:
 * - Top-Left: JRPG Player Plate (Avatar, Class, LVL, Name, Red HP, Blue MP, Passive icons + Time badge)
 * - Top-Center: Boss HP/Break bar or Respawn Countdown
 * - Top-Right: Menu buttons ([C] Char, [I] Bag, [S] Skills, [⛶] Fullscreen, Mode Switcher, SFX, Reset)
 * - Bottom-Center (PC): [J] Attack, [K] Skill 1, [L] Skill 2, [U] Ultimate, [Space] Dash, [Q] HP Pot, [E] MP Pot
 * - Bottom Edge: Full-width golden EXP progress bar
 */
export class HUD {
  public readonly root: HTMLElement;
  private readonly floatingLayer: HTMLDivElement;
  private readonly enemyBarsLayer: HTMLDivElement;

  // Top-Left Player Frame
  private readonly playerFrame: HTMLDivElement;
  private readonly avatarEl: HTMLDivElement;
  private readonly playerNameEl: HTMLSpanElement;
  private readonly playerClassEl: HTMLSpanElement;
  private readonly playerLvlEl: HTMLSpanElement;
  private readonly playerHpFill: HTMLDivElement;
  private readonly playerHpText: HTMLDivElement;
  private readonly playerMpFill: HTMLDivElement;
  private readonly playerMpText: HTMLDivElement;
  private readonly passivesRow: HTMLDivElement;
  private lastPassiveSig = '';

  // Boss HUD & Respawn Countdown
  private readonly bossPanel: HTMLDivElement;
  private readonly bossNameEl: HTMLDivElement;
  private readonly bossHpFill: HTMLDivElement;
  private readonly bossHpText: HTMLDivElement;
  private readonly bossBreakFill: HTMLDivElement;
  private readonly bossBreakLabel: HTMLDivElement;
  private readonly bossRespawnChip: HTMLDivElement;
  private readonly bossRespawnText: HTMLSpanElement;

  private readonly toastEl: HTMLDivElement;
  private toastTimer = 0;

  // Bottom PC Action Bar
  private readonly slotBasicBtn: HTMLButtonElement;
  private readonly slotBasicIcon: HTMLElement;
  private readonly slotBasicName: HTMLSpanElement;
  private readonly skillSlots: [SkillSlotUI, SkillSlotUI, SkillSlotUI];
  private readonly slotDashBtn: HTMLButtonElement;
  private readonly slotDashCdSweep: HTMLDivElement;
  private readonly slotDashCdText: HTMLSpanElement;
  private readonly slotHpPotBtn: HTMLButtonElement;
  private readonly slotHpPotCount: HTMLSpanElement;
  private readonly slotMpPotBtn: HTMLButtonElement;
  private readonly slotMpPotCount: HTMLSpanElement;
  private readonly goldTopVal: HTMLSpanElement;

  private readonly expBarFill: HTMLDivElement;
  private readonly expBarLabel: HTMLDivElement;

  // Time-of-Day
  private readonly timeBadgeBtn: HTMLButtonElement;
  private readonly timeIconEl: HTMLSpanElement;
  private readonly timeLabelEl: HTMLSpanElement;
  private readonly timeProgressEl: HTMLDivElement;
  private lastTimePhase: TimePhaseId | null = null;

  // Top-Right & Modals
  private readonly comboEl: HTMLDivElement;
  private readonly comboNumEl: HTMLSpanElement;
  private readonly screenFlashEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private readonly modalTitle: HTMLHeadingElement;
  private readonly modalSub: HTMLParagraphElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly fullscreenBtn: HTMLButtonElement;
  private readonly controlModeBtns: NodeListOf<HTMLButtonElement>;

  private readonly floatingItems: FloatingItem[] = [];
  private readonly minionBars = new Map<
    string,
    { root: HTMLDivElement; hpFill: HTMLDivElement; brkFill: HTMLDivElement }
  >();

  constructor(
    container: HTMLElement,
    private readonly engine: Engine,
    callbacks: HUDCallbacks,
  ) {
    this.root = container;
    this.root.innerHTML = `
      <div class="screen-flash" id="hud-flash"></div>
      <div class="world-layer" id="hud-enemy-bars"></div>
      <div class="world-layer" id="hud-floating"></div>

      <!-- TOP LEFT: CLASSIC MMORPG PLAYER AVATAR PLATE + TIME BADGE -->
      <div class="top-left-hud">
        <div class="player-frame" id="hud-player-frame" title="Open Character Sheet (C)">
          <div class="player-avatar-box">
            <div class="pixel-icon player-avatar-icon" id="hud-player-avatar"></div>
            <span class="player-lvl-pill" id="hud-player-lvl">LV.1</span>
          </div>
          <div class="player-vitals-col">
            <div class="player-id-row">
              <span class="player-name" id="hud-player-name">Vaelen</span>
              <span class="player-class-tag" id="hud-player-class">WARRIOR</span>
            </div>
            <div class="player-bar-track hp-track">
              <div class="player-bar-fill player-hp-fill" id="hud-player-hp-fill"></div>
              <div class="player-bar-text" id="hud-player-hp-text">340 / 340</div>
            </div>
            <div class="player-bar-track mp-track">
              <div class="player-bar-fill player-mp-fill" id="hud-player-mp-fill"></div>
              <div class="player-bar-text" id="hud-player-mp-text">85 / 85 MP</div>
            </div>
            <div class="player-passives-row" id="hud-player-passives"></div>
          </div>
        </div>

        <div class="top-left-subrow">
          <button class="time-badge phase-day" id="hud-time-badge" title="Advance Time Phase (T)">
            <span class="time-icon" id="hud-time-icon">${TIME_PHASE_ICONS.day}</span>
            <span class="time-meta">
              <span class="time-label" id="hud-time-label">DAY</span>
              <span class="time-progress-track">
                <span class="time-progress-fill" id="hud-time-progress"></span>
              </span>
            </span>
            <kbd class="time-key">T</kbd>
          </button>

          <div class="hud-gold-chip" title="Gold">
            ${renderIconHtml('gold', 'hud-gold-icon')}
            <span id="hud-gold-val">0</span>
          </div>
        </div>
      </div>

      <!-- TOP CENTER: BOSS HP + BREAK GAUGE OR RESPAWN COUNTDOWN -->
      <div class="boss-panel hidden" id="hud-boss-panel">
        <div class="boss-header">
          <span class="boss-crest">◆</span>
          <div class="boss-name" id="hud-boss-name">IRONHORN ORC BOSS</div>
          <span class="boss-crest">◆</span>
        </div>
        <div class="boss-hp-track">
          <div class="boss-hp-fill" id="hud-boss-hp-fill"></div>
          <div class="boss-hp-text" id="hud-boss-hp-text">1250 / 1250</div>
        </div>
        <div class="boss-break-row">
          <div class="boss-break-label" id="hud-boss-break-label">GUARD</div>
          <div class="boss-break-track">
            <div class="boss-break-fill" id="hud-boss-break-fill"></div>
          </div>
        </div>
      </div>

      <div class="boss-respawn-chip hidden" id="hud-boss-respawn">
        <span class="respawn-dot">◆</span>
        <span id="hud-boss-respawn-text">ORC BOSS RESPAWNING IN 30s</span>
      </div>

      <!-- TOP-CENTER BANNER NOTIFICATION -->
      <div class="hud-toast hidden" id="hud-toast"></div>

      <!-- TOP RIGHT: MENU BUTTONS ([C] CHAR, [I] BAG, [S] SKILLS, [⛶] FS, MODE SWITCHER) & COMBO -->
      <div class="top-right-hud">
        <div class="quick-actions">
          <div class="control-mode-pill" id="hud-control-switcher" role="group" aria-label="Control Mode">
            <button class="cm-btn active" data-mode="auto" title="Auto-detect PC or Mobile">Auto</button>
            <button class="cm-btn" data-mode="pc" title="PC Keyboard &amp; Mouse">PC</button>
            <button class="cm-btn" data-mode="mobile" title="Mobile Touch Controls">Mobile</button>
          </div>
          <button class="hud-btn hud-menu-btn" id="hud-char-btn" title="Character &amp; Equipment (C)">
            ${renderIconHtml('lion_shield', 'hud-mini-icon')}
            <span class="hud-btn-text">Equip</span><span class="kb-only"> [C]</span>
          </button>
          <button class="hud-btn hud-menu-btn" id="hud-bag-top-btn" title="Inventory Bag (I)">
            ${renderIconHtml('bag', 'hud-mini-icon')}
            <span class="hud-btn-text">Bag</span><span class="kb-only"> [I]</span>
          </button>
          <button class="hud-btn hud-menu-btn" id="hud-skills-btn" title="Class Skills &amp; Loadout (V)">
            ${renderIconHtml('arcane_focus', 'hud-mini-icon')}
            <span class="hud-btn-text">Skills</span><span class="kb-only"> [V]</span>
          </button>
          <button class="hud-btn hud-btn-fullscreen" id="hud-fullscreen-btn" title="Toggle Fullscreen (⛶)" aria-label="Toggle Fullscreen">⛶</button>
          <button class="hud-btn" id="hud-mute-btn" title="Toggle Audio">🔊</button>
          <button class="hud-btn" id="hud-restart-btn" title="Respawn Arena (R)">↻</button>
        </div>
        <div class="combo-badge hidden" id="hud-combo">
          <span class="combo-num" id="hud-combo-num">0</span>
          <span class="combo-word">HITS</span>
        </div>
      </div>

      <!-- BOTTOM CENTER (PC): 7-SLOT MMORPG ACTION HOTBAR WITH ILLUSTRATED ICONS & RADIAL COOLDOWNS -->
      <div class="mmorpg-hotbar" id="hud-hotbar">
        <button class="hotbar-slot slot-basic" id="slot-basic" title="Basic Attack (J / Left Click)">
          <span class="slot-key">J</span>
          <span class="pixel-icon slot-pixel-icon" id="slot-basic-icon"></span>
          <span class="slot-label" id="slot-basic-name">ATTACK</span>
        </button>

        <button class="hotbar-slot slot-skill" id="slot-skill-0" title="Skill 1 (K / Right Click)">
          <span class="slot-key">K</span>
          <span class="slot-mp-cost" id="slot-skill-0-mp"></span>
          <span class="pixel-icon slot-pixel-icon" id="slot-skill-0-icon"></span>
          <span class="slot-label" id="slot-skill-0-name">SKILL 1</span>
          <div class="slot-cd-radial hidden" id="slot-skill-0-cd">
            <span class="slot-cd-text" id="slot-skill-0-cd-text"></span>
          </div>
        </button>

        <button class="hotbar-slot slot-skill" id="slot-skill-1" title="Skill 2 (L)">
          <span class="slot-key">L</span>
          <span class="slot-mp-cost" id="slot-skill-1-mp"></span>
          <span class="pixel-icon slot-pixel-icon" id="slot-skill-1-icon"></span>
          <span class="slot-label" id="slot-skill-1-name">SKILL 2</span>
          <div class="slot-cd-radial hidden" id="slot-skill-1-cd">
            <span class="slot-cd-text" id="slot-skill-1-cd-text"></span>
          </div>
        </button>

        <button class="hotbar-slot slot-skill slot-ult" id="slot-skill-2" title="Ultimate Skill (U)">
          <span class="slot-key">U</span>
          <span class="slot-mp-cost" id="slot-skill-2-mp"></span>
          <span class="pixel-icon slot-pixel-icon" id="slot-skill-2-icon"></span>
          <span class="slot-label" id="slot-skill-2-name">ULTIMATE</span>
          <div class="slot-cd-radial hidden" id="slot-skill-2-cd">
            <span class="slot-cd-text" id="slot-skill-2-cd-text"></span>
          </div>
        </button>

        <div class="hotbar-divider"></div>

        <button class="hotbar-slot slot-dash" id="slot-dash" title="Dash (Space)">
          <span class="slot-key">SPC</span>
          ${renderIconHtml('dash', 'slot-pixel-icon')}
          <span class="slot-label">DASH</span>
          <div class="slot-cd-radial hidden" id="slot-dash-cd">
            <span class="slot-cd-text" id="slot-dash-cd-text"></span>
          </div>
        </button>

        <div class="hotbar-divider"></div>

        <button class="hotbar-slot slot-hp-pot" id="slot-hp-pot" title="Use Health Potion (Q)">
          <span class="slot-key">Q</span>
          <span class="slot-count" id="slot-hp-count">×3</span>
          ${renderIconHtml('health_potion', 'slot-pixel-icon')}
          <span class="slot-label">HP POT</span>
        </button>

        <button class="hotbar-slot slot-mp-pot" id="slot-mp-pot" title="Use Mana Potion (E)">
          <span class="slot-key">E</span>
          <span class="slot-count" id="slot-mp-count">×3</span>
          ${renderIconHtml('mana_potion', 'slot-pixel-icon')}
          <span class="slot-label">MP POT</span>
        </button>
      </div>

      <!-- BOTTOM RIGHT (PC): COMPACT CONTROLS GUIDE -->
      <div class="controls-guide">
        <div class="ctrl-title">CONTROLS</div>
        <div class="ctrl-row"><kbd>WASD</kbd> <span>Move</span> <kbd>SPACE</kbd> <span>Dash</span></div>
        <div class="ctrl-row"><kbd>J</kbd> <span>Attack</span> <kbd>K</kbd><kbd>L</kbd><kbd>U</kbd> <span>Skills</span></div>
        <div class="ctrl-row"><kbd>Q</kbd> <span>HP Pot</span> <kbd>E</kbd> <span>MP Pot</span></div>
        <div class="ctrl-row"><kbd>C</kbd> <span>Equip</span> <kbd>I</kbd> <span>Bag</span> <kbd>V</kbd> <span>Skills</span></div>
      </div>

      <!-- FULL-WIDTH BOTTOM EXP PROGRESS BAR -->
      <div class="exp-bar-strip" id="hud-exp-bar">
        <div class="exp-bar-fill" id="hud-exp-fill"></div>
        <div class="exp-bar-label" id="hud-exp-label">LV.1 · EXP 0 / 100 (0%)</div>
      </div>

      <!-- DEFEAT OVERLAY -->
      <div class="outcome-modal hidden" id="hud-modal">
        <div class="outcome-card">
          <div class="outcome-ornament">✦ ─────────── ✦</div>
          <h1 id="hud-modal-title">DEFEATED</h1>
          <p id="hud-modal-sub">You have fallen in battle! Your level, Gold, Skills, and gear are saved.</p>
          <button class="outcome-btn" id="hud-modal-restart">REVIVE IN TOWN (R)</button>
        </div>
      </div>
    `;

    this.floatingLayer = this.root.querySelector('#hud-floating')!;
    this.enemyBarsLayer = this.root.querySelector('#hud-enemy-bars')!;

    this.playerFrame = this.root.querySelector('#hud-player-frame')!;
    this.avatarEl = this.root.querySelector('#hud-player-avatar')!;
    this.playerNameEl = this.root.querySelector('#hud-player-name')!;
    this.playerClassEl = this.root.querySelector('#hud-player-class')!;
    this.playerLvlEl = this.root.querySelector('#hud-player-lvl')!;
    this.playerHpFill = this.root.querySelector('#hud-player-hp-fill')!;
    this.playerHpText = this.root.querySelector('#hud-player-hp-text')!;
    this.playerMpFill = this.root.querySelector('#hud-player-mp-fill')!;
    this.playerMpText = this.root.querySelector('#hud-player-mp-text')!;
    this.passivesRow = this.root.querySelector('#hud-player-passives')!;

    this.bossPanel = this.root.querySelector('#hud-boss-panel')!;
    this.bossNameEl = this.root.querySelector('#hud-boss-name')!;
    this.bossHpFill = this.root.querySelector('#hud-boss-hp-fill')!;
    this.bossHpText = this.root.querySelector('#hud-boss-hp-text')!;
    this.bossBreakFill = this.root.querySelector('#hud-boss-break-fill')!;
    this.bossBreakLabel = this.root.querySelector('#hud-boss-break-label')!;
    this.bossRespawnChip = this.root.querySelector('#hud-boss-respawn')!;
    this.bossRespawnText = this.root.querySelector('#hud-boss-respawn-text')!;
    this.toastEl = this.root.querySelector('#hud-toast')!;

    this.slotBasicBtn = this.root.querySelector('#slot-basic')!;
    this.slotBasicIcon = this.root.querySelector('#slot-basic-icon')!;
    this.slotBasicName = this.root.querySelector('#slot-basic-name')!;
    this.skillSlots = ([0, 1, 2] as const).map((i) => ({
      btn: this.root.querySelector<HTMLButtonElement>(`#slot-skill-${i}`)!,
      icon: this.root.querySelector<HTMLElement>(`#slot-skill-${i}-icon`)!,
      name: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-name`)!,
      mp: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-mp`)!,
      cdSweep: this.root.querySelector<HTMLDivElement>(`#slot-skill-${i}-cd`)!,
      cdText: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-cd-text`)!,
    })) as [SkillSlotUI, SkillSlotUI, SkillSlotUI];

    this.slotDashBtn = this.root.querySelector('#slot-dash')!;
    this.slotDashCdSweep = this.root.querySelector('#slot-dash-cd')!;
    this.slotDashCdText = this.root.querySelector('#slot-dash-cd-text')!;
    this.slotHpPotBtn = this.root.querySelector('#slot-hp-pot')!;
    this.slotHpPotCount = this.root.querySelector('#slot-hp-count')!;
    this.slotMpPotBtn = this.root.querySelector('#slot-mp-pot')!;
    this.slotMpPotCount = this.root.querySelector('#slot-mp-count')!;
    this.goldTopVal = this.root.querySelector('#hud-gold-val')!;

    this.expBarFill = this.root.querySelector('#hud-exp-fill')!;
    this.expBarLabel = this.root.querySelector('#hud-exp-label')!;

    this.timeBadgeBtn = this.root.querySelector('#hud-time-badge')!;
    this.timeIconEl = this.root.querySelector('#hud-time-icon')!;
    this.timeLabelEl = this.root.querySelector('#hud-time-label')!;
    this.timeProgressEl = this.root.querySelector('#hud-time-progress')!;

    this.comboEl = this.root.querySelector('#hud-combo')!;
    this.comboNumEl = this.root.querySelector('#hud-combo-num')!;
    this.screenFlashEl = this.root.querySelector('#hud-flash')!;
    this.modalEl = this.root.querySelector('#hud-modal')!;
    this.modalTitle = this.root.querySelector('#hud-modal-title')!;
    this.modalSub = this.root.querySelector('#hud-modal-sub')!;
    this.muteBtn = this.root.querySelector('#hud-mute-btn')!;
    this.fullscreenBtn = this.root.querySelector('#hud-fullscreen-btn')!;
    this.controlModeBtns = this.root.querySelectorAll<HTMLButtonElement>('#hud-control-switcher .cm-btn');

    this.controlModeBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = btn.dataset.mode as ControlModeSetting | undefined;
        if (mode) callbacks.onSetControlMode(mode);
      });
    });

    this.playerFrame.addEventListener('click', callbacks.onToggleCharacter);
    this.timeBadgeBtn.addEventListener('click', callbacks.onAdvanceTime);
    this.fullscreenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleFullscreen();
    });
    this.root.querySelector('#hud-char-btn')!.addEventListener('click', callbacks.onToggleCharacter);
    this.root.querySelector('#hud-bag-top-btn')!.addEventListener('click', callbacks.onToggleInventory);
    this.root.querySelector('#hud-skills-btn')!.addEventListener('click', callbacks.onToggleSkills);
    this.root.querySelector('#hud-restart-btn')!.addEventListener('click', callbacks.onRestart);
    this.root.querySelector('#hud-modal-restart')!.addEventListener('click', callbacks.onRestart);

    this.slotBasicBtn.addEventListener('click', callbacks.onHotbarBasicAttack);
    this.skillSlots[0].btn.addEventListener('click', () => callbacks.onHotbarSkill(0));
    this.skillSlots[1].btn.addEventListener('click', () => callbacks.onHotbarSkill(1));
    this.skillSlots[2].btn.addEventListener('click', () => callbacks.onHotbarSkill(2));
    this.slotDashBtn.addEventListener('click', callbacks.onHotbarDash);
    this.slotHpPotBtn.addEventListener('click', callbacks.onUseHealthPotion);
    this.slotMpPotBtn.addEventListener('click', callbacks.onUseManaPotion);

    this.muteBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '🔇' : '🔊';
    });
  }

  setGameplayVisible(visible: boolean): void {
    this.root.classList.toggle('hud-pre-game', !visible);
  }

  updateControlMode(setting: ControlModeSetting, resolved: ResolvedControlMode): void {
    const isMobile = resolved === 'mobile';
    this.root.classList.toggle('mode-mobile', isMobile);
    this.root.classList.toggle('mode-pc', !isMobile);
    document.body.classList.toggle('mode-mobile', isMobile);
    document.body.classList.toggle('mode-pc', !isMobile);

    this.controlModeBtns.forEach((btn) => {
      const mode = btn.dataset.mode;
      btn.classList.toggle('active', mode === setting);
      if (mode === 'auto') {
        btn.title = `Auto-detect (Currently: ${isMobile ? 'Mobile' : 'PC'})`;
      }
    });
  }

  updateFullscreenState(isFullscreen: boolean): void {
    this.fullscreenBtn.classList.toggle('is-fullscreen', isFullscreen);
    this.fullscreenBtn.title = isFullscreen ? 'Exit Fullscreen (⛶)' : 'Enter Fullscreen (⛶)';
  }

  showBannerToast(message: string, variant: 'boss' | 'gold' | 'info' = 'info', duration = 3.4): void {
    this.toastEl.textContent = message;
    this.toastEl.className = `hud-toast toast-${variant}`;
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('toast-show');
    this.toastTimer = duration;
  }

  updateTimeOfDay(state: DayNightState): void {
    if (this.lastTimePhase !== state.phaseId) {
      this.lastTimePhase = state.phaseId;
      this.timeBadgeBtn.className = `time-badge phase-${state.phaseId}`;
      this.timeIconEl.innerHTML = TIME_PHASE_ICONS[state.phaseId];
      this.timeLabelEl.textContent = state.phaseLabel;
    }
    const pct = Math.max(0, Math.min(100, state.phaseProgress * 100));
    this.timeProgressEl.style.width = `${pct.toFixed(1)}%`;
  }

  spawnFloatingNumber(evt: FloatingNumberEvent): void {
    const el = document.createElement('div');
    el.className = `float-num float-${evt.style}`;
    el.textContent = evt.text;
    this.floatingLayer.appendChild(el);

    const isLevelUp = evt.style === 'level-up';
    const isLoot =
      evt.style === 'loot-gold' || evt.style === 'loot-common' || evt.style === 'loot-rare';

    this.floatingItems.push({
      el,
      worldPos: evt.worldPos.clone(),
      age: 0,
      duration: isLevelUp ? 1.8 : isLoot ? 1.35 : evt.style === 'finish' ? 1.15 : 0.85,
      riseSpeed: isLevelUp ? 1.15 : isLoot ? 1.25 : evt.style === 'finish' ? 1.85 : 1.4,
    });
  }

  spawnBanner(type: 'BREAK' | 'FINISH', worldPos: THREE.Vector3): void {
    const el = document.createElement('div');
    el.className = type === 'BREAK' ? 'world-banner banner-break' : 'world-banner banner-finish';
    el.innerHTML =
      type === 'BREAK'
        ? `<div class="banner-main">BREAK!</div><div class="banner-sub">1.5× DMG · PRESS [K] TO FINISH</div>`
        : `<div class="banner-main">FINISH!</div><div class="banner-sub">RADIANT EXECUTION</div>`;
    this.floatingLayer.appendChild(el);

    this.floatingItems.push({
      el,
      worldPos: worldPos.clone(),
      age: 0,
      duration: type === 'FINISH' ? 1.45 : 1.3,
      riseSpeed: 0.75,
    });

    this.screenFlashEl.classList.remove('flash-break', 'flash-finish');
    void this.screenFlashEl.offsetWidth;
    this.screenFlashEl.classList.add(type === 'BREAK' ? 'flash-break' : 'flash-finish');
  }

  setCombo(count: number): void {
    if (count >= 2) {
      this.comboEl.classList.remove('hidden');
      this.comboNumEl.textContent = `${count}`;
      this.comboEl.classList.remove('combo-pop');
      void this.comboEl.offsetWidth;
      this.comboEl.classList.add('combo-pop');
    } else {
      this.comboEl.classList.add('hidden');
    }
  }

  showOutcome(victory: boolean): void {
    this.modalEl.classList.remove('hidden');
    this.modalEl.classList.toggle('outcome-victory', victory);
    this.modalEl.classList.toggle('outcome-defeat', !victory);
    this.modalTitle.textContent = victory ? 'VICTORY!' : 'DEFEATED';
    this.modalSub.textContent = victory
      ? 'The hunting grounds are cleared!'
      : 'You have fallen! Your level, Gold, Skills, and gear are saved — revive in town!';
  }

  hideOutcome(): void {
    this.modalEl.classList.add('hidden');
  }

  clearWorldBars(): void {
    for (const bar of this.minionBars.values()) {
      bar.root.remove();
    }
    this.minionBars.clear();
  }

  update(
    dt: number,
    player: Player | null,
    enemies: Enemy[],
    hasBrokenEnemyInRange: boolean,
    progression: ProgressionSystem,
    bossRespawnRemaining: number | null,
  ): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.remove('toast-show');
        this.toastEl.classList.add('hidden');
      }
    }

    if (player) {
      // 1. Top-Left JRPG Player Avatar Plate
      applyIconToElement(this.avatarEl, `class_${player.role}`);
      this.playerNameEl.textContent = player.customName;
      this.playerClassEl.textContent = player.spec.classLabel.toUpperCase();
      this.playerClassEl.className = `player-class-tag role-${player.role}`;
      this.playerLvlEl.textContent = `LV.${player.level}`;

      const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
      const mpPct = Math.max(0, Math.min(100, (player.mp / player.maxMp) * 100));
      this.playerHpFill.style.width = `${hpPct}%`;
      this.playerHpText.textContent = player.alive
        ? `${Math.ceil(player.hp)} / ${player.maxHp}`
        : 'DEFEATED';
      this.playerMpFill.style.width = `${mpPct}%`;
      this.playerMpText.textContent = `${Math.floor(player.mp)} / ${player.maxMp} MP`;
      this.playerFrame.classList.toggle(
        'is-regen',
        player.alive && player.isOutOfCombat && (player.hp < player.maxHp - 1 || player.mp < player.maxMp - 1),
      );

      // Passive buff icons beneath MP
      const passiveSig = player.passiveSlots.join('|');
      if (passiveSig !== this.lastPassiveSig) {
        this.lastPassiveSig = passiveSig;
        this.passivesRow.innerHTML = '';
        for (const pid of player.passiveSlots) {
          const sk = getSkillDef(pid);
          if (!sk) continue;
          const badge = document.createElement('span');
          badge.className = 'passive-buff-pip';
          badge.title = `${sk.name}: ${sk.description}`;
          badge.innerHTML = renderIconHtml(sk.iconId, 'passive-pip-icon');
          this.passivesRow.appendChild(badge);
        }
      }

      // 2. Bottom PC Action Bar (Graphic Icons + Radial Conic Cooldown Sweeps)
      const equippedWeaponId = progression.character?.equipment.weapon ?? null;
      const equippedWeapon = equippedWeaponId ? getItemDef(equippedWeaponId) : null;
      applyIconToElement(this.slotBasicIcon, equippedWeapon?.iconId ?? `basic_${player.role}`);
      this.slotBasicName.textContent =
        player.role === 'warrior' ? 'SLASH' : player.role === 'mage' ? 'BOLT' : 'SHOT';

      for (const idx of [0, 1, 2] as const) {
        const ui = this.skillSlots[idx];
        const sk = getSkillDef(player.activeSlots[idx]);
        if (!sk) {
          ui.btn.classList.add('slot-locked');
          ui.btn.classList.remove('skill-finish-ready', 'skill-no-mp', 'skill-cooling');
          ui.icon.style.backgroundImage = 'none';
          ui.name.textContent = idx === 2 ? 'ULTIMATE' : `SKILL ${idx + 1}`;
          ui.mp.textContent = 'LOCKED';
          ui.cdSweep.classList.add('hidden');
          continue;
        }

        ui.btn.classList.remove('slot-locked');
        applyIconToElement(ui.icon, sk.iconId);

        const isFinishReady = idx === 0 && hasBrokenEnemyInRange;
        const cdRemain = player.skillCooldowns[idx];
        const cdMax = Math.max(0.1, player.skillMaxCooldowns[idx]);
        const hasMp = player.mp >= sk.mpCost;

        if (isFinishReady) {
          ui.btn.classList.add('skill-finish-ready');
          ui.btn.classList.remove('skill-cooling', 'skill-no-mp');
          ui.name.textContent = 'FINISH!';
          ui.mp.textContent = 'FREE';
          ui.cdSweep.classList.add('hidden');
        } else {
          ui.btn.classList.remove('skill-finish-ready');
          ui.name.textContent = sk.shortName;
          ui.mp.textContent = `${sk.mpCost} MP`;
          ui.btn.classList.toggle('skill-no-mp', !hasMp);
          ui.btn.classList.toggle('skill-cooling', cdRemain > 0);

          if (cdRemain > 0) {
            const deg = Math.min(360, (cdRemain / cdMax) * 360);
            ui.cdSweep.classList.remove('hidden');
            ui.cdSweep.style.background = `conic-gradient(rgba(8, 6, 20, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
            ui.cdText.textContent = `${cdRemain.toFixed(1)}`;
          } else {
            ui.cdSweep.classList.add('hidden');
          }
        }
      }

      // Dash Radial Cooldown
      if (player.dashCooldown > 0) {
        const deg = Math.min(360, (player.dashCooldown / player.dashMaxCooldown) * 360);
        this.slotDashCdSweep.classList.remove('hidden');
        this.slotDashCdSweep.style.background = `conic-gradient(rgba(8, 6, 20, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
        this.slotDashCdText.textContent = `${player.dashCooldown.toFixed(1)}`;
      } else {
        this.slotDashCdSweep.classList.add('hidden');
      }

      // Potions & Gold
      const hpPots = progression.getTotalHealthPotionCount();
      const mpPots = progression.getTotalManaPotionCount();
      this.slotHpPotCount.textContent = `×${hpPots}`;
      this.slotHpPotBtn.classList.toggle('slot-empty', hpPots === 0);
      this.slotMpPotCount.textContent = `×${mpPots}`;
      this.slotMpPotBtn.classList.toggle('slot-empty', mpPots === 0);
      this.goldTopVal.textContent = `${progression.gold}`;

      // Full-width bottom EXP Bar
      const expPct =
        player.expToNextLevel > 0 ? Math.min(100, (player.exp / player.expToNextLevel) * 100) : 100;
      this.expBarFill.style.width = `${expPct.toFixed(1)}%`;
      this.expBarLabel.textContent = `${player.customName.toUpperCase()} (${player.spec.classLabel.toUpperCase()} LV.${player.level})  ·  EXP ${player.exp} / ${player.expToNextLevel} (${Math.floor(expPct)}%)  ·  ATK ${player.atk} · DEF ${player.def}`;
    }

    // 3. Boss HP & Break Gauge / Respawn Chip
    const boss = enemies.find((e) => e.isBoss);
    if (boss && boss.alive) {
      this.bossPanel.classList.remove('hidden');
      this.bossRespawnChip.classList.add('hidden');
      this.bossNameEl.textContent = boss.name.toUpperCase();
      this.bossHpFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;

      if (boss.isBroken) {
        this.bossBreakFill.style.width = `${Math.max(0, (boss.breakTimer / boss.breakDuration) * 100)}%`;
        this.bossPanel.classList.add('boss-broken');
        this.bossBreakLabel.textContent = 'BREAK! [K]';
      } else {
        this.bossBreakFill.style.width = `${Math.max(0, (boss.breakGauge / boss.maxBreak) * 100)}%`;
        this.bossPanel.classList.remove('boss-broken');
        this.bossBreakLabel.textContent = 'BREAK';
      }
    } else {
      this.bossPanel.classList.add('hidden');
      if (player && bossRespawnRemaining !== null && bossRespawnRemaining > 0) {
        this.bossRespawnChip.classList.remove('hidden');
        this.bossRespawnText.textContent = `ORC BOSS RESPAWNING IN ${Math.ceil(bossRespawnRemaining)}s`;
      } else {
        this.bossRespawnChip.classList.add('hidden');
      }
    }

    // 4. World-projected minion HP + Break bars
    const activeIds = new Set<string>();
    for (const enemy of enemies) {
      if (enemy.isBoss || !enemy.alive) continue;
      activeIds.add(enemy.id);
      let bar = this.minionBars.get(enemy.id);
      if (!bar) {
        const root = document.createElement('div');
        root.className = 'minion-bar';
        root.innerHTML = `
          <div class="minion-hp-track"><div class="minion-hp-fill"></div></div>
          <div class="minion-brk-track"><div class="minion-brk-fill"></div></div>
        `;
        this.enemyBarsLayer.appendChild(root);
        bar = {
          root,
          hpFill: root.querySelector('.minion-hp-fill')!,
          brkFill: root.querySelector('.minion-brk-fill')!,
        };
        this.minionBars.set(enemy.id, bar);
      }

      const proj = this.engine.projectToScreen(
        _barPos.copy(enemy.position).add(new THREE.Vector3(0, enemy.height + 0.25, 0)),
      );
      if (proj.visible) {
        bar.root.style.display = 'block';
        bar.root.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        bar.hpFill.style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;
        const brkPct = enemy.isBroken
          ? (enemy.breakTimer / enemy.breakDuration) * 100
          : (enemy.breakGauge / enemy.maxBreak) * 100;
        bar.brkFill.style.width = `${Math.max(0, brkPct)}%`;
        bar.root.classList.toggle('minion-broken', enemy.isBroken);
      } else {
        bar.root.style.display = 'none';
      }
    }

    for (const [id, bar] of this.minionBars.entries()) {
      if (!activeIds.has(id)) {
        bar.root.remove();
        this.minionBars.delete(id);
      }
    }

    // 5. Floating combat / loot / level-up numbers
    for (let i = this.floatingItems.length - 1; i >= 0; i--) {
      const item = this.floatingItems[i];
      item.age += dt;
      item.worldPos.y += item.riseSpeed * dt;
      const t = item.age / item.duration;

      if (t >= 1) {
        item.el.remove();
        this.floatingItems.splice(i, 1);
        continue;
      }

      const proj = this.engine.projectToScreen(item.worldPos);
      if (proj.visible) {
        const fade = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;
        const popScale = t < 0.12 ? 0.7 + (t / 0.12) * 0.45 : 1.15 - Math.min(0.15, (t - 0.12) * 0.4);
        item.el.style.opacity = `${Math.max(0, fade)}`;
        item.el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -50%) scale(${popScale})`;
      } else {
        item.el.style.opacity = '0';
      }
    }
  }
}

const _barPos = new THREE.Vector3();
