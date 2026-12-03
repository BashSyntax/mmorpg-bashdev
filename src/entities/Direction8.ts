import * as THREE from 'three';

/**
 * 8-Directional (8-POV) row indices matching the sprite sheet layout:
 *   Row 0: S  (Front / Facing Down toward camera)
 *   Row 1: SW (Front-Left / Diagonal Down-Left)
 *   Row 2: W  (Left / Side-Left)
 *   Row 3: NW (Back-Left / Diagonal Up-Left)
 *   Row 4: N  (Back / Facing Up away from camera)
 *   Row 5: NE (Back-Right / Diagonal Up-Right)
 *   Row 6: E  (Right / Side-Right)
 *   Row 7: SE (Front-Right / Diagonal Down-Right)
 */
export const enum Direction8 {
  S = 0,
  SW = 1,
  W = 2,
  NW = 3,
  N = 4,
  NE = 5,
  E = 6,
  SE = 7,
}

export const DIRECTION8_NAMES: readonly string[] = [
  'S',
  'SW',
  'W',
  'NW',
  'N',
  'NE',
  'E',
  'SE',
];

/** Unit screen-plane (x = right, y = down) vectors for each of the 8 POVs */
export const DIRECTION8_SCREEN_VECS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 0, y: 1 }, // 0: S
  { x: -Math.SQRT1_2, y: Math.SQRT1_2 }, // 1: SW
  { x: -1, y: 0 }, // 2: W
  { x: -Math.SQRT1_2, y: -Math.SQRT1_2 }, // 3: NW
  { x: 0, y: -1 }, // 4: N
  { x: Math.SQRT1_2, y: -Math.SQRT1_2 }, // 5: NE
  { x: 1, y: 0 }, // 6: E
  { x: Math.SQRT1_2, y: Math.SQRT1_2 }, // 7: SE
];

const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

const TWO_PI = Math.PI * 2;
const SECTOR_STEP = Math.PI / 4; // 45°
const HALF_SECTOR = Math.PI / 8; // 22.5°

/** Angular hysteresis half-band (±5°) preventing flicker when orbiting near 45° sector boundaries */
export const DIRECTION8_HYSTERESIS_DEG = 5;
export const DIRECTION8_HYSTERESIS_RAD = (DIRECTION8_HYSTERESIS_DEG * Math.PI) / 180;

/** Normalizes any angle in radians into `(-π, +π]` */
export function normalizeAngle(angle: number): number {
  let a = (angle + Math.PI) % TWO_PI;
  if (a <= 0) a += TWO_PI;
  return a - Math.PI;
}

/**
 * Extracts the camera's horizontal orbit yaw (`0` = camera at `+Z` looking `-Z`,
 * `+π/2` = camera at `+X` looking `-X`, `±π` = camera at `-Z` looking `+Z`,
 * `-π/2` = camera at `-X` looking `+X`), matching `CameraController.currentYaw`.
 */
export function getCameraYaw(camera: THREE.Camera): number {
  camera.getWorldDirection(_camForward);
  _camForward.y = 0;
  if (_camForward.lengthSq() < 1e-6) return 0;
  return Math.atan2(-_camForward.x, -_camForward.z);
}

/** Computes camera's ground-projected orthonormal forward (up-screen) and right vectors */
export function getCameraGroundBasis(
  camera: THREE.Camera,
  outForward = _camForward,
  outRight = _camRight,
): { forward: THREE.Vector3; right: THREE.Vector3 } {
  camera.getWorldDirection(outForward);
  outForward.y = 0;
  if (outForward.lengthSq() < 1e-6) {
    outForward.set(0, 0, -1);
  } else {
    outForward.normalize();
  }
  outRight.crossVectors(outForward, _worldUp).normalize();
  return { forward: outForward, right: outRight };
}

/**
 * Resolves an 8-direction sprite row (`0: S, 1: SW, 2: W, 3: NW, 4: N, 5: NE, 6: E, 7: SE`)
 * from `cameraYaw - worldFacingYaw` using a `±5°` angular hysteresis deadzone so orbiting 360°
 * never flickers or flips backwards at sector boundaries.
 *
 * Convention (`worldFacingYaw = Math.atan2(facing.x, facing.z)`):
 * - `0` = `+Z` (South / toward default camera at `cameraYaw = 0`)
 * - `+π/2` = `+X` (East / screen-right at `cameraYaw = 0`)
 * - `±π` = `-Z` (North / away from default camera)
 * - `-π/2` = `-X` (West / screen-left at `cameraYaw = 0`)
 */
export function resolveDirection8FromYaw(
  cameraYaw: number,
  worldFacingYaw: number,
  currentDir?: Direction8 | null,
  hysteresisRad = DIRECTION8_HYSTERESIS_RAD,
): Direction8 {
  const relativeAngle = normalizeAngle(cameraYaw - worldFacingYaw);

  if (currentDir !== undefined && currentDir !== null && hysteresisRad > 0) {
    const currentCenter = normalizeAngle(currentDir * SECTOR_STEP);
    const deltaFromCurrent = normalizeAngle(relativeAngle - currentCenter);
    if (Math.abs(deltaFromCurrent) <= HALF_SECTOR + hysteresisRad) {
      return currentDir;
    }
  }

  const sector = ((Math.round(relativeAngle / SECTOR_STEP) % 8) + 8) % 8;
  return sector as Direction8;
}

/**
 * Resolves a world-space horizontal facing vector into one of 8 equal 45° sectors
 * relative to the camera's horizontal yaw with `±5°` hysteresis deadzone.
 */
export function resolveDirection8(
  facingWorld: THREE.Vector3,
  camera: THREE.Camera,
  fallback: Direction8 = Direction8.S,
  hysteresisRad = DIRECTION8_HYSTERESIS_RAD,
): Direction8 {
  const lenSq = facingWorld.x * facingWorld.x + facingWorld.z * facingWorld.z;
  if (lenSq < 1e-6) return fallback;

  const worldFacingYaw = Math.atan2(facingWorld.x, facingWorld.z);
  const cameraYaw = getCameraYaw(camera);
  return resolveDirection8FromYaw(cameraYaw, worldFacingYaw, fallback, hysteresisRad);
}

/**
 * Converts a Direction8 enum back into a normalized world-space XZ vector
 * relative to the camera basis, so hitboxes and VFX align cleanly with the 8-POV art.
 */
export function direction8ToWorldVector(
  dir: Direction8,
  camera: THREE.Camera,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  const { forward, right } = getCameraGroundBasis(camera);
  const s = DIRECTION8_SCREEN_VECS[dir];
  // screen +x = camRight, screen +y = -camForward (toward camera / South)
  out
    .set(0, 0, 0)
    .addScaledVector(right, s.x)
    .addScaledVector(forward, -s.y);
  out.y = 0;
  return out.normalize();
}

