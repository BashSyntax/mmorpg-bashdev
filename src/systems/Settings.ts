export type ControlModeSetting = 'auto' | 'pc' | 'mobile';
export type ResolvedControlMode = 'pc' | 'mobile';
export type GraphicsQuality = 'high' | 'medium' | 'low';
export type CompanionSetting = 'off' | 'cleric' | 'knight';

export const SETTINGS_STORAGE_KEY = 'aetheria_settings_v1';

interface SerializedSettingsV1 {
  version: 1;
  controlMode: ControlModeSetting;
  graphicsQuality?: GraphicsQuality;
  companionMode?: CompanionSetting;
  bgmVolume?: number;
  sfxVolume?: number;
  muted?: boolean;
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
 * Persisted player settings manager (Control Mode: 'auto' | 'pc' | 'mobile',
 * Graphics Quality: 'high' | 'medium' | 'low').
 */
export class SettingsManager {
  private _controlMode: ControlModeSetting = 'auto';
  private _graphicsQuality: GraphicsQuality = 'high';
  private _companionMode: CompanionSetting = 'off';
  private _bgmVolume = 0.55;
  private _sfxVolume = 0.8;
  private _muted = false;
  private _detectedTouch: boolean;
  private readonly listeners = new Set<(resolved: ResolvedControlMode, setting: ControlModeSetting) => void>();
  private readonly graphicsListeners = new Set<(quality: GraphicsQuality) => void>();
  private readonly companionListeners = new Set<(mode: CompanionSetting) => void>();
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

  get graphicsQuality(): GraphicsQuality {
    return this._graphicsQuality;
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    if (this._graphicsQuality === quality) return;
    this._graphicsQuality = quality;
    this.save();
    this.emitGraphics();
  }

  cycleGraphicsQuality(): GraphicsQuality {
    const order: readonly GraphicsQuality[] = ['high', 'medium', 'low'];
    const idx = order.indexOf(this._graphicsQuality);
    const next = order[(idx + 1) % order.length];
    this.setGraphicsQuality(next);
    return next;
  }

  onChange(
    listener: (resolved: ResolvedControlMode, setting: ControlModeSetting) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get companionMode(): CompanionSetting {
    return this._companionMode;
  }

  setCompanionMode(mode: CompanionSetting): void {
    if (this._companionMode === mode) return;
    this._companionMode = mode;
    this.save();
    for (const fn of this.companionListeners) {
      fn(this._companionMode);
    }
  }

  cycleCompanionMode(): CompanionSetting {
    const order: readonly CompanionSetting[] = ['off', 'cleric', 'knight'];
    const idx = order.indexOf(this._companionMode);
    const next = order[(idx + 1) % order.length];
    this.setCompanionMode(next);
    return next;
  }

  get bgmVolume(): number {
    return this._bgmVolume;
  }

  setBgmVolume(vol: number): void {
    this._bgmVolume = Math.max(0, Math.min(1, vol));
    this.save();
  }

  get sfxVolume(): number {
    return this._sfxVolume;
  }

  setSfxVolume(vol: number): void {
    this._sfxVolume = Math.max(0, Math.min(1, vol));
    this.save();
  }

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    this.save();
  }

  onCompanionChange(listener: (mode: CompanionSetting) => void): () => void {
    this.companionListeners.add(listener);
    return () => this.companionListeners.delete(listener);
  }

  onGraphicsChange(listener: (quality: GraphicsQuality) => void): () => void {
    this.graphicsListeners.add(listener);
    return () => this.graphicsListeners.delete(listener);
  }

  private emit(): void {
    const resolved = this.resolvedControlMode;
    for (const fn of this.listeners) {
      fn(resolved, this._controlMode);
    }
  }

  private emitGraphics(): void {
    for (const fn of this.graphicsListeners) {
      fn(this._graphicsQuality);
    }
  }

  save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload: SerializedSettingsV1 = {
        version: 1,
        controlMode: this._controlMode,
        graphicsQuality: this._graphicsQuality,
        companionMode: this._companionMode,
        bgmVolume: this._bgmVolume,
        sfxVolume: this._sfxVolume,
        muted: this._muted,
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
      if (
        parsed.graphicsQuality === 'high' ||
        parsed.graphicsQuality === 'medium' ||
        parsed.graphicsQuality === 'low'
      ) {
        this._graphicsQuality = parsed.graphicsQuality;
      }
      if (
        parsed.companionMode === 'off' ||
        parsed.companionMode === 'cleric' ||
        parsed.companionMode === 'knight'
      ) {
        this._companionMode = parsed.companionMode;
      }
      if (typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)) {
        this._bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
      }
      if (typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)) {
        this._sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
      }
      if (typeof parsed.muted === 'boolean') {
        this._muted = parsed.muted;
      }
    } catch {
      // Ignore corrupt settings
    }
  }

  dispose(): void {
    this.mediaQuery?.removeEventListener?.('change', this.onPointerMediaChange);
  }
}
