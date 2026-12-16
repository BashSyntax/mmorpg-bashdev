import * as THREE from 'three';
import type { VfxAssets } from '../assets/VfxTexturePainter';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { WorldManager } from '../world/WorldManager';
import { getItemDef, type ItemCategory, type ItemRarity } from './Items';
import type { ProgressionSystem } from './ProgressionSystem';

export interface WorldLootDropInfo {
  id: string;
  x: number;
  z: number;
  kind: 'gold' | 'item';
  itemId?: string;
  category?: ItemCategory;
  quantity: number;
  canPickUp: boolean;
  age: number;
}

export interface LootPickupEvent {
  worldPos: THREE.Vector3;
  text: string;
  rarity: 'gold' | ItemRarity;
  isRare: boolean;
  itemId?: string;
  quantity?: number;
}

type LootPayload =
  | { kind: 'gold'; amount: number }
  | { kind: 'item'; itemId: string; quantity: number };

interface WorldLootDrop {
  id: string;
  group: THREE.Group;
  spriteMesh: THREE.Mesh;
  auraMesh: THREE.Mesh;
  beamMesh: THREE.Mesh | null;
  payload: LootPayload;
  rarity: 'gold' | ItemRarity;
  vel: THREE.Vector3;
  yHeight: number;
  vy: number;
  bounces: number;
  age: number;
  bobPhase: number;
  magnetized: boolean;
}

const GOBLIN_GEAR_POOL = [
  'rusty_sword',
  'iron_sword',
  'apprentice_staff',
  'wooden_bow',
  'iron_karambit',
  'acolyte_prayer_book',
  'iron_knuckle_claws',
  'steel_dagger',
  'parrying_dagger',
  'leather_armor',
  'steel_plate',
  'leather_boots',
  'bronze_ring',
  'fang_amulet',
] as const;

const GOBLIN_MATERIAL_WEIGHTED = ['iron_ingot', 'iron_ingot', 'beast_fang', 'beast_fang', 'mana_herb'] as const;

const BOSS_GEAR_POOL = [
  'knight_greatsword',
  'arcane_crystal_staff',
  'hunter_longbow',
  'crimson_steel_karambit',
  'pusaka_emerald_karambit',
  'sacred_silver_tome',
  'sunfire_holy_grimoire',
  'serrated_assassin_claws',
  'venom_obsidian_claws',
  'pendekar_silat_tunic',
  'cleric_holy_vestment',
  'rogue_shadow_cloak',
  'radiant_sanctuary_amulet',
  'lion_shield',
  'orc_horn_plate',
  'winged_greaves',
  'skyrunner_greaves',
  'ruby_ring',
  'emerald_amulet',
] as const;

const BOSS_LEGEND_POOL = [
  'aetheria_sovereign_blade',
  'dragonfire_staff',
  'windrunner_bow',
  'nusantara_sovereign_karambit',
  'seraphim_winged_codex',
  'eclipse_phantom_claws',
  'aegis_of_aetheria',
  'heart_of_aetheria',
] as const;

const CALDERA_GEAR_POOL = [
  'obsidian_greatsword',
  'ignis_caldera_blade',
  'caldera_inferno_staff',
  'ash_stalker_longbow',
  'obsidian_plate_mail',
  'magma_core_ring',
] as const;

const CALDERA_LEGEND_POOL = [
  'ignis_overlord_crown',
  'ignis_caldera_blade',
  'aetheria_sovereign_blade',
  'dragonfire_staff',
] as const;

const BOSS_TROPHY_POOL = ['orc_horn', 'gold_key'] as const;

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

/**
 * Spawns glowing 2.5D pixel-art Loot Bags, Gold Coins, and Potions when enemies fall,
 * with bounce physics, ground aura glow, rare light pillars, and magnetic auto-pickup.
 */
export class LootSystem {
  public readonly group = new THREE.Group();
  private drops: WorldLootDrop[] = [];
  private nextDropId = 1;

  private readonly spriteGeo = new THREE.PlaneGeometry(0.82, 0.82);
  private readonly auraGeo = new THREE.PlaneGeometry(1.38, 1.38);
  private readonly shadowGeo = new THREE.CircleGeometry(0.32, 12);
  private readonly rareBeamGeo = new THREE.CylinderGeometry(0.14, 0.28, 2.6, 10, 1, true);

  constructor(
    scene: THREE.Scene,
    private readonly vfx: VfxAssets,
    private readonly progression: ProgressionSystem,
    private readonly onPickup: (evt: LootPickupEvent) => void,
  ) {
    this.spriteGeo.translate(0, 0.41, 0);
    scene.add(this.group);
  }

  get activeDropCount(): number {
    return this.drops.length;
  }

  /**
   * Returns true if the player can actually pick up this drop right now:
   * - Gold is always pickable.
   * - Stackable items (Potions / Materials) with an existing stack in bag are always pickable even when bag slots are full.
   * - Non-stackable Equipment (or new stacks) require at least one free bag slot.
   */
  canPickUpDrop(drop: { kind: 'gold' | 'item'; itemId?: string; quantity?: number }): boolean {
    if (drop.kind === 'gold') return true;
    if (!drop.itemId) return false;
    return this.progression.canFitItem(drop.itemId, drop.quantity ?? 1);
  }

  private canPickUpInternal(drop: WorldLootDrop): boolean {
    if (drop.payload.kind === 'gold') return true;
    return this.progression.canFitItem(drop.payload.itemId, drop.payload.quantity);
  }

  private toDropInfo(drop: WorldLootDrop): WorldLootDropInfo {
    if (drop.payload.kind === 'gold') {
      return {
        id: drop.id,
        x: drop.group.position.x,
        z: drop.group.position.z,
        kind: 'gold',
        quantity: drop.payload.amount,
        canPickUp: true,
        age: drop.age,
      };
    }
    const def = getItemDef(drop.payload.itemId);
    return {
      id: drop.id,
      x: drop.group.position.x,
      z: drop.group.position.z,
      kind: 'item',
      itemId: drop.payload.itemId,
      category: def?.category,
      quantity: drop.payload.quantity,
      canPickUp: this.progression.canFitItem(drop.payload.itemId, drop.payload.quantity),
      age: drop.age,
    };
  }

  /** Check if a specific world drop ID is still active (uncollected) */
  hasDropById(dropId: string): boolean {
    return this.drops.some((d) => d.id === dropId);
  }

  /** Query all active world drops within `radius` of `origin`, sorted by closest distance */
  getDropsInRadius(origin: { x: number; z: number }, radius = 14.5): WorldLootDropInfo[] {
    return this.getDropsNearPlayerOrAnchor(origin, null, radius);
  }

  /**
   * Query all active world drops within `radius` of either `playerPos` or an optional `anchorPos`
   * (such as a freshly killed monster's death position), sorted by closest distance to `playerPos`.
   */
  getDropsNearPlayerOrAnchor(
    playerPos: { x: number; z: number },
    anchorPos: { x: number; z: number } | null = null,
    radius = 14.5,
  ): WorldLootDropInfo[] {
    const rSq = radius * radius;
    const matched: Array<{ info: WorldLootDropInfo; distSq: number }> = [];

    for (const drop of this.drops) {
      const px = drop.group.position.x - playerPos.x;
      const pz = drop.group.position.z - playerPos.z;
      const pDistSq = px * px + pz * pz;

      let inRange = pDistSq <= rSq;
      if (!inRange && anchorPos) {
        const ax = drop.group.position.x - anchorPos.x;
        const az = drop.group.position.z - anchorPos.z;
        inRange = ax * ax + az * az <= rSq;
      }

      if (inRange) {
        matched.push({ info: this.toDropInfo(drop), distSq: pDistSq });
      }
    }

    matched.sort((a, b) => a.distSq - b.distSq);
    return matched.map((m) => m.info);
  }

  /** Check if any loot drops are within reach for contextual Interact highlight */
  hasDropsNearby(origin: THREE.Vector3, radius = 6.5): boolean {
    const rSq = radius * radius;
    for (const drop of this.drops) {
      const dx = origin.x - drop.group.position.x;
      const dz = origin.z - drop.group.position.z;
      if (dx * dx + dz * dz <= rSq) return true;
    }
    return false;
  }

  /** Returns the nearest pickable ground loot drop position within `radius` */
  getNearestDropPos(origin: THREE.Vector3, radius = 18.0): { x: number; z: number } | null {
    const drops = this.getDropsInRadius(origin, radius);
    const pickable = drops.find((d) => d.canPickUp);
    return pickable ? { x: pickable.x, z: pickable.z } : null;
  }

  /** Pull all nearby pickable loot drops toward the player when Interact (`F` / Touch button) is tapped */
  magnetizeNearby(origin: THREE.Vector3, radius = 7.0): number {
    const rSq = radius * radius;
    let count = 0;
    for (const drop of this.drops) {
      if (!this.canPickUpInternal(drop)) continue;
      const dx = origin.x - drop.group.position.x;
      const dz = origin.z - drop.group.position.z;
      if (dx * dx + dz * dz <= rSq) {
        drop.magnetized = true;
        drop.age = Math.max(drop.age, 0.35);
        count++;
      }
    }
    return count;
  }

  /** Roll loot table for a defeated Goblin or Orc Boss (`boss-orc-horn`) */
  spawnLootForEnemy(enemy: Enemy): void {
    const origin = enemy.position.clone();
    origin.y = 0.09;

    const payloads: LootPayload[] = [];

    if (enemy.isBoss) {
      // Zone Bosses: Orc Warlord (tier 3), Ancient Highland Guardian (tier 4), Ignis Overlord (tier 5)
      const isCalderaBoss = enemy.zoneTier >= 5;
      const isWorldBoss = enemy.zoneTier >= 4;
      const goldBaseMin = isCalderaBoss ? 150 : isWorldBoss ? 95 : 55;
      const goldBaseMax = isCalderaBoss ? 220 : isWorldBoss ? 135 : 80;
      payloads.push({ kind: 'gold', amount: randInt(goldBaseMin, goldBaseMax) });
      payloads.push({ kind: 'gold', amount: randInt(goldBaseMin, goldBaseMax) });
      payloads.push({
        kind: 'item',
        itemId: Math.random() < 0.55 ? 'greater_health_potion' : 'greater_mana_potion',
        quantity: isCalderaBoss ? 3 : isWorldBoss ? 2 : 1,
      });
      payloads.push({
        kind: 'item',
        itemId: Math.random() < 0.5 ? 'greater_mana_potion' : 'greater_health_potion',
        quantity: isCalderaBoss ? 3 : isWorldBoss ? 2 : 1,
      });

      // Drop 1-2 Rare/Epic Gear pieces + strong chance at a Legend Mythic Relic!
      const gearPool = isCalderaBoss ? CALDERA_GEAR_POOL : BOSS_GEAR_POOL;
      const legendPool = isCalderaBoss ? CALDERA_LEGEND_POOL : BOSS_LEGEND_POOL;
      const firstGear = pickRandom(gearPool);
      payloads.push({ kind: 'item', itemId: firstGear, quantity: 1 });
      if (Math.random() < (isCalderaBoss ? 0.8 : isWorldBoss ? 0.65 : 0.35)) {
        payloads.push({ kind: 'item', itemId: pickRandom(legendPool), quantity: 1 });
      } else if (Math.random() < 0.55) {
        const remaining = gearPool.filter((id) => id !== firstGear);
        payloads.push({ kind: 'item', itemId: pickRandom(remaining), quantity: 1 });
      }
      // Always drop an Epic trophy material or Rare vault key + reliable upgrade materials
      payloads.push({ kind: 'item', itemId: pickRandom(BOSS_TROPHY_POOL), quantity: 1 });
      payloads.push({
        kind: 'item',
        itemId: 'iron_ingot',
        quantity: randInt(isCalderaBoss ? 3 : isWorldBoss ? 2 : 1, isCalderaBoss ? 5 : isWorldBoss ? 3 : 2),
      });
      payloads.push({
        kind: 'item',
        itemId: Math.random() < 0.55 ? 'mana_herb' : 'beast_fang',
        quantity: isCalderaBoss ? 3 : isWorldBoss ? 2 : 1,
      });
    } else {
      // Scale Gold, Potion tier, Material tier, and Gear rarity by monster zoneTier (1..5)
      const tier = enemy.zoneTier;
      const goldMin = 18 * tier;
      const goldMax = 34 * tier;
      payloads.push({ kind: 'gold', amount: randInt(goldMin, goldMax) });
      if (tier >= 5 && Math.random() < 0.24) {
        payloads.push({ kind: 'item', itemId: pickRandom(CALDERA_GEAR_POOL), quantity: 1 });
      }

      // Guaranteed monster material drop (higher tiers bias toward Bone Fang & Glowing Blue Herb)
      const matPool =
        tier >= 3
          ? (['iron_ingot', 'beast_fang', 'mana_herb', 'mana_herb'] as const)
          : tier === 2
            ? (['iron_ingot', 'beast_fang', 'beast_fang', 'mana_herb'] as const)
            : GOBLIN_MATERIAL_WEIGHTED;
      payloads.push({ kind: 'item', itemId: pickRandom(matPool), quantity: tier >= 3 ? 2 : 1 });

      if (Math.random() < 0.65) {
        const useGreater = tier >= 3 && Math.random() < 0.55;
        payloads.push({
          kind: 'item',
          itemId: useGreater
            ? Math.random() < 0.55
              ? 'greater_health_potion'
              : 'greater_mana_potion'
            : Math.random() < 0.55
              ? 'health_potion'
              : 'mana_potion',
          quantity: 1,
        });
      }

      if (Math.random() < 0.48 + tier * 0.06) {
        if (tier >= 4 && Math.random() < 0.22) {
          payloads.push({ kind: 'item', itemId: pickRandom(BOSS_LEGEND_POOL), quantity: 1 });
        } else if (tier >= 3 || (tier === 2 && Math.random() < 0.45)) {
          payloads.push({ kind: 'item', itemId: pickRandom(BOSS_GEAR_POOL), quantity: 1 });
        } else {
          payloads.push({ kind: 'item', itemId: pickRandom(GOBLIN_GEAR_POOL), quantity: 1 });
        }
      }
    }

    const total = payloads.length;
    payloads.forEach((payload, i) => {
      const baseAngle = (i / Math.max(1, total)) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const spreadSpeed = (enemy.isBoss ? 2.8 : 1.9) + Math.random() * 1.4;
      this.spawnDrop(origin, payload, Math.cos(baseAngle) * spreadSpeed, Math.sin(baseAngle) * spreadSpeed);
    });
  }

  spawnDrop(origin: THREE.Vector3, payload: LootPayload, vx: number, vz: number): void {
    const dropGroup = new THREE.Group();
    dropGroup.position.set(origin.x, 0.09, origin.z);

    let tex: THREE.CanvasTexture = this.vfx.lootSprites.gold;
    let auraColor = 0xffd84a;
    let rarity: 'gold' | ItemRarity = 'gold';
    let isRareGear = false;

    if (payload.kind === 'item') {
      const def = getItemDef(payload.itemId);
      rarity = def?.rarity ?? 'common';
      if (def?.dropVisual === 'hp-potion') {
        tex = this.vfx.lootSprites.hpPotion;
        auraColor = def.rarity === 'rare' ? 0xff4d7a : 0xff6b82;
      } else if (def?.dropVisual === 'mp-potion') {
        tex = this.vfx.lootSprites.mpPotion;
        auraColor = def.rarity === 'rare' ? 0x45c8ff : 0x62d4ff;
      } else if (def?.dropVisual === 'bag-rare') {
        tex = this.vfx.lootSprites.bagRare;
        auraColor =
          def.rarity === 'legend'
            ? 0xffd700
            : def.rarity === 'epic'
              ? 0xb855ff
              : 0x3b9eff;
        isRareGear = true;
      } else {
        tex = this.vfx.lootSprites.bagCommon;
        auraColor = def?.rarity === 'uncommon' ? 0x38c96a : 0xf5dba0;
      }
    }

    // Ground contact shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0b0a14,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.03;
    dropGroup.add(shadowMesh);

    // Glowing aura disc on floor
    const auraMat = new THREE.MeshBasicMaterial({
      map: this.vfx.lootSprites.aura,
      color: auraColor,
      transparent: true,
      opacity: isRareGear ? 0.92 : 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMesh = new THREE.Mesh(this.auraGeo, auraMat);
    auraMesh.rotation.x = -Math.PI / 2;
    auraMesh.position.y = 0.06;
    if (isRareGear) auraMesh.scale.setScalar(1.3);
    dropGroup.add(auraMesh);

    // Rarity-tiered vertical Loot Beams (Common = sparkle only; Uncommon/Rare/Epic/Legendary = rising beacons)
    let beamMesh: THREE.Mesh | null = null;
    if (rarity !== 'common') {
      const beamCfg =
        rarity === 'legend'
          ? { height: 4.0, width: 1.38, color: 0xffd954, opacity: 0.72 }
          : rarity === 'epic'
            ? { height: 3.0, width: 1.15, color: 0xc462ff, opacity: 0.58 }
            : rarity === 'rare'
              ? { height: 2.2, width: 1.0, color: 0x48a8ff, opacity: 0.48 }
              : { height: 1.2, width: 0.82, color: 0x4ce886, opacity: 0.36 };

      const beamMat = new THREE.MeshBasicMaterial({
        map: this.vfx.finishPillarTex,
        color: beamCfg.color,
        transparent: true,
        opacity: beamCfg.opacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      beamMesh = new THREE.Mesh(this.rareBeamGeo, beamMat);
      beamMesh.scale.set(beamCfg.width, beamCfg.height / 2.6, beamCfg.width);
      beamMesh.position.y = beamCfg.height * 0.5;
      dropGroup.add(beamMesh);

      // Radiant floating rarity nameplate above Legendary drops
      if (rarity === 'legend' && typeof document !== 'undefined') {
        const tagCanvas = document.createElement('canvas');
        tagCanvas.width = 256;
        tagCanvas.height = 48;
        const tctx = tagCanvas.getContext('2d');
        if (tctx) {
          tctx.fillStyle = 'rgba(20, 12, 4, 0.82)';
          tctx.fillRect(8, 6, 240, 36);
          tctx.strokeStyle = '#ffd954';
          tctx.lineWidth = 3;
          tctx.strokeRect(8, 6, 240, 36);
          tctx.font = 'bold 21px Georgia, serif';
          tctx.textAlign = 'center';
          tctx.textBaseline = 'middle';
          tctx.fillStyle = '#ffe985';
          tctx.fillText('★ LEGENDARY ★', 128, 25);
        }
        const tagTex = new THREE.CanvasTexture(tagCanvas);
        tagTex.colorSpace = THREE.SRGBColorSpace;
        tagTex.minFilter = THREE.LinearFilter;
        tagTex.magFilter = THREE.LinearFilter;
        tagTex.generateMipmaps = false;
        const tagSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tagTex,
            transparent: true,
            depthWrite: false,
          }),
        );
        tagSprite.scale.set(2.2, 0.42, 1);
        tagSprite.position.y = 1.65;
        dropGroup.add(tagSprite);
      }
    }

    // Crisp 2.5D billboarded loot sprite
    const spriteMat = new THREE.MeshBasicMaterial({
      map: tex,
      alphaTest: 0.4,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const spriteMesh = new THREE.Mesh(this.spriteGeo, spriteMat);
    if (isRareGear) spriteMesh.scale.setScalar(1.22);
    dropGroup.add(spriteMesh);

    this.group.add(dropGroup);

    this.drops.push({
      id: `loot-${this.nextDropId++}`,
      group: dropGroup,
      spriteMesh,
      auraMesh,
      beamMesh,
      payload,
      rarity,
      vel: new THREE.Vector3(vx, 0, vz),
      yHeight: 0.35,
      vy: 4.6 + Math.random() * 1.9,
      bounces: 0,
      age: 0,
      bobPhase: Math.random() * Math.PI * 2,
      magnetized: false,
    });
  }

  update(dt: number, player: Player, camera: THREE.Camera, world: WorldManager): void {
    const magnetRadius = 3.6;
    const pickupRadius = 0.78;
    const maxLifetime = 75;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.age += dt;

      // Expire very old uncollected drops to keep arena clean
      if (drop.age > maxLifetime) {
        this.disposeDrop(drop);
        this.drops.splice(i, 1);
        continue;
      }

      // 1. Initial scatter & bounce physics
      if (drop.bounces < 2 || drop.yHeight > 0.01) {
        drop.group.position.x += drop.vel.x * dt;
        drop.group.position.z += drop.vel.z * dt;
        drop.vel.multiplyScalar(Math.exp(-4.5 * dt));

        drop.vy -= 17.5 * dt;
        drop.yHeight += drop.vy * dt;
        if (drop.yHeight <= 0) {
          drop.yHeight = 0;
          drop.bounces++;
          if (drop.bounces < 2) {
            drop.vy = Math.abs(drop.vy) * 0.42;
          } else {
            drop.vy = 0;
            drop.vel.set(0, 0, 0);
          }
        }
        world.resolveCollision(drop.group.position, 0.35);
      }

      // 2. Magnetic auto-pickup after brief pop-out delay (0.32s) — only for drops that fit in inventory!
      let collected = false;
      if (player.alive && drop.age > 0.32) {
        if (this.canPickUpInternal(drop)) {
          const dx = player.position.x - drop.group.position.x;
          const dz = player.position.z - drop.group.position.z;
          const dist = Math.hypot(dx, dz);

          if (dist <= pickupRadius) {
            if (this.collectDrop(drop, player)) {
              this.disposeDrop(drop);
              this.drops.splice(i, 1);
              collected = true;
            }
          } else if (dist <= magnetRadius || drop.magnetized) {
            drop.magnetized = true;
            const pullSpeed = Math.max(7.5, 16 - dist * 1.8);
            const inv = 1 / Math.max(0.001, dist);
            drop.group.position.x += dx * inv * pullSpeed * dt;
            drop.group.position.z += dz * inv * pullSpeed * dt;
            drop.yHeight = THREE.MathUtils.lerp(drop.yHeight, 0.55, 1 - Math.exp(-8 * dt));
          }
        } else {
          // Leave uncollectable drop cleanly on ground instead of destroying or pulling endlessly
          drop.magnetized = false;
        }
      }

      if (collected) continue;

      // Keep loot drop group cleanly planted on stepped terrain elevation
      drop.group.position.y = world.getTerrainHeight(drop.group.position.x, drop.group.position.z);

      // 3. Subtle ground bobbing, aura pulse, and camera billboarding
      const hoverBob = drop.bounces >= 2 && !drop.magnetized
        ? 0.08 + Math.sin(drop.age * 3.8 + drop.bobPhase) * 0.1
        : 0;
      drop.spriteMesh.position.y = drop.yHeight + hoverBob;

      const camDx = camera.position.x - drop.group.position.x;
      const camDz = camera.position.z - drop.group.position.z;
      drop.spriteMesh.rotation.y = Math.atan2(camDx, camDz);

      const pulse = 1 + Math.sin(drop.age * 4.2 + drop.bobPhase) * 0.12;
      drop.auraMesh.rotation.z = drop.age * 0.9;
      drop.auraMesh.scale.setScalar((drop.beamMesh ? 1.3 : 1.0) * pulse);

      if (drop.beamMesh) {
        drop.beamMesh.rotation.y = drop.age * 1.4;
        (drop.beamMesh.material as THREE.MeshBasicMaterial).opacity =
          0.34 + Math.sin(drop.age * 4.5 + drop.bobPhase) * 0.14;
      }
    }
  }

  private collectDrop(drop: WorldLootDrop, collector: Player): boolean {
    const floatPos = collector.position.clone().add(
      new THREE.Vector3((Math.random() - 0.5) * 0.7, collector.height + 0.35 + Math.random() * 0.35, 0),
    );

    if (drop.payload.kind === 'gold') {
      this.progression.addGold(drop.payload.amount);
      this.onPickup({
        worldPos: floatPos,
        text: `+${drop.payload.amount} Gold`,
        rarity: 'gold',
        isRare: false,
      });
      return true;
    }

    const def = getItemDef(drop.payload.itemId);
    if (!def) return true;
    const added = this.progression.addItem(def.id, drop.payload.quantity);
    if (!added) return false;
    const label =
      def.stackable || drop.payload.quantity > 1
        ? `+${drop.payload.quantity} ${def.name}`
        : `+${def.name}`;
    this.onPickup({
      worldPos: floatPos,
      text: label,
      rarity: def.rarity,
      isRare: def.rarity === 'rare' || def.rarity === 'epic' || def.rarity === 'legend',
      itemId: def.id,
      quantity: drop.payload.quantity,
    });
    return true;
  }

  clearAll(): void {
    for (const drop of this.drops) {
      this.disposeDrop(drop);
    }
    this.drops = [];
  }

  private disposeDrop(drop: WorldLootDrop): void {
    this.group.remove(drop.group);
    drop.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        (obj.material as THREE.Material).dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });
  }
}
