import * as THREE from 'three';
import type { DayNightState } from '../systems/DayNightCycle';
import { CameraController, type CameraBoxObstacle } from './CameraController';

export class Engine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly cameraController: CameraController;

  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly breakSpotLight: THREE.SpotLight;
  public readonly breakSpotTarget: THREE.Object3D;

  private readonly skyColor: THREE.Color;

  // Dynamic spherical orbit offset computed via CameraController
  private readonly computedOffset = new THREE.Vector3(0, 14.5, 20.7);
  private readonly cameraTarget = new THREE.Vector3(0, 0.8, 0);
  private readonly currentLookAt = new THREE.Vector3(0, 0.8, 0);
  private readonly shakeOffset = new THREE.Vector3();

  // Pure lighting-driven Day–Night targets (zero fog or blurry screen filters)
  private readonly sunOffset = new THREE.Vector3(8, 22, 16).normalize().multiplyScalar(30);
  private readonly rimOffset = new THREE.Vector3(-12, 11.5, -14);
  private baseSunIntensity = 1.95;
  private baseHemiIntensity = 2.02;
  private baseRimIntensity = 0.0;

  private shakeMagnitude = 0;
  private shakeDecay = 8;
  private zoomBoost = 0; // temporary dramatic zoom-in for FINISH!
  private breakSpotlightIntensity = 0;
  private ambientDimFactor = 1;
  private maxPixelRatio = 2;
  private delayedResizeTimer: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.maxPixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    // Crisp clear Daytime azure sky with zero scene fog veil
    this.skyColor = new THREE.Color('#87CEEB');
    this.scene.background = this.skyColor;
    this.scene.fog = null;

    this.camera = new THREE.PerspectiveCamera(
      32,
      window.innerWidth / window.innerHeight,
      0.5,
      420,
    );
    this.cameraController = new CameraController(canvas);
    this.cameraController.computeOffset(this.cameraTarget, 0, this.computedOffset);
    this.camera.position.copy(this.cameraTarget).add(this.computedOffset);
    this.camera.lookAt(this.cameraTarget);

    // Pure neutral white hemisphere fill light during Day for exact 100% original PNG colors
    this.hemiLight = new THREE.HemisphereLight('#FFFFFF', '#FFFFFF', this.baseHemiIntensity);
    this.scene.add(this.hemiLight);

    // Pure neutral white directional sunlight with tightly fitted real-time 3D shadows
    this.sunLight = new THREE.DirectionalLight('#FFFFFF', this.baseSunIntensity);
    this.sunLight.position.copy(this.currentLookAt).add(this.sunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const shadowBound = 42;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.028;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle opposite-side rim fill light (used gently in Afternoon/Night/Morning)
    this.rimLight = new THREE.DirectionalLight('#FFFFFF', this.baseRimIntensity);
    this.rimLight.position.copy(this.currentLookAt).add(this.rimOffset);
    this.scene.add(this.rimLight);

    // Dramatic BREAK! / FINISH! overhead golden spotlight
    this.breakSpotTarget = new THREE.Object3D();
    this.scene.add(this.breakSpotTarget);

    this.breakSpotLight = new THREE.SpotLight('#ffde6b', 0, 26, Math.PI / 7, 0.55, 1.2);
    this.breakSpotLight.position.set(0, 12, 0);
    this.breakSpotLight.target = this.breakSpotTarget;
    this.scene.add(this.breakSpotLight);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onViewportTransition);
    document.addEventListener('fullscreenchange', this.onViewportTransition);
    document.addEventListener('webkitfullscreenchange', this.onViewportTransition);
    window.visualViewport?.addEventListener('resize', this.onResize);
  }

  /** Apply interpolated Day–Night Cycle lighting, sky background color, and sun/moon arc. */
  applyDayNight(state: DayNightState): void {
    this.skyColor.copy(state.skyColor);

    this.sunLight.color.copy(state.sunColor);
    this.baseSunIntensity = state.sunIntensity;

    this.hemiLight.color.copy(state.hemiSkyColor);
    this.hemiLight.groundColor.copy(state.hemiGroundColor);
    this.baseHemiIntensity = state.hemiIntensity;

    this.rimLight.color.copy(state.rimColor);
    this.baseRimIntensity = state.rimIntensity;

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

  triggerCinematicPulse(zoomAmount = 0.22): void {
    this.zoomBoost = Math.max(this.zoomBoost, zoomAmount);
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

  updateCamera(
    focusPosition: THREE.Vector3,
    dt: number,
    boxObstacles?: readonly CameraBoxObstacle[],
  ): void {
    // Smoothly interpolate (lerp) the HD-2D camera target to follow the player
    this.cameraTarget.set(focusPosition.x, focusPosition.y + 0.9, focusPosition.z);
    const followSpeed = 1 - Math.exp(-8.5 * dt);
    this.currentLookAt.lerp(this.cameraTarget, followSpeed);

    // Smoothly damp 360° spherical orbit yaw, pitch, and zoom distance
    this.cameraController.update(dt);

    // Smoothly recover zoom boost & cinematic ambient dim toward current Day–Night targets
    this.zoomBoost = THREE.MathUtils.lerp(this.zoomBoost, 0, 1 - Math.exp(-4.5 * dt));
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

    this.cameraController.computeOffset(
      this.currentLookAt,
      this.zoomBoost,
      this.computedOffset,
      boxObstacles,
    );
    this.camera.position
      .copy(this.currentLookAt)
      .add(this.computedOffset)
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

  render(_dt = 0): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Cap pixel ratio at 1.5 on mobile GPUs (2.0 on desktop) for cool 60fps performance */
  setMobilePerformanceMode(isMobile: boolean): void {
    const nextMax = isMobile ? 1.5 : 2;
    if (this.maxPixelRatio === nextMax) return;
    this.maxPixelRatio = nextMax;
    this.resizeNow();
  }

  /** Immediately synchronize camera aspect & WebGL renderer size to the live viewport */
  resizeNow(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.maxPixelRatio));
    this.renderer.setSize(w, h);
  }

  private onResize = (): void => {
    this.resizeNow();
  };

  /** Immediate resize + 100ms delayed re-check for Android Chrome fullscreen/orientation transitions */
  private onViewportTransition = (): void => {
    this.resizeNow();
    if (this.delayedResizeTimer !== null) {
      window.clearTimeout(this.delayedResizeTimer);
    }
    this.delayedResizeTimer = window.setTimeout(() => {
      this.delayedResizeTimer = null;
      this.resizeNow();
    }, 100);
  };

  dispose(): void {
    if (this.delayedResizeTimer !== null) {
      window.clearTimeout(this.delayedResizeTimer);
      this.delayedResizeTimer = null;
    }
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onViewportTransition);
    document.removeEventListener('fullscreenchange', this.onViewportTransition);
    document.removeEventListener('webkitfullscreenchange', this.onViewportTransition);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}

const _projVec = new THREE.Vector3();

