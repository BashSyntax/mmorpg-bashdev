import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const GAME_MODEL_PATHS = {
  fenceTown: '/models/fence-town.glb',
  fenceWood: '/models/fence-wood.glb',
  highlandShrine: '/models/zone31_40/highland-shrine.glb',
  highlandWatchtower: '/models/zone31_40/highland-watchtower.glb',
  highlandSanctumArch: '/models/zone31_40/highland-sanctum-arch.glb',
  obsidianObelisk: '/models/zone41_50/obsidian-obelisk.glb',
  calderaArch: '/models/zone41_50/caldera-arch.glb',
  magmaCrystal: '/models/zone41_50/magma-crystal.glb',
} as const;

export const ALL_GAME_MODEL_PATHS: readonly string[] = Object.values(GAME_MODEL_PATHS);

export interface SpawnModelOptions {
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
  scale?: number;
  scaleVec?: [number, number, number];
  /** Optional fallback mesh/group shown only if the GLB fails to load */
  fallback?: () => THREE.Object3D;
}

/**
 * Cached GLTF/GLB model loader for Blender-sculpted 3D world assets.
 * - Loads each `.glb` once and caches the normalized, grounded template `THREE.Group`.
 * - Auto-grounds every template so its bounding box minimum `y` sits strictly at `0`.
 * - Enforces shadows (`castShadow`, `receiveShadow`), `SRGBColorSpace`, and matte stone/wood roughness (`>= 0.75`).
 */
class ModelLoader {
  private readonly loader = new GLTFLoader();
  private readonly templateCache = new Map<string, THREE.Group>();
  private readonly pendingLoads = new Map<string, Promise<THREE.Group | null>>();
  private readonly cachedGeometries = new Set<THREE.BufferGeometry>();
  private readonly cachedMaterials = new Set<THREE.Material>();

  isCachedGeometry(geo: THREE.BufferGeometry): boolean {
    return this.cachedGeometries.has(geo);
  }

  isCachedMaterial(mat: THREE.Material): boolean {
    return this.cachedMaterials.has(mat);
  }

  /** Loads and caches a single `.glb` template (deduplicates concurrent requests) */
  loadTemplate(url: string): Promise<THREE.Group | null> {
    const cached = this.templateCache.get(url);
    if (cached) return Promise.resolve(cached);

    const inflight = this.pendingLoads.get(url);
    if (inflight) return inflight;

    const promise = new Promise<THREE.Group | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = new THREE.Group();
          root.name = `glb:${url}`;
          root.add(gltf.scene);

          // Normalize materials, shadows, and color space
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              if (obj.geometry) this.cachedGeometries.add(obj.geometry);
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of mats) {
                if (!mat) continue;
                this.cachedMaterials.add(mat);
                if (mat instanceof THREE.MeshStandardMaterial) {
                  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
                  const isEmissive =
                    mat.emissiveIntensity > 0.05 &&
                    (mat.emissive.r > 0.01 || mat.emissive.g > 0.01 || mat.emissive.b > 0.01);
                  // Keep non-metallic, non-emissive stone/wood matte so nothing looks plastic
                  if (mat.metalness < 0.3 && !isEmissive) {
                    mat.roughness = Math.max(mat.roughness, 0.75);
                  }
                  mat.needsUpdate = true;
                }
              }
            }
          });

          // Auto-ground template so bounding box min.y === 0 and X/Z are centered
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          if (!box.isEmpty()) {
            const centerX = (box.min.x + box.max.x) * 0.5;
            const centerZ = (box.min.z + box.max.z) * 0.5;
            gltf.scene.position.x -= centerX;
            gltf.scene.position.z -= centerZ;
            gltf.scene.position.y -= box.min.y;
            root.updateMatrixWorld(true);
          }

          this.templateCache.set(url, root);
          this.pendingLoads.delete(url);
          resolve(root);
        },
        undefined,
        (err) => {
          console.warn(`[ModelLoader] Failed to load ${url}:`, err);
          this.pendingLoads.delete(url);
          resolve(null);
        },
      );
    });

    this.pendingLoads.set(url, promise);
    return promise;
  }

  /** Preloads all core game `.glb` models in parallel during boot */
  async preloadAll(paths: readonly string[] = ALL_GAME_MODEL_PATHS): Promise<void> {
    await Promise.all(paths.map((p) => this.loadTemplate(p)));
  }

  /**
   * Returns a positioned `THREE.Group` container immediately; clones the cached `.glb`
   * synchronously if already preloaded, or attaches it as soon as loading completes.
   */
  spawn(url: string, opts: SpawnModelOptions = {}): THREE.Group {
    const holder = new THREE.Group();
    holder.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
    if (opts.rotY !== undefined) holder.rotation.y = opts.rotY;
    if (opts.scaleVec) {
      holder.scale.set(opts.scaleVec[0], opts.scaleVec[1], opts.scaleVec[2]);
    } else if (opts.scale !== undefined) {
      holder.scale.setScalar(opts.scale);
    }

    const attachClone = (tpl: THREE.Group | null) => {
      if (tpl) {
        const clone = tpl.clone(true);
        holder.add(clone);
      } else if (opts.fallback) {
        holder.add(opts.fallback());
      }
    };

    const cached = this.templateCache.get(url);
    if (cached) {
      attachClone(cached);
    } else {
      void this.loadTemplate(url).then((tpl) => {
        if (holder.parent) {
          attachClone(tpl);
        }
      });
    }

    return holder;
  }
}

export const modelLoader = new ModelLoader();
