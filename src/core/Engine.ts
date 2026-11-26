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

export class Engine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly composer: EffectComposer;

  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly breakSpotLight: THREE.SpotLight;
  public readonly breakSpotTarget: THREE.Object3D;

  private readonly dofEffect: DepthOfFieldEffect;
  private readonly bloomEffect: BloomEffect;

  // Camera rig: 30° narrow FOV, ~35° isometric-like elevation tilt
  private readonly baseOffset = new THREE.Vector3(0, 14.5, 20.7); // atan2(14.5, 20.7) ≈ 35.0°
  private readonly cameraTarget = new THREE.Vector3(0, 0.8, 0);
  private readonly currentLookAt = new THREE.Vector3(0, 0.8, 0);
  private readonly shakeOffset = new THREE.Vector3();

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
    this.scene.background = new THREE.Color('#211e33');
    // Warm golden-hour atmospheric fog for HD-2D depth
    this.scene.fog = new THREE.FogExp2('#2e2840', 0.0155);

    this.camera = new THREE.PerspectiveCamera(
      30,
      window.innerWidth / window.innerHeight,
      0.5,
      120,
    );
    this.camera.position.copy(this.cameraTarget).add(this.baseOffset);
    this.camera.lookAt(this.cameraTarget);

    // Warm golden directional sunlight with real-time soft shadows
    this.hemiLight = new THREE.HemisphereLight('#ffe9c2', '#3a4a6b', 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffd9a0', 2.45);
    this.sunLight.position.set(16, 26, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 65;
    const shadowBound = 24;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool rim fill light from opposite cliffside
    const rimLight = new THREE.DirectionalLight('#7ea8ff', 0.55);
    rimLight.position.set(-14, 10, -16);
    this.scene.add(rimLight);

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
      luminanceThreshold: 0.78,
      luminanceSmoothing: 0.25,
      intensity: 0.85,
      mipmapBlur: true,
    });

    const vignetteEffect = new VignetteEffect({
      eskil: false,
      offset: 0.26,
      darkness: 0.52,
    });

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });

    const effectPass = new EffectPass(
      this.camera,
      this.dofEffect,
      this.bloomEffect,
      vignetteEffect,
      toneMappingEffect,
    );
    this.composer.addPass(effectPass);

    window.addEventListener('resize', this.onResize);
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

  updateCamera(focusPosition: THREE.Vector3, dt: number): void {
    // Smoothly track the player with slight vertical offset
    this.cameraTarget.set(focusPosition.x, focusPosition.y + 0.85, focusPosition.z);
    const followSpeed = 1 - Math.exp(-6.5 * dt);
    this.currentLookAt.lerp(this.cameraTarget, followSpeed);

    // Smoothly recover zoom boost & cinematic bloom/ambient dim
    this.zoomBoost = THREE.MathUtils.lerp(this.zoomBoost, 0, 1 - Math.exp(-4.5 * dt));
    this.bloomEffect.intensity = THREE.MathUtils.lerp(
      this.bloomEffect.intensity,
      0.85,
      1 - Math.exp(-5.0 * dt),
    );
    this.ambientDimFactor = THREE.MathUtils.lerp(
      this.ambientDimFactor,
      1.0,
      1 - Math.exp(-3.8 * dt),
    );
    this.sunLight.intensity = 2.45 * this.ambientDimFactor;
    this.hemiLight.intensity = 0.92 * this.ambientDimFactor;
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

    // Keep shadow frustum centered near player for razor-sharp shadows
    this.sunLight.position.set(
      this.currentLookAt.x + 15,
      25,
      this.currentLookAt.z + 13,
    );
    this.sunLight.target.position.copy(this.currentLookAt);
    this.sunLight.target.updateMatrixWorld();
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

