import * as THREE from 'three';
import type { VfxAssets } from '../assets/VfxTexturePainter';

export type StatusType = 'freeze' | 'poison' | 'stun' | 'sleep';

export interface ActiveStatus {
  type: StatusType;
  remaining: number;
  tickTimer: number;
  tickDamage: number;
  iconMesh: THREE.Mesh;
  iconTex: THREE.CanvasTexture;
}

export interface StatusTickEvent {
  type: StatusType;
  damage: number;
}

/**
 * Manages status effects (FREEZE, POISON, STUN, SLEEP) on an entity:
 * - Renders crisp 24x24px floating pixel icons (animated ZZZ bubbles for SLEEP!)
 * - Encases FROZEN enemies in a translucent faceted pixel ice crystal shell!
 */
export class StatusController {
  public readonly iconGroup = new THREE.Group();
  public readonly iceShellMesh: THREE.Mesh;
  private active = new Map<StatusType, ActiveStatus>();
  private elapsed = 0;

  constructor(
    private readonly vfx: VfxAssets,
    private readonly iconHeight: number,
    entityWidth: number,
    entityHeight: number,
  ) {
    this.iconGroup.position.y = iconHeight;

    // Faceted pixel-art translucent ice crystal shell shown around frozen targets
    const shellGeo = new THREE.PlaneGeometry(entityWidth * 0.92, entityHeight * 0.95);
    shellGeo.translate(0, entityHeight * 0.46, 0.08);
    const shellMat = new THREE.MeshBasicMaterial({
      map: this.vfx.iceShellSprite,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.iceShellMesh = new THREE.Mesh(shellGeo, shellMat);
    this.iceShellMesh.visible = false;
  }

  apply(type: StatusType, duration: number, tickDamage = 20): boolean {
    const existing = this.active.get(type);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, duration);
      existing.tickDamage = Math.max(existing.tickDamage, tickDamage);
      return false;
    }

    const baseTex = this.vfx.statusIcons[type];
    const iconTex = baseTex.clone();
    iconTex.needsUpdate = true;
    iconTex.magFilter = THREE.NearestFilter;
    iconTex.minFilter = THREE.NearestFilter;
    iconTex.generateMipmaps = false;
    iconTex.colorSpace = THREE.SRGBColorSpace;
    if (type === 'sleep') {
      iconTex.repeat.set(0.25, 1);
    }

    const geo = new THREE.PlaneGeometry(0.76, 0.76);
    const mat = new THREE.MeshBasicMaterial({
      map: iconTex,
      alphaTest: 0.35,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const iconMesh = new THREE.Mesh(geo, mat);
    this.iconGroup.add(iconMesh);

    this.active.set(type, {
      type,
      remaining: duration,
      tickTimer: 0.9,
      tickDamage,
      iconMesh,
      iconTex,
    });
    return true;
  }

  has(type: StatusType): boolean {
    return this.active.has(type);
  }

  remove(type: StatusType): void {
    const st = this.active.get(type);
    if (!st) return;
    this.iconGroup.remove(st.iconMesh);
    st.iconMesh.geometry.dispose();
    (st.iconMesh.material as THREE.Material).dispose();
    st.iconTex.dispose();
    this.active.delete(type);
  }

  clearAll(): void {
    for (const s of this.active.values()) {
      this.iconGroup.remove(s.iconMesh);
      s.iconMesh.geometry.dispose();
      (s.iconMesh.material as THREE.Material).dispose();
      s.iconTex.dispose();
    }
    this.active.clear();
    this.iceShellMesh.visible = false;
  }

  getSpeedMultiplier(): number {
    if (this.active.has('stun') || this.active.has('sleep')) return 0;
    if (this.active.has('freeze')) return 0.28;
    return 1;
  }

  isIncapacitated(): boolean {
    return this.active.has('stun') || this.active.has('sleep');
  }

  getTintColor(): number {
    if (this.active.has('freeze')) return 0x8be9ff;
    if (this.active.has('sleep')) return 0xb8b5ff;
    if (this.active.has('poison')) return 0xc77dff;
    if (this.active.has('stun')) return 0xffe485;
    return 0xffffff;
  }

  update(dt: number, camera: THREE.Camera): StatusTickEvent[] {
    this.elapsed += dt;
    const events: StatusTickEvent[] = [];

    for (const [type, st] of this.active.entries()) {
      st.remaining -= dt;
      if (type === 'poison') {
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 1.0;
          events.push({ type: 'poison', damage: st.tickDamage });
        }
      }
      if (type === 'sleep') {
        // Animate 4-frame Zzz sleep bubble sheet!
        const frame = Math.floor(this.elapsed * 4.5) % 4;
        st.iconTex.offset.x = frame * 0.25;
      }

      if (st.remaining <= 0) {
        this.remove(type);
      }
    }

    // Show & billboard translucent pixel ice crystal shell when FROZEN
    const isFrozen = this.active.has('freeze');
    this.iceShellMesh.visible = isFrozen;
    if (isFrozen) {
      const wp = this.iceShellMesh.getWorldPosition(_tmpIconPos);
      this.iceShellMesh.rotation.y = Math.atan2(
        camera.position.x - wp.x,
        camera.position.z - wp.z,
      );
    }

    // Arrange active floating 24x24 pixel icons horizontally & billboard toward camera
    const list = Array.from(this.active.values());
    const spacing = 0.84;
    list.forEach((st, idx) => {
      const offsetX = (idx - (list.length - 1) * 0.5) * spacing;
      st.iconMesh.position.set(
        offsetX,
        Math.sin(this.elapsed * 5 + idx * 1.4) * 0.11,
        0,
      );
      const wp = st.iconMesh.getWorldPosition(_tmpIconPos);
      st.iconMesh.rotation.y = Math.atan2(
        camera.position.x - wp.x,
        camera.position.z - wp.z,
      );
    });

    this.iconGroup.position.y = this.iconHeight;
    return events;
  }

  dispose(): void {
    this.clearAll();
    this.iceShellMesh.geometry.dispose();
    (this.iceShellMesh.material as THREE.Material).dispose();
  }
}

const _tmpIconPos = new THREE.Vector3();
