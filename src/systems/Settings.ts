export type ControlModeSetting = 'auto' | 'pc' | 'mobile';
export type ResolvedControlMode = 'pc' | 'mobile';

export const SETTINGS_STORAGE_KEY = 'aetheria_settings_v1';

interface SerializedSettingsV1 {
  version: 1;
  controlMode: ControlModeSetting;
}

/**
 * Detects whether the current device primarily uses touch / coarse pointer input.
 */
export function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const touchPoints =
    typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  return coarsePointer || touchPoints;
}

/**
 * Persisted player settings manager (Control Mode: 'auto' | 'pc' | 'mobile').
 */
export class SettingsManager {
  private _controlMode: ControlModeSetting = 'auto';
  private _detectedTouch: boolean;
  private readonly listeners = new Set<(resolved: ResolvedControlMode, setting: ControlModeSetting) => void>();
  private mediaQuery: MediaQueryList | null = null;

  constructor(loadFromStorage = true) {
    this._detectedTouch = detectTouchDevice();

    if (loadFromStorage) {
      this.load();
    }

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mediaQuery = window.matchMedia('(pointer: coarse)');
      this.mediaQuery.addEventListener?.('change', this.onPointerMediaChange);
    }
  }

  private onPointerMediaChange = (): void => {
    const nextDetected = detectTouchDevice();
    if (nextDetected !== this._detectedTouch) {
      this._detectedTouch = nextDetected;
      if (this._controlMode === 'auto') {
        this.emit();
      }
    }
  };

  get controlMode(): ControlModeSetting {
    return this._controlMode;
  }

  get resolvedControlMode(): ResolvedControlMode {
    if (this._controlMode === 'auto') {
      return this._detectedTouch ? 'mobile' : 'pc';
    }
    return this._controlMode;
  }

  get isMobileMode(): boolean {
    return this.resolvedControlMode === 'mobile';
  }

  setControlMode(mode: ControlModeSetting): void {
    if (this._controlMode === mode) return;
    this._controlMode = mode;
    this.save();
    this.emit();
  }

  cycleControlMode(): ControlModeSetting {
    const order: readonly ControlModeSetting[] = ['auto', 'pc', 'mobile'];
    const idx = order.indexOf(this._controlMode);
    const next = order[(idx + 1) % order.length];
    this.setControlMode(next);
    return next;
  }

  onChange(
    listener: (resolved: ResolvedControlMode, setting: ControlModeSetting) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const resolved = this.resolvedControlMode;
    for (const fn of this.listeners) {
      fn(resolved, this._controlMode);
    }
  }

  save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload: SerializedSettingsV1 = {
        version: 1,
        controlMode: this._controlMode,
      };
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore private-mode / storage quota failures
    }
  }

  load(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SerializedSettingsV1>;
      if (
        parsed.controlMode === 'auto' ||
        parsed.controlMode === 'pc' ||
        parsed.controlMode === 'mobile'
      ) {
        this._controlMode = parsed.controlMode;
      }
    } catch {
      // Ignore corrupt settings
    }
  }

  dispose(): void {
    this.mediaQuery?.removeEventListener?.('change', this.onPointerMediaChange);
  }
}
