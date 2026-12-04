import * as THREE from 'three';
import type { VfxAssets } from '../assets/VfxTexturePainter';
import {
  CLASS_FX_PALETTES,
  pixelFxManager,
  type BakedPixelFxSheet,
} from '../vfx/PixelFxManager';

export type StatusType = 'burn' | 'freeze' | 'poison' | 'stun' | 'sleep';

export interface ActiveStatus {
  type: StatusType;
  remaining: number;
  tickTimer: number;
  tickDamage: number;
  iconMesh: THREE.Mesh;
  iconTex: THREE.CanvasTexture;
  sheet: BakedPixelFxSheet;
  animFps: number;
}

export interface StatusTickEvent {
  type: StatusType;
  damage: number;
}

function getStatusFxSheet(type: StatusType): { sheet: BakedPixelFxSheet; worldSize: number; fps: number } {
  if (type === 'burn') {
    return {
      sheet: pixelFxManager.getSheet('fire/candle', 'status-burn-flame', {
        palette: CLASS_FX_PALETTES.mageFire,
        fps: 14,
        maxFrames: 16,
      }),
      worldSize: 1.05,
      fps: 14,
    };
  }
  if (type === 'freeze') {
    return {
      sheet: pixelFxManager.getSheet('ice/ice-crystal', 'status-freeze-crystal', {
        palette: CLASS_FX_PALETTES.mageIce,
        fps: 12,
        maxFrames: 16,
      }),
      worldSize: 1.05,
      fps: 12,
    };
  }
  if (type === 'poison') {
    return {
      sheet: pixelFxManager.getSheet('nature/acid-splash', 'status-poison-acid', {
        palette: CLASS_FX_PALETTES.assassinVenom,
        fps: 12,
        maxFrames: 16,
      }),
      worldSize: 1.25,
      fps: 12,
    };
  }
  if (type === 'stun') {
    return {
      sheet: pixelFxManager.getSheet('status/stunned', 'status-stun', {
        palette: CLASS_FX_PALETTES.warriorGold,
        fps: 14,
        maxFrames: 18,
      }),
      worldSize: 1.25,
      fps: 14,
    };
  }
  return {
    sheet: pixelFxManager.getSheet('status/sleep', 'status-sleep', {
      fps: 12,
      maxFrames: 18,
    }),
    worldSize: 1.25,
    fps: 12,
  };
}

/**
 * Manages status effects (FREEZE, POISON, STUN, SLEEP) on an entity:
 * - Renders authentic animated `patch-gg/pixelfx` floating status overlays
 *   (spinning ice crystal, bubbling poison cloud, orbiting dizzy stars/birds, floating pixel Zzz)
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
      fog: false,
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

    const { sheet, worldSize, fps } = getStatusFxSheet(type);
    const iconTex = pixelFxManager.acquireSheetTexture(sheet);
    const planeW = worldSize * Math.min(1.6, Math.max(0.7, sheet.aspect));
    const planeH = worldSize;

    const geo = new THREE.PlaneGeometry(planeW, planeH);
    const mat = new THREE.MeshBasicMaterial({
      map: iconTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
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
      sheet,
      animFps: fps,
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
    pixelFxManager.releaseSheetTexture(st.sheet, st.iconTex);
    this.active.delete(type);
  }

  clearAll(): void {
    for (const s of this.active.values()) {
      this.iconGroup.remove(s.iconMesh);
      s.iconMesh.geometry.dispose();
      (s.iconMesh.material as THREE.Material).dispose();
      pixelFxManager.releaseSheetTexture(s.sheet, s.iconTex);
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
    if (this.active.has('burn')) return 0xff8c42;
    if (this.active.has('sleep')) return 0xb8b5ff;
    if (this.active.has('poison')) return 0x8cff70;
    if (this.active.has('stun')) return 0xffe485;
    return 0xffffff;
  }

  update(dt: number, camera: THREE.Camera): StatusTickEvent[] {
    this.elapsed += dt;
    const events: StatusTickEvent[] = [];

    for (const [type, st] of this.active.entries()) {
      st.remaining -= dt;
      if (type === 'poison' || type === 'burn') {
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 1.0;
          events.push({ type, damage: st.tickDamage });
        }
      }

      const frame = Math.floor(this.elapsed * st.animFps) % st.sheet.frameCount;
      pixelFxManager.setTextureFrame(st.iconTex, st.sheet, frame);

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

    // Arrange active floating PixelFX status animations horizontally & billboard toward camera
    const list = Array.from(this.active.values());
    const spacing = 1.05;
    list.forEach((st, idx) => {
      const offsetX = (idx - (list.length - 1) * 0.5) * spacing;
      st.iconMesh.position.set(
        offsetX,
        0.12 + Math.sin(this.elapsed * 4.2 + idx * 1.4) * 0.08,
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
