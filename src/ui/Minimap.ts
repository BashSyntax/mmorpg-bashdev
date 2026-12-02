import type { Enemy } from '../entities/Enemy';
import type { WorldNPC } from '../entities/NPC';
import type { Player } from '../entities/Player';
import type { QuestSystem } from '../systems/QuestSystem';
import type { WorldManager } from '../world/WorldManager';

/**
 * Compact Dark-Espresso & Ornate Gold Top-Right Square Minimap.
 * Renders real-time top-down radar of the active square grid zone:
 * Town buildings & plaza, glowing N/E/S/W Portals, NPCs (+ !/? markers),
 * Monsters (red), Boss (purple), and directional Player Arrow.
 * Clicking/tapping opens the expandable 3×3 Grid World Map (`M`).
 */
export class Minimap {
  public readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly zoneNameEl: HTMLSpanElement;
  private readonly zoneLvlEl: HTMLSpanElement;
  private lastZoneKey = '';

  constructor(parent: HTMLElement, onExpandClick: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'hud-minimap-wrap';
    this.root.id = 'hud-minimap';
    this.root.title = 'Open World Map (M)';
    this.root.innerHTML = `
      <button class="hud-minimap-frame" id="hud-minimap-btn" type="button" aria-label="Open Full World Map (M)">
        <canvas class="hud-minimap-canvas" id="hud-minimap-canvas" width="136" height="136"></canvas>
        <span class="minimap-compass-n" aria-hidden="true">N</span>
        <span class="minimap-expand-icon" aria-hidden="true">⤢</span>
      </button>
      <div class="hud-minimap-meta">
        <span class="minimap-zone-name" id="minimap-zone-name">Aetheria Town</span>
        <span class="minimap-zone-lvl" id="minimap-zone-lvl">Safe Zone</span>
      </div>
    `;

    parent.appendChild(this.root);

    this.canvas = this.root.querySelector('#hud-minimap-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.zoneNameEl = this.root.querySelector('#minimap-zone-name')!;
    this.zoneLvlEl = this.root.querySelector('#minimap-zone-lvl')!;

    this.root.querySelector('#hud-minimap-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      onExpandClick();
    });
  }

  update(
    world: WorldManager,
    player: Player | null,
    enemies: Enemy[],
    npcs: WorldNPC[],
    quests?: QuestSystem,
  ): void {
    const zone = world.currentZone;
    if (this.lastZoneKey !== zone.key) {
      this.lastZoneKey = zone.key;
      this.zoneNameEl.textContent = zone.name;
      this.zoneLvlEl.textContent = zone.levelRange;
      this.zoneLvlEl.className = `minimap-zone-lvl ${
        zone.isSafeZone ? 'lvl-safe' : zone.hasBoss ? 'lvl-boss' : 'lvl-hunt'
      }`;
    }

    const ctx = this.ctx;
    const size = this.canvas.width;
    const half = world.arenaHalfSize + 1.0;
    const toMap = (coord: number) => ((coord + half) / (half * 2)) * size;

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

    // 2. Town Plaza, Cross Roads & Buildings (when in Aetheria Town)
    if (zone.theme === 'town') {
      ctx.fillStyle = 'rgba(212, 184, 134, 0.28)';
      const roadW = (3.8 / (half * 2)) * size;
      ctx.fillRect((size - roadW) * 0.5, 4, roadW, size - 8);
      ctx.fillRect(4, (size - roadW) * 0.5, size - 8, roadW);

      // Central Alun-Alun circle + fountain
      const plazaR = (6.6 / (half * 2)) * size;
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, plazaR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(232, 200, 140, 0.32)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 200, 91, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Central Fountain cyan core
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#5cd9ff';
      ctx.fill();

      // Distinct Town Buildings
      for (const b of world.minimapBuildings) {
        const bx = toMap(b.x - b.w * 0.5);
        const bz = toMap(b.z - b.d * 0.5);
        const bw = (b.w / (half * 2)) * size;
        const bd = (b.d / (half * 2)) * size;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, bz, bw, bd);
        ctx.strokeStyle = '#f2d084';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, bz, bw, bd);
      }
    } else {
      // Hunting zone arena clearing circle
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, size * 0.36, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 3. Glowing N/E/S/W Portal Markers
    for (const p of world.portals) {
      const px = Math.max(7, Math.min(size - 7, toMap(p.position.x)));
      const pz = Math.max(7, Math.min(size - 7, toMap(p.position.z)));
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, pz, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = p.targetZoneKey === '0,0' ? 'rgba(255, 224, 107, 0.42)' : 'rgba(98, 217, 255, 0.38)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, pz, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = p.targetZoneKey === '0,0' ? '#ffe06b' : '#62e4ff';
      ctx.fill();
      ctx.restore();
    }

    // 4. Town NPC Yellow Dots (+ !/? quest halo)
    if (zone.isSafeZone) {
      for (const npc of npcs) {
        if (!npc.group.visible) continue;
        const nx = toMap(npc.position.x);
        const nz = toMap(npc.position.z);
        const marker = quests ? quests.getNpcMarkerState(npc.role) : 'none';

        ctx.beginPath();
        ctx.arc(nx, nz, marker === 'claim' || marker === 'talk' ? 4.4 : 3.4, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe052';
        ctx.fill();
        ctx.strokeStyle = '#1b1108';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (marker === 'claim' || marker === 'talk' || marker === 'available') {
          ctx.fillStyle = marker === 'claim' ? '#fff7b0' : '#ffd84a';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(marker === 'claim' ? '?' : '!', nx, nz - 5);
        }
      }
    }

    // 5. Monster Red Dots & Purple Boss Skull Diamond
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const ex = toMap(enemy.position.x);
      const ez = toMap(enemy.position.z);
      if (enemy.isBoss) {
        ctx.save();
        ctx.translate(ex, ez);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#c855ff';
        ctx.fillRect(-4.5, -4.5, 9, 9);
        ctx.strokeStyle = '#fff0ff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-4.5, -4.5, 9, 9);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(ex, ez, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ff4d5a';
        ctx.fill();
      }
    }

    // 6. Directional White/Gold Player Arrow
    if (player && player.alive) {
      const px = toMap(player.position.x);
      const pz = toMap(player.position.z);
      const angle = Math.atan2(player.facingDir.z, player.facingDir.x);

      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-4.5, -4.2);
      ctx.lineTo(-2.4, 0);
      ctx.lineTo(-4.5, 4.2);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#ffd74a';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }
  }
}
