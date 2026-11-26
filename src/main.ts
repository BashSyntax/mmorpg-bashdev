import * as THREE from 'three';
import './style.css';
import { loadGameAssets, type GameAssets } from './assets/PixelArtGenerator';
import { Engine } from './core/Engine';
import { InputManager } from './core/Input';
import { AudioSynth } from './core/AudioSynth';
import { ArenaWorld } from './world/ArenaWorld';
import { Player } from './entities/Player';
import { Companion } from './entities/Companion';
import { Enemy } from './entities/Enemy';
import { CombatSystem } from './combat/CombatSystem';
import { HUD } from './ui/HUD';

class HD2DActionRPG {
  private readonly engine: Engine;
  private readonly input: InputManager;
  private readonly audio: AudioSynth;
  private readonly assets: GameAssets;
  private readonly world: ArenaWorld;

  private readonly player: Player;
  private readonly companions: Companion[];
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
    this.input = new InputManager();
    this.audio = new AudioSynth();

    // 3D HD-2D Arena World
    this.world = new ArenaWorld(this.assets);
    this.engine.scene.add(this.world.group);

    // Party: Hero Knight + 2 AI Companions (Frost Mage & Venom Archer)
    this.player = new Player(this.assets);
    this.companions = [
      new Companion('mage', this.assets),
      new Companion('archer', this.assets),
    ];
    this.engine.scene.add(this.player.group);
    for (const c of this.companions) {
      this.engine.scene.add(c.group);
    }

    // HUD & Combat System
    this.hud = new HUD(hudRoot, this.engine, {
      onRestart: () => this.resetBattle(),
      onToggleMute: () => this.audio.toggleMute(),
    });
    this.hud.initParty(this.player, this.companions);

    this.combat = new CombatSystem(this.engine, this.audio, this.assets.vfx, {
      onFloatingText: (evt) => this.hud.spawnFloatingNumber(evt),
      onBanner: (type, worldPos) => this.hud.spawnBanner(type, worldPos),
      onComboUpdate: (count) => this.hud.setCombo(count),
    });

    this.spawnEncounter();

    // Expose debug inspection handle (per threejs-materials-lighting skill verify pattern)
    Object.assign(window, {
      __GAME_DEBUG__: {
        renderer: this.engine.renderer,
        scene: this.engine.scene,
        camera: this.engine.camera,
        player: this.player,
        companions: this.companions,
        getEnemies: () => this.enemies,
      },
    });

    requestAnimationFrame(this.loop);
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
    this.player.reset();
    for (const c of this.companions) {
      c.reset(this.player.position);
    }
    this.spawnEncounter();
  }

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    if (this.input.consumeRestart()) {
      this.resetBattle();
    }

    // Brief hit-stop freeze frame on heavy hits, BREAK!, and FINISH!
    const isHitStopped = this.combat.hitStopTimer > 0;
    if (isHitStopped) {
      this.combat.hitStopTimer = Math.max(0, this.combat.hitStopTimer - rawDt);
    }
    const simDt = isHitStopped ? 0 : rawDt;

    const brokenTargetNearby =
      this.combat.findBrokenFinisherTarget(this.player, this.enemies, 8.2) !== null;

    if (simDt > 0) {
      const party = [this.player, ...this.companions];

      // 1. Update Player & execute 8-directional combat actions
      const playerActions = this.player.updatePlayer(
        simDt,
        this.input,
        this.engine.camera,
        this.world,
        this.enemies,
        brokenTargetNearby,
      );
      for (const act of playerActions) {
        this.combat.handlePlayerAction(act, this.player, this.enemies);
      }

      // 2. Update AI Party Companions (formation follow + Frost Magic / Venom Arrows)
      for (const companion of this.companions) {
        const atk = companion.updateAI(
          simDt,
          this.player,
          this.enemies,
          this.engine.camera,
          this.world,
        );
        if (atk) {
          this.combat.handleCompanionAttack(atk);
        }
      }

      // 3. Update Enemies (Goblins + Minotaur Boss AI) & process status ticks
      for (const enemy of this.enemies) {
        const enemyAtk = enemy.updateEnemy(simDt, party, this.engine.camera, this.world);
        if (enemyAtk) {
          this.combat.handleEnemyAttack(enemyAtk, party);
        }
        this.combat.processEntityStatusTicks(enemy, simDt, this.engine.camera);
      }
      for (const member of party) {
        this.combat.processEntityStatusTicks(member, simDt, this.engine.camera);
      }

      // 4. Update Combat projectiles, VFX, particles & world ambience
      this.combat.update(simDt, this.enemies);
      this.world.update(simDt, this.engine.camera);

      // 5. Check Victory / Defeat conditions
      if (!this.battleEnded) {
        const anyEnemyAlive = this.enemies.some((e) => e.alive);
        if (!anyEnemyAlive) {
          this.battleEnded = true;
          this.hud.showOutcome(true);
        } else if (!this.player.alive) {
          this.battleEnded = true;
          this.hud.showOutcome(false);
        }
      }
    }

    // Camera (including screen shake) & HUD always update smoothly even during hit-stop
    this.engine.updateCamera(this.player.position, rawDt);
    this.hud.update(rawDt, this.player, this.companions, this.enemies, brokenTargetNearby);
    this.engine.render(rawDt);

    this.input.endFrame();
  };
}

async function bootstrap(): Promise<void> {
  const assets = await loadGameAssets();
  new HD2DActionRPG(assets);
}

bootstrap();

