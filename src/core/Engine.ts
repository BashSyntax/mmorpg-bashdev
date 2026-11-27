import * as THREE from 'three';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import type { DayNightState } from '../systems/DayNightCycle';

export class Engine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly composer: EffectComposer;

  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly breakSpotLight: THREE.SpotLight;
  public readonly breakSpotTarget: THREE.Object3D;

  private readonly skyColor: THREE.Color;
  private readonly fog: THREE.FogExp2;
  private readonly dofEffect: DepthOfFieldEffect;
  private readonly bloomEffect: BloomEffect;
  private readonly vignetteEffect: VignetteEffect;

  // Camera rig: 30° narrow FOV, ~35° isometric-like elevation tilt
  private readonly baseOffset = new THREE.Vector3(0, 14.5, 20.7); // atan2(14.5, 20.7) ≈ 35.0°
  private readonly cameraTarget = new THREE.Vector3(0, 0.8, 0);
  private readonly currentLookAt = new THREE.Vector3(0, 0.8, 0);
  private readonly shakeOffset = new THREE.Vector3();

  // Dynamic Day–Night lighting targets (modulated cleanly by cinematic pulses)
  private readonly sunOffset = new THREE.Vector3(8, 27.5, 9).normalize().multiplyScalar(30);
  private readonly rimOffset = new THREE.Vector3(-12, 11.5, -14);
  private baseSunIntensity = 3.15;
  private baseHemiIntensity = 1.28;
  private baseRimIntensity = 0.44;
  private baseBloomIntensity = 0.42;

  private shakeMagnitude = 0;
  private shakeDecay = 8;
  private zoomBoost = 0; // temporary dramatic zoom-in for FINISH!
  private breakSpotlightIntensity = 0;
  private ambientDimFactor = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // Handled by postprocessing ToneMappingEffect

    this.scene = new THREE.Scene();
    // Bright, crisp azure Daytime sky & light atmospheric mist by default
    this.skyColor = new THREE.Color('#87CEEB');
    this.scene.background = this.skyColor;
    this.fog = new THREE.FogExp2('#9AD6F0', 0.0082);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      30,
      window.innerWidth / window.innerHeight,
      0.5,
      120,
    );
    this.camera.position.copy(this.cameraTarget).add(this.baseOffset);
    this.camera.lookAt(this.cameraTarget);

    // Cool bright daytime hemisphere fill light (no yellow wash)
    this.hemiLight = new THREE.HemisphereLight('#B8E6FF', '#5A7B62', this.baseHemiIntensity);
    this.scene.add(this.hemiLight);

    // Crisp neutral-white directional sunlight with tightly fitted real-time shadows
    this.sunLight = new THREE.DirectionalLight('#FFFDF5', this.baseSunIntensity);
    this.sunLight.position.copy(this.currentLookAt).add(this.sunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const shadowBound = 22;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.028;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Clean opposite-side rim fill light (orbits opposite the sun/moon)
    this.rimLight = new THREE.DirectionalLight('#D8F0FF', this.baseRimIntensity);
    this.rimLight.position.copy(this.currentLookAt).add(this.rimOffset);
    this.scene.add(this.rimLight);

    // Dramatic BREAK! / FINISH! overhead golden spotlight
    this.breakSpotTarget = new THREE.Object3D();
    this.scene.add(this.breakSpotTarget);

    this.breakSpotLight = new THREE.SpotLight('#ffde6b', 0, 26, Math.PI / 7, 0.55, 1.2);
    this.breakSpotLight.position.set(0, 12, 0);
    this.breakSpotLight.target = this.breakSpotTarget;
    this.scene.add(this.breakSpotLight);

    // Post-Processing Composer: Subtle Bloom + Tilt-Shift DepthOfField + Vignette + ACES ToneMapping
    this.composer = new EffectComposer(this.renderer, {
      multisampling: 4,
    });
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.dofEffect = new DepthOfFieldEffect(this.camera, {
      worldFocusDistance: 25.3,
      worldFocusRange: 10.5,
      bokehScale: 2.1,
    });
    this.dofEffect.target = this.currentLookAt;

    this.bloomEffect = new BloomEffect({
      luminanceThreshold: 0.9,
      luminanceSmoothing: 0.25,
      intensity: this.baseBloomIntensity,
      mipmapBlur: true,
    });

    this.vignetteEffect = new VignetteEffect({
      eskil: false,
      offset: 0.26,
      darkness: 0.25,
    });

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });

    const effectPass = new EffectPass(
      this.camera,
      this.dofEffect,
      this.bloomEffect,
      this.vignetteEffect,
      toneMappingEffect,
    );
    this.composer.addPass(effectPass);

    window.addEventListener('resize', this.onResize);
  }

  /** Apply interpolated Day–Night Cycle lighting, sky/fog, bloom, vignette, and sun/moon arc. */
  applyDayNight(state: DayNightState): void {
    this.skyColor.copy(state.skyColor);
    this.fog.color.copy(state.fogColor);
    this.fog.density = state.fogDensity;

    this.sunLight.color.copy(state.sunColor);
    this.baseSunIntensity = state.sunIntensity;

    this.hemiLight.color.copy(state.hemiSkyColor);
    this.hemiLight.groundColor.copy(state.hemiGroundColor);
    this.baseHemiIntensity = state.hemiIntensity;

    this.rimLight.color.copy(state.rimColor);
    this.baseRimIntensity = state.rimIntensity;

    this.baseBloomIntensity = state.bloomIntensity;
    this.bloomEffect.luminanceMaterial.threshold = state.bloomThreshold;
    this.vignetteEffect.darkness = state.vignetteDarkness;

    this.sunOffset.copy(state.sunOffset);
    this.rimOffset.copy(state.rimOffset);

    this.syncDirectionalLights();
  }

  private syncDirectionalLights(): void {
    this.sunLight.intensity = this.baseSunIntensity * this.ambientDimFactor;
    this.hemiLight.intensity = this.baseHemiIntensity * this.ambientDimFactor;
    this.rimLight.intensity = this.baseRimIntensity * this.ambientDimFactor;

    // Keep moving sun/moon arc & shadow frustum tightly centered on the player/arena
    this.sunLight.position.copy(this.currentLookAt).add(this.sunOffset);
    this.sunLight.target.position.copy(this.currentLookAt);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.copy(this.currentLookAt).add(this.rimOffset);
  }

  addScreenShake(magnitude: number, decay = 8.5): void {
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeDecay = decay;
  }

  triggerCinematicPulse(zoomAmount = 0.22, bloomSpike = 1.65): void {
    this.zoomBoost = Math.max(this.zoomBoost, zoomAmount);
    this.bloomEffect.intensity = bloomSpike;
    this.ambientDimFactor = 0.42;
  }

  setBreakSpotlight(active: boolean, targetWorldPos?: THREE.Vector3): void {
    if (active && targetWorldPos) {
      this.breakSpotTarget.position.copy(targetWorldPos);
      this.breakSpotLight.position.set(targetWorldPos.x, targetWorldPos.y + 11.5, targetWorldPos.z + 1.5);
      this.breakSpotlightIntensity = 18;
    } else {
      this.breakSpotlightIntensity = 0;
    }
  }

  getCameraLookAt(): THREE.Vector3 {
    return this.currentLookAt;
  }

  updateCamera(focusPosition: THREE.Vector3, dt: number): void {
    // Smoothly interpolate (lerp) the HD-2D camera target to follow the active party member
    this.cameraTarget.set(focusPosition.x, focusPosition.y + 0.85, focusPosition.z);
    const followSpeed = 1 - Math.exp(-7.5 * dt);
    this.currentLookAt.lerp(this.cameraTarget, followSpeed);

    // Smoothly recover zoom boost & cinematic bloom/ambient dim toward current Day–Night targets
    this.zoomBoost = THREE.MathUtils.lerp(this.zoomBoost, 0, 1 - Math.exp(-4.5 * dt));
    this.bloomEffect.intensity = THREE.MathUtils.lerp(
      this.bloomEffect.intensity,
      this.baseBloomIntensity,
      1 - Math.exp(-5.0 * dt),
    );
    this.ambientDimFactor = THREE.MathUtils.lerp(
      this.ambientDimFactor,
      1.0,
      1 - Math.exp(-3.8 * dt),
    );
    this.breakSpotLight.intensity = THREE.MathUtils.lerp(
      this.breakSpotLight.intensity,
      this.breakSpotlightIntensity,
      1 - Math.exp(-10 * dt),
    );

    // Screen shake decay
    if (this.shakeMagnitude > 0.002) {
      this.shakeOffset.set(
        (Math.random() - 0.5) * 2 * this.shakeMagnitude,
        (Math.random() - 0.5) * 1.4 * this.shakeMagnitude,
        (Math.random() - 0.5) * 2 * this.shakeMagnitude,
      );
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - this.shakeDecay * dt);
    } else {
      this.shakeMagnitude = 0;
      this.shakeOffset.set(0, 0, 0);
    }

    const zoomScale = 1 - this.zoomBoost;
    this.camera.position
      .copy(this.currentLookAt)
      .addScaledVector(this.baseOffset, zoomScale)
      .add(this.shakeOffset);
    this.camera.lookAt(
      this.currentLookAt.x + this.shakeOffset.x * 0.35,
      this.currentLookAt.y + this.shakeOffset.y * 0.35,
      this.currentLookAt.z + this.shakeOffset.z * 0.35,
    );

    this.syncDirectionalLights();
  }

  /** Project a 3D world position into viewport pixel coordinates */
  projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const v = _projVec.copy(worldPos).project(this.camera);
    const visible = v.z >= -1 && v.z <= 1;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    return { x, y, visible };
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  };

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.composer.dispose();
    this.renderer.dispose();
  }
}

const _projVec = new THREE.Vector3();

