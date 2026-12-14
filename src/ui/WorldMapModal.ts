import type { ProgressionSystem } from '../systems/ProgressionSystem';
import type { QuestSystem } from '../systems/QuestSystem';
import { formatZoneRoutePreview } from '../systems/AutoNavigationSystem';
import {
  WORLD_GRID_CELLS,
  type WorldGridCell,
  type WorldManager,
  type ZoneDefinition,
} from '../world/WorldManager';

export interface WorldMapModalCallbacks {
  onTravelToZone: (zone: ZoneDefinition) => void;
  isPlayerAlive: () => boolean;
  onClose: () => void;
}

export interface WorldMapTravelAction {
  kind: 'current' | 'travel' | 'locked';
  label: string;
  disabled: boolean;
  dangerWarning: string | null;
}

/**
 * Pure zone-aware travel button resolver for the World Map Inspector:
 * - Locked / Coming Soon tile -> disabled `"Area Locked"`
 * - Selected === Current Zone -> disabled `"Current Location"`
 * - Selected !== Current Zone -> active `"Travel to <Zone Name>"` (or disabled while defeated),
 *   plus an amber level-warning when the player is below the zone's recommended minimum level.
 */
export function resolveWorldMapTravelAction(
  cell: WorldGridCell,
  currentKey: string,
  playerLevel: number,
  isPlayerAlive: boolean,
  playerCp = 0,
): WorldMapTravelAction {
  if (!cell.zone) {
    return {
      kind: 'locked',
      label: 'Area Locked',
      disabled: true,
      dangerWarning: null,
    };
  }

  const z = cell.zone;
  if (z.key === currentKey) {
    return {
      kind: 'current',
      label: 'Current Location',
      disabled: true,
      dangerWarning: null,
    };
  }

  if (!isPlayerAlive) {
    return {
      kind: 'travel',
      label: 'Cannot Travel While Defeated',
      disabled: true,
      dangerWarning: null,
    };
  }

  const underLevel = !z.isSafeZone && playerLevel < z.minLevel;
  const underCp = !z.isSafeZone && z.recommendedCp > 0 && playerCp > 0 && playerCp < z.recommendedCp * 0.65;
  const dangerWarning =
    underLevel || underCp
      ? `⚠️ DANGER — Recommended Lv. ${z.minLevel} (CP ${z.recommendedCp.toLocaleString()}+)!`
      : null;

  return {
    kind: 'travel',
    label: `Travel to ${z.name}`,
    disabled: false,
    dangerWarning,
  };
}

/**
 * Expandable Full 3×3 Square Grid World Map Modal (`M` key or Tap Minimap).
 * Displays Aetheria Town (0,0) at center + 4 connected hunting zones + 4 locked corner cloud tiles,
 * pulsing Player Current Zone pin, Active Quest Pins, Zone Inspector, and dynamic fast-travel.
 */
export class WorldMapModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;
  private selectedKey = '0,0';

  private readonly gridEl: HTMLElement;
  private readonly inspectorEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly world: WorldManager,
    private readonly quests: QuestSystem,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: WorldMapModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay md-inv-overlay hidden';
    this.root.id = 'world-map-modal';
    this.root.innerHTML = `
      <div class="npc-modal-window wmap-window" role="dialog" aria-modal="true" aria-label="Aetheria World Map">
        <button class="md-close-circle" id="wmap-close-btn" type="button" title="Close World Map (M / Esc)" aria-label="Close">↩</button>

        <header class="npc-modal-header">
          <div class="npc-header-left">
            <span class="npc-header-crest" aria-hidden="true">🗺️</span>
            <div class="npc-header-titles">
              <h2 class="npc-modal-title">Aetheria World Map</h2>
              <span class="npc-modal-sub">3×3 Grid Atlas · Select any zone to inspect &amp; auto-walk via portals</span>
            </div>
          </div>
        </header>

        <div class="npc-modal-body wmap-body">
          <!-- LEFT: 3x3 SQUARE GRID MAP -->
          <section class="wmap-grid-stage">
            <div class="wmap-compass-rose" aria-hidden="true">
              <span>N</span>
            </div>
            <div class="wmap-grid-3x3" id="wmap-grid-3x3"></div>
            <div class="wmap-legend">
              <span class="wmap-legend-item"><i class="lg-dot lg-you"></i> Current Zone</span>
              <span class="wmap-legend-item"><i class="lg-dot lg-quest"></i> Active Quest</span>
              <span class="wmap-legend-item"><i class="lg-dot lg-boss"></i> Boss Zone</span>
            </div>
          </section>

          <!-- RIGHT: SELECTED ZONE INSPECTOR & DYNAMIC FAST-TRAVEL -->
          <aside class="md-inspector-col wmap-inspector-col" id="wmap-inspector-col"></aside>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.gridEl = this.root.querySelector('#wmap-grid-3x3')!;
    this.inspectorEl = this.root.querySelector('#wmap-inspector-col')!;

    this.root.querySelector('#wmap-close-btn')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) {
        this.close();
        this.callbacks.onClose();
      }
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.selectedKey = this.world.currentZone.key;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
  }

  toggle(): boolean {
    if (this.isOpen) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  render(): void {
    if (!this.isOpen) return;

    const currentKey = this.world.currentZone.key;
    const questPins = this.quests.getZoneQuestPins();

    this.gridEl.innerHTML = '';
    for (const cell of WORLD_GRID_CELLS) {
      const isCurrent = cell.key === currentKey;
      const isSelected = cell.key === this.selectedKey;
      const pins = questPins.get(cell.key) ?? [];

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.dataset.zoneKey = cell.key;

      if (!cell.zone) {
        tile.className = `wmap-tile is-locked ${isSelected ? 'is-selected' : ''}`;
        tile.innerHTML = `
          <span class="wmap-cloud-fog" aria-hidden="true">☁️</span>
          <span class="wmap-locked-name">${cell.lockedTitle ?? 'Uncharted'}</span>
          <span class="wmap-locked-sub">Coming Soon</span>
        `;
      } else {
        const z = cell.zone;
        const icon = z.isSafeZone
          ? '🏰'
          : z.hasBoss
            ? '💀'
            : z.theme === 'meadow'
              ? '🌿'
              : z.theme === 'woods'
                ? '🌲'
                : '💎';

        const pinHtml =
          pins.length > 0
            ? `<span class="wmap-quest-pin ${pins.some((p) => p.ready) ? 'is-ready' : ''}" title="${pins
                .map((p) => p.title)
                .join(', ')}">${pins.some((p) => p.ready) ? '?' : '!'}</span>`
            : '';

        const youPin = isCurrent ? `<span class="wmap-you-badge">★ YOU</span>` : '';

        tile.className = `wmap-tile theme-${z.theme} ${isCurrent ? 'is-current' : ''} ${
          isSelected ? 'is-selected' : ''
        }`;
        tile.style.setProperty('--zone-accent', z.mapAccent);
        const cpLine =
          !z.isSafeZone && z.recommendedCp > 0
            ? `<span class="wmap-tile-cp">Rec. CP ${z.recommendedCp.toLocaleString()}</span>`
            : '';
        tile.innerHTML = `
          ${youPin}
          ${pinHtml}
          <span class="wmap-tile-icon" aria-hidden="true">${icon}</span>
          <span class="wmap-tile-name">${z.name}</span>
          <span class="wmap-tile-lvl">${z.levelRange}</span>
          ${cpLine}
        `;
      }

      tile.addEventListener('click', () => {
        this.selectedKey = cell.key;
        this.render();
      });

      this.gridEl.appendChild(tile);
    }

    const selectedCell = WORLD_GRID_CELLS.find((c) => c.key === this.selectedKey) ?? WORLD_GRID_CELLS[4];
    this.renderInspector(selectedCell, currentKey, questPins);
  }

  private renderInspector(
    cell: WorldGridCell,
    currentKey: string,
    questPins: Map<string, Array<{ questId: string; title: string; type: string; ready: boolean }>>,
  ): void {
    const playerLevel = this.progression.character?.level ?? 1;
    const playerCp = this.progression.computeCombatPower();
    const isAlive = this.callbacks.isPlayerAlive();
    const action = resolveWorldMapTravelAction(cell, currentKey, playerLevel, isAlive, playerCp);

    const routePreview =
      cell.zone && action.kind === 'travel' && !action.disabled
        ? formatZoneRoutePreview(currentKey, cell.zone.key)
        : null;
    const routeHtml = routePreview
      ? `<div class="wmap-route-preview">🧭 ${routePreview}</div>`
      : '';

    const dangerHtml = action.dangerWarning
      ? `<div class="wmap-danger-warn">${action.dangerWarning}</div>`
      : '';

    const footerHtml = `
      <div class="wmap-insp-footer">
        ${routeHtml}
        ${dangerHtml}
        <button
          class="md-scroll-btn ${action.kind === 'travel' && !action.disabled ? 'btn-forge' : ''} wmap-travel-btn is-${action.kind}"
          id="wmap-travel-btn"
          type="button"
          ${action.disabled ? 'disabled' : ''}
        >${action.kind === 'travel' && !action.disabled ? '🧭 ' : ''}${action.label}</button>
      </div>
    `;

    if (!cell.zone) {
      this.inspectorEl.innerHTML = `
        <div class="wmap-insp-body">
          <div class="wmap-insp-header">
            <h3 class="wmap-insp-title">${cell.lockedTitle ?? 'Uncharted Region'}</h3>
            <span class="md-rarity-pill pill-common">Locked · Coming Soon</span>
          </div>
          <p class="md-item-desc">Mists shroud this corner of the Aetheria frontier. Future expansions will unlock new dungeons, raids, and world bosses here.</p>
          ${footerHtml}
        </div>
      `;
    } else {
      const z = cell.zone;
      const pins = questPins.get(z.key) ?? [];
      const questsHtml =
        pins.length > 0
          ? `<div class="q-section-box">
              <div class="q-section-lbl">ACTIVE QUESTS HERE</div>
              ${pins
                .map(
                  (p) =>
                    `<div class="wmap-quest-row"><span class="q-type-tag tag-${p.type}">${p.type.toUpperCase()}</span> <span>${p.title}${
                      p.ready ? ' (Ready!)' : ''
                    }</span></div>`,
                )
                .join('')}
            </div>`
          : '';

      this.inspectorEl.innerHTML = `
        <div class="wmap-insp-body">
          <div class="wmap-insp-header">
            <div class="wmap-insp-title-row">
              <h3 class="wmap-insp-title">${z.name}</h3>
              <span class="wmap-coord-pill">(${z.gridX}, ${z.gridY})</span>
            </div>
            <div class="md-item-badges-row">
              <span class="md-rarity-pill ${
                z.isSafeZone ? 'pill-legend' : z.hasBoss ? 'pill-epic' : 'pill-rare'
              }">${z.levelRange}${!z.isSafeZone && z.recommendedCp > 0 ? ` · Rec. CP ${z.recommendedCp.toLocaleString()}` : ''}</span>
              ${z.key === currentKey ? '<span class="md-job-badge is-compatible">Current Location</span>' : ''}
            </div>
          </div>

          <p class="md-item-desc">${z.subtitle}</p>

          ${questsHtml}

          <div class="q-section-box">
            <div class="q-section-lbl">${z.isSafeZone ? 'SANCTUARY SERVICES' : 'MONSTERS'}</div>
            <ul class="wmap-bullet-list">
              ${z.monsterPreview.map((m) => `<li>${m}</li>`).join('')}
            </ul>
          </div>

          <div class="q-section-box">
            <div class="q-section-lbl">${z.isSafeZone ? 'FACILITIES' : 'NOTABLE DROPS'}</div>
            <ul class="wmap-bullet-list">
              ${z.dropPreview.map((d) => `<li>${d}</li>`).join('')}
            </ul>
          </div>

          ${footerHtml}
        </div>
      `;
    }

    const travelBtn = this.inspectorEl.querySelector<HTMLButtonElement>('#wmap-travel-btn');
    if (travelBtn && cell.zone && !action.disabled) {
      const targetZone = cell.zone;
      travelBtn.addEventListener('click', () => {
        this.close();
        this.callbacks.onTravelToZone(targetZone);
      });
    }
  }
}
