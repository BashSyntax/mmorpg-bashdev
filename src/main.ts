import * as THREE from 'three';
import './style.css';
import { loadGameAssets, type GameAssets } from './assets/PixelArtGenerator';
import { Engine } from './core/Engine';
import { InputManager } from './core/Input';
import { AudioSynth } from './core/AudioSynth';
import { ArenaWorld } from './world/ArenaWorld';
import { PartyController } from './entities/PartyController';
import { Enemy } from './entities/Enemy';
import { CombatSystem } from './combat/CombatSystem';
import { HUD } from './ui/HUD';
import { DayNightCycle, PHASE_DURATION_SECONDS } from './systems/DayNightCycle';

class HD2DActionRPG {
  private readonly engine: Engine;
  private readonly input: InputManager;
  private readonly audio: AudioSynth;
  private readonly assets: GameAssets;
  private readonly world: ArenaWorld;
  private readonly dayNight: DayNightCycle;

  private readonly party: PartyController;
  private enemies: Enemy[] = [];

  private readonly combat: CombatSystem;
  private readonly hud: HUD;

  private battleEnded = false;
  private lastTimestamp = performance.now();

  constructor(assets: GameAssets) {
    this.assets = assets;
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
    const hudRoot = document.querySelector<HTMLElement>('#hud-root');
    if (!canvas || !hudRoot) {
      throw new Error('Missing #game-canvas or #hud-root in index.html');
    }

    this.engine = new Engine(canvas);
    this.input = new InputManager(canvas);
    this.audio = new AudioSynth();
    this.dayNight = new DayNightCycle(PHASE_DURATION_SECONDS);

    // 3D HD-2D Arena World
    this.world = new ArenaWorld(this.assets);
    this.engine.scene.add(this.world.group);

    // Apply starting Daytime (Midday) lighting immediately before the first frame
    this.engine.applyDayNight(this.dayNight.state);
    this.world.applyDayNight(this.dayNight.state);

    // Unified 3-Character Party: Warrior (1), Mage (2), Archer (3)
    this.party = new PartyController(this.assets);
    for (const member of this.party.members) {
      this.engine.scene.add(member.group);
    }

    // HUD & Combat System
    this.hud = new HUD(hudRoot, this.engine, {
      onRestart: () => this.resetBattle(),
      onToggleMute: () => this.audio.toggleMute(),
      onAdvanceTime: () => this.advanceTimePhase(),
      onSelectPartyMember: (index) => {
        if (this.party.switchToIndex(index)) {
          this.audio.playSwitch();
        }
      },
    });
    this.hud.initParty(this.party.members);
    this.hud.updateTimeOfDay(this.dayNight.state);

    this.combat = new CombatSystem(this.engine, this.audio, this.assets.vfx, {
      onFloatingText: (evt) => this.hud.spawnFloatingNumber(evt),
      onBanner: (type, worldPos) => this.hud.spawnBanner(type, worldPos),
      onComboUpdate: (count) => this.hud.setCombo(count),
    });

    this.spawnEncounter();

    // Expose debug inspection handle
    Object.assign(window, {
      __GAME_DEBUG__: {
        renderer: this.engine.renderer,
        scene: this.engine.scene,
        camera: this.engine.camera,
        getCameraLookAt: () => this.engine.getCameraLookAt(),
        dayNight: this.dayNight,
        assets: this.assets,
        party: this.party,
        getActiveMember: () => this.party.activeMember,
        getEnemies: () => this.enemies,
      },
    });

    requestAnimationFrame(this.loop);
  }

  private advanceTimePhase(): void {
    const state = this.dayNight.advancePhase();
    this.engine.applyDayNight(state);
    this.world.applyDayNight(state);
    this.hud.updateTimeOfDay(state);
  }

  private spawnEncounter(): void {
    // Clean up previous enemies if restarting
    for (const e of this.enemies) {
      this.engine.scene.remove(e.group);
      e.dispose();
    }
    this.enemies = [];
    this.hud.clearWorldBars();

    // 1 Large Minotaur Boss in the center courtyard + 4 Goblin Raider minions
    const boss = new Enemy('minotaur', 'boss-minotaur', new THREE.Vector3(0, 0.08, -3.5), this.assets);
    const goblinSpawns = [
      new THREE.Vector3(-5.2, 0.08, -1.5),
      new THREE.Vector3(5.2, 0.08, -1.5),
      new THREE.Vector3(-4.4, 0.08, -6.4),
      new THREE.Vector3(4.4, 0.08, -6.4),
    ];

    this.enemies.push(boss);
    goblinSpawns.forEach((pos, idx) => {
      this.enemies.push(new Enemy('goblin', `goblin-${idx}`, pos, this.assets));
    });

    for (const enemy of this.enemies) {
      this.engine.scene.add(enemy.group);
    }
  }

  private resetBattle(): void {
    this.battleEnded = false;
    this.hud.hideOutcome();
    this.combat.reset();
    this.party.resetAll();
    this.spawnEncounter();
  }

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    if (this.input.consumeRestart()) {
      this.resetBattle();
    }

    if (this.input.consumeAdvanceTime()) {
      this.advanceTimePhase();
    }

    // Real-time Party Character Switching: [1] Warrior, [2] Mage, [3] Archer, [Tab] Cycle Alive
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
        });
        for (const act of actions) {
          this.combat.handlePartyAction(act, this.enemies);
        }
      }

      // 2. Update Enemies (Goblins + Minotaur Boss AI) & process status ticks
      for (const enemy of this.enemies) {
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

      // 3. Update Combat projectiles, VFX, particles & world ambience
      this.combat.update(simDt, this.enemies);
      this.world.update(simDt, this.engine.camera, dayNightState);

      // 4. Check Victory / Defeat conditions
      if (!this.battleEnded) {
        const anyEnemyAlive = this.enemies.some((e) => e.alive);
        if (!anyEnemyAlive) {
          this.battleEnded = true;
          this.hud.showOutcome(true);
        } else if (!this.party.isAnyAlive()) {
          this.battleEnded = true;
          this.hud.showOutcome(false);
        }
      }
    }

    // Camera smoothly interpolates (lerp) to follow whichever party member is currently controlled
    if (simDt === 0) {
      this.world.applyDayNight(dayNightState);
    }
    const currentActive = this.party.activeMember;
    this.engine.updateCamera(currentActive.position, rawDt);
    this.hud.updateTimeOfDay(dayNightState);
    this.hud.update(rawDt, this.party.members, currentActive, this.enemies, brokenTargetNearby);
    this.engine.render(rawDt);

    this.input.endFrame();
  };
}

async function bootstrap(): Promise<void> {
  const assets = await loadGameAssets();
  new HD2DActionRPG(assets);
}

bootstrap();
