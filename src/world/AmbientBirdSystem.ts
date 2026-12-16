import * as THREE from 'three';
import type { GraphicsQuality } from '../systems/Settings';

type BirdSpecies = 'dove' | 'songbird';
type BirdState = 'PERCHED_GROUND' | 'PERCHED_PROP' | 'HOPPING' | 'TAKEOFF' | 'FLYING' | 'LANDING';

interface PerchSpot {
  x: number;
  y: number;
  z: number;
  kind: 'fountain' | 'bench';
}

interface AmbientBird {
  species: BirdSpecies;
  mesh: THREE.Mesh;
  tex: THREE.Texture;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  state: BirdState;
  stateTimer: number;
  animTimer: number;
  facingRight: boolean;
  hopStart: THREE.Vector3;
  hopTarget: THREE.Vector3;
  hopDuration: number;
  hopElapsed: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  orbitHeight: number;
  orbitCenterX: number;
  orbitCenterZ: number;
  landTarget: THREE.Vector3;
  landIsProp: boolean;
  perchIndex: number;
  active: boolean;
}

interface DriftingPetal {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  rotY: number;
  rotSpeed: number;
  scale: number;
}

const BIRD_SHEET_URL = '/sprites/ambient/dove_songbird_sheet.png';
const SCATTER_RADIUS = 2.25;
const TOTAL_BIRDS = 12;
const MAX_DRIFT_PETALS = 24;

// Precomputed scenic prop perch points along Aetheria Town's fountain stone rim & 6 circular-plaza benches
const PROP_PERCH_SPOTS: readonly PerchSpot[] = [
  { x: Math.cos(0.45) * 3.1, y: 0.88, z: Math.sin(0.45) * 3.1, kind: 'fountain' },
  { x: Math.cos(2.35) * 3.1, y: 0.88, z: Math.sin(2.35) * 3.1, kind: 'fountain' },
  { x: Math.cos(4.15) * 3.1, y: 0.88, z: Math.sin(4.15) * 3.1, kind: 'fountain' },
  { x: Math.cos(Math.PI * 0.14) * 7.1, y: 0.86, z: Math.sin(Math.PI * 0.14) * 7.1, kind: 'bench' },
  { x: Math.cos(Math.PI * 0.86) * 7.1, y: 0.86, z: Math.sin(Math.PI * 0.86) * 7.1, kind: 'bench' },
  { x: Math.cos(Math.PI * 1.38) * 7.1, y: 0.86, z: Math.sin(Math.PI * 1.38) * 7.1, kind: 'bench' },
  { x: Math.cos(Math.PI * 1.62) * 7.1, y: 0.86, z: Math.sin(Math.PI * 1.62) * 7.1, kind: 'bench' },
];

function createSoftOvalShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 4, size * 0.5, size * 0.5, size * 0.46);
  grad.addColorStop(0, 'rgba(28, 22, 16, 0.72)');
  grad.addColorStop(0.6, 'rgba(28, 22, 16, 0.34)');
  grad.addColorStop(1, 'rgba(28, 22, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Interactive Ambient Plaza Bird & Drifting Morning Petal System for Aetheria Town.
 * - 12 lightweight billboard birds (8 white doves + 4 cream/brown songbirds)
 * - States: PERCHED_GROUND (idle/peck/hop), PERCHED_PROP (fountain rim & benches),
 *   TAKEOFF (interactive scatter when player walks within ~2.2m), FLYING (curved glides), LANDING
 * - Soft ground shadow ovals directly below every bird shrinking with altitude
 * - Sparse gentle drifting morning petals (InstancedMesh, scales cleanly with Graphics Quality)
 */
export class AmbientBirdSystem {
  public readonly group = new THREE.Group();
  private readonly birds: AmbientBird[] = [];
  private readonly baseTex: THREE.Texture;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly birdGeo: THREE.PlaneGeometry;
  private readonly shadowGeo: THREE.PlaneGeometry;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowInstanced: THREE.InstancedMesh;
  private readonly petalMesh: THREE.InstancedMesh;
  private readonly petals: DriftingPetal[] = [];
  private readonly dummy = new THREE.Object3D();
  private activeBirdLimit = TOTAL_BIRDS;
  private activePetalLimit = MAX_DRIFT_PETALS;
  private elapsed = 0;

  constructor(quality: GraphicsQuality = 'high') {
    this.group.name = 'aetheria-ambient-birds';

    this.baseTex = new THREE.TextureLoader().load(BIRD_SHEET_URL, (tex) => {
      tex.needsUpdate = true;
      for (const b of this.birds) {
        b.tex.image = tex.image;
        b.tex.needsUpdate = true;
      }
    });
    this.baseTex.colorSpace = THREE.SRGBColorSpace;
    this.baseTex.minFilter = THREE.NearestFilter;
    this.baseTex.magFilter = THREE.NearestFilter;
    this.baseTex.generateMipmaps = false;

    this.shadowTex = createSoftOvalShadowTexture();
    this.birdGeo = new THREE.PlaneGeometry(0.66, 0.66);
    this.birdGeo.translate(0, 0.31, 0);
    this.shadowGeo = new THREE.PlaneGeometry(0.62, 0.38);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.shadowInstanced = new THREE.InstancedMesh(this.shadowGeo, this.shadowMat, TOTAL_BIRDS);
    this.shadowInstanced.renderOrder = 4;
    this.shadowInstanced.frustumCulled = false;
    this.group.add(this.shadowInstanced);

    this.spawnBirds();
    this.petalMesh = this.createDriftingPetals();
    this.group.add(this.petalMesh);
    this.setGraphicsQuality(quality);
  }

  private spawnBirds(): void {
    const groundSeeds: ReadonlyArray<[number, number]> = [
      [-4.6, 2.8],
      [4.7, 2.2],
      [-5.1, -2.6],
      [0.6, 11.4],
      [-0.7, 15.2],
    ];

    for (let i = 0; i < TOTAL_BIRDS; i++) {
      const species: BirdSpecies = i % 3 === 2 ? 'songbird' : 'dove';
      const tex = this.baseTex.clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(0.25, 0.25);
      tex.offset.set(0, species === 'dove' ? 0.75 : 0.25);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.birdGeo, mat);
      const scale = species === 'dove' ? 0.96 : 0.76;
      mesh.scale.setScalar(scale);
      mesh.renderOrder = 8;

      this.group.add(mesh);

      // Distribute initial roles: 5 PERCHED_GROUND, 3 PERCHED_PROP, 4 FLYING
      let state: BirdState;
      const pos = new THREE.Vector3();
      let perchIndex = -1;
      if (i < 5) {
        state = 'PERCHED_GROUND';
        const [gx, gz] = groundSeeds[i];
        pos.set(gx, 0.02, gz);
      } else if (i < 8) {
        state = 'PERCHED_PROP';
        perchIndex = i - 5;
        const p = PROP_PERCH_SPOTS[perchIndex];
        pos.set(p.x, p.y, p.z);
      } else {
        state = 'FLYING';
        const ang = ((i - 8) / 4) * Math.PI * 2 + 0.4;
        const rad = 6.2 + (i % 3) * 2.6;
        pos.set(Math.cos(ang) * rad, 2.3 + (i % 3) * 0.75, Math.sin(ang) * rad);
      }

      const bird: AmbientBird = {
        species,
        mesh,
        tex,
        pos,
        vel: new THREE.Vector3(),
        state,
        stateTimer: 1.5 + (i * 0.9) % 4.5,
        animTimer: i * 0.37,
        facingRight: i % 2 === 0,
        hopStart: pos.clone(),
        hopTarget: pos.clone(),
        hopDuration: 0.42,
        hopElapsed: 0,
        orbitAngle: (i / TOTAL_BIRDS) * Math.PI * 2,
        orbitRadius: 6.0 + (i % 4) * 2.4,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.34 + (i % 3) * 0.08),
        orbitHeight: 2.2 + (i % 4) * 0.58,
        orbitCenterX: ((i % 3) - 1) * 2.2,
        orbitCenterZ: (((i + 1) % 3) - 1) * 2.2,
        landTarget: new THREE.Vector3(),
        landIsProp: false,
        perchIndex,
        active: true,
      };
      this.birds.push(bird);
    }
  }

  private createDriftingPetals(): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(0.11, 0.075);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_DRIFT_PETALS);
    mesh.renderOrder = 7;

    const palette = [
      new THREE.Color('#ffdce8'),
      new THREE.Color('#fff9f0'),
      new THREE.Color('#f9cad9'),
    ];
    for (let i = 0; i < MAX_DRIFT_PETALS; i++) {
      this.petals.push({
        x: (Math.random() - 0.5) * 28,
        y: 0.6 + Math.random() * 4.8,
        z: (Math.random() - 0.5) * 28,
        vx: 0.32 + Math.random() * 0.25,
        vy: -(0.2 + Math.random() * 0.16),
        vz: 0.14 + (Math.random() - 0.5) * 0.2,
        phase: Math.random() * Math.PI * 2,
        rotY: Math.random() * Math.PI * 2,
        rotSpeed: 0.8 + Math.random() * 1.4,
        scale: 0.75 + Math.random() * 0.45,
      });
      mesh.setColorAt(i, palette[i % palette.length]);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    this.activeBirdLimit = quality === 'low' ? 6 : quality === 'medium' ? 10 : TOTAL_BIRDS;
    this.activePetalLimit = quality === 'low' ? 6 : quality === 'medium' ? 14 : MAX_DRIFT_PETALS;
    for (let i = 0; i < this.birds.length; i++) {
      const visible = i < this.activeBirdLimit;
      this.birds[i].active = visible;
      this.birds[i].mesh.visible = visible;
    }
    this.shadowInstanced.count = this.activeBirdLimit;
    this.petalMesh.count = this.activePetalLimit;
  }

  private pickOpenGroundSpot(): THREE.Vector3 {
    // 35% chance to land on Elder Kael's dedicated flagstone walkway, 65% on the 8.2m circular plaza
    if (Math.random() < 0.35) {
      return new THREE.Vector3((Math.random() - 0.5) * 2.1, 0.02, 9.2 + Math.random() * 10.5);
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4.3 + Math.random() * 3.1;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x - 5.4, z - 5.4) < 1.3) continue;
      return new THREE.Vector3(x, 0.02, z);
    }
    return new THREE.Vector3(-4.8, 0.02, 2.8);
  }

  private triggerTakeoff(bird: AmbientBird, awayFromX?: number, awayFromZ?: number): void {
    bird.state = 'TAKEOFF';
    bird.stateTimer = 0.48;
    bird.perchIndex = -1;
    let dx = Math.cos(bird.orbitAngle);
    let dz = Math.sin(bird.orbitAngle);
    if (awayFromX !== undefined && awayFromZ !== undefined) {
      const rx = bird.pos.x - awayFromX;
      const rz = bird.pos.z - awayFromZ;
      const len = Math.hypot(rx, rz);
      if (len > 0.05) {
        dx = rx / len;
        dz = rz / len;
      }
    }
    bird.vel.set(dx * 2.4, 3.3, dz * 2.4);
    bird.orbitAngle = Math.atan2(bird.pos.z, bird.pos.x);
    bird.orbitRadius = 6.2 + Math.random() * 5.2;
    bird.orbitHeight = 2.1 + Math.random() * 2.2;
  }

  private setBirdFrame(bird: AmbientBird, rowFromTop: number, col: number): void {
    // 4×4 sheet: Three.js UV y=0 is bottom, so row 0 (top) => offset.y = 0.75
    const offsetY = (3 - rowFromTop) * 0.25;
    if (bird.facingRight) {
      bird.tex.repeat.set(0.25, 0.25);
      bird.tex.offset.set(col * 0.25, offsetY);
    } else {
      bird.tex.repeat.set(-0.25, 0.25);
      bird.tex.offset.set((col + 1) * 0.25, offsetY);
    }
  }

  update(dt: number, cameraYaw: number, playerPos?: THREE.Vector3 | null): void {
    this.elapsed += dt;
    const camRightX = Math.cos(cameraYaw);
    const camRightZ = -Math.sin(cameraYaw);

    for (let i = 0; i < this.activeBirdLimit; i++) {
      const b = this.birds[i];
      b.animTimer += dt;
      b.stateTimer -= dt;

      const baseRow = b.species === 'dove' ? 0 : 2;
      let frameRow = baseRow;
      let frameCol = 0;

      // Interactive player scatter check for ground/bench birds
      if (
        playerPos &&
        (b.state === 'PERCHED_GROUND' || b.state === 'HOPPING' || (b.state === 'PERCHED_PROP' && b.pos.y < 1.2))
      ) {
        const distToHero = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z);
        if (distToHero < SCATTER_RADIUS) {
          this.triggerTakeoff(b, playerPos.x, playerPos.z);
        }
      }

      switch (b.state) {
        case 'PERCHED_GROUND': {
          // Gentle idle + periodic pecking (col 0 = idle, col 1 = pecking)
          const cycle = b.animTimer % 3.6;
          frameCol = cycle > 2.4 && cycle < 3.15 ? 1 : 0;
          if (b.stateTimer <= 0) {
            if (Math.random() < 0.72) {
              // Short gentle hop to a nearby spot on the ivory slabs
              const hopAng = Math.random() * Math.PI * 2;
              const hopDist = 0.45 + Math.random() * 0.7;
              const nx = b.pos.x + Math.cos(hopAng) * hopDist;
              const nz = b.pos.z + Math.sin(hopAng) * hopDist;
              const nr = Math.hypot(nx, nz);
              if (nr > 4.2 && nr < 12.2) {
                b.state = 'HOPPING';
                b.hopStart.copy(b.pos);
                b.hopTarget.set(nx, 0.02, nz);
                b.hopElapsed = 0;
                b.hopDuration = 0.38;
                const proj = (nx - b.pos.x) * camRightX + (nz - b.pos.z) * camRightZ;
                if (Math.abs(proj) > 0.02) b.facingRight = proj > 0;
              } else {
                b.stateTimer = 1.8 + Math.random() * 2.5;
              }
            } else {
              this.triggerTakeoff(b);
            }
          }
          break;
        }

        case 'PERCHED_PROP': {
          const cycle = b.animTimer % 4.4;
          frameCol = cycle > 3.2 && cycle < 3.85 ? 1 : 0;
          if (b.stateTimer <= 0) {
            if (Math.random() < 0.35) {
              this.triggerTakeoff(b);
            } else {
              b.facingRight = !b.facingRight;
              b.stateTimer = 3.0 + Math.random() * 4.5;
            }
          }
          break;
        }

        case 'HOPPING': {
          b.hopElapsed += dt;
          const t = Math.min(1, b.hopElapsed / b.hopDuration);
          b.pos.lerpVectors(b.hopStart, b.hopTarget, t);
          b.pos.y = 0.02 + Math.sin(t * Math.PI) * 0.24;
          frameCol = 2; // Hopping frame
          if (t >= 1) {
            b.pos.copy(b.hopTarget);
            b.state = 'PERCHED_GROUND';
            b.stateTimer = 2.0 + Math.random() * 3.8;
          }
          break;
        }

        case 'TAKEOFF': {
          b.pos.addScaledVector(b.vel, dt);
          b.vel.y = Math.max(1.4, b.vel.y - 1.8 * dt);
          const proj = b.vel.x * camRightX + b.vel.z * camRightZ;
          if (Math.abs(proj) > 0.05) b.facingRight = proj > 0;
          frameRow = baseRow;
          frameCol = 3; // Takeoff frame
          if (b.stateTimer <= 0 || b.pos.y >= b.orbitHeight) {
            b.state = 'FLYING';
            b.stateTimer = 5.0 + Math.random() * 7.0;
            b.orbitAngle = Math.atan2(b.pos.z - b.orbitCenterZ, b.pos.x - b.orbitCenterX);
          }
          break;
        }

        case 'FLYING': {
          const prevX = b.pos.x;
          const prevZ = b.pos.z;
          b.orbitAngle += b.orbitSpeed * dt;
          const tx = b.orbitCenterX + Math.cos(b.orbitAngle) * b.orbitRadius;
          const tz = b.orbitCenterZ + Math.sin(b.orbitAngle) * b.orbitRadius;
          const ty = b.orbitHeight + Math.sin(this.elapsed * 1.4 + i) * 0.32;
          const lerpAlpha = Math.min(1, dt * 2.6);
          b.pos.x += (tx - b.pos.x) * lerpAlpha;
          b.pos.z += (tz - b.pos.z) * lerpAlpha;
          b.pos.y += (ty - b.pos.y) * lerpAlpha;

          const vx = b.pos.x - prevX;
          const vz = b.pos.z - prevZ;
          const proj = vx * camRightX + vz * camRightZ;
          if (Math.abs(proj) > 0.002) b.facingRight = proj > 0;

          // Smooth flapping + occasional gliding cycle
          frameRow = baseRow + 1;
          const flap = Math.floor(b.animTimer * 8.5) % 4;
          frameCol = flap;

          if (b.stateTimer <= 0) {
            // Keep at least 3 birds flying continuously; others may descend to land
            const flyingCount = this.birds.filter((o) => o.active && o.state === 'FLYING').length;
            if (flyingCount > 3 && Math.random() < 0.65) {
              const useProp = Math.random() < 0.32;
              if (useProp) {
                const pIdx = Math.floor(Math.random() * PROP_PERCH_SPOTS.length);
                const spot = PROP_PERCH_SPOTS[pIdx];
                b.landTarget.set(spot.x, spot.y, spot.z);
                b.landIsProp = true;
                b.perchIndex = pIdx;
              } else {
                b.landTarget.copy(this.pickOpenGroundSpot());
                b.landIsProp = false;
                b.perchIndex = -1;
              }
              b.state = 'LANDING';
              b.stateTimer = 3.5;
            } else {
              b.stateTimer = 4.0 + Math.random() * 5.0;
            }
          }
          break;
        }

        case 'LANDING': {
          const dx = b.landTarget.x - b.pos.x;
          const dy = b.landTarget.y - b.pos.y;
          const dz = b.landTarget.z - b.pos.z;
          const dist = Math.hypot(dx, dy, dz);
          const speed = 3.2;
          if (dist < 0.14 || b.stateTimer <= 0) {
            b.pos.copy(b.landTarget);
            b.state = b.landIsProp ? 'PERCHED_PROP' : 'PERCHED_GROUND';
            b.stateTimer = 3.0 + Math.random() * 4.5;
          } else {
            const step = Math.min(dist, speed * dt);
            b.pos.x += (dx / dist) * step;
            b.pos.y += (dy / dist) * step;
            b.pos.z += (dz / dist) * step;
            const proj = dx * camRightX + dz * camRightZ;
            if (Math.abs(proj) > 0.02) b.facingRight = proj > 0;
          }
          frameRow = baseRow + 1;
          frameCol = Math.floor(b.animTimer * 10) % 4;
          break;
        }
      }

      this.setBirdFrame(b, frameRow, frameCol);
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.y = cameraYaw;

      // Grounded shadow oval directly below bird's (x, z), shrinking smoothly with altitude (batched in 1 InstancedMesh)
      const alt = Math.max(0, b.pos.y - 0.02);
      const shadowScale = Math.max(0.35, 1.0 - alt * 0.14);
      this.dummy.position.set(b.pos.x, 0.032, b.pos.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(shadowScale, 1, shadowScale);
      this.dummy.updateMatrix();
      this.shadowInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.shadowInstanced.instanceMatrix.needsUpdate = true;

    // Update drifting morning petals
    for (let i = 0; i < this.activePetalLimit; i++) {
      const p = this.petals[i];
      p.x += (p.vx + Math.sin(this.elapsed * 0.9 + p.phase) * 0.16) * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + Math.cos(this.elapsed * 0.8 + p.phase) * 0.14) * dt;
      p.rotY += p.rotSpeed * dt;
      if (p.y <= 0.05 || Math.abs(p.x) > 16 || Math.abs(p.z) > 16) {
        p.x = (Math.random() - 0.5) * 24;
        p.y = 3.6 + Math.random() * 2.2;
        p.z = (Math.random() - 0.5) * 24;
      }
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(
        Math.sin(this.elapsed * 1.6 + p.phase) * 0.55,
        p.rotY,
        Math.cos(this.elapsed * 1.3 + p.phase) * 0.45,
      );
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      this.petalMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.petalMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.birdGeo.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.baseTex.dispose();
    this.shadowTex.dispose();
    for (const b of this.birds) {
      b.tex.dispose();
      (b.mesh.material as THREE.Material).dispose();
    }
    this.petalMesh.geometry.dispose();
    (this.petalMesh.material as THREE.Material).dispose();
  }
}
