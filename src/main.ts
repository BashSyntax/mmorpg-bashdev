import * as THREE from 'three';
import './style.css';
import { EXPECTED_SPRITE_SHEETS, loadGameAssets, type GameAssets } from './assets/PixelArtGenerator';
import { Engine } from './core/Engine';
import { InputManager } from './core/Input';
import { AudioSynth } from './core/AudioSynth';
import { WorldManager, type PortalDirection, type ZoneDefinition } from './world/WorldManager';
import { modelLoader } from './world/ModelLoader';
import { Player } from './entities/Player';
import type { Enemy } from './entities/Enemy';
import { createSanctuaryNPCs, syncNPCsForZone, type WorldNPC } from './entities/NPC';
import { CombatSystem } from './combat/CombatSystem';
import { HUD } from './ui/HUD';
import { EquipmentModal, type ModalTabId } from './ui/EquipmentModal';
import { InventoryModal } from './ui/InventoryModal';
import { SkillsModal } from './ui/SkillsModal';
import { ShopModal } from './ui/ShopModal';
import { BlacksmithModal } from './ui/BlacksmithModal';
import { QuestModal } from './ui/QuestModal';
import { WorldMapModal } from './ui/WorldMapModal';
import { CharacterSelectScreen } from './ui/CharacterSelectScreen';
import { preloadIconSheets } from './ui/IconMapper';
import { TouchControls } from './ui/TouchControls';
import { QuickSlotBar } from './ui/QuickSlotBar';
import { QuickSlotConfigModal } from './ui/QuickSlotConfigModal';
import { AutoSettingsModal } from './ui/AutoSettingsModal';
import { AutoSlotPickerPopover } from './ui/AutoSlotPickerPopover';
import { CustomQuickSlotPickerPopover } from './ui/CustomQuickSlotPickerPopover';
import { SettingsModal } from './ui/SettingsModal';
import { LoadingScreen } from './ui/LoadingScreen';
import {
  MobileFullscreenGate,
  enterFullscreenAndLandscape,
  isDocumentFullscreen,
  toggleFullscreenLandscape,
} from './ui/MobileFullscreenGate';
import { DayNightCycle, PHASE_DURATION_SECONDS } from './systems/DayNightCycle';
import { ProgressionSystem, type LevelUpEvent } from './systems/ProgressionSystem';
import { AutoNavigationSystem } from './systems/AutoNavigationSystem';
import { AutoCombatSystem } from './systems/AutoCombatSystem';
import {
  QuestSystem,
  type QuestClaimResult,
  type QuestDefinition,
  type QuestUpdateNotice,
} from './systems/QuestSystem';
import { LootSystem } from './systems/LootSystem';
import { SpawnerSystem } from './systems/SpawnerSystem';
import { SettingsManager } from './systems/Settings';
import {
  CUSTOM_QS_MAX_PC,
  CUSTOM_QS_MIN,
  getActiveAutoSlots,
  inferItemResourceType,
  POTION_COOLDOWN_SECONDS,
  type AutoSlotEntry,
  type CustomQuickSlotContent,
  type QuickSlotEntry,
} from './systems/AutoSettings';
import { getItemDef, type EquipSlot } from './systems/Items';
import { getSkillDef, type PlayerClass } from './systems/SkillsSystem';

interface CoreServices {
  canvas: HTMLCanvasElement;
  hudRoot: HTMLElement;
  engine: Engine;
  input: InputManager;
  audio: AudioSynth;
  dayNight: DayNightCycle;
  settings: SettingsManager;
  progression: ProgressionSystem;
}

const IDLE_NAV_STEP: {
  moveDir: null;
  aimDir?: undefined;
  triggerBasicAttack?: undefined;
  triggerSkillSlot?: undefined;
  toastMessage?: undefined;
  objectiveCompleted?: undefined;
  arrivedNpcRole?: undefined;
  arrivedQuestId?: undefined;
} = { moveDir: null };

class HD2DActionRPG {
  private readonly engine: Engine;
  private readonly input: InputManager;
  private readonly audio: AudioSynth;
  private readonly assets: GameAssets;
  private readonly world: WorldManager;
  private readonly dayNight: DayNightCycle;

  private readonly settings: SettingsManager;
  private readonly progression: ProgressionSystem;
  private readonly quests: QuestSystem;
  private readonly autoNav = new AutoNavigationSystem();
  private readonly autoCombat = new AutoCombatSystem();
  private readonly loot: LootSystem;
  private readonly spawner: SpawnerSystem;

  private player: Player | null = null;
  private enemies: Enemy[] = [];
  private readonly npcs: WorldNPC[] = [];

  private readonly combat: CombatSystem;
  private readonly hud: HUD;
  private readonly equipmentModal: EquipmentModal;
  private readonly inventoryModal: InventoryModal;
  private readonly skillsModal: SkillsModal;
  private readonly shopModal: ShopModal;
  private readonly blacksmithModal: BlacksmithModal;
  private readonly questModal: QuestModal;
  private readonly worldMapModal: WorldMapModal;
  private readonly autoSettingsModal: AutoSettingsModal;
  private readonly settingsModal: SettingsModal;
  private readonly quickSlotConfigModal: QuickSlotConfigModal;
  private readonly charSelect: CharacterSelectScreen;
  private readonly quickSlotBar: QuickSlotBar;
  private readonly touchControls: TouchControls;
  private readonly autoSlotPicker: AutoSlotPickerPopover;
  private readonly customSlotPicker: CustomQuickSlotPickerPopover;
  private readonly mobileGate: MobileFullscreenGate;

  private playerDefeated = false;
  private inCharacterSelect = false;
  private loopRunning = false;
  private lastTimestamp = performance.now();
  private vitalsSaveTimer = 0;
  private isTransitioningZone = false;
  private portalCooldownTimer = 0;
  private readonly singlePlayerArr: Player[] = [];
  private readonly charSelectLookAt = new THREE.Vector3(0, 0.08, 7.2);

  constructor(core: CoreServices, assets: GameAssets) {
    this.assets = assets;
    const { hudRoot } = core;

    this.engine = core.engine;
    this.input = core.input;
    this.audio = core.audio;
    this.dayNight = core.dayNight;
    this.settings = core.settings;
    this.audio.setBgmVolume(this.settings.bgmVolume);
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.audio.setMuted(this.settings.muted);
    this.audio.setBgmTrack('town');
    this.progression = core.progression;
    this.quests = new QuestSystem(this.progression);

    // 3D HD-2D Multi-Zone Square Grid World + Aetheria Town Safe Zone NPCs
    this.world = new WorldManager(this.assets);
    this.engine.scene.add(this.world.group);
    this.npcs = createSanctuaryNPCs(this.engine.scene, this.assets);
    syncNPCsForZone(this.npcs, this.world);
    this.engine.applyDayNight(this.dayNight.state);
    this.world.applyDayNight(this.dayNight.state);

    // Classic Single-Character HUD
    this.hud = new HUD(hudRoot, this.engine, this.assets, {
      onRestart: () => this.reviveAndRespawn(),
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.settings.setMuted(muted);
        this.settingsModal.updateMuteState(muted);
        return muted;
      },
      onAdvanceTime: () => this.advanceTimePhase(),
      onHotbarBasicAttack: () => {
        if (!this.isAnyModalOpen()) {
          this.cancelAutoNavigation(false);
          this.input.triggerVirtualAttack();
        }
      },
      onHotbarSkill: (slot) => {
        if (!this.isAnyModalOpen()) {
          this.cancelAutoNavigation(false);
          this.input.triggerVirtualSkill(slot);
        }
      },
      onHotbarDash: () => {
        if (!this.isAnyModalOpen()) {
          this.cancelAutoNavigation(false);
          this.input.triggerVirtualDash();
        }
      },
      onHotbarJump: () => {
        if (!this.isAnyModalOpen()) {
          this.cancelAutoNavigation(false);
          this.input.triggerVirtualJump();
        }
      },
      onExecuteCustomQuickSlot: (slotIdx) => this.handleExecuteCustomQuickSlot(slotIdx),
      onOpenCustomQuickSlotPicker: (slotIdx) => this.handleOpenCustomQuickSlotPicker(slotIdx),
      onSetCustomQuickSlotCount: (count) => this.handleSetCustomQuickSlotCount(count),
      onToggleAutoCombat: () => this.handleToggleAutoCombat(),
      onOpenAutoSlotPicker: (slotIdx) => this.handleOpenAutoSlotPicker(slotIdx),
      onClearAutoGridSlot: (slotIdx) => this.handleSetAutoGridSlot(slotIdx, null),
      onSetAutoGridRowCount: (rows) => this.handleSetAutoGridRowCount(rows),
      onOpenAutoSettings: () => this.openAutoSettingsModal(),
      onOpenSettings: () => this.openSettingsModal(),
      onOpenQuickSlotConfig: () => this.openQuickSlotConfigModal(),
      onToggleCharacter: () => this.toggleEquipmentModal(),
      onToggleInventory: () => this.toggleInventoryModal(),
      onToggleSkills: () => this.toggleSkillsModal(),
      onToggleQuests: () => this.toggleQuestModal(),
      onToggleWorldMap: () => this.toggleWorldMapModal(),
      onResetCamera: () => {
        this.engine.cameraController.reset();
        this.audio.playSwitch();
      },
      onCancelAutoNav: () => this.cancelAutoNavigation(true),
      onStartQuestAutoNav: (questId) => this.handleStartQuestAutoNav(questId),
      onTalkToNPC: (npc) => this.openNPCModal(npc),
      onClimbLadder: (info) => this.handleClimbLadder(info.ladder, info.direction),
      onSetControlMode: (mode) => {
        this.settings.setControlMode(mode);
        const label =
          mode === 'auto'
            ? `Auto (${this.settings.isMobileMode ? 'Mobile' : 'PC'})`
            : mode === 'mobile'
              ? 'Mobile Touch'
              : 'PC Controls';
        this.hud.showBannerToast(`Control Mode: ${label}`, 'info', 2.0);
      },
      onToggleFullscreen: () => {
        this.audio.unlock();
        void toggleFullscreenLandscape().then((active) => {
          this.hud.updateFullscreenState(active);
          this.engine.resizeNow();
          window.setTimeout(() => this.engine.resizeNow(), 100);
        });
      },
    });
    this.hud.updateTimeOfDay(this.dayNight.state);
    this.hud.updateFullscreenState(isDocumentFullscreen());

    this.quickSlotBar = new QuickSlotBar(hudRoot, {
      onActivateSlot: (slotIndex, entry) => this.handleActivateQuickSlot(slotIndex, entry),
      onOpenConfig: (slotIndex) => this.openQuickSlotConfigModal(slotIndex),
      onToggleAutoCombat: () => this.handleToggleAutoCombat(),
      onOpenAutoSettings: () => this.openAutoSettingsModal(),
    });

    this.touchControls = new TouchControls(hudRoot, this.input, {
      onTalkNPC: () => this.handleTalkToNearbyNPC(),
      onClimbLadder: () => this.handleClimbNearbyLadder(),
      onToggleAutoCombat: () => this.handleToggleAutoCombat(),
      onOpenAutoSlotPicker: (slotIdx) => this.handleOpenAutoSlotPicker(slotIdx),
      onSetAutoGridRowCount: (rows) => this.handleSetAutoGridRowCount(rows),
      onSaveAutoGrid: () => {
        this.progression.save();
        this.audio.playSwitch();
        this.hud.showBannerToast('Auto Setup saved!', 'info', 1.6);
      },
      onExecuteCustomQuickSlot: (slotIdx) => this.handleExecuteCustomQuickSlot(slotIdx),
      onOpenCustomQuickSlotPicker: (slotIdx) => this.handleOpenCustomQuickSlotPicker(slotIdx),
      onSetCustomQuickSlotCount: (count) => this.handleSetCustomQuickSlotCount(count),
    });

    this.autoSlotPicker = new AutoSlotPickerPopover(hudRoot, {
      onUpdateSlot: (slotIdx, entry) => this.handleSetAutoGridSlot(slotIdx, entry),
    });

    this.customSlotPicker = new CustomQuickSlotPickerPopover(hudRoot, {
      onAssignContent: (slotIdx, content) => this.handleAssignCustomQuickSlot(slotIdx, content),
      onRebindKey: (slotIdx, keyCode, keyLabel) => this.handleRebindCustomQuickSlot(slotIdx, keyCode, keyLabel),
      onShowToast: (msg, variant) => this.hud.showBannerToast(msg, variant ?? 'info', 2.0),
    });

    this.mobileGate = new MobileFullscreenGate(hudRoot, {
      onUnlockAudio: () => this.audio.unlock(),
      onViewportChanged: () => {
        this.hud.updateFullscreenState(isDocumentFullscreen());
        this.engine.resizeNow();
      },
    });

    const syncFsButton = () => this.hud.updateFullscreenState(isDocumentFullscreen());
    document.addEventListener('fullscreenchange', syncFsButton);
    document.addEventListener('webkitfullscreenchange', syncFsButton);

    this.equipmentModal = new EquipmentModal(hudRoot, this.progression, this.assets, {
      onEquipFromBag: (uid) => this.handleInventoryUseSlot(uid),
      onUnequipSlot: (slot) => this.handleInventoryUnequip(slot),
      onToggleEquippedLock: (slot) => {
        const res = this.progression.toggleEquippedLock(slot);
        if (res.ok) this.audio.playSwitch();
        else this.audio.playDenied();
        return res;
      },
      onAutoEquipBest: () => {
        this.syncVitalsToProgression();
        const res = this.progression.autoEquipBest();
        if (res.ok) {
          this.audio.playEquip();
          this.syncStatsFromProgression(false);
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onUnequipAll: () => {
        this.syncVitalsToProgression();
        const res = this.progression.unequipAll();
        if (res.ok) {
          this.audio.playEquip();
          this.syncStatsFromProgression(false);
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onSwitchTab: (tab) => this.openModalTab(tab),
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.inventoryModal = new InventoryModal(hudRoot, this.progression, {
      onUseSlot: (uid) => this.handleInventoryUseSlot(uid),
      onUnequipSlot: (slot) => this.handleInventoryUnequip(slot),
      onToggleLock: (uid, equipSlot) => {
        const res = equipSlot
          ? this.progression.toggleEquippedLock(equipSlot)
          : this.progression.toggleSlotLock(uid);
        if (res.ok) this.audio.playSwitch();
        else this.audio.playDenied();
        return res;
      },
      onDropSlot: (uid, amount) => {
        const res = this.progression.dropInventorySlot(uid, amount);
        if (res.ok) this.audio.playSwing(0);
        else this.audio.playDenied();
        return res;
      },
      onClearJunk: () => {
        const res = this.progression.clearJunk();
        if (res.ok) this.audio.playSwing(1);
        else this.audio.playDenied();
        return res;
      },
      onExpandBag: () => {
        const res = this.progression.expandInventory();
        if (res.ok) this.audio.playLevelUp();
        else this.audio.playDenied();
        return res;
      },
      onSort: (mode) => {
        this.progression.sortInventory(mode);
        this.audio.playSwitch();
      },
      onResetSave: () => this.handleResetToCharSelect(),
      onSwitchTab: (tab) => this.openModalTab(tab),
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.skillsModal = new SkillsModal(hudRoot, this.progression, {
      onAssignActive: (slotIndex, skillId) => {
        const res = this.progression.assignActiveSkill(slotIndex, skillId);
        if (res.ok) {
          this.audio.playEquip();
          this.syncStatsFromProgression(false);
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onAssignPassive: (slotIndex, skillId) => {
        const res = this.progression.assignPassiveSkill(slotIndex, skillId);
        if (res.ok) {
          this.audio.playEquip();
          this.syncStatsFromProgression(false);
          if (this.inventoryModal.openState) this.inventoryModal.render();
          if (this.equipmentModal.openState) this.equipmentModal.render();
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onUpgradeSkill: (skillId) => {
        const res = this.progression.upgradeSkill(skillId);
        if (res.ok) {
          this.audio.playSkillUpgrade();
          this.syncStatsFromProgression(false);
          this.hud.showBannerToast(res.message, 'gold', 2.2);
          const syncRes = this.quests.onSkillUpgraded();
          this.handleSkillQuestSync(syncRes);
          if (this.equipmentModal.openState) this.equipmentModal.render();
          if (this.inventoryModal.openState) this.inventoryModal.render();
          if (this.questModal.openState) this.questModal.render();
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onResetSkills: () => {
        const res = this.progression.resetSkills();
        if (res.ok) {
          this.audio.playSwitch();
          this.syncStatsFromProgression(false);
          this.hud.showBannerToast(res.message, 'gold', 2.6);
          if (this.equipmentModal.openState) this.equipmentModal.render();
          if (this.inventoryModal.openState) this.inventoryModal.render();
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onSwitchTab: (tab) => this.openModalTab(tab),
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.shopModal = new ShopModal(hudRoot, this.progression, {
      onBuy: (itemId, quantity) => {
        const res = this.progression.buyFromShop(itemId, quantity);
        if (res.ok) this.audio.playCoins();
        else this.audio.playDenied();
        return res;
      },
      onSellSlot: (uid, amount) => {
        const res = this.progression.sellInventorySlot(uid, amount);
        if (res.ok) {
          this.audio.playCoins();
          if (res.goldEarned && this.player) {
            this.hud.spawnFloatingNumber({
              worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.4, 0)),
              text: `+${res.goldEarned} Gold`,
              style: 'loot-gold',
            });
          }
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onSellBatch: (uids) => {
        const res = this.progression.sellInventorySlots(uids);
        if (res.ok) {
          this.audio.playCoins();
          if (res.goldEarned) {
            this.hud.showBannerToast(res.message, 'gold', 2.5);
            if (this.player) {
              this.hud.spawnFloatingNumber({
                worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.4, 0)),
                text: `+${res.goldEarned} Gold`,
                style: 'loot-gold',
              });
            }
          }
          if (this.inventoryModal.openState) this.inventoryModal.render();
          if (this.equipmentModal.openState) this.equipmentModal.render();
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onSellAllJunk: () => {
        const res = this.progression.sellAllJunk();
        if (res.ok) {
          this.audio.playCoins();
          if (res.goldEarned) {
            this.hud.showBannerToast(`Sold Junk: +${res.goldEarned} Gold`, 'gold', 2.4);
            if (this.player) {
              this.hud.spawnFloatingNumber({
                worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.4, 0)),
                text: `+${res.goldEarned} Gold`,
                style: 'loot-gold',
              });
            }
          }
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onClose: () => {
        this.npcs.find((n) => n.role === 'merchant')?.restoreHomeFacing();
        this.syncTouchControlsVisibility();
      },
    });

    this.blacksmithModal = new BlacksmithModal(hudRoot, this.progression, {
      onOpen: () => {
        const notices = this.quests.syncEnhanceObjectives();
        this.notifyQuestUpdates(notices);
      },
      onEnhance: (target) => {
        this.syncVitalsToProgression();
        const res = this.progression.enhanceEquipment(target);
        if (res.ok && res.succeeded) {
          this.audio.playForgeSuccess();
          this.syncStatsFromProgression(false);
          const talkNotices = this.quests.onTalkToNpc('blacksmith');
          const enhNotices = this.quests.onGearEnhanced(res.newLevel);
          const syncNotices = this.quests.syncEnhanceObjectives();
          this.notifyQuestUpdates([...talkNotices, ...enhNotices, ...syncNotices]);
          if (this.equipmentModal.openState) this.equipmentModal.render();
          if (this.inventoryModal.openState) this.inventoryModal.render();
          if (this.questModal.openState) this.questModal.render();
        } else if (res.ok && !res.succeeded) {
          this.audio.playForgeFail();
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onClose: () => {
        this.npcs.find((n) => n.role === 'blacksmith')?.restoreHomeFacing();
        this.syncTouchControlsVisibility();
      },
    });

    this.questModal = new QuestModal(hudRoot, this.quests, this.progression, {
      onAcceptQuest: (questId) => {
        const res = this.quests.acceptQuest(questId);
        if (res.ok) {
          this.audio.playQuestFanfare();
          this.hud.showBannerToast(res.message, 'gold', 2.6);
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onClaimQuest: (questId) => {
        this.syncVitalsToProgression();
        const res = this.quests.claimQuest(questId);
        if (res.ok) {
          this.audio.playQuestFanfare();
          this.syncStatsFromProgression(Boolean(res.levelUp));
          if (res.levelUp && this.player) {
            this.handleLevelUp(res.levelUp);
          } else {
            this.hud.showBannerToast(res.message, 'gold', 3.4);
          }
          if (res.newlyUnlockedMain && res.newlyUnlockedMain.length > 0) {
            this.announceUnlockedMainQuests(res.newlyUnlockedMain);
          }
          if (this.inventoryModal.openState) this.inventoryModal.render();
          if (this.equipmentModal.openState) this.equipmentModal.render();
        } else {
          this.audio.playDenied();
        }
        return res;
      },
      onTrackQuest: (questId) => {
        this.quests.setTrackedQuest(questId);
        this.audio.playSwitch();
      },
      onAutoNavigateQuest: (questId) => {
        this.handleStartQuestAutoNav(questId);
      },
      onOpenNpcService: (role) => {
        this.closeAllModals();
        this.audio.playSwitch();
        if (role === 'merchant') this.shopModal.open('buy');
        else this.blacksmithModal.open();
        this.syncTouchControlsVisibility();
      },
      onClose: () => {
        for (const npc of this.npcs) npc.restoreHomeFacing();
        this.syncTouchControlsVisibility();
      },
    });

    this.worldMapModal = new WorldMapModal(hudRoot, this.world, this.quests, this.progression, {
      onTravelToZone: (zone) => this.startAutoTravelToZone(zone),
      isPlayerAlive: () => Boolean(this.player?.alive && !this.playerDefeated),
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.autoSettingsModal = new AutoSettingsModal(hudRoot, this.progression, {
      onSettingsChanged: () => this.audio.playSwitch(),
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.settingsModal = new SettingsModal(hudRoot, this.settings, {
      onGraphicsQualityChange: (quality) => {
        this.audio.playSwitch();
        this.hud.showBannerToast(`Graphics Quality: ${quality.toUpperCase()}`, 'info', 2.0);
      },
      onControlModeChange: (mode) => {
        this.audio.playSwitch();
        const label =
          mode === 'auto'
            ? `Auto (${this.settings.isMobileMode ? 'Mobile' : 'PC'})`
            : mode === 'mobile'
              ? 'Mobile Touch'
              : 'PC Controls';
        this.hud.showBannerToast(`Control Mode: ${label}`, 'info', 2.0);
      },
      onBgmVolumeChange: (vol) => {
        this.audio.unlock();
        this.audio.setBgmVolume(vol);
      },
      onSfxVolumeChange: (vol) => {
        this.audio.unlock();
        this.audio.setSfxVolume(vol);
        this.audio.playSwitch();
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.settings.setMuted(muted);
        return muted;
      },
      onToggleFullscreen: () => {
        this.audio.unlock();
        void toggleFullscreenLandscape().then((active) => {
          this.hud.updateFullscreenState(active);
          this.settingsModal.updateFullscreenState(active);
          this.engine.resizeNow();
          window.setTimeout(() => this.engine.resizeNow(), 100);
        });
      },
      onClose: () => this.syncTouchControlsVisibility(),
    });
    this.settingsModal.updateFullscreenState(isDocumentFullscreen());

    this.quickSlotConfigModal = new QuickSlotConfigModal(hudRoot, this.progression, {
      onAssignSlot: (slotIndex, entry) => {
        const res = this.progression.setQuickSlot(slotIndex, entry);
        if (res.ok) this.audio.playEquip();
        else this.audio.playDenied();
        return res;
      },
      onResetDefaults: () => {
        this.progression.resetQuickSlots();
        this.audio.playSwitch();
      },
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.charSelect = new CharacterSelectScreen(hudRoot, this.assets);

    this.applyControlMode();
    this.settings.onChange(() => this.applyControlMode());
    this.applyGraphicsQuality();
    this.settings.onGraphicsChange(() => this.applyGraphicsQuality());

    // Combat System with single-player kill & Auto-Combat hit hooks
    this.combat = new CombatSystem(this.engine, this.audio, this.assets.vfx, {
      onFloatingText: (evt) => this.hud.spawnFloatingNumber(evt),
      onBanner: (type, worldPos) => this.hud.spawnBanner(type, worldPos),
      onComboUpdate: (count) => this.hud.setCombo(count),
      onEnemyKilled: (enemy) => this.handleEnemyKilled(enemy),
      onPlayerHitEnemy: (enemy) => this.autoCombat.onPlayerHitEnemy(enemy),
      onSkillLocked: (skillName, reason, requiredLevel) => {
        const msg =
          reason === 'char-level'
            ? `Unlocks at Character Lv. ${requiredLevel}`
            : `Learn ${skillName} in Skills menu first!`;
        this.hud.showBannerToast(msg, 'info', 2.2);
      },
    });

    // 2.5D Loot Drop System
    this.loot = new LootSystem(
      this.engine.scene,
      this.assets.vfx,
      this.progression,
      (evt) => {
        this.audio.playPickup(evt.isRare);
        this.combat.spawnLootPickupVFX(this.player?.position ?? evt.worldPos, evt.isRare);
        this.hud.spawnFloatingNumber({
          worldPos: evt.worldPos,
          text: evt.text,
          style:
            evt.rarity === 'gold' || evt.rarity === 'legend'
              ? 'loot-gold'
              : evt.rarity === 'rare' || evt.rarity === 'epic'
                ? 'loot-rare'
                : 'loot-common',
        });
        if (evt.itemId) {
          const notices = this.quests.onMaterialCollected(evt.itemId, evt.quantity ?? 1);
          this.notifyQuestUpdates(notices);
        }
        if (this.inventoryModal.openState) this.inventoryModal.render();
        if (this.equipmentModal.openState) this.equipmentModal.render();
        if (this.shopModal.openState) this.shopModal.render();
        if (this.blacksmithModal.openState) this.blacksmithModal.render();
        if (this.questModal.openState) this.questModal.render();
      },
    );

    // Continuous MMORPG Auto-Respawn Spawner
    this.spawner = new SpawnerSystem(this.engine.scene, this.assets, {
      onEnemySpawned: (enemy, isRespawn) => {
        if (isRespawn) {
          this.combat.spawnRespawnVFX(enemy.position, enemy.isBoss);
        }
      },
      onBossRespawned: (boss) => {
        this.audio.playBossRespawn();
        this.engine.addScreenShake(0.32, 7.5);
        this.hud.showBannerToast(`${boss.name} has respawned!`, 'boss', 4.2);
      },
    });

    // Load existing hero if saved in localStorage, otherwise prepare Character Select
    if (this.progression.character) {
      const savedZone = this.progression.currentZone;
      this.spawnPlayerFromProgression();
      this.enterZoneImmediate(savedZone.x, savedZone.y, undefined, false);
      this.quests.syncAutoUnlockMainQuests(this.progression.character.level, true);
      this.quests.syncSkillAndLevelObjectives(true);
      this.hud.setGameplayVisible(true);
    } else {
      this.inCharacterSelect = true;
      this.hud.setGameplayVisible(false);
    }

    // Expose debug handle
    Object.assign(window, {
      __GAME_DEBUG__: {
        renderer: this.engine.renderer,
        engine: this.engine,
        scene: this.engine.scene,
        camera: this.engine.camera,
        cameraController: this.engine.cameraController,
        getCameraLookAt: () => this.engine.getCameraLookAt(),
        dayNight: this.dayNight,
        assets: this.assets,
        settings: this.settings,
        progression: this.progression,
        quests: this.quests,
        autoNav: this.autoNav,
        autoCombat: this.autoCombat,
        world: this.world,
        loot: this.loot,
        spawner: this.spawner,
        quickSlotBar: this.quickSlotBar,
        touchControls: this.touchControls,
        input: this.input,
        npcs: this.npcs,
        shopModal: this.shopModal,
        blacksmithModal: this.blacksmithModal,
        questModal: this.questModal,
        skillsModal: this.skillsModal,
        worldMapModal: this.worldMapModal,
        combat: this.combat,
        autoSettingsModal: this.autoSettingsModal,
        settingsModal: this.settingsModal,
        quickSlotConfigModal: this.quickSlotConfigModal,
        enterZone: (x: number, y: number) => this.enterZoneImmediate(x, y, undefined, true),
        levelUp: (levels = 1) => {
          this.syncVitalsToProgression();
          const ev = this.progression.levelUp(levels);
          if (ev) {
            this.syncStatsFromProgression(true);
            this.handleLevelUp(ev);
          }
          return ev;
        },
        openNPCModal: (role: 'merchant' | 'blacksmith' | 'quest') => {
          const npc = this.npcs.find((n) => n.role === role);
          if (npc) this.openNPCModal(npc);
        },
        getPlayer: () => this.player,
        getEnemies: () => this.enemies,
      },
    });
  }

  private spawnPlayerFromProgression(): void {
    if (this.player) {
      this.engine.scene.remove(this.player.group);
      this.player.dispose();
      this.player = null;
    }
    const ch = this.progression.character;
    if (!ch) return;
    this.player = new Player(ch, this.assets);
    this.player.setOnDamagedListener((attacker) =>
      this.autoCombat.onPlayerDamaged(attacker, this.progression.getAutoSettings().autoRetaliate),
    );
    this.engine.scene.add(this.player.group);
    this.playerDefeated = false;
    this.hud.hideOutcome();
  }

  private openCharacterSelect(): void {
    this.inCharacterSelect = true;
    this.hud.setGameplayVisible(false);
    this.closeAllModals();
    this.syncTouchControlsVisibility();

    this.charSelect.show((role: PlayerClass, name: string) => {
      this.audio.unlock();
      this.audio.playLevelUp();
      this.progression.createCharacter(role, name);
      this.quests.reset();
      this.inCharacterSelect = false;
      this.loot.clearAll();
      this.combat.reset();
      this.hud.clearWorldBars();
      this.spawnPlayerFromProgression();
      this.enterZoneImmediate(0, 0, undefined, true);
      const unlocked = this.quests.syncAutoUnlockMainQuests(1, true);
      this.hud.setGameplayVisible(true);
      this.syncTouchControlsVisibility();
      if (unlocked.length > 0) {
        this.announceUnlockedMainQuests(unlocked);
      } else {
        this.hud.showBannerToast(`Welcome to Aetheria, ${this.progression.character!.name}!`, 'gold', 3.2);
      }
    });
  }

  public renderFirstFrame(): void {
    const focusPos = this.player ? this.player.position : this.charSelectLookAt;
    this.engine.updateCamera(focusPos, 0.016, this.world.boxObstacles);
    for (const npc of this.npcs) {
      npc.update(0.016, this.engine.camera, this.engine.cameraController.currentYaw, this.player?.position);
    }
    const nearbyNpc = this.findNearbyNPC();
    this.hud.updateTimeOfDay(this.dayNight.state);
    this.hud.update(
      0.016,
      this.player,
      this.enemies,
      false,
      this.progression,
      this.spawner.getBossRespawnRemaining(),
      this.quests,
      this.npcs,
      nearbyNpc,
      this.isAnyModalOpen(),
      this.world,
      this.spawner.getZoneBossName(),
      this.engine.cameraController.currentYaw,
      this.autoNav.getHudState(),
    );
    this.quickSlotBar.update(this.player, false, this.progression, this.autoCombat.isEnabled);
    this.syncTouchControlsVisibility();
    this.engine.render(0);
  }

  public startLoop(): void {
    if (this.inCharacterSelect) {
      this.openCharacterSelect();
    }
    if (this.loopRunning) return;
    this.loopRunning = true;
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  public finishLoadingFlow(loadingScreen: LoadingScreen): void {
    if (this.mobileGate.shouldShowOnStartup()) {
      loadingScreen.transitionToMobilePlayGate({
        onPlayFullscreen: async () => {
          this.audio.unlock();
          const enteredFs = await enterFullscreenAndLandscape();
          this.hud.updateFullscreenState(enteredFs || isDocumentFullscreen());
          this.engine.resizeNow();
          window.setTimeout(() => this.engine.resizeNow(), 100);
          this.mobileGate.completeStartupHandoff(enteredFs, false);
          this.startLoop();
        },
        onSkip: () => {
          this.audio.unlock();
          this.engine.resizeNow();
          this.mobileGate.completeStartupHandoff(false, true);
          this.startLoop();
        },
      });
    } else {
      this.mobileGate.completeStartupHandoff(true, false);
      loadingScreen.finish();
      this.startLoop();
    }
  }

  private closeAllModals(): void {
    this.hud.closeMenu();
    if (this.equipmentModal.openState) this.equipmentModal.close();
    if (this.inventoryModal.openState) this.inventoryModal.close();
    if (this.skillsModal.openState) this.skillsModal.close();
    if (this.shopModal.openState) this.shopModal.close();
    if (this.blacksmithModal.openState) this.blacksmithModal.close();
    if (this.questModal.openState) this.questModal.close();
    if (this.worldMapModal.openState) this.worldMapModal.close();
    if (this.autoSettingsModal.openState) this.autoSettingsModal.close();
    if (this.settingsModal.openState) this.settingsModal.close();
    if (this.quickSlotConfigModal.openState) this.quickSlotConfigModal.close();
  }

  private isAnyModalOpen(): boolean {
    return (
      this.inCharacterSelect ||
      this.equipmentModal.openState ||
      this.inventoryModal.openState ||
      this.skillsModal.openState ||
      this.shopModal.openState ||
      this.blacksmithModal.openState ||
      this.questModal.openState ||
      this.worldMapModal.openState ||
      this.autoSettingsModal.openState ||
      this.settingsModal.openState ||
      this.quickSlotConfigModal.openState
    );
  }

  private applyControlMode(): void {
    const isMobile = this.settings.isMobileMode;
    this.hud.updateControlMode(this.settings.controlMode, this.settings.resolvedControlMode);
    this.settingsModal.render();
    this.input.setPointerAttackEnabled(!isMobile);
    this.engine.setMobilePerformanceMode(isMobile);
    this.mobileGate.setMobileMode(isMobile);
    this.syncTouchControlsVisibility();
  }

  private applyGraphicsQuality(): void {
    const quality = this.settings.graphicsQuality;
    this.engine.setGraphicsQuality(quality);
    this.world.setGraphicsQuality(quality);
    this.hud.updateGraphicsQuality(quality);
    this.settingsModal.render();
  }

  private handleOpenAutoSlotPicker(slotIdx: number): void {
    if (!this.player || this.isAnyModalOpen()) return;
    this.autoSlotPicker.open(slotIdx, this.player, this.progression);
  }

  private handleOpenCustomQuickSlotPicker(slotIdx: number): void {
    if (!this.player || this.isAnyModalOpen()) return;
    this.customSlotPicker.open(slotIdx, this.player, this.progression);
  }

  private handleSetCustomQuickSlotCount(count: number): void {
    const cur = this.progression.getAutoSettings().customQuickSlots;
    const clamped = Math.max(CUSTOM_QS_MIN, Math.min(CUSTOM_QS_MAX_PC, count));
    this.progression.updateAutoSettings({
      customQuickSlots: {
        slotCount: clamped,
        slots: cur.slots.map((s) => ({ ...s })),
      },
    });
    this.audio.playSwitch();
  }

  private handleAssignCustomQuickSlot(slotIdx: number, content: CustomQuickSlotContent | null): void {
    const cur = this.progression.getAutoSettings().customQuickSlots;
    const nextSlots = cur.slots.map((s) => ({ ...s }));
    if (nextSlots[slotIdx]) {
      nextSlots[slotIdx] = { ...nextSlots[slotIdx], content };
    }
    this.progression.updateAutoSettings({
      customQuickSlots: {
        slotCount: cur.slotCount,
        slots: nextSlots,
      },
    });
    this.audio.playSwitch();
  }

  private handleRebindCustomQuickSlot(slotIdx: number, keyCode: string, keyLabel: string): void {
    const cur = this.progression.getAutoSettings().customQuickSlots;
    const nextSlots = cur.slots.map((s) => ({ ...s }));
    const target = nextSlots[slotIdx];
    if (!target) return;

    // Clean swap if another custom slot already uses this keyCode
    const conflictIdx = nextSlots.findIndex((s, i) => i !== slotIdx && s.keyCode === keyCode);
    if (conflictIdx >= 0) {
      nextSlots[conflictIdx] = {
        ...nextSlots[conflictIdx],
        keyCode: target.keyCode,
        keyLabel: target.keyLabel,
      };
    }
    nextSlots[slotIdx] = { ...target, keyCode, keyLabel };

    this.progression.updateAutoSettings({
      customQuickSlots: {
        slotCount: cur.slotCount,
        slots: nextSlots,
      },
    });
    this.audio.playSwitch();
    this.hud.showBannerToast(`Slot ${slotIdx + 1} bound to [${keyLabel}]`, 'info', 1.6);
  }

  private handleExecuteCustomQuickSlot(slotIdx: number): void {
    if (!this.player || !this.player.alive || this.isAnyModalOpen()) return;
    const cfg = this.progression.getAutoSettings().customQuickSlots;
    const slot = cfg.slots[slotIdx];
    if (!slot) return;

    if (!slot.content) {
      this.handleOpenCustomQuickSlotPicker(slotIdx);
      return;
    }

    if (slot.content.type === 'item') {
      this.handleActivateQuickSlot(slotIdx, { type: 'item', id: slot.content.itemId });
    } else if (slot.content.type === 'skill') {
      this.cancelAutoNavigation(false);
      const activeIdx = this.player.activeSlots.indexOf(slot.content.skillId);
      if (activeIdx >= 0 && activeIdx <= 2) {
        this.input.triggerVirtualSkill(activeIdx as 0 | 1 | 2);
      } else {
        this.input.triggerVirtualSkillById(slot.content.skillId);
      }
    } else if (slot.content.type === 'equip') {
      const targetItemId = slot.content.itemId;
      const ch = this.progression.character;
      const def = getItemDef(targetItemId);
      if (!ch || !def || !def.slot) return;

      if (ch.equipment[def.slot] === targetItemId) {
        this.hud.showBannerToast(`${def.name} is already equipped`, 'info', 1.4);
        return;
      }

      const bagStack = this.progression.inventory.find((s) => s.itemId === targetItemId && s.quantity > 0);
      if (!bagStack) {
        this.audio.playDenied();
        this.hud.showBannerToast(`${def.name} not found in bag`, 'danger', 1.6);
        return;
      }

      const res = this.handleInventoryUseSlot(bagStack.uid);
      if (res.ok) {
        this.audio.playSwitch();
        this.hud.showBannerToast(`Equipped: ${def.name}`, 'info', 1.6);
      }
    }
  }

  private handleSetAutoGridRowCount(rowCount: 1 | 2 | 3): void {
    const cur = this.progression.getAutoSettings().autoGrid;
    this.progression.updateAutoSettings({
      autoGrid: {
        rowCount,
        slots: [...cur.slots],
      },
    });
    this.audio.playSwitch();
  }

  private handleSetAutoGridSlot(slotIdx: number, entry: AutoSlotEntry | null): void {
    const cur = this.progression.getAutoSettings().autoGrid;
    const nextSlots = [...cur.slots];
    nextSlots[slotIdx] = entry;
    this.progression.updateAutoSettings({
      autoGrid: {
        rowCount: cur.rowCount,
        slots: nextSlots,
      },
    });
    this.audio.playSwitch();
  }

  private syncTouchControlsVisibility(): void {
    const gameplayActive =
      !this.isAnyModalOpen() &&
      !this.playerDefeated &&
      this.player !== null;
    this.touchControls.setVisible(this.settings.isMobileMode && gameplayActive);
    this.quickSlotBar.setVisible(false);
  }

  private syncVitalsToProgression(): void {
    const ch = this.progression.character;
    if (!ch || !this.player) return;
    ch.hp = this.player.alive ? this.player.hp : 0;
    ch.mp = this.player.mp;
  }

  private syncStatsFromProgression(syncVitals = false): void {
    const ch = this.progression.character;
    if (!ch || !this.player) return;
    this.player.applyProgressionState(ch, syncVitals);
  }

  private handleLevelUp(levelUp: LevelUpEvent): void {
    if (!this.player) return;
    this.audio.playLevelUp();
    this.combat.spawnLevelUpVFX(this.player.position);
    this.hud.spawnFloatingNumber({
      worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.65, 0)),
      text: `LEVEL UP! +${levelUp.skillPointsGained} SP`,
      style: 'level-up',
    });
    const spGain = levelUp.skillPointsGained;
    const spText = `+${spGain} Skill Point${spGain === 1 ? '' : 's'}`;
    const unlockedNames = levelUp.newlyUnlockedSkills.map((s) => s.name).join(', ');
    const banner = unlockedNames
      ? `LEVEL ${levelUp.newLevel}! ${spText} · UNLOCKED: ${unlockedNames}`
      : `LEVEL ${levelUp.newLevel} REACHED! ${spText} · HP & MP RESTORED`;
    this.hud.showBannerToast(banner, 'gold', 3.8);

    this.quests.syncAutoUnlockMainQuests(levelUp.newLevel, true);
    const skillQuestSync = this.quests.onCharacterLevelChanged();
    this.handleSkillQuestSync(skillQuestSync);

    if (this.skillsModal.openState) this.skillsModal.render();
    if (this.equipmentModal.openState) this.equipmentModal.render();
    if (this.inventoryModal.openState) this.inventoryModal.render();
    if (this.questModal.openState) this.questModal.render();
  }

  private handleSkillQuestSync(sync: {
    notices: QuestUpdateNotice[];
    autoClaimed: QuestClaimResult[];
  }): void {
    if (sync.notices.length > 0) {
      this.notifyQuestUpdates(sync.notices);
    }
    for (const claimed of sync.autoClaimed) {
      if (!claimed.ok) continue;
      this.audio.playQuestFanfare();
      this.syncStatsFromProgression(Boolean(claimed.levelUp));
      this.hud.showBannerToast(claimed.message, 'gold', 3.6);
      if (claimed.levelUp) {
        this.handleLevelUp(claimed.levelUp);
      }
      if (claimed.newlyUnlockedMain && claimed.newlyUnlockedMain.length > 0) {
        window.setTimeout(() => this.announceUnlockedMainQuests(claimed.newlyUnlockedMain!), 1200);
      }
      if (this.skillsModal.openState) this.skillsModal.render();
      if (this.inventoryModal.openState) this.inventoryModal.render();
      if (this.questModal.openState) this.questModal.render();
    }
  }

  private handleEnemyKilled(enemy: Enemy): void {
    this.audio.playMonsterDeath();
    if (!this.player) {
      this.autoCombat.onEnemyKilled(enemy);
      return;
    }
    this.syncVitalsToProgression();

    const expGain = enemy.expReward;
    this.hud.spawnFloatingNumber({
      worldPos: enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.55, 0)),
      text: `+${expGain} EXP`,
      style: 'exp',
    });

    const levelUp = this.progression.awardExp(expGain);
    this.syncStatsFromProgression(Boolean(levelUp));

    if (levelUp) {
      this.handleLevelUp(levelUp);

      const unlockedMain = this.quests.syncAutoUnlockMainQuests(levelUp.newLevel, true);
      if (unlockedMain.length > 0) {
        window.setTimeout(() => this.announceUnlockedMainQuests(unlockedMain), 1400);
      }
    }

    // Spawn loot BEFORE triggering post-kill LOOTING in Auto-Combat & Auto-Quest so drops are detected immediately!
    const autoLoot = this.progression.getAutoSettings().autoLoot;
    this.loot.spawnLootForEnemy(enemy);
    this.combat.spawnCoinDropVFX(enemy.position);
    this.autoCombat.onEnemyKilled(enemy, autoLoot);
    this.autoNav.onEnemyKilled(enemy, autoLoot);
    this.spawner.notifyEnemyKilled(enemy, this.enemies);

    const questNotices = this.quests.onEnemyKilled(enemy.isBoss, this.world.currentZone.key);
    this.notifyQuestUpdates(questNotices);

    if (this.equipmentModal.openState) this.equipmentModal.render();
    if (this.inventoryModal.openState) this.inventoryModal.render();
    if (this.skillsModal.openState) this.skillsModal.render();
    if (this.questModal.openState) this.questModal.render();
  }

  private announceUnlockedMainQuests(unlocked: QuestDefinition[]): void {
    if (unlocked.length === 0) return;
    this.audio.playQuestFanfare();
    const first = unlocked[0];
    this.hud.showBannerToast(`★ New Main Quest Unlocked: ${first.title}!`, 'gold', 3.8);
    if (this.questModal.openState) this.questModal.render();
    if (this.worldMapModal.openState) this.worldMapModal.render();
  }

  private notifyQuestUpdates(notices: QuestUpdateNotice[]): void {
    if (notices.length === 0) return;
    const readyNotice = notices.find((n) => n.becameReady);
    if (readyNotice) {
      this.audio.playQuestFanfare();
      this.hud.showBannerToast(readyNotice.summary, 'gold', 3.4);
    } else {
      this.hud.showBannerToast(notices[0].summary, 'info', 2.4);
    }
  }

  /** Execute a configured slot from the 5×3 Quick-Slot Bar (Item, Active Skill, or 1-tap Equipment Quick-Swap) */
  private handleActivateQuickSlot(_slotIndex: number, entry: QuickSlotEntry): void {
    if (
      !this.player ||
      !this.player.alive ||
      this.playerDefeated ||
      this.inCharacterSelect ||
      this.isTransitioningZone ||
      this.isAnyModalOpen()
    ) {
      return;
    }

    if (entry.type === 'item') {
      const def = getItemDef(entry.id);
      if (!def || def.category !== 'consumable') return;
      const isMp = Boolean((def.healMp || def.healMpPct) && !(def.healHp || def.healHpPct));
      const cd = isMp ? this.player.mpPotionCooldown : this.player.hpPotionCooldown;
      if (cd > 0) return;

      this.syncVitalsToProgression();
      const res = this.progression.consumeItemById(entry.id);
      if (!res.ok) {
        this.audio.playDenied();
        this.hud.spawnFloatingNumber({
          worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.25, 0)),
          text: res.message,
          style: 'status',
        });
        return;
      }

      if (res.healedHp) this.player.hpPotionCooldown = POTION_COOLDOWN_SECONDS;
      if (res.healedMp) this.player.mpPotionCooldown = POTION_COOLDOWN_SECONDS;

      this.syncStatsFromProgression(true);
      this.audio.playPotion(isMp);
      this.combat.spawnPotionVFX(this.player.position, isMp);
      this.hud.spawnFloatingNumber({
        worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.35, 0)),
        text: res.message,
        style: isMp ? 'heal-mp' : 'heal-hp',
      });
      if (this.inventoryModal.openState) this.inventoryModal.render();
      return;
    }

    if (entry.type === 'skill') {
      const sk = getSkillDef(entry.id);
      if (!sk || sk.kind !== 'active' || sk.role !== this.player.role) {
        this.audio.playDenied();
        return;
      }
      if (this.player.level < sk.unlockLevel) {
        this.audio.playDenied();
        this.hud.showBannerToast(`Unlocks at Character Lv. ${sk.unlockLevel}`, 'info', 2.2);
        return;
      }
      if (this.player.getSkillLevel(sk.id) < 1) {
        this.audio.playDenied();
        this.hud.showBannerToast(`Learn ${sk.name} in Skills menu first!`, 'info', 2.2);
        return;
      }
      this.cancelAutoNavigation(false);
      this.input.triggerVirtualSkillById(sk.id);
      return;
    }

    // Equipment 1-tap Quick-Swap
    this.syncVitalsToProgression();
    const res = this.progression.quickEquipByItemId(entry.id);
    if (res.ok) {
      this.audio.playEquip();
      this.syncStatsFromProgression(false);
      this.hud.showBannerToast(res.message, 'gold', 1.8);
      if (this.equipmentModal.openState) this.equipmentModal.render();
      if (this.inventoryModal.openState) this.inventoryModal.render();
    } else {
      this.audio.playDenied();
      this.hud.showBannerToast(res.message, 'info', 1.6);
    }
  }

  /**
   * Priority 1: Automatic HP/FP(MP) Potion & Consumable triggers driven strictly by the
   * active rows of AutoSlotGridConfig (`0 .. rowCount * 5 - 1`).
   * Runs every tick while Auto-Battle or Auto-Hunt is active (even if no enemy is nearby).
   */
  private processAutoPotions(): void {
    if (!this.player || !this.player.alive || !this.progression.character) return;
    const cfg = this.progression.getAutoSettings();
    const autoActive =
      this.autoCombat.isEnabled ||
      this.autoNav.isAutoHunting ||
      cfg.useAutoPotionInManual;
    if (!autoActive) return;

    const activeSlots = getActiveAutoSlots(cfg.autoGrid);
    const hpPct = (this.player.hp / Math.max(1, this.player.maxHp)) * 100;
    const mpPct = (this.player.mp / Math.max(1, this.player.maxMp)) * 100;

    for (const slot of activeSlots) {
      if (!slot || slot.type !== 'item') continue;
      const def = getItemDef(slot.itemId);
      if (!def || def.category !== 'consumable') continue;
      const resType = slot.resourceType ?? inferItemResourceType(slot.itemId);

      if (resType === 'hp') {
        const thresh = slot.thresholdPct ?? 60;
        if (this.player.hpPotionCooldown > 0 || this.player.hp >= this.player.maxHp) continue;
        if (hpPct > thresh) continue;
        this.syncVitalsToProgression();
        const res = this.progression.consumeItemById(slot.itemId);
        if (res.ok) {
          this.player.hpPotionCooldown = POTION_COOLDOWN_SECONDS;
          this.syncStatsFromProgression(true);
          this.audio.playPotion(false);
          this.combat.spawnPotionVFX(this.player.position, false);
          this.hud.spawnFloatingNumber({
            worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.35, 0)),
            text: res.message,
            style: 'heal-hp',
          });
        }
      } else if (resType === 'fp') {
        const thresh = slot.thresholdPct ?? 40;
        if (this.player.mpPotionCooldown > 0 || this.player.mp >= this.player.maxMp) continue;
        if (mpPct > thresh) continue;
        this.syncVitalsToProgression();
        const res = this.progression.consumeItemById(slot.itemId);
        if (res.ok) {
          this.player.mpPotionCooldown = POTION_COOLDOWN_SECONDS;
          this.syncStatsFromProgression(true);
          this.audio.playPotion(true);
          this.combat.spawnPotionVFX(this.player.position, true);
          this.hud.spawnFloatingNumber({
            worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.35, 0)),
            text: res.message,
            style: 'heal-mp',
          });
        }
      } else {
        if (this.player.hpPotionCooldown > 0) continue;
        this.syncVitalsToProgression();
        const res = this.progression.consumeItemById(slot.itemId);
        if (res.ok) {
          this.player.hpPotionCooldown = POTION_COOLDOWN_SECONDS;
          this.syncStatsFromProgression(true);
          this.audio.playPotion(false);
          this.combat.spawnPotionVFX(this.player.position, false);
        }
      }
    }
  }

  private handleInventoryUseSlot(uid: string) {
    this.syncVitalsToProgression();
    const result = this.progression.useInventorySlot(uid);
    if (!result.ok) {
      this.audio.playDenied();
      return result;
    }

    if (this.player) {
      const isHeal = Boolean(result.healedHp || result.healedMp);
      this.syncStatsFromProgression(isHeal);
      if (isHeal) {
        const isMana = Boolean(result.healedMp && !result.healedHp);
        this.audio.playPotion(isMana);
        this.combat.spawnPotionVFX(this.player.position, isMana);
        this.hud.spawnFloatingNumber({
          worldPos: this.player.position.clone().add(new THREE.Vector3(0, this.player.height + 0.35, 0)),
          text: result.message,
          style: isMana ? 'heal-mp' : 'heal-hp',
        });
      } else {
        this.audio.playEquip();
      }
    }
    return result;
  }

  private handleInventoryUnequip(slot: EquipSlot) {
    this.syncVitalsToProgression();
    const result = this.progression.unequipSlot(slot);
    if (result.ok) {
      this.audio.playEquip();
      this.syncStatsFromProgression(false);
    } else {
      this.audio.playDenied();
    }
    return result;
  }

  private handleResetToCharSelect(): void {
    this.autoNav.cancel();
    this.autoCombat.disable(true);
    this.quickSlotBar.setAutoCombatActive(false);
    this.progression.resetSave();
    this.quests.reset();
    this.loot.clearAll();
    this.combat.reset();
    this.hud.clearWorldBars();
    this.hud.hideOutcome();
    if (this.player) {
      this.engine.scene.remove(this.player.group);
      this.player.dispose();
      this.player = null;
    }
    for (const e of this.enemies) {
      this.engine.scene.remove(e.group);
      e.dispose();
    }
    this.enemies = [];
    this.playerDefeated = false;
    this.openCharacterSelect();
  }

  private openModalTab(tab: ModalTabId): void {
    if (this.inCharacterSelect) return;
    this.hud.closeMenu();
    this.audio.playSwitch();
    this.syncVitalsToProgression();
    if (this.shopModal.openState) this.shopModal.close();
    if (this.blacksmithModal.openState) this.blacksmithModal.close();
    if (this.questModal.openState) this.questModal.close();
    if (this.worldMapModal.openState) this.worldMapModal.close();
    if (this.autoSettingsModal.openState) this.autoSettingsModal.close();
    if (this.settingsModal.openState) this.settingsModal.close();
    if (this.quickSlotConfigModal.openState) this.quickSlotConfigModal.close();
    if (tab !== 'equipment' && this.equipmentModal.openState) this.equipmentModal.close();
    if (tab !== 'inventory' && this.inventoryModal.openState) this.inventoryModal.close();
    if (tab !== 'skills' && this.skillsModal.openState) this.skillsModal.close();

    if (tab === 'equipment' && !this.equipmentModal.openState) this.equipmentModal.open();
    if (tab === 'inventory' && !this.inventoryModal.openState) this.inventoryModal.open();
    if (tab === 'skills' && !this.skillsModal.openState) this.skillsModal.open();
    this.syncTouchControlsVisibility();
  }

  private toggleEquipmentModal(): void {
    if (this.inCharacterSelect) return;
    const wasOpen = this.equipmentModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen) this.equipmentModal.open();
    this.syncTouchControlsVisibility();
  }

  private toggleInventoryModal(): void {
    if (this.inCharacterSelect) return;
    const wasOpen = this.inventoryModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen) this.inventoryModal.open();
    this.syncTouchControlsVisibility();
  }

  private toggleSkillsModal(): void {
    if (this.inCharacterSelect) return;
    const wasOpen = this.skillsModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen) this.skillsModal.open();
    this.syncTouchControlsVisibility();
  }

  private toggleQuestModal(): void {
    if (this.inCharacterSelect) return;
    const wasOpen = this.questModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen) {
      this.audio.playSwitch();
      this.questModal.open('log', 'quest');
    }
    this.syncTouchControlsVisibility();
  }

  private toggleWorldMapModal(): void {
    if (this.inCharacterSelect) return;
    const wasOpen = this.worldMapModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen) {
      this.audio.playSwitch();
      this.worldMapModal.open();
    }
    this.syncTouchControlsVisibility();
  }

  private openAutoSettingsModal(): void {
    if (this.inCharacterSelect || this.playerDefeated) return;
    const wasOpen = this.autoSettingsModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen) {
      this.audio.playSwitch();
      this.autoSettingsModal.open();
    }
    this.syncTouchControlsVisibility();
  }

  private openSettingsModal(): void {
    if (this.inCharacterSelect) return;
    const wasOpen = this.settingsModal.openState;
    this.closeAllModals();
    if (!wasOpen) {
      this.audio.playSwitch();
      this.settingsModal.open();
    }
    this.syncTouchControlsVisibility();
  }

  private openQuickSlotConfigModal(initialSlotIndex?: number): void {
    if (this.inCharacterSelect || this.playerDefeated) return;
    const wasOpen = this.quickSlotConfigModal.openState;
    this.closeAllModals();
    this.syncVitalsToProgression();
    if (!wasOpen || initialSlotIndex !== undefined) {
      this.audio.playSwitch();
      this.quickSlotConfigModal.open(initialSlotIndex);
    }
    this.syncTouchControlsVisibility();
  }

  private findNearbyNPC(): WorldNPC | null {
    if (!this.player || !this.player.alive || !this.world.currentZone.isSafeZone) return null;
    let closest: WorldNPC | null = null;
    let bestDist = Infinity;
    for (const npc of this.npcs) {
      if (!npc.group.visible) continue;
      const dist = npc.distanceTo(this.player.position);
      if (dist <= npc.interactRadius && dist < bestDist) {
        bestDist = dist;
        closest = npc;
      }
    }
    return closest;
  }

  private openNPCModal(npc: WorldNPC, focusedQuestId?: string | null): void {
    if (this.inCharacterSelect || this.playerDefeated) return;
    if (this.player) {
      npc.faceToward(this.player.position);
    }
    this.closeAllModals();
    this.syncVitalsToProgression();
    this.audio.playSwitch();

    // Advance any active `talk_npc` objective immediately when speaking to this NPC
    const talkNotices = this.quests.onTalkToNpc(npc.role);
    this.notifyQuestUpdates(talkNotices);
    const focusId = focusedQuestId ?? talkNotices[0]?.questId ?? null;

    if (npc.role === 'quest') {
      this.questModal.open('npc', 'quest', focusId);
    } else {
      const markerAfterTalk = this.quests.getNpcMarkerState(npc.role);
      const shouldShowDialogue =
        Boolean(focusedQuestId) ||
        talkNotices.length > 0 ||
        markerAfterTalk === 'claim' ||
        markerAfterTalk === 'available';
      if (shouldShowDialogue) {
        this.questModal.open('npc', npc.role, focusId);
      } else if (npc.role === 'merchant') {
        this.shopModal.open('buy');
      } else {
        this.blacksmithModal.open();
      }
    }
    this.syncTouchControlsVisibility();
  }

  /** Immediately swap to square grid zone `(x, y)` without fade (used on startup, revive, or fade midpoint) */
  private enterZoneImmediate(
    gridX: number,
    gridY: number,
    enteredFromDir?: PortalDirection,
    showBanner = true,
  ): void {
    this.loot.clearAll();
    this.combat.reset();
    this.hud.clearWorldBars();
    this.hud.updateTownRecallProgress(0, 1);

    const zone = this.world.loadZone(gridX, gridY, this.dayNight.state);
    this.autoCombat.onZoneChanged(this.world);
    this.quickSlotBar.setAutoCombatActive(this.autoCombat.isEnabled);
    syncNPCsForZone(this.npcs, this.world);
    this.player?.cancelLadderClimb();
    this.spawner.loadZone(zone, this.enemies, (x, z) => this.world.getTerrainHeight(x, z));
    this.progression.setCurrentZone(zone.gridX, zone.gridY);
    this.progression.save();

    if (this.player) {
      const arrival = this.world.getSpawnPointForArrival(enteredFromDir);
      this.player.position.copy(arrival.position);
      this.player.facingDir.copy(arrival.facing);
      this.player.velocity.set(0, 0, 0);
      this.player.knockback.set(0, 0, 0);
      this.engine.updateCamera(this.player.position, 1.0, this.world.boxObstacles);
    }

    this.portalCooldownTimer = 0.9;
    const visitNotices = this.quests.onEnterZone(zone.key);
    if (visitNotices.length > 0) {
      this.notifyQuestUpdates(visitNotices);
    }

    if (showBanner) {
      const rangeWithCp =
        !zone.isSafeZone && zone.recommendedCp > 0
          ? `${zone.levelRange} · Rec. CP ${zone.recommendedCp.toLocaleString()}`
          : zone.levelRange;
      this.hud.showZoneEntryBanner(zone.name, rangeWithCp, zone.subtitle);
    }

    // High-Danger Zone Warning when player is >= 5 levels below zone minLevel or < 65% Recommended CP
    if (!zone.isSafeZone && this.player) {
      const playerCp = this.progression.computeCombatPower();
      const severeUnderLevel = this.player.level <= zone.minLevel - 5;
      const severeUnderCp = zone.recommendedCp > 0 && playerCp < zone.recommendedCp * 0.65;
      if (severeUnderLevel || severeUnderCp) {
        this.audio.playDenied();
        this.hud.showBannerToast(
          `⚠️ DANGER ZONE — Recommended Lv. ${zone.minLevel} (CP ${zone.recommendedCp.toLocaleString()}+)`,
          'danger',
          4.6,
        );
      }
    }

    // Seamless Multi-Zone Auto-Walk Handoff or Arrival
    if (this.player && this.autoNav.isActive) {
      const navResult = this.autoNav.onZoneEntered(zone.key, this.world, this.player.position);
      if (navResult.arrived && navResult.arrivedZoneName) {
        this.hud.showBannerToast(`Arrived at ${navResult.arrivedZoneName}`, 'gold', 2.6);
      }
    }

    if (this.worldMapModal.openState) this.worldMapModal.render();
  }

  /** Smooth fade-curtain portal transition between square grid maps */
  private transitionToZone(gridX: number, gridY: number, enteredFromDir?: PortalDirection): void {
    if (this.isTransitioningZone) return;
    this.isTransitioningZone = true;
    this.closeAllModals();
    this.audio.playSwitch();
    this.hud.setZoneFade(true);

    window.setTimeout(() => {
      this.enterZoneImmediate(gridX, gridY, enteredFromDir, true);
      window.setTimeout(() => {
        this.hud.setZoneFade(false);
        this.isTransitioningZone = false;
        this.syncTouchControlsVisibility();
      }, 120);
    }, 200);
  }

  private startAutoTravelToZone(zone: ZoneDefinition): void {
    if (
      !this.player ||
      !this.player.alive ||
      this.playerDefeated ||
      this.isTransitioningZone ||
      this.world.currentZone.key === zone.key
    ) {
      return;
    }
    this.autoCombat.disable(false);
    this.quickSlotBar.setAutoCombatActive(false);
    const res = this.autoNav.startTravelToZone(zone.key, this.world, this.player.position);
    if (res.ok) {
      this.audio.playSwitch();
      this.syncTouchControlsVisibility();
    } else {
      this.audio.playDenied();
      this.hud.showBannerToast(res.message, 'info', 2.0);
    }
  }

  private cancelAutoNavigation(showToast = false): void {
    if (this.autoNav.cancel()) {
      if (showToast) {
        this.audio.playSwitch();
        this.hud.showBannerToast('Auto-Navigation cancelled', 'info', 1.6);
      }
    }
  }

  private handleToggleAutoCombat(): void {
    if (
      !this.player ||
      !this.player.alive ||
      this.playerDefeated ||
      this.inCharacterSelect ||
      this.isTransitioningZone ||
      this.isAnyModalOpen()
    ) {
      return;
    }

    const res = this.autoCombat.toggle(this.world, this.player.position);
    this.quickSlotBar.setAutoCombatActive(res.enabled);

    if (!res.ok) {
      this.audio.playDenied();
      this.hud.showBannerToast(
        res.message ?? 'No monsters in Town — enter a Hunting Zone to use Auto-Combat',
        'info',
        2.8,
      );
      return;
    }

    this.audio.playSwitch();
    if (res.enabled) {
      this.cancelAutoNavigation(false);
      this.hud.showBannerToast('Auto-Combat ON', 'gold', 1.6);
    } else {
      this.hud.showBannerToast('Auto-Combat OFF', 'info', 1.4);
    }
  }

  private handleStartQuestAutoNav(questId: string | null): void {
    if (!this.player || !this.player.alive || this.playerDefeated || this.isTransitioningZone) {
      return;
    }
    this.autoCombat.disable(false);
    this.quickSlotBar.setAutoCombatActive(false);

    if (!questId) {
      if (this.quests.getElderMarkerState() === 'available') {
        const res = this.autoNav.startWalkToNpc('quest', this.world, this.player.position);
        if (res.immediateInteract) {
          const elder = this.npcs.find((n) => n.role === 'quest');
          if (elder) this.openNPCModal(elder);
        } else if (res.ok) {
          this.audio.playSwitch();
        }
      } else {
        this.toggleQuestModal();
      }
      return;
    }

    // Track this quest on the HUD Mini-Tracker as well if active/ready
    const qState = this.quests.getQuestState(questId);
    const qDef = this.quests.getQuestDef(questId);
    if (qState.status === 'active' || qState.status === 'ready') {
      this.quests.setTrackedQuest(questId);
    }

    // If the tracked quest's next incomplete objective is spending Skill Points, open Skills Modal directly!
    if (qDef && qState.status === 'active') {
      const nextObj = qDef.objectives.find((o) => (qState.progress[o.id] ?? 0) < o.target);
      if (nextObj?.kind === 'upgrade_skill') {
        this.openModalTab('skills');
        return;
      }
    }

    const res = this.autoNav.startQuestAutoNav(questId, this.quests, this.world, this.player.position);
    if (res.immediateInteractRole) {
      const npc = this.npcs.find((n) => n.role === res.immediateInteractRole);
      if (npc) this.openNPCModal(npc, questId);
      return;
    }
    if (res.ok) {
      this.audio.playSwitch();
      this.syncTouchControlsVisibility();
    } else {
      this.audio.playDenied();
      this.hud.showBannerToast(res.message, 'info', 2.0);
    }
  }

  private handleTalkToNearbyNPC(): void {
    const npc = this.findNearbyNPC();
    if (npc) {
      this.openNPCModal(npc);
    }
  }

  private handleClimbLadder(
    ladder: import('./world/ElevationSystem').ActiveLadder,
    direction: 'up' | 'down',
  ): void {
    if (!this.player || !this.player.alive || this.isAnyModalOpen()) return;
    this.cancelAutoNavigation(false);
    if (this.player.startLadderClimb(ladder, direction)) {
      this.audio.playSwitch();
    }
  }

  private handleClimbNearbyLadder(): void {
    if (!this.player || !this.player.alive || this.isAnyModalOpen()) return;
    const nearby = this.world.findNearbyLadder(this.player.position);
    if (nearby) {
      this.handleClimbLadder(nearby.ladder, nearby.direction);
    }
  }

  private handleInteract(): void {
    if (!this.player) return;
    const npc = this.findNearbyNPC();
    if (npc) {
      this.openNPCModal(npc);
      return;
    }
    const ladder = this.world.findNearbyLadder(this.player.position);
    if (ladder) {
      this.handleClimbLadder(ladder.ladder, ladder.direction);
      return;
    }
    const pulled = this.loot.magnetizeNearby(this.player.position, 7.2);
    if (pulled > 0) {
      this.audio.playSwitch();
    }
  }

  /** Crossfades Zone BGM (`town` / `field` / `caldera` / `boss`) and attenuates waterfall ambience by distance */
  private syncZoneBgmAndAmbience(): void {
    const zone = this.world.currentZone;
    const p = this.player;

    let bossEngaged = false;
    if (p && p.alive && !zone.isSafeZone) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;
        if (e.consumeTelegraphChime()) {
          this.audio.playBossTelegraph();
        }
        if (!e.isBoss) continue;
        const dist = Math.hypot(e.position.x - p.position.x, e.position.z - p.position.z);
        if (dist < 19 && (e.hp < e.maxHp || p.combatCooldownTimer > 0)) {
          bossEngaged = true;
        }
      }
    }

    const targetTrack = bossEngaged
      ? 'boss'
      : zone.theme === 'town'
        ? 'town'
        : zone.theme === 'caldera'
          ? 'caldera'
          : 'field';
    this.audio.setBgmTrack(targetTrack);

    // Distance-attenuated rushing waterfall & river ambience in Hunting Zone 1 (Emerald Meadow)
    if (zone.theme === 'meadow' && p) {
      const dWfLower = Math.hypot(p.position.x + 20, p.position.z + 1.7);
      const dWfUpper = Math.hypot(p.position.x + 20, p.position.z + 27.7);
      const dRiver =
        p.position.x >= -24
          ? Math.abs(p.position.z - 15)
          : Math.hypot(p.position.x + 24, p.position.z - 15);
      const nearestWater = Math.min(dWfLower, dWfUpper, dRiver + 4.5);
      const level = THREE.MathUtils.clamp(1 - nearestWater / 26, 0, 1);
      this.audio.setWaterAmbienceLevel(level);
    } else {
      this.audio.setWaterAmbienceLevel(0);
    }
  }

  private advanceTimePhase(): void {
    const state = this.dayNight.advancePhase();
    this.engine.applyDayNight(state);
    this.world.applyDayNight(state);
    this.hud.updateTimeOfDay(state);
  }

  private reviveAndRespawn(): void {
    if (!this.player) return;
    this.autoNav.cancel();
    this.autoCombat.disable(true);
    this.quickSlotBar.setAutoCombatActive(false);
    this.playerDefeated = false;
    this.hud.hideOutcome();
    this.combat.reset();
    this.syncStatsFromProgression(false);
    this.player.reviveAtTown();
    this.enterZoneImmediate(0, 0, undefined, true);
    this.syncVitalsToProgression();
    this.progression.save();
    this.syncTouchControlsVisibility();
  }

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    // Modal hotkeys (`C` Character & Equipment, `I` Inventory, `V` Skills, `N` Quests, `M` World Map, `Escape` Close)
    if (!this.inCharacterSelect && !this.isTransitioningZone) {
      if (this.input.consumeCharacterToggle()) {
        this.toggleEquipmentModal();
      } else if (this.input.consumeInventoryToggle()) {
        this.toggleInventoryModal();
      } else if (this.input.consumeSkillsToggle()) {
        this.toggleSkillsModal();
      } else if (this.input.consumeQuestsToggle()) {
        this.toggleQuestModal();
      } else if (this.input.consumeMapToggle()) {
        this.toggleWorldMapModal();
      } else if (this.input.consumeEscape()) {
        if (this.isAnyModalOpen()) {
          this.closeAllModals();
          this.syncTouchControlsVisibility();
        } else if (this.autoNav.isActive) {
          this.cancelAutoNavigation(true);
        }
      }
    }

    if (this.portalCooldownTimer > 0) {
      this.portalCooldownTimer = Math.max(0, this.portalCooldownTimer - rawDt);
    }

    const uiOpen = this.isAnyModalOpen() || this.isTransitioningZone;
    this.engine.cameraController.setEnabled(!uiOpen);
    this.engine.cameraController.applyKeyboardYaw(rawDt, uiOpen ? 0 : this.input.getCameraYawInput());

    if (!uiOpen && this.input.consumeRestart()) {
      this.reviveAndRespawn();
    }

    if (!uiOpen && this.input.consumeAdvanceTime()) {
      this.advanceTimePhase();
    }

    if (!uiOpen && !this.customSlotPicker.openState && !this.autoSlotPicker.openState) {
      const cqsCfg = this.progression.getAutoSettings().customQuickSlots;
      for (let i = 0; i < cqsCfg.slotCount; i++) {
        const s = cqsCfg.slots[i];
        if (s && this.input.consumeCode(s.keyCode)) {
          this.handleExecuteCustomQuickSlot(i);
          break;
        }
      }
      if (this.input.consumeInteract()) this.handleInteract();
      if (this.input.consumeAutoCombatToggle()) this.handleToggleAutoCombat();
    }

    const dayNightState = this.dayNight.update(rawDt);
    this.engine.applyDayNight(dayNightState);

    const isHitStopped = this.combat.hitStopTimer > 0;
    if (isHitStopped) {
      this.combat.hitStopTimer = Math.max(0, this.combat.hitStopTimer - rawDt);
    }
    const simDt = isHitStopped ? 0 : rawDt;

    const brokenTargetNearby =
      this.player !== null &&
      this.combat.findBrokenFinisherTarget(this.player, this.enemies, 8.4) !== null;

    if (simDt > 0) {
      if (this.player && !this.inCharacterSelect) {
        const manualVec = !uiOpen ? this.input.getMoveVector(_tmpManualMoveVec) : _tmpManualMoveVec.set(0, 0, 0);
        const manualMoveHeld = manualVec.lengthSq() > 0.0025;

        // Instant manual override: any WASD / Mobile Virtual Joystick input cancels auto-walk & auto-hunt cleanly
        if (!uiOpen && this.autoNav.isActive) {
          if (manualMoveHeld || !this.player.alive) {
            this.cancelAutoNavigation(false);
          }
        }

        const autoCfg = this.progression.getAutoSettings();

        const navStep =
          !uiOpen && this.player.alive && this.autoNav.isActive
            ? this.autoNav.step(simDt, this.player, this.world, this.enemies, this.quests, this.loot, autoCfg)
            : IDLE_NAV_STEP;

        if (navStep.toastMessage) {
          this.hud.showBannerToast(navStep.toastMessage, 'info', 2.8);
        }

        if (navStep.objectiveCompleted) {
          this.audio.playSwitch();
          this.hud.showBannerToast(
            `Objective Complete! Tap the Quest Tracker to return to ${navStep.objectiveCompleted.turnInNpcName}`,
            'gold',
            3.6,
          );
        }

        // Dedicated Full-Map Auto-Combat (runs when Auto-Navigation is not active; pauses cleanly while manual movement is held)
        const combatStep =
          !uiOpen && this.player.alive && !this.autoNav.isActive && this.autoCombat.isEnabled
            ? this.autoCombat.step(simDt, this.player, this.world, this.enemies, manualMoveHeld, this.loot, autoCfg)
            : null;

        if (combatStep?.toastMessage) {
          this.hud.showBannerToast(combatStep.toastMessage, 'info', 2.8);
        }

        // Auto-Battle Elevation Ladder Climb trigger (uses exact same climb mechanic & animation as manual [F])
        if (combatStep?.triggerLadderClimb && !this.player.isClimbing) {
          this.handleClimbLadder(
            combatStep.triggerLadderClimb.ladder,
            combatStep.triggerLadderClimb.direction,
          );
        }

        // 1. Update Single Player Hero
        const actions = this.player.updatePlayer({
          dt: simDt,
          input: this.input,
          camera: this.engine.camera,
          world: this.world,
          enemies: this.enemies,
          hasBrokenEnemyNearby: brokenTargetNearby,
          uiOpen,
          autoMoveDir: navStep.moveDir ?? combatStep?.moveDir ?? null,
          autoAimDir: navStep.aimDir ?? combatStep?.aimDir ?? null,
          autoTarget: combatStep?.lockedTarget ?? null,
          autoBasicAttack: Boolean(navStep.triggerBasicAttack || combatStep?.triggerBasicAttack),
          autoSkillSlot: navStep.triggerSkillSlot ?? combatStep?.triggerSkillSlot ?? null,
        });
        for (const act of actions) {
          this.combat.handlePlayerAction(act, this.enemies, this.world);
        }

        // Auto-Interact immediately when Auto-Walk reaches target NPC (focusing the clicked quest!)
        if (navStep.arrivedNpcRole && !uiOpen) {
          const targetNpc = this.npcs.find((n) => n.role === navStep.arrivedNpcRole);
          if (targetNpc) {
            this.openNPCModal(targetNpc, navStep.arrivedQuestId);
          }
        }

        // 2. Update Enemies & Status Ticks (targeting only the single player + social aggro & boids surround!)
        this.singlePlayerArr[0] = this.player;
        const enemiesLen = this.enemies.length;
        for (let ei = 0; ei < enemiesLen; ei++) {
          const enemy = this.enemies[ei];
          if (!enemy || !enemy.alive) continue;
          const enemyAtk = enemy.updateEnemy(simDt, this.singlePlayerArr, this.engine.camera, this.world, this.enemies);
          if (enemy.consumeAggroAlert()) {
            this.hud.spawnFloatingNumber({
              worldPos: enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.45, 0)),
              text: '!',
              style: 'enemy-hit',
            });
          }
          if (enemy.isBoss && enemy.consumeHeavyTelegraphNotice()) {
            if (this.autoCombat.isEnabled || this.autoNav.isAutoHunting) {
              this.hud.showBannerToast('⚠️ Boss Heavy Attack! Dodge manually!', 'danger', 2.4);
            }
          }
          if (enemyAtk) {
            this.combat.handleEnemyAttack(enemyAtk, this.player);
          }
          this.combat.processEntityStatusTicks(enemy, simDt, this.engine.camera);
        }
        this.combat.processEntityStatusTicks(this.player, simDt, this.engine.camera);

        // 3. Update Combat VFX, Loot Drops & Auto-Respawn Spawner
        this.combat.update(simDt, this.enemies, this.player);
        this.loot.update(simDt, this.player, this.engine.camera, this.world);
        this.spawner.update(simDt, this.enemies, this.engine.camera);

        // 3a. Auto-Potion Trigger Check (Auto-Combat, Auto-Hunt, or Manual if enabled in AutoSettings)
        if (!uiOpen && this.player.alive) {
          this.processAutoPotions();
        }

        // 3b. Portal Zone Transitions
        if (!this.isTransitioningZone && this.player.alive && this.portalCooldownTimer <= 0 && !uiOpen) {
          const hitPortal = this.world.checkPortalTrigger(this.player.position);
          if (hitPortal) {
            this.transitionToZone(hitPortal.targetX, hitPortal.targetY, hitPortal.direction);
          }
        }

        // Periodic vitals auto-save
        this.vitalsSaveTimer += simDt;
        if (this.vitalsSaveTimer >= 5.0) {
          this.vitalsSaveTimer = 0;
          this.syncVitalsToProgression();
          this.progression.save();
        }

        // 4. Player Defeat Check
        if (!this.playerDefeated && !this.player.alive) {
          this.autoNav.cancel();
          this.autoCombat.disable(true);
          this.quickSlotBar.setAutoCombatActive(false);
          this.playerDefeated = true;
          this.hud.showOutcome(false);
          this.syncTouchControlsVisibility();
        }
      }

      this.world.update(
        simDt,
        this.engine.camera,
        dayNightState,
        this.engine.cameraController.currentYaw,
        this.player?.position,
      );
      for (const npc of this.npcs) {
        npc.update(simDt, this.engine.camera, this.engine.cameraController.currentYaw, this.player?.position);
      }
    } else {
      this.world.applyDayNight(dayNightState);
    }

    const nearbyNpc = this.findNearbyNPC();
    const nearbyLadder =
      this.player && this.player.alive && !uiOpen
        ? this.world.findNearbyLadder(this.player.position)
        : null;
    for (const npc of this.npcs) {
      npc.setHighlighted(!uiOpen && nearbyNpc?.id === npc.id);
    }

    const focusPos = this.player ? this.player.position : this.charSelectLookAt;
    this.engine.updateCamera(focusPos, rawDt, this.world.boxObstacles);
    const syncedCamYaw = this.engine.cameraController.currentYaw;
    if (this.player && this.player.alive && !this.inCharacterSelect) {
      this.player.syncCameraYaw(syncedCamYaw);
    }
    for (const enemy of this.enemies) {
      enemy.syncCameraYaw(syncedCamYaw);
    }
    this.combat.syncCameraYaw(syncedCamYaw);
    this.world.syncCameraYaw(syncedCamYaw);
    this.syncZoneBgmAndAmbience();
    for (const npc of this.npcs) {
      if (npc.group.visible) {
        npc.syncCameraYaw(syncedCamYaw);
      }
    }
    this.hud.updateTimeOfDay(dayNightState);
    this.hud.update(
      rawDt,
      this.player,
      this.enemies,
      brokenTargetNearby,
      this.progression,
      this.spawner.getBossRespawnRemaining(),
      this.quests,
      this.npcs,
      nearbyNpc,
      uiOpen,
      this.world,
      this.spawner.getZoneBossName(),
      this.engine.cameraController.currentYaw,
      this.autoNav.getHudState(),
      this.autoCombat.getMinimapOverlayState(this.world),
      nearbyLadder,
      this.spawner.getBossMapInfo(),
    );
    this.quickSlotBar.update(
      this.player,
      brokenTargetNearby,
      this.progression,
      this.autoCombat.isEnabled,
    );
    this.hud.updateAutoCombatState(this.autoCombat.isEnabled);
    this.touchControls.update(
      this.player,
      brokenTargetNearby,
      this.progression,
      nearbyNpc,
      nearbyLadder,
      this.autoCombat.isEnabled,
    );
    this.engine.render(rawDt);

    this.input.endFrame();
  };
}

const _tmpManualMoveVec = new THREE.Vector3();

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function bootstrap(): Promise<void> {
  const loadingScreen = new LoadingScreen();
  loadingScreen.setProgress(5, 'Initializing Physics & Renderer...');
  await nextFrame();

  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud-root');
  if (!canvas || !hudRoot) {
    throw new Error('Missing #game-canvas or #hud-root in index.html');
  }

  // Milestone 1 (0% -> 25%): Core Renderer, Scene, Input, Audio & RPG Account Systems
  const engine = new Engine(canvas);
  loadingScreen.setProgress(15, 'Initializing Game Systems...');
  await nextFrame();

  const input = new InputManager(canvas);
  const audio = new AudioSynth();
  const dayNight = new DayNightCycle(PHASE_DURATION_SECONDS);
  const settings = new SettingsManager(true);
  const progression = new ProgressionSystem(true);

  loadingScreen.setProgress(25, `Loading Character Sprites (0/${EXPECTED_SPRITE_SHEETS})...`);
  await nextFrame();

  // Milestone 2 (25% -> 90%): Preload PNG sprite sheets, 4x4 icon atlases, and Blender GLB 3D models
  const [assets] = await Promise.all([
    loadGameAssets({
      onSpriteProgress: (loaded, total) => {
        const pct = 25 + Math.round((loaded / Math.max(1, total)) * 60);
        loadingScreen.setProgress(pct, `Loading Character Sprites (${loaded}/${total})...`);
      },
      onProceduralStart: () => {
        loadingScreen.setProgress(86, 'Generating HD-2D World Textures...');
      },
    }),
    preloadIconSheets(),
    modelLoader.preloadAll(),
  ]);

  loadingScreen.setProgress(90, 'Preparing World & Entities...');
  await nextFrame();

  // Milestone 3 (90% -> 100%): Spawn World, Hero/Character Select & First Frame
  const game = new HD2DActionRPG(
    { canvas, hudRoot, engine, input, audio, dayNight, settings, progression },
    assets,
  );
  loadingScreen.setProgress(96, 'Compiling Shaders & First Frame...');
  await nextFrame();

  game.renderFirstFrame();
  loadingScreen.setProgress(100, 'Ready!');
  await nextFrame();

  game.finishLoadingFlow(loadingScreen);
}

bootstrap();
