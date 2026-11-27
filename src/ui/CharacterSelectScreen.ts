import type { GameAssets } from '../assets/PixelArtGenerator';
import { JOB_CURVES } from '../systems/ProgressionSystem';
import { getSkillsForClass, type PlayerClass } from '../systems/SkillsSystem';
import { renderIconHtml } from './IconMapper';

const CLASSES: readonly PlayerClass[] = ['warrior', 'mage', 'archer'];

/**
 * Classic JRPG Character Selection & Creation Screen.
 * Renders animated 8-POV idle sprites of Warrior, Mage, and Archer, class stats,
 * signature skill icons, character name input, and an "ENTER WORLD" launch button.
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
      <div class="cs-window">
        <div class="cs-header">
          <div class="cs-ornament">✦ AETHERIA CHRONICLES ✦</div>
          <h1 class="cs-title">CHOOSE YOUR CLASS</h1>
          <p class="cs-sub">Forge your lone adventurer and master unique class skills.</p>
        </div>

        <div class="cs-cards-grid" id="cs-cards-grid"></div>

        <div class="cs-footer-bar">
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
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.nameInput = this.root.querySelector('#cs-name-input')!;
    this.enterBtn = this.root.querySelector('#cs-enter-btn')!;
    const grid = this.root.querySelector('#cs-cards-grid')!;

    for (const role of CLASSES) {
      const curve = JOB_CURVES[role];
      const skills = getSkillsForClass(role);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `cs-class-card role-${role} ${role === this.selectedClass ? 'selected' : ''}`;
      card.dataset.role = role;

      const hpPct = Math.round((curve.baseMaxHp / 360) * 100);
      const mpPct = Math.round((curve.baseMaxMp / 160) * 100);
      const atkPct = Math.round((curve.baseAtk / 40) * 100);
      const defPct = Math.round((curve.baseDef / 24) * 100);

      card.innerHTML = `
        <div class="cs-card-head">
          <span class="cs-class-badge role-${role}">${curve.classLabel.toUpperCase()}</span>
          <span class="cs-selected-pip">SELECTED</span>
        </div>
        <div class="cs-sprite-stage">
          <canvas class="cs-sprite-canvas" width="96" height="96"></canvas>
        </div>
        <p class="cs-class-desc">${curve.tagline}</p>
        <div class="cs-stat-bars">
          <div class="cs-stat-line"><span>HP</span><div class="cs-bar"><div class="cs-fill fill-hp" style="width:${hpPct}%"></div></div><b>${curve.baseMaxHp}</b></div>
          <div class="cs-stat-line"><span>MP</span><div class="cs-bar"><div class="cs-fill fill-mp" style="width:${mpPct}%"></div></div><b>${curve.baseMaxMp}</b></div>
          <div class="cs-stat-line"><span>ATK</span><div class="cs-bar"><div class="cs-fill fill-atk" style="width:${atkPct}%"></div></div><b>${curve.baseAtk}</b></div>
          <div class="cs-stat-line"><span>DEF</span><div class="cs-bar"><div class="cs-fill fill-def" style="width:${defPct}%"></div></div><b>${curve.baseDef}</b></div>
        </div>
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
    if (!this.userEditedName) {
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
    if (this.rafId !== null) return;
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
    this.rafId = requestAnimationFrame(tick);
  }

  private drawAnimatedSprites(): void {
    const col = Math.floor(this.animTime * 5.2) % 4;
    // Gently turn selected class through 8-POV directions while others face front (row 0)
    const turnRow = Math.floor(this.animTime * 0.9) % 8;

    for (const role of CLASSES) {
      const canvas = this.previewCanvases.get(role);
      if (!canvas) continue;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const atlas =
        role === 'warrior'
          ? this.assets.sprites.warrior.idle
          : role === 'mage'
            ? this.assets.sprites.mage.idle
            : this.assets.sprites.archer.idle;

      const img = atlas.texture.image as CanvasImageSource | undefined;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!img) continue;

      const row = role === this.selectedClass ? turnRow : 0;
      const sx = col * atlas.frameWidth;
      const sy = row * atlas.frameHeight;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sy, atlas.frameWidth, atlas.frameHeight, 4, 4, canvas.width - 8, canvas.height - 8);
    }
  }
}
