/**
 * Expandable Inventory Capacity System (`src/systems/InventorySystem.ts`).
 *
 * Manages permanent Gold-based Inventory bag slot expansion (`+5` slots per tier)
 * with fair progressive pricing and full `aetheria_mmorpg_save_v1` persistence.
 */

export const BASE_INVENTORY_SLOTS = 40;
export const INVENTORY_EXPAND_STEP = 5;
export const MAX_INVENTORY_SLOTS = 80;

/** Progressive Gold cost for each +5 slot expansion tier (40 -> 45 -> ... -> 80) */
export const INVENTORY_EXPAND_COSTS: readonly number[] = [
  500,
  1000,
  1500,
  2500,
  4000,
  6000,
  8500,
  11000,
];

export interface InventoryExpandResult {
  ok: boolean;
  message: string;
  previousMax: number;
  newMax: number;
  costPaid: number;
}

export interface InventoryExpansionHost {
  gold: number;
  bagCapacity: number;
  save(): void;
  notifyChanged(): void;
}

/** Sanitizes a persisted `maxInventorySlots` value with full backward compatibility */
export function sanitizeMaxInventorySlots(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return BASE_INVENTORY_SLOTS;
  }
  const clamped = Math.max(BASE_INVENTORY_SLOTS, Math.min(MAX_INVENTORY_SLOTS, Math.floor(raw)));
  // Align cleanly to expansion step increments above base capacity
  const tiers = Math.floor((clamped - BASE_INVENTORY_SLOTS) / INVENTORY_EXPAND_STEP);
  return Math.min(MAX_INVENTORY_SLOTS, BASE_INVENTORY_SLOTS + tiers * INVENTORY_EXPAND_STEP);
}

/** Computes the Gold cost for the next +5 slot expansion tier, or `null` when maxed */
export function getInventoryExpandCostForSlots(currentMaxSlots: number): number | null {
  const safeMax = sanitizeMaxInventorySlots(currentMaxSlots);
  if (safeMax >= MAX_INVENTORY_SLOTS) return null;
  const tier = Math.floor((safeMax - BASE_INVENTORY_SLOTS) / INVENTORY_EXPAND_STEP);
  if (tier < INVENTORY_EXPAND_COSTS.length) {
    return INVENTORY_EXPAND_COSTS[tier];
  }
  return 500 + tier * 500;
}

/**
 * Reusable Inventory Capacity & Gold Expansion controller bound to `ProgressionSystem`.
 */
export class InventorySystem {
  constructor(private readonly host: InventoryExpansionHost) {}

  public getMaxSlots(): number {
    return sanitizeMaxInventorySlots(this.host.bagCapacity);
  }

  public isAtMaxCapacity(): boolean {
    return this.getMaxSlots() >= MAX_INVENTORY_SLOTS;
  }

  public getNextExpandCost(): number | null {
    return getInventoryExpandCostForSlots(this.getMaxSlots());
  }

  public canExpandInventory(): boolean {
    const cost = this.getNextExpandCost();
    return cost !== null && this.host.gold >= cost;
  }

  public expandInventory(): InventoryExpandResult {
    const currentMax = this.getMaxSlots();
    const cost = this.getNextExpandCost();

    if (cost === null || currentMax >= MAX_INVENTORY_SLOTS) {
      return {
        ok: false,
        message: `Bag is already at Max Capacity (${MAX_INVENTORY_SLOTS} slots)!`,
        previousMax: currentMax,
        newMax: currentMax,
        costPaid: 0,
      };
    }

    if (this.host.gold < cost) {
      return {
        ok: false,
        message: `Not enough Gold! Need ${cost.toLocaleString()}G`,
        previousMax: currentMax,
        newMax: currentMax,
        costPaid: 0,
      };
    }

    const nextMax = Math.min(MAX_INVENTORY_SLOTS, currentMax + INVENTORY_EXPAND_STEP);
    this.host.gold -= cost;
    this.host.bagCapacity = nextMax;
    this.host.save();
    this.host.notifyChanged();

    return {
      ok: true,
      message: `Inventory expanded to ${nextMax} slots!`,
      previousMax: currentMax,
      newMax: nextMax,
      costPaid: cost,
    };
  }
}
