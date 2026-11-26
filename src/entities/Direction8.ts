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
 * Resolves a world-space horizontal facing vector into one of 8 equal 45° sectors
 * relative to the camera's ground-projected forward/right basis using Math.atan2.
 */
export function resolveDirection8(
  facingWorld: THREE.Vector3,
  camera: THREE.Camera,
  fallback: Direction8 = Direction8.S,
): Direction8 {
  const lenSq = facingWorld.x * facingWorld.x + facingWorld.z * facingWorld.z;
  if (lenSq < 1e-6) return fallback;

  const { forward, right } = getCameraGroundBasis(camera);
  const dotRight = facingWorld.x * right.x + facingWorld.z * right.z;
  const dotForward = facingWorld.x * forward.x + facingWorld.z * forward.z;

  // 0 rad = S (facing camera: -forward), +pi/2 = W (-right), +-pi = N (+forward), -pi/2 = E (+right)
  const angle = Math.atan2(-dotRight, -dotForward);
  const sector = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return sector as Direction8;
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

