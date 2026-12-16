import * as THREE from 'three';

/**
 * Unified PC + Mobile Input Manager for Single-Character MMORPG.
 * Keyboard/Mouse and Virtual Touch Controls feed into the exact same movement
 * vector and 3-skill + attack + dash + potion triggers.
 */
export class InputManager {
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private mouseLeftDown = false;
  private mouseLeftPressed = false;
  private mouseRightPressed = false;
  private rmbDownPos: { x: number; y: number } | null = null;

  // Unified virtual / touch input channels
  private readonly touchMove = new THREE.Vector2(0, 0);
  private touchAttackHeld = false;
  private virtualAttackPressed = false;
  private readonly virtualSkillsPressed: [boolean, boolean, boolean] = [false, false, false];
  private virtualSkillByIdPressed: string | null = null;
  private virtualDashPressed = false;
  private virtualJumpPressed = false;
  private virtualInteractPressed = false;
  private pointerAttackEnabled = true;

  private readonly canvas: HTMLCanvasElement | null;

  constructor(canvas?: HTMLCanvasElement) {
    this.canvas = canvas ?? null;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    if (this.canvas) {
      this.canvas.addEventListener('mousedown', this.onMouseDown);
      window.addEventListener('mouseup', this.onMouseUp);
      this.canvas.addEventListener('contextmenu', this.onContextMenu);
    }
  }

  setPointerAttackEnabled(enabled: boolean): void {
    this.pointerAttackEnabled = enabled;
    if (!enabled) {
      this.mouseLeftDown = false;
      this.mouseLeftPressed = false;
      this.mouseRightPressed = false;
    }
  }

  private isTextInputFocused(): boolean {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // Ignore browser/OS modifier shortcuts (e.g. Cmd+Q, Ctrl+R) so keys never get stuck
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Never hijack typing when an input field (e.g. Character Name) is focused
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'Tab' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.keysDown.has(code)) {
      this.keysPressed.add(code);
    }
    this.keysDown.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.pointerAttackEnabled) return;
    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.mouseLeftPressed = true;
    } else if (e.button === 2) {
      this.rmbDownPos = { x: e.clientX, y: e.clientY };
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseLeftDown = false;
    } else if (e.button === 2 && this.rmbDownPos) {
      // Only trigger Skill 1 on a quick stationary right-click; dragging orbits the 360° camera!
      const moved = Math.hypot(e.clientX - this.rmbDownPos.x, e.clientY - this.rmbDownPos.y);
      this.rmbDownPos = null;
      if (this.pointerAttackEnabled && moved < 6) {
        this.mouseRightPressed = true;
      }
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onBlur = (): void => {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.mouseLeftDown = false;
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;
    this.touchMove.set(0, 0);
    this.touchAttackHeld = false;
    this.virtualAttackPressed = false;
    this.virtualSkillsPressed[0] = false;
    this.virtualSkillsPressed[1] = false;
    this.virtualSkillsPressed[2] = false;
    this.virtualSkillByIdPressed = null;
    this.virtualDashPressed = false;
    this.virtualJumpPressed = false;
    this.virtualInteractPressed = false;
  };

  isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  setTouchMoveVector(x: number, y: number): void {
    const lenSq = x * x + y * y;
    if (lenSq < 0.015) {
      this.touchMove.set(0, 0);
      return;
    }
    if (lenSq > 1) {
      const inv = 1 / Math.sqrt(lenSq);
      this.touchMove.set(x * inv, y * inv);
    } else {
      this.touchMove.set(x, y);
    }
  }

  setTouchAttackHeld(held: boolean): void {
    if (held && !this.touchAttackHeld) {
      this.virtualAttackPressed = true;
    }
    this.touchAttackHeld = held;
  }

  clearTouchState(): void {
    this.touchMove.set(0, 0);
    this.touchAttackHeld = false;
  }

  getMoveVector(out = new THREE.Vector3()): THREE.Vector3 {
    let x = 0;
    let z = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) z -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) z += 1;
    if (this.isDown('KeyA')) x -= 1;
    if (this.isDown('KeyD')) x += 1;

    if (x !== 0 || z !== 0) {
      out.set(x, 0, z).normalize();
      return out;
    }

    if (this.touchMove.lengthSq() > 0.015) {
      out.set(this.touchMove.x, 0, this.touchMove.y);
      if (out.lengthSq() > 1) out.normalize();
      return out;
    }

    return out.set(0, 0, 0);
  }

  /** Keyboard 360° horizontal camera yaw rotation via Q / E (and ArrowLeft / ArrowRight) */
  getCameraYawInput(): number {
    if (this.isTextInputFocused()) return 0;
    let yaw = 0;
    if (this.isDown('KeyQ') || this.isDown('ArrowLeft')) yaw += 1;
    if (this.isDown('KeyE') || this.isDown('ArrowRight')) yaw -= 1;
    return yaw;
  }

  /** Instant rising-edge Basic Attack tap: Left Click (PC), Digit4, Hotbar click, or Touch Attack press */
  consumeAttack(): boolean {
    return (
      this.mouseLeftPressed ||
      this.wasPressed('Digit4') ||
      this.virtualAttackPressed
    );
  }

  /** True while Basic Attack button (Left Mouse / Digit4 / Touch Attack) is continuously held for Charge Heavy Attack */
  isAttackHeld(): boolean {
    return this.mouseLeftDown || this.isDown('Digit4') || this.touchAttackHeld;
  }

  /** Active Skill Slots: 0 = [1] / RMB, 1 = [2], 2 = [3] (Ultimate) */
  consumeSkillSlot(slotIndex: 0 | 1 | 2): boolean {
    if (slotIndex === 0) {
      return this.wasPressed('Digit1') || this.mouseRightPressed || this.virtualSkillsPressed[0];
    }
    if (slotIndex === 1) {
      return this.wasPressed('Digit2') || this.virtualSkillsPressed[1];
    }
    return this.wasPressed('Digit3') || this.virtualSkillsPressed[2];
  }

  /** Jump: V (PC) or Touch Jump button (Mobile) — never triggered by Space */
  consumeJump(): boolean {
    return this.wasPressed('KeyV') || this.virtualJumpPressed;
  }

  /** Dash / Dodge: Space (PC), Shift (PC secondary), or Touch Dash — never triggers Jump */
  consumeDash(): boolean {
    return (
      this.wasPressed('Space') ||
      this.wasPressed('ShiftLeft') ||
      this.wasPressed('ShiftRight') ||
      this.virtualDashPressed
    );
  }

  consumeInteract(): boolean {
    return this.wasPressed('KeyF') || this.virtualInteractPressed;
  }

  triggerVirtualAttack(): void {
    this.virtualAttackPressed = true;
  }

  triggerVirtualSkill(slotIndex: 0 | 1 | 2): void {
    this.virtualSkillsPressed[slotIndex] = true;
  }

  triggerVirtualSkillById(skillId: string): void {
    this.virtualSkillByIdPressed = skillId;
  }

  consumeVirtualSkillById(): string | null {
    const id = this.virtualSkillByIdPressed;
    this.virtualSkillByIdPressed = null;
    return id;
  }

  consumeQuickSlotKey(): 0 | 1 | 2 | 3 | 4 | null {
    return null;
  }

  /** Quick HP Potion shortcut: 5 or H */
  consumeHpPotion(): boolean {
    return this.wasPressed('Digit5') || this.wasPressed('KeyH');
  }

  /** Companion Toggle shortcut: G */
  consumeCompanionToggle(): boolean {
    return this.wasPressed('KeyG');
  }

  triggerVirtualDash(): void {
    this.virtualDashPressed = true;
  }

  triggerVirtualJump(): void {
    this.virtualJumpPressed = true;
  }

  triggerVirtualInteract(): void {
    this.virtualInteractPressed = true;
  }

  consumeInventoryToggle(): boolean {
    return this.wasPressed('KeyI') || this.wasPressed('KeyB');
  }

  consumeCharacterToggle(): boolean {
    return this.wasPressed('KeyC');
  }

  consumeSkillsToggle(): boolean {
    return this.wasPressed('KeyK');
  }

  consumeQuestsToggle(): boolean {
    return this.wasPressed('KeyJ');
  }

  consumeMapToggle(): boolean {
    return this.wasPressed('KeyM');
  }

  consumeEscape(): boolean {
    return this.wasPressed('Escape');
  }

  consumeRestart(): boolean {
    return this.wasPressed('KeyR');
  }

  consumeAdvanceTime(): boolean {
    return this.wasPressed('KeyT');
  }

  consumeAutoCombatToggle(): boolean {
    return this.wasPressed('KeyZ');
  }

  endFrame(): void {
    this.keysPressed.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;
    this.virtualAttackPressed = false;
    this.virtualSkillsPressed[0] = false;
    this.virtualSkillsPressed[1] = false;
    this.virtualSkillsPressed[2] = false;
    this.virtualSkillByIdPressed = null;
    this.virtualDashPressed = false;
    this.virtualJumpPressed = false;
    this.virtualInteractPressed = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onMouseDown);
      window.removeEventListener('mouseup', this.onMouseUp);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    }
  }
}
