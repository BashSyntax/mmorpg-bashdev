import type { InputManager } from '../core/Input';
import type { PartyMember } from '../entities/PartyMember';

/**
 * Multi-touch Virtual Controller Overlay for Mobile Mode.
 * - Left side: Floating/fixed 360° Virtual Analog Joystick feeding InputManager.setTouchMoveVector
 * - Right side: Thumb-friendly Action Arc (Attack hold-to-combo, Skill w/ CD & MP, Dash, Interact)
 * - Portrait orientation hint: gentle dismissible banner encouraging landscape play
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly joystickZone: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;

  private readonly attackBtn: HTMLButtonElement;
  private readonly attackIcon: HTMLSpanElement;
  private readonly skillBtn: HTMLButtonElement;
  private readonly skillIcon: HTMLSpanElement;
  private readonly skillMpEl: HTMLSpanElement;
  private readonly skillLabelEl: HTMLSpanElement;
  private readonly skillCdOverlay: HTMLDivElement;
  private readonly skillCdText: HTMLSpanElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly dashCdOverlay: HTMLDivElement;
  private readonly interactBtn: HTMLButtonElement;

  private visible = false;
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private readonly maxRadius = 46;

  private attackPointerId: number | null = null;

  constructor(
    parent: HTMLElement,
    private readonly input: InputManager,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls-layer hidden';
    this.root.id = 'touch-controls';
    this.root.innerHTML = `
      <!-- LEFT SIDE: FLOATING/FIXED 360° VIRTUAL ANALOG JOYSTICK -->
      <div class="touch-joystick-zone" id="touch-joystick-zone" aria-label="Movement Joystick">
        <div class="touch-joystick-base" id="touch-joystick-base">
          <div class="joystick-crosshair"></div>
          <div class="touch-joystick-knob" id="touch-joystick-knob"></div>
        </div>
      </div>

      <!-- RIGHT SIDE: THUMB-FRIENDLY ACTION ARC -->
      <div class="touch-action-cluster" id="touch-action-cluster">
        <button class="touch-btn touch-btn-interact" id="touch-btn-interact" type="button" aria-label="Interact">
          <span class="touch-btn-icon">✦</span>
          <span class="touch-btn-sub">USE</span>
        </button>

        <button class="touch-btn touch-btn-skill" id="touch-btn-skill" type="button" aria-label="Class Skill">
          <span class="touch-skill-mp" id="touch-skill-mp">22 MP</span>
          <span class="touch-btn-icon" id="touch-skill-icon">🌀</span>
          <span class="touch-btn-sub" id="touch-skill-label">SKILL</span>
          <div class="touch-cd-overlay hidden" id="touch-skill-cd">
            <span class="touch-cd-text" id="touch-skill-cd-text"></span>
          </div>
        </button>

        <button class="touch-btn touch-btn-dash" id="touch-btn-dash" type="button" aria-label="Dash">
          <span class="touch-btn-icon">💨</span>
          <span class="touch-btn-sub">DASH</span>
          <div class="touch-cd-overlay hidden" id="touch-dash-cd"></div>
        </button>

        <button class="touch-btn touch-btn-attack" id="touch-btn-attack" type="button" aria-label="Basic Attack">
          <span class="touch-btn-icon" id="touch-attack-icon">⚔️</span>
          <span class="touch-btn-sub">ATK</span>
        </button>
      </div>
    `;

    parent.appendChild(this.root);

    this.joystickZone = this.root.querySelector('#touch-joystick-zone')!;
    this.joystickBase = this.root.querySelector('#touch-joystick-base')!;
    this.joystickKnob = this.root.querySelector('#touch-joystick-knob')!;

    this.attackBtn = this.root.querySelector('#touch-btn-attack')!;
    this.attackIcon = this.root.querySelector('#touch-attack-icon')!;
    this.skillBtn = this.root.querySelector('#touch-btn-skill')!;
    this.skillIcon = this.root.querySelector('#touch-skill-icon')!;
    this.skillMpEl = this.root.querySelector('#touch-skill-mp')!;
    this.skillLabelEl = this.root.querySelector('#touch-skill-label')!;
    this.skillCdOverlay = this.root.querySelector('#touch-skill-cd')!;
    this.skillCdText = this.root.querySelector('#touch-skill-cd-text')!;
    this.dashBtn = this.root.querySelector('#touch-btn-dash')!;
    this.dashCdOverlay = this.root.querySelector('#touch-dash-cd')!;
    this.interactBtn = this.root.querySelector('#touch-btn-interact')!;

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

      // Float joystick base gently to the thumb touchdown position inside the zone
      const zoneRect = this.joystickZone.getBoundingClientRect();
      const localX = Math.max(58, Math.min(zoneRect.width - 58, e.clientX - zoneRect.left));
      const localY = Math.max(58, Math.min(zoneRect.height - 58, e.clientY - zoneRect.top));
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
      // Smoothly remap 0.14..1 -> 0.25..1 so movement feels crisp and agile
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
    // Prevent context menu on long press
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

    // Attack: supports tap AND hold-to-combo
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

    // Skill (mirrors K / FINISH!)
    this.skillBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.skillBtn.classList.add('is-pressed');
      this.input.triggerVirtualSpecial();
    });
    const releaseSkill = () => this.skillBtn.classList.remove('is-pressed');
    this.skillBtn.addEventListener('pointerup', releaseSkill);
    this.skillBtn.addEventListener('pointercancel', releaseSkill);
    this.skillBtn.addEventListener('pointerleave', releaseSkill);

    // Dash (mirrors Space)
    this.dashBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.dashBtn.classList.add('is-pressed');
      this.input.triggerVirtualDash();
    });
    const releaseDash = () => this.dashBtn.classList.remove('is-pressed');
    this.dashBtn.addEventListener('pointerup', releaseDash);
    this.dashBtn.addEventListener('pointercancel', releaseDash);
    this.dashBtn.addEventListener('pointerleave', releaseDash);

    // Contextual Interact (mirrors F)
    this.interactBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.interactBtn.classList.add('is-pressed');
      this.input.triggerVirtualInteract();
    });
    const releaseInteract = () => this.interactBtn.classList.remove('is-pressed');
    this.interactBtn.addEventListener('pointerup', releaseInteract);
    this.interactBtn.addEventListener('pointercancel', releaseInteract);
    this.interactBtn.addEventListener('pointerleave', releaseInteract);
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

  /** Sync button visuals (class icon, skill CD/MP/FINISH!, dash CD, interact highlight) */
  update(activeMember: PartyMember, hasBrokenEnemyInRange: boolean, hasInteractableNearby: boolean): void {
    if (!this.visible) return;

    if (activeMember.role === 'warrior') {
      this.attackIcon.textContent = '⚔️';
      this.skillIcon.textContent = '🌀';
    } else if (activeMember.role === 'mage') {
      this.attackIcon.textContent = '✨';
      this.skillIcon.textContent = '💥';
    } else {
      this.attackIcon.textContent = '🏹';
      this.skillIcon.textContent = '🎯';
    }

    // Skill button state (cooldown + MP + FINISH!)
    const mpCost = activeMember.skillMpCost;
    const hasEnoughMp = activeMember.mp >= mpCost;
    const onCd = activeMember.specialCooldown > 0;

    if (hasBrokenEnemyInRange) {
      this.skillBtn.classList.add('is-finish-ready');
      this.skillBtn.classList.remove('is-cooling', 'is-no-mp');
      this.skillLabelEl.textContent = 'FINISH!';
      this.skillMpEl.textContent = 'FREE';
      this.skillCdOverlay.classList.add('hidden');
    } else {
      this.skillBtn.classList.remove('is-finish-ready');
      this.skillLabelEl.textContent = 'SKILL';
      this.skillMpEl.textContent = `${mpCost} MP`;
      this.skillBtn.classList.toggle('is-no-mp', !hasEnoughMp);
      this.skillBtn.classList.toggle('is-cooling', onCd);

      if (onCd) {
        const frac = Math.max(0, Math.min(1, activeMember.specialCooldown / activeMember.specialMaxCooldown));
        this.skillCdOverlay.classList.remove('hidden');
        this.skillCdOverlay.style.height = `${(frac * 100).toFixed(1)}%`;
        this.skillCdText.textContent = `${activeMember.specialCooldown.toFixed(1)}s`;
      } else {
        this.skillCdOverlay.classList.add('hidden');
      }
    }

    // Dash cooldown overlay
    if (activeMember.dashCooldown > 0) {
      const frac = Math.max(0, Math.min(1, activeMember.dashCooldown / activeMember.dashMaxCooldown));
      this.dashCdOverlay.classList.remove('hidden');
      this.dashCdOverlay.style.height = `${(frac * 100).toFixed(1)}%`;
    } else {
      this.dashCdOverlay.classList.add('hidden');
    }

    // Contextual Interact button highlight (e.g. nearby loot / future NPCs)
    this.interactBtn.classList.toggle('has-context', hasInteractableNearby);
  }

  dispose(): void {
    this.resetJoystick();
    this.root.remove();
  }
}
