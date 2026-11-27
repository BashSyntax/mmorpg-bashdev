import * as THREE from 'three';

export class InputManager {
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private mouseLeftPressed = false;
  private mouseRightPressed = false;
  private virtualAttackPressed = false;
  private virtualSpecialPressed = false;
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
  };

  isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  getMoveVector(out = new THREE.Vector3()): THREE.Vector3 {
    let x = 0;
    let z = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) z -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) z += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    out.set(x, 0, z);
    if (out.lengthSq() > 0) out.normalize();
    return out;
  }

  /** Basic Attack: J or Left Click on game canvas or Hotbar click */
  consumeAttack(): boolean {
    return this.wasPressed('KeyJ') || this.mouseLeftPressed || this.virtualAttackPressed;
  }

  /** Class Skill / FINISH!: K or Right Click on game canvas or Hotbar click */
  consumeSpecial(): boolean {
    return this.wasPressed('KeyK') || this.mouseRightPressed || this.virtualSpecialPressed;
  }

  triggerVirtualAttack(): void {
    this.virtualAttackPressed = true;
  }

  triggerVirtualSpecial(): void {
    this.virtualSpecialPressed = true;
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

  /** Dash: Space (with Shift alias) */
  consumeDash(): boolean {
    return (
      this.wasPressed('Space') ||
      this.wasPressed('ShiftLeft') ||
      this.wasPressed('ShiftRight')
    );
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
