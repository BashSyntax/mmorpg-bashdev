import * as THREE from 'three';
import './style.css';
import { loadGameAssets, type GameAssets } from './assets/PixelArtGenerator';
import { Engine } from './core/Engine';
import { InputManager } from './core/Input';
import { AudioSynth } from './core/AudioSynth';
import { ArenaWorld } from './world/ArenaWorld';
import { PartyController } from './entities/PartyController';
import type { PartyRole } from './entities/PartyMember';
import type { Enemy } from './entities/Enemy';
import { CombatSystem } from './combat/CombatSystem';
import { HUD } from './ui/HUD';
import { InventoryModal } from './ui/InventoryModal';
import { TouchControls } from './ui/TouchControls';
import { LoadingScreen } from './ui/LoadingScreen';
import {
  MobileFullscreenGate,
  enterFullscreenAndLandscape,
  isDocumentFullscreen,
  toggleFullscreenLandscape,
} from './ui/MobileFullscreenGate';
import { DayNightCycle, PHASE_DURATION_SECONDS } from './systems/DayNightCycle';
import { ProgressionSystem } from './systems/ProgressionSystem';
import { LootSystem } from './systems/LootSystem';
import { SpawnerSystem } from './systems/SpawnerSystem';
import { SettingsManager } from './systems/Settings';
import type { EquipSlot } from './systems/Items';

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

class HD2DActionRPG {
  private readonly engine: Engine;
  private readonly input: InputManager;
  private readonly audio: AudioSynth;
  private readonly assets: GameAssets;
  private readonly world: ArenaWorld;
  private readonly dayNight: DayNightCycle;

  private readonly settings: SettingsManager;
  private readonly progression: ProgressionSystem;
  private readonly loot: LootSystem;
  private readonly spawner: SpawnerSystem;

  private readonly party: PartyController;
  private enemies: Enemy[] = [];

  private readonly combat: CombatSystem;
  private readonly hud: HUD;
  private readonly inventoryModal: InventoryModal;
  private readonly touchControls: TouchControls;
  private readonly mobileGate: MobileFullscreenGate;

  private partyDefeated = false;
  private lastTimestamp = performance.now();
  private vitalsSaveTimer = 0;

  constructor(core: CoreServices, assets: GameAssets) {
    this.assets = assets;
    const { hudRoot } = core;

    this.engine = core.engine;
    this.input = core.input;
    this.audio = core.audio;
    this.dayNight = core.dayNight;
    this.settings = core.settings;
    this.progression = core.progression;

    // 3D HD-2D Arena World
    this.world = new ArenaWorld(this.assets);
    this.engine.scene.add(this.world.group);

    // Apply starting Daytime (Midday) lighting immediately before the first frame
    this.engine.applyDayNight(this.dayNight.state);
    this.world.applyDayNight(this.dayNight.state);

    // Unified 3-Character Party: Warrior (1), Mage (2), Archer (3)
    this.party = new PartyController(this.assets);
    for (const member of this.party.members) {
      member.applyProgressionState(this.progression.getCharacter(member.role), true);
      this.engine.scene.add(member.group);
    }

    // HUD & Inventory/Equipment Modal
    this.hud = new HUD(hudRoot, this.engine, {
      onRestart: () => this.resetArenaEncounter(),
      onToggleMute: () => this.audio.toggleMute(),
      onAdvanceTime: () => this.advanceTimePhase(),
      onSelectPartyMember: (index) => {
        if (this.party.switchToIndex(index)) {
          this.audio.playSwitch();
        }
      },
      onHotbarBasicAttack: () => {
        if (!this.inventoryModal.openState) this.input.triggerVirtualAttack();
      },
      onHotbarClassSkill: () => {
        if (!this.inventoryModal.openState) this.input.triggerVirtualSpecial();
      },
      onUseHealthPotion: () => this.handleUseQuickPotion('hp'),
      onUseManaPotion: () => this.handleUseQuickPotion('mp'),
      onToggleInventory: () => this.toggleInventory(),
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
    this.hud.initParty(this.party.members);
    this.hud.updateTimeOfDay(this.dayNight.state);
    this.hud.updateFullscreenState(isDocumentFullscreen());

    this.touchControls = new TouchControls(hudRoot, this.input);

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

    this.inventoryModal = new InventoryModal(hudRoot, this.progression, {
      onUseSlot: (uid, role) => this.handleInventoryUseSlot(uid, role),
      onUnequipSlot: (role, slot) => this.handleInventoryUnequip(role, slot),
      onResetSave: () => this.handleResetSave(),
      onClose: () => this.syncTouchControlsVisibility(),
    });

    this.applyControlMode();
    this.settings.onChange(() => this.applyControlMode());

    // Combat System with Enemy Kill Hook
    this.combat = new CombatSystem(this.engine, this.audio, this.assets.vfx, {
      onFloatingText: (evt) => this.hud.spawnFloatingNumber(evt),
      onBanner: (type, worldPos) => this.hud.spawnBanner(type, worldPos),
      onComboUpdate: (count) => this.hud.setCombo(count),
      onEnemyKilled: (enemy) => this.handleEnemyKilled(enemy),
    });

    // 2.5D Loot Drop System
    this.loot = new LootSystem(
      this.engine.scene,
      this.assets.vfx,
      this.progression,
      (evt) => {
        this.audio.playPickup(evt.isRare);
        this.hud.spawnFloatingNumber({
          worldPos: evt.worldPos,
          text: evt.text,
          style:
            evt.rarity === 'gold'
              ? 'loot-gold'
              : evt.rarity === 'rare'
                ? 'loot-rare'
                : 'loot-common',
        });
        if (this.inventoryModal.openState) {
          this.inventoryModal.render();
        }
      },
    );

    // Continuous MMORPG Auto-Respawn Spawner
    this.spawner = new SpawnerSystem(this.engine.scene, this.assets, {
      onEnemySpawned: (enemy, isRespawn) => {
        if (isRespawn) {
          this.combat.spawnRespawnVFX(enemy.position, enemy.isBoss);
        }
      },
      onBossRespawned: () => {
        this.audio.playBossRespawn();
        this.engine.addScreenShake(0.32, 7.5);
        this.hud.showBannerToast('Orc Boss has respawned!', 'boss', 4.2);
      },
    });

    this.spawner.spawnAll(this.enemies);

    // Expose debug inspection handle
    Object.assign(window, {
      __GAME_DEBUG__: {
        renderer: this.engine.renderer,
        scene: this.engine.scene,
        camera: this.engine.camera,
        getCameraLookAt: () => this.engine.getCameraLookAt(),
        dayNight: this.dayNight,
        assets: this.assets,
        settings: this.settings,
        party: this.party,
        progression: this.progression,
        loot: this.loot,
        spawner: this.spawner,
        touchControls: this.touchControls,
        input: this.input,
        getActiveMember: () => this.party.activeMember,
        getEnemies: () => this.enemies,
      },
    });
  }

  /** Compile WebGL shaders and draw the very first 3D frame behind the loading screen */
  public renderFirstFrame(): void {
    const active = this.party.activeMember;
    this.engine.updateCamera(active.position, 0.016);
    this.hud.updateTimeOfDay(this.dayNight.state);
    this.hud.update(
      0.016,
      this.party.members,
      active,
      this.enemies,
      false,
      this.progression,
      this.spawner.getBossRespawnRemaining(),
    );
    this.engine.render(0);
  }

  /** Begin the live gameplay simulation loop */
  public startLoop(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  /**
   * Seamless 100% loading handoff:
   * - Desktop / standalone PWA: fades out LoadingScreen and starts loop immediately.
   * - Mobile browser: morphs the same LoadingScreen into "TAP TO PLAY (FULLSCREEN LANDSCAPE)"
   *   so tapping enters Fullscreen Landscape, unlocks audio, resizes renderer, and starts play.
   */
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

  private applyControlMode(): void {
    const isMobile = this.settings.isMobileMode;
    this.hud.updateControlMode(this.settings.controlMode, this.settings.resolvedControlMode);
    this.input.setPointerAttackEnabled(!isMobile);
    this.engine.setMobilePerformanceMode(isMobile);
    this.mobileGate.setMobileMode(isMobile);
    this.syncTouchControlsVisibility();
  }

  private syncTouchControlsVisibility(): void {
    const shouldShow = this.settings.isMobileMode && !this.inventoryModal.openState && !this.partyDefeated;
    this.touchControls.setVisible(shouldShow);
  }

  private syncVitalsToProgression(): void {
    for (const member of this.party.members) {
      const ch = this.progression.getCharacter(member.role);
      ch.hp = member.alive ? member.hp : 0;
      ch.mp = member.mp;
    }
  }

  private syncAllStatsFromProgression(syncVitals = false): void {
    for (const member of this.party.members) {
      member.applyProgressionState(this.progression.getCharacter(member.role), syncVitals);
    }
  }

  private handleEnemyKilled(enemy: Enemy): void {
    // 1. Sync live vitals before EXP & potential level-up full restore
    this.syncVitalsToProgression();

      // 2. Award shared party EXP
      const expGain = enemy.expReward;
      this.hud.spawnFloatingNumber({
        worldPos: enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.55, 0)),
        text: `+${expGain} EXP`,
        style: 'exp',
      });

        const levelUps = this.progression.awardPartyExp(expGain);

        // Sync updated EXP & Level stats back to all 3 party members
        for (const member of this.party.members) {
          const leveledUp = levelUps.find((lu) => lu.role === member.role);
          const ch = this.progression.getCharacter(member.role);
          member.applyProgressionState(ch, Boolean(leveledUp));

          if (leveledUp) {
            if (!member.alive) {
              member.alive = true;
              member.group.visible = true;
            }
            this.combat.spawnLevelUpVFX(member.position);
            this.hud.spawnFloatingNumber({
              worldPos: member.position.clone().add(new THREE.Vector3(0, member.height + 0.65, 0)),
              text: 'LEVEL UP!',
              style: 'level-up',
            });
          }
        }

        if (levelUps.length > 0) {
          this.audio.playLevelUp();
          this.engine.addScreenShake(0.22, 9);
          const lvl = levelUps[0].newLevel;
          this.hud.showBannerToast(`PARTY REACHED LEVEL ${lvl}! HP & MP RESTORED`, 'gold', 3.4);
        }

        // 3. Spawn 2.5D Loot Bags / Coins / Potions on the ground
        this.loot.spawnLootForEnemy(enemy);

        // 4. Schedule automatic respawn in SpawnerSystem (10s Goblin, 30s Orc Boss)
        this.spawner.notifyEnemyKilled(enemy, this.enemies);

        if (this.inventoryModal.openState) {
          this.inventoryModal.render();
        }
      }

      private handleUseQuickPotion(kind: 'hp' | 'mp'): void {
        const active = this.party.activeMember;
        this.syncVitalsToProgression();
        const result =
          kind === 'hp'
            ? this.progression.consumeBestHealthPotion(active.role)
            : this.progression.consumeBestManaPotion(active.role);

        if (!result.ok) {
          this.audio.playDenied();
          this.hud.spawnFloatingNumber({
            worldPos: active.position.clone().add(new THREE.Vector3(0, active.height + 0.25, 0)),
            text: result.message,
            style: 'status',
          });
          return;
        }

        active.applyProgressionState(this.progression.getCharacter(active.role), true);
        this.audio.playPotion(kind === 'mp');
        this.combat.spawnPotionVFX(active.position, kind === 'mp');
        this.hud.spawnFloatingNumber({
          worldPos: active.position.clone().add(new THREE.Vector3(0, active.height + 0.35, 0)),
          text: result.message,
          style: kind === 'hp' ? 'heal-hp' : 'heal-mp',
        });
        if (this.inventoryModal.openState) {
          this.inventoryModal.render();
        }
      }

  private handleInventoryUseSlot(uid: string, role: PartyRole) {
        this.syncVitalsToProgression();
        const result = this.progression.useInventorySlot(uid, role);
        const member = this.party.members.find((m) => m.role === role);

        if (!result.ok) {
          this.audio.playDenied();
          return result;
        }

        if (member) {
          const ch = this.progression.getCharacter(role);
          const isHeal = Boolean(result.healedHp || result.healedMp);
          member.applyProgressionState(ch, isHeal);
          if (isHeal) {
            const isMana = Boolean(result.healedMp && !result.healedHp);
            this.audio.playPotion(isMana);
            this.combat.spawnPotionVFX(member.position, isMana);
            this.hud.spawnFloatingNumber({
              worldPos: member.position.clone().add(new THREE.Vector3(0, member.height + 0.35, 0)),
              text: result.message,
              style: isMana ? 'heal-mp' : 'heal-hp',
            });
          } else {
            this.audio.playEquip();
          }
        }
        return result;
      }

  private handleInventoryUnequip(role: PartyRole, slot: EquipSlot) {
        this.syncVitalsToProgression();
        const result = this.progression.unequipSlot(role, slot);
        if (result.ok) {
          this.audio.playEquip();
          this.syncAllStatsFromProgression(false);
        } else {
          this.audio.playDenied();
        }
        return result;
      }

  private handleResetSave(): void {
        this.progression.resetSave();
        this.loot.clearAll();
        this.syncAllStatsFromProgression(true);
        this.party.resetAll();
        this.syncAllStatsFromProgression(true);
        this.combat.reset();
        this.hud.clearWorldBars();
        this.hud.hideOutcome();
        this.partyDefeated = false;
        this.spawner.spawnAll(this.enemies);
        this.hud.showBannerToast('Save reset — starting fresh at Level 1!', 'info', 2.8);
      }

  private toggleInventory(): void {
        this.syncVitalsToProgression();
        this.inventoryModal.toggle(this.party.activeMember);
        this.syncTouchControlsVisibility();
      }

  private handleInteract(): void {
        const active = this.party.activeMember;
        const pulled = this.loot.magnetizeNearby(active.position, 7.2);
        if (pulled > 0) {
          this.audio.playSwitch();
        } else {
          this.hud.spawnFloatingNumber({
            worldPos: active.position.clone().add(new THREE.Vector3(0, active.height + 0.25, 0)),
            text: 'Nothing nearby',
            style: 'status',
          });
        }
      }

  private advanceTimePhase(): void {
        const state = this.dayNight.advancePhase();
        this.engine.applyDayNight(state);
        this.world.applyDayNight(state);
        this.hud.updateTimeOfDay(state);
      }

  /** Revive party & respawn arena while preserving all saved MMORPG progress */
  private resetArenaEncounter(): void {
        this.partyDefeated = false;
        this.hud.hideOutcome();
        this.combat.reset();
        this.syncAllStatsFromProgression(false);
        this.party.resetAll();
        this.syncVitalsToProgression();
        this.progression.save();
        this.hud.clearWorldBars();
        this.spawner.spawnAll(this.enemies);
        this.syncTouchControlsVisibility();
      }

  private loop = (now: number): void => {
        requestAnimationFrame(this.loop);

        const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
        this.lastTimestamp = now;

          // Toggle Inventory & Equipment Modal (`I` or `Escape` when open)
          if (this.input.consumeInventoryToggle()) {
            this.toggleInventory();
          } else if (this.inventoryModal.openState && this.input.consumeEscape()) {
            this.inventoryModal.close();
            this.syncTouchControlsVisibility();
          }

            const uiOpen = this.inventoryModal.openState;

            if (!uiOpen && this.input.consumeRestart()) {
              this.resetArenaEncounter();
            }

            if (!uiOpen && this.input.consumeAdvanceTime()) {
              this.advanceTimePhase();
            }

                // Quick Potion Hotkeys: [Q] Health Potion, [E] Mana Potion, [F] Contextual Interact
                if (!uiOpen) {
                  if (this.input.consumeHealthPotion()) {
                    this.handleUseQuickPotion('hp');
                  }
                    if (this.input.consumeManaPotion()) {
                      this.handleUseQuickPotion('mp');
                    }
                    if (this.input.consumeInteract()) {
                      this.handleInteract();
                    }
                  }

                  // Real-time Party Character Switching: [1] Warrior, [2] Mage, [3] Archer, [Tab] Cycle Alive
                  if (!uiOpen) {
                    const requestedSlot = this.input.consumeSwitchSlot();
                    if (requestedSlot !== null) {
                      if (this.party.switchToIndex(requestedSlot)) {
                        this.audio.playSwitch();
                      }
                    } else if (this.input.consumeCycleParty()) {
                      if (this.party.cycleNextAlive()) {
                        this.audio.playSwitch();
                      }
                    }
                  }

                  // Smooth continuous Day–Night Cycle update
                  const dayNightState = this.dayNight.update(rawDt);
                  this.engine.applyDayNight(dayNightState);

                  // Brief hit-stop freeze frame on heavy hits, BREAK!, and FINISH!
                  const isHitStopped = this.combat.hitStopTimer > 0;
                  if (isHitStopped) {
                    this.combat.hitStopTimer = Math.max(0, this.combat.hitStopTimer - rawDt);
                  }
                  const simDt = isHitStopped ? 0 : rawDt;

                  const activeLeader = this.party.activeMember;
                  const brokenTargetNearby =
                    this.combat.findBrokenFinisherTarget(activeLeader, this.enemies, 8.2) !== null;

                  if (simDt > 0) {
                    const partyList = [...this.party.members];

                    // 1. Update all 3 Party Members (Active = Player Input, Inactive = Class-Specific AI Bot)
                    for (const member of this.party.members) {
                      const actions = member.updateMember({
                        dt: simDt,
                        input: this.input,
                        camera: this.engine.camera,
                        world: this.world,
                        enemies: this.enemies,
                        leader: activeLeader,
                        party: this.party.members,
                        hasBrokenEnemyNearby: member.isPlayerControlled && brokenTargetNearby,
                        uiOpen,
                      });
                      for (const act of actions) {
                        this.combat.handlePartyAction(act, this.enemies);
                      }
                    }

                      // 2. Update Enemies (Goblins + Orc Boss AI) & process status ticks
                      // Iterate over a snapshot because enemy death removes the enemy from this.enemies
                      for (const enemy of [...this.enemies]) {
                        if (!enemy.alive) continue;
                        const enemyAtk = enemy.updateEnemy(simDt, partyList, this.engine.camera, this.world);
                        if (enemyAtk) {
                          this.combat.handleEnemyAttack(enemyAtk, partyList);
                        }
                        this.combat.processEntityStatusTicks(enemy, simDt, this.engine.camera);
                      }
                      for (const member of this.party.members) {
                        this.combat.processEntityStatusTicks(member, simDt, this.engine.camera);
                      }

                      // Auto-handover if the active character falls while another party member still stands
                      if (!this.party.activeMember.alive && this.party.isAnyAlive()) {
                        if (this.party.ensureAliveActiveMember()) {
                          this.audio.playSwitch();
                        }
                      }

                      // 3. Update Combat projectiles, VFX, particles, 2.5D Loot Drops, Spawner & world ambience
                      this.combat.update(simDt, this.enemies);
                      this.loot.update(simDt, this.party.activeMember, this.engine.camera, this.world);
                      this.spawner.update(simDt, this.enemies);
                      this.world.update(simDt, this.engine.camera, dayNightState);

                        // Periodic lightweight vitals sync to localStorage (every 5s)
                        this.vitalsSaveTimer += simDt;
                        if (this.vitalsSaveTimer >= 5.0) {
                          this.vitalsSaveTimer = 0;
                          this.syncVitalsToProgression();
                          this.progression.save();
                        }

                        // 4. Check Party Defeat (no Victory stop — continuous MMORPG hunting loop!)
                        if (!this.partyDefeated && !this.party.isAnyAlive()) {
                          this.partyDefeated = true;
                          this.hud.showOutcome(false);
                          this.syncTouchControlsVisibility();
                        }
                      }

                      if (simDt === 0) {
                        this.world.applyDayNight(dayNightState);
                      }

                      const currentActive = this.party.activeMember;
                      const hasLootToGrab = this.loot.hasDropsNearby(currentActive.position, 7.2);
                      this.engine.updateCamera(currentActive.position, rawDt);
                      this.hud.updateTimeOfDay(dayNightState);
                      this.hud.update(
                        rawDt,
                        this.party.members,
                        currentActive,
                        this.enemies,
                        brokenTargetNearby,
                        this.progression,
                        this.spawner.getBossRespawnRemaining(),
                      );
                      this.touchControls.update(currentActive, brokenTargetNearby, hasLootToGrab);
                      this.engine.render(rawDt);

                      this.input.endFrame();
                    };
                  }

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

                    // Milestone 1 (0% -> 25%): Core Renderer, Scene, Input, Audio & RPG Systems
                    const engine = new Engine(canvas);
                    loadingScreen.setProgress(15, 'Initializing Game Systems...');
                    await nextFrame();

                    const input = new InputManager(canvas);
                    const audio = new AudioSynth();
                    const dayNight = new DayNightCycle(PHASE_DURATION_SECONDS);
                    const settings = new SettingsManager(true);
                    const progression = new ProgressionSystem(true);

                    loadingScreen.setProgress(25, 'Loading Character Sprites (0/15)...');
                    await nextFrame();

                    // Milestone 2 (25% -> 90%): Preload PNG sprite sheets via THREE.LoadingManager
                    const assets = await loadGameAssets({
                      onSpriteProgress: (loaded, total) => {
                        const pct = 25 + Math.round((loaded / Math.max(1, total)) * 60);
                        loadingScreen.setProgress(
                          pct,
                          `Loading Character Sprites (${loaded}/${total})...`,
                        );
                      },
                      onProceduralStart: () => {
                        loadingScreen.setProgress(86, 'Generating HD-2D World Textures...');
                      },
                    });

                    loadingScreen.setProgress(90, 'Preparing World & Entities...');
                    await nextFrame();

                    // Milestone 3 (90% -> 100%): Spawn entities, lighting & compile first frame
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
