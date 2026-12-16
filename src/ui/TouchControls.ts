import type { InputManager } from '../core/Input';
import type { WorldNPC } from '../entities/NPC';
import type { Player } from '../entities/Player';
import { getItemDef } from '../systems/Items';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { getSkillDef, getSkillsForClass } from '../systems/SkillsSystem';
import type { NearbyLadderInfo } from '../world/ElevationSystem';
import { applyIconToElement, renderIconHtml } from './IconMapper';

export interface TouchControlsCallbacks {
  onTalkNPC: () => void;
  onClimbLadder?: () => void;
  onUseHpPotion?: () => void;
  onToggleAutoCombat?: () => void;
  onCycleCompanion?: () => void;
}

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
 * - Bottom-center: Unified Utility Pill Dock (`[ HP ] [ MP ] | [ AUTO ]`, 38–42px buttons)
 * - Right side Ergonomic Right-Thumb Combat Cluster:
 *     Basic Attack (64×64, bottom-right anchor, tap = combo / hold 0.65s = Charge Attack with radial ring),
 *     Dash / Dodge (48×48, 8 o'clock directly left of Attack, boot/wind icon + radial cooldown sweep),
 *     Jump (44×44, 1 o'clock above-right of Attack for smooth Jump → Attack Air Attack swipe),
 *     3 Active Skills (44×44 each, 9:30 to 11:30 curved arc along upper-left perimeter),
 *     Contextual Interact / Climb button (above-left of Skill Arc, only visible when in range).
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly joystickZone: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;

  private readonly attackBtn: HTMLButtonElement;
  private readonly attackIcon: HTMLElement;
  private readonly attackChargeRing: HTMLDivElement;
  private readonly skillBtns: [TouchSkillUI, TouchSkillUI, TouchSkillUI];
  private readonly skill4Btn: HTMLButtonElement;
  private readonly skill4Icon: HTMLElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly dashCdSweep: HTMLDivElement;
  private readonly dashCdText: HTMLSpanElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly talkBtn: HTMLButtonElement;
  private readonly talkIconEl: HTMLSpanElement;
  private readonly talkLabelEl: HTMLSpanElement;
  private readonly utilHpBtn: HTMLButtonElement;
  private readonly utilHpCount: HTMLSpanElement;
  private readonly utilHpCdSweep: HTMLDivElement;
  private readonly utilHpCdText: HTMLSpanElement;
  private readonly utilAutoBtn: HTMLButtonElement;
  private readonly utilCompanionBtn: HTMLButtonElement;
  private readonly utilCompanionTag: HTMLSpanElement;
  private activeContextAction: 'npc' | 'ladder' | null = null;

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

      <!-- ZONE D: CONTEXTUAL INTERACT / CLIMB PILL (CENTERED ABOVE UTILITY PILL, ONLY WHEN IN RANGE) -->
      <button class="touch-talk-btn hidden" id="touch-btn-talk" type="button" aria-label="Interact">
        <span class="touch-talk-icon" id="touch-talk-icon" aria-hidden="true">💬</span>
        <span class="touch-talk-label" id="touch-talk-label">Talk</span>
      </button>

      <!-- ZONE C: BOTTOM-CENTER LOW-RISK UTILITY PILL (HP POTION · AUTO-BATTLE · COMPANION) -->
      <div class="touch-util-pill" id="touch-util-pill" aria-label="Utility Controls">
        <button class="touch-util-btn touch-util-hp" id="touch-util-hp" type="button" aria-label="Drink HP Potion">
          ${renderIconHtml('potion_hp', 'touch-util-art')}
          <span class="touch-util-count" id="touch-util-hp-count">0</span>
          <div class="touch-cd-radial hidden" id="touch-util-hp-cd">
            <span class="touch-cd-text" id="touch-util-hp-cd-text"></span>
          </div>
        </button>

        <button class="touch-util-btn touch-util-auto" id="touch-util-auto" type="button" aria-label="Toggle Auto-Battle" aria-pressed="false">
          <span class="touch-util-glyph" aria-hidden="true">⚔️</span>
          <span class="touch-util-lbl">AUTO</span>
        </button>

        <button class="touch-util-btn touch-util-companion" id="touch-util-companion" type="button" aria-label="Toggle AI Companion">
          <span class="touch-util-glyph" aria-hidden="true">🛡️</span>
          <span class="touch-util-lbl" id="touch-util-companion-tag">ALLY</span>
        </button>
      </div>

      <!-- ZONE B: BOTTOM-RIGHT ERGONOMIC RIGHT-THUMB COMBAT CLUSTER -->
      <div class="touch-action-cluster" id="touch-action-cluster" aria-label="Combat Actions">
        <!-- Skill 1 (Outer Arc Slot 1) -->
        <button class="touch-btn touch-btn-skill touch-skill-0" id="touch-skill-0" type="button" aria-label="Skill 1">
          <span class="pixel-icon touch-skill-art" id="touch-skill-0-icon"></span>
          <span class="touch-skill-mp" id="touch-skill-0-mp"></span>
          <div class="touch-cd-radial hidden" id="touch-skill-0-cd">
            <span class="touch-cd-text" id="touch-skill-0-cd-text"></span>
          </div>
        </button>

        <!-- Skill 2 (Outer Arc Slot 2) -->
        <button class="touch-btn touch-btn-skill touch-skill-1" id="touch-skill-1" type="button" aria-label="Skill 2">
          <span class="pixel-icon touch-skill-art" id="touch-skill-1-icon"></span>
          <span class="touch-skill-mp" id="touch-skill-1-mp"></span>
          <div class="touch-cd-radial hidden" id="touch-skill-1-cd">
            <span class="touch-cd-text" id="touch-skill-1-cd-text"></span>
          </div>
        </button>

        <!-- Skill 3 / Ultimate (Outer Arc Slot 3) -->
        <button class="touch-btn touch-btn-skill touch-skill-2" id="touch-skill-2" type="button" aria-label="Ultimate Skill">
          <span class="pixel-icon touch-skill-art" id="touch-skill-2-icon"></span>
          <span class="touch-skill-mp" id="touch-skill-2-mp"></span>
          <div class="touch-cd-radial hidden" id="touch-skill-2-cd">
            <span class="touch-cd-text" id="touch-skill-2-cd-text"></span>
          </div>
        </button>

        <!-- Skill 4 / Weapon Strike (Outer Arc Slot 4) -->
        <button class="touch-btn touch-btn-skill touch-skill-3" id="touch-skill-3" type="button" aria-label="Weapon Strike">
          <span class="pixel-icon touch-skill-art" id="touch-skill-3-icon"></span>
          <span class="touch-skill-mp">STRIKE</span>
        </button>

        <!-- Dash / Dodge (48×48 — 8 o'clock, instant reflex left of Basic Attack) -->
        <button class="touch-btn touch-btn-dash" id="touch-btn-dash" type="button" aria-label="Dash">
          ${renderIconHtml('dash', 'touch-skill-art')}
          <div class="touch-cd-radial hidden" id="touch-dash-cd">
            <span class="touch-cd-text" id="touch-dash-cd-text"></span>
          </div>
        </button>

        <!-- Jump (44×44 — 1 o'clock, above-right of Attack for swipe-down Air Attack) -->
        <button class="touch-btn touch-btn-jump" id="touch-btn-jump" type="button" aria-label="Jump">
          <span class="touch-jump-glyph" aria-hidden="true">⤴</span>
          <span class="touch-jump-lbl">JUMP</span>
        </button>

        <!-- Basic Attack (66×66 Primary Visual Anchor, Tap = Combo / Hold 0.65s = Charge Attack) -->
        <button class="touch-btn touch-btn-attack" id="touch-btn-attack" type="button" aria-label="Basic Attack">
          <div class="touch-charge-ring hidden" id="touch-attack-charge-ring" aria-hidden="true"></div>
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
    this.attackChargeRing = this.root.querySelector('#touch-attack-charge-ring')!;
    this.skillBtns = ([0, 1, 2] as const).map((i) => ({
      btn: this.root.querySelector<HTMLButtonElement>(`#touch-skill-${i}`)!,
      icon: this.root.querySelector<HTMLElement>(`#touch-skill-${i}-icon`)!,
      mp: this.root.querySelector<HTMLSpanElement>(`#touch-skill-${i}-mp`)!,
      cdSweep: this.root.querySelector<HTMLDivElement>(`#touch-skill-${i}-cd`)!,
      cdText: this.root.querySelector<HTMLSpanElement>(`#touch-skill-${i}-cd-text`)!,
    })) as [TouchSkillUI, TouchSkillUI, TouchSkillUI];

    this.skill4Btn = this.root.querySelector('#touch-skill-3')!;
    this.skill4Icon = this.root.querySelector('#touch-skill-3-icon')!;
    this.dashBtn = this.root.querySelector('#touch-btn-dash')!;
    this.dashCdSweep = this.root.querySelector('#touch-dash-cd')!;
    this.dashCdText = this.root.querySelector('#touch-dash-cd-text')!;
    this.jumpBtn = this.root.querySelector('#touch-btn-jump')!;
    this.talkBtn = this.root.querySelector('#touch-btn-talk')!;
    this.talkIconEl = this.root.querySelector('#touch-talk-icon')!;
    this.talkLabelEl = this.root.querySelector('#touch-talk-label')!;
    this.utilHpBtn = this.root.querySelector('#touch-util-hp')!;
    this.utilHpCount = this.root.querySelector('#touch-util-hp-count')!;
    this.utilHpCdSweep = this.root.querySelector('#touch-util-hp-cd')!;
    this.utilHpCdText = this.root.querySelector('#touch-util-hp-cd-text')!;
    this.utilAutoBtn = this.root.querySelector('#touch-util-auto')!;
    this.utilCompanionBtn = this.root.querySelector('#touch-util-companion')!;
    this.utilCompanionTag = this.root.querySelector('#touch-util-companion-tag')!;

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
      e.stopPropagation();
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

    // Helper: bind a tap button with pointer capture & move-event isolation so touch-drags
    // starting on any combat/utility button NEVER trigger the 360° horizontal camera orbit.
    const bindIsolatedTap = (btn: HTMLButtonElement, onPress: () => void) => {
      let activePointerId: number | null = null;
      btn.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (btn.disabled) return;
        activePointerId = e.pointerId;
        try {
          btn.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic/non-capturable pointer events
        }
        btn.classList.add('is-pressed');
        onPress();
      });
      btn.addEventListener('pointermove', (e: PointerEvent) => {
        if (activePointerId !== null && e.pointerId === activePointerId) {
          e.preventDefault();
          e.stopPropagation();
        }
      });
      const release = (e: PointerEvent) => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        activePointerId = null;
        btn.classList.remove('is-pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    };

    // Basic Attack (tap + hold-to-combo, pointer-captured so thumb drags never orbit camera)
    this.attackBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.attackPointerId = e.pointerId;
      try {
        this.attackBtn.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic/non-capturable pointer events
      }
      this.attackBtn.classList.add('is-pressed');
      this.input.setTouchAttackHeld(true);
    });
    this.attackBtn.addEventListener('pointermove', (e: PointerEvent) => {
      if (this.attackPointerId !== null && e.pointerId === this.attackPointerId) {
        e.preventDefault();
        e.stopPropagation();
      }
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

    // 4 Active Skill Slots (Outer Arc)
    ([0, 1, 2] as const).forEach((idx) => {
      bindIsolatedTap(this.skillBtns[idx].btn, () => this.input.triggerVirtualSkill(idx));
    });
    bindIsolatedTap(this.skill4Btn, () => this.input.triggerVirtualAttack());

    // Dash (8 o'clock) & Jump (1 o'clock)
    bindIsolatedTap(this.dashBtn, () => this.input.triggerVirtualDash());
    bindIsolatedTap(this.jumpBtn, () => this.input.triggerVirtualJump());

    // Zone C Bottom-Center Utility Pill (HP Potion, Auto-Battle, Companion)
    bindIsolatedTap(this.utilHpBtn, () => this.callbacks.onUseHpPotion?.());
    bindIsolatedTap(this.utilAutoBtn, () => this.callbacks.onToggleAutoCombat?.());
    bindIsolatedTap(this.utilCompanionBtn, () => this.callbacks.onCycleCompanion?.());

    // Contextual NPC Talk Button (safely above bottom-center Quick-Slot Dock)
    bindIsolatedTap(this.talkBtn, () => {
      if (this.activeContextAction === 'ladder') {
        this.callbacks.onClimbLadder?.();
      } else {
        this.callbacks.onTalkNPC();
      }
    });
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.resetJoystick();
      this.attackPointerId = null;
      this.attackBtn.classList.remove('is-pressed', 'is-charging', 'is-charge-ready');
      this.attackChargeRing.classList.add('hidden');
      this.attackChargeRing.classList.remove('is-charge-full');
      this.input.clearTouchState();
    }
  }

  update(
    player: Player | null,
    hasBrokenEnemyInRange: boolean,
    progression: ProgressionSystem,
    nearbyNpc: WorldNPC | null = null,
    nearbyLadder: NearbyLadderInfo | null = null,
    autoCombatActive = false,
    companionMode: 'off' | 'cleric' | 'knight' = 'off',
  ): void {
    if (!this.visible || !player) return;

    // 0. Contextual NPC Talk or Ladder Climb Button (above-left of Skill Arc, only when in range)
    if (nearbyNpc) {
      this.activeContextAction = 'npc';
      this.talkBtn.classList.remove('hidden');
      this.talkIconEl.textContent = '💬';
      this.talkLabelEl.textContent = `Talk · ${nearbyNpc.shortName}`;
    } else if (nearbyLadder && !player.isClimbing) {
      this.activeContextAction = 'ladder';
      this.talkBtn.classList.remove('hidden');
      this.talkIconEl.textContent = '🪜';
      this.talkLabelEl.textContent = nearbyLadder.promptText;
    } else {
      this.activeContextAction = null;
      this.talkBtn.classList.add('hidden');
    }

    // 1. Basic Attack icon + circular radial Charge Attack progress ring
    const equippedWeaponId = progression.character?.equipment.weapon ?? null;
    const equippedWeapon = equippedWeaponId ? getItemDef(equippedWeaponId) : null;
    const attackIconId = equippedWeapon?.iconId ?? `basic_${player.role}`;
    if (attackIconId !== this.lastAttackIconId) {
      this.lastAttackIconId = attackIconId;
      applyIconToElement(this.attackIcon, attackIconId);
      applyIconToElement(this.skill4Icon, attackIconId);
    }

    const charge = player.chargeProgress;
    if (charge > 0.01) {
      const deg = Math.min(360, charge * 360);
      const isFull = charge >= 0.999;
      const ringColor = isFull ? '#fff29c' : '#ffb84d';
      this.attackChargeRing.classList.remove('hidden');
      this.attackChargeRing.classList.toggle('is-charge-full', isFull);
      this.attackChargeRing.style.background = `conic-gradient(${ringColor} ${deg.toFixed(1)}deg, rgba(255, 255, 255, 0.14) 0deg)`;
      this.attackBtn.classList.add('is-charging');
      this.attackBtn.classList.toggle('is-charge-ready', isFull);
    } else {
      this.attackChargeRing.classList.add('hidden');
      this.attackChargeRing.classList.remove('is-charge-full');
      this.attackBtn.classList.remove('is-charging', 'is-charge-ready');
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
        ui.btn.classList.remove('is-unlearned', 'is-finish-ready', 'is-no-mp', 'is-cooling');
        if (fallbackSk) {
          if (this.lastSkillIconIds[idx] !== fallbackSk.iconId) {
            this.lastSkillIconIds[idx] = fallbackSk.iconId;
            applyIconToElement(ui.icon, fallbackSk.iconId);
          }
          const heroLvl = progression.character?.level ?? 1;
          ui.mp.textContent = heroLvl < fallbackSk.unlockLevel ? `🔒L${fallbackSk.unlockLevel}` : '🔒';
          ui.btn.setAttribute('aria-label', `${fallbackSk.name} (Unlocks Lv.${fallbackSk.unlockLevel})`);
        } else {
          this.lastSkillIconIds[idx] = '';
          ui.icon.style.backgroundImage = 'none';
          ui.mp.textContent = '—';
        }
        ui.cdSweep.classList.add('hidden');
        continue;
      }

      if (this.lastSkillIconIds[idx] !== sk.iconId) {
        this.lastSkillIconIds[idx] = sk.iconId;
        applyIconToElement(ui.icon, sk.iconId);
        ui.btn.setAttribute('aria-label', sk.name);
      }

      const charLevelMet = player.level >= sk.unlockLevel;
      const skillLvl = player.getSkillLevel(sk.id);
      const isLearned = charLevelMet && skillLvl >= 1;

      if (!isLearned) {
        ui.btn.classList.toggle('is-locked', !charLevelMet);
        ui.btn.classList.toggle('is-unlearned', charLevelMet);
        ui.btn.classList.remove('is-finish-ready', 'is-no-mp', 'is-cooling');
        ui.mp.textContent = charLevelMet ? '🔒' : `🔒L${sk.unlockLevel}`;
        ui.cdSweep.classList.add('hidden');
        continue;
      }

      ui.btn.classList.remove('is-locked', 'is-unlearned');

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

    // 4. Zone C Bottom-Center Utility Pill (HP Potion, Auto-Battle, Companion)
    let totalHpPots = 0;
    for (const stack of progression.inventory) {
      const def = getItemDef(stack.itemId);
      if (def && def.category === 'consumable' && (def.healHp || def.healHpPct)) {
        totalHpPots += stack.quantity;
      }
    }
    this.utilHpCount.textContent = `${totalHpPots}`;
    this.utilHpBtn.classList.toggle('is-empty', totalHpPots <= 0);
    if (player.hpPotionCooldown > 0) {
      const deg = Math.min(360, (player.hpPotionCooldown / 3.0) * 360);
      this.utilHpCdSweep.classList.remove('hidden');
      this.utilHpCdSweep.style.background = `conic-gradient(rgba(12, 7, 4, 0.84) ${deg.toFixed(1)}deg, transparent 0deg)`;
      this.utilHpCdText.textContent = `${player.hpPotionCooldown.toFixed(1)}`;
    } else {
      this.utilHpCdSweep.classList.add('hidden');
      this.utilHpCdText.textContent = '';
    }

    this.utilAutoBtn.classList.toggle('is-active', autoCombatActive);
    this.utilAutoBtn.setAttribute('aria-pressed', autoCombatActive ? 'true' : 'false');
    this.utilCompanionBtn.classList.toggle('is-active', companionMode !== 'off');
    this.utilCompanionTag.textContent =
      companionMode === 'cleric' ? 'CLERIC' : companionMode === 'knight' ? 'KNIGHT' : 'ALLY';
  }

  dispose(): void {
    this.resetJoystick();
    this.root.remove();
  }
}
