import { detectTouchDevice } from '../systems/Settings';

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type WebkitElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
};

export function isDocumentFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    window.matchMedia?.('(display-mode: standalone)').matches
  );
}

export function isLandscapeViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= window.innerHeight;
}

/**
 * Requests Fullscreen on `document.documentElement` (with WebKit fallback)
 * and immediately attempts to lock orientation to landscape.
 * Must be called directly inside a user gesture handler.
 */
export async function enterFullscreenAndLandscape(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  let entered = isDocumentFullscreen();

  const rootEl = document.documentElement as WebkitElement;
  if (!entered) {
    try {
      if (typeof rootEl.requestFullscreen === 'function') {
        await rootEl.requestFullscreen();
        entered = true;
      } else if (typeof rootEl.webkitRequestFullscreen === 'function') {
        await rootEl.webkitRequestFullscreen();
        entered = true;
      }
    } catch {
      // Browser blocked or doesn't support Fullscreen API (e.g. iOS Safari)
    }
  }

  try {
    const orientation = screen.orientation as LockableOrientation | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock unsupported (iOS Safari / desktop browsers) — fail gracefully
  }

  return entered || isDocumentFullscreen();
}

/**
 * Toggles Fullscreen (+ Landscape lock on enter) for both PC and Mobile HUD buttons.
 */
export async function toggleFullscreenLandscape(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;

  if (isDocumentFullscreen()) {
    try {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // ignore exit errors
    }
    return false;
  }

  return enterFullscreenAndLandscape();
}

export interface MobileFullscreenGateCallbacks {
  onUnlockAudio: () => void;
  onViewportChanged: () => void;
}

/**
 * Sleek RPG-styled one-tap Mobile Fullscreen + Landscape Gate.
 * Appears on mobile/touch devices whenever not in fullscreen landscape so a single
 * user gesture enters fullscreen, locks landscape orientation, unlocks Web Audio,
 * and resizes the Three.js canvas cleanly.
 */
export class MobileFullscreenGate {
  private readonly root: HTMLDivElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly subText: HTMLParagraphElement;

  private isTouchDevice: boolean;
  private isMobileMode = false;
  private startupSuppressed = true;
  private bypassedManually = false;
  private hadFullscreenSupport = false;
  private visible = false;

  constructor(
    parent: HTMLElement,
    private readonly callbacks: MobileFullscreenGateCallbacks,
  ) {
    this.isTouchDevice = detectTouchDevice();

    this.root = document.createElement('div');
    this.root.className = 'mobile-fs-gate hidden';
    this.root.id = 'mobile-fullscreen-gate';
    this.root.innerHTML = `
      <div class="mobile-fs-card">
        <div class="mobile-fs-ornament">✦ AETHERIA ✦</div>
        <h2 class="mobile-fs-title">HD-2D ACTION MMORPG</h2>
        <p class="mobile-fs-sub" id="mobile-fs-sub">
          Enter fullscreen landscape mode for crisp controls and maximum battlefield view.
        </p>
        <button class="mobile-fs-play-btn" id="mobile-fs-play-btn" type="button">
          <span class="mobile-fs-icon">⛶</span>
          <span>TAP TO PLAY (FULLSCREEN LANDSCAPE)</span>
        </button>
        <button class="mobile-fs-skip-btn" id="mobile-fs-skip-btn" type="button">
          Continue without fullscreen
        </button>
      </div>
    `;

    parent.appendChild(this.root);

    this.playBtn = this.root.querySelector('#mobile-fs-play-btn')!;
    this.skipBtn = this.root.querySelector('#mobile-fs-skip-btn')!;
    this.subText = this.root.querySelector('#mobile-fs-sub')!;

    this.playBtn.addEventListener('click', this.onPlayTap);
    this.skipBtn.addEventListener('click', this.onSkipTap);

    document.addEventListener('fullscreenchange', this.onEnvironmentChange);
    document.addEventListener('webkitfullscreenchange', this.onEnvironmentChange);
    window.addEventListener('orientationchange', this.onEnvironmentChange);
    window.addEventListener('resize', this.onEnvironmentChange);
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /** Whether the initial LoadingScreen should morph into the Mobile Fullscreen CTA at 100% */
  shouldShowOnStartup(): boolean {
    this.isTouchDevice = detectTouchDevice();
    if (!this.isTouchDevice || !this.isMobileMode) return false;
    const inFullscreen = isDocumentFullscreen() || isStandaloneDisplayMode();
    const inLandscape = isLandscapeViewport();
    return !(inFullscreen && inLandscape);
  }

  /** Called once the initial LoadingScreen finishes or hands off from its integrated Play button */
  completeStartupHandoff(enteredFullscreen: boolean, skipped = false): void {
    this.startupSuppressed = false;
    if (enteredFullscreen) {
      this.hadFullscreenSupport = true;
      this.bypassedManually = false;
    } else if (skipped) {
      this.bypassedManually = true;
    } else {
      // Browser doesn't support Fullscreen API (e.g. iOS Safari) — don't immediately re-gate
      this.bypassedManually = true;
    }
    this.evaluateVisibility();
  }

  setMobileMode(isMobile: boolean): void {
    this.isMobileMode = isMobile;
    this.isTouchDevice = detectTouchDevice();
    this.evaluateVisibility();
  }

  private onPlayTap = async (e: Event): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();

    // 1. Unlock / resume Web Audio immediately inside the user gesture
    this.callbacks.onUnlockAudio();

    // 2. Request Fullscreen + lock screen orientation to landscape
    const enteredFs = await enterFullscreenAndLandscape();
    if (enteredFs) {
      this.hadFullscreenSupport = true;
      this.bypassedManually = false;
    } else {
      // On browsers without Fullscreen API (e.g. iOS Safari), let the player proceed cleanly
      this.bypassedManually = true;
    }

    // 3. Hide gate & immediately resize Three.js renderer + camera (with 100ms transition check)
    this.setVisible(false);
    this.callbacks.onViewportChanged();
    window.setTimeout(() => {
      this.callbacks.onViewportChanged();
    }, 100);
  };

  private onSkipTap = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    this.callbacks.onUnlockAudio();
    this.bypassedManually = true;
    this.setVisible(false);
    this.callbacks.onViewportChanged();
  };

  private onEnvironmentChange = (): void => {
    // If the user was in fullscreen on a touch device and swiped out, allow gate to re-appear
    if (this.hadFullscreenSupport && !isDocumentFullscreen()) {
      this.bypassedManually = false;
    }
    this.evaluateVisibility();
  };

  evaluateVisibility(): void {
    // Suppress while initial LoadingScreen owns the viewport (zero double-overlay!)
    if (this.startupSuppressed) {
      this.setVisible(false);
      return;
    }

    // Only gate actual touch/mobile devices (never block a desktop user previewing Mobile mode)
    if (!this.isTouchDevice || !this.isMobileMode) {
      this.setVisible(false);
      return;
    }

    const inFullscreen = isDocumentFullscreen() || isStandaloneDisplayMode();
    const inLandscape = isLandscapeViewport();

    if (inFullscreen && inLandscape) {
      this.setVisible(false);
      return;
    }

    if (this.bypassedManually && inLandscape) {
      this.setVisible(false);
      return;
    }

    // Update contextual subtitle based on whether user is in portrait or exited fullscreen
    this.subText.textContent = !inLandscape
      ? 'Tap below to lock Landscape orientation and hide the browser bar.'
      : 'Tap below to enter Fullscreen mode with zero address bar.';

    this.setVisible(true);
  }

  private setVisible(show: boolean): void {
    this.visible = show;
    this.root.classList.toggle('hidden', !show);
  }

  dispose(): void {
    document.removeEventListener('fullscreenchange', this.onEnvironmentChange);
    document.removeEventListener('webkitfullscreenchange', this.onEnvironmentChange);
    window.removeEventListener('orientationchange', this.onEnvironmentChange);
    window.removeEventListener('resize', this.onEnvironmentChange);
    this.root.remove();
  }
}
