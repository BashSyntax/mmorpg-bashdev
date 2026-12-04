/**
 * Three.js-native Pixel-Art Gaussian Splat Engine
 *
 * SDF modelling, octree surface sampling, buried-splat culling, SDF ambient occlusion,
 * painterly per-splat material mottling, and Bayer 4×4 pixel-art shading adapted from
 * `patch-gg/pixel-splats` (Apache-2.0 License).
 */
import * as THREE from 'three';
import type { DayNightState } from '../systems/DayNightCycle';

export type Vec3 = [number, number, number];
export type Bounds6 = [number, number, number, number, number, number];
export type SdfFn = (x: number, y: number, z: number) => number;

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

function mulberry32(seedInit: number): () => number {
  let a = seedInit | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ih(x: number, y: number, z: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

export function vn(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const a = ih(xi, yi, zi);
  const b = ih(xi + 1, yi, zi);
  const c = ih(xi, yi + 1, zi);
  const d = ih(xi + 1, yi + 1, zi);
  const e = ih(xi, yi, zi + 1);
  const f = ih(xi + 1, yi, zi + 1);
  const g = ih(xi, yi + 1, zi + 1);
  const h = ih(xi + 1, yi + 1, zi + 1);
  const x1 = a + (b - a) * u;
  const x2 = c + (d - c) * u;
  const x3 = e + (f - e) * u;
  const x4 = g + (h - g) * u;
  const y1 = x1 + (x2 - x1) * v;
  const y2 = x3 + (x4 - x3) * v;
  return (y1 + (y2 - y1) * w) * 2 - 1;
}

export function fbm(x: number, y: number, z: number, octaves = 3): number {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    s += a * vn(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

function hexToRgb01(hex: string): Vec3 {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function m3mul(a: number[], b: number[]): number[] {
  const r = new Array<number>(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    }
  }
  return r;
}

function rmat(rx: number, ry: number, rz: number): number[] {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return m3mul(
    [cy, 0, sy, 0, 1, 0, -sy, 0, cy],
    m3mul([1, 0, 0, 0, cx, -sx, 0, sx, cx], [cz, -sz, 0, sz, cz, 0, 0, 0, 1]),
  );
}

function perp(x: number, y: number, z: number): Vec3 {
  let ax: number;
  let ay: number;
  let az: number;
  if (Math.abs(x) < 0.6) {
    ax = 0;
    ay = z;
    az = -y;
  } else {
    ax = -z;
    ay = 0;
    az = x;
  }
  const l = Math.hypot(ax, ay, az) || 1;
  return [ax / l, ay / l, az / l];
}

/** Transform an SDF shape by position `p`, Euler angles `r` (Ry * Rx * Rz), and uniform scale `s`. */
export function xf(
  f: SdfFn,
  p: Vec3 = [0, 0, 0],
  r: Vec3 = [0, 0, 0],
  s = 1,
): SdfFn {
  const R = rmat(r[0] || 0, r[1] || 0, r[2] || 0);
  const [px, py, pz] = p;
  const is = 1 / s;
  return (x, y, z) => {
    const dx = x - px;
    const dy = y - py;
    const dz = z - pz;
    return (
      f(
        (R[0] * dx + R[3] * dy + R[6] * dz) * is,
        (R[1] * dx + R[4] * dy + R[7] * dz) * is,
        (R[2] * dx + R[5] * dy + R[8] * dz) * is,
      ) * s
    );
  };
}

/** Point a shape's local +Y axis along direction `d` at position `p`. */
export function orient(f: SdfFn, p: Vec3, d: Vec3, spin = 0): SdfFn {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const dx = d[0] / l;
  const dy = d[1] / l;
  const dz = d[2] / l;
  const u = perp(dx, dy, dz);
  const w: Vec3 = [u[1] * dz - u[2] * dy, u[2] * dx - u[0] * dz, u[0] * dy - u[1] * dx];
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  const ax: Vec3 = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s];
  const az: Vec3 = [w[0] * c - u[0] * s, w[1] * c - u[1] * s, w[2] * c - u[2] * s];
  const [px, py, pz] = p;
  return (x, y, z) => {
    const qx = x - px;
    const qy = y - py;
    const qz = z - pz;
    return f(
      qx * ax[0] + qy * ax[1] + qz * ax[2],
      qx * dx + qy * dy + qz * dz,
      qx * az[0] + qy * az[1] + qz * az[2],
    );
  };
}

/** Exact SDF primitives from `patch-gg/pixel-splats` */
export const sd = {
  sphere: (r: number): SdfFn => (x, y, z) => Math.sqrt(x * x + y * y + z * z) - r,
  ellipsoid: (a: number, b: number, c: number): SdfFn => (x, y, z) => {
    const X = x / a;
    const Y = y / b;
    const Z = z / c;
    const k0 = Math.sqrt(X * X + Y * Y + Z * Z);
    const k1 = Math.sqrt((X * X) / (a * a) + (Y * Y) / (b * b) + (Z * Z) / (c * c));
    return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
  },
  box: (bx: number, by: number, bz: number, r = 0): SdfFn => (x, y, z) => {
    const qx = Math.abs(x) - bx + r;
    const qy = Math.abs(y) - by + r;
    const qz = Math.abs(z) - bz + r;
    const ox = qx > 0 ? qx : 0;
    const oy = qy > 0 ? qy : 0;
    const oz = qz > 0 ? qz : 0;
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  },
  cyl: (r: number, h: number, rr = 0): SdfFn => (x, y, z) => {
    const dx = Math.sqrt(x * x + z * z) - r + rr;
    const dy = Math.abs(y) - h + rr;
    const ox = dx > 0 ? dx : 0;
    const oy = dy > 0 ? dy : 0;
    return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ox * ox + oy * oy) - rr;
  },
  cone: (h: number, r1: number, r2: number): SdfFn => {
    const k2x = r2 - r1;
    const k2y = 2 * h;
    const kk = k2x * k2x + k2y * k2y;
    return (x, y, z) => {
      const qx = Math.sqrt(x * x + z * z);
      const qy = y;
      const cax = qx - Math.min(qx, qy < 0 ? r1 : r2);
      const cay = Math.abs(qy) - h;
      let t = ((r2 - qx) * k2x + (h - qy) * k2y) / kk;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cbx = qx - r2 + k2x * t;
      const cby = qy - h + k2y * t;
      const s = cbx < 0 && cay < 0 ? -1 : 1;
      return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
    };
  },
  torus: (R: number, r: number): SdfFn => (x, y, z) => {
    const q = Math.sqrt(x * x + z * z) - R;
    return Math.sqrt(q * q + y * y) - r;
  },
  capsule: (a: Vec3, b: Vec3, r: number): SdfFn => {
    const bax = b[0] - a[0];
    const bay = b[1] - a[1];
    const baz = b[2] - a[2];
    const bb = bax * bax + bay * bay + baz * baz;
    return (x, y, z) => {
      const pax = x - a[0];
      const pay = y - a[1];
      const paz = z - a[2];
      let h = (pax * bax + pay * bay + paz * baz) / bb;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      const dx = pax - bax * h;
      const dy = pay - bay * h;
      const dz = paz - baz * h;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    };
  },
  rcone: (a: Vec3, b: Vec3, r1: number, r2: number): SdfFn => {
    const bax = b[0] - a[0];
    const bay = b[1] - a[1];
    const baz = b[2] - a[2];
    const l2 = bax * bax + bay * bay + baz * baz;
    const rr = r1 - r2;
    const a2 = l2 - rr * rr;
    const il2 = 1 / l2;
    return (x, y, z) => {
      const pax = x - a[0];
      const pay = y - a[1];
      const paz = z - a[2];
      const yy = pax * bax + pay * bay + paz * baz;
      const zz = yy - l2;
      const qx = pax * l2 - bax * yy;
      const qy = pay * l2 - bay * yy;
      const qz = paz * l2 - baz * yy;
      const x2 = qx * qx + qy * qy + qz * qz;
      const y2 = yy * yy * l2;
      const z2 = zz * zz * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(Math.max(0, x2 * a2 * il2)) + yy * rr) * il2 - r1;
    };
  },
  roof: (L: number, W: number, H: number): SdfFn => {
    const nn = Math.hypot(1 / W, 1 / H);
    return (x, y, z) => Math.max(Math.abs(x) - L, -y, (Math.abs(z) / W + y / H - 1) / nn);
  },
  crystal: (r: number, h: number, tip: number): SdfFn => {
    const nn = Math.hypot(1 / r, 1 / tip);
    return (x, y, z) => {
      const ax = Math.abs(x);
      const az = Math.abs(z);
      const hr = Math.max(ax * 0.8660254 + az * 0.5, az);
      return Math.max(hr - r, (hr / r + (y - h) / tip - 1) / nn, -y);
    };
  },
};

/** Exact SDF boolean & displacement operations from `patch-gg/pixel-splats` */
export const op = {
  U: (...fs: SdfFn[]): SdfFn =>
    fs.length === 1
      ? fs[0]
      : (x, y, z) => {
          let d = fs[0](x, y, z);
          for (let i = 1; i < fs.length; i++) {
            const v = fs[i](x, y, z);
            if (v < d) d = v;
          }
          return d;
        },
  SU: (k: number, ...fs: SdfFn[]): SdfFn => (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < fs.length; i++) {
      const b = fs[i](x, y, z);
      const h = Math.max(k - Math.abs(d - b), 0) / k;
      d = Math.min(d, b) - h * h * k * 0.25;
    }
    return d;
  },
  sub: (a: SdfFn, b: SdfFn, k = 0): SdfFn => (x, y, z) => {
    const da = a(x, y, z);
    const db = -b(x, y, z);
    if (!k) return da > db ? da : db;
    const h = Math.max(k - Math.abs(da - db), 0) / k;
    return Math.max(da, db) + h * h * k * 0.25;
  },
  int: (...fs: SdfFn[]): SdfFn => (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < fs.length; i++) {
      const v = fs[i](x, y, z);
      if (v > d) d = v;
    }
    return d;
  },
  disp: (f: SdfFn, amp: number, freq: number, oct = 3, seed = 0): SdfFn => (x, y, z) =>
    f(x, y, z) + amp * fbm(x * freq + seed * 7.31, y * freq - seed * 3.17, z * freq + seed * 5.03, oct),
  round: (f: SdfFn, r: number): SdfFn => (x, y, z) => f(x, y, z) - r,
  shell: (f: SdfFn, t: number): SdfFn => (x, y, z) => Math.abs(f(x, y, z)) - t,
};

export interface PixelSplatMatDef {
  c: string;
  jit?: number;
  pat?: [number, number];
  strata?: [number, number];
  emis?: number;
  spec?: number;
  nj?: number;
  size?: number;
  /** Emissive reacts to Day–Night cycle (e.g. streetlamp glass & glowing embers) */
  nightLight?: boolean;
}

export interface PixelSplatPartOptions {
  density?: number;
  size?: number;
  stretch?: number;
  dir?: Vec3;
  ghost?: boolean;
  noAO?: boolean;
  noBottom?: boolean;
  lip?: number;
  b?: Bounds6;
}

export type PixelSplatMatSelector =
  | string
  | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => string | null);

export interface PixelSplatBuildAPI {
  sd: typeof sd;
  op: typeof op;
  xf: typeof xf;
  orient: typeof orient;
  fbm: typeof fbm;
  vn: typeof vn;
  TAU: number;
  R: () => number;
  part: (f: SdfFn, mat: PixelSplatMatSelector, opts?: PixelSplatPartOptions) => void;
}

export interface PixelSplatPropSpec {
  name: string;
  seed: number;
  /** Splat spacing in local world units */
  h: number;
  bounds: Bounds6;
  ao?: number;
  mats: Record<string, PixelSplatMatDef>;
  build: (A: PixelSplatBuildAPI) => void;
}

interface InternalPart extends PixelSplatPartOptions {
  f: SdfFn;
  mat: PixelSplatMatSelector;
  h: number;
  raw: number[];
  aabb?: Bounds6;
}

function sampleSurface(
  f: SdfFn,
  B: Bounds6,
  h: number,
  rng: () => number,
  lip: number,
  out: number[],
): void {
  const ext = Math.max(B[3] - B[0], B[4] - B[1], B[5] - B[2]);
  const L = Math.max(0, Math.ceil(Math.log2(ext / h)));
  const H0 = h * Math.pow(2, L);
  const e = h * 0.06;
  const g: Vec3 = [0, 0, 0];

  const grad = (x: number, y: number, z: number) => {
    const a = f(x + e, y - e, z - e);
    const b = f(x - e, y - e, z + e);
    const c = f(x - e, y + e, z - e);
    const d = f(x + e, y + e, z + e);
    g[0] = (a - b - c + d) / (4 * e);
    g[1] = (-a - b + c + d) / (4 * e);
    g[2] = (-a + b - c + d) / (4 * e);
  };

  const rec = (x0: number, y0: number, z0: number, s: number) => {
    if (x0 > B[3] || y0 > B[4] || z0 > B[5]) return;
    if (x0 + s < B[0] || y0 + s < B[1] || z0 + s < B[2]) return;
    const hs = s * 0.5;
    const d = f(x0 + hs, y0 + hs, z0 + hs);
    if (Math.abs(d) > hs * 1.7320508 * lip + 1e-7) return;
    if (s <= h * 1.0001) {
      for (let tries = 0; tries < 3; tries++) {
        let px = x0 + rng() * s;
        let py = y0 + rng() * s;
        let pz = z0 + rng() * s;
        let ok = false;
        for (let it = 0; it < 9; it++) {
          const dd = f(px, py, pz);
          if (Math.abs(dd) < h * 0.008) {
            ok = true;
            break;
          }
          grad(px, py, pz);
          const gl2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
          if (gl2 < 1e-10) break;
          let st = dd / gl2;
          const lim = (h * 2) / Math.sqrt(gl2);
          if (st > lim) st = lim;
          else if (st < -lim) st = -lim;
          px -= g[0] * st;
          py -= g[1] * st;
          pz -= g[2] * st;
        }
        if (!ok) continue;
        const m = s * 0.14;
        if (
          px < x0 - m ||
          px > x0 + s + m ||
          py < y0 - m ||
          py > y0 + s + m ||
          pz < z0 - m ||
          pz > z0 + s + m
        ) {
          continue;
        }
        if (px < B[0] || px > B[3] || py < B[1] || py > B[4] || pz < B[2] || pz > B[5]) return;
        grad(px, py, pz);
        const gl = Math.hypot(g[0], g[1], g[2]) || 1;
        out.push(px, py, pz, g[0] / gl, g[1] / gl, g[2] / gl);
        return;
      }
      return;
    }
    for (let i = 0; i < 8; i++) {
      rec(x0 + (i & 1) * hs, y0 + ((i >> 1) & 1) * hs, z0 + ((i >> 2) & 1) * hs, hs);
    }
  };

  rec(B[0], B[1], B[2], H0);
}

export interface CompiledPixelSplatTemplate {
  readonly name: string;
  readonly geometry: THREE.InstancedBufferGeometry;
  readonly splatCount: number;
  readonly boundingRadius: number;
}

/**
 * Shared lighting uniforms synchronized every frame with the live Three.js Day–Night Cycle.
 */
export interface PixelSplatLightingUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunIntensity: THREE.IUniform<number>;
  uHemiSky: THREE.IUniform<THREE.Color>;
  uHemiGround: THREE.IUniform<THREE.Color>;
  uHemiIntensity: THREE.IUniform<number>;
  uNightEmissive: THREE.IUniform<number>;
  uPixelStep: THREE.IUniform<number>;
}

export const sharedPixelSplatUniforms: PixelSplatLightingUniforms = {
  uSunDir: { value: new THREE.Vector3(8, 22, 16).normalize() },
  uSunColor: { value: new THREE.Color('#ffffff') },
  uSunIntensity: { value: 1.45 },
  uHemiSky: { value: new THREE.Color('#ffffff') },
  uHemiGround: { value: new THREE.Color('#d8d2c6') },
  uHemiIntensity: { value: 0.95 },
  uNightEmissive: { value: 0.55 },
  uPixelStep: { value: 2.5 },
};

export function syncPixelSplatDayNight(dayNight: DayNightState): void {
  sharedPixelSplatUniforms.uSunDir.value.copy(dayNight.sunOffset).normalize();
  sharedPixelSplatUniforms.uSunColor.value.copy(dayNight.sunColor);
  // Keep pixel-splat key + hemisphere lighting balanced with MeshStandardMaterial props
  sharedPixelSplatUniforms.uSunIntensity.value = dayNight.sunIntensity * 0.55;
  sharedPixelSplatUniforms.uHemiSky.value.copy(dayNight.hemiSkyColor);
  sharedPixelSplatUniforms.uHemiGround.value.copy(dayNight.hemiGroundColor);
  sharedPixelSplatUniforms.uHemiIntensity.value = dayNight.hemiIntensity * 0.44;
  sharedPixelSplatUniforms.uNightEmissive.value = Math.max(0.45, dayNight.propLightFactor * 1.45);
}

const SPLAT_VERTEX_SHADER = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aNormal;
attribute vec4 aTangent;
attribute vec4 aColor;
attribute vec4 aProps;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying vec4 vProps;
varying vec3 vWorldPos;

void main() {
  vUv = position.xy;
  vColor = aColor.rgb;
  vProps = aProps;

  vec4 worldCenter4 = modelMatrix * vec4(aCenter, 1.0);
  vec3 worldCenter = worldCenter4.xyz;

  mat3 normalMat3 = mat3(modelMatrix);
  vec3 wNormal = normalize(normalMat3 * aNormal);
  vec3 wTangent = normalize(normalMat3 * aTangent.xyz);
  vec3 wBitangent = normalize(cross(wNormal, wTangent));

  // Scale splat radii by object world scale
  float scaleX = length(vec3(modelMatrix[0][0], modelMatrix[0][1], modelMatrix[0][2]));
  float ru = aTangent.w * scaleX;
  float rv = aColor.w * scaleX;

  // Gently tilt grazing splats toward camera so silhouettes stay 100% solid & watertight from any orbit angle
  vec3 viewDir = normalize(cameraPosition - worldCenter);
  float ndv = abs(dot(wNormal, viewDir));
  vec3 camRight = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 camUp = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
  float tilt = smoothstep(0.55, 0.08, ndv) * 0.52;

  vec3 tangentOffset = wTangent * (position.x * ru) + wBitangent * (position.y * rv);
  vec3 billOffset = camRight * (position.x * ru) + camUp * (position.y * rv);
  vec3 worldPos = worldCenter + mix(tangentOffset, billOffset, tilt);

  vWorldNormal = wNormal;
  vWorldPos = worldPos;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const SPLAT_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform float uHemiIntensity;
uniform float uNightEmissive;
uniform float uPixelStep;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying vec4 vProps;
varying vec3 vWorldPos;

float bayer4(vec2 cell) {
  vec2 m = mod(cell, 4.0);
  int idx = int(m.y) * 4 + int(m.x);
  if (idx == 0) return 0.03125;
  if (idx == 1) return 0.53125;
  if (idx == 2) return 0.15625;
  if (idx == 3) return 0.65625;
  if (idx == 4) return 0.78125;
  if (idx == 5) return 0.28125;
  if (idx == 6) return 0.90625;
  if (idx == 7) return 0.40625;
  if (idx == 8) return 0.21875;
  if (idx == 9) return 0.71875;
  if (idx == 10) return 0.09375;
  if (idx == 11) return 0.59375;
  if (idx == 12) return 0.96875;
  if (idx == 13) return 0.46875;
  if (idx == 14) return 0.84375;
  return 0.34375;
}

void main() {
  // Crisp circular Gaussian splat core
  float d2 = dot(vUv, vUv);
  if (d2 > 1.0) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ao = mix(0.42, 1.0, vProps.x);
  float emis = vProps.y;
  float specK = vProps.z;
  float isNightLight = vProps.w;

  // Pixel-grid Bayer 4x4 threshold for authentic pixel-splat ordered dithering (GLSL ES 1.00 compatible)
  vec2 px = floor(gl_FragCoord.xy / max(1.0, uPixelStep));
  float dith = bayer4(px) - 0.5;

  // Directional sunlight with quantized pixel-art cel ramp + subtle Bayer dither
  float ndlRaw = max(dot(N, uSunDir), 0.0);
  float ndlStep = floor((ndlRaw + dith * 0.2) * 3.5 + 0.5) / 3.5;
  float ndl = mix(ndlRaw, clamp(ndlStep, 0.0, 1.0), 0.68);

  // Hemisphere sky/ground bounce weighted by baked SDF AO
  float hemiT = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 hemiCol = mix(uHemiGround, uHemiSky, hemiT) * uHemiIntensity * ao;

  // Crisp specular glint on stone/metal/water/gold
  vec3 H = normalize(uSunDir + V);
  float specRaw = pow(max(dot(N, H), 0.0), 22.0) * specK;
  float specQuant = step(0.18 + dith * 0.14, specRaw) * min(0.7, specRaw * 0.75);

  vec3 lit = vColor * (hemiCol + uSunColor * (ndl * uSunIntensity * ao)) + uSunColor * specQuant;

  // Warm emissive boost for glowing lantern glass, forge coals, and braziers
  float effEmis = emis * (isNightLight > 0.5 ? uNightEmissive : 1.0);
  lit += vColor * effEmis;

  // Subtle dark pixel-art contour outline on silhouette edges (matches HD-2D sprite ink)
  float rimEdge = smoothstep(0.32, 0.10, abs(dot(N, V)));
  vec3 inkCol = vec3(0.09, 0.075, 0.13);
  lit = mix(lit, mix(lit * 0.42, inkCol, 0.52), rimEdge * (1.0 - clamp(effEmis, 0.0, 0.9)));

  // Gentle pixel-art color ramp posterization with Bayer dither
  float levels = 14.0;
  lit = floor(clamp(lit, 0.0, 1.35) * levels + dith * 0.45 + 0.5) / levels;

  gl_FragColor = vec4(lit, 1.0);
}
`;

const SPLAT_DEPTH_VERTEX_SHADER = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aNormal;
attribute vec4 aTangent;
attribute vec4 aColor;

varying vec2 vUv;
varying vec2 vHighPrecisionZW;

void main() {
  vUv = position.xy;
  vec4 worldCenter4 = modelMatrix * vec4(aCenter, 1.0);
  vec3 worldCenter = worldCenter4.xyz;
  mat3 normalMat3 = mat3(modelMatrix);
  vec3 wNormal = normalize(normalMat3 * aNormal);
  vec3 wTangent = normalize(normalMat3 * aTangent.xyz);
  vec3 wBitangent = normalize(cross(wNormal, wTangent));
  float scaleX = length(vec3(modelMatrix[0][0], modelMatrix[0][1], modelMatrix[0][2]));
  vec3 worldPos = worldCenter + wTangent * (position.x * aTangent.w * scaleX) + wBitangent * (position.y * aColor.w * scaleX);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  vHighPrecisionZW = gl_Position.zw;
}
`;

const SPLAT_DEPTH_FRAGMENT_SHADER = /* glsl */ `
#include <packing>
varying vec2 vUv;
varying vec2 vHighPrecisionZW;

void main() {
  if (dot(vUv, vUv) > 1.0) discard;
  float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
  gl_FragColor = packDepthToRGBA(fragCoordZ);
}
`;

let sharedSplatMaterial: THREE.ShaderMaterial | null = null;
let sharedSplatDepthMaterial: THREE.ShaderMaterial | null = null;

export function getSharedPixelSplatMaterial(): THREE.ShaderMaterial {
  if (!sharedSplatMaterial) {
    sharedSplatMaterial = new THREE.ShaderMaterial({
      uniforms: sharedPixelSplatUniforms,
      vertexShader: SPLAT_VERTEX_SHADER,
      fragmentShader: SPLAT_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      depthWrite: true,
      depthTest: true,
    });
  }
  return sharedSplatMaterial;
}

export function getSharedPixelSplatDepthMaterial(): THREE.ShaderMaterial {
  if (!sharedSplatDepthMaterial) {
    sharedSplatDepthMaterial = new THREE.ShaderMaterial({
      vertexShader: SPLAT_DEPTH_VERTEX_SHADER,
      fragmentShader: SPLAT_DEPTH_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      depthWrite: true,
      depthTest: true,
    });
  }
  return sharedSplatDepthMaterial;
}

export function isSharedPixelSplatMaterial(mat: THREE.Material | null | undefined): boolean {
  return Boolean(mat && (mat === sharedSplatMaterial || mat === sharedSplatDepthMaterial));
}

/**
 * Compiles an SDF prop specification using the exact `patch-gg/pixel-splats` octree surface
 * sampler, buried-splat culling, and baked SDF ambient occlusion into a reusable Three.js
 * `InstancedBufferGeometry`.
 */
export function compilePixelSplatProp(spec: PixelSplatPropSpec): CompiledPixelSplatTemplate {
  const R = mulberry32(spec.seed);
  const parts: InternalPart[] = [];

  const api: PixelSplatBuildAPI = {
    sd,
    op,
    xf,
    orient,
    fbm,
    vn,
    TAU,
    R,
    part(f, mat, opts = {}) {
      parts.push({ ...opts, f, mat, h: spec.h, raw: [] });
    },
  };
  spec.build(api);

  const matRgb = new Map<string, Vec3>();
  for (const [k, def] of Object.entries(spec.mats)) {
    matRgb.set(k, hexToRgb01(def.c));
  }

  for (const P of parts) {
    const raw: number[] = [];
    P.h = spec.h / Math.sqrt(P.density || 1);
    sampleSurface(P.f, P.b ?? spec.bounds, P.h, R, P.lip || 1.35, raw);
    P.raw = raw;
    if (raw.length > 0) {
      const a: Bounds6 = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let k = 0; k < raw.length; k += 6) {
        for (let j = 0; j < 3; j++) {
          if (raw[k + j] < a[j]) a[j] = raw[k + j];
          if (raw[k + j] > a[3 + j]) a[3 + j] = raw[k + j];
        }
      }
      const m = P.h * 2;
      P.aabb = [a[0] - m, a[1] - m, a[2] - m, a[3] + m, a[4] + m, a[5] + m];
    }
  }

  const occ = parts.filter((P) => P.aabb && !P.ghost);
  const sceneD = (x: number, y: number, z: number): number => {
    let best = 1e9;
    for (const P of occ) {
      const a = P.aabb!;
      const dx = Math.max(a[0] - x, 0, x - a[3]);
      const dy = Math.max(a[1] - y, 0, y - a[4]);
      const dz = Math.max(a[2] - z, 0, z - a[5]);
      if (dx * dx + dy * dy + dz * dz >= best * best && best > 0) continue;
      const d = P.f(x, y, z);
      if (d < best) best = d;
    }
    return best;
  };

  const aoK = spec.ao ?? 1.0;
  const aoAt = (x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    let o = 0;
    let s = 1;
    for (let i = 0; i < 4; i++) {
      const hr = (0.04 + (0.28 * i) / 3) * aoK;
      o += (hr - sceneD(x + nx * hr, y + ny * hr, z + nz * hr)) * s;
      s *= 0.82;
    }
    return clamp(1 - (1.85 * o) / aoK, 0.15, 1);
  };

  const centers: number[] = [];
  const normals: number[] = [];
  const tangents: number[] = [];
  const colors: number[] = [];
  const props: number[] = [];

  const bb: Bounds6 = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];

  for (const P of parts) {
    const raw = P.raw;
    if (!raw.length) continue;
    for (let k = 0; k < raw.length; k += 6) {
      const x = raw[k];
      const y = raw[k + 1];
      const z = raw[k + 2];
      const nx = raw[k + 3];
      const ny = raw[k + 4];
      const nz = raw[k + 5];
      if (P.noBottom && ny < -0.6) continue;

      let buried = false;
      for (const Q of occ) {
        if (Q === P) continue;
        const a = Q.aabb!;
        if (x < a[0] || x > a[3] || y < a[1] || y > a[4] || z < a[2] || z > a[5]) continue;
        if (Q.f(x, y, z) < -P.h * 0.35) {
          buried = true;
          break;
        }
      }
      if (buried) continue;

      const matKey = typeof P.mat === 'function' ? P.mat(x, y, z, nx, ny, nz) : P.mat;
      const mat = matKey ? spec.mats[matKey] : undefined;
      const rgb = matKey ? matRgb.get(matKey) : undefined;
      if (!mat || !rgb) continue;

      let tx: number;
      let ty: number;
      let tz: number;
      if (P.dir) {
        const d = P.dir;
        const dn = d[0] * nx + d[1] * ny + d[2] * nz;
        tx = d[0] - nx * dn;
        ty = d[1] - ny * dn;
        tz = d[2] - nz * dn;
        const l = Math.hypot(tx, ty, tz);
        if (l < 1e-3) {
          [tx, ty, tz] = perp(nx, ny, nz);
        } else {
          tx /= l;
          ty /= l;
          tz /= l;
        }
      } else {
        const u = perp(nx, ny, nz);
        const v: Vec3 = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
        const a = R() * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        tx = u[0] * c + v[0] * s;
        ty = u[1] * c + v[1] * s;
        tz = u[2] * c + v[2] * s;
      }

      let nxj = nx;
      let nyj = ny;
      let nzj = nz;
      if (mat.nj) {
        nxj += (R() * 2 - 1) * mat.nj;
        nyj += (R() * 2 - 1) * mat.nj;
        nzj += (R() * 2 - 1) * mat.nj;
        const l = Math.hypot(nxj, nyj, nzj) || 1;
        nxj /= l;
        nyj /= l;
        nzj /= l;
      }

      const sz = (P.size ?? 1) * (mat.size ?? 1);
      // 0.92..1.18 * h guarantees solid watertight coverage with rich painterly pixel overlap
      const ru = P.h * 0.96 * sz * (0.88 + 0.28 * R()) * (P.stretch ?? 1);
      const rv = P.h * 0.92 * sz * (0.76 + 0.34 * R());

      let br = 1 + (mat.jit ?? 0.1) * (R() * 2 - 1);
      if (mat.pat) {
        br *= 1 + mat.pat[1] * fbm(x * mat.pat[0] + 11.3, y * mat.pat[0], z * mat.pat[0] - 4.1, 2);
      }
      if (mat.strata) {
        br *= 1 + mat.strata[1] * Math.sin(y * mat.strata[0] + 2.5 * fbm(x * 2.5, y * 2.5, z * 2.5, 2));
      }

      const ao = P.noAO ? 1.0 : aoAt(x, y, z, nx, ny, nz);

      centers.push(x, y, z);
      normals.push(nxj, nyj, nzj);
      tangents.push(tx, ty, tz, ru);
      colors.push(clamp(rgb[0] * br, 0, 1.4), clamp(rgb[1] * br, 0, 1.4), clamp(rgb[2] * br, 0, 1.4), rv);
      props.push(ao, mat.emis ?? 0, mat.spec ?? 0, mat.nightLight ? 1 : 0);

      if (x < bb[0]) bb[0] = x;
      if (y < bb[1]) bb[1] = y;
      if (z < bb[2]) bb[2] = z;
      if (x > bb[3]) bb[3] = x;
      if (y > bb[4]) bb[4] = y;
      if (z > bb[5]) bb[5] = z;
    }
  }

  const splatCount = centers.length / 3;
  const geo = new THREE.InstancedBufferGeometry();
  geo.instanceCount = splatCount;

  // Base quad (-1..+1) per splat instance
  const quadPos = new Float32Array([
    -1, -1, 0,
     1, -1, 0,
    -1,  1, 0,
     1, -1, 0,
     1,  1, 0,
    -1,  1, 0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(quadPos, 3));
  geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  geo.setAttribute('aNormal', new THREE.InstancedBufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('aTangent', new THREE.InstancedBufferAttribute(new Float32Array(tangents), 4));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(colors), 4));
  geo.setAttribute('aProps', new THREE.InstancedBufferAttribute(new Float32Array(props), 4));

  const cx = splatCount > 0 ? (bb[0] + bb[3]) * 0.5 : 0;
  const cy = splatCount > 0 ? (bb[1] + bb[4]) * 0.5 : 0;
  const cz = splatCount > 0 ? (bb[2] + bb[5]) * 0.5 : 0;
  const radius =
    splatCount > 0 ? Math.max(0.5, 0.5 * Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) + spec.h * 2) : 1;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
  geo.boundingBox = new THREE.Box3(
    new THREE.Vector3(bb[0] - spec.h, bb[1] - spec.h, bb[2] - spec.h),
    new THREE.Vector3(bb[3] + spec.h, bb[4] + spec.h, bb[5] + spec.h),
  );

  return {
    name: spec.name,
    geometry: geo,
    splatCount,
    boundingRadius: radius,
  };
}
