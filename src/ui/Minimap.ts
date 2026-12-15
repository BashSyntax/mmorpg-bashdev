import type { Enemy } from '../entities/Enemy';
import type { WorldNPC } from '../entities/NPC';
import type { Player } from '../entities/Player';
import type { QuestSystem } from '../systems/QuestSystem';
import type { AutoNavHudState } from '../systems/AutoNavigationSystem';
import type { WorldManager } from '../world/WorldManager';

const MINIMAP_HIDDEN_STORAGE_KEY = 'minimapHidden';

export interface MinimapBossInfo {
  x: number;
  z: number;
  alive: boolean;
  respawnRemaining: number;
  name: string;
}

/**
 * Compact Dark-Espresso & Ornate Gold Top-Right Square Minimap.
 * Dynamically scales to match Grand Aetheria Town (130×130) and Hunting Zones (140×140):
 * - Renders Grand Alun-Alun, avenues, district buildings, Boss Arenas, glowing N/E/S/W Portals
 * - Distinct NPC markers (🪙 Shop, ⚒️ Blacksmith, !/? Quests)
 * - Monsters (red), Bosses (purple diamond), Player Arrow + subtle 360° camera view cone
 * - Camera reset (`↺`) tucked inside top-left corner and expand (`⤢`) inside bottom-right corner
 * - Smoothly collapsible into a slim clickable zone pill with `localStorage` persistence
 */
export class Minimap {
  public readonly root: HTMLDivElement;
  private readonly expandedWrap: HTMLDivElement;
  private readonly collapsedPill: HTMLButtonElement;
  private readonly collapsedZoneEl: HTMLSpanElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly zoneNameEl: HTMLSpanElement;
  private readonly zoneLvlEl: HTMLSpanElement;
  private readonly onHiddenChange?: (hidden: boolean) => void;
  private lastZoneKey = '';
  private hiddenState = false;

  constructor(
    parent: HTMLElement,
    onExpandClick: () => void,
    onResetCamera?: () => void,
    onHiddenChange?: (hidden: boolean) => void,
  ) {
    this.onHiddenChange = onHiddenChange;
    this.hiddenState = this.loadHiddenPreference();

    this.root = document.createElement('div');
    this.root.className = 'hud-minimap-wrap';
    this.root.id = 'hud-minimap';
    this.root.innerHTML = `
      <div class="hud-minimap-expanded" id="hud-minimap-expanded">
        <div
          class="hud-minimap-frame"
          id="hud-minimap-btn"
          role="button"
          tabindex="0"
          title="Open Full World Map (M)"
          aria-label="Open Full World Map (M)"
        >
          <canvas class="hud-minimap-canvas" id="hud-minimap-canvas" width="144" height="144"></canvas>
          <button
            class="hud-cam-reset-btn"
            id="hud-cam-reset-btn"
            type="button"
            title="Reset 360° Camera View"
            aria-label="Reset Camera View"
          >↺</button>
          <span class="minimap-compass-n" aria-hidden="true">N</span>
          <span class="minimap-expand-icon" aria-hidden="true">⤢</span>
        </div>
        <div class="hud-minimap-meta" title="Current Zone">
          <span class="minimap-zone-name" id="minimap-zone-name">Aetheria Town</span>
          <span class="minimap-zone-sep" aria-hidden="true">·</span>
          <span class="minimap-zone-lvl" id="minimap-zone-lvl">Safe Zone</span>
        </div>
      </div>
      <button
        class="hud-minimap-collapsed-pill"
        id="hud-minimap-collapsed-pill"
        type="button"
        title="Show Minimap"
        aria-label="Show Minimap"
      >
        <span class="minimap-pill-icon" aria-hidden="true">🗺️</span>
        <span class="minimap-pill-name" id="minimap-pill-name">Aetheria Town</span>
        <span class="minimap-pill-caret" aria-hidden="true">▸</span>
      </button>
    `;

    parent.appendChild(this.root);

    this.expandedWrap = this.root.querySelector('#hud-minimap-expanded')!;
    this.collapsedPill = this.root.querySelector('#hud-minimap-collapsed-pill')!;
    this.collapsedZoneEl = this.root.querySelector('#minimap-pill-name')!;
    this.canvas = this.root.querySelector('#hud-minimap-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.zoneNameEl = this.root.querySelector('#minimap-zone-name')!;
    this.zoneLvlEl = this.root.querySelector('#minimap-zone-lvl')!;

    const frameEl = this.root.querySelector<HTMLElement>('#hud-minimap-btn')!;
    frameEl.addEventListener('click', (e) => {
      e.stopPropagation();
      onExpandClick();
    });
    frameEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onExpandClick();
      }
    });

    const resetBtn = this.root.querySelector<HTMLButtonElement>('#hud-cam-reset-btn')!;
    if (onResetCamera) {
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onResetCamera();
      });
    } else {
      resetBtn.classList.add('hidden');
    }

    this.collapsedPill.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setHidden(false);
    });

    this.applyHiddenState(false);
  }

  private loadHiddenPreference(): boolean {
    try {
      return window.localStorage.getItem(MINIMAP_HIDDEN_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private saveHiddenPreference(hidden: boolean): void {
    try {
      window.localStorage.setItem(MINIMAP_HIDDEN_STORAGE_KEY, hidden ? 'true' : 'false');
    } catch {
      // Ignore storage errors (private browsing / sandboxed storage)
    }
  }

  private applyHiddenState(notify: boolean): void {
    this.root.classList.toggle('is-collapsed', this.hiddenState);
    this.expandedWrap.setAttribute('aria-hidden', this.hiddenState ? 'true' : 'false');
    this.collapsedPill.setAttribute('aria-hidden', this.hiddenState ? 'false' : 'true');
    if (notify) {
      this.onHiddenChange?.(this.hiddenState);
    }
  }

  public isHidden(): boolean {
    return this.hiddenState;
  }

  public setHidden(hidden: boolean): void {
    if (this.hiddenState === hidden) return;
    this.hiddenState = hidden;
    this.saveHiddenPreference(hidden);
    this.applyHiddenState(true);
  }

  public toggleHidden(): boolean {
    this.setHidden(!this.hiddenState);
    return this.hiddenState;
  }

  update(
    world: WorldManager,
    player: Player | null,
    enemies: Enemy[],
    npcs: WorldNPC[],
    quests?: QuestSystem,
    cameraYaw = 0,
    autoNavState: AutoNavHudState | null = null,
    bossInfo: MinimapBossInfo | null = null,
  ): void {
    const zone = world.currentZone;
    if (this.lastZoneKey !== zone.key) {
      this.lastZoneKey = zone.key;
      this.zoneNameEl.textContent = zone.name;
      this.collapsedZoneEl.textContent = zone.name;
      this.zoneLvlEl.textContent = zone.levelRange;
      this.zoneLvlEl.className = `minimap-zone-lvl ${
        zone.isSafeZone ? 'lvl-safe' : zone.hasBoss ? 'lvl-boss' : 'lvl-hunt'
      }`;
    }

    if (this.hiddenState) {
      return;
    }

    const ctx = this.ctx;
    const size = this.canvas.width;
    const half = world.arenaHalfSize + 1.0;
    const toMap = (coord: number) => ((coord + half) / (half * 2)) * size;
    const toSize = (len: number) => (len / (half * 2)) * size;

    ctx.clearRect(0, 0, size, size);

    // 1. Zone-themed parchment / terrain radar backdrop
    const bgMap: Record<string, string> = {
      town: '#2c2218',
      meadow: '#1c2f1e',
      woods: '#162925',
      crimson: '#2e1918',
      highlands: '#221f33',
    };
    ctx.fillStyle = bgMap[zone.theme] ?? '#221a14';
    ctx.fillRect(0, 0, size, size);

    // Subtle map grid lines
    ctx.strokeStyle = 'rgba(216, 169, 86, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (size / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // 2. Town Plaza, Grand Avenues, Diagonal Promenades & District Buildings
    if (zone.theme === 'town') {
      ctx.fillStyle = 'rgba(212, 184, 134, 0.28)';
      const roadW = toSize(7.2);
      ctx.fillRect((size - roadW) * 0.5, 4, roadW, size - 8);
      ctx.fillRect(4, (size - roadW) * 0.5, size - 8, roadW);

      // Diagonal walkways to NW Market Square & NE Blacksmith Quarter
      ctx.strokeStyle = 'rgba(212, 184, 134, 0.3)';
      ctx.lineWidth = Math.max(2.5, toSize(3.6));
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.5);
      ctx.lineTo(toMap(-26), toMap(-18));
      ctx.moveTo(size * 0.5, size * 0.5);
      ctx.lineTo(toMap(26), toMap(-18));
      ctx.stroke();

      // Central Grand Alun-Alun circle
      const plazaR = toSize(14.5);
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, plazaR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(232, 200, 140, 0.32)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 200, 91, 0.6)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Central Fountain cyan core
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, Math.max(3.5, toSize(3.4)), 0, Math.PI * 2);
      ctx.fillStyle = '#5cd9ff';
      ctx.fill();

      // Distinct Town Buildings
      for (const b of world.minimapBuildings) {
        const bx = toMap(b.x - b.w * 0.5);
        const bz = toMap(b.z - b.d * 0.5);
        const bw = Math.max(3, toSize(b.w));
        const bd = Math.max(3, toSize(b.d));
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, bz, bw, bd);
        ctx.strokeStyle = '#f2d084';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(bx, bz, bw, bd);
      }
    } else {
      // Biome landmarks & Boss Arenas
      if (zone.key === '0,1') {
        ctx.beginPath();
        ctx.arc(toMap(0), toMap(14), toSize(17.5), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200, 62, 74, 0.2)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 110, 98, 0.5)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else if (zone.key === '-1,0') {
        ctx.beginPath();
        ctx.arc(toMap(-18), toMap(0), toSize(17.5), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(130, 88, 224, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 228, 255, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(size * 0.5, size * 0.5, size * 0.34, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 3. Glowing N/E/S/W Portal Markers
    for (const p of world.portals) {
      const px = Math.max(7, Math.min(size - 7, toMap(p.position.x)));
      const pz = Math.max(7, Math.min(size - 7, toMap(p.position.z)));
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, pz, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = p.targetZoneKey === '0,0' ? 'rgba(255, 224, 107, 0.42)' : 'rgba(98, 217, 255, 0.38)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, pz, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = p.targetZoneKey === '0,0' ? '#ffe06b' : '#62e4ff';
      ctx.fill();
      ctx.restore();
    }

    // 4. Town NPC Distinct Role Markers (🪙 Shop, ⚒️ Blacksmith, !/? Quests)
    if (zone.isSafeZone) {
      for (const npc of npcs) {
        if (!npc.group.visible) continue;
        const nx = toMap(npc.position.x);
        const nz = toMap(npc.position.z);
        const marker = quests ? quests.getNpcMarkerState(npc.role) : 'none';

        const dotColor =
          npc.role === 'merchant' ? '#52e5b2' : npc.role === 'blacksmith' ? '#ff9b42' : '#ffe052';
        ctx.beginPath();
        ctx.arc(nx, nz, 5.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20, 14, 10, 0.85)';
        ctx.fill();
        ctx.strokeStyle = dotColor;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#fff9df';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const glyph =
          marker === 'claim'
            ? '?'
            : marker === 'talk' || marker === 'available'
              ? '!'
              : npc.role === 'merchant'
                ? '$'
                : npc.role === 'blacksmith'
                  ? '⚒'
                  : 'Q';
        ctx.fillText(glyph, nx, nz + 0.5);
      }
      ctx.textBaseline = 'alphabetic';
    }

    // 5. Monster Red Dots & Crisp Boss Skull Indicator (Alive Red Skull / Defeated Dimmed Skull + Countdown)
    for (const enemy of enemies) {
      if (!enemy.alive || enemy.isBoss) continue;
      const ex = toMap(enemy.position.x);
      const ez = toMap(enemy.position.z);
      ctx.beginPath();
      ctx.arc(ex, ez, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = enemy.behavior === 'ranged' ? '#ff8e52' : '#ff4d5a';
      ctx.fill();
    }

    if (bossInfo) {
      const bx = toMap(bossInfo.x);
      const bz = toMap(bossInfo.z);
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, bz, bossInfo.alive ? 7.2 : 6.4, 0, Math.PI * 2);
      ctx.fillStyle = bossInfo.alive ? 'rgba(185, 22, 34, 0.92)' : 'rgba(42, 36, 48, 0.86)';
      ctx.fill();
      ctx.strokeStyle = bossInfo.alive ? '#ff9ea6' : '#8a8296';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = bossInfo.alive ? '#ffffff' : '#a8a0b4';
      ctx.fillText('☠', bx, bz + 0.5);

      // Live Boss respawn countdown pill directly on the Minimap when defeated
      if (!bossInfo.alive && bossInfo.respawnRemaining > 0) {
        const secs = Math.ceil(bossInfo.respawnRemaining);
        const mm = String(Math.floor(secs / 60)).padStart(2, '0');
        const ss = String(secs % 60).padStart(2, '0');
        const label = `Boss: ${mm}:${ss}`;
        ctx.font = 'bold 9px monospace';
        const tw = ctx.measureText(label).width + 10;
        const px = Math.max(4, Math.min(size - tw - 4, bx - tw * 0.5));
        const py = Math.max(4, bz + 9);
        ctx.fillStyle = 'rgba(18, 12, 22, 0.88)';
        ctx.fillRect(px, py, tw, 13);
        ctx.strokeStyle = 'rgba(255, 118, 118, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, tw, 13);
        ctx.fillStyle = '#ffccd2';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + tw * 0.5, py + 7);
      }
      ctx.restore();
    }

    // 5b. Auto-Navigation Dashed Golden Route Line to Active Target (Portal, NPC, or Monster)
    if (autoNavState && autoNavState.active && player && player.alive && autoNavState.targetPoint) {
      const gx = Math.max(7, Math.min(size - 7, toMap(autoNavState.targetPoint.x)));
      const gz = Math.max(7, Math.min(size - 7, toMap(autoNavState.targetPoint.z)));
      const isHunting = autoNavState.mode === 'hunt' && autoNavState.icon === '⚔️';

      ctx.save();
      ctx.strokeStyle = isHunting ? '#ffb84d' : '#ffe066';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(toMap(player.position.x), toMap(player.position.z));
      const pts = autoNavState.waypoints;
      for (let i = autoNavState.activeWaypointIndex; i < pts.length; i++) {
        ctx.lineTo(toMap(pts[i].x), toMap(pts[i].z));
      }
      ctx.lineTo(gx, gz);
      ctx.stroke();

      // Target beacon halo around active portal, NPC, or hunted monster
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(gx, gz, isHunting ? 6.2 : 7.2, 0, Math.PI * 2);
      ctx.strokeStyle = isHunting ? '#ff7b47' : '#ffe878';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Camera View Cone + Directional White/Gold Player Arrow
    if (player && player.alive) {
      const px = toMap(player.position.x);
      const pz = toMap(player.position.z);

      // Translucent camera view wedge pointing from camera toward look-direction (-sin(yaw), -cos(yaw))
      const camLookAngle = Math.atan2(-Math.cos(cameraYaw), -Math.sin(cameraYaw));
      ctx.save();
      ctx.translate(px, pz);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 18, camLookAngle - 0.42, camLookAngle + 0.42);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 224, 128, 0.18)';
      ctx.fill();
      ctx.restore();

      const angle = Math.atan2(player.facingDir.z, player.facingDir.x);
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(6.2, 0);
      ctx.lineTo(-4.2, -3.9);
      ctx.lineTo(-2.2, 0);
      ctx.lineTo(-4.2, 3.9);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#ffd74a';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
    }
  }
}
