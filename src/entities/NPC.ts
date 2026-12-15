import * as THREE from 'three';
import { OUTLINES, PALETTE, type Ramp4 } from '../assets/Palette';
import { createPixelCanvas, PixelPainter } from '../assets/PixelCanvas';
import type { GameAssets } from '../assets/PixelArtGenerator';
import {
  ALL_MOTIONS,
  buildGridTexture,
  loadCharacterAtlasSet,
  type CharacterAtlasSet,
  type SpriteSheetAsset,
  type SpriteSheetOptions,
} from '../assets/SpriteSheetLoader';
import { SpriteAnimator } from '../core/SpriteAnimator';
import { computeFacingTowardFountain } from '../world/TownBuilder';
import type { WorldManager } from '../world/WorldManager';
import {
  Direction8,
  getCameraYaw,
  normalizeAngle,
  resolveDirection8FromYaw,
} from './Direction8';

export type NPCRole = 'merchant' | 'blacksmith' | 'quest';

/** Exact `public/sprites/<folder>/` mapping for every Town NPC */
export const NPC_SPRITE_FOLDERS: Record<NPCRole, string> = {
  merchant: 'npc-merchant-elara',
  blacksmith: 'npc-blacksmith-doran',
  quest: 'npc-elder-kael',
};

export interface NPCDefinition {
  id: string;
  role: NPCRole;
  spriteFolder: string;
  name: string;
  shortName: string;
  badgeText: string;
  position: THREE.Vector3;
  interactRadius: number;
  auraColor: number;
  /** Default world facing yaw in radians (0 = +Z South, +PI/2 = +X East, PI = -Z North, -PI/2 = -X West) */
  defaultFacingYaw: number;
  /** Target visible standing height in 3D world units (matched to Player height) */
  visualHeight: number;
}

/** South sanctuary safe-zone threshold (z >= SAFE_HUB_Z is protected from monster aggro) */
export const SAFE_HUB_Z = 5.1;

const EMERALD_CLOAK: Ramp4 = {
  deep: '#0f3834',
  mid: '#195a50',
  base: '#288572',
  light: '#4fc2a2',
  spec: '#a8f5dd',
};

const APRON_LEATHER: Ramp4 = {
  deep: '#24150e',
  mid: '#422518',
  base: '#683d27',
  light: '#965c3c',
  spec: '#c98b63',
};

const ELDER_ROBE: Ramp4 = {
  deep: '#1a1638',
  mid: '#2b265c',
  base: '#423c8a',
  light: '#6d66bf',
  spec: '#b3aeff',
};

const BRUNETTE_HAIR: Ramp4 = {
  deep: '#26140c',
  mid: '#4a2617',
  base: '#733e25',
  light: '#a15e3a',
  spec: '#d6976c',
};

const CREAM_LINEN: Ramp4 = {
  deep: '#6b5c47',
  mid: '#9c8a6e',
  base: '#d1c0a3',
  light: '#efe4cf',
  spec: '#fffbf0',
};

const CRIMSON_CLOTH: Ramp4 = {
  deep: '#3d0f18',
  mid: '#6e1c29',
  base: '#a62c3b',
  light: '#d9535f',
  spec: '#ff9ea6',
};

/**
 * Procedural 8-row fallback atlas builder for Town NPCs (used only if manual PNGs are absent).
 */
export function buildProceduralNPCAtlas(role: NPCRole): CharacterAtlasSet {
  const fw = 64;
  const fh = 64;
  const cols = 4;
  const rows = 8;
  const { canvas, ctx } = createPixelCanvas(fw * cols, fh * rows);
  const p = new PixelPainter(ctx, fw * cols, fh * rows);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      p.setCell(col, row, fw, fh);
      const bob = col === 1 || col === 3 ? -1 : col === 2 ? -2 : 0;
      const cx = 32;
      const baseY = 58;

      p.shadedRect(cx - 8, baseY - 6, 6, 6, PALETTE.leather);
      p.shadedRect(cx + 2, baseY - 6, 6, 6, PALETTE.leather);

      if (role === 'merchant') {
        p.shadedPoly(
          [
            [cx - 11, baseY - 27 + bob],
            [cx + 11, baseY - 27 + bob],
            [cx + 14, baseY - 5],
            [cx - 14, baseY - 5],
          ],
          EMERALD_CLOAK,
          true,
        );
        p.shadedRect(cx - 4, baseY - 28 + bob, 8, 22, CREAM_LINEN);
        p.shadedRect(cx - 10, baseY - 17 + bob, 20, 3, PALETTE.leather);
        p.shadedEllipse(cx + 10, baseY - 14 + bob, 4, 5, CRIMSON_CLOTH);
        const hy = baseY - 37 + bob;
        p.shadedEllipse(cx, hy, 8, 7, BRUNETTE_HAIR);
        p.shadedEllipse(cx, hy + 1, 6, 6, PALETTE.skin);
      } else if (role === 'blacksmith') {
        p.shadedRect(cx - 11, baseY - 15, 9, 10, PALETTE.leather);
        p.shadedRect(cx + 2, baseY - 15, 9, 10, PALETTE.leather);
        p.shadedRect(cx - 12, baseY - 30 + bob, 24, 18, CRIMSON_CLOTH);
        p.shadedRect(cx - 9, baseY - 29 + bob, 18, 22, APRON_LEATHER, true);
        const hy = baseY - 38 + bob;
        p.shadedEllipse(cx, hy + 1, 7, 7, PALETTE.skin);
        p.shadedRect(cx - 7, hy - 5, 14, 4, CRIMSON_CLOTH);
      } else {
        p.shadedPoly(
          [
            [cx - 11, baseY - 28 + bob],
            [cx + 11, baseY - 28 + bob],
            [cx + 15, baseY - 4],
            [cx - 15, baseY - 4],
          ],
          ELDER_ROBE,
          true,
        );
        p.shadedRect(cx - 3, baseY - 28 + bob, 6, 23, PALETTE.gold);
        const hy = baseY - 38 + bob;
        p.shadedEllipse(cx, hy, 8, 7, PALETTE.silverHair);
        p.shadedEllipse(cx, hy + 1, 6, 6, PALETTE.skin);
      }

      p.outlineCell(OUTLINES.indigo);
    }
  }

  p.flush();
  const baseAsset: SpriteSheetAsset = {
    texture: buildGridTexture(canvas, cols, rows),
    cols,
    rows,
    frameWidth: fw,
    frameHeight: fh,
    source: 'procedural',
    bottomPadRatio: 0.08,
    visibleHeightRatio: 0.82,
  };

  const result = {} as CharacterAtlasSet;
  for (const motion of ALL_MOTIONS) {
    result[motion] = baseAsset;
  }
  result.loadedPngMotions = [];
  result.hasManualPng = false;
  return result;
}

const npcAtlasCache = new Map<NPCRole, CharacterAtlasSet>();

/**
 * Preloads all 3 Town NPC manual 8-direction sprite sheet sets from `public/sprites/npc-*`
 * with automatic manifest detection and zero-error procedural fallback.
 */
export async function preloadAllNPCAtlases(
  options?: SpriteSheetOptions,
): Promise<Record<NPCRole, CharacterAtlasSet>> {
  const roles: NPCRole[] = ['merchant', 'blacksmith', 'quest'];
  const entries = await Promise.all(
    roles.map(async (role) => {
      const folder = NPC_SPRITE_FOLDERS[role];
      const atlas = await loadCharacterAtlasSet(
        folder,
        () => buildProceduralNPCAtlas(role),
        options,
      );
      npcAtlasCache.set(role, atlas);
      return [role, atlas] as const;
    }),
  );

  const map = Object.fromEntries(entries) as Record<NPCRole, CharacterAtlasSet>;
  return map;
}

/** Resolves the cached atlas set for a Town NPC role */
export function getNPCAtlas(role: NPCRole, assets?: GameAssets): CharacterAtlasSet {
  const fromAssets = assets?.npcs?.[role];
  if (fromAssets) return fromAssets;
  let cached = npcAtlasCache.get(role);
  if (!cached) {
    cached = buildProceduralNPCAtlas(role);
    npcAtlasCache.set(role, cached);
  }
  return cached;
}

/**
 * Interactive HD-2D Town NPC standing in Aetheria Town with manual 8-direction sprite sheets,
 * 360° camera-relative facing (`cameraYaw - worldFacingYaw` + `±5°` hysteresis deadzone),
 * smooth turn-to-player when spoken to, soft circular ground shadow, and player-matched scale.
 */
export class WorldNPC {
  public readonly id: string;
  public readonly role: NPCRole;
  public readonly spriteFolder: string;
  public readonly name: string;
  public readonly shortName: string;
  public readonly badgeText: string;
  public readonly interactRadius: number;
  /** Visible head height used by HUD to position overhead nameplate & `!`/`?`/`🪙`/`⚒️` badge */
  public readonly height: number;
  public readonly radius = 0.56;
  public readonly group = new THREE.Group();
  public readonly sprite: SpriteAnimator;
  public readonly isManualSprite: boolean;

  /** Current world-space facing yaw (0 = +Z South, +PI/2 = +X East, PI = -Z North, -PI/2 = -X West) */
  public worldFacingYaw: number;
  private readonly homeFacingYaw: number;
  private readonly proximityFaceRadius: number;
  private targetFacingYaw: number;
  private talkTurnHoldTimer = 0;
  private isTrackingPlayer = false;
  private currentDir8: Direction8 | null = null;

  private readonly ringMesh: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private animTime = Math.random() * 6;
  private isHighlighted = false;

  constructor(def: NPCDefinition, assets: GameAssets) {
    this.id = def.id;
    this.role = def.role;
    this.spriteFolder = def.spriteFolder;
    this.name = def.name;
    this.shortName = def.shortName;
    this.badgeText = def.badgeText;
    this.interactRadius = def.interactRadius;
    this.proximityFaceRadius = def.interactRadius + 2.4;
    this.homeFacingYaw = def.defaultFacingYaw;
    this.worldFacingYaw = def.defaultFacingYaw;
    this.targetFacingYaw = def.defaultFacingYaw;

    this.group.position.copy(def.position);

    // Clean, readable soft dark ground shadow anchored beneath NPC feet at y = 0.025
    const softShadow = assets.envManual.createGroundShadow(0, 0, 0.82, 0.5, 0);
    softShadow.position.set(0, 0.025, 0);
    this.group.add(softShadow);

    // Warm glowing sanctuary aura ring under feet
    const ringGeo = new THREE.PlaneGeometry(1.9, 1.9);
    this.ringMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.selectionRing,
      color: def.auraColor,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.045;
    this.group.add(this.ringMesh);

    // Crisp 8-direction animated pixel sprite anchored flush at ground level (y = 0)
    const atlasSet = getNPCAtlas(def.role, assets);
    this.isManualSprite = atlasSet.idle.source === 'png';
    const cellAspect =
      atlasSet.idle.frameHeight > 0
        ? atlasSet.idle.frameWidth / atlasSet.idle.frameHeight
        : 1;

    const visRatio = this.isManualSprite
      ? THREE.MathUtils.clamp(atlasSet.idle.visibleHeightRatio ?? 0.88, 0.5, 1.0)
      : 0.88;
    const bottomPad = this.isManualSprite
      ? THREE.MathUtils.clamp(atlasSet.idle.bottomPadRatio ?? 0.04, 0, 0.4)
      : 0.05;

    const planeHeight = def.visualHeight / visRatio;
    const planeWidth = planeHeight * cellAspect;
    const spriteYOffset = -planeHeight * bottomPad;

    this.height = def.visualHeight;
    this.sprite = new SpriteAnimator(atlasSet, planeWidth, planeHeight);
    this.sprite.mesh.position.y = spriteYOffset + 0.02;
    this.currentDir8 = resolveDirection8FromYaw(0, this.worldFacingYaw, null);
    this.sprite.setDirection8(this.currentDir8);
    this.sprite.play('idle', { fps: 4.5, loop: true });
    this.group.add(this.sprite.mesh);

    // Signature compact 3D prop beside each NPC for instant visual silhouette recognition
    this.addRoleProp(def.role);
  }

  private addRoleProp(role: NPCRole): void {
    if (role === 'blacksmith') {
      const ironMat = new THREE.MeshStandardMaterial({
        color: '#2c3242',
        roughness: 0.5,
        metalness: 0.72,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.38), ironMat);
      base.position.set(0.96, 0.17, 0.2);
      base.castShadow = true;
      base.receiveShadow = true;
      this.group.add(base);

      const top = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.36), ironMat);
      top.position.set(0.96, 0.44, 0.2);
      top.castShadow = true;
      top.receiveShadow = true;
      this.group.add(top);

      const ember = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.05, 0.16),
        new THREE.MeshBasicMaterial({ color: '#ff9436' }),
      );
      ember.position.set(0.96, 0.56, 0.2);
      this.group.add(ember);
    } else if (role === 'merchant') {
      const woodMat = new THREE.MeshStandardMaterial({
        color: '#6e4324',
        roughness: 0.85,
        metalness: 0.08,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#d8a956',
        roughness: 0.4,
        metalness: 0.65,
      });
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.48), woodMat);
      chest.position.set(-0.96, 0.23, 0.22);
      chest.castShadow = true;
      chest.receiveShadow = true;
      this.group.add(chest);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.08, 0.51), goldMat);
      trim.position.set(-0.96, 0.38, 0.22);
      this.group.add(trim);
    } else {
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#6b6778',
        roughness: 0.88,
        metalness: 0.06,
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.68, 8), stoneMat);
      ped.position.set(0.94, 0.34, 0.15);
      ped.castShadow = true;
      ped.receiveShadow = true;
      this.group.add(ped);

      const scroll = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.06, 0.26),
        new THREE.MeshBasicMaterial({ color: '#f7e4b2' }),
      );
      scroll.position.set(0.94, 0.71, 0.15);
      scroll.rotation.x = 0.25;
      this.group.add(scroll);
    }
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  setHighlighted(active: boolean): void {
    this.isHighlighted = active;
  }

  /** Smoothly rotates the NPC's `worldFacingYaw` to face `targetPos` (e.g., when the player talks to them) */
  faceToward(targetPos: THREE.Vector3, holdSeconds = 7.5): void {
    const dx = targetPos.x - this.position.x;
    const dz = targetPos.z - this.position.z;
    if (dx * dx + dz * dz > 1e-4) {
      this.targetFacingYaw = Math.atan2(dx, dz);
      this.talkTurnHoldTimer = Math.max(this.talkTurnHoldTimer, holdSeconds);
    }
  }

  /** Restores the NPC's default facing inward toward the Central Fountain (e.g., when dialog closes) */
  restoreHomeFacing(): void {
    this.talkTurnHoldTimer = 0;
    this.isTrackingPlayer = false;
    this.targetFacingYaw = this.homeFacingYaw;
  }

  distanceTo(pos: THREE.Vector3): number {
    return Math.hypot(pos.x - this.position.x, pos.z - this.position.z);
  }

  /** Synchronizes NPC billboard orientation & 8-direction row immediately with global `cameraYaw` */
  syncCameraYaw(cameraYaw: number): void {
    this.sprite.billboardToCameraYaw(cameraYaw);
    // 360° camera-relative 8-direction row (`cameraYaw - worldFacingYaw`) with ±5° hysteresis deadzone:
    // when worldFacingYaw == cameraYaw (pointing toward camera/player), relativeAngle == 0 -> Row 0 (S / Front)
    const dir8 = resolveDirection8FromYaw(cameraYaw, this.worldFacingYaw, this.currentDir8);
    this.currentDir8 = dir8;
    this.sprite.setDirection8(dir8);
  }

  update(
    dt: number,
    camera: THREE.Camera,
    cameraYaw?: number,
    playerPos?: THREE.Vector3,
  ): void {
    this.animTime += dt;

    if (this.talkTurnHoldTimer > 0) {
      this.talkTurnHoldTimer = Math.max(0, this.talkTurnHoldTimer - dt);
    }

    // Smoothly turn to face the player whenever they approach within proximity range or talk,
    // with distance hysteresis so the NPC never twitches at the edge of greeting range.
    if (playerPos) {
      const dx = playerPos.x - this.position.x;
      const dz = playerPos.z - this.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= this.proximityFaceRadius) {
        this.isTrackingPlayer = true;
      } else if (dist > this.proximityFaceRadius + 1.2) {
        this.isTrackingPlayer = false;
        this.talkTurnHoldTimer = 0;
      }

      if (this.isTrackingPlayer && dist > 0.25) {
        this.targetFacingYaw = Math.atan2(dx, dz);
      } else if (this.talkTurnHoldTimer <= 0) {
        this.targetFacingYaw = this.homeFacingYaw;
      }
    } else if (this.talkTurnHoldTimer <= 0) {
      this.isTrackingPlayer = false;
      this.targetFacingYaw = this.homeFacingYaw;
    }

    // Smooth shortest-arc yaw interpolation when turning toward player or back to default plaza stance
    const yawDiff = normalizeAngle(this.targetFacingYaw - this.worldFacingYaw);
    if (Math.abs(yawDiff) > 0.002) {
      const turnAlpha = 1 - Math.exp(-10.5 * dt);
      this.worldFacingYaw = normalizeAngle(this.worldFacingYaw + yawDiff * turnAlpha);
    } else {
      this.worldFacingYaw = this.targetFacingYaw;
    }

    // Upright Y-axis billboard + 8-direction row aligned cleanly to global cameraYaw
    const camYaw =
      typeof cameraYaw === 'number' && Number.isFinite(cameraYaw)
        ? cameraYaw
        : getCameraYaw(camera);
    this.syncCameraYaw(camYaw);
    this.sprite.update(dt);

    // Subtle ground aura pulse (intensifies when player is in interaction range)
    const targetOpacity = this.isHighlighted
      ? 0.88 + Math.sin(this.animTime * 6.5) * 0.1
      : 0.42 + Math.sin(this.animTime * 2.8) * 0.08;
    this.ringMat.opacity = targetOpacity;
    const targetScale = this.isHighlighted
      ? 1.16 + Math.sin(this.animTime * 6) * 0.06
      : 0.96 + Math.sin(this.animTime * 2.6) * 0.04;
    this.ringMesh.scale.setScalar(targetScale);
    this.ringMesh.rotation.z = this.animTime * (this.isHighlighted ? 0.95 : 0.35);
  }

  dispose(): void {
    this.sprite.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== this.sprite.mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}

/**
 * Spawns the 3 interactive Town NPCs spread widely apart into their own open-front
 * Aetheria Town `(0, 0)` districts (130×130 Safe Zone):
 * - Merchant Elara: North-West Market Square (-26, -18)
 * - Blacksmith Doran: North-East Blacksmith Quarter (+26, -18)
 * - Elder Kael: South-Central Adventurer's Guild Hall Courtyard (0, +24)
 */
export const TOWN_NPC_POSITIONS = {
  merchant: { x: -26, z: -18 },
  blacksmith: { x: 26, z: -18 },
  quest: { x: 0, z: 24 },
} as const;

export function createSanctuaryNPCs(
  scene: THREE.Scene,
  assets: GameAssets,
): WorldNPC[] {
  const defs: NPCDefinition[] = [
    {
      id: 'npc-merchant-elara',
      role: 'merchant',
      spriteFolder: NPC_SPRITE_FOLDERS.merchant,
      name: 'Merchant Elara',
      shortName: 'Elara',
      badgeText: '🪙 Shop',
      position: new THREE.Vector3(TOWN_NPC_POSITIONS.merchant.x, 0.08, TOWN_NPC_POSITIONS.merchant.z),
      interactRadius: 3.6,
      auraColor: 0x52e5b2,
      defaultFacingYaw: computeFacingTowardFountain(
        TOWN_NPC_POSITIONS.merchant.x,
        TOWN_NPC_POSITIONS.merchant.z,
      ), // Faces inward toward Central Fountain (0, 0)
      visualHeight: 2.08,
    },
    {
      id: 'npc-elder-kael',
      role: 'quest',
      spriteFolder: NPC_SPRITE_FOLDERS.quest,
      name: 'Elder Kael',
      shortName: 'Elder Kael',
      badgeText: 'Quests',
      position: new THREE.Vector3(TOWN_NPC_POSITIONS.quest.x, 0.08, TOWN_NPC_POSITIONS.quest.z),
      interactRadius: 3.6,
      auraColor: 0xffd75e,
      defaultFacingYaw: computeFacingTowardFountain(
        TOWN_NPC_POSITIONS.quest.x,
        TOWN_NPC_POSITIONS.quest.z,
      ), // Faces North (-Z, Math.PI) directly inward toward Central Fountain (0, 0)
      visualHeight: 2.1,
    },
    {
      id: 'npc-blacksmith-doran',
      role: 'blacksmith',
      spriteFolder: NPC_SPRITE_FOLDERS.blacksmith,
      name: 'Blacksmith Doran',
      shortName: 'Doran',
      badgeText: '⚒️ Enhance',
      position: new THREE.Vector3(TOWN_NPC_POSITIONS.blacksmith.x, 0.08, TOWN_NPC_POSITIONS.blacksmith.z),
      interactRadius: 3.6,
      auraColor: 0xff9b42,
      defaultFacingYaw: computeFacingTowardFountain(
        TOWN_NPC_POSITIONS.blacksmith.x,
        TOWN_NPC_POSITIONS.blacksmith.z,
      ), // Faces inward toward Central Fountain (0, 0)
      visualHeight: 2.14,
    },
  ];

  const npcs: WorldNPC[] = [];
  for (const def of defs) {
    const npc = new WorldNPC(def, assets);
    scene.add(npc.group);
    npcs.push(npc);
  }
  return npcs;
}

/** Register Town NPC circle collisions & visibility for the current zone */
export function syncNPCsForZone(npcs: WorldNPC[], world: WorldManager): void {
  const inTown = world.currentZone.isSafeZone;
  for (const npc of npcs) {
    npc.group.visible = inTown;
    if (inTown) {
      world.obstacles.push({ x: npc.position.x, z: npc.position.z, radius: 0.56 });
    }
  }
}
