import type { InputManager } from '../core/Input';
import type { WorldNPC } from '../entities/NPC';
import type { Player } from '../entities/Player';
import { getItemDef } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillDef, getSkillsForClass } from '../systems/SkillsSystem';
import { applyIconToElement, renderIconHtml } from './IconMapper';

export interface TouchControlsCallbacks {
  onUseHealthPotion: () => void;
  onUseManaPotion: () => void;
  onTalkNPC: () => void;
  onToggleAutoCombat: () => void;
}

const AUTO_SWORDS_SVG = `<svg class="auto-swords-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="M5 14l4 4"/><path d="M7 17l-3 3"/><path d="M3 19l2 2"/></svg>`;

interface TouchSkillUI {
  btn: HTMLButtonElement;
  icon: HTMLElement;
  mp: HTMLSpanElement;
  cdSweep: HTMLDivElement;
  cdText: HTMLSpanElement;
}

/**
 * Multi-touch Virtual Controller Overlay for Single-Character Mobile Mode.
 * - Left side: Refined 116×116 Virtual Analog Joystick (46px thumb knob) with safe-area padding
 * - Bottom-center: Unified Utility Pill Dock (`[ HP ] [ MP ] | [ AUTO ]`, 42×42 circular buttons)
 * - Right side concentric thumb-arc: 5 ergonomic Espresso & Gold circular combat buttons:
 *     Basic Attack (72×72, hold-to-combo, shows equipped or class weapon),
 *     3 equal-radius Active Skills (50×50 each), and Dash (46×46 left of Basic Attack).
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly joystickZone: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;

  private readonly attackBtn: HTMLButtonElement;
  private readonly attackIcon: HTMLElement;
  private readonly skillBtns: [TouchSkillUI, TouchSkillUI, TouchSkillUI];
  private readonly autoBtn: HTMLButtonElement;
  private readonly autoLabel: HTMLSpanElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly dashCdSweep: HTMLDivElement;
  private readonly dashCdText: HTMLSpanElement;
  private readonly hpPotBtn: HTMLButtonElement;
  private readonly hpPotCount: HTMLSpanElement;
  private readonly mpPotBtn: HTMLButtonElement;
  private readonly mpPotCount: HTMLSpanElement;
  private readonly talkBtn: HTMLButtonElement;
  private readonly talkLabelEl: HTMLSpanElement;

  private visible = false;
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private readonly maxRadius = 42;
  private attackPointerId: number | null = null;
  private lastAttackIconId = '';
  private readonly lastSkillIconIds: [string, string, string] = ['', '', ''];

  constructor(
    parent: HTMLElement,
    private readonly input: InputManager,
    private readonly callbacks: TouchControlsCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls-layer hidden';
    this.root.id = 'touch-controls';
    this.root.innerHTML = `
      <!-- LEFT SIDE: REFINED 116×116 FLOATING/FIXED 360° VIRTUAL ANALOG JOYSTICK -->
      <div class="touch-joystick-zone" id="touch-joystick-zone" aria-label="Movement Joystick">
        <div class="touch-joystick-base" id="touch-joystick-base">
          <div class="joystick-crosshair"></div>
          <div class="touch-joystick-knob" id="touch-joystick-knob"></div>
        </div>
      </div>

      <!-- BOTTOM-CENTER: CONTEXTUAL NPC TALK BUTTON ABOVE UTILITY DOCK (ZERO OVERLAP) -->
      <button class="touch-talk-btn hidden" id="touch-btn-talk" type="button" aria-label="Talk to NPC">
        <span class="touch-talk-icon" aria-hidden="true">💬</span>
        <span class="touch-talk-label" id="touch-talk-label">Talk</span>
      </button>

      <!-- BOTTOM-CENTER: UNIFIED UTILITY DOCK ([ HP ] [ MP ] | [ AUTO ]) -->
      <div class="touch-potion-dock" id="touch-potion-dock" aria-label="Quick Potions and Auto-Combat">
        <button class="touch-btn touch-btn-pot touch-btn-hp-pot" id="touch-btn-hp-pot" type="button" aria-label="Use Health Potion">
          ${renderIconHtml('health_potion', 'touch-pot-sprite')}
          <span class="touch-pot-tag tag-hp">HP</span>
          <span class="touch-pot-count" id="touch-hp-count">x3</span>
        </button>

        <button class="touch-btn touch-btn-pot touch-btn-mp-pot" id="touch-btn-mp-pot" type="button" aria-label="Use Mana Potion">
          ${renderIconHtml('mana_potion', 'touch-pot-sprite')}
          <span class="touch-pot-tag tag-mp">MP</span>
          <span class="touch-pot-count" id="touch-mp-count">x3</span>
        </button>

        <div class="touch-dock-divider" aria-hidden="true"></div>

        <button class="touch-btn touch-btn-auto" id="touch-btn-auto" type="button" aria-label="Toggle Auto-Combat" aria-pressed="false">
          <span class="auto-spin-ring" aria-hidden="true"></span>
          <span class="touch-auto-inner">
            <span class="auto-btn-icon" aria-hidden="true">${AUTO_SWORDS_SVG}</span>
            <span class="touch-auto-label" id="touch-auto-label">AUTO</span>
          </span>
        </button>
      </div>

      <!-- RIGHT SIDE: CONCENTRIC THUMB-ARC COMBAT CONTROLS (ATTACK + 3 SKILLS + DASH) -->
      <div class="touch-action-cluster" id="touch-action-cluster" aria-label="Combat Actions">
        <!-- Skill 1 (Lower-Left of Equal-Radius Arc) -->
        <button class="touch-btn touch-btn-skill touch-skill-0" id="touch-skill-0" type="button" aria-label="Skill 1">
          <span class="pixel-icon touch-skill-art" id="touch-skill-0-icon"></span>
          <span class="touch-skill-mp" id="touch-skill-0-mp"></span>
          <div class="touch-cd-radial hidden" id="touch-skill-0-cd">
            <span class="touch-cd-text" id="touch-skill-0-cd-text"></span>
          </div>
        </button>

        <!-- Skill 2 (Upper-Left Diagonal Midpoint of Arc) -->
        <button class="touch-btn touch-btn-skill touch-skill-1" id="touch-skill-1" type="button" aria-label="Skill 2">
          <span class="pixel-icon touch-skill-art" id="touch-skill-1-icon"></span>
          <span class="touch-skill-mp" id="touch-skill-1-mp"></span>
          <div class="touch-cd-radial hidden" id="touch-skill-1-cd">
            <span class="touch-cd-text" id="touch-skill-1-cd-text"></span>
          </div>
        </button>

        <!-- Skill 3 / Ultimate (Upper Arc above Attack) -->
        <button class="touch-btn touch-btn-skill touch-skill-2" id="touch-skill-2" type="button" aria-label="Ultimate Skill">
          <span class="pixel-icon touch-skill-art" id="touch-skill-2-icon"></span>
          <span class="touch-skill-mp" id="touch-skill-2-mp"></span>
          <div class="touch-cd-radial hidden" id="touch-skill-2-cd">
            <span class="touch-cd-text" id="touch-skill-2-cd-text"></span>
          </div>
        </button>

        <!-- Dash (Docked neatly left of Basic Attack along bottom edge) -->
        <button class="touch-btn touch-btn-dash" id="touch-btn-dash" type="button" aria-label="Dash">
          ${renderIconHtml('dash', 'touch-skill-art')}
          <div class="touch-cd-radial hidden" id="touch-dash-cd">
            <span class="touch-cd-text" id="touch-dash-cd-text"></span>
          </div>
        </button>

        <!-- Basic Attack (Primary Anchor, Ornate Gold Double-Ring, Hold-to-Combo) -->
        <button class="touch-btn touch-btn-attack" id="touch-btn-attack" type="button" aria-label="Basic Attack">
          <span class="pixel-icon touch-attack-sprite" id="touch-attack-icon"></span>
        </button>
      </div>
    `;

    parent.appendChild(this.root);

    this.joystickZone = this.root.querySelector('#touch-joystick-zone')!;
    this.joystickBase = this.root.querySelector('#touch-joystick-base')!;
    this.joystickKnob = this.root.querySelector('#touch-joystick-knob')!;

    this.attackBtn = this.root.querySelector('#touch-btn-attack')!;
    this.attackIcon = this.root.querySelector('#touch-attack-icon')!;
    this.skillBtns = ([0, 1, 2] as const).map((i) => ({
      btn: this.root.querySelector<HTMLButtonElement>(`#touch-skill-${i}`)!,
      icon: this.root.querySelector<HTMLElement>(`#touch-skill-${i}-icon`)!,
      mp: this.root.querySelector<HTMLSpanElement>(`#touch-skill-${i}-mp`)!,
      cdSweep: this.root.querySelector<HTMLDivElement>(`#touch-skill-${i}-cd`)!,
      cdText: this.root.querySelector<HTMLSpanElement>(`#touch-skill-${i}-cd-text`)!,
    })) as [TouchSkillUI, TouchSkillUI, TouchSkillUI];

    this.autoBtn = this.root.querySelector('#touch-btn-auto')!;
    this.autoLabel = this.root.querySelector('#touch-auto-label')!;
    this.dashBtn = this.root.querySelector('#touch-btn-dash')!;
    this.dashCdSweep = this.root.querySelector('#touch-dash-cd')!;
    this.dashCdText = this.root.querySelector('#touch-dash-cd-text')!;
    this.hpPotBtn = this.root.querySelector('#touch-btn-hp-pot')!;
    this.hpPotCount = this.root.querySelector('#touch-hp-count')!;
    this.mpPotBtn = this.root.querySelector('#touch-btn-mp-pot')!;
    this.mpPotCount = this.root.querySelector('#touch-mp-count')!;
    this.talkBtn = this.root.querySelector('#touch-btn-talk')!;
    this.talkLabelEl = this.root.querySelector('#touch-talk-label')!;

    this.bindJoystick();
    this.bindButtons();
  }

  private bindJoystick(): void {
    this.joystickZone.addEventListener('pointerdown', (e: PointerEvent) => {
      if (this.joyPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joystickZone.setPointerCapture?.(e.pointerId);

      const zoneRect = this.joystickZone.getBoundingClientRect();
      const pad = 58;
      const localX = Math.max(pad, Math.min(zoneRect.width - pad, e.clientX - zoneRect.left));
      const localY = Math.max(pad, Math.min(zoneRect.height - pad, e.clientY - zoneRect.top));
      this.joyOriginX = zoneRect.left + localX;
      this.joyOriginY = zoneRect.top + localY;

      this.joystickBase.style.left = `${localX}px`;
      this.joystickBase.style.top = `${localY}px`;
      this.joystickBase.classList.add('is-active');
      this.updateJoystickStick(e.clientX, e.clientY);
    });

    this.joystickZone.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystickStick(e.clientX, e.clientY);
    });

    const releaseJoystick = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.resetJoystick();
    };
    this.joystickZone.addEventListener('pointerup', releaseJoystick);
    this.joystickZone.addEventListener('pointercancel', releaseJoystick);
    this.joystickZone.addEventListener('lostpointercapture', releaseJoystick);
  }

  private updateJoystickStick(clientX: number, clientY: number): void {
    const dx = clientX - this.joyOriginX;
    const dy = clientY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.maxRadius);
    const angle = Math.atan2(dy, dx);
    const offsetX = dist > 0.001 ? Math.cos(angle) * clamped : 0;
    const offsetY = dist > 0.001 ? Math.sin(angle) * clamped : 0;

    this.joystickKnob.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0)`;

    const normMag = clamped / this.maxRadius;
    if (normMag < 0.14) {
      this.input.setTouchMoveVector(0, 0);
    } else {
      const scaled = 0.25 + ((normMag - 0.14) / 0.86) * 0.75;
      this.input.setTouchMoveVector(Math.cos(angle) * scaled, Math.sin(angle) * scaled);
    }
  }

  private resetJoystick(): void {
    this.joyPointerId = null;
    this.joystickBase.classList.remove('is-active');
    this.joystickBase.style.left = '';
    this.joystickBase.style.top = '';
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    this.input.setTouchMoveVector(0, 0);
  }

  private bindButtons(): void {
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

    // Basic Attack (tap + hold-to-combo)
    this.attackBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.attackPointerId = e.pointerId;
      this.attackBtn.setPointerCapture?.(e.pointerId);
      this.attackBtn.classList.add('is-pressed');
      this.input.setTouchAttackHeld(true);
    });
    const releaseAttack = (e: PointerEvent) => {
      if (this.attackPointerId !== null && e.pointerId !== this.attackPointerId) return;
      this.attackPointerId = null;
      this.attackBtn.classList.remove('is-pressed');
      this.input.setTouchAttackHeld(false);
    };
    this.attackBtn.addEventListener('pointerup', releaseAttack);
    this.attackBtn.addEventListener('pointercancel', releaseAttack);
    this.attackBtn.addEventListener('lostpointercapture', releaseAttack);

    // 3 Active Skill Slots
    ([0, 1, 2] as const).forEach((idx) => {
      const btn = this.skillBtns[idx].btn;
      btn.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add('is-pressed');
        this.input.triggerVirtualSkill(idx);
      });
      const rel = () => btn.classList.remove('is-pressed');
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointercancel', rel);
      btn.addEventListener('pointerleave', rel);
    });

    // Dedicated AUTO Combat Toggle
    this.autoBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.autoBtn.classList.add('is-pressed');
      this.callbacks.onToggleAutoCombat();
    });
    const relAuto = () => this.autoBtn.classList.remove('is-pressed');
    this.autoBtn.addEventListener('pointerup', relAuto);
    this.autoBtn.addEventListener('pointercancel', relAuto);
    this.autoBtn.addEventListener('pointerleave', relAuto);

    // Dash
    this.dashBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.dashBtn.classList.add('is-pressed');
      this.input.triggerVirtualDash();
    });
    const relDash = () => this.dashBtn.classList.remove('is-pressed');
    this.dashBtn.addEventListener('pointerup', relDash);
    this.dashBtn.addEventListener('pointercancel', relDash);
    this.dashBtn.addEventListener('pointerleave', relDash);

    // Quick-Use Bottom-Center HP & MP Potions
    this.hpPotBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.hpPotBtn.classList.add('is-pressed');
      this.callbacks.onUseHealthPotion();
    });
    const relHp = () => this.hpPotBtn.classList.remove('is-pressed');
    this.hpPotBtn.addEventListener('pointerup', relHp);
    this.hpPotBtn.addEventListener('pointercancel', relHp);
    this.hpPotBtn.addEventListener('pointerleave', relHp);

    this.mpPotBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.mpPotBtn.classList.add('is-pressed');
      this.callbacks.onUseManaPotion();
    });
    const relMp = () => this.mpPotBtn.classList.remove('is-pressed');
    this.mpPotBtn.addEventListener('pointerup', relMp);
    this.mpPotBtn.addEventListener('pointercancel', relMp);
    this.mpPotBtn.addEventListener('pointerleave', relMp);

    // Contextual NPC Talk Button (safely above bottom-center Potion Dock)
    this.talkBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.talkBtn.classList.add('is-pressed');
      this.callbacks.onTalkNPC();
    });
    const relTalk = () => this.talkBtn.classList.remove('is-pressed');
    this.talkBtn.addEventListener('pointerup', relTalk);
    this.talkBtn.addEventListener('pointercancel', relTalk);
    this.talkBtn.addEventListener('pointerleave', relTalk);
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.resetJoystick();
      this.attackPointerId = null;
      this.attackBtn.classList.remove('is-pressed');
      this.input.clearTouchState();
    }
  }

  setAutoCombatActive(active: boolean): void {
    this.autoBtn.classList.toggle('is-auto-on', active);
    this.autoBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    this.autoLabel.textContent = 'AUTO';
  }

  update(
    player: Player | null,
    hasBrokenEnemyInRange: boolean,
    progression: ProgressionSystem,
    nearbyNpc: WorldNPC | null = null,
    autoCombatActive = false,
  ): void {
    this.setAutoCombatActive(autoCombatActive);
    if (!this.visible || !player) return;

    // 0. Contextual NPC Talk Button above Potion Dock
    if (nearbyNpc) {
      this.talkBtn.classList.remove('hidden');
      this.talkLabelEl.textContent = `Talk · ${nearbyNpc.shortName}`;
    } else {
      this.talkBtn.classList.add('hidden');
    }

    // 1. Basic Attack icon: show currently equipped weapon from equip.png, or class signature weapon
    const equippedWeaponId = progression.character?.equipment.weapon ?? null;
    const equippedWeapon = equippedWeaponId ? getItemDef(equippedWeaponId) : null;
    const attackIconId = equippedWeapon?.iconId ?? `basic_${player.role}`;
    if (attackIconId !== this.lastAttackIconId) {
      this.lastAttackIconId = attackIconId;
      applyIconToElement(this.attackIcon, attackIconId);
    }

    // 2. Active Skill Slots (dynamically reflect equipped SkillModal loadout & class)
    const activeLoadout = progression.character?.activeSlots ?? player.activeSlots;
    const classActives = getSkillsForClass(player.role).filter((s) => s.kind === 'active');

    for (const idx of [0, 1, 2] as const) {
      const ui = this.skillBtns[idx];
      const sk = getSkillDef(activeLoadout[idx]);

      if (!sk) {
        // Show dimmed preview of the class's locked/default active skill so all 5 combat buttons stay clear
        const fallbackSk = classActives[idx] ?? null;
        ui.btn.classList.add('is-locked');
        ui.btn.classList.remove('is-finish-ready', 'is-no-mp', 'is-cooling');
        if (fallbackSk) {
          if (this.lastSkillIconIds[idx] !== fallbackSk.iconId) {
            this.lastSkillIconIds[idx] = fallbackSk.iconId;
            applyIconToElement(ui.icon, fallbackSk.iconId);
          }
          const heroLvl = progression.character?.level ?? 1;
          ui.mp.textContent = heroLvl < fallbackSk.unlockLevel ? `LV.${fallbackSk.unlockLevel}` : '—';
          ui.btn.setAttribute('aria-label', `${fallbackSk.name} (Unlocks Lv.${fallbackSk.unlockLevel})`);
        } else {
          this.lastSkillIconIds[idx] = '';
          ui.icon.style.backgroundImage = 'none';
          ui.mp.textContent = '—';
        }
        ui.cdSweep.classList.add('hidden');
        continue;
      }

      ui.btn.classList.remove('is-locked');
      if (this.lastSkillIconIds[idx] !== sk.iconId) {
        this.lastSkillIconIds[idx] = sk.iconId;
        applyIconToElement(ui.icon, sk.iconId);
        ui.btn.setAttribute('aria-label', sk.name);
      }

      const isFinishReady = idx === 0 && hasBrokenEnemyInRange;
      const cdRemain = player.skillCooldowns[idx];
      const cdMax = Math.max(0.1, player.skillMaxCooldowns[idx]);

      if (isFinishReady) {
        ui.btn.classList.add('is-finish-ready');
        ui.btn.classList.remove('is-no-mp', 'is-cooling');
        ui.mp.textContent = 'FIN!';
        ui.cdSweep.classList.add('hidden');
      } else {
        ui.btn.classList.remove('is-finish-ready');
        ui.mp.textContent = `${sk.mpCost}MP`;
        ui.btn.classList.toggle('is-no-mp', player.mp < sk.mpCost);
        ui.btn.classList.toggle('is-cooling', cdRemain > 0);

        if (cdRemain > 0) {
          const deg = Math.min(360, (cdRemain / cdMax) * 360);
          ui.cdSweep.classList.remove('hidden');
          ui.cdSweep.style.background = `conic-gradient(rgba(12, 7, 4, 0.84) ${deg.toFixed(1)}deg, transparent 0deg)`;
          ui.cdText.textContent = `${cdRemain.toFixed(1)}`;
        } else {
          ui.cdSweep.classList.add('hidden');
        }
      }
    }

    // 3. Dash cooldown sweep + remaining seconds text
    if (player.dashCooldown > 0) {
      const deg = Math.min(360, (player.dashCooldown / Math.max(0.1, player.dashMaxCooldown)) * 360);
      this.dashBtn.classList.add('is-cooling');
      this.dashCdSweep.classList.remove('hidden');
      this.dashCdSweep.style.background = `conic-gradient(rgba(12, 7, 4, 0.84) ${deg.toFixed(1)}deg, transparent 0deg)`;
      this.dashCdText.textContent = `${player.dashCooldown.toFixed(1)}`;
    } else {
      this.dashBtn.classList.remove('is-cooling');
      this.dashCdSweep.classList.add('hidden');
      this.dashCdText.textContent = '';
    }

    // 4. Bottom-Center Quick-Use HP & MP Potions
    const hpPots = progression.getTotalHealthPotionCount();
    const mpPots = progression.getTotalManaPotionCount();
    this.hpPotCount.textContent = `x${hpPots}`;
    this.hpPotBtn.classList.toggle('is-empty', hpPots === 0);
    this.hpPotBtn.disabled = hpPots === 0;

    this.mpPotCount.textContent = `x${mpPots}`;
    this.mpPotBtn.classList.toggle('is-empty', mpPots === 0);
    this.mpPotBtn.disabled = mpPots === 0;
  }

  dispose(): void {
    this.resetJoystick();
    this.root.remove();
  }
}
