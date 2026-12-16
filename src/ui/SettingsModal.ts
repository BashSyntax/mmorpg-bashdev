import type {
  ControlModeSetting,
  GraphicsQuality,
  SettingsManager,
} from '../systems/Settings';

export interface SettingsModalCallbacks {
  onGraphicsQualityChange: (quality: GraphicsQuality) => void;
  onControlModeChange: (mode: ControlModeSetting) => void;
  onBgmVolumeChange?: (volume: number) => void;
  onSfxVolumeChange?: (volume: number) => void;
  onToggleMute: () => boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

const GRAPHICS_DESCRIPTIONS: Record<GraphicsQuality, string> = {
  high: 'Full HD-2D diorama: Tilt-Shift DoF, subtle HDR Bloom, 2K soft shadows & 100% swaying foliage.',
  medium: 'Balanced mobile preset: Tilt-Shift & warm vignette, 1K soft shadows & 55% swaying foliage (Bloom off).',
  low: 'Max 60 FPS Android preset: Post-processing disabled & sparse foliage while keeping warm lighting & shadows.',
};

/**
 * Dark-Espresso & Ornate Gold Display & System Settings Modal (`SettingsModal.ts`).
 * Houses the persisted `Graphics: High / Medium / Low` quality selector alongside
 * Control Mode, Audio, and Fullscreen controls.
 */
export class SettingsModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;

  private readonly gfxBtns: Record<GraphicsQuality, HTMLButtonElement>;
  private readonly gfxDescEl: HTMLElement;
  private readonly ctrlBtns: Record<ControlModeSetting, HTMLButtonElement>;
  private readonly bgmRangeEl: HTMLInputElement;
  private readonly bgmValEl: HTMLSpanElement;
  private readonly sfxRangeEl: HTMLInputElement;
  private readonly sfxValEl: HTMLSpanElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly fsBtn: HTMLButtonElement;
  private readonly statusTextEl: HTMLSpanElement;

  constructor(
    parent: HTMLElement,
    private readonly settings: SettingsManager,
    private readonly callbacks: SettingsModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay hidden';
    this.root.id = 'settings-modal';
    this.root.innerHTML = `
      <div class="inv-window sys-set-window" role="dialog" aria-modal="true" aria-label="Game Settings">
        <div class="inv-header">
          <div class="inv-title-group">
            <span class="inv-crest">🎛️</span>
            <h2 class="inv-title">GAME SETTINGS</h2>
          </div>
          <button class="inv-close-btn" id="sys-close-btn" type="button" title="Close (Esc)">✕</button>
        </div>

        <div class="sys-set-body">
          <section class="auto-set-card sys-set-card">
            <div class="sys-set-row-head">
              <div>
                <div class="auto-set-name">Graphics Quality</div>
                <div class="auto-set-sub">HD-2D diorama post-processing, shadows &amp; foliage density</div>
              </div>
            </div>
            <div class="sys-seg-group" role="radiogroup" aria-label="Graphics Quality">
              <button class="sys-seg-btn" id="sys-gfx-high" data-gfx="high" type="button">High</button>
              <button class="sys-seg-btn" id="sys-gfx-medium" data-gfx="medium" type="button">Medium</button>
              <button class="sys-seg-btn" id="sys-gfx-low" data-gfx="low" type="button">Low</button>
            </div>
            <p class="sys-set-desc" id="sys-gfx-desc"></p>
          </section>

          <section class="auto-set-card sys-set-card">
            <div class="sys-set-row-head">
              <div>
                <div class="auto-set-name">Control Mode</div>
                <div class="auto-set-sub">Switch between automatic detection, PC keyboard/mouse, or mobile touch</div>
              </div>
            </div>
            <div class="sys-seg-group" role="radiogroup" aria-label="Control Mode">
              <button class="sys-seg-btn" id="sys-ctrl-auto" data-ctrl="auto" type="button">Auto</button>
              <button class="sys-seg-btn" id="sys-ctrl-pc" data-ctrl="pc" type="button">PC</button>
              <button class="sys-seg-btn" id="sys-ctrl-mobile" data-ctrl="mobile" type="button">Mobile</button>
            </div>
            <p class="sys-set-desc">
              Desktop Keys: <b>WASD</b> Move · <b>Q/E</b> Camera · <b>1–4</b> Skills · <b>LMB</b> Attack (Hold 0.65s = Charge) · <b>Space</b> Dash · <b>V</b> Jump (+ Attack = Air) · <b>5</b> Potion · <b>Z</b> Auto · <b>G</b> Companion · <b>K</b> Skills · <b>B/I</b> Bag · <b>C</b> Hero · <b>J</b> Quests · <b>M</b> Map · <b>F</b> Interact / Climb
            </p>
          </section>

          <section class="auto-set-card sys-set-card">
            <div class="sys-set-row-head">
              <div>
                <div class="auto-set-name">Audio &amp; Music</div>
                <div class="auto-set-sub">Zone BGM, waterfall ambience &amp; combat/UI sound effects</div>
              </div>
            </div>
            <div class="auto-set-field">
              <div class="auto-set-slider-head">
                <span class="auto-set-label">BGM Volume</span>
                <span class="auto-set-pct" id="sys-bgm-val">55%</span>
              </div>
              <input class="auto-range" id="sys-bgm-range" type="range" min="0" max="100" step="5" value="55" />
            </div>
            <div class="auto-set-field">
              <div class="auto-set-slider-head">
                <span class="auto-set-label">SFX Volume</span>
                <span class="auto-set-pct" id="sys-sfx-val">80%</span>
              </div>
              <input class="auto-range" id="sys-sfx-range" type="range" min="0" max="100" step="5" value="80" />
            </div>
          </section>

          <div class="sys-quick-row">
            <button class="sys-action-btn" id="sys-mute-btn" type="button">🔊 Mute All: Off</button>
            <button class="sys-action-btn" id="sys-fs-btn" type="button">⛶ Fullscreen: Off</button>
          </div>
        </div>

        <div class="inv-footer sys-set-footer">
          <span class="auto-set-status" id="sys-status-text">Saved automatically to browser storage.</span>
          <button class="inv-btn-primary" id="sys-done-btn" type="button">Done</button>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.gfxBtns = {
      high: this.root.querySelector('#sys-gfx-high')!,
      medium: this.root.querySelector('#sys-gfx-medium')!,
      low: this.root.querySelector('#sys-gfx-low')!,
    };
    this.gfxDescEl = this.root.querySelector('#sys-gfx-desc')!;
    this.ctrlBtns = {
      auto: this.root.querySelector('#sys-ctrl-auto')!,
      pc: this.root.querySelector('#sys-ctrl-pc')!,
      mobile: this.root.querySelector('#sys-ctrl-mobile')!,
    };
    this.bgmRangeEl = this.root.querySelector('#sys-bgm-range')!;
    this.bgmValEl = this.root.querySelector('#sys-bgm-val')!;
    this.sfxRangeEl = this.root.querySelector('#sys-sfx-range')!;
    this.sfxValEl = this.root.querySelector('#sys-sfx-val')!;
    this.muteBtn = this.root.querySelector('#sys-mute-btn')!;
    this.fsBtn = this.root.querySelector('#sys-fs-btn')!;
    this.statusTextEl = this.root.querySelector('#sys-status-text')!;

    this.root.querySelector('#sys-close-btn')!.addEventListener('click', () => this.close());
    this.root.querySelector('#sys-done-btn')!.addEventListener('click', () => this.close());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });

    (['high', 'medium', 'low'] as const).forEach((q) => {
      this.gfxBtns[q].addEventListener('click', () => {
        this.settings.setGraphicsQuality(q);
        this.callbacks.onGraphicsQualityChange(q);
        this.render();
        this.statusTextEl.textContent = `Graphics set to ${q.toUpperCase()}.`;
      });
    });

    (['auto', 'pc', 'mobile'] as const).forEach((m) => {
      this.ctrlBtns[m].addEventListener('click', () => {
        this.settings.setControlMode(m);
        this.callbacks.onControlModeChange(m);
        this.render();
        this.statusTextEl.textContent = `Control mode set to ${m.toUpperCase()}.`;
      });
    });

    this.bgmRangeEl.addEventListener('input', () => {
      const pct = Number(this.bgmRangeEl.value);
      const vol = pct / 100;
      this.bgmValEl.textContent = `${pct}%`;
      this.settings.setBgmVolume(vol);
      this.callbacks.onBgmVolumeChange?.(vol);
    });

    this.sfxRangeEl.addEventListener('input', () => {
      const pct = Number(this.sfxRangeEl.value);
      const vol = pct / 100;
      this.sfxValEl.textContent = `${pct}%`;
      this.settings.setSfxVolume(vol);
      this.callbacks.onSfxVolumeChange?.(vol);
    });

    this.muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.updateMuteState(muted);
    });

    this.fsBtn.addEventListener('click', () => {
      this.callbacks.onToggleFullscreen();
    });

    this.render();
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  updateMuteState(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇 Mute All: On' : '🔊 Mute All: Off';
  }

  updateFullscreenState(active: boolean): void {
    this.fsBtn.textContent = active ? '⛶ Fullscreen: On' : '⛶ Fullscreen: Off';
  }

  render(): void {
    const q = this.settings.graphicsQuality;
    (['high', 'medium', 'low'] as const).forEach((key) => {
      const active = key === q;
      this.gfxBtns[key].classList.toggle('is-active', active);
      this.gfxBtns[key].setAttribute('aria-checked', active ? 'true' : 'false');
    });
    this.gfxDescEl.textContent = GRAPHICS_DESCRIPTIONS[q];

    const cm = this.settings.controlMode;
    (['auto', 'pc', 'mobile'] as const).forEach((key) => {
      const active = key === cm;
      this.ctrlBtns[key].classList.toggle('is-active', active);
      this.ctrlBtns[key].setAttribute('aria-checked', active ? 'true' : 'false');
    });

    const bgmPct = Math.round(this.settings.bgmVolume * 100);
    const sfxPct = Math.round(this.settings.sfxVolume * 100);
    this.bgmRangeEl.value = String(bgmPct);
    this.bgmValEl.textContent = `${bgmPct}%`;
    this.sfxRangeEl.value = String(sfxPct);
    this.sfxValEl.textContent = `${sfxPct}%`;
    this.updateMuteState(this.settings.muted);
  }
}
