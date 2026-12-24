import * as THREE from 'three';
import { PLANET_ORDER } from '../data/planets';
import {
  getToySurfaceAnchor,
  ROBOT_TOYS,
  type DeployedRobotState,
  type RobotToyId,
  type ToyInteractionEvent,
} from '../data/robots';
import type { PlanetId, StationLocation } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_SLATE = '#222D45';
const COLOR_TITANIUM = '#9AA7BA';
const COLOR_CYAN = '#2CE6FF';
const COLOR_MINT = '#38E59B';
const COLOR_GOLD = '#FFB020';

function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!geos.has(obj.geometry)) {
        geos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!mats.has(m)) {
          mats.add(m);
          m.dispose();
        }
      }
    }
  });
}

export interface RobotToyHandle {
  toyId: RobotToyId;
  group: THREE.Group;
  // Laser Cannon refs
  yawPivot?: THREE.Group;
  pitchPivot?: THREE.Group;
  barrelRig?: THREE.Group;
  muzzleLight?: THREE.PointLight;
  recoil?: number;
  targetYaw?: number;
  targetPitch?: number;
  // Bounce Pad refs
  cushion?: THREE.Mesh;
  springRings?: THREE.Mesh[];
  bouncePulse?: number;
  // Party Stage refs
  discoBall?: THREE.Object3D;
  eqPillars?: THREE.Mesh[];
  partyBoost?: number;
  update(elapsedTime: number, dt: number): void;
  dispose(): void;
}

/**
 * Builds one of the 3 adorable Retro-NASA planet attractions (`laser_cannon`, `bounce_pad`, `party_stage`)
 * anchored flush at `y = 0`.
 */
export function createRobotToyMesh(toyId: RobotToyId, holographic = false): RobotToyHandle {
  const group = new THREE.Group();

  const makeMat = (
    color: string,
    opts?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; flatShading?: boolean }
  ): THREE.MeshStandardMaterial => {
    if (holographic) {
      return new THREE.MeshStandardMaterial({
        color: '#4EEAFF',
        emissive: '#2CE6FF',
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0.34,
        wireframe: false,
        roughness: 0.2,
        depthWrite: false,
      });
    }
    return new THREE.MeshStandardMaterial({
      color,
      roughness: opts?.roughness ?? 0.42,
      metalness: opts?.metalness ?? 0.25,
      emissive: opts?.emissive ? new THREE.Color(opts.emissive) : undefined,
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
      flatShading: opts?.flatShading ?? false,
    });
  };

  const ceramicMat = makeMat(COLOR_CERAMIC, { roughness: 0.36, metalness: 0.14 });
  const orangeMat = makeMat(COLOR_ORANGE, { roughness: 0.36, metalness: 0.14 });
  const slateMat = makeMat(COLOR_SLATE, { roughness: 0.54, metalness: 0.45 });
  const titaniumMat = makeMat(COLOR_TITANIUM, { roughness: 0.3, metalness: 0.82 });
  const cyanGlowMat = makeMat(COLOR_CYAN, { emissive: COLOR_CYAN, emissiveIntensity: 1.5, roughness: 0.18 });

  // ===========================================================================
  // 1. LASER SKY-BLASTER TURRET
  // ===========================================================================
  if (toyId === 'laser_cannon') {
    // Heavy 3-legged splayed Retro-NASA tripod pedestal
    const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 0.55, 16), slateMat);
    baseHub.position.y = 0.65;
    group.add(baseHub);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.35, 0.32), titaniumMat);
      leg.position.set(Math.cos(a) * 1.15, 0.48, Math.sin(a) * 1.15);
      leg.rotation.y = -a;
      leg.rotation.z = -0.58;
      group.add(leg);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.14, 10), orangeMat);
      foot.position.set(Math.cos(a) * 1.62, 0.07, Math.sin(a) * 1.62);
      group.add(foot);
    }

    // Glowing cyan energy capacitor coil stack
    const capCore = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 1.05, 16), cyanGlowMat);
    capCore.position.y = 1.25;
    group.add(capCore);

    for (const cy of [0.98, 1.24, 1.5]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 20), titaniumMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.y = cy;
      group.add(coil);
    }

    // Swiveling turret yoke
    const yawPivot = new THREE.Group();
    yawPivot.position.y = 1.85;
    group.add(yawPivot);

    const yokeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.34, 18), ceramicMat);
    yawPivot.add(yokeBase);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.56), slateMat);
      ear.position.set(side * 0.62, 0.42, 0);
      yawPivot.add(ear);
    }

    // Pitching turret cradle (default aims 45° skyward toward +Z/+Y)
    const pitchPivot = new THREE.Group();
    pitchPivot.position.y = 0.58;
    pitchPivot.rotation.x = -0.72;
    yawPivot.add(pitchPivot);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.68, 1.38), ceramicMat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.92), orangeMat);
    stripe.position.y = 0.16;
    pitchPivot.add(housing, stripe);

    // Overhead aiming scope with glowing cyan lens
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.72, 12), slateMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.5, 0.12);
    const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), cyanGlowMat);
    scopeLens.position.set(0, 0.5, 0.49);
    pitchPivot.add(scope, scopeLens);

    // Recoiling twin long glowing laser barrels
    const barrelRig = new THREE.Group();
    pitchPivot.add(barrelRig);

    for (const side of [-1, 1]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 2.35, 14), titaniumMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(side * 0.28, 0.02, 1.52);
      barrelRig.add(barrel);

      const glowTip = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.36, 14), cyanGlowMat);
      glowTip.rotation.x = Math.PI / 2;
      glowTip.position.set(side * 0.28, 0.02, 2.52);
      barrelRig.add(glowTip);

      const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), orangeMat);
      muzzleRing.position.set(side * 0.28, 0.02, 2.7);
      barrelRig.add(muzzleRing);
    }

    let muzzleLight: THREE.PointLight | undefined;
    if (!holographic) {
      muzzleLight = new THREE.PointLight(COLOR_CYAN, 0, 26, 1.6);
      muzzleLight.position.set(0, 0.05, 2.85);
      barrelRig.add(muzzleLight);
    }

    const handle: RobotToyHandle = {
      toyId,
      group,
      yawPivot,
      pitchPivot,
      barrelRig,
      muzzleLight,
      recoil: 0,
      targetYaw: 0,
      targetPitch: -0.72,
      update(elapsedTime, dt) {
        const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
        const lerpF = 1 - Math.exp(-safeDt * 8.5);
        // Gentle idle sky scan when not freshly fired
        const idleYaw = (handle.targetYaw ?? 0) + Math.sin(elapsedTime * 0.55) * 0.18;
        yawPivot.rotation.y = THREE.MathUtils.lerp(yawPivot.rotation.y, idleYaw, lerpF);
        pitchPivot.rotation.x = THREE.MathUtils.lerp(
          pitchPivot.rotation.x,
          handle.targetPitch ?? -0.72,
          lerpF
        );

        if (handle.recoil && handle.recoil > 0.001) {
          handle.recoil *= Math.exp(-safeDt * 9.0);
          barrelRig.position.z = -handle.recoil * 0.55;
          if (muzzleLight) muzzleLight.intensity = handle.recoil * 8.5;
        } else {
          handle.recoil = 0;
          barrelRig.position.z = 0;
          if (muzzleLight) muzzleLight.intensity = 0;
        }
      },
      dispose: () => disposeObjectTree(group),
    };
    return handle;
  }

  // ===========================================================================
  // 2. COSMIC BOUNCE PAD
  // ===========================================================================
  if (toyId === 'bounce_pad') {
    const mintGlowMat = makeMat(COLOR_MINT, { emissive: COLOR_MINT, emissiveIntensity: 1.55, roughness: 0.18 });

    // Hexagonal metallic deck frame
    const hexFrame = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.95, 0.36, 6), slateMat);
    hexFrame.position.y = 0.18;
    group.add(hexFrame);

    const trimHex = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.11, 8, 6), orangeMat);
    trimHex.rotation.x = Math.PI / 2;
    trimHex.position.y = 0.36;
    group.add(trimHex);

    // 3 Glowing mint/cyan concentric energy-spring rings
    const springRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const r = 1.95 - i * 0.45;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.075, 8, 24),
        i % 2 === 0 ? mintGlowMat : cyanGlowMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.44 + i * 0.14;
      group.add(ring);
      springRings.push(ring);
    }

    // Floating plasma cushion core
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.85, 0.24, 18),
      holographic
        ? mintGlowMat
        : new THREE.MeshStandardMaterial({
            color: '#6CF5CE',
            emissive: COLOR_MINT,
            emissiveIntensity: 1.15,
            transparent: true,
            opacity: 0.82,
            roughness: 0.15,
          })
    );
    cushion.position.y = 0.72;
    group.add(cushion);

    const handle: RobotToyHandle = {
      toyId,
      group,
      cushion,
      springRings,
      bouncePulse: 0,
      update(elapsedTime, dt) {
        const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
        let springLift = 0;
        if (handle.bouncePulse && handle.bouncePulse > 0.002) {
          handle.bouncePulse *= Math.exp(-safeDt * 4.5);
          springLift = Math.sin(handle.bouncePulse * Math.PI * 3.0) * handle.bouncePulse * 0.55;
        } else {
          handle.bouncePulse = 0;
        }
        const bob = Math.sin(elapsedTime * 3.2) * 0.08;
        cushion.position.y = 0.72 + bob + Math.max(-0.22, springLift);
        const squash = 1.0 + springLift * 0.22;
        cushion.scale.set(squash, 1.0, squash);

        for (let i = 0; i < springRings.length; i++) {
          const phase = Math.sin(elapsedTime * 3.2 - i * 0.6) * 0.06;
          springRings[i].position.y = 0.42 + i * 0.14 + phase + Math.max(-0.12, springLift * (0.4 + i * 0.3));
        }
      },
      dispose: () => disposeObjectTree(group),
    };
    return handle;
  }

  // ===========================================================================
  // 3. SPACE PARTY STAGE (DISCO BALL ARCH + NEON EQUALIZERS + FIREWORK TUBES)
  // ===========================================================================
  const goldGlowMat = makeMat(COLOR_GOLD, { emissive: COLOR_GOLD, emissiveIntensity: 1.5, roughness: 0.2 });
  const stageDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.55, 0.34, 28), slateMat);
  stageDeck.position.y = 0.17;
  group.add(stageDeck);

  const stageRim = new THREE.Mesh(new THREE.TorusGeometry(3.28, 0.1, 8, 32), goldGlowMat);
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.y = 0.35;
  group.add(stageRim);

  // Glowing party floor accent ring
  const danceFloorRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.65, 24), cyanGlowMat);
  danceFloorRing.rotation.x = -Math.PI / 2;
  danceFloorRing.position.y = 0.36;
  group.add(danceFloorRing);

  // Overhead parabolic arch holding spinning faceted disco ball
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.16, 10, 32, Math.PI), titaniumMat);
  arch.position.y = 0.32;
  group.add(arch);

  const discoPivot = new THREE.Group();
  discoPivot.position.set(0, 3.05, 0);
  group.add(discoPivot);

  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6), titaniumMat);
  chain.position.y = 0.38;
  discoPivot.add(chain);

  const discoMat = holographic
    ? cyanGlowMat
    : new THREE.MeshStandardMaterial({
        color: '#F4F8FF',
        emissive: '#4C6CC0',
        emissiveIntensity: 0.55,
        metalness: 0.96,
        roughness: 0.08,
        flatShading: true,
      });
  const discoBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), discoMat);
  discoPivot.add(discoBall);

  const tileHexes = ['#FF2E97', '#2CE6FF', '#FFD93D', '#38E59B', '#B06BFF', '#FF6A2A'];
  if (!holographic) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.06),
        new THREE.MeshBasicMaterial({ color: tileHexes[i % tileHexes.length] })
      );
      tile.position.set(Math.sin(a) * 0.54, (i % 2 === 0 ? 1 : -1) * 0.14, Math.cos(a) * 0.54);
      tile.rotation.y = a;
      discoPivot.add(tile);
    }
  }

  // 4 Colorful pulsing neon equalizer pillars around the stage rim
  const eqPillars: THREE.Mesh[] = [];
  const eqColors = ['#FF2E97', '#2CE6FF', '#FFD93D', '#38E59B'];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const eqGeo = new THREE.BoxGeometry(0.36, 1.5, 0.36);
    eqGeo.translate(0, 0.75, 0);
    const eqMat = makeMat(eqColors[i], { emissive: eqColors[i], emissiveIntensity: 1.45, roughness: 0.2 });
    const pillar = new THREE.Mesh(eqGeo, eqMat);
    pillar.position.set(Math.cos(a) * 2.85, 0.34, Math.sin(a) * 2.85);
    group.add(pillar);
    eqPillars.push(pillar);
  }

  // 3 Mini firework launch mortar tubes at back rim
  for (let m = -1; m <= 1; m++) {
    const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.78, 10), orangeMat);
    mortar.position.set(m * 0.72, 0.65, -2.75);
    mortar.rotation.x = -0.14;
    mortar.rotation.z = -m * 0.12;
    group.add(mortar);
  }

  const handle: RobotToyHandle = {
    toyId,
    group,
    discoBall: discoPivot,
    eqPillars,
    partyBoost: 0,
    update(elapsedTime, dt) {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
      if (handle.partyBoost && handle.partyBoost > 0) {
        handle.partyBoost = Math.max(0, handle.partyBoost - safeDt);
      }
      const boosted = (handle.partyBoost ?? 0) > 0;
      const spinSpeed = boosted ? 4.8 : 1.15;
      discoPivot.rotation.y += spinSpeed * safeDt;

      for (let i = 0; i < eqPillars.length; i++) {
        const freq = boosted ? 11.5 : 4.2;
        const amp = boosted ? 0.55 : 0.25;
        const hScale = 0.65 + amp + Math.sin(elapsedTime * freq + i * 1.5) * amp;
        eqPillars[i].scale.y = Math.max(0.28, hScale);
      }
    },
    dispose: () => disposeObjectTree(group),
  };
  return handle;
}

interface LaserBoltVfx {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface ShockwaveVfx {
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  upDir: THREE.Vector3;
  sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }>;
  age: number;
  maxAge: number;
}

interface FireworkShellVfx {
  delay: number;
  launched: boolean;
  exploded: boolean;
  origin: THREE.Vector3;
  upDir: THREE.Vector3;
  targetHeight: number;
  rocketMesh: THREE.Mesh;
  burstGroup: THREE.Group;
  sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }>;
  age: number;
  burstAge: number;
}

interface HoloBuildRig {
  planetId: PlanetId;
  toyId: RobotToyId;
  root: THREE.Group;
  preview: RobotToyHandle;
  ring: THREE.Mesh;
}

/**
 * Manages all robot-built planet attractions (`laser_cannon`, `bounce_pad`, `party_stage`),
 * live translucent mini-construction holograms, and interactive 3D laser/bounce/firework VFX
 * across every planet in the Solar System.
 */
export class PlanetToysManager {
  public readonly group: THREE.Group;

  private readonly builtToys = new Map<string, RobotToyHandle>();
  private readonly holoBuilds = new Map<PlanetId, HoloBuildRig>();

  private readonly laserBolts: LaserBoltVfx[] = [];
  private readonly shockwaves: ShockwaveVfx[] = [];
  private readonly fireworkShells: FireworkShellVfx[] = [];

  private lastProcessedEventId = -1;

  // Shared VFX geometries (disposed on teardown)
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
  private readonly fwSparkGeo = new THREE.SphereGeometry(0.26, 8, 6);
  private readonly rocketShellGeo = new THREE.SphereGeometry(0.22, 8, 6);
  private readonly boltOuterGeo: THREE.CylinderGeometry;
  private readonly boltInnerGeo: THREE.CylinderGeometry;

  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpAxisX = new THREE.Vector3(1, 0, 0);
  private readonly tmpNorm = new THREE.Vector3();
  private readonly tmpAim = new THREE.Vector3();
  private readonly tmpInvQuat = new THREE.Quaternion();
  private readonly tmpDir = new THREE.Vector3();

  constructor() {
    this.group = new THREE.Group();
    this.boltOuterGeo = new THREE.CylinderGeometry(0.18, 0.18, 4.4, 10);
    this.boltInnerGeo = new THREE.CylinderGeometry(0.085, 0.085, 4.2, 8);
  }

  private placeOnSurface(obj: THREE.Object3D, pos: { x: number; y: number; z: number }, normal: { x: number; y: number; z: number }): void {
    obj.position.set(pos.x, pos.y, pos.z);
    this.tmpNorm.set(normal.x, normal.y, normal.z).normalize();
    if (this.tmpNorm.y < -0.9999) {
      obj.quaternion.setFromAxisAngle(this.tmpAxisX, Math.PI);
    } else {
      obj.quaternion.setFromUnitVectors(this.tmpUp, this.tmpNorm);
    }
  }

  /**
   * Triggers interactive 3D VFX for a player toy activation (`laser_cannon`, `bounce_pad`, `party_stage`).
   */
  public triggerToyEffect(event: ToyInteractionEvent): void {
    const key = `${event.planetId}:${event.toyId}`;
    const toy = this.builtToys.get(key);
    if (!toy) return;

    const upDir = new THREE.Vector3(0, 1, 0).applyQuaternion(toy.group.quaternion).normalize();

    if (event.toyId === 'laser_cannon') {
      // Aim turret toward event.aimDir biased cleanly skyward so plasma beams streak into space!
      this.tmpAim.set(event.aimDir.x, event.aimDir.y, event.aimDir.z);
      if (this.tmpAim.lengthSq() < 1e-4) {
        this.tmpAim.copy(upDir);
      } else {
        this.tmpAim.normalize();
      }
      this.tmpInvQuat.copy(toy.group.quaternion).invert();
      const localAim = this.tmpAim.clone().applyQuaternion(this.tmpInvQuat).normalize();
      localAim.y = Math.max(0.36, localAim.y);
      localAim.normalize();

      const horiz = Math.hypot(localAim.x, localAim.z);
      toy.targetYaw = horiz > 0.01 ? Math.atan2(localAim.x, localAim.z) : 0;
      toy.targetPitch = -Math.atan2(localAim.y, Math.max(0.01, horiz));
      if (toy.yawPivot) toy.yawPivot.rotation.y = toy.targetYaw;
      if (toy.pitchPivot) toy.pitchPivot.rotation.x = toy.targetPitch;
      toy.recoil = 1.0;

      const worldAim = localAim.clone().applyQuaternion(toy.group.quaternion).normalize();

      // Launch twin bright glowing neon plasma laser bolts (150 m/s) from both barrels!
      for (const side of [-1, 1]) {
        const boltGroup = new THREE.Group();
        const outerMat = new THREE.MeshBasicMaterial({
          color: COLOR_CYAN,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const innerMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
        boltGroup.add(new THREE.Mesh(this.boltOuterGeo, outerMat), new THREE.Mesh(this.boltInnerGeo, innerMat));

        const localMuzzle = new THREE.Vector3(side * 0.28, 2.45, 0).addScaledVector(localAim, 2.8);
        const worldStart = localMuzzle.applyQuaternion(toy.group.quaternion).add(toy.group.position);
        boltGroup.position.copy(worldStart);
        boltGroup.quaternion.setFromUnitVectors(this.tmpUp, worldAim);

        this.group.add(boltGroup);
        this.laserBolts.push({
          mesh: boltGroup,
          vel: worldAim.clone().multiplyScalar(150),
          age: 0,
          maxAge: 2.2,
        });
      }
    } else if (event.toyId === 'bounce_pad') {
      toy.bouncePulse = 1.0;

      // Expanding glowing cyan-mint 3D shockwave torus ring + 14 upward sparkle particles
      const ringMat = new THREE.MeshBasicMaterial({
        color: COLOR_MINT,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.14, 10, 28), ringMat);
      ring.position.copy(toy.group.position).addScaledVector(upDir, 0.8);
      ring.quaternion.copy(toy.group.quaternion);
      ring.rotateX(Math.PI / 2);
      this.group.add(ring);

      const sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
      for (let i = 0; i < 14; i++) {
        const sMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? COLOR_MINT : COLOR_CYAN,
          transparent: true,
          opacity: 0.95,
        });
        const sp = new THREE.Mesh(this.sparkGeo, sMat);
        const ang = (i / 14) * Math.PI * 2;
        const radial = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)).applyQuaternion(toy.group.quaternion);
        sp.position.copy(toy.group.position).addScaledVector(upDir, 0.7).addScaledVector(radial, 0.8 + (i % 3) * 0.35);
        const vel = upDir
          .clone()
          .multiplyScalar(7.5 + (i % 4) * 2.2)
          .addScaledVector(radial, 2.0 + (i % 3) * 1.1);
        this.group.add(sp);
        sparks.push({ mesh: sp, vel });
      }

      this.shockwaves.push({
        ring,
        ringMat,
        upDir: upDir.clone(),
        sparks,
        age: 0,
        maxAge: 1.15,
      });
    } else if (event.toyId === 'party_stage') {
      toy.partyBoost = 6.0;

      // Launch 4-shell colorful 3D sky firework salvo (22–34 m above stage along local up normal!)
      const palettes = [
        ['#FF2E97', '#FFD93D', '#FFFFFF'],
        ['#2CE6FF', '#38E59B', '#B8FBFF'],
        ['#FFB020', '#FF5A26', '#FFF08A'],
        ['#B06BFF', '#2CE6FF', '#FF3B9A'],
      ];

      for (let s = 0; s < 4; s++) {
        const pal = palettes[s % palettes.length];
        const rocketMat = new THREE.MeshBasicMaterial({ color: pal[0] });
        const rocketMesh = new THREE.Mesh(this.rocketShellGeo, rocketMat);
        rocketMesh.visible = false;
        this.group.add(rocketMesh);

        const burstGroup = new THREE.Group();
        burstGroup.visible = false;
        this.group.add(burstGroup);

        const sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
        for (let i = 0; i < 18; i++) {
          const spMat = new THREE.MeshBasicMaterial({
            color: pal[i % pal.length],
            transparent: true,
            opacity: 1,
          });
          const sp = new THREE.Mesh(this.fwSparkGeo, spMat);
          const phi = Math.acos(1 - (2 * (i + 0.5)) / 18);
          const theta = Math.PI * (1 + Math.sqrt(5)) * i;
          const speed = 7.5 + (i % 3) * 2.6;
          const localVel = new THREE.Vector3(
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed
          ).applyQuaternion(toy.group.quaternion);
          burstGroup.add(sp);
          sparks.push({ mesh: sp, vel: localVel });
        }

        const lateralOff = new THREE.Vector3((s - 1.5) * 1.1, 0.9, -2.5).applyQuaternion(toy.group.quaternion);
        this.fireworkShells.push({
          delay: s * 0.42,
          launched: false,
          exploded: false,
          origin: toy.group.position.clone().add(lateralOff),
          upDir: upDir.clone(),
          targetHeight: 22 + s * 3.8,
          rocketMesh,
          burstGroup,
          sparks,
          age: 0,
          burstAge: 0,
        });
      }
    }
  }

  public sync(
    robots: Partial<Record<PlanetId, DeployedRobotState>> | undefined,
    stationLocations: Partial<Record<PlanetId, StationLocation>> | undefined,
    lastToyEvent: ToyInteractionEvent | null | undefined,
    elapsedTime: number,
    dt: number
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const activeBuiltKeys = new Set<string>();
    const activeHoloPlanets = new Set<PlanetId>();

    if (robots) {
      for (const planetId of PLANET_ORDER) {
        const robot = robots[planetId];
        if (!robot) continue;
        const stationLoc = stationLocations?.[planetId];

        // 1. Built Attractions
        const builtList = robot.builtToys ?? [];
        for (const toyId of builtList) {
          const key = `${planetId}:${toyId}`;
          activeBuiltKeys.add(key);

          let handle = this.builtToys.get(key);
          if (!handle) {
            handle = createRobotToyMesh(toyId, false);
            this.group.add(handle.group);
            this.builtToys.set(key, handle);
          }

          const anchor = getToySurfaceAnchor(planetId, toyId, stationLoc);
          this.placeOnSurface(handle.group, anchor.position, anchor.normal);
          handle.update(elapsedTime, safeDt);
        }

        // 2. Active Mini-Construction Hologram Blueprint
        if (robot.buildingToyId && !builtList.includes(robot.buildingToyId)) {
          activeHoloPlanets.add(planetId);
          const buildingId = robot.buildingToyId;
          let rig = this.holoBuilds.get(planetId);

          if (!rig || rig.toyId !== buildingId) {
            if (rig) {
              this.group.remove(rig.root);
              rig.preview.dispose();
              disposeObjectTree(rig.root);
            }
            const root = new THREE.Group();
            const preview = createRobotToyMesh(buildingId, true);
            root.add(preview.group);

            const ringMat = new THREE.MeshBasicMaterial({
              color: ROBOT_TOYS[buildingId].accentColor,
              transparent: true,
              opacity: 0.72,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            const ring = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.09, 8, 32), ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.22;
            root.add(ring);

            this.group.add(root);
            rig = { planetId, toyId: buildingId, root, preview, ring };
            this.holoBuilds.set(planetId, rig);
          }

          const anchor = getToySurfaceAnchor(planetId, buildingId, stationLoc);
          this.placeOnSurface(rig.root, anchor.position, anchor.normal);

          const dur = Math.max(1, ROBOT_TOYS[buildingId].buildDurationS);
          const frac = THREE.MathUtils.clamp((robot.toyBuildElapsedS ?? 0) / dur, 0, 1);
          const hScale = 0.22 + 0.78 * frac;
          rig.preview.group.scale.set(0.6 + 0.4 * frac, hScale, 0.6 + 0.4 * frac);
          rig.ring.rotation.z = elapsedTime * 1.4;
          rig.ring.position.y = 0.22 + (0.5 + 0.5 * Math.sin(elapsedTime * 2.2)) * 1.6 * frac;
        }
      }
    }

    // Dispose removed built toys
    for (const [key, handle] of this.builtToys.entries()) {
      if (!activeBuiltKeys.has(key)) {
        this.group.remove(handle.group);
        handle.dispose();
        this.builtToys.delete(key);
      }
    }

    // Dispose finished/cleared hologram blueprints
    for (const [planetId, rig] of this.holoBuilds.entries()) {
      if (!activeHoloPlanets.has(planetId)) {
        this.group.remove(rig.root);
        rig.preview.dispose();
        disposeObjectTree(rig.root);
        this.holoBuilds.delete(planetId);
      }
    }

    // Trigger newly fired interactive toy event
    if (lastToyEvent && lastToyEvent.id !== this.lastProcessedEventId) {
      this.lastProcessedEventId = lastToyEvent.id;
      this.triggerToyEffect(lastToyEvent);
    }

    // Update active 3D VFX
    this.updateVfx(safeDt);
  }

  private updateVfx(dt: number): void {
    // 1. Streaking Neon Plasma Laser Bolts
    for (let i = this.laserBolts.length - 1; i >= 0; i--) {
      const bolt = this.laserBolts[i];
      bolt.age += dt;
      bolt.mesh.position.addScaledVector(bolt.vel, dt);

      if (bolt.age >= bolt.maxAge) {
        this.group.remove(bolt.mesh);
        bolt.mesh.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const list = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of list) m.dispose();
          }
        });
        this.laserBolts.splice(i, 1);
      }
    }

    // 2. Bounce Pad Expanding Shockwave Rings + Upward Sparkles
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = THREE.MathUtils.clamp(sw.age / sw.maxAge, 0, 1);
      const fade = 1 - t;

      sw.ring.position.addScaledVector(sw.upDir, dt * 6.5);
      const s = 1.0 + t * 2.4;
      sw.ring.scale.set(s, s, 1);
      sw.ringMat.opacity = fade * 0.9;

      for (const sp of sw.sparks) {
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.scale.setScalar(Math.max(0.05, fade * 1.15));
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      }

      if (sw.age >= sw.maxAge) {
        this.group.remove(sw.ring);
        sw.ring.geometry.dispose();
        sw.ringMat.dispose();
        for (const sp of sw.sparks) {
          this.group.remove(sp.mesh);
          (sp.mesh.material as THREE.MeshBasicMaterial).dispose();
        }
        this.shockwaves.splice(i, 1);
      }
    }

    // 3. Space Party Stage 4-Shell 3D Sky Fireworks
    for (let i = this.fireworkShells.length - 1; i >= 0; i--) {
      const fw = this.fireworkShells[i];
      fw.age += dt;
      if (fw.age < fw.delay) continue;

      const flightT = fw.age - fw.delay;
      const ascentDur = 0.85;

      if (!fw.exploded) {
        if (!fw.launched) {
          fw.launched = true;
          fw.rocketMesh.visible = true;
        }
        const frac = THREE.MathUtils.clamp(flightT / ascentDur, 0, 1);
        const eased = 1 - Math.pow(1 - frac, 2);
        fw.rocketMesh.position.copy(fw.origin).addScaledVector(fw.upDir, eased * fw.targetHeight);

        if (frac >= 1) {
          fw.exploded = true;
          fw.rocketMesh.visible = false;
          fw.burstGroup.visible = true;
          fw.burstGroup.position.copy(fw.origin).addScaledVector(fw.upDir, fw.targetHeight);
        }
      } else {
        fw.burstAge += dt;
        const burstDur = 2.05;
        const fade = THREE.MathUtils.clamp(1 - fw.burstAge / burstDur, 0, 1);

        for (const sp of fw.sparks) {
          // Gently arc under local planetary gravity along -upDir!
          this.tmpDir
            .copy(sp.vel)
            .multiplyScalar(fw.burstAge)
            .addScaledVector(fw.upDir, -2.6 * fw.burstAge * fw.burstAge);
          sp.mesh.position.copy(this.tmpDir);
          sp.mesh.scale.setScalar(Math.max(0.06, fade * 1.35));
          (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
        }

        if (fw.burstAge >= burstDur) {
          this.group.remove(fw.rocketMesh);
          (fw.rocketMesh.material as THREE.MeshBasicMaterial).dispose();
          this.group.remove(fw.burstGroup);
          for (const sp of fw.sparks) {
            (sp.mesh.material as THREE.MeshBasicMaterial).dispose();
          }
          this.fireworkShells.splice(i, 1);
        }
      }
    }
  }

  public dispose(): void {
    for (const handle of this.builtToys.values()) {
      this.group.remove(handle.group);
      handle.dispose();
    }
    this.builtToys.clear();

    for (const rig of this.holoBuilds.values()) {
      this.group.remove(rig.root);
      rig.preview.dispose();
      disposeObjectTree(rig.root);
    }
    this.holoBuilds.clear();

    for (const bolt of this.laserBolts) {
      this.group.remove(bolt.mesh);
      bolt.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const list = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of list) m.dispose();
        }
      });
    }
    this.laserBolts.length = 0;

    for (const sw of this.shockwaves) {
      this.group.remove(sw.ring);
      sw.ring.geometry.dispose();
      sw.ringMat.dispose();
      for (const sp of sw.sparks) {
        this.group.remove(sp.mesh);
        (sp.mesh.material as THREE.MeshBasicMaterial).dispose();
      }
    }
    this.shockwaves.length = 0;

    for (const fw of this.fireworkShells) {
      this.group.remove(fw.rocketMesh);
      (fw.rocketMesh.material as THREE.MeshBasicMaterial).dispose();
      this.group.remove(fw.burstGroup);
      for (const sp of fw.sparks) {
        (sp.mesh.material as THREE.MeshBasicMaterial).dispose();
      }
    }
    this.fireworkShells.length = 0;

    this.sparkGeo.dispose();
    this.fwSparkGeo.dispose();
    this.rocketShellGeo.dispose();
    this.boltOuterGeo.dispose();
    this.boltInnerGeo.dispose();
  }
}
