import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import type { PartyMember } from '../entities/PartyMember';
import type { Enemy } from '../entities/Enemy';
import type { FloatingNumberEvent } from '../combat/CombatSystem';
import type { DayNightState, TimePhaseId } from '../systems/DayNightCycle';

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

export class HUD {
  private readonly root: HTMLElement;
  private readonly floatingLayer: HTMLDivElement;
  private readonly enemyBarsLayer: HTMLDivElement;

  // Boss HUD elements
  private readonly bossPanel: HTMLDivElement;
  private readonly bossNameEl: HTMLDivElement;
  private readonly bossHpFill: HTMLDivElement;
  private readonly bossHpText: HTMLDivElement;
  private readonly bossBreakFill: HTMLDivElement;
  private readonly bossBreakLabel: HTMLDivElement;

  // Party HUD elements
  private readonly partyRows = new Map<
    string,
    { fill: HTMLDivElement; text: HTMLDivElement; row: HTMLDivElement; tag: HTMLSpanElement }
  >();
  private readonly onSelectPartyMember: (index: number) => void;
  private readonly skillCard: HTMLDivElement;
  private readonly skillFill: HTMLDivElement;
  private readonly skillLabel: HTMLDivElement;
  private readonly skillSub: HTMLDivElement;

  // Time-of-Day indicator elements
  private readonly timeBadgeBtn: HTMLButtonElement;
  private readonly timeIconEl: HTMLSpanElement;
  private readonly timeLabelEl: HTMLSpanElement;
  private readonly timeProgressEl: HTMLDivElement;
  private lastTimePhase: TimePhaseId | null = null;

  // Combo & screen flash & outcome modal
  private readonly comboEl: HTMLDivElement;
  private readonly comboNumEl: HTMLSpanElement;
  private readonly screenFlashEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private readonly modalTitle: HTMLHeadingElement;
  private readonly modalSub: HTMLParagraphElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly floatingItems: FloatingItem[] = [];
  private readonly minionBars = new Map<
    string,
    { root: HTMLDivElement; hpFill: HTMLDivElement; brkFill: HTMLDivElement }
  >();

  constructor(
    container: HTMLElement,
    private readonly engine: Engine,
    callbacks: {
      onRestart: () => void;
      onToggleMute: () => boolean;
      onAdvanceTime: () => void;
      onSelectPartyMember: (index: number) => void;
    },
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

      <!-- TOP CENTER: BOSS HP + BREAK GAUGE -->
      <div class="boss-panel" id="hud-boss-panel">
        <div class="boss-header">
          <span class="boss-crest">◆</span>
          <div class="boss-name" id="hud-boss-name">AURELIAN, IRONHORN MINOTAUR</div>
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

      <!-- TOP RIGHT: COMBO + QUICK CONTROLS -->
      <div class="top-right-hud">
        <div class="quick-actions">
          <button class="hud-btn" id="hud-mute-btn" title="Toggle Audio">🔊 SFX</button>
          <button class="hud-btn" id="hud-restart-btn" title="Restart Battle (R)">↻ Reset</button>
        </div>
        <div class="combo-badge hidden" id="hud-combo">
          <span class="combo-num" id="hud-combo-num">0</span>
          <span class="combo-word">HITS</span>
        </div>
      </div>

      <!-- BOTTOM LEFT: PARTY HP + FINISHER COOLDOWN -->
      <div class="bottom-left-hud">
        <div class="party-panel" id="hud-party-list"></div>
        <div class="skill-card" id="hud-skill-card">
          <div class="skill-key">K</div>
          <div class="skill-info">
            <div class="skill-label" id="hud-skill-label">AETHER SLASH</div>
            <div class="skill-sub" id="hud-skill-sub">READY</div>
            <div class="skill-cd-track">
              <div class="skill-cd-fill" id="hud-skill-fill"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- BOTTOM RIGHT: MINIMAL CONTROLS GUIDE -->
      <div class="controls-guide">
        <div class="ctrl-title">CONTROLS</div>
        <div class="ctrl-row"><kbd>WASD</kbd> / <kbd>↑↓←→</kbd> <span>Move</span></div>
        <div class="ctrl-row"><kbd>J</kbd> / <kbd>LMB</kbd> <span>Basic Attack</span></div>
        <div class="ctrl-row"><kbd>K</kbd> / <kbd>RMB</kbd> <span>Class Skill / <b>FINISH!</b></span></div>
        <div class="ctrl-row"><kbd>SPACE</kbd> <span>Dash</span></div>
        <div class="ctrl-row"><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> / <kbd>TAB</kbd> <span>Switch Party</span></div>
        <div class="ctrl-row"><kbd>T</kbd> <span>Next Time Phase</span></div>
      </div>

      <!-- VICTORY / DEFEAT OVERLAY -->
      <div class="outcome-modal hidden" id="hud-modal">
        <div class="outcome-card">
          <div class="outcome-ornament">✦ ─────────── ✦</div>
          <h1 id="hud-modal-title">VICTORY</h1>
          <p id="hud-modal-sub">Aurelian has been vanquished!</p>
          <button class="outcome-btn" id="hud-modal-restart">BATTLE AGAIN (R)</button>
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

    this.skillCard = this.root.querySelector('#hud-skill-card')!;
    this.skillFill = this.root.querySelector('#hud-skill-fill')!;
    this.skillLabel = this.root.querySelector('#hud-skill-label')!;
    this.skillSub = this.root.querySelector('#hud-skill-sub')!;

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

    this.timeBadgeBtn.addEventListener('click', callbacks.onAdvanceTime);
    this.root.querySelector('#hud-restart-btn')!.addEventListener('click', callbacks.onRestart);
    this.root.querySelector('#hud-modal-restart')!.addEventListener('click', callbacks.onRestart);
    this.muteBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '🔇 Muted' : '🔊 SFX';
    });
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
            <span class="member-role ${badgeClass}">[${member.spec.keybind}] ${member.spec.classLabel}</span>
            <span class="member-name">${member.name}</span>
          </div>
          <span class="member-control-tag">${member.isPlayerControlled ? 'ACTIVE' : 'AI'}</span>
        </div>
        <div class="member-hp-track">
          <div class="member-hp-fill"></div>
          <div class="member-hp-text">${member.hp} / ${member.maxHp}</div>
        </div>
      `;
      row.addEventListener('click', () => {
        this.onSelectPartyMember(idx);
      });
      list.appendChild(row);
      this.partyRows.set(member.id, {
        row,
        fill: row.querySelector('.member-hp-fill')!,
        text: row.querySelector('.member-hp-text')!,
        tag: row.querySelector('.member-control-tag')!,
      });
    });
  }

  spawnFloatingNumber(evt: FloatingNumberEvent): void {
    const el = document.createElement('div');
    el.className = `float-num float-${evt.style}`;
    el.textContent = evt.text;
    this.floatingLayer.appendChild(el);

    this.floatingItems.push({
      el,
      worldPos: evt.worldPos.clone(),
      age: 0,
      duration: evt.style === 'finish' ? 1.15 : 0.85,
      riseSpeed: evt.style === 'finish' ? 1.85 : 1.4,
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

    // Brief dramatic golden/white screen flash
    this.screenFlashEl.classList.remove('flash-break', 'flash-finish');
    void this.screenFlashEl.offsetWidth; // trigger reflow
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
      ? 'Aurelian and his goblin raiders have fallen. The sanctuary is safe!'
      : 'Your entire party has fallen in battle. Rise again and strike true!';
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
    party: readonly PartyMember[],
    activeMember: PartyMember,
    enemies: Enemy[],
    hasBrokenEnemyInRange: boolean,
  ): void {
    // 1. Update Party HP bars & active controlled character highlight
    for (const m of party) {
      const ui = this.partyRows.get(m.id);
      if (!ui) continue;
      const pct = Math.max(0, (m.hp / m.maxHp) * 100);
      ui.fill.style.width = `${pct}%`;
      ui.fill.classList.toggle('hp-low', pct < 30);
      ui.text.textContent = m.alive ? `${Math.ceil(m.hp)} / ${m.maxHp}` : 'REVIVING...';
      ui.row.classList.toggle('member-down', !m.alive);
      ui.row.classList.toggle('member-active', m.isPlayerControlled && m.alive);
      ui.tag.textContent = !m.alive ? 'DOWN' : m.isPlayerControlled ? 'ACTIVE' : 'AI';
      ui.tag.classList.toggle('tag-active', m.isPlayerControlled && m.alive);
    }

    // 2. Update Class Skill / FINISH! [K] cooldown card for the active character
    const skillName = activeMember.spec.skillName;
    const cdFrac = 1 - activeMember.specialCooldown / activeMember.specialMaxCooldown;
    if (hasBrokenEnemyInRange) {
      this.skillCard.classList.add('skill-finish-ready');
      this.skillCard.classList.remove('skill-cooling');
      this.skillLabel.textContent = 'FINISH!';
      this.skillSub.textContent = 'STRIKE BROKEN FOE!';
      this.skillFill.style.width = '100%';
    } else if (activeMember.specialCooldown <= 0) {
      this.skillCard.classList.remove('skill-finish-ready', 'skill-cooling');
      this.skillLabel.textContent = skillName;
      this.skillSub.textContent = 'READY';
      this.skillFill.style.width = '100%';
    } else {
      this.skillCard.classList.remove('skill-finish-ready');
      this.skillCard.classList.add('skill-cooling');
      this.skillLabel.textContent = skillName;
      this.skillSub.textContent = `${activeMember.specialCooldown.toFixed(1)}s`;
      this.skillFill.style.width = `${Math.max(0, Math.min(100, cdFrac * 100))}%`;
    }

    // 3. Update Top-Center Boss HP & Break Gauge
    const boss = enemies.find((e) => e.isBoss);
    if (boss && boss.alive) {
      this.bossPanel.classList.remove('hidden');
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

    // 5. Update world-to-screen floating numbers & BREAK! / FINISH! banners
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

