import * as THREE from 'three';
import {
  ZONE_CATALOG,
  zoneCoordsToKey,
  type BoxObstacle,
  type CircleObstacle,
  type WorldManager,
} from '../world/WorldManager';

export interface NavPoint2D {
  x: number;
  z: number;
}

export interface AutoNavHudState {
  active: boolean;
  targetZoneKey: string;
  targetZoneName: string;
  viaZoneName: string | null;
  waypoints: readonly NavPoint2D[];
  activeWaypointIndex: number;
  targetPortalPos: NavPoint2D | null;
}

export interface AutoNavZoneEnteredResult {
  arrived: boolean;
  arrivedZoneName?: string;
  nextHopName?: string;
}

/**
 * Multi-zone Breadth-First Search (BFS) across the connected portal graph in `ZONE_CATALOG`.
 * Returns the shortest ordered list of zone keys to traverse (excluding `fromKey`, ending at `toKey`),
 * or `null` if no path exists.
 */
export function findShortestZoneRoute(fromKey: string, toKey: string): string[] | null {
  if (!ZONE_CATALOG[fromKey] || !ZONE_CATALOG[toKey]) return null;
  if (fromKey === toKey) return [];

  const visited = new Set<string>([fromKey]);
  const parent = new Map<string, string>();
  const queue: string[] = [fromKey];

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const zone = ZONE_CATALOG[curr];
    if (!zone) continue;

    for (const portal of zone.portals) {
      const nextKey = zoneCoordsToKey(portal.targetX, portal.targetY);
      if (!ZONE_CATALOG[nextKey] || visited.has(nextKey)) continue;
      visited.add(nextKey);
      parent.set(nextKey, curr);
      if (nextKey === toKey) {
        const route: string[] = [];
        let node: string | undefined = toKey;
        while (node && node !== fromKey) {
          route.push(node);
          node = parent.get(node);
        }
        route.reverse();
        return route;
      }
      queue.push(nextKey);
    }
  }

  return null;
}

/** Human-readable route summary for the World Map Zone Inspector (e.g. "Direct Portal" or "Via Aetheria Town") */
export function formatZoneRoutePreview(fromKey: string, toKey: string): string | null {
  const route = findShortestZoneRoute(fromKey, toKey);
  if (!route || route.length === 0) return null;
  if (route.length === 1) {
    const portal = ZONE_CATALOG[fromKey]?.portals.find(
      (p) => zoneCoordsToKey(p.targetX, p.targetY) === route[0],
    );
    const dirName = portal
      ? portal.direction.charAt(0).toUpperCase() + portal.direction.slice(1)
      : '';
    return dirName ? `Route: Direct via ${dirName} Gate` : 'Route: Direct Portal';
  }
  const intermediates = route
    .slice(0, -1)
    .map((k) => ZONE_CATALOG[k]?.name ?? k)
    .join(' → ');
  return `Route: Via ${intermediates}`;
}

interface HeapNode {
  idx: number;
  f: number;
}

class MinHeap {
  private readonly items: HeapNode[] = [];

  get size(): number {
    return this.items.length;
  }

  push(node: HeapNode): void {
    this.items.push(node);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): HeapNode | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].f <= this.items[i].f) break;
      const tmp = this.items[p];
      this.items[p] = this.items[i];
      this.items[i] = tmp;
      i = p;
    }
  }

  private sinkDown(i: number): void {
    const n = this.items.length;
    while (true) {
      let best = i;
      const l = i * 2 + 1;
      const r = l + 1;
      if (l < n && this.items[l].f < this.items[best].f) best = l;
      if (r < n && this.items[r].f < this.items[best].f) best = r;
      if (best === i) break;
      const tmp = this.items[i];
      this.items[i] = this.items[best];
      this.items[best] = tmp;
      i = best;
    }
  }
}

const NEIGHBORS_8: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Lightweight 2D Grid A* Pathfinder with 8-directional movement, no corner-cutting,
 * safety padding around circle/box obstacles, and line-of-sight path smoothing.
 */
export function computeNavPath2D(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  arenaHalfSize: number,
  circleObstacles: readonly CircleObstacle[],
  boxObstacles: readonly BoxObstacle[],
  cellSize = 2.0,
  agentPad = 0.9,
): NavPoint2D[] {
  const half = arenaHalfSize;
  const cols = Math.floor((half * 2) / cellSize) + 1;
  const rows = cols;
  const total = cols * rows;

  const toGridX = (wx: number) => Math.max(0, Math.min(cols - 1, Math.round((wx + half) / cellSize)));
  const toGridZ = (wz: number) => Math.max(0, Math.min(rows - 1, Math.round((wz + half) / cellSize)));
  const toWorldX = (gx: number) => -half + gx * cellSize;
  const toWorldZ = (gz: number) => -half + gz * cellSize;
  const toIdx = (gx: number, gz: number) => gz * cols + gx;

  // Build blocked bitset with safety padding around buildings, fountain, NPCs, trees & boulders
  const blocked = new Uint8Array(total);
  const wallLimit = half - 1.3;

  for (let gz = 0; gz < rows; gz++) {
    const wz = toWorldZ(gz);
    for (let gx = 0; gx < cols; gx++) {
      const wx = toWorldX(gx);

      // Keep the immediate portal goal area always reachable
      if (Math.hypot(wx - goalX, wz - goalZ) <= 2.5) continue;

      if (Math.abs(wx) > wallLimit || Math.abs(wz) > wallLimit) {
        blocked[toIdx(gx, gz)] = 1;
        continue;
      }

      let isBlocked = false;
      for (let i = 0; i < boxObstacles.length; i++) {
        const b = boxObstacles[i];
        if (
          wx >= b.minX - agentPad &&
          wx <= b.maxX + agentPad &&
          wz >= b.minZ - agentPad &&
          wz <= b.maxZ + agentPad
        ) {
          isBlocked = true;
          break;
        }
      }
      if (isBlocked) {
        blocked[toIdx(gx, gz)] = 1;
        continue;
      }

      for (let i = 0; i < circleObstacles.length; i++) {
        const c = circleObstacles[i];
        const r = c.radius + agentPad;
        const dx = wx - c.x;
        const dz = wz - c.z;
        if (dx * dx + dz * dz <= r * r) {
          isBlocked = true;
          break;
        }
      }
      if (isBlocked) {
        blocked[toIdx(gx, gz)] = 1;
      }
    }
  }

  // Snap start & goal to nearest walkable cell if currently touching padded wall/collider
  const snapWalkable = (gx0: number, gz0: number): [number, number] => {
    if (!blocked[toIdx(gx0, gz0)]) return [gx0, gz0];
    for (let rad = 1; rad <= 6; rad++) {
      let bestDist = Infinity;
      let best: [number, number] | null = null;
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) !== rad && Math.abs(dz) !== rad) continue;
          const nx = gx0 + dx;
          const nz = gz0 + dz;
          if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
          if (!blocked[toIdx(nx, nz)]) {
            const d = dx * dx + dz * dz;
            if (d < bestDist) {
              bestDist = d;
              best = [nx, nz];
            }
          }
        }
      }
      if (best) return best;
    }
    return [gx0, gz0];
  };

  const [sx, sz] = snapWalkable(toGridX(startX), toGridZ(startZ));
  const [ex, ez] = snapWalkable(toGridX(goalX), toGridZ(goalZ));
  const startIdx = toIdx(sx, sz);
  const goalIdx = toIdx(ex, ez);

  if (startIdx === goalIdx) {
    return [{ x: goalX, z: goalZ }];
  }

  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);

  const heuristic = (gx: number, gz: number): number => {
    const dx = Math.abs(gx - ex);
    const dz = Math.abs(gz - ez);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  gScore[startIdx] = 0;
  const open = new MinHeap();
  open.push({ idx: startIdx, f: heuristic(sx, sz) });

  let found = false;
  while (open.size > 0) {
    const curr = open.pop()!;
    if (closed[curr.idx]) continue;
    if (curr.idx === goalIdx) {
      found = true;
      break;
    }
    closed[curr.idx] = 1;

    const cx = curr.idx % cols;
    const cz = (curr.idx / cols) | 0;
    const currG = gScore[curr.idx];

    for (let k = 0; k < NEIGHBORS_8.length; k++) {
      const [dx, dz, stepCost] = NEIGHBORS_8[k];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const nIdx = toIdx(nx, nz);
      if (closed[nIdx] || blocked[nIdx]) continue;

      // Prevent cutting diagonally across building/obstacle corners
      if (dx !== 0 && dz !== 0) {
        if (blocked[toIdx(cx + dx, cz)] || blocked[toIdx(cx, cz + dz)]) continue;
      }

      const tentativeG = currG + stepCost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = curr.idx;
        gScore[nIdx] = tentativeG;
        open.push({ idx: nIdx, f: tentativeG + heuristic(nx, nz) });
      }
    }
  }

  if (!found) {
    return [{ x: goalX, z: goalZ }];
  }

  // Reconstruct raw grid waypoints
  const raw: NavPoint2D[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const gx = trace % cols;
    const gz = (trace / cols) | 0;
    raw.push({ x: toWorldX(gx), z: toWorldZ(gz) });
    trace = cameFrom[trace];
  }
  raw.reverse();

  // Line-of-sight smoothing (string-pulling) to eliminate grid zigzags while keeping full obstacle clearance
  const hasLineOfSight = (a: NavPoint2D, b: NavPoint2D): boolean => {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(2, Math.ceil(dist / 0.7));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const px = a.x + (b.x - a.x) * t;
      const pz = a.z + (b.z - a.z) * t;
      const gx = toGridX(px);
      const gz = toGridZ(pz);
      if (blocked[toIdx(gx, gz)]) return false;
    }
    return true;
  };

  const fullPts: NavPoint2D[] = [{ x: startX, z: startZ }, ...raw];
  const smoothed: NavPoint2D[] = [];
  let anchor = 0;
  while (anchor < fullPts.length - 1) {
    let farthest = anchor + 1;
    for (let probe = fullPts.length - 1; probe > anchor + 1; probe--) {
      if (hasLineOfSight(fullPts[anchor], fullPts[probe])) {
        farthest = probe;
        break;
      }
    }
    smoothed.push(fullPts[farthest]);
    anchor = farthest;
  }

  // Ensure the final waypoint lands dead-center on the target portal trigger
  const last = smoothed[smoothed.length - 1];
  if (!last || Math.hypot(last.x - goalX, last.z - goalZ) > 0.35) {
    smoothed.push({ x: goalX, z: goalZ });
  } else {
    last.x = goalX;
    last.z = goalZ;
  }

  return smoothed;
}

/**
 * Full MMORPG Multi-Zone Auto-Walk / Auto-Pathing Controller:
 * - Zone-level BFS finds the shortest hop sequence across Aetheria's grid portals.
 * - Per-zone 2D Grid A* navigates smoothly around Town buildings, central fountain, NPCs, rocks & trees.
 * - Seamlessly hands off across portal transitions until the hero arrives at the destination zone.
 */
export class AutoNavigationSystem {
  private active = false;
  private targetZoneKey: string | null = null;
  private routeQueue: string[] = [];
  private waypoints: NavPoint2D[] = [];
  private waypointIndex = 0;
  private targetPortalPos: NavPoint2D | null = null;

  // Progress monitor for automatic re-pathing if bumped/knocked back by monsters
  private stuckCheckTimer = 0;
  private lastProgressX = 0;
  private lastProgressZ = 0;

  private readonly outDir = new THREE.Vector3();

  get isActive(): boolean {
    return this.active;
  }

  get currentTargetZoneKey(): string | null {
    return this.targetZoneKey;
  }

  get remainingRoute(): readonly string[] {
    return this.routeQueue;
  }

  /** Begin auto-walking from the current zone toward `targetZoneKey` via shortest multi-zone BFS route */
  startTravelToZone(
    targetZoneKey: string,
    world: WorldManager,
    playerPos: THREE.Vector3,
  ): { ok: boolean; route: string[]; message: string } {
    const currentKey = world.currentZone.key;
    if (currentKey === targetZoneKey) {
      this.cancel();
      return { ok: false, route: [], message: 'Already in this zone.' };
    }

    const route = findShortestZoneRoute(currentKey, targetZoneKey);
    if (!route || route.length === 0) {
      this.cancel();
      return { ok: false, route: [], message: 'No walkable portal route found.' };
    }

    this.active = true;
    this.targetZoneKey = targetZoneKey;
    this.routeQueue = [...route];
    this.stuckCheckTimer = 0;
    this.lastProgressX = playerPos.x;
    this.lastProgressZ = playerPos.z;

    const planned = this.planCurrentZoneLeg(world, playerPos);
    if (!planned) {
      this.cancel();
      return { ok: false, route: [], message: 'Target portal unavailable in this zone.' };
    }

    const destName = ZONE_CATALOG[targetZoneKey]?.name ?? targetZoneKey;
    return {
      ok: true,
      route: [...route],
      message: `Auto-walking to ${destName}...`,
    };
  }

  /** Called right after a portal transition completes to either finish arrival or plan the next zone hop */
  onZoneEntered(
    enteredZoneKey: string,
    world: WorldManager,
    playerPos: THREE.Vector3,
  ): AutoNavZoneEnteredResult {
    if (!this.active || !this.targetZoneKey) {
      return { arrived: false };
    }

    // Reached final destination zone!
    if (enteredZoneKey === this.targetZoneKey) {
      const arrivedZoneName = ZONE_CATALOG[enteredZoneKey]?.name ?? enteredZoneKey;
      this.cancel();
      return { arrived: true, arrivedZoneName };
    }

    // Advance routeQueue (or recompute BFS from the newly entered zone if off-route)
    if (this.routeQueue[0] === enteredZoneKey) {
      this.routeQueue.shift();
    } else {
      const freshRoute = findShortestZoneRoute(enteredZoneKey, this.targetZoneKey);
      if (!freshRoute || freshRoute.length === 0) {
        this.cancel();
        return { arrived: false };
      }
      this.routeQueue = freshRoute;
    }

    if (this.routeQueue.length === 0) {
      const arrivedZoneName = ZONE_CATALOG[enteredZoneKey]?.name ?? enteredZoneKey;
      this.cancel();
      return { arrived: true, arrivedZoneName };
    }

    this.stuckCheckTimer = 0;
    this.lastProgressX = playerPos.x;
    this.lastProgressZ = playerPos.z;
    const ok = this.planCurrentZoneLeg(world, playerPos);
    if (!ok) {
      this.cancel();
      return { arrived: false };
    }

    const nextKey = this.routeQueue[0];
    return {
      arrived: false,
      nextHopName: ZONE_CATALOG[nextKey]?.name ?? nextKey,
    };
  }

  /** Immediately cancel auto-walk and clear active route */
  cancel(): boolean {
    const wasActive = this.active;
    this.active = false;
    this.targetZoneKey = null;
    this.routeQueue = [];
    this.waypoints = [];
    this.waypointIndex = 0;
    this.targetPortalPos = null;
    this.stuckCheckTimer = 0;
    return wasActive;
  }

  /** Computes the normalized horizontal walking direction along the A* path for the current frame */
  getMoveDirection(dt: number, playerPos: THREE.Vector3, world: WorldManager): THREE.Vector3 | null {
    if (!this.active || !this.targetPortalPos) return null;

    if (this.waypoints.length === 0) {
      if (!this.planCurrentZoneLeg(world, playerPos)) {
        this.cancel();
        return null;
      }
    }

    // Advance past any reached intermediate waypoints
    while (this.waypointIndex < this.waypoints.length - 1) {
      const wp = this.waypoints[this.waypointIndex];
      if (Math.hypot(wp.x - playerPos.x, wp.z - playerPos.z) <= 1.35) {
        this.waypointIndex++;
      } else {
        break;
      }
    }

    // Automatic stuck-recovery re-path if player was knocked back or snagged
    this.stuckCheckTimer += dt;
    if (this.stuckCheckTimer >= 0.9) {
      const moved = Math.hypot(playerPos.x - this.lastProgressX, playerPos.z - this.lastProgressZ);
      this.lastProgressX = playerPos.x;
      this.lastProgressZ = playerPos.z;
      this.stuckCheckTimer = 0;
      if (moved < 0.55) {
        this.planCurrentZoneLeg(world, playerPos);
      }
    }

    const activeWp = this.waypoints[this.waypointIndex] ?? this.targetPortalPos;
    const dx = activeWp.x - playerPos.x;
    const dz = activeWp.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) return null;

    return this.outDir.set(dx / dist, 0, dz / dist);
  }

  getHudState(): AutoNavHudState | null {
    if (!this.active || !this.targetZoneKey) return null;
    const targetZoneName = ZONE_CATALOG[this.targetZoneKey]?.name ?? this.targetZoneKey;
    const nextHopKey = this.routeQueue[0];
    const viaZoneName =
      nextHopKey && nextHopKey !== this.targetZoneKey
        ? (ZONE_CATALOG[nextHopKey]?.name ?? nextHopKey)
        : null;

    return {
      active: true,
      targetZoneKey: this.targetZoneKey,
      targetZoneName,
      viaZoneName,
      waypoints: this.waypoints,
      activeWaypointIndex: this.waypointIndex,
      targetPortalPos: this.targetPortalPos,
    };
  }

  private planCurrentZoneLeg(world: WorldManager, playerPos: THREE.Vector3): boolean {
    const nextKey = this.routeQueue[0];
    if (!nextKey) return false;

    const portal = world.portals.find((p) => p.targetZoneKey === nextKey);
    if (!portal) return false;

    this.targetPortalPos = { x: portal.position.x, z: portal.position.z };
    this.waypoints = computeNavPath2D(
      playerPos.x,
      playerPos.z,
      portal.position.x,
      portal.position.z,
      world.arenaHalfSize,
      world.obstacles,
      world.boxObstacles,
    );
    this.waypointIndex = 0;
    return true;
  }
}
