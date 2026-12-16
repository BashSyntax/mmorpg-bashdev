const GAMEPLAY_TIPS: readonly string[] = [
  'Tip: Press [K] anytime to customize your 3 Active Skills and 2 Passive Skills!',
  'Tip: Defeat the Horned Orc Boss for rare weapons and Orc Horn Plate drops.',
  'Tip: Break an enemy guard gauge to unleash a free FINISH! execution with [K].',
  'Tip: Open your Bag [I] or Character [C] to equip gear and boost ATK and DEF.',
  'Tip: Out of combat, your hero passively regenerates HP and MP.',
];

export interface MobileReadyCallbacks {
  onPlayFullscreen: () => Promise<void>;
  onSkip: () => void;
}

/**
 * Connects to the zero-delay inline `#loading-screen` rendered in `index.html`.
 * Drives real progress updates (`0%` -> `100%`), rotating RPG tips, clean desktop fade-out,
 * and seamless morphing into the Mobile "TAP TO PLAY (FULLSCREEN LANDSCAPE)" button.
 */
export class LoadingScreen {
  private readonly root: HTMLElement | null;
  private readonly barFill: HTMLElement | null;
  private readonly percentEl: HTMLElement | null;
  private readonly statusEl: HTMLElement | null;
  private readonly tipEl: HTMLElement | null;
  private readonly progressSection: HTMLElement | null;
  private readonly mobileCta: HTMLElement | null;
  private readonly playBtn: HTMLButtonElement | null;
  private readonly skipBtn: HTMLButtonElement | null;

  private currentPercent = 0;
  private tipIndex = 0;
  private tipTimer: number | null = null;
  private finished = false;

  constructor() {
    this.root = document.getElementById('loading-screen');
    this.barFill = document.getElementById('ls-bar-fill');
    this.percentEl = document.getElementById('ls-percent');
    this.statusEl = document.getElementById('ls-status');
    this.tipEl = document.getElementById('ls-tip');
    this.progressSection = document.getElementById('ls-progress-section');
    this.mobileCta = document.getElementById('ls-mobile-cta');
    this.playBtn = document.getElementById('ls-play-btn') as HTMLButtonElement | null;
    this.skipBtn = document.getElementById('ls-skip-btn') as HTMLButtonElement | null;

    if (this.tipEl && typeof window !== 'undefined') {
      this.tipTimer = window.setInterval(() => {
        this.tipIndex = (this.tipIndex + 1) % GAMEPLAY_TIPS.length;
        if (this.tipEl) {
          this.tipEl.style.opacity = '0';
          window.setTimeout(() => {
            if (this.tipEl) {
              this.tipEl.textContent = GAMEPLAY_TIPS[this.tipIndex];
              this.tipEl.style.opacity = '1';
            }
          }, 220);
        }
      }, 3400);
    }
  }

  setProgress(percent: number, statusText: string): void {
    if (this.finished) return;
    const clamped = Math.max(this.currentPercent, Math.min(100, Math.round(percent)));
    this.currentPercent = clamped;

    if (this.barFill) {
      this.barFill.style.width = `${Math.max(2, clamped)}%`;
    }
    if (this.percentEl) {
      this.percentEl.textContent = `${clamped}%`;
    }
    if (this.statusEl) {
      this.statusEl.textContent = statusText;
    }
  }

  /**
   * On Mobile devices, morphs the completed progress bar into the
   * "TAP TO PLAY (FULLSCREEN LANDSCAPE)" button on the exact same screen
   * (zero black flash and zero double-overlay).
   */
  transitionToMobilePlayGate(callbacks: MobileReadyCallbacks): void {
    if (this.finished || !this.root) return;
    this.setProgress(100, 'Ready!');

    if (this.progressSection) {
      this.progressSection.classList.add('ls-hidden');
    }
    if (this.mobileCta) {
      this.mobileCta.classList.add('ls-visible');
    }

    const onPlay = async (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      this.playBtn?.removeEventListener('click', onPlay);
      this.skipBtn?.removeEventListener('click', onSkip);
      await callbacks.onPlayFullscreen();
      this.finish();
    };

    const onSkip = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      this.playBtn?.removeEventListener('click', onPlay);
      this.skipBtn?.removeEventListener('click', onSkip);
      callbacks.onSkip();
      this.finish();
    };

    this.playBtn?.addEventListener('click', onPlay);
    this.skipBtn?.addEventListener('click', onSkip);
  }

  /** Smoothly fades out the loading screen (400ms) and removes it from the DOM */
  finish(): void {
    if (this.finished) return;
    this.finished = true;

    if (this.tipTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.tipTimer);
      this.tipTimer = null;
    }

    if (!this.root) return;
    this.root.classList.add('ls-fade-out');
    const el = this.root;
    window.setTimeout(() => {
      el.remove();
    }, 420);
  }
}
