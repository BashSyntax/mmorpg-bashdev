import * as THREE from 'three';
import type { DayNightState } from '../systems/DayNightCycle';
import type { GraphicsQuality } from '../systems/Settings';
import {
  getEmeraldMeadowMeshHeight,
  getEmeraldMeadowRiverDepth,
  getLowerRiverCenterZ,
  getLowerRiverHalfWidth,
  getUpperStreamCenterX,
} from './ElevationSystem';

interface MistEmitter {
  points: THREE.Points;
  maxCount: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  spreadX: number;
  seeds: Float32Array;
}

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSoftMistTexture(): THREE.CanvasTexture {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, 'rgba(242, 253, 255, 0.85)');
    grad.addColorStop(0.45, 'rgba(205, 244, 248, 0.42)');
    grad.addColorStop(0.8, 'rgba(180, 232, 240, 0.12)');
    grad.addColorStop(1, 'rgba(180, 232, 240, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom Analytical GLSL HD-2D Water Shader (Octopath Traveler / Star Ocean: Second Story R inspired):
 * - Depth-based color absorption & transparency (pebbled riverbed visible in shallows, moody teal in center)
 * - Dual-layer flow-warped normal perturbation + subtle vertex wave undulation (zero conveyor-belt stripes)
 * - Analytical Fresnel sky reflection + warm golden sun specular glints aligned to DirectionalLight
 * - Soft animated riverbed caustics + organic noise-modulated shoreline foam + concentric plunge-pool rings
 * - Lightweight Graphics: Low mode (`uQualityLow = 1.0`) simplifies to single-layer ripples
 */
function createHD2DWaterShaderMaterial(
  sharedUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uQualityLow: { value: number };
  },
  flowVec: THREE.Vector2,
  plungeCenter: THREE.Vector2,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSkyColor: sharedUniforms.uSkyColor,
      uQualityLow: sharedUniforms.uQualityLow,
      uFlowVec: { value: flowVec },
      uPlungeCenter: { value: plungeCenter },
      uShallowColor: { value: new THREE.Color('#4ab5ad') },
      uMidColor: { value: new THREE.Color('#1d727c') },
      uDeepColor: { value: new THREE.Color('#0d4452') },
      uFoamColor: { value: new THREE.Color('#eef9fa') },
    },
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform float uQualityLow;

      varying vec3 vWorldPos;
      varying float vDepth;
      varying vec2 vUv;

      void main() {
        vDepth = aDepth;
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);

        // Subtle liquid surface micro-undulation damped near shallow banks
        float waveMask = smoothstep(0.05, 0.45, aDepth) * (1.0 - uQualityLow * 0.6);
        float swell = sin(worldPos.x * 0.72 + uTime * 1.9) * cos(worldPos.z * 0.65 - uTime * 1.45) * 0.032;
        worldPos.y += swell * waveMask;

        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform float uQualityLow;
      uniform vec2 uFlowVec;
      uniform vec2 uPlungeCenter;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;

      varying vec3 vWorldPos;
      varying float vDepth;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.57);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float rippleHeight(vec2 p, float t) {
        vec2 p1 = p * 0.85 + uFlowVec * t * 0.68;
        float w1 = vnoise(p1);
        if (uQualityLow > 0.5) {
          return w1;
        }
        // Second layer angled across the flow & warped by layer 1 to eliminate linear stripes
        vec2 perp = vec2(-uFlowVec.y, uFlowVec.x);
        vec2 p2 = p * 1.55 + (uFlowVec * 0.42 + perp * 0.28) * t * 0.92 + vec2(w1 * 0.85, -w1 * 0.65);
        float w2 = vnoise(p2);
        return w1 * 0.58 + w2 * 0.42;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float depth = clamp(vDepth, 0.0, 1.05);

        // 1. Flow-warped analytical normal perturbation (finite differences on dual-layer noise)
        float eps = 0.18;
        float hC = rippleHeight(wp, uTime);
        float hX = rippleHeight(wp + vec2(eps, 0.0), uTime);
        float hZ = rippleHeight(wp + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3((hC - hX) * 1.35, 1.0, (hC - hZ) * 1.35));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // 2. Depth-based color absorption (clear shallow turquoise -> rich moody deep teal)
        vec3 waterCol = mix(uShallowColor, uMidColor, smoothstep(0.08, 0.52, depth));
        waterCol = mix(waterCol, uDeepColor, smoothstep(0.45, 0.96, depth));

        // 3. Soft animated riverbed caustics in shallow translucent water
        if (uQualityLow < 0.5) {
          float caust = smoothstep(0.62, 0.86, rippleHeight(wp * 1.35 + vec2(4.2, 1.7), uTime * 1.15));
          float shallowMask = (1.0 - smoothstep(0.12, 0.68, depth)) * smoothstep(0.02, 0.14, depth);
          waterCol += uSunColor * caust * shallowMask * 0.28;
        }

        // 4. Analytical Fresnel sky reflection + warm golden sun specular glints
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.2) * 0.52 + 0.06;
        waterCol = mix(waterCol, uSkyColor * 0.92, fresnel * 0.62);

        float spec = pow(max(dot(N, H), 0.0), 72.0);
        float glint = smoothstep(0.32, 0.85, spec) * (0.65 + hC * 0.55);
        waterCol += uSunColor * glint * 0.95;

        // 5. Organic noise-modulated shoreline foam (never hard straight lines)
        float edgeWave = sin(uTime * 2.2 + wp.x * 0.9 + wp.y * 0.7) * 0.045;
        float foamNoise = vnoise(wp * 1.65 + uFlowVec * uTime * 0.45);
        float shoreBand = 1.0 - smoothstep(0.05, 0.29 + edgeWave, depth + (foamNoise - 0.5) * 0.16);
        float shoreFoam = shoreBand * smoothstep(0.32, 0.76, foamNoise) * smoothstep(0.01, 0.07, depth);

        // Subtle white foam around the wooden bridge pilings (x near ±4.6, z near 11.2 / 18.8)
        float bridgeDist = min(
          min(length(wp - vec2(-4.5, 13.0)), length(wp - vec2(4.5, 13.0))),
          min(length(wp - vec2(-4.5, 17.0)), length(wp - vec2(4.5, 17.0)))
        );
        float bridgeFoam = (1.0 - smoothstep(0.55, 1.65, bridgeDist)) * smoothstep(0.35, 0.75, foamNoise) * 0.72;

        // 6. Expanding concentric plunge-pool foam rings beneath the waterfall
        float plungeDist = length(wp - uPlungeCenter);
        float ringWave = sin(plungeDist * 2.8 - uTime * 4.4) * 0.5 + 0.5;
        float plungeMask = 1.0 - smoothstep(1.2, 6.4, plungeDist);
        float plungeFoam = plungeMask * (smoothstep(0.56, 0.88, ringWave) * 0.68 + smoothstep(2.4, 0.0, plungeDist) * 0.65);

        float totalFoam = clamp(shoreFoam * 0.88 + bridgeFoam + plungeFoam, 0.0, 1.0);
        vec3 finalCol = mix(waterCol, uFoamColor, totalFoam * 0.86);

        // Natural depth-driven alpha: soft feathered shoreline -> translucent shallows -> deep body
        float baseAlpha = mix(0.32, 0.88, smoothstep(0.06, 0.78, depth));
        float edgeFade = smoothstep(0.0, 0.08, depth);
        float alpha = clamp(max(baseAlpha, totalFoam * 0.9) * edgeFade, 0.0, 0.94);

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

/**
 * Multi-layered curved waterfall shader: blends fast translucent rushing water
 * with a broken parallax white-water froth layer and soft feathered crest/plunge edges.
 */
function createWaterfallShaderMaterial(
  sharedUniforms: {
    uTime: { value: number };
    uSunColor: { value: THREE.Color };
  },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunColor: sharedUniforms.uSunColor,
      uWaterDeep: { value: new THREE.Color('#1f8ea0') },
      uWaterLight: { value: new THREE.Color('#64d9db') },
      uFoamColor: { value: new THREE.Color('#f0fdff') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Subtle volumetric surge billowing outward along the cascade
        float surge = sin(uv.y * 9.0 + uTime * 5.2 + uv.x * 4.0) * 0.065;
        pos.z += surge * sin(uv.y * 3.14159);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunColor;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterLight;
      uniform vec3 uFoamColor;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.17);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // Layer 1: Fast translucent rushing water curtain
        vec2 uv1 = vec2(vUv.x * 6.5, vUv.y * 2.2 + uTime * 2.45);
        float rush = vnoise(uv1);

        // Layer 2: Faster broken parallax white-water froth streaks
        vec2 uv2 = vec2(vUv.x * 13.0 + rush * 0.65, vUv.y * 3.8 + uTime * 3.9);
        float froth = vnoise(uv2);
        float streaks = smoothstep(0.46, 0.84, rush * 0.45 + froth * 0.55);

        // Frothy rolling crest lip at top + energetic splash foam at plunge base
        float crest = smoothstep(0.74, 0.98, vUv.y + (rush - 0.5) * 0.16);
        float plunge = smoothstep(0.30, 0.0, vUv.y - (froth - 0.5) * 0.14);
        float foam = clamp(streaks * 0.62 + crest * 0.78 + plunge * 0.88, 0.0, 1.0);

        // Tapered organic lateral edges
        float edgeNoise = (rush - 0.5) * 0.12;
        float sideFade = 1.0 - smoothstep(0.72 + edgeNoise, 0.98, abs(vUv.x - 0.5) * 2.0);
        float topFade = smoothstep(1.0, 0.92, vUv.y);
        float botFade = smoothstep(0.0, 0.07, vUv.y);

        vec3 baseCol = mix(uWaterDeep, uWaterLight, rush * 0.65 + 0.2);
        vec3 col = mix(baseCol, uFoamColor, foam) + uSunColor * streaks * 0.12;
        float alpha = (0.72 + foam * 0.24) * sideFade * topFade * botFade;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Builds a curved horizontal ribbon geometry following a 1D river centerline function,
 * embedding exact per-vertex riverbed depth (`aDepth`) for smooth depth absorption & shoreline foam.
 */
function buildCurvedRiverRibbonGeometry(opts: {
  axis: 'x' | 'z';
  start: number;
  end: number;
  segmentsLong: number;
  segmentsWide: number;
  yLevel: number;
  getCenter: (tCoord: number) => number;
  getHalfWidth: (tCoord: number) => number;
}): THREE.BufferGeometry {
  const { axis, start, end, segmentsLong, segmentsWide, yLevel, getCenter, getHalfWidth } = opts;
  const cols = segmentsWide + 1;
  const rows = segmentsLong + 1;

  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const depths = new Float32Array(rows * cols);
  const indices: number[] = [];

  for (let i = 0; i <= segmentsLong; i++) {
    const v = i / segmentsLong;
    const along = THREE.MathUtils.lerp(start, end, v);
    const center = getCenter(along);
    const hw = getHalfWidth(along) + 1.25; // Extend slightly into sloped wet bank for feathered fade

    for (let j = 0; j <= segmentsWide; j++) {
      const u = j / segmentsWide;
      const cross = (u - 0.5) * 2.0 * hw;
      const wx = axis === 'x' ? along : center + cross;
      const wz = axis === 'x' ? center + cross : along;

      const idx = i * cols + j;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = yLevel;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
      depths[idx] = getEmeraldMeadowRiverDepth(wx, wz);
    }
  }

  for (let i = 0; i < segmentsLong; i++) {
    for (let j = 0; j < segmentsWide; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rich HD-2D River, Plunge Pond, Curved Multi-Layer Waterfall, Mist & Natural Bank Dressing
 * for Emerald Meadow (Hunting Zone 1, Lv. 1–10).
 */
export class WaterSystem {
  public readonly group = new THREE.Group();

  private readonly sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(16, 18.5, 13.5).normalize() },
    uSunColor: { value: new THREE.Color('#FFF0D4') },
    uSkyColor: { value: new THREE.Color('#9ED4F5') },
    uQualityLow: { value: 0 },
  };

  private readonly mistEmitters: MistEmitter[] = [];
  private readonly mistTex: THREE.CanvasTexture;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private reedMesh: THREE.InstancedMesh | null = null;
  private reedMaxCount = 0;
  private lilyMesh: THREE.InstancedMesh | null = null;
  private lilyMaxCount = 0;
  private elapsed = 0;

  constructor(initialQuality: GraphicsQuality = 'high') {
    this.mistTex = createSoftMistTexture();

    // 1. Curved Upper Plateau Stream (y = 2.74m, flowing South toward Upper Waterfall)
    const upperGeo = buildCurvedRiverRibbonGeometry({
      axis: 'z',
      start: -68,
      end: -27.8,
      segmentsLong: 36,
      segmentsWide: 10,
      yLevel: 2.74,
      getCenter: (z) => getUpperStreamCenterX(z),
      getHalfWidth: (z) => 3.15 + Math.sin(z * 0.14) * 0.35,
    });
    this.addWaterMesh(upperGeo, new THREE.Vector2(0, -1.0), new THREE.Vector2(-20, -68));

    // 2. Curved Mid-Terrace Stream (y = 1.24m, flowing South from Upper Waterfall to Lower Waterfall)
    const midGeo = buildCurvedRiverRibbonGeometry({
      axis: 'z',
      start: -28.0,
      end: -1.8,
      segmentsLong: 28,
      segmentsWide: 10,
      yLevel: 1.24,
      getCenter: (z) => getUpperStreamCenterX(z),
      getHalfWidth: (z) => 3.25 + Math.sin(z * 0.16) * 0.35,
    });
    this.addWaterMesh(midGeo, new THREE.Vector2(0, -1.1), new THREE.Vector2(-20, -27.0));

    // 3. Curved Lower Meadow River (y = -0.14m, flowing East under Wooden Bridge)
    const lowerGeo = buildCurvedRiverRibbonGeometry({
      axis: 'x',
      start: -23.5,
      end: 70.0,
      segmentsLong: 64,
      segmentsWide: 12,
      yLevel: -0.14,
      getCenter: (x) => getLowerRiverCenterZ(x),
      getHalfWidth: (x) => getLowerRiverHalfWidth(x),
    });
    this.addWaterMesh(lowerGeo, new THREE.Vector2(-1.05, 0), new THREE.Vector2(-20, -1.1));

    // 4. Lower Plunge Basin / Meadow Pond at (-27, 10.5) using the same HD-2D water shader!
    this.addPondWaterMesh(-27.0, -0.135, 10.5, 11.8);

    // 5. Curved Volumetric Waterfalls + Wet Backing Rocks + Billowing Mist
    this.addCurvedWaterfall(-20.0, 2.82, 1.18, -27.65, 6.8);
    this.addMistEmitter(-20.0, 1.32, -26.7, 3.2, 34);

    this.addCurvedWaterfall(-20.0, 1.32, -0.18, -1.65, 6.9);
    this.addMistEmitter(-20.0, 0.02, -0.6, 3.5, 40);

    // 6. Natural Riverbank Dressing: Mossy Boulders, Stepping Pebbles, Reeds & Lily Pads
    this.buildRiverbankDressing();

    this.setQuality(initialQuality);
  }

  private addWaterMesh(
    geo: THREE.BufferGeometry,
    flowVec: THREE.Vector2,
    plungeCenter: THREE.Vector2,
  ): void {
    const mat = createHD2DWaterShaderMaterial(this.sharedUniforms, flowVec, plungeCenter);
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    this.group.add(mesh);
  }

  private addPondWaterMesh(cx: number, y: number, cz: number, radius: number): void {
    const geo = new THREE.CircleGeometry(radius, 40);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const depths = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx;
      const wz = pos.getZ(i) + cz;
      depths[i] = getEmeraldMeadowRiverDepth(wx, wz);
    }
    geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

    const mat = createHD2DWaterShaderMaterial(
      this.sharedUniforms,
      new THREE.Vector2(-0.35, -0.25),
      new THREE.Vector2(-20, -1.1),
    );
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, y, cz);
    mesh.renderOrder = 3;
    this.group.add(mesh);
  }

  private addCurvedWaterfall(
    x: number,
    topY: number,
    bottomY: number,
    z: number,
    width: number,
  ): void {
    const height = Math.max(0.5, topY - bottomY);

    // Dark wet rock backing recessed behind the waterfall sheet
    const rockGeo = new THREE.BoxGeometry(width + 1.2, height + 0.3, 1.1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#2d3b3e',
      roughness: 0.42,
      metalness: 0.08,
    });
    this.ownedGeos.push(rockGeo);
    this.ownedMats.push(rockMat);
    const backRock = new THREE.Mesh(rockGeo, rockMat);
    backRock.position.set(x, bottomY + height * 0.5, z - 0.55);
    backRock.receiveShadow = true;
    this.group.add(backRock);

    // Curved arched waterfall sheet bowing gently outward at the crest
    const geo = new THREE.PlaneGeometry(width, height, 20, 14);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const vNorm = (py + height * 0.5) / height; // 0 = bottom, 1 = top lip
      const uNorm = px / (width * 0.5); // -1..1
      // Parabolic outward arc as water leaps off the cliff lip + subtle cylindrical bow
      const leapZ = (1.0 - vNorm * vNorm) * 0.62;
      const bowZ = (1.0 - uNorm * uNorm) * 0.24;
      pos.setZ(i, leapZ + bowZ);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const mat = createWaterfallShaderMaterial(this.sharedUniforms);
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, bottomY + height * 0.5, z - 0.15);
    mesh.renderOrder = 4;
    this.group.add(mesh);
  }

  private addMistEmitter(
    baseX: number,
    baseY: number,
    baseZ: number,
    spreadX: number,
    count: number,
  ): void {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seeds[i * 3] = Math.random();
      seeds[i * 3 + 1] = (Math.random() * 2 - 1) * spreadX;
      seeds[i * 3 + 2] = Math.random() * 1.8;
      positions[i * 3] = baseX + seeds[i * 3 + 1];
      positions[i * 3 + 1] = baseY;
      positions[i * 3 + 2] = baseZ + seeds[i * 3 + 2];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.mistTex,
      color: '#eafcff',
      size: 1.85,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const points = new THREE.Points(geo, mat);
    points.renderOrder = 5;
    this.group.add(points);
    this.mistEmitters.push({ points, maxCount: count, baseX, baseY, baseZ, spreadX, seeds });
  }

  /**
   * Scatters mossy river boulders, stepping pebbles, wind-swaying shoreline reeds, and floating
   * lily pads along the curved riverbanks & bridge pilings (3 InstancedMesh draw calls total!).
   */
  private buildRiverbankDressing(): void {
    const rand = makeSeededRand(5519);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // A) Mossy River Boulders & Smooth Stepping Pebbles along banks + bridge pilings (1 draw call)
    const rockGeo = new THREE.DodecahedronGeometry(0.65, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#5f6f65',
      roughness: 0.62, // Slightly damp river stone sheen
      metalness: 0.05,
    });
    this.ownedGeos.push(rockGeo);
    this.ownedMats.push(rockMat);

    const rockSpots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; hex: number }> = [];
    const rockPalette = [0x58685c, 0x4b5c54, 0x6c7a6c, 0x44524a];

    // Bridge piling clusters (framing the bridge cleanly without touching the deck!)
    for (const bx of [-5.2, 5.2]) {
      for (const bz of [12.1, 17.9]) {
        rockSpots.push({
          x: bx + (rand() - 0.5) * 0.6,
          y: -0.25,
          z: bz + (rand() - 0.5) * 0.6,
          sx: 1.15,
          sy: 0.72,
          sz: 1.05,
          ry: rand() * Math.PI * 2,
          hex: 0x4c5e54,
        });
      }
    }

    // Lower curved river bank boulders & pebbles
    for (let x = -20; x <= 64; x += 3.6) {
      if (Math.abs(x) < 6.2) continue; // Keep bridge clear
      const cz = getLowerRiverCenterZ(x);
      const hw = getLowerRiverHalfWidth(x);
      for (const side of [-1, 1]) {
        if (rand() < 0.42) continue;
        const rx = x + (rand() - 0.5) * 2.2;
        const rz = cz + side * (hw + 0.35 + rand() * 0.9);
        const ry = getEmeraldMeadowMeshHeight(rx, rz);
        const s = 0.45 + rand() * 0.95;
        rockSpots.push({
          x: rx,
          y: ry + s * 0.12,
          z: rz,
          sx: s * (0.9 + rand() * 0.45),
          sy: s * (0.45 + rand() * 0.35),
          sz: s * (0.85 + rand() * 0.4),
          ry: rand() * Math.PI * 2,
          hex: rockPalette[Math.floor(rand() * rockPalette.length)],
        });
      }
    }

    // Waterfall framing wet boulders
    for (const wfZ of [-27.4, -1.4]) {
      const baseY = wfZ < -10 ? 1.25 : -0.1;
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const rx = -20 + side * (3.5 + k * 0.85);
          const rz = wfZ + 0.4 + k * 0.55;
          const s = 0.85 + rand() * 0.7;
          rockSpots.push({
            x: rx,
            y: baseY + s * 0.25,
            z: rz,
            sx: s * 1.15,
            sy: s * 0.75,
            sz: s,
            ry: rand() * Math.PI * 2,
            hex: 0x3e4d49,
          });
        }
      }
    }

    if (rockSpots.length > 0) {
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      for (let i = 0; i < rockSpots.length; i++) {
        const r = rockSpots[i];
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0.15, r.ry, 0.1);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
        color.setHex(r.hex);
        rockInst.setColorAt(i, color);
      }
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      this.group.add(rockInst);
    }

    // B) Wind-Swaying Shoreline Reeds / Cattails (1 InstancedMesh draw call)
    const reedGeo = new THREE.ConeGeometry(0.085, 1.35, 4);
    reedGeo.translate(0, 0.675, 0);
    const reedMat = new THREE.MeshStandardMaterial({
      color: '#5a8f48',
      roughness: 0.86,
      metalness: 0.0,
    });
    reedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.sharedUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vec4 rWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          float sway = sin(uTime * 2.0 + rWorld.x * 0.55 + rWorld.z * 0.45) * 0.14 * (position.y / 1.35);
          transformed.x += sway;
          `,
        );
    };
    reedMat.customProgramCacheKey = () => 'hd2d-river-reeds-v1';
    this.ownedGeos.push(reedGeo);
    this.ownedMats.push(reedMat);

    const reedSpots: Array<{ x: number; y: number; z: number; s: number; ry: number; hex: number }> = [];
    const reedPalette = [0x588c44, 0x6da14f, 0x4b7a3d, 0x7ca654];
    for (let x = -22; x <= 62; x += 2.8) {
      if (Math.abs(x) < 6.4) continue;
      const cz = getLowerRiverCenterZ(x);
      const hw = getLowerRiverHalfWidth(x);
      for (const side of [-1, 1]) {
        if (rand() < 0.48) continue;
        const cluster = 3 + Math.floor(rand() * 4);
        const bx = x + (rand() - 0.5) * 1.4;
        const bz = cz + side * (hw + 0.15 + rand() * 0.75);
        for (let k = 0; k < cluster; k++) {
          const rx = bx + (rand() - 0.5) * 0.75;
          const rz = bz + (rand() - 0.5) * 0.75;
          reedSpots.push({
            x: rx,
            y: getEmeraldMeadowMeshHeight(rx, rz) - 0.05,
            z: rz,
            s: 0.7 + rand() * 0.55,
            ry: rand() * Math.PI * 2,
            hex: reedPalette[Math.floor(rand() * reedPalette.length)],
          });
        }
      }
    }

    this.reedMaxCount = reedSpots.length;
    if (this.reedMaxCount > 0) {
      const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, this.reedMaxCount);
      reedInst.castShadow = false;
      reedInst.receiveShadow = true;
      reedInst.frustumCulled = false;
      for (let i = 0; i < this.reedMaxCount; i++) {
        const r = reedSpots[i];
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set((rand() - 0.5) * 0.15, r.ry, (rand() - 0.5) * 0.15);
        dummy.scale.set(r.s, r.s * (0.85 + rand() * 0.35), r.s);
        dummy.updateMatrix();
        reedInst.setMatrixAt(i, dummy.matrix);
        color.setHex(r.hex);
        reedInst.setColorAt(i, color);
      }
      reedInst.instanceMatrix.needsUpdate = true;
      if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
      this.group.add(reedInst);
      this.reedMesh = reedInst;
    }

    // C) Floating Lily Pads in the calm Meadow Pond & slow river eddies (1 InstancedMesh draw call)
    const lilyGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.03, 9, 1, false, 0.25, Math.PI * 1.85);
    const lilyMat = new THREE.MeshStandardMaterial({
      color: '#4a9448',
      roughness: 0.72,
      metalness: 0.02,
    });
    this.ownedGeos.push(lilyGeo);
    this.ownedMats.push(lilyMat);

    const lilySpots: Array<{ x: number; z: number; s: number; ry: number }> = [];
    for (let i = 0; i < 22; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 2.8 + rand() * 6.4;
      lilySpots.push({
        x: -27.0 + Math.cos(ang) * rad,
        z: 10.5 + Math.sin(ang) * rad,
        s: 0.72 + rand() * 0.58,
        ry: rand() * Math.PI * 2,
      });
    }
    this.lilyMaxCount = lilySpots.length;
    const lilyInst = new THREE.InstancedMesh(lilyGeo, lilyMat, this.lilyMaxCount);
    lilyInst.receiveShadow = true;
    for (let i = 0; i < this.lilyMaxCount; i++) {
      const l = lilySpots[i];
      dummy.position.set(l.x, -0.115, l.z);
      dummy.rotation.set(0, l.ry, 0);
      dummy.scale.set(l.s, 1, l.s);
      dummy.updateMatrix();
      lilyInst.setMatrixAt(i, dummy.matrix);
    }
    lilyInst.instanceMatrix.needsUpdate = true;
    this.group.add(lilyInst);
    this.lilyMesh = lilyInst;
  }

  /** Sync water Fresnel reflection & golden specular glints with the live Day–Night sun & sky */
  syncDayNight(dayNight: DayNightState): void {
    this.sharedUniforms.uSunDir.value.copy(dayNight.sunOffset).normalize();
    this.sharedUniforms.uSunColor.value.copy(dayNight.sunColor);
    this.sharedUniforms.uSkyColor.value.copy(dayNight.skyColor);
  }

  /** Gracefully simplify ripples, mist particles, and reeds across High / Medium / Low */
  setQuality(quality: GraphicsQuality): void {
    this.sharedUniforms.uQualityLow.value = quality === 'low' ? 1.0 : quality === 'medium' ? 0.4 : 0.0;
    const reedRatio = quality === 'high' ? 1.0 : quality === 'medium' ? 0.6 : 0.25;
    if (this.reedMesh) {
      this.reedMesh.count = Math.floor(this.reedMaxCount * reedRatio);
    }
    if (this.lilyMesh) {
      this.lilyMesh.count = quality === 'low' ? Math.floor(this.lilyMaxCount * 0.5) : this.lilyMaxCount;
    }
    const mistRatio = quality === 'high' ? 1.0 : quality === 'medium' ? 0.7 : 0.45;
    for (const em of this.mistEmitters) {
      const activeCount = Math.floor(em.maxCount * mistRatio);
      em.points.geometry.setDrawRange(0, activeCount);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.sharedUniforms.uTime.value = this.elapsed;

    for (let e = 0; e < this.mistEmitters.length; e++) {
      const em = this.mistEmitters[e];
      const attr = em.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const activeCount = Math.min(attr.count, em.points.geometry.drawRange.count);
      for (let i = 0; i < activeCount; i++) {
        const phase = em.seeds[i * 3];
        const ox = em.seeds[i * 3 + 1];
        const oz = em.seeds[i * 3 + 2];
        const cycle = (this.elapsed * 0.72 + phase) % 1.0;

        const px = em.baseX + ox + Math.sin(this.elapsed * 1.9 + phase * 11.0) * 0.42;
        const py = em.baseY + Math.sin(cycle * Math.PI) * 1.35;
        const pz = em.baseZ + oz * 0.55 + cycle * 1.65;
        attr.setXYZ(i, px, py, pz);
      }
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    this.mistTex.dispose();
  }
}
