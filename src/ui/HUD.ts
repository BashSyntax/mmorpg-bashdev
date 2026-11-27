import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import type { PartyMember } from '../entities/PartyMember';
import type { Enemy } from '../entities/Enemy';
import type { FloatingNumberEvent } from '../combat/CombatSystem';
import type { DayNightState, TimePhaseId } from '../systems/DayNightCycle';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import type { ControlModeSetting, ResolvedControlMode } from '../systems/Settings';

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

export interface HUDCallbacks {
  onRestart: () => void;
  onToggleMute: () => boolean;
  onAdvanceTime: () => void;
  onSelectPartyMember: (index: number) => void;
  onHotbarBasicAttack: () => void;
  onHotbarClassSkill: () => void;
  onUseHealthPotion: () => void;
  onUseManaPotion: () => void;
  onToggleInventory: () => void;
  onSetControlMode: (mode: ControlModeSetting) => void;
  onToggleFullscreen: () => void;
}

export class HUD {
  public readonly root: HTMLElement;
  private readonly floatingLayer: HTMLDivElement;
  private readonly enemyBarsLayer: HTMLDivElement;

  // Boss HUD & Respawn Countdown
  private readonly bossPanel: HTMLDivElement;
  private readonly bossNameEl: HTMLDivElement;
  private readonly bossHpFill: HTMLDivElement;
  private readonly bossHpText: HTMLDivElement;
  private readonly bossBreakFill: HTMLDivElement;
  private readonly bossBreakLabel: HTMLDivElement;
  private readonly bossRespawnChip: HTMLDivElement;
  private readonly bossRespawnText: HTMLSpanElement;

  // Global Banner Toast (e.g. "Orc Boss has respawned!")
  private readonly toastEl: HTMLDivElement;
  private toastTimer = 0;

  // Party HUD elements
  private readonly partyRows = new Map <
    string,
{
  row: HTMLDivElement;
  lvl: HTMLSpanElement;
  hpFill: HTMLDivElement;
  hpText: HTMLDivElement;
  mpFill: HTMLDivElement;
  mpText: HTMLDivElement;
  tag: HTMLSpanElement;
}
  > ();
  private readonly onSelectPartyMember: (index: number) => void;

  // MMORPG Bottom Action Bar + EXP Bar
  private readonly slotBasicBtn: HTMLButtonElement;
  private readonly slotBasicIcon: HTMLSpanElement;
  private readonly slotBasicName: HTMLSpanElement;
  private readonly slotSkillBtn: HTMLButtonElement;
  private readonly slotSkillIcon: HTMLSpanElement;
  private readonly slotSkillName: HTMLSpanElement;
  private readonly slotSkillMp: HTMLSpanElement;
  private readonly slotSkillCdOverlay: HTMLDivElement;
  private readonly slotSkillCdText: HTMLSpanElement;
  private readonly slotHpPotBtn: HTMLButtonElement;
  private readonly slotHpPotCount: HTMLSpanElement;
  private readonly slotMpPotBtn: HTMLButtonElement;
  private readonly slotMpPotCount: HTMLSpanElement;
  private readonly slotBagBtn: HTMLButtonElement;
  private readonly slotGoldVal: HTMLSpanElement;

  private readonly expBarFill: HTMLDivElement;
  private readonly expBarLabel: HTMLDivElement;

  // Time-of-Day indicator elements
  private readonly timeBadgeBtn: HTMLButtonElement;
  private readonly timeIconEl: HTMLSpanElement;
  private readonly timeLabelEl: HTMLSpanElement;
  private readonly timeProgressEl: HTMLDivElement;
  private lastTimePhase: TimePhaseId | null = null;

  // Combo & screen flash & outcome modal & control mode switcher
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
  this.onSelectPartyMember = callbacks.onSelectPartyMember;
  this.root.innerHTML = `
      <div class="screen-flash" id="hud-flash"></div>
      <div class="world-layer" id="hud-enemy-bars"></div>
      <div class="world-layer" id="hud-floating"></div>

      <!-- TOP LEFT: MINIMAL JRPG TIME-OF-DAY INDICATOR -->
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

      <!-- TOP CENTER: BOSS HP + BREAK GAUGE (OR RESPAWN COUNTDOWN) -->
      <div class="boss-panel" id="hud-boss-panel">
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

      <!-- TOP RIGHT: CONTROL MODE SWITCHER, QUICK CONTROLS & COMBO -->
      <div class="top-right-hud">
        <div class="quick-actions">
          <div class="control-mode-pill" id="hud-control-switcher" role="group" aria-label="Control Mode">
            <button class="cm-btn active" data-mode="auto" title="Auto-detect PC or Mobile controls">Auto</button>
            <button class="cm-btn" data-mode="pc" title="PC Keyboard &amp; Mouse controls">PC</button>
            <button class="cm-btn" data-mode="mobile" title="Mobile Touch Controller">Mobile</button>
          </div>
          <button class="hud-btn" id="hud-bag-top-btn" title="Inventory &amp; Equipment">🎒 <span class="hud-btn-text">Bag</span><span class="kb-only"> (I)</span></button>
          <button class="hud-btn" id="hud-mute-btn" title="Toggle Audio">🔊 <span class="hud-btn-text">SFX</span></button>
          <button class="hud-btn hud-btn-fullscreen" id="hud-fullscreen-btn" title="Toggle Fullscreen (⛶)" aria-label="Toggle Fullscreen">⛶</button>
          <button class="hud-btn" id="hud-restart-btn" title="Revive &amp; Respawn Arena">↻ <span class="hud-btn-text">Reset</span></button>
        </div>
        <div class="combo-badge hidden" id="hud-combo">
          <span class="combo-num" id="hud-combo-num">0</span>
          <span class="combo-word">HITS</span>
        </div>
      </div>

      <!-- BOTTOM LEFT: PARTY HP / MP / LVL PANEL -->
      <div class="bottom-left-hud">
        <div class="party-panel" id="hud-party-list"></div>
      </div>

      <!-- BOTTOM CENTER: MMORPG ACTION HOTBAR -->
      <div class="mmorpg-hotbar" id="hud-hotbar">
        <button class="hotbar-slot slot-basic" id="slot-basic" title="Basic Attack (J / Left Click)">
          <span class="slot-key">J</span>
          <span class="slot-icon" id="slot-basic-icon">⚔️</span>
          <span class="slot-label" id="slot-basic-name">SLASH</span>
        </button>

        <button class="hotbar-slot slot-skill" id="slot-skill" title="Class Skill / FINISH! (K / Right Click)">
          <span class="slot-key">K</span>
          <span class="slot-mp-cost" id="slot-skill-mp">22 MP</span>
          <span class="slot-icon" id="slot-skill-icon">🌀</span>
          <span class="slot-label" id="slot-skill-name">AETHER SLASH</span>
          <div class="slot-cd-overlay hidden" id="slot-skill-cd-overlay">
            <span class="slot-cd-text" id="slot-skill-cd-text"></span>
          </div>
        </button>

        <div class="hotbar-divider"></div>

        <button class="hotbar-slot slot-hp-pot" id="slot-hp-pot" title="Use Health Potion (Q)">
          <span class="slot-key">Q</span>
          <span class="slot-count" id="slot-hp-count">×3</span>
          <span class="slot-icon">🧪</span>
          <span class="slot-label">HP POT</span>
        </button>

        <button class="hotbar-slot slot-mp-pot" id="slot-mp-pot" title="Use Mana Potion (E)">
          <span class="slot-key">E</span>
          <span class="slot-count" id="slot-mp-count">×3</span>
          <span class="slot-icon">💧</span>
          <span class="slot-label">MP POT</span>
        </button>

        <div class="hotbar-divider"></div>

        <button class="hotbar-slot slot-bag" id="slot-bag" title="Inventory & Equipment (I)">
          <span class="slot-key">I</span>
          <span class="slot-gold-badge" id="slot-gold-val">0G</span>
          <span class="slot-icon">🎒</span>
          <span class="slot-label">BAG</span>
        </button>
      </div>

      <!-- BOTTOM RIGHT: COMPACT CONTROLS GUIDE -->
      <div class="controls-guide">
        <div class="ctrl-title">CONTROLS</div>
        <div class="ctrl-row"><kbd>WASD</kbd> <span>Move</span> <kbd>SPACE</kbd> <span>Dash</span></div>
        <div class="ctrl-row"><kbd>J</kbd> <span>Attack</span> <kbd>K</kbd> <span>Skill / <b>FINISH!</b></span></div>
        <div class="ctrl-row"><kbd>Q</kbd> <span>HP Pot</span> <kbd>E</kbd> <span>MP Pot</span></div>
        <div class="ctrl-row"><kbd>I</kbd> <span>Inventory &amp; Gear</span></div>
        <div class="ctrl-row"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd>/<kbd>TAB</kbd> <span>Party</span> <kbd>T</kbd> <span>Time</span></div>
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
          <p id="hud-modal-sub">Your party has fallen! Your levels, Gold, and gear are safe.</p>
          <button class="outcome-btn" id="hud-modal-restart">RISE AGAIN (R)</button>
        </div>
      </div>
    `;

  this.floatingLayer = this.root.querySelector('#hud-floating')!;
  this.enemyBarsLayer = this.root.querySelector('#hud-enemy-bars')!;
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
  this.slotSkillBtn = this.root.querySelector('#slot-skill')!;
  this.slotSkillIcon = this.root.querySelector('#slot-skill-icon')!;
  this.slotSkillName = this.root.querySelector('#slot-skill-name')!;
  this.slotSkillMp = this.root.querySelector('#slot-skill-mp')!;
  this.slotSkillCdOverlay = this.root.querySelector('#slot-skill-cd-overlay')!;
  this.slotSkillCdText = this.root.querySelector('#slot-skill-cd-text')!;
  this.slotHpPotBtn = this.root.querySelector('#slot-hp-pot')!;
  this.slotHpPotCount = this.root.querySelector('#slot-hp-count')!;
  this.slotMpPotBtn = this.root.querySelector('#slot-mp-pot')!;
  this.slotMpPotCount = this.root.querySelector('#slot-mp-count')!;
  this.slotBagBtn = this.root.querySelector('#slot-bag')!;
  this.slotGoldVal = this.root.querySelector('#slot-gold-val')!;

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

  this.fullscreenBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    callbacks.onToggleFullscreen();
  });

  this.controlModeBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const mode = btn.dataset.mode as ControlModeSetting | undefined;
      if (mode) callbacks.onSetControlMode(mode);
    });
  });

  this.timeBadgeBtn.addEventListener('click', callbacks.onAdvanceTime);
  this.root.querySelector('#hud-restart-btn')!.addEventListener('click', callbacks.onRestart);
  this.root.querySelector('#hud-modal-restart')!.addEventListener('click', callbacks.onRestart);
  this.root.querySelector('#hud-bag-top-btn')!.addEventListener('click', callbacks.onToggleInventory);
  this.slotBasicBtn.addEventListener('click', callbacks.onHotbarBasicAttack);
  this.slotSkillBtn.addEventListener('click', callbacks.onHotbarClassSkill);
  this.slotHpPotBtn.addEventListener('click', callbacks.onUseHealthPotion);
  this.slotMpPotBtn.addEventListener('click', callbacks.onUseManaPotion);
  this.slotBagBtn.addEventListener('click', callbacks.onToggleInventory);

  this.muteBtn.addEventListener('click', () => {
    const muted = callbacks.onToggleMute();
    this.muteBtn.innerHTML = muted
      ? '🔇 <span class="hud-btn-text">Muted</span>'
      : '🔊 <span class="hud-btn-text">SFX</span>';
  });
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
  if(this.lastTimePhase !== state.phaseId) {
  this.lastTimePhase = state.phaseId;
  this.timeBadgeBtn.className = `time-badge phase-${state.phaseId}`;
  this.timeIconEl.innerHTML = TIME_PHASE_ICONS[state.phaseId];
  this.timeLabelEl.textContent = state.phaseLabel;
}
const pct = Math.max(0, Math.min(100, state.phaseProgress * 100));
this.timeProgressEl.style.width = `${pct.toFixed(1)}%`;
  }

initParty(party: readonly PartyMember[]): void {
  const list = this.root.querySelector('#hud-party-list')!;
  list.innerHTML = '';
  this.partyRows.clear();

  party.forEach((member, idx) => {
    const badgeClass =
      member.role === 'warrior'
        ? 'role-warrior'
        : member.role === 'mage'
          ? 'role-mage'
          : 'role-archer';

    const row = document.createElement('div');
    row.className = `party-member ${member.isPlayerControlled ? 'member-active' : ''}`;
    row.dataset.role = member.role;
    row.title = `Switch to ${member.spec.classLabel} (${member.spec.keybind})`;
    row.innerHTML = `
        <div class="member-meta">
          <div class="member-identity">
            <span class="member-active-pip" aria-hidden="true">▶</span>
            <span class="member-role ${badgeClass}"><span class="kb-only">[${member.spec.keybind}] </span>${member.spec.classLabel}</span>
            <span class="member-name">${member.name}</span>
            <span class="member-lvl">LV.${member.level}</span>
          </div>
          <span class="member-control-tag">${member.isPlayerControlled ? 'ACTIVE' : 'AI'}</span>
        </div>
        <div class="member-hp-track">
          <div class="member-hp-fill"></div>
          <div class="member-hp-text">${Math.ceil(member.hp)} / ${member.maxHp}</div>
        </div>
        <div class="member-mp-track">
          <div class="member-mp-fill"></div>
          <div class="member-mp-text">${Math.floor(member.mp)} / ${member.maxMp} MP</div>
        </div>
      `;
    row.addEventListener('click', () => {
      this.onSelectPartyMember(idx);
    });
    list.appendChild(row);
    this.partyRows.set(member.id, {
      row,
      lvl: row.querySelector('.member-lvl')!,
      hpFill: row.querySelector('.member-hp-fill')!,
      hpText: row.querySelector('.member-hp-text')!,
      mpFill: row.querySelector('.member-mp-fill')!,
      mpText: row.querySelector('.member-mp-text')!,
      tag: row.querySelector('.member-control-tag')!,
    });
  });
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
  if(count >= 2) {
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
      ?'The hunting grounds are cleared!'
    : 'Your party has fallen! Your levels, Gold, and gear are saved — rise again!';
}

hideOutcome(): void {
  this.modalEl.classList.add('hidden');
}

clearWorldBars(): void {
  for(const bar of this.minionBars.values()) {
  bar.root.remove();
}
this.minionBars.clear();
  }

update(
  dt: number,
  party: readonly PartyMember[],
  activeMember: PartyMember,
  enemies: Enemy[],
  hasBrokenEnemyInRange: boolean,
  progression: ProgressionSystem,
  bossRespawnRemaining: number | null,
): void {
  // 0. Toast notification decay
  if(this.toastTimer > 0) {
  this.toastTimer -= dt;
  if (this.toastTimer <= 0) {
    this.toastEl.classList.remove('toast-show');
    this.toastEl.classList.add('hidden');
  }
}

// 1. Update Party HP/MP/LVL bars & active highlight
for (const m of party) {
  const ui = this.partyRows.get(m.id);
  if (!ui) continue;
  const hpPct = Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (m.mp / m.maxMp) * 100));

  ui.lvl.textContent = `LV.${m.level}`;
  ui.hpFill.style.width = `${hpPct}%`;
  ui.hpFill.classList.toggle('hp-low', hpPct < 30);
  ui.hpText.textContent = m.alive ? `${Math.ceil(m.hp)} / ${m.maxHp}` : 'REVIVING...';
  ui.mpFill.style.width = `${mpPct}%`;
  ui.mpText.textContent = `${Math.floor(m.mp)} / ${m.maxMp} MP`;
  ui.row.classList.toggle('member-down', !m.alive);
  ui.row.classList.toggle('member-active', m.isPlayerControlled && m.alive);
  ui.row.classList.toggle(
    'member-regen',
    m.alive && m.isOutOfCombat && (m.hp < m.maxHp - 1 || m.mp < m.maxMp - 1),
  );
  ui.tag.textContent = !m.alive ? 'DOWN' : m.isPlayerControlled ? 'ACTIVE' : 'AI';
  ui.tag.classList.toggle('tag-active', m.isPlayerControlled && m.alive);
}

// 2. Update Bottom MMORPG Hotbar Slots for Active Character
if (activeMember.role === 'warrior') {
  this.slotBasicIcon.textContent = '⚔️';
  this.slotBasicName.textContent = 'SLASH';
  this.slotSkillIcon.textContent = '🌀';
} else if (activeMember.role === 'mage') {
  this.slotBasicIcon.textContent = '✨';
  this.slotBasicName.textContent = 'BOLT';
  this.slotSkillIcon.textContent = '💥';
} else {
  this.slotBasicIcon.textContent = '🏹';
  this.slotBasicName.textContent = 'SHOT';
  this.slotSkillIcon.textContent = '🎯';
}

const mpCost = activeMember.skillMpCost;
const hasEnoughMp = activeMember.mp >= mpCost;
const onCd = activeMember.specialCooldown > 0;

if (hasBrokenEnemyInRange) {
  this.slotSkillBtn.classList.add('skill-finish-ready');
  this.slotSkillBtn.classList.remove('skill-cooling', 'skill-no-mp');
  this.slotSkillName.textContent = 'FINISH!';
  this.slotSkillMp.textContent = 'FREE';
  this.slotSkillCdOverlay.classList.add('hidden');
} else {
  this.slotSkillBtn.classList.remove('skill-finish-ready');
  this.slotSkillName.textContent = activeMember.spec.skillName;
  this.slotSkillMp.textContent = `${mpCost} MP`;
  this.slotSkillBtn.classList.toggle('skill-no-mp', !hasEnoughMp);
  this.slotSkillBtn.classList.toggle('skill-cooling', onCd);

  if (onCd) {
    const remainFrac = Math.max(0, Math.min(1, activeMember.specialCooldown / activeMember.specialMaxCooldown));
    this.slotSkillCdOverlay.classList.remove('hidden');
    this.slotSkillCdOverlay.style.height = `${(remainFrac * 100).toFixed(1)}%`;
    this.slotSkillCdText.textContent = `${activeMember.specialCooldown.toFixed(1)}s`;
  } else {
    this.slotSkillCdOverlay.classList.add('hidden');
  }
}

// Potion & Gold counts
const hpPots = progression.getTotalHealthPotionCount();
const mpPots = progression.getTotalManaPotionCount();
this.slotHpPotCount.textContent = `×${hpPots}`;
this.slotHpPotBtn.classList.toggle('slot-empty', hpPots === 0);
this.slotMpPotCount.textContent = `×${mpPots}`;
this.slotMpPotBtn.classList.toggle('slot-empty', mpPots === 0);
this.slotGoldVal.textContent = `${progression.gold}G`;

// Full-width bottom EXP Progress Bar
const expPct =
  activeMember.expToNextLevel > 0
    ? Math.min(100, (activeMember.exp / activeMember.expToNextLevel) * 100)
    : 100;
this.expBarFill.style.width = `${expPct.toFixed(1)}%`;
this.expBarLabel.textContent = `${activeMember.spec.classLabel.toUpperCase()} LV.${activeMember.level}  ·  EXP ${activeMember.exp} / ${activeMember.expToNextLevel} (${Math.floor(expPct)}%)  ·  ATK ${activeMember.atk} · DEF ${activeMember.def}`;

// 3. Update Top-Center Boss HP & Break Gauge (or Boss Respawn Timer)
const boss = enemies.find((e) => e.isBoss);
if (boss && boss.alive) {
  this.bossPanel.classList.remove('hidden');
  this.bossRespawnChip.classList.add('hidden');
  this.bossNameEl.textContent = boss.name.toUpperCase();
  const hpPct = Math.max(0, (boss.hp / boss.maxHp) * 100);
  this.bossHpFill.style.width = `${hpPct}%`;
  this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;

  if (boss.isBroken) {
    const brkPct = Math.max(0, (boss.breakTimer / boss.breakDuration) * 100);
    this.bossBreakFill.style.width = `${brkPct}%`;
    this.bossPanel.classList.add('boss-broken');
    this.bossBreakLabel.textContent = 'BREAK! [K]';
  } else {
    const brkPct = Math.max(0, (boss.breakGauge / boss.maxBreak) * 100);
    this.bossBreakFill.style.width = `${brkPct}%`;
    this.bossPanel.classList.remove('boss-broken');
    this.bossBreakLabel.textContent = 'BREAK';
  }
} else {
  this.bossPanel.classList.add('hidden');
  if (bossRespawnRemaining !== null && bossRespawnRemaining > 0) {
    this.bossRespawnChip.classList.remove('hidden');
    this.bossRespawnText.textContent = `ORC BOSS RESPAWNING IN ${Math.ceil(bossRespawnRemaining)}s`;
  } else {
    this.bossRespawnChip.classList.add('hidden');
  }
}

// 4. Update floating mini HP + Break bars for non-boss enemies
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

// 5. Update world-to-screen floating numbers & banners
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
