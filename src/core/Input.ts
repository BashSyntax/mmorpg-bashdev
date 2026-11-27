import * as THREE from 'three';

/**
 * Unified PC + Mobile Input Manager.
 * Both Keyboard/Mouse and Virtual Touch Controls feed into the exact same movement
 * vector and action triggers so combat & movement logic stays 100% shared.
 */
export class InputManager {
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private mouseLeftPressed = false;
  private mouseRightPressed = false;

  // Unified virtual / touch input channels
  private readonly touchMove = new THREE.Vector2(0, 0);
  private touchAttackHeld = false;
  private virtualAttackPressed = false;
  private virtualSpecialPressed = false;
  private virtualDashPressed = false;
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
      this.canvas.addEventListener('contextmenu', this.onContextMenu);
    }
  }

  /** Disable raw canvas LMB/RMB attacks when Mobile Touch Controls are active */
  setPointerAttackEnabled(enabled: boolean): void {
    this.pointerAttackEnabled = enabled;
    if (!enabled) {
      this.mouseLeftPressed = false;
      this.mouseRightPressed = false;
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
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
      this.mouseLeftPressed = true;
    } else if (e.button === 2) {
      this.mouseRightPressed = true;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onBlur = (): void => {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;
    this.touchMove.set(0, 0);
    this.touchAttackHeld = false;
    this.virtualAttackPressed = false;
    this.virtualSpecialPressed = false;
    this.virtualDashPressed = false;
    this.virtualInteractPressed = false;
  };

  isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  /** Set normalized 2D analog stick input (x: -1..1 left/right, y: -1..1 up/down) */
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

  /** Hold-to-combo attack channel for Mobile Touch Attack button */
  setTouchAttackHeld(held: boolean): void {
    if (held && !this.touchAttackHeld) {
      this.virtualAttackPressed = true;
    }
    this.touchAttackHeld = held;
  }

  /** Reset transient touch states (e.g. when opening Inventory modal or switching modes) */
  clearTouchState(): void {
    this.touchMove.set(0, 0);
    this.touchAttackHeld = false;
  }

  /**
   * Unified 8-POV camera-relative movement vector combining Keyboard (WASD/Arrows)
   * and Touch Virtual Analog Joystick.
   */
  getMoveVector(out = new THREE.Vector3()): THREE.Vector3 {
    let x = 0;
    let z = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) z -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) z += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;

    if (x !== 0 || z !== 0) {
      out.set(x, 0, z).normalize();
      return out;
    }

    if (this.touchMove.lengthSq() > 0.015) {
      out.set(this.touchMove.x, 0, this.touchMove.y);
      // Keep full responsiveness past deadzone while honoring subtle analog tilt
      if (out.lengthSq() > 1) {
        out.normalize();
      }
      return out;
    }

    return out.set(0, 0, 0);
  }

  /** Basic Attack: J, Left Click (PC), Hotbar tap, or Touch Attack hold-to-combo */
  consumeAttack(): boolean {
    return (
      this.wasPressed('KeyJ') ||
      this.mouseLeftPressed ||
      this.virtualAttackPressed ||
      this.touchAttackHeld
    );
  }

  /** Class Skill / FINISH!: K, Right Click (PC), Hotbar tap, or Touch Skill button */
  consumeSpecial(): boolean {
    return this.wasPressed('KeyK') || this.mouseRightPressed || this.virtualSpecialPressed;
  }

  /** Dash: Space / Shift or Touch Dash button */
  consumeDash(): boolean {
    return (
      this.wasPressed('Space') ||
      this.wasPressed('ShiftLeft') ||
      this.wasPressed('ShiftRight') ||
      this.virtualDashPressed
    );
  }

  /** Contextual Interact: F or Touch Interact button */
  consumeInteract(): boolean {
    return this.wasPressed('KeyF') || this.virtualInteractPressed;
  }

  triggerVirtualAttack(): void {
    this.virtualAttackPressed = true;
  }

  triggerVirtualSpecial(): void {
    this.virtualSpecialPressed = true;
  }

  triggerVirtualDash(): void {
    this.virtualDashPressed = true;
  }

  triggerVirtualInteract(): void {
    this.virtualInteractPressed = true;
  }

  /** Use Health Potion: Q */
  consumeHealthPotion(): boolean {
    return this.wasPressed('KeyQ');
  }

  /** Use Mana Potion: E */
  consumeManaPotion(): boolean {
    return this.wasPressed('KeyE');
  }

  /** Toggle Inventory & Equipment Modal: I */
  consumeInventoryToggle(): boolean {
    return this.wasPressed('KeyI');
  }

  consumeEscape(): boolean {
    return this.wasPressed('Escape');
  }

  /** Direct Party Switch: 1 -> Warrior (0), 2 -> Mage (1), 3 -> Archer (2) */
  consumeSwitchSlot(): number | null {
    if (this.wasPressed('Digit1')) return 0;
    if (this.wasPressed('Digit2')) return 1;
    if (this.wasPressed('Digit3')) return 2;
    return null;
  }

  /** Cycle to next alive party member: Tab */
  consumeCycleParty(): boolean {
    return this.wasPressed('Tab');
  }

  consumeRestart(): boolean {
    return this.wasPressed('KeyR');
  }

  consumeAdvanceTime(): boolean {
    return this.wasPressed('KeyT');
  }

  endFrame(): void {
    this.keysPressed.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;
    this.virtualAttackPressed = false;
    this.virtualSpecialPressed = false;
    this.virtualDashPressed = false;
    this.virtualInteractPressed = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onMouseDown);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    }
  }
}
