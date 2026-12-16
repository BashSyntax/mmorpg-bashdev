import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GraphicsQuality } from '../systems/Settings';

/**
 * Lightweight HD-2D Diorama Tilt-Shift Depth-of-Field + Gentle Warm Vignette shader.
 *
 * - Keeps the middle gameplay band (hero, enemies, combat VFX, red Boss telegraphs)
 *   100% razor sharp (zero blur between `vUv.y = 0.22` and `0.78`).
 * - Applies a soft, organic 9-tap miniature tilt-shift blur strictly toward the top
 *   and bottom screen edges.
 * - Adds a subtle warm diorama vignette framing the edges without darkening gameplay.
 */
const DioramaTiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uFocusCenter: { value: 0.5 },
    uFocusHalfBand: { value: 0.28 },
    uBlurRadius: { value: 2.5 },
    uVignetteStrength: { value: 0.22 },
    uWarmth: { value: 0.035 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uFocusCenter;
    uniform float uFocusHalfBand;
    uniform float uBlurRadius;
    uniform float uVignetteStrength;
    uniform float uWarmth;

    varying vec2 vUv;

    void main() {
      // Distance from the central horizontal focal plane
      float distFromFocus = abs(vUv.y - uFocusCenter);
      float blurMask = smoothstep(uFocusHalfBand, 0.52, distFromFocus);
      float radius = blurMask * uBlurRadius;

      vec4 col;
      if (radius < 0.08) {
        // Middle gameplay band: exact 1-tap pass-through for razor-sharp pixel art
        col = texture2D(tDiffuse, vUv);
      } else {
        vec2 stepY = vec2(0.0, uTexelSize.y * radius);
        vec2 stepX = vec2(uTexelSize.x * radius * 0.55, 0.0);

        // Lightweight 9-tap soft bokeh-like tilt-shift kernel
        vec4 sum = texture2D(tDiffuse, vUv) * 0.22;
        sum += texture2D(tDiffuse, vUv + stepY * 0.65) * 0.14;
        sum += texture2D(tDiffuse, vUv - stepY * 0.65) * 0.14;
        sum += texture2D(tDiffuse, vUv + stepY * 1.35) * 0.09;
        sum += texture2D(tDiffuse, vUv - stepY * 1.35) * 0.09;
        sum += texture2D(tDiffuse, vUv + stepX + stepY * 0.75) * 0.08;
        sum += texture2D(tDiffuse, vUv - stepX + stepY * 0.75) * 0.08;
        sum += texture2D(tDiffuse, vUv + stepX - stepY * 0.75) * 0.08;
        sum += texture2D(tDiffuse, vUv - stepX - stepY * 0.75) * 0.08;
        col = sum;
      }

      // Gentle warm golden diorama micro-grade on highlights
      float lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 warmTint = vec3(1.0 + uWarmth, 1.0 + uWarmth * 0.35, 1.0 - uWarmth * 0.55);
      col.rgb = mix(col.rgb, col.rgb * warmTint, smoothstep(0.18, 0.85, lum));

      // Subtle warm-shadow vignette framing the diorama viewport
      vec2 centered = (vUv - 0.5) * vec2(1.15, 1.0);
      float vigDist = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.22, 0.78, vigDist) * uVignetteStrength;
      vec3 vigShadow = vec3(0.11, 0.075, 0.055);
      col.rgb = mix(col.rgb * vigShadow, col.rgb, vig);

      gl_FragColor = col;
    }
  `,
};

/**
 * Manages the HD-2D Diorama post-processing chain (`EffectComposer`):
 * - **High**: `RenderPass` → Half-res subtle `UnrealBloomPass` → `TiltShiftVignettePass` → `OutputPass` (ACES Filmic)
 * - **Medium**: `RenderPass` → `TiltShiftVignettePass` → `OutputPass` (bloom disabled for mid-tier GPUs)
 * - **Low**: Bypassed completely — direct `renderer.render(scene, camera)` for max 60 FPS on low-end Android
 */
export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;

  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly tiltShiftPass: ShaderPass;
  private readonly outputPass: OutputPass;

  private quality: GraphicsQuality = 'high';

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    initialWidth: number,
    initialHeight: number,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const w = Math.max(1, initialWidth);
    const h = Math.max(1, initialHeight);

    const renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composer = new EffectComposer(renderer, renderTarget);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(w, h);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Subtle HDR bloom targeting portals, Mage staff tips, glowing runes, lanterns & fire VFX
    const dpr = renderer.getPixelRatio();
    const halfW = Math.max(1, Math.floor(w * dpr * 0.5));
    const halfH = Math.max(1, Math.floor(h * dpr * 0.5));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(halfW, halfH),
      0.26, // strength: subtle halo, never washes out sprites or text
      0.42, // radius
      0.88, // threshold: only bright emissive / additive VFX cross this
    );
    this.composer.addPass(this.bloomPass);
    // Explicitly enforce half-resolution internal FBOs after composer.addPass
    this.bloomPass.setSize(halfW, halfH);

    // Diorama tilt-shift depth-of-field + gentle warm vignette
    this.tiltShiftPass = new ShaderPass(DioramaTiltShiftShader);
    this.tiltShiftPass.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.composer.addPass(this.tiltShiftPass);

    // OutputPass applies ACESFilmicToneMapping + linear-to-sRGB cleanly at the end of the chain
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.setQuality('high');
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    if (quality === 'high') {
      this.bloomPass.enabled = true;
      this.tiltShiftPass.enabled = true;
      this.tiltShiftPass.uniforms.uBlurRadius.value = 2.5;
      this.tiltShiftPass.uniforms.uVignetteStrength.value = 0.22;
    } else if (quality === 'medium') {
      this.bloomPass.enabled = false;
      this.tiltShiftPass.enabled = true;
      this.tiltShiftPass.uniforms.uBlurRadius.value = 1.8;
      this.tiltShiftPass.uniforms.uVignetteStrength.value = 0.18;
    } else {
      this.bloomPass.enabled = false;
      this.tiltShiftPass.enabled = false;
    }
  }

  getQuality(): GraphicsQuality {
    return this.quality;
  }

  /** Adjust subtle warmth/vignette dynamically across Day / Afternoon / Night / Morning */
  syncDayNight(phaseId: 'day' | 'sunset' | 'night' | 'morning'): void {
    if (phaseId === 'sunset') {
      this.tiltShiftPass.uniforms.uWarmth.value = 0.055;
      this.bloomPass.strength = 0.30;
    } else if (phaseId === 'night') {
      this.tiltShiftPass.uniforms.uWarmth.value = -0.02;
      this.bloomPass.strength = 0.34;
    } else if (phaseId === 'morning') {
      this.tiltShiftPass.uniforms.uWarmth.value = 0.03;
      this.bloomPass.strength = 0.25;
    } else {
      this.tiltShiftPass.uniforms.uWarmth.value = 0.035;
      this.bloomPass.strength = 0.26;
    }
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    // composer.setSize() resizes bloomPass to full physical resolution; explicitly restore half-res FBOs
    const halfW = Math.max(1, Math.floor(w * pixelRatio * 0.5));
    const halfH = Math.max(1, Math.floor(h * pixelRatio * 0.5));
    this.bloomPass.setSize(halfW, halfH);
    this.tiltShiftPass.uniforms.uTexelSize.value.set(1 / w, 1 / h);
  }

  render(): void {
    if (this.quality === 'low') {
      // Direct forward render: zero offscreen FBO overhead while preserving lighting, shadows & ACES
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.tiltShiftPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
}
