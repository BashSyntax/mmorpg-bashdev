import * as THREE from 'three';

export interface CameraBoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Permanently locked classic HD-2D elevation angle (28° above ground plane) —
 * prevents vertical tilting or top-down drone views while showcasing horizon depth,
 * town architecture, NPCs, and upright 2.5D pixel sprites from all 360° angles.
 */
export const CAMERA_FIXED_PITCH = (28 * Math.PI) / 180; // 28 deg (fixed)
export const CAMERA_MIN_PITCH = CAMERA_FIXED_PITCH;
export const CAMERA_MAX_PITCH = CAMERA_FIXED_PITCH;
export const CAMERA_DEFAULT_PITCH = CAMERA_FIXED_PITCH;

/** Spacious HD-2D zoom distance bounds (classic Ragnarok Online / Octopath framing + wide tactical zoom-out) */
export const CAMERA_MIN_DISTANCE = 10.0;
export const CAMERA_MAX_DISTANCE = 38.0;
export const CAMERA_DEFAULT_DISTANCE = 23.2;

/** Smooth keyboard horizontal orbit speed in radians per second (~2.0 rad/s) */
export const CAMERA_KEYBOARD_YAW_SPEED = 2.0;

/**
 * Horizontal-Only 360° Orbit Camera Controller for PC & Mobile HD-2D MMORPG.
 * - Vertical pitch is permanently locked to `CAMERA_FIXED_PITCH` (28°); all vertical drag (`deltaY`) is ignored.
 * - PC: Right-Click + Drag or Middle-Click + Drag rotates horizontal 360° `yaw` smoothly;
 *       Scroll Wheel smoothly zooms (10..38 units); Q / E (and ArrowLeft / ArrowRight) rotate horizontal `yaw`.
 * - Mobile: Touch-dragging horizontally on the empty 3D canvas rotates 360° `yaw` (ignoring vertical `deltaY`);
 *           two-finger pinch zooms (10..38 units). Touches on HUD/Joystick/Skills/Minimap are strictly ignored.
 * - Includes smooth exponential damping and gentle building-clearance zoom pull-in.
 */
export class CameraController {
  public targetYaw = 0;
  public readonly targetPitch = CAMERA_FIXED_PITCH;
  public targetDistance = CAMERA_DEFAULT_DISTANCE;

  public currentYaw = 0;
  public readonly currentPitch = CAMERA_FIXED_PITCH;
  public currentDistance = CAMERA_DEFAULT_DISTANCE;

  private enabled = true;

  // PC Mouse Drag state (horizontal-only yaw rotation)
  private mouseDragButton: number | null = null;
  private mouseLastX = 0;

  // Mobile Touch Orbit & Pinch state (strictly bound to empty 3D canvas)
  private readonly activeTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onBlur);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.mouseDragButton = null;
      this.activeTouches.clear();
      this.lastPinchDist = 0;
    }
  }

  reset(): void {
    this.targetYaw = 0;
    this.targetDistance = CAMERA_DEFAULT_DISTANCE;
  }

  /** Horizontal-only 360° yaw rotation — any vertical pitch argument is ignored to keep pitch locked */
  rotateBy(deltaYaw: number, _ignoredDeltaPitch = 0): void {
    this.targetYaw += deltaYaw;
  }

  zoomBy(deltaDist: number): void {
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance + deltaDist,
      CAMERA_MIN_DISTANCE,
      CAMERA_MAX_DISTANCE,
    );
  }

  applyKeyboardYaw(dt: number, yawDir: number): void {
    if (!this.enabled || yawDir === 0) return;
    this.targetYaw += yawDir * CAMERA_KEYBOARD_YAW_SPEED * dt;
  }

  update(dt: number): void {
    const yawDamp = 1 - Math.exp(-12.5 * dt);
    const zoomDamp = 1 - Math.exp(-11.0 * dt);
    this.currentYaw += (this.targetYaw - this.currentYaw) * yawDamp;
    this.currentDistance += (this.targetDistance - this.currentDistance) * zoomDamp;
  }

  /**
   * Computes camera world offset vector from the look-at target using locked HD-2D elevation
   * (`CAMERA_FIXED_PITCH` = 28°) and 360° horizontal `currentYaw`, with gentle building-clearance pull-in.
   */
  computeOffset(
    focusPos: THREE.Vector3,
    zoomBoost: number,
    outOffset = new THREE.Vector3(),
    boxObstacles?: readonly CameraBoxObstacle[],
  ): THREE.Vector3 {
    const baseDist = Math.max(6.5, this.currentDistance * (1 - zoomBoost));
    const cosPitch = Math.cos(CAMERA_FIXED_PITCH);
    const sinPitch = Math.sin(CAMERA_FIXED_PITCH);
    const dirX = Math.sin(this.currentYaw) * cosPitch;
    const dirY = sinPitch;
    const dirZ = Math.cos(this.currentYaw) * cosPitch;

    let effectiveDist = baseDist;

    if (boxObstacles && boxObstacles.length > 0) {
      // Sample along camera ray to avoid placing the camera inside a Town building
      const samples = Math.max(10, Math.ceil(baseDist / 2.0));
      for (let i = 1; i <= samples; i++) {
        const t = (i / samples) * baseDist;
        const px = focusPos.x + dirX * t;
        const py = focusPos.y + dirY * t;
        const pz = focusPos.z + dirZ * t;
        if (py > 4.6) break; // Above rooflines — clear view
        let blocked = false;
        for (const b of boxObstacles) {
          if (px >= b.minX - 0.5 && px <= b.maxX + 0.5 && pz >= b.minZ - 0.5 && pz <= b.maxZ + 0.5) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          effectiveDist = Math.max(6.8, t - 1.2);
          break;
        }
      }
    }

    return outOffset.set(dirX * effectiveDist, dirY * effectiveDist, dirZ * effectiveDist);
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button === 2 || e.button === 1) {
      e.preventDefault();
      this.mouseDragButton = e.button;
      this.mouseLastX = e.clientX;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled || this.mouseDragButton === null) return;
    const dx = e.clientX - this.mouseLastX;
    this.mouseLastX = e.clientX;
    // Strictly horizontal-only yaw rotation — vertical mouse movement (deltaY) is completely ignored
    this.rotateBy(-dx * 0.0068);
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (this.mouseDragButton === e.button) {
      this.mouseDragButton = null;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.zoomBy(e.deltaY * 0.016);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled || e.pointerType === 'mouse') return;
    // Only touches directly on the empty 3D canvas (HUD controls capture their own events)
    if (e.target !== this.canvas) return;
    this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.activeTouches.size === 2) {
      const pts = [...this.activeTouches.values()];
      this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.enabled || e.pointerType === 'mouse') return;
    const prev = this.activeTouches.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (this.activeTouches.size === 1) {
      // Strictly horizontal-only yaw rotation — vertical swipe (deltaY) is completely ignored
      this.rotateBy(-dx * 0.0082);
    } else if (this.activeTouches.size === 2) {
      const pts = [...this.activeTouches.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (this.lastPinchDist > 1) {
        const delta = this.lastPinchDist - dist;
        this.zoomBy(delta * 0.058);
      }
      this.lastPinchDist = dist;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.activeTouches.delete(e.pointerId)) {
      if (this.activeTouches.size < 2) {
        this.lastPinchDist = 0;
      }
    }
  };

  private onBlur = (): void => {
    this.mouseDragButton = null;
    this.activeTouches.clear();
    this.lastPinchDist = 0;
  };

  dispose(): void {
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
