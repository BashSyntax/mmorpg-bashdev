import * as THREE from 'three';
import { pixelTextureFactory } from './PixelTextureFactory';
import type { BoxObstacle } from './WorldManager';

export interface ActiveLadder {
  id: string;
  label: string;
  /** World X center of the ladder */
  x: number;
  /** World Z of the ladder rungs mounted on the cliff face */
  wallZ: number;
  /** Safe landing point at the bottom of the ladder */
  bottomPos: THREE.Vector3;
  /** Safe landing point at the top of the ladder */
  topPos: THREE.Vector3;
  /** Interaction trigger radius around bottomPos and topPos */
  interactRadius: number;
}

export interface NearbyLadderInfo {
  ladder: ActiveLadder;
  direction: 'up' | 'down';
  promptText: string;
}

// ============================================================================
// EMERALD MEADOW (0, -1) DETERMINISTIC HEIGHTMAP
// Tiers:
//   - Tier 1 (Lower Meadow & Riverbed): y = 0.0m  (z > -2)
//   - Tier 2 (Mid-Terrace Hunting Grounds): y = 1.5m  (x > -32, -28 < z <= -2)
//   - Tier 3 (High Cliff Overlook / North Plateau): y = 3.0m  (z <= -28 OR (x <= -32 && z <= -2))
// ============================================================================

const LOWER_STAIRS_CENTRAL = { minX: -4.8, maxX: 4.8, startZ: 2.0, endZ: -6.0 };
const LOWER_STAIRS_EAST = { minX: 33.7, maxX: 42.3, startZ: 2.0, endZ: -6.0 };
const UPPER_STAIRS_NORTH = { minX: -1.3, maxX: 9.3, startZ: -24.0, endZ: -32.0 };
const BRIDGE_RECT = { minX: -4.8, maxX: 4.8, minZ: 11.0, maxZ: 19.0 };

/**
 * Deterministic walkable terrain height `y` (in meters) at any `(x, z)` in Emerald Meadow (0, -1).
 * Returns exact stepped plateau elevations (`0m`, `1.5m`, `3.0m`), smooth linear ramp heights
 * on stone staircases, and the arched deck height on the wooden bridge.
 */
export function getEmeraldMeadowTerrainHeight(x: number, z: number): number {
  // 1. Wooden Bridge over the Lower River (x in [-4.8, 4.8], z in [11, 19])
  if (
    x >= BRIDGE_RECT.minX &&
    x <= BRIDGE_RECT.maxX &&
    z >= BRIDGE_RECT.minZ &&
    z <= BRIDGE_RECT.maxZ
  ) {
    const t = (z - BRIDGE_RECT.minZ) / (BRIDGE_RECT.maxZ - BRIDGE_RECT.minZ);
    return Math.sin(t * Math.PI) * 0.34 + 0.06;
  }

  // 2. Lower -> Mid Central Stone Stairs (0.0m -> 1.5m)
  if (
    x >= LOWER_STAIRS_CENTRAL.minX &&
    x <= LOWER_STAIRS_CENTRAL.maxX &&
    z <= LOWER_STAIRS_CENTRAL.startZ &&
    z >= LOWER_STAIRS_CENTRAL.endZ
  ) {
    const t = THREE.MathUtils.clamp(
      (LOWER_STAIRS_CENTRAL.startZ - z) /
        (LOWER_STAIRS_CENTRAL.startZ - LOWER_STAIRS_CENTRAL.endZ),
      0,
      1,
    );
    return 1.5 * t;
  }

  // 3. Lower -> Mid East Stone Stairs (0.0m -> 1.5m)
  if (
    x >= LOWER_STAIRS_EAST.minX &&
    x <= LOWER_STAIRS_EAST.maxX &&
    z <= LOWER_STAIRS_EAST.startZ &&
    z >= LOWER_STAIRS_EAST.endZ
  ) {
    const t = THREE.MathUtils.clamp(
      (LOWER_STAIRS_EAST.startZ - z) / (LOWER_STAIRS_EAST.startZ - LOWER_STAIRS_EAST.endZ),
      0,
      1,
    );
    return 1.5 * t;
  }

  // 4. Mid -> High North Stone Stairs (1.5m -> 3.0m)
  if (
    x >= UPPER_STAIRS_NORTH.minX &&
    x <= UPPER_STAIRS_NORTH.maxX &&
    z <= UPPER_STAIRS_NORTH.startZ &&
    z >= UPPER_STAIRS_NORTH.endZ
  ) {
    const t = THREE.MathUtils.clamp(
      (UPPER_STAIRS_NORTH.startZ - z) / (UPPER_STAIRS_NORTH.startZ - UPPER_STAIRS_NORTH.endZ),
      0,
      1,
    );
    return 1.5 + 1.5 * t;
  }

  // 5. Tier 3: High Cliff Overlook (West Spur & North Plateau, y = 3.0m)
  if (z <= -28.0) return 3.0;
  if (x <= -32.0 && z <= -2.0) return 3.0;

  // 6. Tier 2: Mid-Terrace Hunting Grounds (y = 1.5m)
  if (z <= -2.0) return 1.5;

  // 7. Tier 1: Lower Meadow (y = 0.0m)
  return 0.0;
}

/**
 * Visual mesh displacement height for the splatmapped terrain mesh.
 * Matches `getEmeraldMeadowTerrainHeight` everywhere walkable, plus carves a subtle
 * riverbed depression underneath the flowing river & pond so the semi-transparent water has depth.
 */
export function getEmeraldMeadowMeshHeight(x: number, z: number): number {
  // Don't lift the terrain mesh inside the bridge footprint — keep riverbed recessed under bridge!
  if (z >= 11.5 && z <= 18.5 && x >= -23.0) {
    const edge = Math.min(Math.abs(z - 11.5), Math.abs(18.5 - z));
    const depth = THREE.MathUtils.clamp(edge / 1.8, 0, 1);
    return -0.45 * depth;
  }
  // Mid-terrace river trough between the two waterfalls (x in [-24, -16], z in [-28, -2])
  if (x >= -24.0 && x <= -16.0 && z >= -28.0 && z <= -2.0) {
    const edge = Math.min(Math.abs(x + 24.0), Math.abs(-16.0 - x));
    const depth = THREE.MathUtils.clamp(edge / 1.4, 0, 1);
    return 1.5 - 0.34 * depth;
  }
  // Upper plateau river trough feeding the upper waterfall (x in [-24, -16], z in [-68, -28])
  if (x >= -24.0 && x <= -16.0 && z <= -28.0) {
    const edge = Math.min(Math.abs(x + 24.0), Math.abs(-16.0 - x));
    const depth = THREE.MathUtils.clamp(edge / 1.4, 0, 1);
    return 3.0 - 0.32 * depth;
  }
  return getEmeraldMeadowTerrainHeight(x, z);
}

/**
 * Returns true if `(x, z)` lies on a cliff edge, river channel, staircase, or bridge
 * so foliage/trees/boulders stay cleanly on flat open meadow turf.
 */
export function isEmeraldMeadowElevationFeature(x: number, z: number): boolean {
  // River channels (Lower E-W stream, Mid & Upper N-S stream, Pond)
  if (z >= 10.5 && z <= 19.5 && x >= -24.0) return true;
  if (x >= -25.5 && x <= -14.5 && z <= 12.0) return true;
  if (Math.hypot(x + 28, z - 10) < 13.5) return true;

  // Cliff walls (z = -2, z = -28, and x = -32 for z in [-28, -2])
  if (Math.abs(z + 2.0) < 2.6) return true;
  if (Math.abs(z + 28.0) < 2.6) return true;
  if (Math.abs(x + 32.0) < 2.6 && z <= -1.0 && z >= -30.0) return true;

  // Staircases & Bridge approaches
  if (x >= -6.2 && x <= 6.2 && z >= -8.0 && z <= 4.0) return true;
  if (x >= 32.5 && x <= 43.5 && z >= -8.0 && z <= 4.0) return true;
  if (x >= -2.5 && x <= 10.5 && z >= -34.0 && z <= -22.0) return true;
  if (x >= -6.2 && x <= 6.2 && z >= 9.5 && z <= 20.5) return true;

  return false;
}

function makePixelMat(
  tex: THREE.CanvasTexture,
  roughness = 0.88,
  metalness = 0.04,
  tintHex?: string,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness,
    metalness,
    ...(tintHex ? { color: new THREE.Color(tintHex) } : {}),
  });
}

/**
 * Builds sculpted 3D cliff retaining walls, stepped stone staircases, an arched timber
 * wooden bridge over the river, and 2 climbable wooden ladders for Emerald Meadow (0, -1).
 * Also registers exact solid `boxObstacles` for cliffs & deep river segments so collision
 * and A* pathfinding route cleanly across the bridge and staircases.
 */
export function buildEmeraldMeadowElevationStructures(
  zg: THREE.Group,
  boxObstacles: BoxObstacle[],
  ladders: ActiveLadder[],
): void {
  const ptf = pixelTextureFactory;
  const cliffStoneMat = makePixelMat(ptf.getCarvedStone('dark'), 0.94, 0.03, '#889184');
  const cliffCapMat = makePixelMat(ptf.getCarvedStone('light'), 0.92, 0.02, '#7d9e6b');
  const stairStoneMat = makePixelMat(ptf.getCarvedStone('light'), 0.88, 0.04, '#d8d3c8');
  const stairTrimMat = makePixelMat(ptf.getCarvedStone('dark'), 0.9, 0.04, '#a6a094');
  const oakDeckMat = makePixelMat(ptf.getOakPlank(false), 0.85, 0.03, '#d9b584');
  const oakDarkMat = makePixelMat(ptf.getOakPlank(true), 0.88, 0.03, '#9a7148');

  // Helper: add a sculpted cliff retaining wall segment + solid AABB obstacle
  const addCliffWallSegment = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    baseY: number,
    height: number,
    addObstacle = true,
  ): void => {
    const w = Math.max(0.2, maxX - minX);
    const d = Math.max(0.2, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), cliffStoneMat);
    wall.position.set(cx, baseY + height * 0.5, cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    zg.add(wall);

    // Mossy stone ledge lip along the top edge
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.2, d + 0.18), cliffCapMat);
    cap.position.set(cx, baseY + height - 0.04, cz);
    cap.receiveShadow = true;
    zg.add(cap);

    if (addObstacle) {
      boxObstacles.push({ minX, maxX, minZ, maxZ });
    }
  };

  // ============================================================================
  // 1. SCULPTED CLIFF WALLS & SOLID A* OBSTACLES
  // ============================================================================

  // A) West High Overlook Front Cliff (y = 0m -> 3.0m along z = -2, x in [-70, -32])
  //    (Ladder 1 mounts on this cliff at x = -42!)
  addCliffWallSegment(-70, -32, -3.2, -1.6, 0.0, 3.0, true);

  // B) West High Overlook East Side Cliff (y = 1.5m -> 3.0m along x = -32, z in [-28, -2])
  addCliffWallSegment(-33.2, -31.6, -28.0, -2.0, 1.4, 1.65, true);

  // C) Lower -> Mid Cliff Wall (y = 0m -> 1.5m along z = -2):
  //    Leaves open ramps for Central Stairs [-4.8, 4.8] and East Stairs [33.7, 42.3],
  //    and leaves the Waterfall chute [-23.5, -16.5] recessed for the water curtain.
  addCliffWallSegment(-32.0, -23.5, -3.1, -1.6, 0.0, 1.5, true);
  // Waterfall gap obstacle (blocks walking through the waterfall)
  boxObstacles.push({ minX: -24.0, maxX: -16.0, minZ: -3.2, maxZ: -1.4 });
  addCliffWallSegment(-16.5, -5.0, -3.1, -1.6, 0.0, 1.5, true);
  addCliffWallSegment(5.0, 33.5, -3.1, -1.6, 0.0, 1.5, true);
  addCliffWallSegment(42.5, 70.0, -3.1, -1.6, 0.0, 1.5, true);

  // D) Mid -> High Cliff Wall (y = 1.5m -> 3.0m along z = -28):
  //    Leaves open ramp for North Stairs [-1.3, 9.3] and Waterfall chute [-23.5, -16.5].
  //    (Ladder 2 mounts on this cliff at x = +24!)
  addCliffWallSegment(-32.0, -23.5, -29.1, -27.6, 1.4, 1.6, true);
  boxObstacles.push({ minX: -24.0, maxX: -16.0, minZ: -29.2, maxZ: -27.4 });
  addCliffWallSegment(-16.5, -1.5, -29.1, -27.6, 1.4, 1.6, true);
  addCliffWallSegment(9.5, 70.0, -29.1, -27.6, 1.4, 1.6, true);

  // E) Deep River Channel Obstacles (non-walkable except across the Wooden Bridge [-4.8, 4.8]!)
  //    - Lower River west of bridge: x in [-22, -5.1], z in [12.3, 17.7]
  //    - Lower River east of bridge: x in [+5.1, +70], z in [12.3, 17.7]
  //    - Mid-Terrace & Upper Plateau River feed: x in [-23.5, -16.5], z in [-68, -2]
  boxObstacles.push({ minX: -22.5, maxX: -5.1, minZ: 12.3, maxZ: 17.7 });
  boxObstacles.push({ minX: 5.1, maxX: 70.0, minZ: 12.3, maxZ: 17.7 });
  boxObstacles.push({ minX: -23.6, maxX: -16.4, minZ: -68.0, maxZ: -1.8 });

  // ============================================================================
  // 2. STEPPED STONE STAIRCASES (PRIMARY A* & WALKABLE RAMPS)
  // ============================================================================
  const buildStoneStairs = (
    minX: number,
    maxX: number,
    startZ: number,
    endZ: number,
    yStart: number,
    yEnd: number,
    steps = 10,
  ): void => {
    const width = maxX - minX;
    const cx = (minX + maxX) * 0.5;
    const totalLen = startZ - endZ;
    const stepDepth = totalLen / steps;
    const rise = yEnd - yStart;

    for (let i = 0; i < steps; i++) {
      const frac = (i + 1) / steps;
      const stepTopY = yStart + rise * frac;
      const stepH = stepTopY - yStart + 0.14;
      const sz = startZ - (i + 0.5) * stepDepth;

      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.5, stepH, stepDepth + 0.08),
        stairStoneMat,
      );
      tread.position.set(cx, yStart + stepH * 0.5 - 0.07, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      zg.add(tread);
    }

    // Low carved stone side balustrades flanking each staircase
    const railLen = Math.hypot(totalLen, rise);
    const slopeAngle = Math.atan2(rise, totalLen);
    const midZ = (startZ + endZ) * 0.5;
    const midY = (yStart + yEnd) * 0.5 + 0.36;
    for (const side of [-1, 1]) {
      const rx = cx + side * (width * 0.5 - 0.18);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, railLen + 0.4), stairTrimMat);
      rail.position.set(rx, midY, midZ);
      rail.rotation.x = slopeAngle;
      rail.castShadow = true;
      rail.receiveShadow = true;
      zg.add(rail);

      // End stone pillars
      const botPost = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.62), stairTrimMat);
      botPost.position.set(rx, yStart + 0.46, startZ + 0.15);
      botPost.castShadow = true;
      botPost.receiveShadow = true;
      zg.add(botPost);

      const topPost = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.62), stairTrimMat);
      topPost.position.set(rx, yEnd + 0.46, endZ - 0.15);
      topPost.castShadow = true;
      topPost.receiveShadow = true;
      zg.add(topPost);
    }
  };

  buildStoneStairs(
    LOWER_STAIRS_CENTRAL.minX,
    LOWER_STAIRS_CENTRAL.maxX,
    LOWER_STAIRS_CENTRAL.startZ,
    LOWER_STAIRS_CENTRAL.endZ,
    0.0,
    1.5,
    10,
  );
  buildStoneStairs(
    LOWER_STAIRS_EAST.minX,
    LOWER_STAIRS_EAST.maxX,
    LOWER_STAIRS_EAST.startZ,
    LOWER_STAIRS_EAST.endZ,
    0.0,
    1.5,
    10,
  );
  buildStoneStairs(
    UPPER_STAIRS_NORTH.minX,
    UPPER_STAIRS_NORTH.maxX,
    UPPER_STAIRS_NORTH.startZ,
    UPPER_STAIRS_NORTH.endZ,
    1.5,
    3.0,
    10,
  );

  // ============================================================================
  // 3. ARCHED WOODEN BRIDGE OVER LOWER RIVER (x in [-4.8, 4.8], z in [11, 19])
  // ============================================================================
  const bridgeWidth = BRIDGE_RECT.maxX - BRIDGE_RECT.minX;
  const bridgeLen = BRIDGE_RECT.maxZ - BRIDGE_RECT.minZ;
  const bridgeCx = (BRIDGE_RECT.minX + BRIDGE_RECT.maxX) * 0.5;
  const plankCount = 14;
  const plankDepth = bridgeLen / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const t = (i + 0.5) / plankCount;
    const pz = BRIDGE_RECT.minZ + t * bridgeLen;
    const py = Math.sin(t * Math.PI) * 0.34 + 0.04;
    const slope = Math.cos(t * Math.PI) * 0.34 * (Math.PI / bridgeLen);

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeWidth - 0.25, 0.16, plankDepth * 0.92),
      oakDeckMat,
    );
    plank.position.set(bridgeCx, py - 0.04, pz);
    plank.rotation.x = -Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    zg.add(plank);
  }

  // Timber bridge support posts & side handrails
  for (const side of [-1, 1]) {
    const rx = bridgeCx + side * (bridgeWidth * 0.5 - 0.18);
    const postTs = [0.02, 0.34, 0.66, 0.98];
    const postPositions: THREE.Vector3[] = [];
    for (const t of postTs) {
      const pz = BRIDGE_RECT.minZ + t * bridgeLen;
      const py = Math.sin(t * Math.PI) * 0.34 + 0.04;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.55, 0.28), oakDarkMat);
      post.position.set(rx, py + 0.35, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      zg.add(post);
      postPositions.push(new THREE.Vector3(rx, py + 0.92, pz));
    }

    // Connect handrail segments between consecutive posts
    for (let i = 0; i < postPositions.length - 1; i++) {
      const a = postPositions[i];
      const b = postPositions[i + 1];
      const segLen = a.distanceTo(b);
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const pitch = Math.atan2(b.y - a.y, b.z - a.z);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, segLen + 0.1), oakDarkMat);
      topRail.position.copy(mid);
      topRail.rotation.x = -pitch;
      topRail.castShadow = true;
      zg.add(topRail);

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, segLen + 0.08), oakDeckMat);
      midRail.position.set(mid.x, mid.y - 0.36, mid.z);
      midRail.rotation.x = -pitch;
      zg.add(midRail);
    }
  }

  // ============================================================================
  // 4. CLIMBABLE WOODEN LADDERS (QUICK SHORTCUTS BETWEEN ELEVATION TIERS)
  // ============================================================================
  const addWoodenLadder = (
    id: string,
    label: string,
    x: number,
    wallZ: number,
    bottomY: number,
    topY: number,
  ): void => {
    const height = topY - bottomY + 0.45;
    const ladderWidth = 1.25;
    const railH = height;

    // Two vertical oak side rails mounted flush against the cliff face
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, railH, 0.14), oakDarkMat);
      rail.position.set(x + side * (ladderWidth * 0.5), bottomY + railH * 0.5, wallZ + 0.14);
      rail.castShadow = true;
      rail.receiveShadow = true;
      zg.add(rail);
    }

    // Horizontal timber rungs spaced every ~0.42m
    const rungCount = Math.max(4, Math.round(height / 0.42));
    for (let i = 0; i < rungCount; i++) {
      const ry = bottomY + 0.28 + i * ((height - 0.42) / Math.max(1, rungCount - 1));
      const rung = new THREE.Mesh(
        new THREE.BoxGeometry(ladderWidth - 0.08, 0.09, 0.1),
        oakDeckMat,
      );
      rung.position.set(x, ry, wallZ + 0.15);
      rung.castShadow = true;
      zg.add(rung);
    }

    // Subtle warm ground-marker rings at base and top so players immediately spot the shortcut
    const markerMat = new THREE.MeshBasicMaterial({
      color: '#ffe082',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const botRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.88, 20), markerMat);
    botRing.rotation.x = -Math.PI / 2;
    botRing.position.set(x, bottomY + 0.06, wallZ + 1.35);
    zg.add(botRing);

    const topRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.88, 20), markerMat);
    topRing.rotation.x = -Math.PI / 2;
    topRing.position.set(x, topY + 0.06, wallZ - 2.25);
    zg.add(topRing);

    ladders.push({
      id,
      label,
      x,
      wallZ,
      bottomPos: new THREE.Vector3(x, bottomY, wallZ + 1.55),
      topPos: new THREE.Vector3(x, topY, wallZ - 2.35),
      interactRadius: 2.8,
    });
  };

  // Ladder 1: Direct 0.0m Lower Meadow -> 3.0m West High Cliff Overlook shortcut!
  addWoodenLadder('meadow-ladder-west', 'West Cliff Ladder', -42.0, -1.6, 0.0, 3.0);

  // Ladder 2: Quick 1.5m Mid-Terrace -> 3.0m High Plateau East shortcut!
  addWoodenLadder('meadow-ladder-east', 'Plateau Cliff Ladder', 24.0, -27.6, 1.5, 3.0);
}
