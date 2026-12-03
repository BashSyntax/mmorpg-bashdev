import {
  AUTO_THRESHOLD_MAX,
  AUTO_THRESHOLD_MIN,
  AUTO_THRESHOLD_STEP,
  HP_POTION_OPTIONS,
  MP_POTION_OPTIONS,
  type AutoSettingsConfig,
  type HpPotionPreference,
  type MpPotionPreference,
} from '../systems/AutoSettings';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { renderIconHtml } from './IconMapper';

export interface AutoSettingsModalCallbacks {
  onSettingsChanged?: (settings: AutoSettingsConfig) => void;
  onClose: () => void;
}

/**
 * Dark-Espresso & Ornate Gold Auto-Battle & Auto-Potion Configuration Modal.
 * Configures exact HP/MP potions, 10%–90% (5% step) thresholds, and combat behavior toggles,
 * persisted immediately inside `aetheria_mmorpg_save_v1`.
 */
export class AutoSettingsModal {
  private readonly root: HTMLDivElement;
  private isOpen = false;

  private readonly hpToggleBtn: HTMLButtonElement;
  private readonly hpSelectEl: HTMLSelectElement;
  private readonly hpRangeEl: HTMLInputElement;
  private readonly hpValEl: HTMLSpanElement;
  private readonly hpMinusBtn: HTMLButtonElement;
  private readonly hpPlusBtn: HTMLButtonElement;
  private readonly hpCardEl: HTMLElement;

  private readonly mpToggleBtn: HTMLButtonElement;
  private readonly mpSelectEl: HTMLSelectElement;
  private readonly mpRangeEl: HTMLInputElement;
  private readonly mpValEl: HTMLSpanElement;
  private readonly mpMinusBtn: HTMLButtonElement;
  private readonly mpPlusBtn: HTMLButtonElement;
  private readonly mpCardEl: HTMLElement;

  private readonly skillsToggleBtn: HTMLButtonElement;
  private readonly lootToggleBtn: HTMLButtonElement;
  private readonly retaliateToggleBtn: HTMLButtonElement;
  private readonly manualPotToggleBtn: HTMLButtonElement;
  private readonly statusTextEl: HTMLSpanElement;

  constructor(
    parent: HTMLElement,
    private readonly progression: ProgressionSystem,
    private readonly callbacks: AutoSettingsModalCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay hidden';
    this.root.id = 'auto-settings-modal';
    this.root.innerHTML = `
      <div class="inv-window auto-set-window" role="dialog" aria-modal="true" aria-label="Auto-Battle Settings">
        <div class="inv-header auto-set-header">
          <div class="inv-title-group">
            <span class="inv-crest">⚙️</span>
            <h2 class="inv-title">AUTO-BATTLE SETTINGS</h2>
          </div>
          <button class="inv-close-btn" id="as-close-btn" type="button" title="Close (Esc)">✕</button>
        </div>

        <div class="auto-set-body">
          <!-- LEFT COLUMN: AUTO-HP & AUTO-MP POTION CARDS -->
          <div class="auto-set-col">
            <div class="inv-section-label">AUTO-POTION TRIGGERS</div>

            <!-- AUTO-HP POTION CARD -->
            <section class="auto-set-card card-hp" id="as-hp-card">
              <div class="auto-set-card-head">
                <div class="auto-set-card-title">
                  ${renderIconHtml('health_potion', 'auto-set-icon')}
                  <div>
                    <div class="auto-set-name">Auto-HP Potion</div>
                    <div class="auto-set-sub">Drink when HP drops to or below threshold</div>
                  </div>
                </div>
                <button class="auto-switch" id="as-hp-toggle" type="button" role="switch" aria-checked="true">
                  <span class="auto-switch-thumb"></span>
                  <span class="auto-switch-lbl">ON</span>
                </button>
              </div>

              <div class="auto-set-field">
                <label class="auto-set-label" for="as-hp-select">HP Potion</label>
                <select class="auto-set-select" id="as-hp-select"></select>
              </div>

              <div class="auto-set-field">
                <div class="auto-set-slider-head">
                  <span class="auto-set-label">HP Threshold</span>
                  <span class="auto-set-pct pct-hp" id="as-hp-val">50%</span>
                </div>
                <div class="auto-set-stepper-row">
                  <button class="auto-step-btn" id="as-hp-minus" type="button" aria-label="Decrease HP threshold">−</button>
                  <input
                    class="auto-range range-hp"
                    id="as-hp-range"
                    type="range"
                    min="${AUTO_THRESHOLD_MIN}"
                    max="${AUTO_THRESHOLD_MAX}"
                    step="${AUTO_THRESHOLD_STEP}"
                    value="50"
                  />
                  <button class="auto-step-btn" id="as-hp-plus" type="button" aria-label="Increase HP threshold">+</button>
                </div>
              </div>
            </section>

            <!-- AUTO-MP POTION CARD -->
            <section class="auto-set-card card-mp" id="as-mp-card">
              <div class="auto-set-card-head">
                <div class="auto-set-card-title">
                  ${renderIconHtml('mana_potion', 'auto-set-icon')}
                  <div>
                    <div class="auto-set-name">Auto-MP Potion</div>
                    <div class="auto-set-sub">Drink when MP drops to or below threshold</div>
                  </div>
                </div>
                <button class="auto-switch" id="as-mp-toggle" type="button" role="switch" aria-checked="true">
                  <span class="auto-switch-thumb"></span>
                  <span class="auto-switch-lbl">ON</span>
                </button>
              </div>

              <div class="auto-set-field">
                <label class="auto-set-label" for="as-mp-select">MP Potion</label>
                <select class="auto-set-select" id="as-mp-select"></select>
              </div>

              <div class="auto-set-field">
                <div class="auto-set-slider-head">
                  <span class="auto-set-label">MP Threshold</span>
                  <span class="auto-set-pct pct-mp" id="as-mp-val">30%</span>
                </div>
                <div class="auto-set-stepper-row">
                  <button class="auto-step-btn" id="as-mp-minus" type="button" aria-label="Decrease MP threshold">−</button>
                  <input
                    class="auto-range range-mp"
                    id="as-mp-range"
                    type="range"
                    min="${AUTO_THRESHOLD_MIN}"
                    max="${AUTO_THRESHOLD_MAX}"
                    step="${AUTO_THRESHOLD_STEP}"
                    value="30"
                  />
                  <button class="auto-step-btn" id="as-mp-plus" type="button" aria-label="Increase MP threshold">+</button>
                </div>
              </div>
            </section>
          </div>

          <!-- RIGHT COLUMN: COMBAT BEHAVIOR TOGGLES -->
          <div class="auto-set-col">
            <div class="inv-section-label">COMBAT BEHAVIOR</div>

            <div class="auto-set-toggle-list">
              <div class="auto-toggle-row">
                <div class="auto-toggle-info">
                  <div class="auto-toggle-title">⚔️ Auto-Use Active Skills</div>
                  <div class="auto-toggle-desc">Weave unlocked class skills &amp; Support heals automatically.</div>
                </div>
                <button class="auto-switch" id="as-skills-toggle" type="button" role="switch" aria-checked="true">
                  <span class="auto-switch-thumb"></span>
                  <span class="auto-switch-lbl">ON</span>
                </button>
              </div>

              <div class="auto-toggle-row">
                <div class="auto-toggle-info">
                  <div class="auto-toggle-title">💰 Auto-Loot After Kill</div>
                  <div class="auto-toggle-desc">Automatically gather nearby Gold and drops after defeating foes.</div>
                </div>
                <button class="auto-switch" id="as-loot-toggle" type="button" role="switch" aria-checked="true">
                  <span class="auto-switch-thumb"></span>
                  <span class="auto-switch-lbl">ON</span>
                </button>
              </div>

              <div class="auto-toggle-row">
                <div class="auto-toggle-info">
                  <div class="auto-toggle-title">🛡️ Auto-Retaliate When Hit</div>
                  <div class="auto-toggle-desc">Counter-attack monsters that strike you during Auto-Combat.</div>
                </div>
                <button class="auto-switch" id="as-retaliate-toggle" type="button" role="switch" aria-checked="true">
                  <span class="auto-switch-thumb"></span>
                  <span class="auto-switch-lbl">ON</span>
                </button>
              </div>

              <div class="auto-toggle-row">
                <div class="auto-toggle-info">
                  <div class="auto-toggle-title">🧪 Auto-Potion in Manual Play</div>
                  <div class="auto-toggle-desc">Use configured HP/MP potions even when AUTO mode is OFF.</div>
                </div>
                <button class="auto-switch" id="as-manual-pot-toggle" type="button" role="switch" aria-checked="false">
                  <span class="auto-switch-thumb"></span>
                  <span class="auto-switch-lbl">OFF</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="inv-footer auto-set-footer">
          <button class="auto-reset-btn" id="as-reset-btn" type="button">↺ Reset Defaults</button>
          <span class="auto-set-status" id="as-status-text">Saved automatically to character profile</span>
          <button class="auto-done-btn" id="as-done-btn" type="button">Done</button>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.hpCardEl = this.root.querySelector('#as-hp-card')!;
    this.hpToggleBtn = this.root.querySelector('#as-hp-toggle')!;
    this.hpSelectEl = this.root.querySelector('#as-hp-select')!;
    this.hpRangeEl = this.root.querySelector('#as-hp-range')!;
    this.hpValEl = this.root.querySelector('#as-hp-val')!;
    this.hpMinusBtn = this.root.querySelector('#as-hp-minus')!;
    this.hpPlusBtn = this.root.querySelector('#as-hp-plus')!;

    this.mpCardEl = this.root.querySelector('#as-mp-card')!;
    this.mpToggleBtn = this.root.querySelector('#as-mp-toggle')!;
    this.mpSelectEl = this.root.querySelector('#as-mp-select')!;
    this.mpRangeEl = this.root.querySelector('#as-mp-range')!;
    this.mpValEl = this.root.querySelector('#as-mp-val')!;
    this.mpMinusBtn = this.root.querySelector('#as-mp-minus')!;
    this.mpPlusBtn = this.root.querySelector('#as-mp-plus')!;

    this.skillsToggleBtn = this.root.querySelector('#as-skills-toggle')!;
    this.lootToggleBtn = this.root.querySelector('#as-loot-toggle')!;
    this.retaliateToggleBtn = this.root.querySelector('#as-retaliate-toggle')!;
    this.manualPotToggleBtn = this.root.querySelector('#as-manual-pot-toggle')!;
    this.statusTextEl = this.root.querySelector('#as-status-text')!;

    this.bindEvents();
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
  }

  private applyPatch(patch: Partial<AutoSettingsConfig>, statusMsg?: string): void {
    const updated = this.progression.updateAutoSettings(patch);
    this.render();
    if (statusMsg) {
      this.statusTextEl.textContent = statusMsg;
    }
    this.callbacks.onSettingsChanged?.(updated);
  }

  private bindEvents(): void {
    const handleClose = () => {
      this.close();
      this.callbacks.onClose();
    };

    this.root.querySelector('#as-close-btn')!.addEventListener('click', handleClose);
    this.root.querySelector('#as-done-btn')!.addEventListener('click', handleClose);
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) handleClose();
    });

    // Auto-HP controls
    this.hpToggleBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings();
      const next = !cur.autoHpEnabled;
      this.applyPatch({ autoHpEnabled: next }, `Auto-HP Potion ${next ? 'Enabled' : 'Disabled'}`);
    });

    this.hpSelectEl.addEventListener('change', () => {
      const val = this.hpSelectEl.value as HpPotionPreference;
      this.applyPatch({ hpPotionId: val }, 'Updated HP Potion priority');
    });

    this.hpRangeEl.addEventListener('input', () => {
      const pct = Number(this.hpRangeEl.value);
      this.applyPatch({ hpThresholdPct: pct }, `Auto-HP triggers at ≤ ${pct}% HP`);
    });

    this.hpMinusBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings().hpThresholdPct;
      const next = Math.max(AUTO_THRESHOLD_MIN, cur - AUTO_THRESHOLD_STEP);
      this.applyPatch({ hpThresholdPct: next }, `Auto-HP triggers at ≤ ${next}% HP`);
    });

    this.hpPlusBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings().hpThresholdPct;
      const next = Math.min(AUTO_THRESHOLD_MAX, cur + AUTO_THRESHOLD_STEP);
      this.applyPatch({ hpThresholdPct: next }, `Auto-HP triggers at ≤ ${next}% HP`);
    });

    // Auto-MP controls
    this.mpToggleBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings();
      const next = !cur.autoMpEnabled;
      this.applyPatch({ autoMpEnabled: next }, `Auto-MP Potion ${next ? 'Enabled' : 'Disabled'}`);
    });

    this.mpSelectEl.addEventListener('change', () => {
      const val = this.mpSelectEl.value as MpPotionPreference;
      this.applyPatch({ mpPotionId: val }, 'Updated MP Potion priority');
    });

    this.mpRangeEl.addEventListener('input', () => {
      const pct = Number(this.mpRangeEl.value);
      this.applyPatch({ mpThresholdPct: pct }, `Auto-MP triggers at ≤ ${pct}% MP`);
    });

    this.mpMinusBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings().mpThresholdPct;
      const next = Math.max(AUTO_THRESHOLD_MIN, cur - AUTO_THRESHOLD_STEP);
      this.applyPatch({ mpThresholdPct: next }, `Auto-MP triggers at ≤ ${next}% MP`);
    });

    this.mpPlusBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings().mpThresholdPct;
      const next = Math.min(AUTO_THRESHOLD_MAX, cur + AUTO_THRESHOLD_STEP);
      this.applyPatch({ mpThresholdPct: next }, `Auto-MP triggers at ≤ ${next}% MP`);
    });

    // Combat toggles
    this.skillsToggleBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings();
      const next = !cur.autoUseSkills;
      this.applyPatch({ autoUseSkills: next }, `Auto-Use Active Skills ${next ? 'ON' : 'OFF'}`);
    });

    this.lootToggleBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings();
      const next = !cur.autoLoot;
      this.applyPatch({ autoLoot: next }, `Auto-Loot After Kill ${next ? 'ON' : 'OFF'}`);
    });

    this.retaliateToggleBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings();
      const next = !cur.autoRetaliate;
      this.applyPatch({ autoRetaliate: next }, `Auto-Retaliate When Hit ${next ? 'ON' : 'OFF'}`);
    });

    this.manualPotToggleBtn.addEventListener('click', () => {
      const cur = this.progression.getAutoSettings();
      const next = !cur.useAutoPotionInManual;
      this.applyPatch(
        { useAutoPotionInManual: next },
        next ? 'Auto-Potion active during Manual & Auto play' : 'Auto-Potion active during Auto play only',
      );
    });

    this.root.querySelector('#as-reset-btn')!.addEventListener('click', () => {
      const updated = this.progression.resetAutoSettings();
      this.render();
      this.statusTextEl.textContent = 'Restored default Auto-Battle settings';
      this.callbacks.onSettingsChanged?.(updated);
    });
  }

  private setSwitchState(btn: HTMLButtonElement, checked: boolean): void {
    btn.classList.toggle('is-on', checked);
    btn.setAttribute('aria-checked', checked ? 'true' : 'false');
    const lbl = btn.querySelector('.auto-switch-lbl');
    if (lbl) lbl.textContent = checked ? 'ON' : 'OFF';
  }

  render(): void {
    const cfg = this.progression.getAutoSettings();

    // Populate potion selectors with live stock counts
    const hpTotal = this.progression.getTotalHealthPotionCount();
    this.hpSelectEl.innerHTML = HP_POTION_OPTIONS.map((opt) => {
      const count = opt.itemId ? this.progression.getItemCount(opt.itemId) : hpTotal;
      const suffix = opt.itemId ? ` (x${count})` : ` (Total x${count})`;
      return `<option value="${opt.value}"${cfg.hpPotionId === opt.value ? ' selected' : ''}>${opt.label}${suffix}</option>`;
    }).join('');

    const mpTotal = this.progression.getTotalManaPotionCount();
    this.mpSelectEl.innerHTML = MP_POTION_OPTIONS.map((opt) => {
      const count = opt.itemId ? this.progression.getItemCount(opt.itemId) : mpTotal;
      const suffix = opt.itemId ? ` (x${count})` : ` (Total x${count})`;
      return `<option value="${opt.value}"${cfg.mpPotionId === opt.value ? ' selected' : ''}>${opt.label}${suffix}</option>`;
    }).join('');

    this.setSwitchState(this.hpToggleBtn, cfg.autoHpEnabled);
    this.hpCardEl.classList.toggle('is-disabled', !cfg.autoHpEnabled);
    this.hpRangeEl.value = `${cfg.hpThresholdPct}`;
    this.hpValEl.textContent = `${cfg.hpThresholdPct}%`;
    this.hpRangeEl.disabled = !cfg.autoHpEnabled;
    this.hpSelectEl.disabled = !cfg.autoHpEnabled;
    this.hpMinusBtn.disabled = !cfg.autoHpEnabled || cfg.hpThresholdPct <= AUTO_THRESHOLD_MIN;
    this.hpPlusBtn.disabled = !cfg.autoHpEnabled || cfg.hpThresholdPct >= AUTO_THRESHOLD_MAX;

    this.setSwitchState(this.mpToggleBtn, cfg.autoMpEnabled);
    this.mpCardEl.classList.toggle('is-disabled', !cfg.autoMpEnabled);
    this.mpRangeEl.value = `${cfg.mpThresholdPct}`;
    this.mpValEl.textContent = `${cfg.mpThresholdPct}%`;
    this.mpRangeEl.disabled = !cfg.autoMpEnabled;
    this.mpSelectEl.disabled = !cfg.autoMpEnabled;
    this.mpMinusBtn.disabled = !cfg.autoMpEnabled || cfg.mpThresholdPct <= AUTO_THRESHOLD_MIN;
    this.mpPlusBtn.disabled = !cfg.autoMpEnabled || cfg.mpThresholdPct >= AUTO_THRESHOLD_MAX;

    this.setSwitchState(this.skillsToggleBtn, cfg.autoUseSkills);
    this.setSwitchState(this.lootToggleBtn, cfg.autoLoot);
    this.setSwitchState(this.retaliateToggleBtn, cfg.autoRetaliate);
    this.setSwitchState(this.manualPotToggleBtn, cfg.useAutoPotionInManual);
  }

  dispose(): void {
    this.root.remove();
  }
}
