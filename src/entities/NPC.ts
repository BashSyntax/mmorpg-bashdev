import * as THREE from 'three';
import { OUTLINES, PALETTE, type Ramp4 } from '../assets/Palette';
import { createPixelCanvas, PixelPainter } from '../assets/PixelCanvas';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { WorldManager } from '../world/WorldManager';

export type NPCRole = 'merchant' | 'blacksmith' | 'quest';

export interface NPCDefinition {
  id: string;
  role: NPCRole;
  name: string;
  shortName: string;
  badgeText: string;
  position: THREE.Vector3;
  interactRadius: number;
  auraColor: number;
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

function buildNPCSpriteTexture(role: NPCRole): THREE.CanvasTexture {
  const fw = 64;
  const fh = 64;
  const cols = 4;
  const { canvas, ctx } = createPixelCanvas(fw * cols, fh);
  const p = new PixelPainter(ctx, fw * cols, fh);

  for (let col = 0; col < cols; col++) {
    p.setCell(col, 0, fw, fh);
    const bob = col === 1 || col === 3 ? -1 : col === 2 ? -2 : 0;
    const cx = 32;
    const baseY = 58;

    // Grounded boots
    p.shadedRect(cx - 8, baseY - 6, 6, 6, PALETTE.leather);
    p.shadedRect(cx + 2, baseY - 6, 6, 6, PALETTE.leather);

    if (role === 'merchant') {
      // Merchant Elara: Emerald-teal hooded cloak, gold filigree trim, crimson coin pouch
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
      // Cream tunic center strip + ornate gold trim
      p.shadedRect(cx - 4, baseY - 28 + bob, 8, 22, CREAM_LINEN);
      p.line(cx - 5, baseY - 27 + bob, cx - 5, baseY - 6, PALETTE.gold.light, 1);
      p.line(cx + 5, baseY - 27 + bob, cx + 5, baseY - 6, PALETTE.gold.light, 1);
      // Belt & crimson-gold satchel
      p.shadedRect(cx - 10, baseY - 17 + bob, 20, 3, PALETTE.leather);
      p.shadedRect(cx - 2, baseY - 18 + bob, 4, 4, PALETTE.gold);
      p.shadedEllipse(cx + 10, baseY - 14 + bob, 4, 5, CRIMSON_CLOTH);
      p.rect(cx + 9, baseY - 17 + bob, 3, 2, PALETTE.gold.light);

      // Shoulders & raised lantern/coin-pouch arm
      p.shadedEllipse(cx - 10, baseY - 25 + bob, 4, 4, EMERALD_CLOAK);
      p.shadedEllipse(cx + 10, baseY - 25 + bob, 4, 4, EMERALD_CLOAK);
      // Glowing gold coin held gently in left hand
      p.shadedEllipse(cx - 12, baseY - 20 + bob, 3, 3, PALETTE.skin);
      p.shadedEllipse(cx - 12, baseY - 24 + bob + (col % 2 === 0 ? 0 : -1), 3, 3, PALETTE.gold);
      p.px(cx - 12, baseY - 25 + bob + (col % 2 === 0 ? 0 : -1), '#fffef2');

      // Head, warm expression, brunette hair & golden circlet
      const hy = baseY - 37 + bob;
      p.shadedEllipse(cx, hy, 8, 7, BRUNETTE_HAIR);
      p.shadedEllipse(cx, hy + 1, 6, 6, PALETTE.skin);
      // Eyes
      p.rect(cx - 3, hy + 1, 2, 2, '#1d2d44');
      p.rect(cx + 2, hy + 1, 2, 2, '#1d2d44');
      p.px(cx - 3, hy + 1, '#ffffff');
      p.px(cx + 2, hy + 1, '#ffffff');
      // Bangs & gold merchant circlet
      p.shadedEllipse(cx, hy - 4, 7, 3, BRUNETTE_HAIR);
      p.rect(cx - 7, hy - 1, 2, 7, BRUNETTE_HAIR.mid);
      p.rect(cx + 6, hy - 1, 2, 7, BRUNETTE_HAIR.mid);
      p.line(cx - 6, hy - 3, cx + 6, hy - 3, PALETTE.gold.light, 1);
      p.rect(cx - 1, hy - 4, 3, 2, '#54f0c2');
    } else if (role === 'blacksmith') {
      // Blacksmith Doran: Broad muscular torso, sturdy leather forge apron, glowing hammer
      p.shadedRect(cx - 11, baseY - 15, 9, 10, PALETTE.leather);
      p.shadedRect(cx + 2, baseY - 15, 9, 10, PALETTE.leather);
      // Broad tunic & heavy forge apron
      p.shadedRect(cx - 12, baseY - 30 + bob, 24, 18, CRIMSON_CLOTH);
      p.shadedRect(cx - 9, baseY - 29 + bob, 18, 22, APRON_LEATHER, true);
      p.line(cx - 8, baseY - 29 + bob, cx - 8, baseY - 19 + bob, PALETTE.gold.mid, 1);
      p.line(cx + 8, baseY - 29 + bob, cx + 8, baseY - 19 + bob, PALETTE.gold.mid, 1);
      // Thick bronze forge belt
      p.shadedRect(cx - 11, baseY - 17 + bob, 22, 3, PALETTE.gold);
      // Muscular arms
      p.shadedEllipse(cx - 13, baseY - 24 + bob, 4, 5, PALETTE.skin);
      p.shadedEllipse(cx + 13, baseY - 24 + bob, 4, 5, PALETTE.skin);
      p.shadedRect(cx - 15, baseY - 21 + bob, 5, 4, APRON_LEATHER);
      p.shadedRect(cx + 11, baseY - 21 + bob, 5, 4, APRON_LEATHER);

      // Master Forge Hammer resting over right shoulder / tapping
      const hammerLift = col === 2 ? -2 : col === 1 ? -1 : 0;
      p.line(
        cx + 13,
        baseY - 19 + bob,
        cx + 18,
        baseY - 37 + bob + hammerLift,
        PALETTE.leather.light,
        2,
      );
      p.shadedRect(cx + 13, baseY - 42 + bob + hammerLift, 10, 6, PALETTE.steel, true);
      p.rect(cx + 14, baseY - 41 + bob + hammerLift, 8, 1, '#ffe082');

      // Head, crimson forge bandana, stout gray beard
      const hy = baseY - 38 + bob;
      p.shadedEllipse(cx, hy + 1, 7, 7, PALETTE.skin);
      // Crimson forge bandana
      p.shadedRect(cx - 7, hy - 5, 14, 4, CRIMSON_CLOTH);
      p.line(cx - 6, hy - 3, cx + 6, hy - 3, PALETTE.gold.light, 1);
      // Eyes
      p.rect(cx - 3, hy, 2, 2, '#1a1510');
      p.rect(cx + 2, hy, 2, 2, '#1a1510');
      // Full smith beard
      p.shadedPoly(
        [
          [cx - 6, hy + 3],
          [cx + 6, hy + 3],
          [cx + 4, hy + 10],
          [cx, hy + 12],
          [cx - 4, hy + 10],
        ],
        PALETTE.silverHair,
      );
    } else {
      // Elder Kael: Ornate royal-indigo & gold mantle, long silver beard, glowing ancient staff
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
      // Ornate gold stole down the center
      p.shadedRect(cx - 3, baseY - 28 + bob, 6, 23, PALETTE.gold);
      p.line(cx, baseY - 26 + bob, cx, baseY - 6, '#fff8d4', 1);
      // Shoulder mantle
      p.shadedEllipse(cx, baseY - 27 + bob, 13, 4, ELDER_ROBE);
      p.line(cx - 11, baseY - 25 + bob, cx + 11, baseY - 25 + bob, PALETTE.gold.light, 1);

      // Ancient Oak & Radiant Star Staff on left
      p.line(cx - 14, baseY - 4, cx - 14, baseY - 42 + bob, PALETTE.leather.mid, 2);
      p.shadedEllipse(cx - 14, baseY - 45 + bob, 4, 4, PALETTE.gold);
      const orbPulse = col === 1 || col === 2 ? '#fff9c4' : '#7ae8ff';
      p.rect(cx - 15, baseY - 46 + bob, 3, 3, orbPulse);
      p.px(cx - 14, baseY - 45 + bob, '#ffffff');

      // Hands
      p.shadedEllipse(cx - 13, baseY - 20 + bob, 3, 3, PALETTE.skin);
      p.shadedEllipse(cx + 11, baseY - 20 + bob, 3, 3, PALETTE.skin);

      // Wise Elder head, silver hair & flowing beard, gold circlet
      const hy = baseY - 38 + bob;
      p.shadedEllipse(cx, hy, 8, 7, PALETTE.silverHair);
      p.shadedEllipse(cx, hy + 1, 6, 6, PALETTE.skin);
      p.rect(cx - 3, hy, 2, 2, '#1f2b4d');
      p.rect(cx + 2, hy, 2, 2, '#1f2b4d');
      p.px(cx - 3, hy, '#d8f4ff');
      p.px(cx + 2, hy, '#d8f4ff');
      // Flowing wizard beard
      p.shadedPoly(
        [
          [cx - 5, hy + 3],
          [cx + 5, hy + 3],
          [cx + 3, hy + 14],
          [cx, hy + 17],
          [cx - 3, hy + 14],
        ],
        PALETTE.silverHair,
      );
      // Gold diadem / sage hood trim
      p.shadedRect(cx - 7, hy - 6, 14, 3, ELDER_ROBE);
      p.line(cx - 6, hy - 4, cx + 6, hy - 4, PALETTE.gold.light, 1);
      p.rect(cx - 1, hy - 5, 3, 2, '#ffe878');
    }

    p.outlineCell(OUTLINES.indigo);
  }

  p.flush();
  const tex = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / cols, 1);
  tex.offset.set(0, 0);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Interactive HD-2D Town NPC standing in the safe starter sanctuary clearing.
 */
export class WorldNPC {
  public readonly id: string;
  public readonly role: NPCRole;
  public readonly name: string;
  public readonly shortName: string;
  public readonly badgeText: string;
  public readonly interactRadius: number;
  public readonly height = 2.25;
  public readonly radius = 0.56;
  public readonly group = new THREE.Group();

  private readonly spriteTex: THREE.CanvasTexture;
  private readonly spriteMesh: THREE.Mesh;
  private readonly ringMesh: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private animTime = Math.random() * 6;
  private isHighlighted = false;

  constructor(def: NPCDefinition, assets: GameAssets) {
    this.id = def.id;
    this.role = def.role;
    this.name = def.name;
    this.shortName = def.shortName;
    this.badgeText = def.badgeText;
    this.interactRadius = def.interactRadius;

    this.group.position.copy(def.position);

    // Contact shadow
    const shadowGeo = new THREE.CircleGeometry(0.56, 18);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0b0a14,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.group.add(shadow);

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
    this.ringMesh.position.y = 0.06;
    this.group.add(this.ringMesh);

    // Crisp 64x64 4-frame HD-2D billboarded pixel sprite
    this.spriteTex = buildNPCSpriteTexture(def.role);
    const spriteGeo = new THREE.PlaneGeometry(2.25, 2.25);
    spriteGeo.translate(0, 1.1, 0);
    const spriteMat = new THREE.MeshStandardMaterial({
      map: this.spriteTex,
      alphaTest: 0.45,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    this.spriteMesh.castShadow = true;
    this.spriteMesh.receiveShadow = true;
    this.spriteMesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: this.spriteTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    });
    this.group.add(this.spriteMesh);

    // Signature compact 3D prop next to each NPC for instant visual silhouette recognition
    this.addRoleProp(def.role);
  }

  private addRoleProp(role: NPCRole): void {
    if (role === 'blacksmith') {
      // Compact Iron Forge Anvil + warm glowing ember pot on Doran's right
      const ironMat = new THREE.MeshStandardMaterial({
        color: '#2c3242',
        roughness: 0.5,
        metalness: 0.72,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.38), ironMat);
      base.position.set(0.92, 0.17, 0.2);
      base.castShadow = true;
      base.receiveShadow = true;
      this.group.add(base);

      const top = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.36), ironMat);
      top.position.set(0.92, 0.44, 0.2);
      top.castShadow = true;
      top.receiveShadow = true;
      this.group.add(top);

      const ember = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.05, 0.16),
        new THREE.MeshBasicMaterial({ color: '#ff9436' }),
      );
      ember.position.set(0.92, 0.56, 0.2);
      this.group.add(ember);
    } else if (role === 'merchant') {
      // Compact Wooden Supply Chest trimmed in gold on Elara's left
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
      chest.position.set(-0.92, 0.23, 0.22);
      chest.castShadow = true;
      chest.receiveShadow = true;
      this.group.add(chest);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.08, 0.51), goldMat);
      trim.position.set(-0.92, 0.38, 0.22);
      this.group.add(trim);
    } else {
      // Compact Sanctuary Stone Lectern beside Elder Kael
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#6b6778',
        roughness: 0.88,
        metalness: 0.06,
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.68, 8), stoneMat);
      ped.position.set(0.88, 0.34, 0.15);
      ped.castShadow = true;
      ped.receiveShadow = true;
      this.group.add(ped);

      const scroll = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.06, 0.26),
        new THREE.MeshBasicMaterial({ color: '#f7e4b2' }),
      );
      scroll.position.set(0.88, 0.71, 0.15);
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

  distanceTo(pos: THREE.Vector3): number {
    return Math.hypot(pos.x - this.position.x, pos.z - this.position.z);
  }

  update(dt: number, camera: THREE.Camera): void {
    this.animTime += dt;

    // 4-frame smooth breathing idle animation
    const frame = Math.floor(this.animTime * 4.2) % 4;
    this.spriteTex.offset.x = frame * 0.25;

    // Billboard sprite cleanly to camera
    const dx = camera.position.x - this.position.x;
    const dz = camera.position.z - this.position.z;
    this.spriteMesh.rotation.y = Math.atan2(dx, dz);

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
    this.spriteTex.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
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
      name: 'Merchant Elara',
      shortName: 'Elara',
      badgeText: '🪙 Shop',
      position: new THREE.Vector3(TOWN_NPC_POSITIONS.merchant.x, 0.08, TOWN_NPC_POSITIONS.merchant.z),
      interactRadius: 3.6,
      auraColor: 0x52e5b2,
    },
    {
      id: 'npc-elder-kael',
      role: 'quest',
      name: 'Elder Kael',
      shortName: 'Elder Kael',
      badgeText: 'Quests',
      position: new THREE.Vector3(TOWN_NPC_POSITIONS.quest.x, 0.08, TOWN_NPC_POSITIONS.quest.z),
      interactRadius: 3.6,
      auraColor: 0xffd75e,
    },
    {
      id: 'npc-blacksmith-doran',
      role: 'blacksmith',
      name: 'Blacksmith Doran',
      shortName: 'Doran',
      badgeText: '⚒️ Enhance',
      position: new THREE.Vector3(TOWN_NPC_POSITIONS.blacksmith.x, 0.08, TOWN_NPC_POSITIONS.blacksmith.z),
      interactRadius: 3.6,
      auraColor: 0xff9b42,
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
