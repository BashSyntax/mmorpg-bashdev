import type { GameAssets } from '../assets/PixelArtGenerator';
import { PartyMember, type PartyRole } from './PartyMember';

/**
 * Manages the 3-character party (Warrior, Mage, Archer) and real-time switching
 * between player control and autonomous class-specific AI bot behavior.
 */
export class PartyController {
  public readonly warrior: PartyMember;
  public readonly mage: PartyMember;
  public readonly archer: PartyMember;
  public readonly members: readonly [PartyMember, PartyMember, PartyMember];

  private _activeIndex = 0;

  constructor(assets: GameAssets) {
    this.warrior = new PartyMember('warrior', assets);
    this.mage = new PartyMember('mage', assets);
    this.archer = new PartyMember('archer', assets);
    this.members = [this.warrior, this.mage, this.archer];

    // Default to controlling the Warrior; Mage & Archer begin in active AI mode
    this.warrior.setPlayerControlled(true);
    this.mage.setPlayerControlled(false);
    this.archer.setPlayerControlled(false);
  }

  get activeIndex(): number {
    return this._activeIndex;
  }

  get activeMember(): PartyMember {
    return this.members[this._activeIndex];
  }

  /**
   * Switch player control directly to slot index (0 = Warrior, 1 = Mage, 2 = Archer).
   * Returns true if the active controlled character actually changed.
   */
  switchToIndex(index: number): boolean {
    if (index < 0 || index >= this.members.length) return false;
    if (index === this._activeIndex) return false;
    const target = this.members[index];
    if (!target.alive) return false;

    const prev = this.members[this._activeIndex];
    prev.setPlayerControlled(false);
    this._activeIndex = index;
    target.setPlayerControlled(true);
    return true;
  }

  switchToRole(role: PartyRole): boolean {
    const idx = this.members.findIndex((m) => m.role === role);
    return idx >= 0 ? this.switchToIndex(idx) : false;
  }

  /**
   * Cycle to the next alive party member: Warrior -> Mage -> Archer -> Warrior.
   */
  cycleNextAlive(): boolean {
    const total = this.members.length;
    for (let offset = 1; offset < total; offset++) {
      const candidateIdx = (this._activeIndex + offset) % total;
      if (this.members[candidateIdx].alive) {
        return this.switchToIndex(candidateIdx);
      }
    }
    return false;
  }

  /**
   * If the currently controlled party member falls, automatically hand control
   * to the next alive party member. Returns false only if the entire party is down.
   */
  ensureAliveActiveMember(): boolean {
    if (this.activeMember.alive) return true;
    const switched = this.cycleNextAlive();
    return switched || this.members.some((m) => m.alive);
  }

  isAnyAlive(): boolean {
    return this.members.some((m) => m.alive);
  }

  resetAll(): void {
    this._activeIndex = 0;
    this.members.forEach((m, idx) => {
      m.reset(idx === 0);
    });
  }
}

