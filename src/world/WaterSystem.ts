import * as THREE from 'three';

interface MistEmitter {
  points: THREE.Points;
  baseX: number;
  baseY: number;
  baseZ: number;
  spreadX: number;
  seeds: Float32Array;
}

function createSoftMistTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0, 'rgba(235, 252, 255, 0.92)');
    grad.addColorStop(0.55, 'rgba(186, 240, 248, 0.45)');
    grad.addColorStop(1, 'rgba(186, 240, 248, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRiverShaderMaterial(
  timeUniform: { value: number },
  flowDir: THREE.Vector2,
  uvScale: THREE.Vector2,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: timeUniform,
      uFlowDir: { value: flowDir },
      uUvScale: { value: uvScale },
      uDeepColor: { value: new THREE.Color('#1d8fa3') },
      uShallowColor: { value: new THREE.Color('#53d6cc') },
      uFoamColor: { value: new THREE.Color('#e6fbff') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uFlowDir;
      uniform vec2 uUvScale;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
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

      void main() {
        // Cross-stream distance (0 at center, 1 at bank)
        float bankDist = abs(vUv.x - 0.5) * 2.0;

        vec2 flowUv1 = vUv * uUvScale + uFlowDir * (uTime * 0.65);
        vec2 flowUv2 = vUv * (uUvScale * 1.65) + uFlowDir * (uTime * 1.05) + vec2(3.7, 1.9);

        float n1 = vnoise(flowUv1);
        float n2 = vnoise(flowUv2);
        float ripple = n1 * 0.6 + n2 * 0.4;

        // Turquoise-to-emerald depth gradient
        vec3 baseCol = mix(uDeepColor, uShallowColor, smoothstep(0.25, 0.92, bankDist) * 0.7 + ripple * 0.35);

        // Subtle white current foam streaks + frothy bank edge
        float streak = smoothstep(0.71, 0.86, ripple);
        float bankFoam = smoothstep(0.74, 0.96, bankDist + (n1 - 0.5) * 0.16);
        float foam = clamp(streak * 0.55 + bankFoam * 0.65, 0.0, 1.0);

        // Gentle sunlit specular shimmer glints
        float glint = smoothstep(0.84, 0.95, vnoise(flowUv2 * 2.2 + vec2(uTime * 0.4, -uTime * 0.3)));

        vec3 finalCol = mix(baseCol, uFoamColor, foam * 0.78) + vec3(0.24, 0.28, 0.26) * glint;
        float alpha = mix(0.84, 0.55, smoothstep(0.82, 1.0, bankDist));

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

function createWaterfallShaderMaterial(timeUniform: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: timeUniform,
      uWaterColor: { value: new THREE.Color('#39c4d6') },
      uFoamColor: { value: new THREE.Color('#eefcff') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uWaterColor;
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
        // Fast downward scrolling streaks (vUv.y = 1 at crest, 0 at plunge base)
        vec2 uv1 = vec2(vUv.x * 8.0, vUv.y * 2.5 + uTime * 2.6);
        vec2 uv2 = vec2(vUv.x * 14.0 + 2.3, vUv.y * 4.0 + uTime * 3.8);

        float s1 = vnoise(uv1);
        float s2 = vnoise(uv2);
        float streaks = smoothstep(0.45, 0.84, s1 * 0.55 + s2 * 0.45);

        // Bright white froth at top lip and plunge base
        float crestFoam = smoothstep(0.76, 0.98, vUv.y + (s1 - 0.5) * 0.14);
        float baseFoam = smoothstep(0.32, 0.0, vUv.y - (s2 - 0.5) * 0.12);
        float foam = clamp(streaks * 0.62 + crestFoam * 0.72 + baseFoam * 0.85, 0.0, 1.0);

        // Soft feathered lateral edges
        float sideFade = 1.0 - smoothstep(0.78, 1.0, abs(vUv.x - 0.5) * 2.0);
        vec3 col = mix(uWaterColor, uFoamColor, foam);
        float alpha = (0.76 + foam * 0.2) * sideFade;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Stylized HD-2D Animated River, Waterfall & Mist Particle System for Emerald Meadow (0, -1).
 * Connects the Upper Plateau (3.0m) -> Upper Waterfall -> Mid-Terrace Stream (1.5m)
 * -> Lower Waterfall -> Lower Meadow River (0.0m) flowing under the Wooden Bridge.
 */
export class WaterSystem {
  public readonly group = new THREE.Group();

  private readonly timeUniform = { value: 0 };
  private readonly mistEmitters: MistEmitter[] = [];
  private readonly mistTex: THREE.CanvasTexture;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private elapsed = 0;

  constructor() {
    this.mistTex = createSoftMistTexture();

    // 1. Upper Plateau River (y = 2.86m, flowing South along x = -20, z in [-68, -28])
    this.addRiverSegment(-20, 2.86, -48, 6.4, 40.5, 0, new THREE.Vector2(0, 1.0), new THREE.Vector2(2.6, 11.0));

    // 2. Mid-Terrace River (y = 1.36m, flowing South along x = -20, z in [-28, -2])
    this.addRiverSegment(-20, 1.36, -15, 6.4, 26.5, 0, new THREE.Vector2(0, 1.15), new THREE.Vector2(2.6, 7.5));

    // 3. Lower Meadow River (y = -0.06m, flowing East along z = 15, x in [-22, 70] under Wooden Bridge)
    this.addRiverSegment(24, -0.06, 15, 6.4, 92.0, -Math.PI / 2, new THREE.Vector2(0, -1.0), new THREE.Vector2(2.6, 22.0));

    // 4. Upper Waterfall (3.0m -> 1.5m at x = -20, z = -27.75)
    this.addWaterfallCurtain(-20, 2.92, 1.34, -27.72, 6.6);
    this.addMistEmitter(-20, 1.42, -26.8, 3.2, 26);

    // 5. Lower Waterfall (1.5m -> 0.0m at x = -20, z = -1.75)
    this.addWaterfallCurtain(-20, 1.42, -0.08, -1.72, 6.6);
    this.addMistEmitter(-20, 0.08, -0.7, 3.4, 30);
  }

  private addRiverSegment(
    x: number,
    y: number,
    z: number,
    width: number,
    length: number,
    rotY: number,
    flowDir: THREE.Vector2,
    uvScale: THREE.Vector2,
  ): void {
    const geo = new THREE.PlaneGeometry(width, length);
    const mat = createRiverShaderMaterial(this.timeUniform, flowDir, uvScale);
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.y = rotY;
    mesh.position.set(x, y, z);
    mesh.renderOrder = 3;
    this.group.add(mesh);
  }

  private addWaterfallCurtain(
    x: number,
    topY: number,
    bottomY: number,
    z: number,
    width: number,
  ): void {
    const height = Math.max(0.5, topY - bottomY);
    const geo = new THREE.PlaneGeometry(width, height);
    const mat = createWaterfallShaderMaterial(this.timeUniform);
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, bottomY + height * 0.5, z);
    // Slight forward lean so the cascade catches light & reads naturally from the isometric camera
    mesh.rotation.x = -0.14;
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
      seeds[i * 3] = Math.random(); // phase
      seeds[i * 3 + 1] = (Math.random() * 2 - 1) * spreadX; // x offset
      seeds[i * 3 + 2] = Math.random() * 1.6; // z drift
      positions[i * 3] = baseX + seeds[i * 3 + 1];
      positions[i * 3 + 1] = baseY;
      positions[i * 3 + 2] = baseZ + seeds[i * 3 + 2];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.mistTex,
      color: '#e8fcff',
      size: 1.55,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);

    const points = new THREE.Points(geo, mat);
    points.renderOrder = 5;
    this.group.add(points);
    this.mistEmitters.push({ points, baseX, baseY, baseZ, spreadX, seeds });
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.timeUniform.value = this.elapsed;

    for (let e = 0; e < this.mistEmitters.length; e++) {
      const em = this.mistEmitters[e];
      const attr = em.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const phase = em.seeds[i * 3];
        const ox = em.seeds[i * 3 + 1];
        const oz = em.seeds[i * 3 + 2];
        const cycle = (this.elapsed * 0.85 + phase) % 1.0;

        const px = em.baseX + ox + Math.sin(this.elapsed * 2.2 + phase * 12.0) * 0.35;
        const py = em.baseY + Math.sin(cycle * Math.PI) * 1.15;
        const pz = em.baseZ + oz * 0.55 + cycle * 1.4;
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
