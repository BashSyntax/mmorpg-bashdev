import * as THREE from 'three';
import type { CharacterAtlasSet, GameAssets } from '../assets/PixelArtGenerator';
import { SpriteAnimator } from '../core/SpriteAnimator';
import { StatusController } from '../combat/StatusEffects';
import type { WorldManager } from '../world/WorldManager';
import { Direction8, getCameraYaw, resolveDirection8, resolveDirection8FromYaw } from './Direction8';

export type Team = 'party' | 'enemy';

export interface EntityConfig {
  id: string;
  name: string;
  team: Team;
  atlasSet: CharacterAtlasSet;
  worldWidth: number;
  worldHeight: number;
  /** Optional visible head height used for HP bars, status icons, and floating damage text */
  visualHeight?: number;
  spriteYOffset?: number;
  radius: number;
  maxHp: number;
  maxBreak?: number;
  isBoss?: boolean;
  assets: GameAssets;
}

export class Entity {
  public readonly id: string;
  public readonly name: string;
  public readonly team: Team;
  public readonly isBoss: boolean;
  public readonly group = new THREE.Group();
  public readonly sprite: SpriteAnimator;
  public readonly status: StatusController;

  public readonly radius: number;
  public readonly height: number;
  private readonly spriteYOffset: number;

  public maxHp: number;
  public hp: number;
  public alive = true;

  // Break Gauge system
  public maxBreak: number;
  public breakGauge: number;
  public isBroken = false;
  public breakTimer = 0;
  public breakDuration = 6.0;

  public readonly velocity = new THREE.Vector3();
  public readonly knockback = new THREE.Vector3();
  public readonly facingDir = new THREE.Vector3(0, 0, 1);
  public direction8: Direction8 = Direction8.S;

  public invulnTimer = 0;
  public hurtAnimTimer = 0;
  protected animTime = 0;
  protected actionLockTimer = 0;
  protected footprintTimer = 0;
  protected breakRing: THREE.Mesh;
  protected contactShadow: THREE.Mesh;
  /** Vertical jump height above `getTerrainHeight(x, z)` (0 when grounded) */
  public jumpHeight = 0;

  constructor(cfg: EntityConfig) {
    this.id = cfg.id;
    this.name = cfg.name;
    this.team = cfg.team;
    this.isBoss = cfg.isBoss ?? false;
    this.radius = cfg.radius;
    this.spriteYOffset = cfg.spriteYOffset ?? 0;
    this.height = cfg.visualHeight ?? cfg.worldHeight + this.spriteYOffset;

    this.maxHp = cfg.maxHp;
    this.hp = cfg.maxHp;
    this.maxBreak = cfg.maxBreak ?? 0;
    this.breakGauge = this.maxBreak;

    this.sprite = new SpriteAnimator(cfg.atlasSet, cfg.worldWidth, cfg.worldHeight);
    this.sprite.mesh.position.y = this.spriteYOffset + 0.02;
    this.group.add(this.sprite.mesh);

    this.status = new StatusController(
      cfg.assets.vfx,
      this.height + 0.36,
      cfg.worldWidth,
      cfg.worldHeight,
    );
    this.status.iceShellMesh.position.y = this.spriteYOffset;
    this.group.add(this.status.iconGroup);
    this.group.add(this.status.iceShellMesh);

    // Crisp soft radial dark ground shadow directly under feet (y = 0.025, depthWrite: false)
    const contactShadow = cfg.assets.envManual.createGroundShadow(0, 0, cfg.radius * 1.15, 0.5, 0);
    contactShadow.position.set(0, 0.025, 0);
    contactShadow.renderOrder = 2;
    this.contactShadow = contactShadow;
    this.group.add(contactShadow);

    // Rotating 64x64 pixel-art golden magic seal shown on the floor during BREAK!
    const sealSize = cfg.radius * 3.2;
    const sealGeo = new THREE.PlaneGeometry(sealSize, sealSize);
    const sealMat = new THREE.MeshBasicMaterial({
      map: cfg.assets.vfx.breakSeal,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.breakRing = new THREE.Mesh(sealGeo, sealMat);
    this.breakRing.rotation.x = -Math.PI / 2;
    this.breakRing.position.y = 0.145;
    this.breakRing.visible = false;
    this.group.add(this.breakRing);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  setFacingDirection(worldDir: THREE.Vector3, camera: THREE.Camera): Direction8 {
    if (worldDir.x * worldDir.x + worldDir.z * worldDir.z > 1e-6) {
      this.facingDir.set(worldDir.x, 0, worldDir.z).normalize();
    }
    this.direction8 = resolveDirection8(this.facingDir, camera, this.direction8);
    this.sprite.setDirection8(this.direction8);
    return this.direction8;
  }

  /** Synchronizes the 8-POV sprite row and upright billboard angle to the live post-update camera yaw */
  syncCameraYaw(cameraYaw: number): void {
    if (this.alive) {
      const lenSq = this.facingDir.x * this.facingDir.x + this.facingDir.z * this.facingDir.z;
      if (lenSq > 1e-6) {
        const worldFacingYaw = Math.atan2(this.facingDir.x, this.facingDir.z);
        this.direction8 = resolveDirection8FromYaw(cameraYaw, worldFacingYaw, this.direction8);
        this.sprite.setDirection8(this.direction8);
      }
    }
    this.sprite.billboardToCameraYaw(cameraYaw);
  }

  applyKnockback(direction: THREE.Vector3, force: number): void {
    const resist = this.isBoss ? 0.35 : 1.0;
    this.knockback.addScaledVector(direction, force * resist);
  }

  triggerHurtRecoil(duration = 0.22): void {
    this.hurtAnimTimer = Math.max(this.hurtAnimTimer, duration);
  }

  enterBreak(): void {
    if (this.maxBreak <= 0 || this.isBroken) return;
    this.isBroken = true;
    this.breakGauge = 0;
    this.breakTimer = this.breakDuration;
    this.status.apply('stun', this.breakDuration);
    this.breakRing.visible = true;
    this.sprite.setEmissiveGlow(0x886214, 0.9);
  }

  recoverFromBreak(): void {
    this.isBroken = false;
    this.breakGauge = this.maxBreak;
    this.breakTimer = 0;
    this.breakRing.visible = false;
    this.sprite.setEmissiveGlow(0x000000, 1.0);
  }

  protected updateBase(dt: number, camera: THREE.Camera, world: WorldManager): void {
    this.animTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hurtAnimTimer > 0) this.hurtAnimTimer = Math.max(0, this.hurtAnimTimer - dt);
    if (this.actionLockTimer > 0) this.actionLockTimer = Math.max(0, this.actionLockTimer - dt);

    if (this.isBroken && this.alive) {
      this.breakTimer -= dt;
      const pulse = 1 + Math.sin(this.animTime * 9) * 0.08;
      this.breakRing.scale.setScalar(pulse);
      this.breakRing.rotation.z = this.animTime * 1.1;
      if (this.breakTimer <= 0) {
        this.recoverFromBreak();
      }
    } else {
      this.breakRing.visible = false;
    }

    if (this.knockback.lengthSq() > 0.001) {
      this.position.addScaledVector(this.knockback, dt);
      const decay = Math.exp(-11 * dt);
      this.knockback.multiplyScalar(decay);
    } else {
      this.knockback.set(0, 0, 0);
    }

    this.position.addScaledVector(this.velocity, dt);
    world.resolveCollision(this.position, this.radius, this.jumpHeight);
    this.position.y = world.getTerrainHeight(this.position.x, this.position.z) + 0.09;

    // Spawn crisp footprint decals while running across the arena (only when grounded!)
    const speedSq = this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z;
    if (this.alive && speedSq > 4.0 && this.jumpHeight <= 0.05) {
      this.footprintTimer -= dt;
      if (this.footprintTimer <= 0) {
        this.footprintTimer = this.isBoss ? 0.34 : 0.24;
        world.spawnFootprint(this.position, this.facingDir.x, this.facingDir.z);
      }
    }

    this.direction8 = resolveDirection8(this.facingDir, camera, this.direction8);
    this.sprite.setDirection8(this.direction8);

    this.sprite.setStatusTint(this.status.getTintColor());
    this.sprite.update(dt);

    // Subtle visual recoil shake on hit or BREAK! stagger (especially effective when hurt reuses idle.png)
    if (this.alive && this.hurtAnimTimer > 0) {
      const amp = this.isBoss ? 0.11 : 0.08;
      this.sprite.mesh.position.x = Math.sin(this.animTime * 62) * amp;
    } else if (this.alive && this.isBroken) {
      const amp = this.isBoss ? 0.065 : 0.045;
      this.sprite.mesh.position.x = Math.sin(this.animTime * 28) * amp;
    } else {
      this.sprite.mesh.position.x = 0;
    }
    this.sprite.mesh.position.y = this.spriteYOffset + 0.02 + this.jumpHeight;
    this.status.iconGroup.position.y = this.jumpHeight;
    this.status.iceShellMesh.position.y = this.spriteYOffset + this.jumpHeight;

    // Keep contact shadow anchored on the terrain below & shrink subtly at peak jump height for 3D depth
    const shadowScale = Math.max(0.58, 1.0 - this.jumpHeight * 0.16);
    this.contactShadow.scale.setScalar(shadowScale);

    this.sprite.billboardToCameraYaw(getCameraYaw(camera));
  }

  dispose(): void {
    this.contactShadow.geometry.dispose();
    (this.contactShadow.material as THREE.Material).dispose();
    this.status.dispose();
    this.sprite.dispose();
  }
}
