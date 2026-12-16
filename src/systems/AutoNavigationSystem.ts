import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { TOWN_NPC_POSITIONS } from '../entities/NPC';
import type { Player } from '../entities/Player';
import {
  ZONE_CATALOG,
  zoneCoordsToKey,
  type BoxObstacle,
  type CircleObstacle,
  type WorldManager,
} from '../world/WorldManager';
import { MONSTER_ARCHETYPES } from './EnemyRegistry';
import {
  QUEST_CATALOG,
  type QuestDefinition,
  type QuestNpcRole,
  type QuestObjectiveKind,
  type QuestRuntimeState,
  type QuestSystem,
} from './QuestSystem';
import { getSkillDef } from './SkillsSystem';
import { ZONE_ROSTERS } from './SpawnerSystem';
import type { LootSystem, WorldLootDropInfo } from './LootSystem';
import type { AutoSettingsConfig } from './AutoSettings';

export interface NavPoint2D {
  x: number;
  z: number;
}

export type AutoNavMode = 'zone' | 'npc' | 'hunt';

export interface AutoNavHudState {
  active: boolean;
  mode: AutoNavMode;
  icon: '🧭' | '⚔️';
  label: string;
  viaZoneName: string | null;
  targetZoneKey: string;
  targetZoneName: string;
  waypoints: readonly NavPoint2D[];
  activeWaypointIndex: number;
  /** World point to highlight on the Top-Right Minimap (active portal, NPC, or target monster) */
  targetPoint: NavPoint2D | null;
}

export interface AutoNavZoneEnteredResult {
  arrived: boolean;
  arrivedZoneName?: string;
  nextHopName?: string;
  enteredHuntZone?: boolean;
}

export interface AutoNavStepResult {
  moveDir: THREE.Vector3 | null;
  aimDir?: THREE.Vector3 | null;
  triggerBasicAttack?: boolean;
  triggerSkillSlot?: 0 | 1 | 2 | null;
  arrivedNpcRole?: QuestNpcRole;
  arrivedQuestId?: string | null;
  toastMessage?: string;
  objectiveCompleted?: {
    questId: string;
    questTitle: string;
    turnInNpcName: string;
  };
}

export interface ResolvedQuestGoal {
  mode: AutoNavMode;
  questId: string;
  questTitle: string;
  targetZoneKey: string;
  npcRole?: QuestNpcRole;
  npcName?: string;
  objectiveId?: string;
  objectiveKind?: QuestObjectiveKind;
  objectiveLabel?: string;
  targetCount?: number;
  requireBoss?: boolean;
  turnInNpcName: string;
  buttonLabel: string;
}

const NPC_DISPLAY_NAMES: Record<QuestNpcRole, string> = {
  quest: 'Elder Kael',
  merchant: 'Merchant Elara',
  blacksmith: 'Blacksmith Doran',
};

/** Front-courtyard interaction point for each Aetheria Town NPC */
export function getTownNpcApproachPoint(role: QuestNpcRole): NavPoint2D {
  const pos = TOWN_NPC_POSITIONS[role];
  if (role === 'quest') {
    // Elder Kael stands at (0, 24) facing north toward the Alun-Alun
    return { x: pos.x, z: pos.z - 1.6 };
  }
  // Elara (-26, -18) & Doran (+26, -18) face south toward the open walkways
  return { x: pos.x, z: pos.z + 1.6 };
}

/**
 * Resolves the exact auto-navigation goal (NPC walk, Zone walk, or Multi-Zone Auto-Hunt)
 * for any quest based on its live runtime status and next incomplete objective.
 */
export function resolveQuestAutoGoal(
  def: QuestDefinition,
  state: QuestRuntimeState,
): ResolvedQuestGoal | null {
  if (state.status === 'locked' || state.status === 'completed' || state.status === 'completed_today') {
    return null;
  }

  // Ready to claim or Available at NPC -> Walk directly to the Quest Giver NPC
  if (state.status === 'ready' || state.status === 'available') {
    const npcName = NPC_DISPLAY_NAMES[def.giverRole] ?? def.giverName;
    return {
      mode: 'npc',
      questId: def.id,
      questTitle: def.title,
      targetZoneKey: '0,0',
      npcRole: def.giverRole,
      npcName,
      turnInNpcName: npcName,
      buttonLabel: `Go to ${npcName}`,
    };
  }

  // Find incomplete objectives in order
  const incomplete = def.objectives.filter((o) => (state.progress[o.id] ?? 0) < o.target);
  if (incomplete.length === 0) {
    const npcName = NPC_DISPLAY_NAMES[def.giverRole] ?? def.giverName;
    return {
      mode: 'npc',
      questId: def.id,
      questTitle: def.title,
      targetZoneKey: '0,0',
      npcRole: def.giverRole,
      npcName,
      turnInNpcName: npcName,
      buttonLabel: `Go to ${npcName}`,
    };
  }

  const primary = incomplete[0];
  const turnInNpcName = NPC_DISPLAY_NAMES[def.giverRole] ?? def.giverName;

  // Case A: Talk to NPC
  if (primary.kind === 'talk_npc') {
    const role = primary.targetNpcRole ?? def.giverRole;
    const npcName = NPC_DISPLAY_NAMES[role];
    return {
      mode: 'npc',
      questId: def.id,
      questTitle: def.title,
      targetZoneKey: '0,0',
      npcRole: role,
      npcName,
      objectiveId: primary.id,
      objectiveKind: 'talk_npc',
      objectiveLabel: primary.label,
      turnInNpcName,
      buttonLabel: `Go to ${npcName}`,
    };
  }

  // Case A2: Enhance Gear -> Walk straight to Blacksmith Doran
  if (primary.kind === 'enhance') {
    return {
      mode: 'npc',
      questId: def.id,
      questTitle: def.title,
      targetZoneKey: '0,0',
      npcRole: 'blacksmith',
      npcName: NPC_DISPLAY_NAMES.blacksmith,
      objectiveId: primary.id,
      objectiveKind: 'enhance',
      objectiveLabel: primary.label,
      turnInNpcName,
      buttonLabel: `Go to ${NPC_DISPLAY_NAMES.blacksmith}`,
    };
  }

  // Case B: Visit Zone followed immediately by Kill/Collect in that same zone -> Auto-Hunt seamlessly!
  if (primary.kind === 'visit_zone') {
    const visitZone = primary.targetZoneKey ?? primary.mapZoneKey;
    const followUpHunt = incomplete.find(
      (o) => (o.kind === 'kill' || o.kind === 'collect') && (o.targetZoneKey ?? o.mapZoneKey) === visitZone,
    );
    if (followUpHunt) {
      return {
        mode: 'hunt',
        questId: def.id,
        questTitle: def.title,
        targetZoneKey: visitZone,
        objectiveId: followUpHunt.id,
        objectiveKind: followUpHunt.kind as 'kill' | 'collect',
        objectiveLabel: followUpHunt.label,
        targetCount: followUpHunt.target,
        requireBoss: Boolean(followUpHunt.requireBoss),
        turnInNpcName,
        buttonLabel: 'Auto-Hunt',
      };
    }

    const zName = ZONE_CATALOG[visitZone]?.name ?? visitZone;
    return {
      mode: 'zone',
      questId: def.id,
      questTitle: def.title,
      targetZoneKey: visitZone,
      objectiveId: primary.id,
      objectiveKind: 'visit_zone',
      objectiveLabel: primary.label,
      turnInNpcName,
      buttonLabel: `Travel to ${zName}`,
    };
  }

  // Case B2: Direct Kill or Collect objective
  const huntZone = primary.targetZoneKey ?? primary.mapZoneKey ?? '0,-1';
  return {
    mode: 'hunt',
    questId: def.id,
    questTitle: def.title,
    targetZoneKey: huntZone,
    objectiveId: primary.id,
    objectiveKind: primary.kind,
    objectiveLabel: primary.label,
    targetCount: primary.target,
    requireBoss: Boolean(primary.requireBoss),
    turnInNpcName,
    buttonLabel: 'Auto-Hunt',
  };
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

/** Human-readable route summary for the World Map Zone Inspector */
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

  const blocked = new Uint8Array(total);
  const wallLimit = half - 1.3;

  for (let gz = 0; gz < rows; gz++) {
    const wz = toWorldZ(gz);
    for (let gx = 0; gx < cols; gx++) {
      const wx = toWorldX(gx);

      // Keep the immediate goal approach area reachable
      if (Math.hypot(wx - goalX, wz - goalZ) <= 2.3) continue;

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

  const raw: NavPoint2D[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const gx = trace % cols;
    const gz = (trace / cols) | 0;
    raw.push({ x: toWorldX(gx), z: toWorldZ(gz) });
    trace = cameFrom[trace];
  }
  raw.reverse();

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

  const last = smoothed[smoothed.length - 1];
  if (!last || Math.hypot(last.x - goalX, last.z - goalZ) > 0.35) {
    smoothed.push({ x: goalX, z: goalZ });
  } else {
    last.x = goalX;
    last.z = goalZ;
  }

  return smoothed;
}

export const AUTO_LOOT_SCAN_RADIUS = 14.5;
export const AUTO_LOOT_POST_KILL_DELAY = 0.22;
export const AUTO_LOOT_DROP_TIMEOUT = 3.0;
const AUTO_LOOT_FULL_BAG_TOAST_COOLDOWN = 8.0;

export interface PostKillLootStepResult {
  active: boolean;
  moveDir: THREE.Vector3 | null;
  toastMessage?: string;
}

/**
 * Shared Post-Kill `LOOTING` Sub-State Controller for both `AutoCombatSystem` (`AUTO`)
 * and `AutoNavigationSystem` (`AUTO_HUNT`):
 * - Scans a generous radius (`14.5` units) around both the player and killed monster.
 * - Handles brief drop-spawn bounce delay (`~220ms`) so newly spawned loot is never missed.
 * - Collects closest pickable drops first using A* obstacle-avoiding pathfinding.
 * - Full-inventory safeguard: always picks up Gold & existing stackables, skips full-bag
 *   equipment drops cleanly, and emits a throttled `"Inventory Full — Skipping Equipment Drops"` toast.
 * - Per-drop 3s timeout guard skips any unreachable/wedged drop so combat never stalls.
 */
export class PostKillLootController {
  private looting = false;
  private lootAnchor: NavPoint2D | null = null;
  private postKillScanTimer = 0;
  private seenAnyDropSinceKill = false;
  private activeDropId: string | null = null;
  private activeDropElapsed = 0;
  private readonly skippedTimeoutDropIds = new Set<string>();
  private readonly fullBagSkippedDropIds = new Set<string>();
  private fullBagToastCooldown = 0;

  private waypoints: NavPoint2D[] = [];
  private waypointIndex = 0;
  private activeTargetPoint: NavPoint2D | null = null;
  private repathTimer = 0;
  private lastGoalX = Infinity;
  private lastGoalZ = Infinity;
  private stuckCheckTimer = 0;
  private lastProgressX = 0;
  private lastProgressZ = 0;
  private readonly outDir = new THREE.Vector3();

  get isLooting(): boolean {
    return this.looting;
  }

  get currentDropId(): string | null {
    return this.activeDropId;
  }

  get targetPoint(): NavPoint2D | null {
    return this.activeTargetPoint;
  }

  get activeWaypoints(): readonly NavPoint2D[] {
    return this.waypoints;
  }

  get activeWaypointIndex(): number {
    return this.waypointIndex;
  }

  get skippedDropIds(): ReadonlySet<string> {
    return this.skippedTimeoutDropIds;
  }

  get fullBagSkippedIds(): ReadonlySet<string> {
    return this.fullBagSkippedDropIds;
  }

  beginPostKillLoot(killPos: { x: number; z: number }): void {
    this.looting = true;
    this.lootAnchor = { x: killPos.x, z: killPos.z };
    this.postKillScanTimer = Math.max(this.postKillScanTimer, AUTO_LOOT_POST_KILL_DELAY);
    this.seenAnyDropSinceKill = false;
  }

  interrupt(): void {
    this.looting = false;
    this.lootAnchor = null;
    this.postKillScanTimer = 0;
    this.seenAnyDropSinceKill = false;
    this.activeDropId = null;
    this.activeDropElapsed = 0;
    this.clearPath();
  }

  resetAll(): void {
    this.interrupt();
    this.skippedTimeoutDropIds.clear();
    this.fullBagSkippedDropIds.clear();
    this.fullBagToastCooldown = 0;
  }

  step(
    dt: number,
    playerPos: THREE.Vector3,
    world: WorldManager,
    loot: LootSystem | null | undefined,
  ): PostKillLootStepResult {
    if (this.fullBagToastCooldown > 0) {
      this.fullBagToastCooldown = Math.max(0, this.fullBagToastCooldown - dt);
    }

    if (!this.looting || !loot) {
      this.looting = false;
      return { active: false, moveDir: null };
    }

    const nearby = loot.getDropsNearPlayerOrAnchor(
      playerPos,
      this.lootAnchor,
      AUTO_LOOT_SCAN_RADIUS,
    );

    let toastMessage: string | undefined;
    const pickable: WorldLootDropInfo[] = [];

    for (const drop of nearby) {
      if (this.skippedTimeoutDropIds.has(drop.id)) continue;

      if (!drop.canPickUp) {
        this.fullBagSkippedDropIds.add(drop.id);
        if (drop.category === 'equipment' && this.fullBagToastCooldown <= 0) {
          toastMessage = 'Inventory Full — Skipping Equipment Drops';
          this.fullBagToastCooldown = AUTO_LOOT_FULL_BAG_TOAST_COOLDOWN;
        }
        continue;
      }

      this.fullBagSkippedDropIds.delete(drop.id);
      pickable.push(drop);
    }

    if (pickable.length > 0) {
      this.seenAnyDropSinceKill = true;
      this.postKillScanTimer = 0;

      let targetDrop = this.activeDropId
        ? pickable.find((d) => d.id === this.activeDropId) ?? null
        : null;

      if (!targetDrop) {
        // `nearby` is already sorted by closest distance to playerPos
        targetDrop = pickable[0];
        this.activeDropId = targetDrop.id;
        this.activeDropElapsed = 0;
        this.clearPath();
        this.resetStuckMonitor(playerPos);
      }

      this.activeDropElapsed += dt;

      // Per-Drop 3s timeout guard: skip unreachable/wedged drops and move on cleanly
      if (this.activeDropElapsed >= AUTO_LOOT_DROP_TIMEOUT) {
        this.skippedTimeoutDropIds.add(targetDrop.id);
        this.activeDropId = null;
        this.activeDropElapsed = 0;
        this.clearPath();

        const nextDrop = pickable.find((d) => d.id !== targetDrop!.id);
        if (!nextDrop) {
          this.interrupt();
          return { active: false, moveDir: null, toastMessage };
        }
        targetDrop = nextDrop;
        this.activeDropId = targetDrop.id;
        this.resetStuckMonitor(playerPos);
      }

      this.activeTargetPoint = { x: targetDrop.x, z: targetDrop.z };
      const dist = Math.hypot(targetDrop.x - playerPos.x, targetDrop.z - playerPos.z);

      // Standing right on the drop: hold briefly so LootSystem's pop-out bounce & pickup trigger collects it
      if (dist <= 0.55) {
        this.waypoints = [];
        this.waypointIndex = 0;
        return { active: true, moveDir: null, toastMessage };
      }

      const dir = this.stepPathTo(dt, playerPos, targetDrop.x, targetDrop.z, world);
      return { active: true, moveDir: dir, toastMessage };
    }

    // No pickable drops found yet: honor brief post-kill bounce/spawn scan window (~220ms) before exiting
    this.activeDropId = null;
    this.activeDropElapsed = 0;
    this.clearPath();

    if (!this.seenAnyDropSinceKill && this.postKillScanTimer > 0) {
      this.postKillScanTimer = Math.max(0, this.postKillScanTimer - dt);
      return { active: true, moveDir: null, toastMessage };
    }

    this.interrupt();
    return { active: false, moveDir: null, toastMessage };
  }

  private clearPath(): void {
    this.waypoints = [];
    this.waypointIndex = 0;
    this.activeTargetPoint = null;
    this.repathTimer = 0;
    this.lastGoalX = Infinity;
    this.lastGoalZ = Infinity;
    this.stuckCheckTimer = 0;
  }

  private resetStuckMonitor(playerPos: THREE.Vector3): void {
    this.stuckCheckTimer = 0;
    this.lastProgressX = playerPos.x;
    this.lastProgressZ = playerPos.z;
  }

  private stepPathTo(
    dt: number,
    playerPos: THREE.Vector3,
    goalX: number,
    goalZ: number,
    world: WorldManager,
  ): THREE.Vector3 | null {
    this.repathTimer -= dt;
    const goalMoved = Math.hypot(goalX - this.lastGoalX, goalZ - this.lastGoalZ);
    if (this.repathTimer <= 0 || goalMoved > 1.2 || this.waypoints.length === 0) {
      this.repathTimer = 0.35;
      this.lastGoalX = goalX;
      this.lastGoalZ = goalZ;
      this.waypoints = computeNavPath2D(
        playerPos.x,
        playerPos.z,
        goalX,
        goalZ,
        world.arenaHalfSize,
        world.obstacles,
        world.boxObstacles,
      );
      this.waypointIndex = 0;
    }

    while (this.waypointIndex < this.waypoints.length - 1) {
      const wp = this.waypoints[this.waypointIndex];
      if (Math.hypot(wp.x - playerPos.x, wp.z - playerPos.z) <= 1.2) {
        this.waypointIndex++;
      } else {
        break;
      }
    }

    this.stuckCheckTimer += dt;
    if (this.stuckCheckTimer >= 0.75) {
      const moved = Math.hypot(playerPos.x - this.lastProgressX, playerPos.z - this.lastProgressZ);
      this.lastProgressX = playerPos.x;
      this.lastProgressZ = playerPos.z;
      this.stuckCheckTimer = 0;
      if (moved < 0.4) {
        this.waypoints = computeNavPath2D(
          playerPos.x,
          playerPos.z,
          goalX,
          goalZ,
          world.arenaHalfSize,
          world.obstacles,
          world.boxObstacles,
        );
        this.waypointIndex = 0;
      }
    }

    const activeWp = this.waypoints[this.waypointIndex] ?? { x: goalX, z: goalZ };
    const dx = activeWp.x - playerPos.x;
    const dz = activeWp.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.1) return null;

    return this.outDir.set(dx / dist, 0, dz / dist);
  }
}

/**
 * Full MMORPG Multi-Zone Auto-Walk & Auto-Quest Controller:
 * - Zone-level BFS routes through intermediate maps and portals.
 * - Per-zone 2D Grid A* navigates smoothly around Town buildings, fountain, NPCs, rocks & trees.
 * - Case A (`npc`): Walks to target NPC across zones and auto-triggers NPC interaction on arrival.
 * - Case B (`hunt`): Walks to target monster zone and engages class-aware Auto-Hunt (Basic Attack + Active Skills + Support Heal) until objective completes.
 * - Case C (`zone`): Walks to target zone and stops on safe arrival.
 */
export class AutoNavigationSystem {
  private active = false;
  private mode: AutoNavMode = 'zone';
  private targetZoneKey: string | null = null;
  private routeQueue: string[] = [];
  private waypoints: NavPoint2D[] = [];
  private waypointIndex = 0;
  private activeTargetPoint: NavPoint2D | null = null;

  // Quest-specific goal state
  private activeQuestId: string | null = null;
  private activeQuestTitle = '';
  private activeObjectiveId: string | null = null;
  private activeObjectiveKind: QuestObjectiveKind | null = null;
  private activeObjectiveLabel = '';
  private activeObjectiveTarget = 1;
  private activeObjectiveProgress = 0;
  private huntRequireBoss = false;
  private huntTargetName = 'Monsters';
  private targetNpcRole: QuestNpcRole | null = null;
  private targetNpcName: string | null = null;
  private turnInNpcName = 'Elder Kael';
  private inHuntEngagement = false;

  // Stuck-recovery & hunt re-path throttle
  private stuckCheckTimer = 0;
  private lastProgressX = 0;
  private lastProgressZ = 0;
  private huntRepathTimer = 0;
  private lastHuntGoalX = Infinity;
  private lastHuntGoalZ = Infinity;

  private readonly lootCtrl = new PostKillLootController();

  private readonly outDir = new THREE.Vector3();
  private readonly outAim = new THREE.Vector3();

  get isActive(): boolean {
    return this.active;
  }

  get isLooting(): boolean {
    return this.active && this.mode === 'hunt' && this.lootCtrl.isLooting;
  }

  get activeMode(): AutoNavMode {
    return this.mode;
  }

  get isAutoHunting(): boolean {
    return this.active && this.mode === 'hunt' && this.inHuntEngagement;
  }

  get currentTargetZoneKey(): string | null {
    return this.targetZoneKey;
  }

  get remainingRoute(): readonly string[] {
    return this.routeQueue;
  }

  /** Begin pure zone-to-zone auto-walk (World Map or `visit_zone` quest) */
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

    this.cancel();
    this.active = true;
    this.mode = 'zone';
    this.targetZoneKey = targetZoneKey;
    this.routeQueue = [...route];
    this.resetStuckMonitor(playerPos);

    if (!this.planPortalLeg(world, playerPos)) {
      this.cancel();
      return { ok: false, route: [], message: 'Target portal unavailable in this zone.' };
    }

    const destName = ZONE_CATALOG[targetZoneKey]?.name ?? targetZoneKey;
    return { ok: true, route: [...route], message: `Auto-walking to ${destName}...` };
  }

  /** Walk directly to a specific Town NPC (cross-zone if needed) and auto-interact on arrival */
  startWalkToNpc(
    role: QuestNpcRole,
    world: WorldManager,
    playerPos: THREE.Vector3,
  ): { ok: boolean; immediateInteract?: boolean; message: string } {
    const npcName = NPC_DISPLAY_NAMES[role];
    const npcPos = TOWN_NPC_POSITIONS[role];

    if (world.currentZone.key === '0,0' && Math.hypot(playerPos.x - npcPos.x, playerPos.z - npcPos.z) <= 3.1) {
      this.cancel();
      return { ok: true, immediateInteract: true, message: `Talking to ${npcName}` };
    }

    this.cancel();
    this.active = true;
    this.mode = 'npc';
    this.targetZoneKey = '0,0';
    this.targetNpcRole = role;
    this.targetNpcName = npcName;
    this.resetStuckMonitor(playerPos);

    if (world.currentZone.key === '0,0') {
      this.routeQueue = [];
      this.planNpcApproach(role, world, playerPos);
    } else {
      const route = findShortestZoneRoute(world.currentZone.key, '0,0');
      if (!route || route.length === 0) {
        this.cancel();
        return { ok: false, message: 'No route back to Aetheria Town.' };
      }
      this.routeQueue = [...route];
      if (!this.planPortalLeg(world, playerPos)) {
        this.cancel();
        return { ok: false, message: 'Target portal unavailable.' };
      }
    }

    return { ok: true, message: `Walking to ${npcName}...` };
  }

  /**
   * Unified One-Tap Quest Auto-Navigation:
   * Inspects the quest's active objective (or Ready-to-Claim state) and launches
   * NPC Auto-Walk + Auto-Interact, Multi-Zone Auto-Hunt, or Zone Travel automatically!
   */
  startQuestAutoNav(
    questId: string,
    quests: QuestSystem,
    world: WorldManager,
    playerPos: THREE.Vector3,
  ): { ok: boolean; immediateInteractRole?: QuestNpcRole; message: string } {
    const def = QUEST_CATALOG.find((q) => q.id === questId);
    if (!def) return { ok: false, message: 'Quest not found.' };
    const state = quests.getQuestState(questId);
    const goal = resolveQuestAutoGoal(def, state);
    if (!goal) return { ok: false, message: 'Quest is not currently active.' };

    // Case A: NPC talk / enhance / claim / accept
    if (goal.mode === 'npc' && goal.npcRole) {
      const res = this.startWalkToNpc(goal.npcRole, world, playerPos);
      if (res.immediateInteract) {
        return { ok: true, immediateInteractRole: goal.npcRole, message: res.message };
      }
      if (res.ok) {
        this.activeQuestId = def.id;
        this.activeQuestTitle = def.title;
        this.activeObjectiveId = goal.objectiveId ?? null;
        this.activeObjectiveKind = goal.objectiveKind ?? null;
        this.turnInNpcName = goal.turnInNpcName;
      }
      return { ok: res.ok, message: res.message };
    }

    // Case C: Pure visit_zone objective
    if (goal.mode === 'zone') {
      const res = this.startTravelToZone(goal.targetZoneKey, world, playerPos);
      if (res.ok) {
        this.activeQuestId = def.id;
        this.activeQuestTitle = def.title;
        this.activeObjectiveId = goal.objectiveId ?? null;
        this.activeObjectiveKind = 'visit_zone';
        this.turnInNpcName = goal.turnInNpcName;
      }
      return { ok: res.ok, message: res.message };
    }

    // Case B: Kill or Collect Monster Objective -> Route to Zone + Engage AUTO_HUNT
    this.cancel();
    this.active = true;
    this.mode = 'hunt';
    this.targetZoneKey = goal.targetZoneKey;
    this.activeQuestId = def.id;
    this.activeQuestTitle = def.title;
    this.activeObjectiveId = goal.objectiveId ?? null;
    this.activeObjectiveKind = goal.objectiveKind ?? 'kill';
    this.activeObjectiveLabel = goal.objectiveLabel ?? def.title;
    this.activeObjectiveTarget = goal.targetCount ?? 1;
    this.activeObjectiveProgress = goal.objectiveId ? (state.progress[goal.objectiveId] ?? 0) : 0;
    this.huntRequireBoss = Boolean(goal.requireBoss);
    this.turnInNpcName = goal.turnInNpcName;
    this.huntTargetName = this.inferDefaultHuntTargetName(goal.targetZoneKey, this.huntRequireBoss);
    this.resetStuckMonitor(playerPos);

    if (world.currentZone.key === goal.targetZoneKey) {
      this.routeQueue = [];
      this.inHuntEngagement = true;
      this.huntRepathTimer = 0;
      return { ok: true, message: `Auto-Hunting in ${ZONE_CATALOG[goal.targetZoneKey]?.name ?? goal.targetZoneKey}...` };
    }

    const route = findShortestZoneRoute(world.currentZone.key, goal.targetZoneKey);
    if (!route || route.length === 0) {
      this.cancel();
      return { ok: false, message: 'No portal route to hunting zone.' };
    }

    this.routeQueue = [...route];
    this.inHuntEngagement = false;
    if (!this.planPortalLeg(world, playerPos)) {
      this.cancel();
      return { ok: false, message: 'Target portal unavailable.' };
    }

    const destName = ZONE_CATALOG[goal.targetZoneKey]?.name ?? goal.targetZoneKey;
    return { ok: true, message: `Traveling to ${destName}...` };
  }

  /** Called right after a portal transition completes to advance multi-zone routes or switch to NPC/Hunt phase */
  onZoneEntered(
    enteredZoneKey: string,
    world: WorldManager,
    playerPos: THREE.Vector3,
  ): AutoNavZoneEnteredResult {
    this.lootCtrl.resetAll();
    if (!this.active || !this.targetZoneKey) {
      return { arrived: false };
    }

    if (enteredZoneKey === this.targetZoneKey) {
      this.routeQueue = [];
      this.resetStuckMonitor(playerPos);

      if (this.mode === 'zone') {
        const arrivedZoneName = ZONE_CATALOG[enteredZoneKey]?.name ?? enteredZoneKey;
        this.cancel();
        return { arrived: true, arrivedZoneName };
      }

      if (this.mode === 'npc' && this.targetNpcRole) {
        this.planNpcApproach(this.targetNpcRole, world, playerPos);
        return { arrived: false, nextHopName: this.targetNpcName ?? undefined };
      }

      if (this.mode === 'hunt') {
        this.inHuntEngagement = true;
        this.waypoints = [];
        this.waypointIndex = 0;
        this.huntRepathTimer = 0;
        return { arrived: false, enteredHuntZone: true };
      }
    }

    // Intermediate hop completed -> advance routeQueue and plan next portal leg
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

    this.resetStuckMonitor(playerPos);
    if (!this.planPortalLeg(world, playerPos)) {
      this.cancel();
      return { arrived: false };
    }

    const nextKey = this.routeQueue[0];
    return {
      arrived: false,
      nextHopName: ZONE_CATALOG[nextKey]?.name ?? nextKey,
    };
  }

  /** Trigger immediate post-kill LOOTING sub-state during Auto-Hunt (`kill` & `collect` quests) */
  onEnemyKilled(enemy: Enemy, autoLoot = true): void {
    const shouldLoot = autoLoot || this.activeObjectiveKind === 'collect';
    if (shouldLoot && this.active && this.mode === 'hunt' && this.inHuntEngagement) {
      this.lootCtrl.beginPostKillLoot(enemy.position);
    }
  }

  /** Immediately cancel Auto-Walk & Auto-Hunt cleanly */
  cancel(): boolean {
    const wasActive = this.active;
    this.active = false;
    this.mode = 'zone';
    this.targetZoneKey = null;
    this.routeQueue = [];
    this.waypoints = [];
    this.waypointIndex = 0;
    this.activeTargetPoint = null;
    this.activeQuestId = null;
    this.activeQuestTitle = '';
    this.activeObjectiveId = null;
    this.activeObjectiveKind = null;
    this.activeObjectiveLabel = '';
    this.activeObjectiveTarget = 1;
    this.activeObjectiveProgress = 0;
    this.huntRequireBoss = false;
    this.huntTargetName = 'Monsters';
    this.targetNpcRole = null;
    this.targetNpcName = null;
    this.inHuntEngagement = false;
    this.stuckCheckTimer = 0;
    this.huntRepathTimer = 0;
    this.lastHuntGoalX = Infinity;
    this.lastHuntGoalZ = Infinity;
    this.lootCtrl.resetAll();
    return wasActive;
  }

  /**
   * Main per-frame step for Auto-Walk, NPC Arrival Auto-Interact, Post-Kill Looting, and Smart Class-Aware Auto-Hunt.
   */
  step(
    dt: number,
    player: Player,
    world: WorldManager,
    enemies: readonly Enemy[],
    quests: QuestSystem,
    loot: LootSystem | null = null,
    autoSettings?: AutoSettingsConfig,
  ): AutoNavStepResult {
    if (!this.active || !player.alive) {
      return { moveDir: null };
    }

    const allowSkills = autoSettings?.autoUseSkills ?? true;
    const autoSkillSlots = autoSettings?.autoSkillSlots ?? [true, true, true, true];
    const allowLoot = (autoSettings?.autoLoot ?? true) || this.activeObjectiveKind === 'collect';

    // 0. Post-Kill LOOTING Phase during Auto-Hunt (always collects drops from the final blow BEFORE completing/switching!)
    let lootToast: string | undefined;
    if (!allowLoot && this.lootCtrl.isLooting) {
      this.lootCtrl.interrupt();
    }
    if (allowLoot && this.mode === 'hunt' && this.inHuntEngagement && this.lootCtrl.isLooting) {
      // Support Smart Auto-Heal still protects the hero while looting
      if (allowSkills && player.role === 'support' && player.hp / Math.max(1, player.maxHp) < 0.6) {
        const healSlot = this.findReadySkillSlotById(player, 'sacred_heal', autoSkillSlots);
        if (healSlot !== null) {
          return { moveDir: null, triggerSkillSlot: healSlot };
        }
      }

      const lootStep = this.lootCtrl.step(dt, player.position, world, loot);
      lootToast = lootStep.toastMessage;
      if (lootStep.active) {
        this.activeTargetPoint = this.lootCtrl.targetPoint;
        this.waypoints = [...this.lootCtrl.activeWaypoints];
        this.waypointIndex = this.lootCtrl.activeWaypointIndex;
        return {
          moveDir: lootStep.moveDir,
          toastMessage: lootToast,
        };
      }
      // Looting just finished -> fall through immediately to check quest completion or pick next monster
      this.waypoints = [];
      this.waypointIndex = 0;
    }

    // 1. Live quest objective completion check during hunt mode (runs after post-kill LOOTING completes)
    if (this.mode === 'hunt' && this.activeQuestId && this.activeObjectiveId) {
      const st = quests.getQuestState(this.activeQuestId);
      const cur = st.progress[this.activeObjectiveId] ?? 0;
      this.activeObjectiveProgress = cur;
      if (st.status === 'ready' || st.status === 'completed' || st.status === 'completed_today' || cur >= this.activeObjectiveTarget) {
        const completed = {
          questId: this.activeQuestId,
          questTitle: this.activeQuestTitle,
          turnInNpcName: this.turnInNpcName,
        };
        this.cancel();
        return { moveDir: null, objectiveCompleted: completed, toastMessage: lootToast };
      }
    }

    // 2. If still traveling across portals to reach `targetZoneKey`, follow portal A* path
    if (this.targetZoneKey && world.currentZone.key !== this.targetZoneKey) {
      return { moveDir: this.followWaypoints(dt, player.position, world, () => this.planPortalLeg(world, player.position)) };
    }

    // 3. Inside target zone — Case A: Walking to Town NPC + Auto-Interact on Arrival
    if (this.mode === 'npc' && this.targetNpcRole) {
      const npcPos = TOWN_NPC_POSITIONS[this.targetNpcRole];
      const distToNpc = Math.hypot(player.position.x - npcPos.x, player.position.z - npcPos.z);
      if (distToNpc <= 2.95) {
        const arrivedRole = this.targetNpcRole;
        const arrivedQuestId = this.activeQuestId;
        this.cancel();
        return { moveDir: null, arrivedNpcRole: arrivedRole, arrivedQuestId };
      }
      const dir = this.followWaypoints(dt, player.position, world, () =>
        this.planNpcApproach(this.targetNpcRole!, world, player.position),
      );
      return { moveDir: dir };
    }

    // 4. Inside target zone — Case B: Smart Class-Aware AUTO_HUNT
    if (this.mode === 'hunt') {
      this.inHuntEngagement = true;
      const huntRes = this.stepAutoHunt(dt, player, world, enemies, loot, allowSkills, autoSkillSlots);
      if (lootToast && !huntRes.toastMessage) {
        huntRes.toastMessage = lootToast;
      }
      return huntRes;
    }

    // 5. Fallback pure zone walk
    return { moveDir: this.followWaypoints(dt, player.position, world, () => this.planPortalLeg(world, player.position)) };
  }

  /** Backward-compatible helper used in simple tests */
  getMoveDirection(dt: number, playerPos: THREE.Vector3, world: WorldManager): THREE.Vector3 | null {
    if (!this.active || !this.activeTargetPoint) return null;
    return this.followWaypoints(dt, playerPos, world, () => this.planPortalLeg(world, playerPos));
  }

  getHudState(): AutoNavHudState | null {
    if (!this.active || !this.targetZoneKey) return null;
    const targetZoneName = ZONE_CATALOG[this.targetZoneKey]?.name ?? this.targetZoneKey;
    const nextHopKey = this.routeQueue[0];
    const viaZoneName =
      nextHopKey && nextHopKey !== this.targetZoneKey
        ? (ZONE_CATALOG[nextHopKey]?.name ?? nextHopKey)
        : null;

    if (this.mode === 'hunt' && this.inHuntEngagement) {
      return {
        active: true,
        mode: 'hunt',
        icon: '⚔️',
        label: this.lootCtrl.isLooting
          ? `Looting drops (${this.activeObjectiveProgress}/${this.activeObjectiveTarget})...`
          : `Auto-Hunting ${this.huntTargetName} (${this.activeObjectiveProgress}/${this.activeObjectiveTarget})...`,
        viaZoneName: null,
        targetZoneKey: this.targetZoneKey,
        targetZoneName,
        waypoints: this.waypoints,
        activeWaypointIndex: this.waypointIndex,
        targetPoint: this.activeTargetPoint,
      };
    }

    if (this.mode === 'npc' && this.targetNpcName) {
      return {
        active: true,
        mode: 'npc',
        icon: '🧭',
        label: `Walking to ${this.targetNpcName}...`,
        viaZoneName,
        targetZoneKey: this.targetZoneKey,
        targetZoneName,
        waypoints: this.waypoints,
        activeWaypointIndex: this.waypointIndex,
        targetPoint: this.activeTargetPoint,
      };
    }

    return {
      active: true,
      mode: this.mode,
      icon: '🧭',
      label: `Traveling to ${targetZoneName}...`,
      viaZoneName,
      targetZoneKey: this.targetZoneKey,
      targetZoneName,
      waypoints: this.waypoints,
      activeWaypointIndex: this.waypointIndex,
      targetPoint: this.activeTargetPoint,
    };
  }

  private stepAutoHunt(
    dt: number,
    player: Player,
    world: WorldManager,
    enemies: readonly Enemy[],
    loot: LootSystem | null,
    allowSkills = true,
    autoSkillSlots: readonly boolean[] = [true, true, true, true],
  ): AutoNavStepResult {
    // Support Smart Auto-Heal: cast Sacred Heal automatically when HP < 60%
    if (allowSkills && player.role === 'support' && player.hp / Math.max(1, player.maxHp) < 0.6) {
      const healSlot = this.findReadySkillSlotById(player, 'sacred_heal', autoSkillSlots);
      if (healSlot !== null) {
        return { moveDir: null, triggerSkillSlot: healSlot };
      }
    }

    // For `collect` quests, if any pickable ground drops are sitting nearby, enter LOOTING safely (with full-bag & 3s timeout guards!)
    if (this.activeObjectiveKind === 'collect' && loot) {
      const nearby = loot.getDropsInRadius(player.position, AUTO_LOOT_SCAN_RADIUS);
      const hasPickable = nearby.some(
        (d) => d.canPickUp && !this.lootCtrl.skippedDropIds.has(d.id),
      );
      if (hasPickable) {
        this.lootCtrl.beginPostKillLoot(player.position);
        const lootStep = this.lootCtrl.step(dt, player.position, world, loot);
        if (lootStep.active) {
          this.activeTargetPoint = this.lootCtrl.targetPoint;
          this.waypoints = [...this.lootCtrl.activeWaypoints];
          this.waypointIndex = this.lootCtrl.activeWaypointIndex;
          return { moveDir: lootStep.moveDir, toastMessage: lootStep.toastMessage };
        }
      }
    }

    // Locate nearest alive matching enemy
    const target = this.findNearestHuntTarget(player.position, enemies);

    // If all matching monsters are currently respawning, walk to their spawn cluster center and wait
    if (!target) {
      const cluster = this.getSpawnClusterCenter(world.currentZone.key, this.huntRequireBoss);
      this.activeTargetPoint = cluster;
      const distCluster = Math.hypot(cluster.x - player.position.x, cluster.z - player.position.z);
      if (distCluster <= 3.0) {
        this.waypoints = [];
        return { moveDir: null };
      }
      this.huntRepathTimer -= dt;
      if (this.huntRepathTimer <= 0 || this.waypoints.length === 0) {
        this.huntRepathTimer = 0.8;
        this.waypoints = computeNavPath2D(
          player.position.x,
          player.position.z,
          cluster.x,
          cluster.z,
          world.arenaHalfSize,
          world.obstacles,
          world.boxObstacles,
        );
        this.waypointIndex = 0;
      }
      const dir = this.followWaypoints(dt, player.position, world, () => {
        this.waypoints = computeNavPath2D(
          player.position.x,
          player.position.z,
          cluster.x,
          cluster.z,
          world.arenaHalfSize,
          world.obstacles,
          world.boxObstacles,
        );
        this.waypointIndex = 0;
        return true;
      });
      return { moveDir: dir };
    }

    this.huntTargetName = target.name;
    this.activeTargetPoint = { x: target.position.x, z: target.position.z };

    const dx = target.position.x - player.position.x;
    const dz = target.position.z - player.position.z;
    const dist = Math.hypot(dx, dz);

    // Class-appropriate engagement range (close melee vs safe ranged)
    const engageRange = player.isMeleeRole
      ? (1.95 + target.radius) * player.attackRangeMult
      : ((player.role === 'archer' ? 9.4 : 8.2) + target.radius * 0.5) * player.attackRangeMult;

    if (dist > engageRange) {
      this.huntRepathTimer -= dt;
      const goalMoved = Math.hypot(target.position.x - this.lastHuntGoalX, target.position.z - this.lastHuntGoalZ);
      if (this.huntRepathTimer <= 0 || goalMoved > 2.4 || this.waypoints.length === 0) {
        this.huntRepathTimer = 0.45;
        this.lastHuntGoalX = target.position.x;
        this.lastHuntGoalZ = target.position.z;
        this.waypoints = computeNavPath2D(
          player.position.x,
          player.position.z,
          target.position.x,
          target.position.z,
          world.arenaHalfSize,
          world.obstacles,
          world.boxObstacles,
        );
        this.waypointIndex = 0;
      }

      const dir = this.followWaypoints(dt, player.position, world, () => {
        this.waypoints = computeNavPath2D(
          player.position.x,
          player.position.z,
          target.position.x,
          target.position.z,
          world.arenaHalfSize,
          world.obstacles,
          world.boxObstacles,
        );
        this.waypointIndex = 0;
        return true;
      });
      return { moveDir: dir };
    }

    // Within attack range! Stop walking, face target, weave Active Skills & Basic Attacks
    this.waypoints = [];
    const aimDir = dist > 0.001 ? this.outAim.set(dx / dist, 0, dz / dist) : this.outAim.set(0, 0, 1);

    // 1. Trigger FINISH! on Slot 0 if target is BREAK! and Skill 1 is learned (Lv. 1+) & enabled for Auto
    if (allowSkills && autoSkillSlots[0] && target.isBroken && player.isSkillLearned(player.activeSlots[0])) {
      return { moveDir: null, aimDir, triggerSkillSlot: 0 };
    }

    // 2. Cast unlocked/equipped offensive Active Skills when off cooldown, MP sufficient & enabled for Auto
    const readySkill = allowSkills ? this.pickBestOffensiveSkillSlot(player, autoSkillSlots) : null;
    if (readySkill !== null && player.attackCooldown <= 0.05) {
      return { moveDir: null, aimDir, triggerSkillSlot: readySkill };
    }

    // 3. Otherwise execute continuous Basic Attacks
    return {
      moveDir: null,
      aimDir,
      triggerBasicAttack: autoSkillSlots[3] && player.attackCooldown <= 0,
    };
  }

  private findNearestHuntTarget(playerPos: THREE.Vector3, enemies: readonly Enemy[]): Enemy | null {
    let best: Enemy | null = null;
    let bestDist = Infinity;

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      if (this.huntRequireBoss && !enemy.isBoss) continue;
      if (!this.huntRequireBoss && enemy.isBoss) continue;
      const d = Math.hypot(enemy.position.x - playerPos.x, enemy.position.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }

    // Fallback: if non-boss hunt had only a boss alive in zone, allow targeting it
    if (!best && !this.huntRequireBoss) {
      for (const enemy of enemies) {
        if (!enemy.alive) continue;
        const d = Math.hypot(enemy.position.x - playerPos.x, enemy.position.z - playerPos.z);
        if (d < bestDist) {
          bestDist = d;
          best = enemy;
        }
      }
    }

    return best;
  }

  private findReadySkillSlotById(
    player: Player,
    skillId: string,
    autoSkillSlots: readonly boolean[] = [true, true, true, true],
  ): 0 | 1 | 2 | null {
    for (const idx of [0, 1, 2] as const) {
      if (!autoSkillSlots[idx]) continue;
      if (player.activeSlots[idx] !== skillId) continue;
      if (!player.isSkillLearned(skillId)) continue;
      const sk = getSkillDef(skillId);
      if (!sk) continue;
      if (player.skillCooldowns[idx] <= 0 && player.mp >= sk.mpCost) {
        return idx;
      }
    }
    return null;
  }

  private pickBestOffensiveSkillSlot(
    player: Player,
    autoSkillSlots: readonly boolean[] = [true, true, true, true],
  ): 0 | 1 | 2 | null {
    // Prefer Ultimate (slot 2) -> Skill 2 (slot 1) -> Skill 1 (slot 0) when learned (Lv.1+), enabled for Auto, off CD & MP available
    for (const idx of [2, 1, 0] as const) {
      if (!autoSkillSlots[idx]) continue;
      const skillId = player.activeSlots[idx];
      if (!skillId || skillId === 'sacred_heal') continue;
      if (!player.isSkillLearned(skillId)) continue;
      const sk = getSkillDef(skillId);
      if (!sk) continue;
      if (player.skillCooldowns[idx] <= 0 && player.mp >= sk.mpCost) {
        return idx;
      }
    }
    return null;
  }

  private inferDefaultHuntTargetName(zoneKey: string, requireBoss: boolean): string {
    const roster = ZONE_ROSTERS[zoneKey] ?? [];
    if (requireBoss) {
      const bossEntry = roster.find((e) => MONSTER_ARCHETYPES[e.archetypeId]?.isBoss);
      if (bossEntry) return MONSTER_ARCHETYPES[bossEntry.archetypeId].name;
      return 'Zone Boss';
    }
    const first = roster.find((e) => !MONSTER_ARCHETYPES[e.archetypeId]?.isBoss);
    if (first) return MONSTER_ARCHETYPES[first.archetypeId].name;
    return this.activeObjectiveLabel || 'Monsters';
  }

  private getSpawnClusterCenter(zoneKey: string, requireBoss: boolean): NavPoint2D {
    const roster = ZONE_ROSTERS[zoneKey] ?? [];
    const matching = roster.filter((e) =>
      requireBoss ? Boolean(MONSTER_ARCHETYPES[e.archetypeId]?.isBoss) : !MONSTER_ARCHETYPES[e.archetypeId]?.isBoss,
    );
    const chosen = matching[0] ?? roster[0];
    if (!chosen) return { x: 0, z: 0 };
    return { x: chosen.pos[0], z: chosen.pos[1] };
  }

  private followWaypoints(
    dt: number,
    playerPos: THREE.Vector3,
    _world: WorldManager,
    replan: () => boolean,
  ): THREE.Vector3 | null {
    if (!this.activeTargetPoint) return null;
    if (this.waypoints.length === 0) {
      if (!replan()) {
        this.cancel();
        return null;
      }
    }

    while (this.waypointIndex < this.waypoints.length - 1) {
      const wp = this.waypoints[this.waypointIndex];
      if (Math.hypot(wp.x - playerPos.x, wp.z - playerPos.z) <= 1.35) {
        this.waypointIndex++;
      } else {
        break;
      }
    }

    // Automatic stuck-recovery re-path if hero is bumped/knocked back
    this.stuckCheckTimer += dt;
    if (this.stuckCheckTimer >= 0.9) {
      const moved = Math.hypot(playerPos.x - this.lastProgressX, playerPos.z - this.lastProgressZ);
      this.lastProgressX = playerPos.x;
      this.lastProgressZ = playerPos.z;
      this.stuckCheckTimer = 0;
      if (moved < 0.55) {
        replan();
      }
    }

    const activeWp = this.waypoints[this.waypointIndex] ?? this.activeTargetPoint;
    const dx = activeWp.x - playerPos.x;
    const dz = activeWp.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) return null;

    return this.outDir.set(dx / dist, 0, dz / dist);
  }

  private resetStuckMonitor(playerPos: THREE.Vector3): void {
    this.stuckCheckTimer = 0;
    this.lastProgressX = playerPos.x;
    this.lastProgressZ = playerPos.z;
  }

  private planPortalLeg(world: WorldManager, playerPos: THREE.Vector3): boolean {
    const nextKey = this.routeQueue[0];
    if (!nextKey) return false;

    const portal = world.portals.find((p) => p.targetZoneKey === nextKey);
    if (!portal) return false;

    this.activeTargetPoint = { x: portal.position.x, z: portal.position.z };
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

  private planNpcApproach(role: QuestNpcRole, world: WorldManager, playerPos: THREE.Vector3): boolean {
    const approach = getTownNpcApproachPoint(role);
    this.activeTargetPoint = { x: TOWN_NPC_POSITIONS[role].x, z: TOWN_NPC_POSITIONS[role].z };
    this.waypoints = computeNavPath2D(
      playerPos.x,
      playerPos.z,
      approach.x,
      approach.z,
      world.arenaHalfSize,
      world.obstacles,
      world.boxObstacles,
    );
    this.waypointIndex = 0;
    return true;
  }
}
