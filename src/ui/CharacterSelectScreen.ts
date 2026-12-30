import type { GameAssets } from '../assets/PixelArtGenerator';
import { JOB_CURVES } from '../systems/ProgressionSystem';
import { getSkillsForClass, type PlayerClass } from '../systems/SkillsSystem';
import { renderIconHtml } from './IconMapper';

const CLASSES: readonly PlayerClass[] = [
  'warrior',
  'mage',
  'archer',
  'silat',
  'support',
  'assassin',
];

const CLASS_META: Record<PlayerClass, { roleTag: string; summary: string }> = {
  warrior: {
    roleTag: 'Tank • Melee',
    summary: 'High HP & DEF vanguard with heavy combos and shield slams.',
  },
  mage: {
    roleTag: 'Magic • Ranged',
    summary: 'Vast MP arcanist wielding Fireball, Frost Nova, and Meteor.',
  },
  archer: {
    roleTag: 'Agile • DPS',
    summary: 'Swift marksman with rapid volleys and lethal Eagle Eye crits.',
  },
  silat: {
    roleTag: 'Pendekar • Combo',
    summary: 'Rapid martial combos, sweeping stun kicks, dodge & Tenaga Dalam.',
  },
  support: {
    roleTag: 'Cleric • Healer',
    summary: 'High-MP healer with Holy Smite, Sacred Heal & Divine Sanctuary.',
  },
  assassin: {
    roleTag: 'Rogue • Burst',
    summary: 'Blinding burst melee with Shadow Step crits, Venom & Execute.',
  },
};

/**
 * Classic JRPG Character Selection & Creation Screen (6 Playable Jobs).
 * Uses a strict 3 columns × 2 rows CSS Grid (`repeat(3, minmax(0, 1fr))`) so all 6 jobs
 * display at strictly identical card dimensions across both Desktop and Mobile Landscape
 * (`100dvw × 100dvh`) viewports with zero clipping or squishing.
 */
export class CharacterSelectScreen {
  private readonly root: HTMLDivElement;
  private readonly nameInput: HTMLInputElement;
  private readonly enterBtn: HTMLButtonElement;
  private readonly cards = new Map<PlayerClass, HTMLButtonElement>();
  private readonly previewCanvases = new Map<PlayerClass, HTMLCanvasElement>();

  private selectedClass: PlayerClass = 'warrior';
  private userEditedName = false;
  private rafId: number | null = null;
  private animTime = 0;
  private onConfirm: ((role: PlayerClass, name: string) => void) | null = null;

  constructor(
    parent: HTMLElement,
    private readonly assets: GameAssets,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'cs-overlay hidden';
    this.root.id = 'character-select-screen';
    this.root.innerHTML = `
      <div class="cs-window" role="dialog" aria-modal="true" aria-label="Choose Your Class">
        <header class="cs-header">
          <div class="cs-ornament">✦ AETHERIA CHRONICLES ✦</div>
          <h1 class="cs-title">CHOOSE YOUR CLASS</h1>
          <p class="cs-sub">Forge your lone adventurer from 6 distinct jobs and master unique class skills.</p>
        </header>

        <div class="cs-cards-grid" id="cs-cards-grid"></div>

        <footer class="cs-footer-bar">
          <label class="cs-name-group" for="cs-name-input">
            <span class="cs-name-label">CHARACTER NAME</span>
            <input
              id="cs-name-input"
              class="cs-name-input"
              type="text"
              maxlength="18"
              placeholder="Enter hero name..."
              value="Vaelen"
              autocomplete="off"
            />
          </label>
          <button class="cs-enter-btn" id="cs-enter-btn" type="button">
            <span>⚔</span>
            <span>ENTER WORLD</span>
          </button>
        </footer>
      </div>
    `;

    parent.appendChild(this.root);

    this.nameInput = this.root.querySelector('#cs-name-input')!;
    this.enterBtn = this.root.querySelector('#cs-enter-btn')!;
    const grid = this.root.querySelector('#cs-cards-grid')!;

    for (const role of CLASSES) {
      const curve = JOB_CURVES[role];
      const meta = CLASS_META[role];
      const skills = getSkillsForClass(role);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `cs-class-card role-${role} ${role === this.selectedClass ? 'selected' : ''}`;
      card.dataset.role = role;

      const hpPct = Math.min(100, Math.round((curve.baseMaxHp / 360) * 100));
      const mpPct = Math.min(100, Math.round((curve.baseMaxMp / 165) * 100));
      const atkPct = Math.min(100, Math.round((curve.baseAtk / 40) * 100));
      const defPct = Math.min(100, Math.round((curve.baseDef / 24) * 100));

      card.innerHTML = `
        <div class="cs-card-head">
          <div class="cs-class-title-wrap">
            <span class="cs-class-badge role-${role}">${curve.classLabel.toUpperCase()}</span>
            <span class="cs-role-tag">${meta.roleTag}</span>
          </div>
          <span class="cs-selected-pip">★</span>
        </div>
        <div class="cs-card-mid">
          <div class="cs-sprite-stage">
            <div class="cs-sprite-box">
              <canvas class="cs-sprite-canvas" width="96" height="96"></canvas>
              <div class="cs-pedestal" aria-hidden="true"></div>
            </div>
          </div>
          <div class="cs-stat-bars">
            <div class="cs-stat-line"><span>HP</span><div class="cs-bar"><div class="cs-fill fill-hp" style="width:${hpPct}%"></div></div><b>${curve.baseMaxHp}</b></div>
            <div class="cs-stat-line"><span>MP</span><div class="cs-bar"><div class="cs-fill fill-mp" style="width:${mpPct}%"></div></div><b>${curve.baseMaxMp}</b></div>
            <div class="cs-stat-line"><span>ATK</span><div class="cs-bar"><div class="cs-fill fill-atk" style="width:${atkPct}%"></div></div><b>${curve.baseAtk}</b></div>
            <div class="cs-stat-line"><span>DEF</span><div class="cs-bar"><div class="cs-fill fill-def" style="width:${defPct}%"></div></div><b>${curve.baseDef}</b></div>
          </div>
        </div>
        <p class="cs-class-desc">${meta.summary}</p>
        <div class="cs-skill-preview">
          ${skills.map((s) => `<span class="cs-skill-mini" title="${s.name} (Lv.${s.unlockLevel}): ${s.description}">${renderIconHtml(s.iconId, 'cs-skill-icon')}</span>`).join('')}
        </div>
      `;

      card.addEventListener('click', () => this.selectClass(role));
      grid.appendChild(card);
      this.cards.set(role, card);
      this.previewCanvases.set(role, card.querySelector('.cs-sprite-canvas')!);
    }

    this.nameInput.addEventListener('input', () => {
      this.userEditedName = this.nameInput.value.trim().length > 0;
    });

    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.confirm();
      }
    });

    this.enterBtn.addEventListener('click', () => this.confirm());
  }

  private selectClass(role: PlayerClass): void {
    this.selectedClass = role;
    for (const [r, card] of this.cards.entries()) {
      card.classList.toggle('selected', r === role);
    }
    if (!this.userEditedName || this.nameInput.value.trim().length === 0) {
      this.nameInput.value = JOB_CURVES[role].defaultName;
    }
  }

  private confirm(): void {
    const cb = this.onConfirm;
    if (!cb) return;
    const chosenName = this.nameInput.value.trim() || JOB_CURVES[this.selectedClass].defaultName;
    this.hide();
    cb(this.selectedClass, chosenName);
  }

  show(onConfirm: (role: PlayerClass, name: string) => void): void {
    this.onConfirm = onConfirm;
    this.userEditedName = false;
    this.selectClass('warrior');
    this.nameInput.value = JOB_CURVES.warrior.defaultName;
    this.root.classList.remove('hidden');
    this.startPreviewLoop();
  }

  hide(): void {
    this.root.classList.add('hidden');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private startPreviewLoop(): void {
    // Guarantee strictly one active preview loop at all times
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    let last = performance.now();
    const tick = (now: number) => {
      if (this.root.classList.contains('hidden')) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.animTime += dt;
      this.drawAnimatedSprites();
      this.rafId = requestAnimationFrame(tick);
    };
    this.drawAnimatedSprites();
    this.rafId = requestAnimationFrame(tick);
  }

  /**
   * Draw uniform animated idle frames for all 6 classes.
   * Respects each sheet's exact `cols`, variable `frameDurationsMs` (for ASF breath loops),
   * and tight `contentBounds` (for padded flip-strip cells) so every class renders at matching scale.
   */
  private drawAnimatedSprites(): void {
    const baseTick = Math.floor(this.animTime * 4.8);
    const timeMs = this.animTime * 1000;

    for (const role of CLASSES) {
      const canvas = this.previewCanvases.get(role);
      if (!canvas) continue;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const atlas = this.assets.sprites[role].idle;
      const img = atlas.texture.image as CanvasImageSource | undefined;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!img) continue;

      const cols = Math.max(1, atlas.cols);
      let col = baseTick % cols;
      const durs = atlas.frameDurationsMs;
      if (durs && durs.length === cols) {
        let total = 0;
        for (let i = 0; i < durs.length; i++) total += Math.max(16, durs[i]);
        let rem = total > 0 ? timeMs % total : 0;
        col = 0;
        for (let i = 0; i < durs.length; i++) {
          const d = Math.max(16, durs[i]);
          if (rem < d) {
            col = i;
            break;
          }
          rem -= d;
        }
      }

      const fw = atlas.frameWidth;
      const fh = atlas.frameHeight;
      const bounds = atlas.contentBounds;
      const sx = Math.round(col * fw + (bounds ? bounds[0] : 0));
      const sy = bounds ? bounds[1] : 0; // Row 0 South (or 1-row flip-strip)
      const sw = Math.round(bounds ? bounds[2] : fw);
      const sh = Math.round(bounds ? bounds[3] : fh);

      const maxH = canvas.height - 8;
      const maxW = canvas.width - 4;
      const aspect = sw / Math.max(1, sh);
      let destH = maxH;
      let destW = Math.round(destH * aspect);
      if (destW > maxW) {
        destW = maxW;
        destH = Math.round(destW / Math.max(0.01, aspect));
      }
      const dx = Math.round((canvas.width - destW) / 2);
      const dy = Math.round(canvas.height - destH - 4);

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, destW, destH);
    }
  }
}
