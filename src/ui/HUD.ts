import * as THREE from 'three';
import type { GameAssets } from '../assets/PixelArtGenerator';
import type { Engine } from '../core/Engine';
import type { Player } from '../entities/Player';
import type { Enemy } from '../entities/Enemy';
import type { WorldNPC } from '../entities/NPC';
import type { FloatingNumberEvent } from '../combat/CombatSystem';
import type { DayNightState, TimePhaseId } from '../systems/DayNightCycle';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import type { QuestSystem } from '../systems/QuestSystem';
import type { AutoNavHudState } from '../systems/AutoNavigationSystem';
import type { WorldManager } from '../world/WorldManager';
import type { NearbyLadderInfo } from '../world/ElevationSystem';
import {
  AUTO_GRID_COLS,
  AUTO_GRID_MAX_ROWS,
  AUTO_GRID_SIZE,
  CUSTOM_QS_MAX_PC,
  CUSTOM_QS_MIN,
  inferItemResourceType,
  type AutoSlotEntry,
} from '../systems/AutoSettings';
import { getItemDef } from '../systems/Items';
import type {
  ControlModeSetting,
  GraphicsQuality,
  ResolvedControlMode,
} from '../systems/Settings';
import {
  getScaledPassiveEffects,
  getSkillDef,
  MAX_SKILL_LEVEL,
  type PlayerClass,
} from '../systems/SkillsSystem';
import { applyIconToElement, renderIconHtml } from './IconMapper';
import { Minimap, type MinimapBossInfo } from './Minimap';

const TIME_PHASE_ICONS: Record<TimePhaseId, string> = {
  day: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="4.5"/><line x1="12" y1="19.5" x2="12" y2="22"/><line x1="2" y1="12" x2="4.5" y2="12"/><line x1="19.5" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="6.7" y2="6.7"/><line x1="17.3" y1="17.3" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="17.3" y2="6.7"/><line x1="6.7" y1="17.3" x2="4.9" y2="19.1"/></g></svg>`,
  sunset: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16a7 7 0 0 1 14 0" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="2.5" y1="18.5" x2="21.5" y2="18.5"/><line x1="6" y1="21.5" x2="18" y2="21.5"/><line x1="12" y1="4" x2="12" y2="6.5"/><line x1="5.2" y1="7.5" x2="6.9" y2="9.2"/><line x1="18.8" y1="7.5" x2="17.1" y2="9.2"/></g></svg>`,
  night: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" fill="currentColor"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/><circle cx="14.5" cy="4.2" r="0.85" fill="currentColor"/></svg>`,
  morning: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17a6 6 0 0 1 12 0" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="19.5" x2="21" y2="19.5"/><line x1="12" y1="3.5" x2="12" y2="7"/><polyline points="9.5 6 12 3.5 14.5 6" fill="none"/><line x1="4.8" y1="10.2" x2="6.8" y2="11.4"/><line x1="19.2" y1="10.2" x2="17.2" y2="11.4"/></g></svg>`,
};

const CONTROL_MODE_CYCLE: readonly ControlModeSetting[] = ['auto', 'pc', 'mobile'];

interface FloatingItem {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  age: number;
  duration: number;
  riseSpeed: number;
}

interface SkillSlotUI {
  btn: HTMLButtonElement;
  icon: HTMLElement;
  name: HTMLSpanElement;
  mp: HTMLSpanElement;
  lvl: HTMLSpanElement;
  cdSweep: HTMLDivElement;
  cdText: HTMLSpanElement;
}

interface AutoGridSlotUI {
  btn: HTMLButtonElement;
  icon: HTMLElement;
  plus: HTMLSpanElement;
  qty: HTMLSpanElement;
  pct: HTMLSpanElement;
  cdSweep: HTMLDivElement;
}

interface CustomQuickSlotUI {
  btn: HTMLButtonElement;
  plus: HTMLSpanElement;
  icon: HTMLElement;
  badge: HTMLSpanElement;
  keyEl: HTMLSpanElement;
  editBtn: HTMLSpanElement;
  cdSweep: HTMLDivElement;
  cdText: HTMLSpanElement;
}

export interface HUDCallbacks {
  onRestart: () => void;
  onToggleMute: () => boolean;
  onAdvanceTime: () => void;
  onHotbarBasicAttack: () => void;
  onHotbarSkill: (slotIndex: 0 | 1 | 2) => void;
  onHotbarDash: () => void;
  onHotbarJump?: () => void;
  onExecuteCustomQuickSlot?: (slotIndex: number) => void;
  onOpenCustomQuickSlotPicker?: (slotIndex: number) => void;
  onSetCustomQuickSlotCount?: (count: number) => void;
  onToggleAutoCombat?: () => void;
  onOpenAutoSlotPicker?: (slotIndex: number) => void;
  onClearAutoGridSlot?: (slotIndex: number) => void;
  onSetAutoGridRowCount?: (rowCount: 1 | 2 | 3) => void;
  onOpenAutoSettings: () => void;
  onOpenSettings: () => void;
  onOpenQuickSlotConfig: () => void;
  onToggleCharacter: () => void;
  onToggleInventory: () => void;
  onToggleSkills: () => void;
  onToggleQuests: () => void;
  onToggleWorldMap: () => void;
  onResetCamera: () => void;
  onCancelAutoNav: () => void;
  onStartQuestAutoNav: (questId: string | null) => void;
  onTalkToNPC: (npc: WorldNPC) => void;
  onClimbLadder?: (ladder: NearbyLadderInfo) => void;
  onSetControlMode: (mode: ControlModeSetting) => void;
  onToggleFullscreen: () => void;
}

/**
 * Zero-Overlap 3-Zone Single-Character MMORPG HUD:
 * - Top-Left Zone: Compact JRPG Player Status Frame (Portrait, LVL, Name, Class, HP, MP, Passives)
 * - Top-Center Zone: Strictly constrained Boss HP + Break bar or Respawn Pill (zero collision)
 * - Top-Right Zone: Single `☰ Menu` Toggle Button + Collapsible Espresso & Gold Dropdown Drawer
 *   (Equipment [C], Inventory [I] + Gold, Skills [B], Time [T], Control Mode, Fullscreen, Audio, Respawn)
 * - Bottom-Center (PC): Unified 7-slot MMORPG Action Hotbar above full-width EXP bar
 * - Bottom (Mobile): Slim 6px EXP bar cleanly below TouchControls Joystick, Potion Dock & Skill Arc
 */
export class HUD {
  public readonly root: HTMLElement;
  private readonly floatingLayer: HTMLDivElement;
  private readonly enemyBarsLayer: HTMLDivElement;
  private readonly npcLabelsLayer: HTMLDivElement;
  private readonly portalLabelsLayer: HTMLDivElement;
  public readonly minimap: Minimap;

  // Zone Entry Banner, Transition Curtain & Town Recall Cast Bar
  private readonly zoneFadeEl: HTMLDivElement;
  private readonly zoneBannerEl: HTMLDivElement;
  private readonly zoneBannerNameEl: HTMLDivElement;
  private readonly zoneBannerSubEl: HTMLDivElement;
  private zoneBannerTimer = 0;
  private readonly recallBarEl: HTMLDivElement;
  private readonly recallFillEl: HTMLDivElement;
  private readonly recallTextEl: HTMLSpanElement;

  // Top-Left Player Frame & Compact Collapsible Quest Mini-Tracker
  private readonly playerFrame: HTMLDivElement;
  private readonly avatarCanvas: HTMLCanvasElement;
  private lastAvatarRole: PlayerClass | null = null;
  private readonly playerNameEl: HTMLSpanElement;
  private readonly playerClassEl: HTMLSpanElement;
  private readonly playerCpEl: HTMLSpanElement;
  private readonly playerLvlEl: HTMLSpanElement;
  private readonly playerHpFill: HTMLDivElement;
  private readonly playerHpText: HTMLDivElement;
  private readonly playerMpFill: HTMLDivElement;
  private readonly playerMpText: HTMLDivElement;
  private readonly passivesRow: HTMLDivElement;
  private lastPassiveSig = '';
  private readonly questTrackerEl: HTMLDivElement;
  private readonly questTrackerTitleEl: HTMLSpanElement;
  private readonly questTrackerGoBtn: HTMLButtonElement;
  private readonly questTrackerToggleBtn: HTMLButtonElement;
  private readonly questTrackerBodyEl: HTMLDivElement;
  private questTrackerCollapsed = false;
  private lastQuestTrackerSig = '';
  private currentTrackedQuestId: string | null = null;

  // PC Floating NPC / Ladder Proximity Interaction Pill & Auto-Walk Status Pill
  private readonly npcPromptBtn: HTMLButtonElement;
  private readonly npcPromptTextEl: HTMLSpanElement;
  private activePromptNpc: WorldNPC | null = null;
  private activePromptLadder: NearbyLadderInfo | null = null;
  private readonly autoNavPillEl: HTMLDivElement;
  private readonly autoNavIconEl: HTMLSpanElement;
  private readonly autoNavTextEl: HTMLSpanElement;
  private readonly autoNavViaEl: HTMLSpanElement;
  private readonly autoNavCancelBtn: HTMLButtonElement;

  // Top-Center Boss HUD & Respawn Pill
  private readonly bossPanel: HTMLDivElement;
  private readonly bossNameEl: HTMLDivElement;
  private readonly bossHpFill: HTMLDivElement;
  private readonly bossHpText: HTMLDivElement;
  private readonly bossBreakFill: HTMLDivElement;
  private readonly bossBreakLabel: HTMLDivElement;
  private readonly bossRespawnChip: HTMLDivElement;
  private readonly bossRespawnText: HTMLSpanElement;

  // Top-Right Mobile `☰ Menu` Drawer & Unified Minimap
  private readonly menuWrap: HTMLDivElement;
  private readonly menuToggleBtn: HTMLButtonElement;
  private readonly menuSpBadgeEl: HTMLSpanElement;
  private readonly menuDrawerEl: HTMLDivElement;
  private readonly menuGoldValEl: HTMLSpanElement;
  private readonly menuSkillBadgeEl: HTMLSpanElement;
  private readonly menuQuestBadgeEl: HTMLSpanElement;
  private readonly menuTimeIconEl: HTMLSpanElement;
  private readonly menuTimeValEl: HTMLSpanElement;
  private readonly menuControlValEl: HTMLSpanElement;
  private readonly menuGraphicsValEl: HTMLSpanElement;
  private readonly menuFsValEl: HTMLSpanElement;
  private readonly menuMuteBtn: HTMLButtonElement;
  private menuOpen = false;
  private currentControlSetting: ControlModeSetting = 'auto';
  private lastTimePhase: TimePhaseId | null = null;
  private readonly activeEnemyIds = new Set<string>();
  private readonly activeNpcIds = new Set<string>();
  private readonly activePortalKeys = new Set<string>();
  private readonly projScratch = { x: 0, y: 0, visible: false };
  private lastPromptKey = '';

  private readonly toastEl: HTMLDivElement;
  private toastTimer = 0;

  // Bottom PC 2-Tier HUD (Top Tier: AUTO + Auto-Skill/Item Toggles | Bottom Tier: Skills 1-4 | Dash+Jump | HP Pot)
  private readonly slotBasicBtn: HTMLButtonElement;
  private readonly slotBasicIcon: HTMLElement;
  private readonly slotBasicName: HTMLSpanElement;
  private readonly skillSlots: [SkillSlotUI, SkillSlotUI, SkillSlotUI];
  private readonly slotDashBtn: HTMLButtonElement;
  private readonly slotDashCdSweep: HTMLDivElement;
  private readonly slotDashCdText: HTMLSpanElement;
  private readonly slotJumpBtn: HTMLButtonElement;
  private readonly pcCustomSlots: CustomQuickSlotUI[];
  private readonly pcCustomIncBtn: HTMLButtonElement;
  private readonly pcCustomDecBtn: HTMLButtonElement;
  private readonly slotAutoBtn: HTMLButtonElement;
  private readonly pcAutoDockEl: HTMLDivElement;
  private readonly pcAutoCollapseBtn: HTMLButtonElement;
  private readonly pcAutoRowDecBtn: HTMLButtonElement;
  private readonly pcAutoRowIncBtn: HTMLButtonElement;
  private readonly pcAutoRowLabel: HTMLSpanElement;
  private readonly pcAutoRowEls: HTMLDivElement[];
  private readonly pcAutoGridSlots: AutoGridSlotUI[];
  private pcAutoCollapsed = false;
  private readonly pcMenuSkillBadge: HTMLSpanElement;
  private readonly pcMenuQuestBadge: HTMLSpanElement;

  private readonly expBarFill: HTMLDivElement;
  private readonly expBarLabel: HTMLDivElement;

  // Combo, Flash & Outcome Modal
  private readonly comboEl: HTMLDivElement;
  private readonly comboNumEl: HTMLSpanElement;
  private readonly screenFlashEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private readonly modalTitle: HTMLHeadingElement;
  private readonly modalSub: HTMLParagraphElement;

  private readonly floatingItems: FloatingItem[] = [];
  private readonly minionBars = new Map<
    string,
    { root: HTMLDivElement; lvlTag: HTMLDivElement; hpFill: HTMLDivElement; brkFill: HTMLDivElement }
  >();
  private readonly npcLabels = new Map<
    string,
    { root: HTMLDivElement; markerEl: HTMLSpanElement; badgeEl: HTMLSpanElement }
  >();
  private readonly portalLabels = new Map<
    string,
    { root: HTMLDivElement; mainEl: HTMLSpanElement; subEl: HTMLSpanElement }
  >();
  private readonly callbacks: HUDCallbacks;

  constructor(
    container: HTMLElement,
    private readonly engine: Engine,
    private readonly assets: GameAssets,
    callbacks: HUDCallbacks,
  ) {
    this.root = container;
    this.callbacks = callbacks;
    this.root.innerHTML = `
      <div class="screen-flash" id="hud-flash"></div>
      <div class="hud-zone-fade" id="hud-zone-fade"></div>
      <div class="world-layer" id="hud-enemy-bars"></div>
      <div class="world-layer" id="hud-portal-labels"></div>
      <div class="world-layer" id="hud-npc-labels"></div>
      <div class="world-layer" id="hud-floating"></div>

      <!-- STRICT 3-ZONE TOP HUD BAR (ZERO OVERLAP ACROSS PC & MOBILE LANDSCAPE) -->
      <header class="hud-top-bar" id="hud-top-bar">
        <!-- ZONE 1: TOP-LEFT COMPACT PLAYER STATUS FRAME + COLLAPSIBLE QUEST MINI-TRACKER -->
        <div class="hud-zone-left">
          <div class="player-frame" id="hud-player-frame" title="Open Character &amp; Equipment (C)">
            <div class="player-avatar-box">
              <canvas class="player-avatar-canvas" id="hud-player-avatar" width="54" height="54"></canvas>
              <span class="player-lvl-pill" id="hud-player-lvl">LV.1</span>
            </div>
            <div class="player-vitals-col">
              <div class="player-id-row">
                <span class="player-name" id="hud-player-name">Vaelen</span>
                <span class="player-class-tag" id="hud-player-class">WARRIOR</span>
                <span class="player-cp-pill" id="hud-player-cp" title="Combat Power (CP)">CP 0</span>
              </div>
              <div class="player-bar-track hp-track">
                <div class="player-bar-fill player-hp-fill" id="hud-player-hp-fill"></div>
                <div class="player-bar-text" id="hud-player-hp-text">340 / 340</div>
              </div>
              <div class="player-bar-track mp-track">
                <div class="player-bar-fill player-mp-fill" id="hud-player-mp-fill"></div>
                <div class="player-bar-text" id="hud-player-mp-text">85 / 85 MP</div>
              </div>
              <div class="player-passives-row" id="hud-player-passives"></div>
            </div>
          </div>

          <!-- COMPACT COLLAPSIBLE HUD QUEST MINI-TRACKER (ONE-TAP AUTO-QUEST) -->
          <div class="hud-quest-tracker" id="hud-quest-tracker">
            <div class="hud-qt-header">
              <span class="hud-qt-scroll" aria-hidden="true">📜</span>
              <span class="hud-qt-title" id="hud-qt-title">Quests</span>
              <button
                class="hud-qt-go-btn"
                id="hud-qt-go"
                type="button"
                aria-label="Auto-navigate to tracked quest"
                title="Tap to Auto-Walk / Auto-Hunt Quest"
              >🧭</button>
              <button
                class="hud-qt-toggle"
                id="hud-qt-toggle"
                type="button"
                aria-label="Collapse or expand quest tracker"
                title="Collapse / Expand Quest Tracker"
              >▾</button>
            </div>
            <div class="hud-qt-body" id="hud-qt-body" title="Click to Auto-Walk / Auto-Hunt"></div>
          </div>

          <!-- FRAMELESS JRPG COMBO COUNTER (CLEANLY BELOW QUEST TRACKER, ZERO RIGHT-SIDE CLUTTER) -->
          <div class="combo-badge hidden" id="hud-combo">
            <span class="combo-num" id="hud-combo-num">0</span>
            <span class="combo-word">HITS</span>
          </div>
        </div>

        <!-- ZONE 2: TOP-CENTER CONSTRAINED BOSS HP BAR OR RESPAWN PILL -->
        <div class="hud-zone-center">
          <div class="boss-panel hidden" id="hud-boss-panel">
            <div class="boss-header">
              <span class="boss-crest">◆</span>
              <div class="boss-name" id="hud-boss-name">IRONHORN ORC BOSS</div>
              <span class="boss-lvl-pill">LV.5</span>
              <span class="boss-crest">◆</span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" id="hud-boss-hp-fill"></div>
              <div class="boss-hp-text" id="hud-boss-hp-text">1250 / 1250</div>
            </div>
            <div class="boss-break-row">
              <div class="boss-break-label" id="hud-boss-break-label">BREAK</div>
              <div class="boss-break-track">
                <div class="boss-break-fill" id="hud-boss-break-fill"></div>
              </div>
            </div>
          </div>

          <div class="boss-respawn-chip hidden" id="hud-boss-respawn">
            <span class="respawn-dot">◆</span>
            <span id="hud-boss-respawn-text">Orc Boss Respawn: 30s</span>
          </div>
        </div>

        <!-- ZONE 3: MINIMALIST TOP-RIGHT CLUSTER (PC 5-ICON BAR OR MOBILE 2-BTN + UNIFIED MINIMAP) -->
        <div class="hud-zone-right">
          <!-- PC ONLY: SLIM 5-ICON MICRO BAR TO THE LEFT OF MINIMAP (Bag, Skills, Character, Quests, Settings) -->
          <div class="hud-pc-menubar kb-only" id="hud-pc-menubar" aria-label="Quick Menu Bar">
            <button class="pc-menu-btn" id="pc-menu-bag" type="button" title="Bag (B)">
              ${renderIconHtml('bag', 'pc-menu-icon')}
              <span class="pc-menu-kbd">B</span>
            </button>
            <button class="pc-menu-btn" id="pc-menu-skills" type="button" title="Skills (K)">
              ${renderIconHtml('arcane_focus', 'pc-menu-icon')}
              <span class="pc-menu-badge hidden" id="pc-menu-skill-badge">0</span>
              <span class="pc-menu-kbd">K</span>
            </button>
            <button class="pc-menu-btn" id="pc-menu-char" type="button" title="Character (C)">
              ${renderIconHtml('lion_shield', 'pc-menu-icon')}
              <span class="pc-menu-kbd">C</span>
            </button>
            <button class="pc-menu-btn" id="pc-menu-quests" type="button" title="Quests (J)">
              ${renderIconHtml('quest_scroll', 'pc-menu-icon')}
              <span class="pc-menu-badge hidden" id="pc-menu-quest-badge">0</span>
              <span class="pc-menu-kbd">J</span>
            </button>
            <button class="pc-menu-btn" id="pc-menu-settings" type="button" title="Settings">
              <span class="pc-menu-glyph" aria-hidden="true">⚙️</span>
            </button>
          </div>

          <!-- MOBILE ONLY: STRICTLY 2 COMPACT 38×38 BUTTONS (BAG + ☰ MENU WITH UNIFIED BADGE) -->
          <div class="hud-top-right-controls mobile-only">
            <button
              class="hud-quick-bag-btn"
              id="hud-mobile-bag-btn"
              type="button"
              aria-label="Open Bag"
              title="Bag"
            >
              ${renderIconHtml('bag', 'hud-quick-bag-icon')}
            </button>

            <div class="hud-menu-wrap" id="hud-menu-wrap">
              <button
                class="hud-menu-toggle"
                id="hud-menu-toggle"
                type="button"
                aria-haspopup="true"
                aria-expanded="false"
                aria-label="Open Menu"
                title="Menu"
              >
                <span class="hud-menu-bars" aria-hidden="true">☰</span>
                <span class="hud-menu-sp-badge hidden" id="hud-menu-sp-badge" aria-label="Notifications">0</span>
              </button>

              <div class="hud-menu-drawer hidden" id="hud-menu-drawer" role="menu" aria-label="Game Menu">
                <button class="hud-drawer-item" id="hud-menu-equip" type="button" role="menuitem">
                  ${renderIconHtml('lion_shield', 'hud-drawer-icon')}
                  <span class="hud-drawer-text">Character &amp; Equip</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-bag" type="button" role="menuitem">
                  ${renderIconHtml('bag', 'hud-drawer-icon')}
                  <span class="hud-drawer-text">Inventory / Bag</span>
                  <span class="hud-drawer-gold">
                    ${renderIconHtml('gold', 'hud-drawer-gold-icon')}
                    <span id="hud-menu-gold-val">0</span>
                  </span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-skills" type="button" role="menuitem">
                  ${renderIconHtml('arcane_focus', 'hud-drawer-icon')}
                  <span class="hud-drawer-text">Skills &amp; Loadout</span>
                  <span class="hud-drawer-skill-badge hidden" id="hud-menu-skill-badge" aria-label="Unspent Skill Points">0</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-quests" type="button" role="menuitem">
                  ${renderIconHtml('quest_scroll', 'hud-drawer-icon')}
                  <span class="hud-drawer-text">Quests</span>
                  <span class="hud-drawer-quest-badge hidden" id="hud-menu-quest-badge">0</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-map" type="button" role="menuitem">
                  <span class="hud-drawer-glyph" aria-hidden="true">🗺️</span>
                  <span class="hud-drawer-text">World Map</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-auto-settings" type="button" role="menuitem">
                  <span class="hud-drawer-glyph" aria-hidden="true">⚙️</span>
                  <span class="hud-drawer-text">Auto-Battle Settings</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-quickslots" type="button" role="menuitem">
                  <span class="hud-drawer-glyph" aria-hidden="true">✏️</span>
                  <span class="hud-drawer-text">Quick-Slot Setup</span>
                </button>

                <div class="hud-drawer-sep"></div>

                <button class="hud-drawer-item" id="hud-menu-time" type="button" role="menuitem">
                  <span class="hud-drawer-svg phase-day" id="hud-menu-time-icon">${TIME_PHASE_ICONS.day}</span>
                  <span class="hud-drawer-text">Time of Day</span>
                  <span class="hud-drawer-val" id="hud-menu-time-val">Day</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-settings" type="button" role="menuitem">
                  <span class="hud-drawer-glyph" aria-hidden="true">🎛️</span>
                  <span class="hud-drawer-text">Settings &amp; Graphics</span>
                  <span class="hud-drawer-val" id="hud-menu-graphics-val">High</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-control" type="button" role="menuitem">
                  <span class="hud-drawer-glyph" aria-hidden="true">🎮</span>
                  <span class="hud-drawer-text">Control Mode</span>
                  <span class="hud-drawer-val" id="hud-menu-control-val">Auto</span>
                </button>

                <button class="hud-drawer-item" id="hud-menu-fullscreen" type="button" role="menuitem">
                  <span class="hud-drawer-glyph" aria-hidden="true">⛶</span>
                  <span class="hud-drawer-text">Fullscreen</span>
                  <span class="hud-drawer-val" id="hud-menu-fs-val">Off</span>
                </button>

                <div class="hud-drawer-footer">
                  <button class="hud-drawer-mini-btn" id="hud-menu-mute" type="button" title="Toggle Sound">🔊 Audio</button>
                  <button class="hud-drawer-mini-btn" id="hud-menu-restart" type="button" title="Respawn Arena">↻ Respawn</button>
                </div>
              </div>
            </div>
          </div>

          <div class="hud-minimap-slot" id="hud-minimap-slot"></div>
        </div>
      </header>

      <!-- TOP-CENTER BANNER NOTIFICATION -->
      <div class="hud-toast hidden" id="hud-toast"></div>

      <!-- JRPG ZONE ENTRY BANNER -->
      <div class="hud-zone-banner hidden" id="hud-zone-banner">
        <div class="zone-banner-ornament">✦ ─────────── ✦</div>
        <div class="zone-banner-name" id="hud-zone-banner-name">AETHERIA TOWN</div>
        <div class="zone-banner-sub" id="hud-zone-banner-sub">SAFE ZONE · CENTRAL PLAZA</div>
      </div>

      <!-- TOWN RECALL 3S TELEPORT CAST BAR -->
      <div class="hud-recall-bar hidden" id="hud-recall-bar">
        <span class="hud-recall-text" id="hud-recall-text">Returning to Aetheria Town... 3.0s</span>
        <div class="hud-recall-track"><div class="hud-recall-fill" id="hud-recall-fill"></div></div>
      </div>

      <!-- PC & MOBILE: COMPACT AUTO-WALK / AUTO-HUNT STATUS PILL ABOVE HOTBAR / POTION DOCK -->
      <div class="hud-autonav-pill hidden" id="hud-autonav-pill" role="status" aria-live="polite">
        <span class="autonav-compass" id="hud-autonav-icon" aria-hidden="true">🧭</span>
        <span class="autonav-label" id="hud-autonav-text">Auto-Walking to Emerald Meadow</span>
        <span class="autonav-via hidden" id="hud-autonav-via">via Aetheria Town</span>
        <button class="autonav-cancel-btn" id="hud-autonav-cancel" type="button" title="Cancel Auto-Navigation (Esc / WASD)">Cancel</button>
      </div>

      <!-- BOTTOM CENTER (PC): STRICT 4-TIER FLEXBOX STACK (TIER 4 NPC -> TIER 3 AUTO -> TIER 2 HOTBAR) -->
      <div class="pc-bottom-stack kb-only" id="pc-bottom-stack">
        <!-- TIER 4: ORNATE JRPG NPC / LADDER INTERACTION PROMPT (DYNAMICALLY ABOVE AUTO PANEL) -->
        <button class="hud-npc-prompt kb-only hidden" id="hud-npc-prompt" type="button">
          <kbd class="npc-prompt-key">F</kbd>
          <span class="npc-prompt-text">Talk to <b id="hud-npc-prompt-name">Elder Kael</b></span>
        </button>

        <!-- TIER 3: SELF-CONTAINED AUTO-BATTLE PANEL (16px CLEARANCE ABOVE MAIN HOTBAR) -->
        <div class="pc-auto-dock" id="pc-auto-dock" aria-label="Auto-Battle Slot Grid">
          <div class="pc-auto-anchor">
            <div class="pc-auto-top-row">
              <button class="pc-auto-toggle-btn" id="slot-auto" type="button" aria-pressed="false" title="Toggle Auto-Battle (Z)">
                <span class="pc-auto-pulse-dot" aria-hidden="true"></span>
                <span class="pc-auto-toggle-text">AUTO</span>
                <kbd class="pc-auto-kbd">Z</kbd>
              </button>
              <button class="pc-auto-collapse-btn" id="pc-auto-collapse-btn" type="button" title="Collapse / Expand Auto Slots" aria-expanded="true">▾</button>
            </div>
            <div class="pc-auto-row-ctrl" aria-label="Auto Rows">
              <button class="pc-row-btn" id="pc-auto-row-dec" type="button" title="Remove Auto Row">−</button>
              <span class="pc-row-label" id="pc-auto-row-label">1/3</span>
              <button class="pc-row-btn" id="pc-auto-row-inc" type="button" title="Add Auto Row (max 3)">+</button>
            </div>
          </div>

          <div class="pc-auto-divider"></div>

          <div class="pc-auto-grid" id="pc-auto-grid">
            ${Array.from({ length: AUTO_GRID_MAX_ROWS }, (_, r) => `
              <div class="pc-auto-grid-row${r > 0 ? ' hidden' : ''}" id="pc-auto-row-${r}">
                ${Array.from({ length: AUTO_GRID_COLS }, (_, c) => {
                  const idx = r * AUTO_GRID_COLS + c;
                  return `
                    <button class="auto-grid-slot is-empty" id="pc-grid-slot-${idx}" type="button" title="Assign Auto Slot (Right-click to clear)">
                      <span class="auto-grid-plus" id="pc-grid-slot-${idx}-plus">+</span>
                      <span class="pixel-icon auto-grid-icon hidden" id="pc-grid-slot-${idx}-icon"></span>
                      <span class="auto-grid-qty hidden" id="pc-grid-slot-${idx}-qty"></span>
                      <span class="auto-grid-pct hidden" id="pc-grid-slot-${idx}-pct"></span>
                      <div class="auto-grid-cd hidden" id="pc-grid-slot-${idx}-cd"></div>
                    </button>
                  `;
                }).join('')}
              </div>
            `).join('')}
          </div>
        </div>

        <!-- BOTTOM TIER: MAIN ACTION & MOBILITY DOCK (Skills 1–4 | Dash + Jump | HP Potion) -->
        <div class="mmorpg-hotbar" id="hud-hotbar">
          <button class="hotbar-slot slot-skill" id="slot-skill-0" title="Skill 1 (1 / Right Click)">
            <span class="slot-mp-cost" id="slot-skill-0-mp"></span>
            <span class="slot-skill-lvl hidden" id="slot-skill-0-lvl"></span>
            <span class="pixel-icon slot-pixel-icon" id="slot-skill-0-icon"></span>
            <span class="slot-label" id="slot-skill-0-name">SKILL 1</span>
            <span class="slot-key">1</span>
            <div class="slot-cd-radial hidden" id="slot-skill-0-cd">
              <span class="slot-cd-text" id="slot-skill-0-cd-text"></span>
            </div>
          </button>

          <button class="hotbar-slot slot-skill" id="slot-skill-1" title="Skill 2 (2)">
            <span class="slot-mp-cost" id="slot-skill-1-mp"></span>
            <span class="slot-skill-lvl hidden" id="slot-skill-1-lvl"></span>
            <span class="pixel-icon slot-pixel-icon" id="slot-skill-1-icon"></span>
            <span class="slot-label" id="slot-skill-1-name">SKILL 2</span>
            <span class="slot-key">2</span>
            <div class="slot-cd-radial hidden" id="slot-skill-1-cd">
              <span class="slot-cd-text" id="slot-skill-1-cd-text"></span>
            </div>
          </button>

          <button class="hotbar-slot slot-skill slot-ult" id="slot-skill-2" title="Ultimate Skill (3)">
            <span class="slot-mp-cost" id="slot-skill-2-mp"></span>
            <span class="slot-skill-lvl hidden" id="slot-skill-2-lvl"></span>
            <span class="pixel-icon slot-pixel-icon" id="slot-skill-2-icon"></span>
            <span class="slot-label" id="slot-skill-2-name">ULTIMATE</span>
            <span class="slot-key">3</span>
            <div class="slot-cd-radial hidden" id="slot-skill-2-cd">
              <span class="slot-cd-text" id="slot-skill-2-cd-text"></span>
            </div>
          </button>

          <button class="hotbar-slot slot-basic" id="slot-basic" title="Weapon Strike (4 / Left Click) · Hold 0.65s = Charge Heavy · Mid-Air = Air Attack">
            <span class="pixel-icon slot-pixel-icon" id="slot-basic-icon"></span>
            <span class="slot-label" id="slot-basic-name">STRIKE</span>
            <span class="slot-key">4</span>
          </button>

          <div class="hotbar-divider"></div>

          <!-- MOBILITY PAIR: DASH (SPACE) + JUMP (V) -->
          <button class="hotbar-slot slot-dash" id="slot-dash" title="Dash / Dodge (Space)">
            ${renderIconHtml('dash', 'slot-pixel-icon')}
            <span class="slot-label">DASH</span>
            <span class="slot-key slot-key-wide">SPACE</span>
            <div class="slot-cd-radial hidden" id="slot-dash-cd">
              <span class="slot-cd-text" id="slot-dash-cd-text"></span>
            </div>
          </button>

          <button class="hotbar-slot slot-jump" id="slot-jump" title="Jump (V) · Press Attack mid-air for Air Attack">
            <span class="slot-glyph-icon" aria-hidden="true">⤴</span>
            <span class="slot-label">JUMP</span>
            <span class="slot-key">V</span>
          </button>

          <div class="hotbar-divider"></div>

          <!-- CUSTOMIZABLE QUICK-SLOTS (Min 1, Max 6 on PC — Empty '+' by default) -->
          <div class="pc-cqs-group" id="pc-cqs-group" aria-label="Custom Quick-Slots">
            ${Array.from({ length: CUSTOM_QS_MAX_PC }, (_, i) => `
              <button class="hotbar-slot pc-cqs-slot is-empty${i > 0 ? ' hidden' : ''}" id="pc-cqs-${i}" type="button" title="Assign Custom Quick-Slot (Click to assign · Right-click to edit)">
                <span class="cqs-plus" id="pc-cqs-${i}-plus">+</span>
                <span class="pixel-icon slot-pixel-icon hidden" id="pc-cqs-${i}-icon"></span>
                <span class="cqs-top-badge hidden" id="pc-cqs-${i}-badge"></span>
                <span class="slot-key" id="pc-cqs-${i}-key">${i === 5 ? '0' : `${i + 5}`}</span>
                <span class="cqs-edit-chip" id="pc-cqs-${i}-edit" title="Configure Slot &amp; Keybind">✎</span>
                <div class="slot-cd-radial hidden" id="pc-cqs-${i}-cd">
                  <span class="slot-cd-text" id="pc-cqs-${i}-cd-text"></span>
                </div>
              </button>
            `).join('')}
            <div class="pc-cqs-stepper" aria-label="Add or Remove Custom Quick-Slots">
              <button class="pc-cqs-step-btn" id="pc-cqs-inc" type="button" title="Add Custom Quick-Slot (max 6)">+</button>
              <button class="pc-cqs-step-btn" id="pc-cqs-dec" type="button" title="Remove Last Custom Quick-Slot (min 1)">−</button>
            </div>
          </div>
        </div>
      </div>

      <!-- FULL-WIDTH BOTTOM EXP PROGRESS BAR -->
      <div class="exp-bar-strip" id="hud-exp-bar">
        <div class="exp-bar-fill" id="hud-exp-fill"></div>
        <div class="exp-bar-label" id="hud-exp-label">LV.1 · EXP 0 / 100 (0%)</div>
      </div>

      <!-- DEFEAT OVERLAY -->
      <div class="outcome-modal hidden" id="hud-modal">
        <div class="outcome-card">
          <div class="outcome-ornament">✦ ─────────── ✦</div>
          <h1 id="hud-modal-title">DEFEATED</h1>
          <p id="hud-modal-sub">You have fallen in battle! Your level, Gold, Skills, and gear are saved.</p>
          <button class="outcome-btn" id="hud-modal-restart">REVIVE IN TOWN (R)</button>
        </div>
      </div>
    `;

    this.floatingLayer = this.root.querySelector('#hud-floating')!;
    this.enemyBarsLayer = this.root.querySelector('#hud-enemy-bars')!;
    this.npcLabelsLayer = this.root.querySelector('#hud-npc-labels')!;
    this.portalLabelsLayer = this.root.querySelector('#hud-portal-labels')!;

    this.zoneFadeEl = this.root.querySelector('#hud-zone-fade')!;
    this.zoneBannerEl = this.root.querySelector('#hud-zone-banner')!;
    this.zoneBannerNameEl = this.root.querySelector('#hud-zone-banner-name')!;
    this.zoneBannerSubEl = this.root.querySelector('#hud-zone-banner-sub')!;
    this.recallBarEl = this.root.querySelector('#hud-recall-bar')!;
    this.recallFillEl = this.root.querySelector('#hud-recall-fill')!;
    this.recallTextEl = this.root.querySelector('#hud-recall-text')!;

    const minimapSlot = this.root.querySelector<HTMLElement>('#hud-minimap-slot')!;
    this.minimap = new Minimap(
      minimapSlot,
      () => {
        this.closeMenu();
        callbacks.onToggleWorldMap();
      },
      () => {
        callbacks.onResetCamera();
      },
    );

    this.playerFrame = this.root.querySelector('#hud-player-frame')!;
    this.avatarCanvas = this.root.querySelector('#hud-player-avatar')!;
    this.playerNameEl = this.root.querySelector('#hud-player-name')!;
    this.playerClassEl = this.root.querySelector('#hud-player-class')!;
    this.playerCpEl = this.root.querySelector('#hud-player-cp')!;
    this.playerLvlEl = this.root.querySelector('#hud-player-lvl')!;
    this.playerHpFill = this.root.querySelector('#hud-player-hp-fill')!;
    this.playerHpText = this.root.querySelector('#hud-player-hp-text')!;
    this.playerMpFill = this.root.querySelector('#hud-player-mp-fill')!;
    this.playerMpText = this.root.querySelector('#hud-player-mp-text')!;
    this.passivesRow = this.root.querySelector('#hud-player-passives')!;

    this.questTrackerEl = this.root.querySelector('#hud-quest-tracker')!;
    this.questTrackerTitleEl = this.root.querySelector('#hud-qt-title')!;
    this.questTrackerGoBtn = this.root.querySelector('#hud-qt-go')!;
    this.questTrackerToggleBtn = this.root.querySelector('#hud-qt-toggle')!;
    this.questTrackerBodyEl = this.root.querySelector('#hud-qt-body')!;
    this.npcPromptBtn = this.root.querySelector('#hud-npc-prompt')!;
    this.npcPromptTextEl = this.root.querySelector('.npc-prompt-text')!;
    this.autoNavPillEl = this.root.querySelector('#hud-autonav-pill')!;
    this.autoNavIconEl = this.root.querySelector('#hud-autonav-icon')!;
    this.autoNavTextEl = this.root.querySelector('#hud-autonav-text')!;
    this.autoNavViaEl = this.root.querySelector('#hud-autonav-via')!;
    this.autoNavCancelBtn = this.root.querySelector('#hud-autonav-cancel')!;

    this.bossPanel = this.root.querySelector('#hud-boss-panel')!;
    this.bossNameEl = this.root.querySelector('#hud-boss-name')!;
    this.bossHpFill = this.root.querySelector('#hud-boss-hp-fill')!;
    this.bossHpText = this.root.querySelector('#hud-boss-hp-text')!;
    this.bossBreakFill = this.root.querySelector('#hud-boss-break-fill')!;
    this.bossBreakLabel = this.root.querySelector('#hud-boss-break-label')!;
    this.bossRespawnChip = this.root.querySelector('#hud-boss-respawn')!;
    this.bossRespawnText = this.root.querySelector('#hud-boss-respawn-text')!;

    this.menuWrap = this.root.querySelector('#hud-menu-wrap')!;
    this.menuToggleBtn = this.root.querySelector('#hud-menu-toggle')!;
    this.menuSpBadgeEl = this.root.querySelector('#hud-menu-sp-badge')!;
    this.menuDrawerEl = this.root.querySelector('#hud-menu-drawer')!;
    this.menuGoldValEl = this.root.querySelector('#hud-menu-gold-val')!;
    this.menuSkillBadgeEl = this.root.querySelector('#hud-menu-skill-badge')!;
    this.menuQuestBadgeEl = this.root.querySelector('#hud-menu-quest-badge')!;
    this.menuTimeIconEl = this.root.querySelector('#hud-menu-time-icon')!;
    this.menuTimeValEl = this.root.querySelector('#hud-menu-time-val')!;
    this.menuControlValEl = this.root.querySelector('#hud-menu-control-val')!;
    this.menuGraphicsValEl = this.root.querySelector('#hud-menu-graphics-val')!;
    this.menuFsValEl = this.root.querySelector('#hud-menu-fs-val')!;
    this.menuMuteBtn = this.root.querySelector('#hud-menu-mute')!;

    this.toastEl = this.root.querySelector('#hud-toast')!;

    this.slotBasicBtn = this.root.querySelector('#slot-basic')!;
    this.slotBasicIcon = this.root.querySelector('#slot-basic-icon')!;
    this.slotBasicName = this.root.querySelector('#slot-basic-name')!;
    this.skillSlots = ([0, 1, 2] as const).map((i) => ({
      btn: this.root.querySelector<HTMLButtonElement>(`#slot-skill-${i}`)!,
      icon: this.root.querySelector<HTMLElement>(`#slot-skill-${i}-icon`)!,
      name: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-name`)!,
      mp: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-mp`)!,
      lvl: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-lvl`)!,
      cdSweep: this.root.querySelector<HTMLDivElement>(`#slot-skill-${i}-cd`)!,
      cdText: this.root.querySelector<HTMLSpanElement>(`#slot-skill-${i}-cd-text`)!,
    })) as [SkillSlotUI, SkillSlotUI, SkillSlotUI];

    this.slotDashBtn = this.root.querySelector('#slot-dash')!;
    this.slotDashCdSweep = this.root.querySelector('#slot-dash-cd')!;
    this.slotDashCdText = this.root.querySelector('#slot-dash-cd-text')!;
    this.slotJumpBtn = this.root.querySelector('#slot-jump')!;
    this.pcCustomSlots = Array.from({ length: CUSTOM_QS_MAX_PC }, (_, i) => ({
      btn: this.root.querySelector<HTMLButtonElement>(`#pc-cqs-${i}`)!,
      plus: this.root.querySelector<HTMLSpanElement>(`#pc-cqs-${i}-plus`)!,
      icon: this.root.querySelector<HTMLElement>(`#pc-cqs-${i}-icon`)!,
      badge: this.root.querySelector<HTMLSpanElement>(`#pc-cqs-${i}-badge`)!,
      keyEl: this.root.querySelector<HTMLSpanElement>(`#pc-cqs-${i}-key`)!,
      editBtn: this.root.querySelector<HTMLSpanElement>(`#pc-cqs-${i}-edit`)!,
      cdSweep: this.root.querySelector<HTMLDivElement>(`#pc-cqs-${i}-cd`)!,
      cdText: this.root.querySelector<HTMLSpanElement>(`#pc-cqs-${i}-cd-text`)!,
    }));
    this.pcCustomIncBtn = this.root.querySelector('#pc-cqs-inc')!;
    this.pcCustomDecBtn = this.root.querySelector('#pc-cqs-dec')!;
    this.slotAutoBtn = this.root.querySelector('#slot-auto')!;
    this.pcAutoDockEl = this.root.querySelector('#pc-auto-dock')!;
    this.pcAutoCollapseBtn = this.root.querySelector('#pc-auto-collapse-btn')!;
    this.pcAutoRowDecBtn = this.root.querySelector('#pc-auto-row-dec')!;
    this.pcAutoRowIncBtn = this.root.querySelector('#pc-auto-row-inc')!;
    this.pcAutoRowLabel = this.root.querySelector('#pc-auto-row-label')!;
    this.pcAutoRowEls = Array.from({ length: AUTO_GRID_MAX_ROWS }, (_, r) =>
      this.root.querySelector<HTMLDivElement>(`#pc-auto-row-${r}`)!,
    );
    this.pcAutoGridSlots = Array.from({ length: AUTO_GRID_SIZE }, (_, idx) => ({
      btn: this.root.querySelector<HTMLButtonElement>(`#pc-grid-slot-${idx}`)!,
      icon: this.root.querySelector<HTMLElement>(`#pc-grid-slot-${idx}-icon`)!,
      plus: this.root.querySelector<HTMLSpanElement>(`#pc-grid-slot-${idx}-plus`)!,
      qty: this.root.querySelector<HTMLSpanElement>(`#pc-grid-slot-${idx}-qty`)!,
      pct: this.root.querySelector<HTMLSpanElement>(`#pc-grid-slot-${idx}-pct`)!,
      cdSweep: this.root.querySelector<HTMLDivElement>(`#pc-grid-slot-${idx}-cd`)!,
    }));
    this.pcMenuSkillBadge = this.root.querySelector('#pc-menu-skill-badge')!;
    this.pcMenuQuestBadge = this.root.querySelector('#pc-menu-quest-badge')!;

    this.expBarFill = this.root.querySelector('#hud-exp-fill')!;
    this.expBarLabel = this.root.querySelector('#hud-exp-label')!;

    this.comboEl = this.root.querySelector('#hud-combo')!;
    this.comboNumEl = this.root.querySelector('#hud-combo-num')!;
    this.screenFlashEl = this.root.querySelector('#hud-flash')!;
    this.modalEl = this.root.querySelector('#hud-modal')!;
    this.modalTitle = this.root.querySelector('#hud-modal-title')!;
    this.modalSub = this.root.querySelector('#hud-modal-sub')!;

    // Player frame tap opens Character & Equipment
    this.playerFrame.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleCharacter();
    });

    // Top-Right `☰ Menu` Toggle & Outside Click Close
    this.menuToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setMenuOpen(!this.menuOpen);
    });

    document.addEventListener('pointerdown', (e) => {
      if (!this.menuOpen) return;
      if (!this.menuWrap.contains(e.target as Node)) {
        this.closeMenu();
      }
    });

    // Menu Drawer Items
    this.root.querySelector('#hud-menu-equip')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleCharacter();
    });

    this.root.querySelector('#hud-menu-bag')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleInventory();
    });

    this.root.querySelector('#hud-menu-skills')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleSkills();
    });

    this.root.querySelector('#hud-menu-quests')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleQuests();
    });

    this.root.querySelector('#hud-menu-map')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleWorldMap();
    });

    this.root.querySelector('#hud-menu-auto-settings')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onOpenAutoSettings();
    });

    this.root.querySelector('#hud-menu-quickslots')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onOpenQuickSlotConfig();
    });

    // Quest Mini-Tracker collapse/expand toggle & click-to-open
    this.questTrackerToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.questTrackerCollapsed = !this.questTrackerCollapsed;
      this.questTrackerEl.classList.toggle('is-collapsed', this.questTrackerCollapsed);
      this.questTrackerToggleBtn.textContent = this.questTrackerCollapsed ? '▸' : '▾';
    });

    const triggerQuestAutoNav = (e: Event) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onStartQuestAutoNav(this.currentTrackedQuestId);
    };
    this.questTrackerGoBtn.addEventListener('click', triggerQuestAutoNav);
    this.questTrackerBodyEl.addEventListener('click', triggerQuestAutoNav);

    this.npcPromptBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.activePromptNpc) {
        callbacks.onTalkToNPC(this.activePromptNpc);
      } else if (this.activePromptLadder) {
        callbacks.onClimbLadder?.(this.activePromptLadder);
      }
    });

    this.autoNavCancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCancelAutoNav();
    });

    this.root.querySelector('#hud-menu-time')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onAdvanceTime();
    });

    this.root.querySelector('#hud-menu-settings')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onOpenSettings();
    });

    this.root.querySelector('#hud-menu-control')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = CONTROL_MODE_CYCLE.indexOf(this.currentControlSetting);
      const next = CONTROL_MODE_CYCLE[(idx + 1) % CONTROL_MODE_CYCLE.length];
      callbacks.onSetControlMode(next);
    });

    this.root.querySelector('#hud-menu-fullscreen')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleFullscreen();
    });

    this.menuMuteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const muted = callbacks.onToggleMute();
      this.menuMuteBtn.textContent = muted ? '🔇 Muted' : '🔊 Audio';
    });

    this.root.querySelector('#hud-menu-restart')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onRestart();
    });

    this.root.querySelector('#hud-modal-restart')!.addEventListener('click', callbacks.onRestart);

    // PC Action Hotbar & Utility Slots
    this.slotBasicBtn.addEventListener('click', callbacks.onHotbarBasicAttack);
    this.skillSlots[0].btn.addEventListener('click', () => callbacks.onHotbarSkill(0));
    this.skillSlots[1].btn.addEventListener('click', () => callbacks.onHotbarSkill(1));
    this.skillSlots[2].btn.addEventListener('click', () => callbacks.onHotbarSkill(2));
    this.slotDashBtn.addEventListener('click', callbacks.onHotbarDash);
    this.slotJumpBtn.addEventListener('click', () => callbacks.onHotbarJump?.());
    for (let i = 0; i < CUSTOM_QS_MAX_PC; i++) {
      const ui = this.pcCustomSlots[i];
      ui.btn.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onExecuteCustomQuickSlot?.(i);
      });
      ui.btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onOpenCustomQuickSlotPicker?.(i);
      });
      ui.editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onOpenCustomQuickSlotPicker?.(i);
      });
    }
    this.pcCustomIncBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Number(this.pcCustomIncBtn.dataset.count ?? '1');
      if (cur < CUSTOM_QS_MAX_PC) callbacks.onSetCustomQuickSlotCount?.(cur + 1);
    });
    this.pcCustomDecBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Number(this.pcCustomIncBtn.dataset.count ?? '1');
      if (cur > CUSTOM_QS_MIN) callbacks.onSetCustomQuickSlotCount?.(cur - 1);
    });
    this.slotAutoBtn.addEventListener('click', () => callbacks.onToggleAutoCombat?.());
    this.pcAutoCollapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pcAutoCollapsed = !this.pcAutoCollapsed;
      this.pcAutoDockEl.classList.toggle('is-collapsed', this.pcAutoCollapsed);
      this.pcAutoCollapseBtn.textContent = this.pcAutoCollapsed ? '▴' : '▾';
      this.pcAutoCollapseBtn.setAttribute('aria-expanded', this.pcAutoCollapsed ? 'false' : 'true');
    });
    this.pcAutoRowDecBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Number(this.pcAutoRowLabel.dataset.rows ?? '1');
      if (cur > 1) callbacks.onSetAutoGridRowCount?.((cur - 1) as 1 | 2 | 3);
    });
    this.pcAutoRowIncBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Number(this.pcAutoRowLabel.dataset.rows ?? '1');
      if (cur < AUTO_GRID_MAX_ROWS) callbacks.onSetAutoGridRowCount?.((cur + 1) as 1 | 2 | 3);
    });
    for (let idx = 0; idx < AUTO_GRID_SIZE; idx++) {
      const slotBtn = this.pcAutoGridSlots[idx].btn;
      slotBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onOpenAutoSlotPicker?.(idx);
      });
      slotBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onClearAutoGridSlot?.(idx);
      });
    }

    // Mobile quick Bag icon & PC compact menu bar
    this.root.querySelector('#hud-mobile-bag-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleInventory();
    });
    this.root.querySelector('#pc-menu-bag')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleInventory();
    });
    this.root.querySelector('#pc-menu-skills')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleSkills();
    });
    this.root.querySelector('#pc-menu-char')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleCharacter();
    });
    this.root.querySelector('#pc-menu-quests')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleQuests();
    });
    this.root.querySelector('#pc-menu-map')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onToggleWorldMap();
    });
    this.root.querySelector('#pc-menu-settings')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMenu();
      callbacks.onOpenSettings();
    });
  }

  get isMenuOpen(): boolean {
    return this.menuOpen;
  }

  setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    this.menuDrawerEl.classList.toggle('hidden', !open);
    this.menuToggleBtn.classList.toggle('is-open', open);
    this.menuToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  closeMenu(): void {
    if (this.menuOpen) {
      this.setMenuOpen(false);
    }
  }

  setGameplayVisible(visible: boolean): void {
    this.root.classList.toggle('hud-pre-game', !visible);
    if (!visible) this.closeMenu();
  }

  updateControlMode(setting: ControlModeSetting, resolved: ResolvedControlMode): void {
    this.currentControlSetting = setting;
    const isMobile = resolved === 'mobile';
    this.root.classList.toggle('mode-mobile', isMobile);
    this.root.classList.toggle('mode-pc', !isMobile);
    document.body.classList.toggle('mode-mobile', isMobile);
    document.body.classList.toggle('mode-pc', !isMobile);

    this.menuControlValEl.textContent =
      setting === 'auto'
        ? `Auto (${isMobile ? 'Mobile' : 'PC'})`
        : setting === 'mobile'
          ? 'Mobile'
          : 'PC';
  }

  updateGraphicsQuality(quality: GraphicsQuality): void {
    this.menuGraphicsValEl.textContent =
      quality === 'high' ? 'High' : quality === 'medium' ? 'Med' : 'Low';
  }

  updateAutoCombatState(active: boolean): void {
    this.slotAutoBtn.classList.toggle('is-active', active);
    this.slotAutoBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    this.slotAutoBtn.title = `Auto-Battle: ${active ? 'ON' : 'OFF'} (Z)`;
  }

  updateFullscreenState(isFullscreen: boolean): void {
    this.menuFsValEl.textContent = isFullscreen ? 'On' : 'Off';
    this.menuFsValEl.classList.toggle('is-on', isFullscreen);
  }

  showBannerToast(message: string, variant: 'boss' | 'gold' | 'info' | 'danger' = 'info', duration = 3.4): void {
    this.toastEl.textContent = message;
    this.toastEl.className = `hud-toast toast-${variant}`;
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('toast-show');
    this.toastTimer = duration;
  }

  /** Smooth fade curtain during square-grid zone transitions */
  setZoneFade(fadedOut: boolean): void {
    this.zoneFadeEl.classList.toggle('is-fading', fadedOut);
  }

  /** Sleek JRPG zone entry banner (e.g. EMERALD MEADOW — Lv. 1–10) */
  showZoneEntryBanner(name: string, levelRange: string, subtitle?: string): void {
    this.zoneBannerNameEl.textContent = name.toUpperCase();
    this.zoneBannerSubEl.textContent = subtitle
      ? `${levelRange.toUpperCase()} · ${subtitle.toUpperCase()}`
      : levelRange.toUpperCase();
    this.zoneBannerEl.classList.remove('hidden', 'banner-show');
    void this.zoneBannerEl.offsetWidth;
    this.zoneBannerEl.classList.add('banner-show');
    this.zoneBannerTimer = 2.6;
  }

  /** Show/update/hide the 3-second Return to Town cast bar */
  updateTownRecallProgress(remaining: number, duration: number): void {
    if (remaining <= 0) {
      this.recallBarEl.classList.add('hidden');
      return;
    }
    const pct = Math.max(0, Math.min(100, ((duration - remaining) / Math.max(0.1, duration)) * 100));
    this.recallBarEl.classList.remove('hidden');
    this.recallFillEl.style.width = `${pct.toFixed(1)}%`;
    this.recallTextEl.textContent = `Returning to Aetheria Town... ${remaining.toFixed(1)}s`;
  }

  updateTimeOfDay(state: DayNightState): void {
    if (this.lastTimePhase !== state.phaseId) {
      this.lastTimePhase = state.phaseId;
      this.menuTimeIconEl.className = `hud-drawer-svg phase-${state.phaseId}`;
      this.menuTimeIconEl.innerHTML = TIME_PHASE_ICONS[state.phaseId];
      const pretty =
        state.phaseId === 'day'
          ? 'Day'
          : state.phaseId === 'sunset'
            ? 'Afternoon'
            : state.phaseId === 'night'
              ? 'Night'
              : 'Morning';
      this.menuTimeValEl.textContent = pretty;
    }
  }

  spawnFloatingNumber(evt: FloatingNumberEvent): void {
    const el = document.createElement('div');
    el.className = `float-num float-${evt.style}`;
    el.textContent = evt.text;
    this.floatingLayer.appendChild(el);

    const isLevelUp = evt.style === 'level-up';
    const isLoot =
      evt.style === 'loot-gold' || evt.style === 'loot-common' || evt.style === 'loot-rare';

    this.floatingItems.push({
      el,
      worldPos: evt.worldPos.clone(),
      age: 0,
      duration: isLevelUp ? 1.8 : isLoot ? 1.35 : evt.style === 'finish' ? 1.15 : 0.85,
      riseSpeed: isLevelUp ? 1.15 : isLoot ? 1.25 : evt.style === 'finish' ? 1.85 : 1.4,
    });
  }

  spawnBanner(type: 'BREAK' | 'FINISH', worldPos: THREE.Vector3): void {
    const el = document.createElement('div');
    el.className = type === 'BREAK' ? 'world-banner banner-break' : 'world-banner banner-finish';
    el.innerHTML =
      type === 'BREAK'
        ? `<div class="banner-main">BREAK!</div><div class="banner-sub">1.5× DMG · PRESS [K] TO FINISH</div>`
        : `<div class="banner-main">FINISH!</div><div class="banner-sub">RADIANT EXECUTION</div>`;
    this.floatingLayer.appendChild(el);

    this.floatingItems.push({
      el,
      worldPos: worldPos.clone(),
      age: 0,
      duration: type === 'FINISH' ? 1.45 : 1.3,
      riseSpeed: 0.75,
    });

    this.screenFlashEl.classList.remove('flash-break', 'flash-finish');
    void this.screenFlashEl.offsetWidth;
    this.screenFlashEl.classList.add(type === 'BREAK' ? 'flash-break' : 'flash-finish');
  }

  setCombo(count: number): void {
    if (count >= 2) {
      this.comboEl.classList.remove('hidden');
      this.comboNumEl.textContent = `${count}`;
      this.comboEl.classList.remove('combo-pop');
      void this.comboEl.offsetWidth;
      this.comboEl.classList.add('combo-pop');
    } else {
      this.comboEl.classList.add('hidden');
    }
  }

  showOutcome(victory: boolean): void {
    this.closeMenu();
    this.modalEl.classList.remove('hidden');
    this.modalEl.classList.toggle('outcome-victory', victory);
    this.modalEl.classList.toggle('outcome-defeat', !victory);
    this.modalTitle.textContent = victory ? 'VICTORY!' : 'DEFEATED';
    this.modalSub.textContent = victory
      ? 'The hunting grounds are cleared!'
      : 'You have fallen! Your level, Gold, Skills, and gear are saved — revive in town!';
  }

  hideOutcome(): void {
    this.modalEl.classList.add('hidden');
  }

  clearWorldBars(): void {
    for (const bar of this.minionBars.values()) {
      bar.root.remove();
    }
    this.minionBars.clear();
    for (const pl of this.portalLabels.values()) {
      pl.root.remove();
    }
    this.portalLabels.clear();
  }

  /** Draws the crisp pixel-art portrait (dedicated bust `portrait.png` if present, else Row 0 South Col 0) */
  private renderPlayerPortrait(role: PlayerClass): void {
    const ctx = this.avatarCanvas.getContext('2d');
    if (!ctx) return;
    const atlasSet = this.assets.sprites[role];
    const portraitImg = atlasSet.portrait?.image as
      | (CanvasImageSource & { width?: number; height?: number })
      | undefined;

    ctx.clearRect(0, 0, this.avatarCanvas.width, this.avatarCanvas.height);
    ctx.imageSmoothingEnabled = false;

    if (portraitImg && portraitImg.width && portraitImg.height) {
      const cw = this.avatarCanvas.width;
      const ch = this.avatarCanvas.height;
      const aspect = portraitImg.width / Math.max(1, portraitImg.height);
      let destW = cw;
      let destH = Math.round(destW / Math.max(0.01, aspect));
      if (destH > ch) {
        destH = ch;
        destW = Math.round(destH * aspect);
      }
      const dx = Math.round((cw - destW) / 2);
      const dy = Math.round((ch - destH) / 2);
      ctx.drawImage(portraitImg, 0, 0, portraitImg.width, portraitImg.height, dx, dy, destW, destH);
      this.lastAvatarRole = role;
      return;
    }

    const atlas = atlasSet.idle;
    const img = atlas.texture.image as CanvasImageSource | undefined;
    if (!img) return;

    const destH = this.avatarCanvas.height - 4;
    const aspect = atlas.frameWidth / Math.max(1, atlas.frameHeight);
    const destW = Math.round(destH * aspect);
    const dx = Math.round((this.avatarCanvas.width - destW) / 2);
    const dy = 2;

    ctx.drawImage(img, 0, 0, atlas.frameWidth, atlas.frameHeight, dx, dy, destW, destH);
    this.lastAvatarRole = role;
  }

  update(
    dt: number,
    player: Player | null,
    enemies: Enemy[],
    hasBrokenEnemyInRange: boolean,
    progression: ProgressionSystem,
    bossRespawnRemaining: number | null,
    quests?: QuestSystem,
    npcs: WorldNPC[] = [],
    nearbyNpc: WorldNPC | null = null,
    uiOpen = false,
    world?: WorldManager,
    bossName: string | null = null,
    cameraYaw = 0,
    autoNavState: AutoNavHudState | null = null,
    autoCombatMapState: AutoNavHudState | null = null,
    nearbyLadder: NearbyLadderInfo | null = null,
    bossMapInfo: MinimapBossInfo | null = null,
  ): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.remove('toast-show');
        this.toastEl.classList.add('hidden');
      }
    }
    if (this.zoneBannerTimer > 0) {
      this.zoneBannerTimer -= dt;
      if (this.zoneBannerTimer <= 0) {
        this.zoneBannerEl.classList.remove('banner-show');
        this.zoneBannerEl.classList.add('hidden');
      }
    }

    if (player) {
      // 1. Top-Left Classic MMORPG Player Frame (crisp front-facing character sprite portrait)
      if (this.lastAvatarRole !== player.role) {
        this.renderPlayerPortrait(player.role);
      }
      this.playerNameEl.textContent = player.customName;
      this.playerClassEl.textContent = player.spec.classLabel.toUpperCase();
      this.playerClassEl.className = `player-class-tag role-${player.role}`;
      this.playerLvlEl.textContent = `LV.${player.level}`;
      this.playerCpEl.textContent = `CP ${progression.computeCombatPower().toLocaleString()}`;

      const hpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
      const mpPct = Math.max(0, Math.min(100, (player.mp / Math.max(1, player.maxMp)) * 100));
      this.playerHpFill.style.width = `${hpPct}%`;
      const shieldSuffix =
        player.holyShieldAmount > 0 && player.holyShieldTimer > 0
          ? ` (+${Math.ceil(player.holyShieldAmount)})`
          : '';
      this.playerHpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}${shieldSuffix}`;
      this.playerMpFill.style.width = `${mpPct}%`;
      this.playerMpText.textContent = `${Math.floor(player.mp)} / ${player.maxMp} MP`;
      this.playerFrame.classList.toggle(
        'is-regen',
        player.alive &&
          player.combatCooldownTimer <= 0 &&
          (player.hp < player.maxHp || player.mp < player.maxMp),
      );

      const passiveSig = player.passiveSlots
        .map((pid) => (pid ? `${pid}:${player.getSkillLevel(pid)}` : ''))
        .join('|');
      if (passiveSig !== this.lastPassiveSig) {
        this.lastPassiveSig = passiveSig;
        this.passivesRow.innerHTML = '';
        for (const pid of player.passiveSlots) {
          const sk = getSkillDef(pid);
          if (!sk || !player.isSkillLearned(sk.id)) continue;
          const pLvl = player.getSkillLevel(sk.id);
          const pStats = getScaledPassiveEffects(sk.id, pLvl);
          const badge = document.createElement('span');
          badge.className = 'passive-buff-pip';
          badge.title = `${sk.name} [Lv. ${pLvl}/${MAX_SKILL_LEVEL}]: ${pStats?.summary ?? sk.description}`;
          badge.innerHTML = renderIconHtml(sk.iconId, 'passive-pip-icon');
          this.passivesRow.appendChild(badge);
        }
      }

      // Unified notification counts (unspent SP + claimable quests)
      const readyQuests = quests ? quests.getReadyQuestCount() : 0;
      const ch = progression.character;
      const unspentSkillPoints = ch ? ch.skillPoints : 0;
      const totalMobileAlerts = unspentSkillPoints + readyQuests;

      if (readyQuests > 0) {
        this.menuQuestBadgeEl.textContent = readyQuests > 9 ? '9+' : `${readyQuests}`;
        this.menuQuestBadgeEl.classList.remove('hidden');
      } else {
        this.menuQuestBadgeEl.classList.add('hidden');
      }
      if (unspentSkillPoints > 0) {
        this.menuSkillBadgeEl.textContent = unspentSkillPoints > 9 ? '9+' : `${unspentSkillPoints}`;
        this.menuSkillBadgeEl.classList.remove('hidden');
      } else {
        this.menuSkillBadgeEl.classList.add('hidden');
      }
      if (totalMobileAlerts > 0) {
        this.menuSpBadgeEl.textContent = totalMobileAlerts > 9 ? '9+' : `${totalMobileAlerts}`;
        this.menuSpBadgeEl.classList.remove('hidden');
      } else {
        this.menuSpBadgeEl.classList.add('hidden');
      }

      this.pcMenuSkillBadge.textContent = unspentSkillPoints > 9 ? '9+' : `${unspentSkillPoints}`;
      this.pcMenuSkillBadge.classList.toggle('hidden', unspentSkillPoints <= 0);
      this.pcMenuQuestBadge.textContent = readyQuests > 9 ? '9+' : `${readyQuests}`;
      this.pcMenuQuestBadge.classList.toggle('hidden', readyQuests <= 0);

      // Compact Collapsible HUD Quest Mini-Tracker
      if (quests) {
        this.updateQuestMiniTracker(quests);
      }

      // 2. Bottom PC Action Bar (Graphic Icons + Radial Conic Cooldown Sweeps)
      const equippedWeaponId = progression.character?.equipment.weapon ?? null;
      const equippedWeapon = equippedWeaponId ? getItemDef(equippedWeaponId) : null;
      applyIconToElement(this.slotBasicIcon, equippedWeapon?.iconId ?? `basic_${player.role}`);
      const basicLabels: Record<string, string> = {
        warrior: 'SLASH',
        mage: 'BOLT',
        archer: 'SHOT',
        silat: 'STRIKE',
        support: 'LIGHT',
        assassin: 'DAGGER',
      };
      this.slotBasicName.textContent = basicLabels[player.role] ?? 'ATTACK';

      const slotDefaultTitles: readonly string[] = [
        'Skill 1 (1 / Right Click)',
        'Skill 2 (2)',
        'Ultimate Skill (3)',
      ];
      const slotKeyHints: readonly string[] = ['1', '2', '3'];

      for (const idx of [0, 1, 2] as const) {
        const ui = this.skillSlots[idx];
        const sk = getSkillDef(player.activeSlots[idx]);
        if (!sk) {
          ui.btn.classList.add('slot-locked');
          ui.btn.classList.remove('slot-unlearned', 'skill-finish-ready', 'skill-no-mp', 'skill-cooling');
          ui.icon.style.backgroundImage = 'none';
          ui.name.textContent = idx === 2 ? 'ULTIMATE' : `SKILL ${idx + 1}`;
          ui.mp.textContent = 'LOCKED';
          ui.lvl.classList.add('hidden');
          ui.btn.title = slotDefaultTitles[idx];
          ui.cdSweep.classList.add('hidden');
          continue;
        }

        ui.btn.classList.remove('slot-locked');
        applyIconToElement(ui.icon, sk.iconId);

        const skillLvl = player.getSkillLevel(sk.id);
        const charLevelMet = player.level >= sk.unlockLevel;
        const isLearned = charLevelMet && skillLvl >= 1;

        if (!isLearned) {
          ui.btn.classList.add('slot-unlearned');
          ui.btn.classList.remove('skill-finish-ready', 'skill-no-mp', 'skill-cooling');
          ui.name.textContent = sk.shortName;
          ui.mp.textContent = charLevelMet ? '🔒' : `🔒Lv.${sk.unlockLevel}`;
          ui.lvl.classList.add('hidden');
          ui.cdSweep.classList.add('hidden');
          ui.btn.title = charLevelMet
            ? `${sk.name} [Lv. 0/${MAX_SKILL_LEVEL} · Unlearned] — Learn in Skills menu [K] first!`
            : `${sk.name} [Locked · Req. Lv. ${sk.unlockLevel}] — Unlocks at Character Lv. ${sk.unlockLevel}`;
          continue;
        }

        ui.btn.classList.remove('slot-unlearned');
        const isFinishReady = idx === 0 && hasBrokenEnemyInRange;
        const cdRemain = player.skillCooldowns[idx];
        const cdMax = Math.max(0.1, player.skillMaxCooldowns[idx]);
        const hasMp = player.mp >= sk.mpCost;
        const scaled = player.getScaledSkillStats(sk.id);
        const scaledCd = scaled?.cooldown ?? sk.cooldown;

        if (isFinishReady) {
          ui.btn.classList.add('skill-finish-ready');
          ui.btn.classList.remove('skill-cooling', 'skill-no-mp');
          ui.name.textContent = 'FINISH!';
          ui.mp.textContent = 'FREE';
          ui.lvl.classList.add('hidden');
          ui.btn.title = `FINISH! (${slotKeyHints[idx]}) — Execute a devastating finisher on a broken enemy!`;
          ui.cdSweep.classList.add('hidden');
        } else {
          ui.btn.classList.remove('skill-finish-ready');
          ui.name.textContent = sk.shortName;
          ui.mp.textContent = `${sk.mpCost} MP`;
          ui.lvl.textContent = skillLvl >= MAX_SKILL_LEVEL ? 'MAX' : `Lv.${skillLvl}`;
          ui.lvl.classList.toggle('is-max', skillLvl >= MAX_SKILL_LEVEL);
          ui.lvl.classList.remove('hidden');
          const lvlTag =
            skillLvl >= MAX_SKILL_LEVEL
              ? `Lv. ${MAX_SKILL_LEVEL}/${MAX_SKILL_LEVEL} MAX`
              : `Lv. ${skillLvl}/${MAX_SKILL_LEVEL}`;
          const powerInfo = scaled
            ? ` · ${scaled.primaryLabel} ${scaled.effectivePct}%${scaled.primarySuffix}`
            : '';
          ui.btn.title = `${sk.name} [${lvlTag}] (${slotKeyHints[idx]}) · ${sk.mpCost} MP · ${scaledCd.toFixed(1)}s CD${powerInfo} — ${sk.description}`;
          ui.btn.classList.toggle('skill-no-mp', !hasMp);
          ui.btn.classList.toggle('skill-cooling', cdRemain > 0);

          if (cdRemain > 0) {
            const deg = Math.min(360, (cdRemain / cdMax) * 360);
            ui.cdSweep.classList.remove('hidden');
            ui.cdSweep.style.background = `conic-gradient(rgba(8, 6, 20, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
            ui.cdText.textContent = `${cdRemain.toFixed(1)}`;
          } else {
            ui.cdSweep.classList.add('hidden');
          }
        }
      }

      // Dash Radial Cooldown
      if (player.dashCooldown > 0) {
        const deg = Math.min(360, (player.dashCooldown / player.dashMaxCooldown) * 360);
        this.slotDashCdSweep.classList.remove('hidden');
        this.slotDashCdSweep.style.background = `conic-gradient(rgba(8, 6, 20, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
        this.slotDashCdText.textContent = `${player.dashCooldown.toFixed(1)}`;
      } else {
        this.slotDashCdSweep.classList.add('hidden');
      }

      // Sync PC Customizable Quick-Slots (1..6, empty '+' by default)
      const cqsCfg = progression.getAutoSettings().customQuickSlots;
      this.pcCustomIncBtn.dataset.count = `${cqsCfg.slotCount}`;
      this.pcCustomIncBtn.disabled = cqsCfg.slotCount >= CUSTOM_QS_MAX_PC;
      this.pcCustomDecBtn.disabled = cqsCfg.slotCount <= CUSTOM_QS_MIN;

      const qtyByItem = new Map<string, number>();
      for (const stack of progression.inventory) {
        qtyByItem.set(stack.itemId, (qtyByItem.get(stack.itemId) ?? 0) + stack.quantity);
      }
      const equippedIds = new Set<string>();
      if (progression.character) {
        for (const eqId of Object.values(progression.character.equipment)) {
          if (eqId) equippedIds.add(eqId);
        }
      }

      for (let i = 0; i < CUSTOM_QS_MAX_PC; i++) {
        const ui = this.pcCustomSlots[i];
        const isVisible = i < cqsCfg.slotCount;
        ui.btn.classList.toggle('hidden', !isVisible);
        if (!isVisible) continue;

        const slot = cqsCfg.slots[i];
        ui.keyEl.textContent = slot.keyLabel;
        const content = slot.content;
        if (!content) {
          ui.btn.className = 'hotbar-slot pc-cqs-slot is-empty';
          ui.btn.title = `Empty Custom Slot [${slot.keyLabel}] — Click to assign Item, Skill, or Equip`;
          ui.plus.classList.remove('hidden');
          ui.icon.classList.add('hidden');
          ui.badge.classList.add('hidden');
          ui.cdSweep.classList.add('hidden');
          continue;
        }

        ui.plus.classList.add('hidden');
        ui.icon.classList.remove('hidden');

        if (content.type === 'item') {
          const def = getItemDef(content.itemId);
          const qty = qtyByItem.get(content.itemId) ?? 0;
          const isFp = inferItemResourceType(content.itemId) === 'fp';
          const cdRemain = isFp ? player.mpPotionCooldown : player.hpPotionCooldown;
          ui.btn.className = `hotbar-slot pc-cqs-slot is-item${qty <= 0 ? ' is-empty-qty' : ''}`;
          ui.btn.title = `${def?.name ?? 'Item'} [${slot.keyLabel}] · ×${qty} (Right-click to edit)`;
          if (def) applyIconToElement(ui.icon, def.iconId);
          ui.badge.textContent = `×${qty}`;
          ui.badge.className = 'cqs-top-badge badge-qty';
          if (cdRemain > 0) {
            const deg = Math.min(360, (cdRemain / 4.5) * 360);
            ui.cdSweep.classList.remove('hidden');
            ui.cdSweep.style.background = `conic-gradient(rgba(8, 12, 22, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
            ui.cdText.textContent = cdRemain.toFixed(1);
          } else {
            ui.cdSweep.classList.add('hidden');
          }
        } else if (content.type === 'skill') {
          const sk = getSkillDef(content.skillId);
          const learned = sk ? player.isSkillLearned(sk.id) : false;
          const activeIdx = sk ? player.activeSlots.indexOf(sk.id) : -1;
          const cdRemain = activeIdx >= 0 ? player.skillCooldowns[activeIdx] : 0;
          const cdMax = activeIdx >= 0 ? Math.max(0.1, player.skillMaxCooldowns[activeIdx]) : 1;
          const noMp = sk ? player.mp < sk.mpCost : false;
          ui.btn.className = `hotbar-slot pc-cqs-slot is-skill${!learned ? ' slot-locked' : ''}${noMp ? ' skill-no-mp' : ''}`;
          ui.btn.title = `${sk?.name ?? 'Skill'} [${slot.keyLabel}] (Right-click to edit)`;
          if (sk) applyIconToElement(ui.icon, sk.iconId);
          ui.badge.textContent = sk ? `${sk.mpCost}MP` : '';
          ui.badge.className = 'cqs-top-badge badge-mp';
          if (cdRemain > 0) {
            const deg = Math.min(360, (cdRemain / cdMax) * 360);
            ui.cdSweep.classList.remove('hidden');
            ui.cdSweep.style.background = `conic-gradient(rgba(8, 12, 22, 0.82) ${deg.toFixed(1)}deg, transparent 0deg)`;
            ui.cdText.textContent = cdRemain.toFixed(1);
          } else {
            ui.cdSweep.classList.add('hidden');
          }
        } else {
          const def = getItemDef(content.itemId);
          const isEq = equippedIds.has(content.itemId);
          const inBag = (qtyByItem.get(content.itemId) ?? 0) > 0;
          const missing = !isEq && !inBag;
          ui.btn.className = `hotbar-slot pc-cqs-slot is-equip${isEq ? ' is-equipped' : ''}${missing ? ' is-missing' : ''}`;
          ui.btn.title = `${def?.name ?? 'Gear'} [${slot.keyLabel}] · ${isEq ? 'Equipped' : missing ? 'Missing from bag' : 'Quick-Swap'} (Right-click to edit)`;
          if (def) applyIconToElement(ui.icon, def.iconId);
          ui.cdSweep.classList.add('hidden');
          if (isEq) {
            ui.badge.textContent = 'EQ';
            ui.badge.className = 'cqs-top-badge badge-eq';
          } else if (missing) {
            ui.badge.textContent = '!';
            ui.badge.className = 'cqs-top-badge badge-missing';
          } else {
            ui.badge.classList.add('hidden');
          }
        }
      }

      // Sync Top-Tier PC 5×(1..3) Auto-Slot Grid
      const grid = progression.getAutoSettings().autoGrid;
      this.pcAutoRowLabel.textContent = `${grid.rowCount}/${AUTO_GRID_MAX_ROWS}`;
      this.pcAutoRowLabel.dataset.rows = `${grid.rowCount}`;
      this.pcAutoRowDecBtn.disabled = grid.rowCount <= 1;
      this.pcAutoRowIncBtn.disabled = grid.rowCount >= AUTO_GRID_MAX_ROWS;
      for (let r = 0; r < AUTO_GRID_MAX_ROWS; r++) {
        this.pcAutoRowEls[r].classList.toggle('hidden', r >= grid.rowCount);
      }
      const basicIconId = equippedWeapon?.iconId ?? `basic_${player.role}`;
      const visibleCount = grid.rowCount * AUTO_GRID_COLS;
      for (let idx = 0; idx < visibleCount; idx++) {
        const ui = this.pcAutoGridSlots[idx];
        const entry: AutoSlotEntry | null = grid.slots[idx] ?? null;
        if (!entry) {
          ui.btn.className = 'auto-grid-slot is-empty';
          ui.btn.title = 'Assign Auto Slot';
          ui.plus.classList.remove('hidden');
          ui.icon.classList.add('hidden');
          ui.qty.classList.add('hidden');
          ui.pct.classList.add('hidden');
          ui.cdSweep.classList.add('hidden');
          continue;
        }
        ui.plus.classList.add('hidden');
        ui.icon.classList.remove('hidden');

        if (entry.type === 'basic_attack') {
          ui.btn.className = 'auto-grid-slot is-basic';
          ui.btn.title = 'Basic Attack (Click to edit · Right-click to clear)';
          applyIconToElement(ui.icon, basicIconId);
          ui.qty.classList.add('hidden');
          ui.pct.textContent = 'ATK';
          ui.pct.className = 'auto-grid-pct pct-basic';
          ui.cdSweep.classList.add('hidden');
        } else if (entry.type === 'skill') {
          const sk = getSkillDef(entry.skillId);
          const learned = sk ? player.isSkillLearned(sk.id) : false;
          const activeSlotIdx = sk ? player.activeSlots.indexOf(sk.id) : -1;
          const cdRemain = activeSlotIdx >= 0 ? player.skillCooldowns[activeSlotIdx] : 0;
          const cdMax = activeSlotIdx >= 0 ? Math.max(0.1, player.skillMaxCooldowns[activeSlotIdx]) : 1;
          const noMp = sk ? player.mp < sk.mpCost : false;
          ui.btn.className = `auto-grid-slot is-skill${!learned ? ' is-locked' : ''}${noMp ? ' is-no-mp' : ''}`;
          ui.btn.title = `${sk?.name ?? 'Skill'} (Click to edit · Right-click to clear)`;
          if (sk) applyIconToElement(ui.icon, sk.iconId);
          ui.qty.classList.add('hidden');
          ui.pct.classList.add('hidden');
          if (cdRemain > 0) {
            const deg = Math.min(360, (cdRemain / cdMax) * 360);
            ui.cdSweep.classList.remove('hidden');
            ui.cdSweep.style.background = `conic-gradient(rgba(8, 12, 22, 0.8) ${deg.toFixed(1)}deg, transparent 0deg)`;
          } else {
            ui.cdSweep.classList.add('hidden');
          }
        } else {
          const def = getItemDef(entry.itemId);
          const qty = qtyByItem.get(entry.itemId) ?? 0;
          const isFp = entry.resourceType === 'fp';
          const cdRemain = isFp ? player.mpPotionCooldown : player.hpPotionCooldown;
          ui.btn.className = `auto-grid-slot is-item${qty <= 0 ? ' is-zero-qty' : ''}`;
          ui.btn.title = `${def?.name ?? 'Item'}${entry.thresholdPct ? ` (≤${entry.thresholdPct}%)` : ''} · Click to edit · Right-click to clear`;
          if (def) applyIconToElement(ui.icon, def.iconId);
          ui.qty.textContent = `×${qty}`;
          ui.qty.classList.remove('hidden');
          if (entry.resourceType && entry.thresholdPct) {
            ui.pct.textContent = `${entry.thresholdPct}%`;
            ui.pct.className = `auto-grid-pct ${isFp ? 'pct-fp' : 'pct-hp'}`;
          } else {
            ui.pct.classList.add('hidden');
          }
          if (cdRemain > 0) {
            const deg = Math.min(360, (cdRemain / 4.5) * 360);
            ui.cdSweep.classList.remove('hidden');
            ui.cdSweep.style.background = `conic-gradient(rgba(8, 12, 22, 0.8) ${deg.toFixed(1)}deg, transparent 0deg)`;
          } else {
            ui.cdSweep.classList.add('hidden');
          }
        }
      }

      // Menu Gold Counter
      this.menuGoldValEl.textContent = `${progression.gold}`;

      // Full-width bottom EXP Bar
      const expPct =
        player.expToNextLevel > 0 ? Math.min(100, (player.exp / player.expToNextLevel) * 100) : 100;
      this.expBarFill.style.width = `${expPct.toFixed(1)}%`;
      this.expBarLabel.textContent = `${player.customName.toUpperCase()} (${player.spec.classLabel.toUpperCase()} LV.${player.level})  ·  EXP ${player.exp} / ${player.expToNextLevel} (${Math.floor(expPct)}%)  ·  ATK ${player.atk} · DEF ${player.def}`;
    }

    // 3. Top-Center Constrained Boss HP & Break Gauge / Respawn Pill (ONLY in Boss zones!)
    const inBossZone = world ? world.currentZone.hasBoss : true;
    const boss = inBossZone ? enemies.find((e) => e.isBoss) : undefined;
    if (boss && boss.alive) {
      this.bossPanel.classList.remove('hidden');
      this.bossRespawnChip.classList.add('hidden');
      this.bossNameEl.textContent = boss.name.toUpperCase();
      const lvlPill = this.bossPanel.querySelector('.boss-lvl-pill');
      if (lvlPill) {
        const diff = player ? boss.level - player.level : 0;
        lvlPill.textContent = diff >= 5 ? `💀 LV.${boss.level}` : `LV.${boss.level}`;
        lvlPill.className = `boss-lvl-pill ${
          diff >= 5 ? 'lvl-skull' : diff >= 1 ? 'lvl-caution' : 'lvl-safe'
        }`;
      }
      this.bossHpFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;

      if (boss.isBroken) {
        this.bossBreakFill.style.width = `${Math.max(0, (boss.breakTimer / boss.breakDuration) * 100)}%`;
        this.bossPanel.classList.add('boss-broken');
        this.bossBreakLabel.textContent = 'BREAK! [K]';
      } else {
        this.bossBreakFill.style.width = `${Math.max(0, (boss.breakGauge / boss.maxBreak) * 100)}%`;
        this.bossPanel.classList.remove('boss-broken');
        this.bossBreakLabel.textContent = 'BREAK';
      }
    } else {
      this.bossPanel.classList.add('hidden');
      if (inBossZone && player && bossRespawnRemaining !== null && bossRespawnRemaining > 0) {
        this.bossRespawnChip.classList.remove('hidden');
        this.bossRespawnText.textContent = `${bossName ?? 'Zone Boss'} Respawn: ${Math.ceil(bossRespawnRemaining)}s`;
      } else {
        this.bossRespawnChip.classList.add('hidden');
      }
    }

    // 3b. Top-Right Minimap Live Update & Auto-Walk Status Pill
    if (world) {
      this.minimap.update(
        world,
        player,
        enemies,
        npcs,
        quests,
        cameraYaw,
        autoNavState ?? autoCombatMapState,
        bossMapInfo,
      );
    }

    if (autoNavState && autoNavState.active && !uiOpen && player?.alive) {
      this.autoNavPillEl.classList.remove('hidden');
      this.autoNavPillEl.classList.toggle('is-hunting', autoNavState.mode === 'hunt' && autoNavState.icon === '⚔️');
      this.autoNavIconEl.textContent = autoNavState.icon;
      this.autoNavTextEl.textContent = autoNavState.label;
      if (autoNavState.viaZoneName) {
        this.autoNavViaEl.textContent = `via ${autoNavState.viaZoneName}`;
        this.autoNavViaEl.classList.remove('hidden');
      } else {
        this.autoNavViaEl.classList.add('hidden');
      }
    } else {
      this.autoNavPillEl.classList.add('hidden');
      this.autoNavPillEl.classList.remove('is-hunting');
    }

    // 4. World-projected minion HP + Break bars
    const activeIds = this.activeEnemyIds;
    activeIds.clear();
    for (const enemy of enemies) {
      if (enemy.isBoss || !enemy.alive) continue;
      activeIds.add(enemy.id);
      let bar = this.minionBars.get(enemy.id);
      if (!bar) {
        const root = document.createElement('div');
        root.className = 'minion-bar';
        root.innerHTML = `
          <div class="minion-lvl-tag"></div>
          <div class="minion-hp-track"><div class="minion-hp-fill"></div></div>
          <div class="minion-brk-track"><div class="minion-brk-fill"></div></div>
        `;
        this.enemyBarsLayer.appendChild(root);
        bar = {
          root,
          lvlTag: root.querySelector('.minion-lvl-tag')!,
          hpFill: root.querySelector('.minion-hp-fill')!,
          brkFill: root.querySelector('.minion-brk-fill')!,
        };
        this.minionBars.set(enemy.id, bar);
      }

      _barPos.set(enemy.position.x, enemy.position.y + enemy.height + 0.25, enemy.position.z);
      const proj = this.engine.projectToScreen(_barPos, this.projScratch);
      if (proj.visible) {
        bar.root.style.display = 'block';
        bar.root.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        const lvlDiff = player ? enemy.level - player.level : 0;
        const tierClass = lvlDiff >= 5 ? 'lvl-skull' : lvlDiff >= 1 ? 'lvl-caution' : 'lvl-safe';
        const nextClass = `minion-lvl-tag ${tierClass}`;
        if (bar.lvlTag.className !== nextClass) bar.lvlTag.className = nextClass;
        const nextText = lvlDiff >= 5 ? `💀 Lv.${enemy.level}` : `Lv.${enemy.level}`;
        if (bar.lvlTag.textContent !== nextText) bar.lvlTag.textContent = nextText;
        const hpWidth = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100).toFixed(1)}%`;
        if (bar.hpFill.style.width !== hpWidth) bar.hpFill.style.width = hpWidth;
        const brkPct = enemy.isBroken
          ? (enemy.breakTimer / enemy.breakDuration) * 100
          : (enemy.breakGauge / enemy.maxBreak) * 100;
        const brkWidth = `${Math.max(0, brkPct).toFixed(1)}%`;
        if (bar.brkFill.style.width !== brkWidth) bar.brkFill.style.width = brkWidth;
        bar.root.classList.toggle('minion-broken', enemy.isBroken);
      } else if (bar.root.style.display !== 'none') {
        bar.root.style.display = 'none';
      }
    }

    for (const [id, bar] of this.minionBars.entries()) {
      if (!activeIds.has(id)) {
        bar.root.remove();
        this.minionBars.delete(id);
      }
    }

    // 4b. World-projected NPC Overhead Nameplates & Dynamic Per-NPC Quest Markers (only when visible in Town)
    const activeNpcIds = this.activeNpcIds;
    activeNpcIds.clear();
    for (const npc of npcs) {
      if (!npc.group.visible) continue;
      activeNpcIds.add(npc.id);
      let ui = this.npcLabels.get(npc.id);
      if (!ui) {
        const root = document.createElement('div');
        root.className = `npc-world-label role-${npc.role}`;
        root.innerHTML = `
          <span class="npc-quest-marker hidden"></span>
          <span class="npc-badge">${npc.badgeText}</span>
          <span class="npc-nameplate">${npc.name}</span>
        `;
        root.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!uiOpen) {
            this.callbacks.onTalkToNPC(npc);
          }
        });
        this.npcLabelsLayer.appendChild(root);
        ui = {
          root,
          markerEl: root.querySelector('.npc-quest-marker')!,
          badgeEl: root.querySelector('.npc-badge')!,
        };
        this.npcLabels.set(npc.id, ui);
      }

      const markerState = quests ? quests.getNpcMarkerState(npc.role) : 'none';
      if (npc.role === 'quest') {
        ui.badgeEl.classList.add('hidden');
      } else {
        ui.badgeEl.classList.remove('hidden');
      }

      let nextMarkerText = ui.markerEl.textContent ?? '';
      let nextMarkerClass = 'npc-quest-marker hidden';
      if (markerState === 'claim') {
        nextMarkerText = '?';
        nextMarkerClass = 'npc-quest-marker marker-claim';
      } else if (markerState === 'talk' || markerState === 'available') {
        nextMarkerText = '!';
        nextMarkerClass = 'npc-quest-marker marker-avail';
      } else if (markerState === 'progress') {
        nextMarkerText = '?';
        nextMarkerClass = 'npc-quest-marker marker-progress';
      }
      if (ui.markerEl.className !== nextMarkerClass) ui.markerEl.className = nextMarkerClass;
      if (ui.markerEl.textContent !== nextMarkerText) ui.markerEl.textContent = nextMarkerText;

      const isNearby = nearbyNpc?.id === npc.id && !uiOpen;
      ui.root.classList.toggle('is-nearby', isNearby);

      _barPos.set(npc.position.x, npc.position.y + npc.height + 0.16, npc.position.z);
      const proj = this.engine.projectToScreen(_barPos, this.projScratch);
      if (proj.visible && player && !uiOpen) {
        if (ui.root.style.display !== 'flex') ui.root.style.display = 'flex';
        ui.root.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
      } else if (ui.root.style.display !== 'none') {
        ui.root.style.display = 'none';
      }
    }

    for (const [id, ui] of this.npcLabels.entries()) {
      if (!activeNpcIds.has(id)) {
        ui.root.remove();
        this.npcLabels.delete(id);
      }
    }

    // 4b-2. World-projected Directional Zone Portal Signposts
    const activePortalKeys = this.activePortalKeys;
    activePortalKeys.clear();
    if (world) {
      for (const portal of world.portals) {
        const key = `${world.currentZone.key}:${portal.direction}`;
        activePortalKeys.add(key);
        let pl = this.portalLabels.get(key);
        if (!pl) {
          const root = document.createElement('div');
          root.className = `portal-world-sign ${
            portal.targetZoneKey === '0,0' ? 'portal-town' : 'portal-wild'
          }`;
          root.innerHTML = `
            <span class="portal-sign-main"></span>
            <span class="portal-sign-sub"></span>
          `;
          this.portalLabelsLayer.appendChild(root);
          pl = {
            root,
            mainEl: root.querySelector('.portal-sign-main')!,
            subEl: root.querySelector('.portal-sign-sub')!,
          };
          this.portalLabels.set(key, pl);
        }
        if (pl.mainEl.textContent !== portal.label) pl.mainEl.textContent = portal.label;
        if (pl.subEl.textContent !== portal.subLabel) pl.subEl.textContent = portal.subLabel;

        _barPos.set(portal.position.x, portal.position.y + 3.25, portal.position.z);
        const proj = this.engine.projectToScreen(_barPos, this.projScratch);
        if (proj.visible && player && !uiOpen) {
          if (pl.root.style.display !== 'flex') pl.root.style.display = 'flex';
          pl.root.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        } else if (pl.root.style.display !== 'none') {
          pl.root.style.display = 'none';
        }
      }
    }
    for (const [key, pl] of this.portalLabels.entries()) {
      if (!activePortalKeys.has(key)) {
        pl.root.remove();
        this.portalLabels.delete(key);
      }
    }

    // 4c. PC Floating Proximity Prompt (`[F] Talk to <NPC>` or `[F] Climb Up/Down`)
    const canShowPrompt = !uiOpen && player && player.alive && !(autoNavState && autoNavState.active);
    this.activePromptNpc = canShowPrompt ? nearbyNpc : null;
    this.activePromptLadder =
      canShowPrompt && !this.activePromptNpc && !player.isClimbing ? nearbyLadder : null;

    if (this.activePromptNpc) {
      const nextKey = `npc:${this.activePromptNpc.id}:${this.activePromptNpc.name}`;
      if (this.lastPromptKey !== nextKey) {
        this.lastPromptKey = nextKey;
        this.npcPromptTextEl.innerHTML = `Talk to <b id="hud-npc-prompt-name">${this.activePromptNpc.name}</b>`;
      }
      this.npcPromptBtn.classList.remove('hidden');
    } else if (this.activePromptLadder) {
      const nextKey = `ladder:${this.activePromptLadder.promptText}`;
      if (this.lastPromptKey !== nextKey) {
        this.lastPromptKey = nextKey;
        this.npcPromptTextEl.innerHTML = `<b>${this.activePromptLadder.promptText}</b>`;
      }
      this.npcPromptBtn.classList.remove('hidden');
    } else {
      if (this.lastPromptKey !== '') this.lastPromptKey = '';
      this.npcPromptBtn.classList.add('hidden');
    }

    // 5. Floating combat / loot / level-up numbers
    for (let i = this.floatingItems.length - 1; i >= 0; i--) {
      const item = this.floatingItems[i];
      item.age += dt;
      item.worldPos.y += item.riseSpeed * dt;
      const t = item.age / item.duration;

      if (t >= 1) {
        item.el.remove();
        this.floatingItems.splice(i, 1);
        continue;
      }

      const proj = this.engine.projectToScreen(item.worldPos, this.projScratch);
      if (proj.visible) {
        const fade = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;
        const popScale = t < 0.12 ? 0.7 + (t / 0.12) * 0.45 : 1.15 - Math.min(0.15, (t - 0.12) * 0.4);
        item.el.style.opacity = `${Math.max(0, fade)}`;
        item.el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -50%) scale(${popScale})`;
      } else {
        item.el.style.opacity = '0';
      }
    }
  }

  private updateQuestMiniTracker(quests: QuestSystem): void {
    const tracked = quests.getTrackedQuest();
    const elderState = quests.getElderMarkerState();

    const isMobile = this.root.classList.contains('mode-mobile');
    const sig = tracked
      ? `${isMobile ? 'm' : 'p'}|${tracked.def.id}|${tracked.state.status}|${tracked.def.objectives
          .map((o) => `${o.id}:${tracked.state.progress[o.id] ?? 0}`)
          .join(',')}`
      : `${isMobile ? 'm' : 'p'}|none|${elderState}`;

    if (sig === this.lastQuestTrackerSig) return;
    this.lastQuestTrackerSig = sig;

    if (!tracked) {
      this.currentTrackedQuestId = null;
      this.questTrackerEl.classList.remove('is-ready');
      this.questTrackerTitleEl.textContent = 'Quests';
      this.questTrackerGoBtn.textContent = '🧭';
      this.questTrackerGoBtn.title = elderState === 'available' ? 'Walk to Elder Kael' : 'Open Quest Journal';
      this.questTrackerBodyEl.innerHTML =
        elderState === 'available'
          ? `<div class="hud-qt-hint">✦ Tap to walk to <b>Elder Kael (!)</b></div>`
          : `<div class="hud-qt-hint">No active quests</div>`;
      return;
    }

    const { def, state } = tracked;
    this.currentTrackedQuestId = def.id;
    const isReady = state.status === 'ready';
    const hasHuntObj =
      !isReady &&
      def.objectives.some(
        (o) => (state.progress[o.id] ?? 0) < o.target && (o.kind === 'kill' || o.kind === 'collect'),
      );
    this.questTrackerGoBtn.textContent = hasHuntObj ? '⚔️' : '🧭';
    this.questTrackerGoBtn.title = isReady
      ? `Walk to ${def.giverName} to claim rewards`
      : hasHuntObj
        ? `Auto-Hunt: ${def.title}`
        : `Auto-Walk: ${def.title}`;
    this.questTrackerEl.classList.toggle('is-ready', isReady);
    const typePrefix = def.type === 'main' ? '[MAIN] ' : def.type === 'daily' ? '[DAILY] ' : '[SIDE] ';
    this.questTrackerTitleEl.textContent = `${typePrefix}${def.title}`;

    if (isReady) {
      this.questTrackerBodyEl.innerHTML = `
        <div class="hud-qt-ready-line">✓ Ready — Tap to visit ${def.giverName}!</div>
      `;
    } else {
      const lines = def.objectives
        .map((obj) => {
          const cur = state.progress[obj.id] ?? 0;
          const done = cur >= obj.target;
          const labelText = isMobile
            ? obj.label.replace(/\s*\[[A-Z0-9]+\]/g, '')
            : obj.label;
          return `
            <div class="hud-qt-obj ${done ? 'is-done' : ''}">
              <span class="hud-qt-obj-name">${done ? '✓ ' : '· '}${labelText}</span>
              <span class="hud-qt-obj-val">${cur}/${obj.target}</span>
            </div>
          `;
        })
        .join('');
      this.questTrackerBodyEl.innerHTML = lines;
    }
  }
}

const _barPos = new THREE.Vector3();
