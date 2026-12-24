import { MathUtils, Vector3 } from 'three';
import { PLANETS } from '../data/planets';
import type {
  ControlInput,
  CrystalNode,
  EvaState,
  PlanetId,
  ResourceId,
  RobotToyId,
  ShipPhysicsState,
  Vec3Tuple,
} from '../types/game';

const EVA_WALK_SPEED = 6.8;
const EVA_SPRINT_SPEED = 10.5;
const EVA_CRYSTAL_COUNT = 7;
const EVA_MINING_RADIUS = 4.2;
const EVA_MINING_TIME_S = 1.0;
const EVA_SHIP_BOARD_RADIUS = 7.0;
const EVA_JETPACK_DRAIN_PER_S = 28.0;
const EVA_JETPACK_REGEN_PER_S = 35.0;
const EVA_MAX_ALTITUDE = 36.0;

function toTuple(v: Vector3): Vec3Tuple {
  return { x: v.x, y: v.y, z: v.z };
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * MathUtils.clamp(alpha, 0, 1);
}

export function buildEvaTangentBasis(up: Vector3): { east: Vector3; north: Vector3 } {
  const ref = Math.abs(up.z) < 0.92 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
  const east = new Vector3().crossVectors(ref, up).normalize();
  const north = new Vector3().crossVectors(up, east).normalize();
  return { east, north };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, index: number): number {
  let x = (seed ^ Math.imul(index + 1, 374761393)) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967295;
}

export function spawnPlanetCrystals(
  planetId: PlanetId,
  anchorPos: Vec3Tuple,
  waveIndex = 0
): CrystalNode[] {
  const planet = PLANETS[planetId];
  if (!planet.resource) {
    return [];
  }

  const center = new Vector3(planet.position.x, planet.position.y, planet.position.z);
  const anchor = new Vector3(anchorPos.x, anchorPos.y, anchorPos.z);
  const up = anchor.clone().sub(center);
  if (up.lengthSq() < 1e-6) {
    up.set(0, 1, 0);
  } else {
    up.normalize();
  }

  const { east, north } = buildEvaTangentBasis(up);
  const seed = hashSeed(
    `${planetId}:${Math.round(anchorPos.x)}:${Math.round(anchorPos.y)}:${Math.round(anchorPos.z)}:w${waveIndex}`
  );

  const nodes: CrystalNode[] = [];
  for (let i = 0; i < EVA_CRYSTAL_COUNT; i++) {
    const rAngle = seededUnit(seed, i * 3);
    const rDist = seededUnit(seed, i * 3 + 1);
    const rAmt = seededUnit(seed, i * 3 + 2);

    const baseSector = (i / EVA_CRYSTAL_COUNT) * Math.PI * 2 + waveIndex * 0.45;
    const angle = baseSector + (rAngle - 0.5) * 0.45;
    const surfaceDist = MathUtils.lerp(15, 46, rDist);
    const arcRad = surfaceDist / planet.radius;

    const tangentDir = east
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(north, Math.sin(angle))
      .normalize();

    const normal = up
      .clone()
      .multiplyScalar(Math.cos(arcRad))
      .addScaledVector(tangentDir, Math.sin(arcRad))
      .normalize();

    const position = center.clone().addScaledVector(normal, planet.radius);
    const amount = rAmt > 0.42 ? 3 : 2;

    nodes.push({
      id: `${planetId}_crystal_${waveIndex}_${i}`,
      planetId,
      position: toTuple(position),
      normal: toTuple(normal),
      resource: planet.resource,
      amount,
      collected: false,
      harvestProgress: 0,
    });
  }

  return nodes;
}

export function createInitialEvaState(
  ship: ShipPhysicsState,
  planetId: PlanetId,
  alreadyFlagged: boolean
): EvaState {
  const planet = PLANETS[planetId];
  const center = new Vector3(planet.position.x, planet.position.y, planet.position.z);
  const shipPos = new Vector3(ship.position.x, ship.position.y, ship.position.z);

  const up = shipPos.clone().sub(center);
  if (up.lengthSq() < 1e-6) {
    up.set(0, 1, 0);
  } else {
    up.normalize();
  }

  const { east } = buildEvaTangentBasis(up);
  const offsetDist = 5.5;
  const arcRad = offsetDist / planet.radius;

  const spawnNormal = up
    .clone()
    .multiplyScalar(Math.cos(arcRad))
    .addScaledVector(east, Math.sin(arcRad))
    .normalize();

  const spawnPos = center.clone().addScaledVector(spawnNormal, planet.radius);
  const distanceToShip = spawnPos.distanceTo(shipPos);

  return {
    active: true,
    planetId,
    position: toTuple(spawnPos),
    velocity: { x: 0, y: 0, z: 0 },
    headingYaw: 0,
    jetpackFuel: 100,
    grounded: true,
    jetpackFiring: false,
    walking: false,
    miningNodeId: null,
    nearbyNodeId: null,
    nearbyToyId: null,
    nearShip: distanceToShip <= EVA_SHIP_BOARD_RADIUS,
    distanceToShip,
    flagPlanted: alreadyFlagged,
    flagPosition: null,
    flagNormal: null,
    activeEmote: null,
    emoteTimer: 0,
    emoteElapsed: 0,
  };
}

export interface StepEvaResult {
  eva: EvaState;
  crystals: CrystalNode[];
  collected: { resource: ResourceId; amount: number } | null;
  events: string[];
  autoBounced: boolean;
}

export function stepEvaPhysics(
  eva: EvaState,
  shipPos: Vec3Tuple,
  crystals: CrystalNode[],
  input: ControlInput,
  interactHold: boolean,
  dt: number,
  jetpackMult = 1,
  builtToys?: { id: RobotToyId; position: Vec3Tuple }[]
): StepEvaResult {
  if (!eva.active || !eva.planetId) {
    return { eva, crystals, collected: null, events: [], autoBounced: false };
  }

  const planet = PLANETS[eva.planetId];
  const center = new Vector3(planet.position.x, planet.position.y, planet.position.z);
  const pos = new Vector3(eva.position.x, eva.position.y, eva.position.z);
  const vel = new Vector3(eva.velocity.x, eva.velocity.y, eva.velocity.z);
  const shipVec = new Vector3(shipPos.x, shipPos.y, shipPos.z);

  const relPos = pos.clone().sub(center);
  const currentRadius = relPos.length();
  const up = currentRadius > 1e-5 ? relPos.clone().divideScalar(currentRadius) : new Vector3(0, 1, 0);
  const { east, north } = buildEvaTangentBasis(up);

  // Decompose velocity into radial and tangent components
  let vRad = vel.dot(up);
  const vTan = vel.clone().addScaledVector(up, -vRad);

  // Camera-relative GTA / Outer-Wilds locomotion on the spherical surface tangent plane
  const camYaw = Number.isFinite(input.evaCameraYaw) ? input.evaCameraYaw : 0;
  const camFwd = east
    .clone()
    .multiplyScalar(Math.sin(camYaw))
    .addScaledVector(north, Math.cos(camYaw))
    .normalize();
  const camRight = new Vector3().crossVectors(camFwd, up).normalize();

  // Tangent movement input (evaMoveX: +right, evaMoveZ: +forward relative to camera)
  let mx = MathUtils.clamp(input.evaMoveX, -1, 1);
  let mz = MathUtils.clamp(input.evaMoveZ, -1, 1);
  const moveLen = Math.hypot(mx, mz);
  if (moveLen > 1) {
    mx /= moveLen;
    mz /= moveLen;
  }

  let headingYaw = eva.headingYaw;
  let grounded = eva.grounded;
  let jetpackFuel = eva.jetpackFuel;
  let jetpackFiring = false;
  const events: string[] = [];

  const moveSpeed = input.evaSprint ? EVA_SPRINT_SPEED : EVA_WALK_SPEED;
  const desiredTanVel = new Vector3();
  if (moveLen > 0.05) {
    desiredTanVel
      .addScaledVector(camFwd, mz * moveSpeed)
      .addScaledVector(camRight, mx * moveSpeed);
    const targetHeading = Math.atan2(desiredTanVel.dot(east), desiredTanVel.dot(north));
    headingYaw = lerpAngle(headingYaw, targetHeading, 12 * dt);
  }

  let activeEmote = eva.activeEmote;
  let emoteTimer = eva.emoteTimer;
  let emoteElapsed = eva.emoteElapsed;

  // Moonwalk emote glides gently backwards when idle on the ground
  if (moveLen <= 0.05 && grounded && activeEmote === 'moonwalk') {
    const facingDir = east
      .clone()
      .multiplyScalar(Math.sin(headingYaw))
      .addScaledVector(north, Math.cos(headingYaw))
      .normalize();
    desiredTanVel.addScaledVector(facingDir, -1.1);
  }

  // Crisp ground traction so walking & low-g lunar hopping feel snappy and never icy
  const tanLerp = grounded ? 16 : moveLen > 0.05 ? 6.5 : 1.5;
  vTan.lerp(desiredTanVel, Math.min(1, tanLerp * dt));

  const walking = grounded && moveLen > 0.1;

  // Local gravity & jetpack vertical propulsion boosted by Mercury Solar Forge (jetpackMult)
  const effectiveJetpackMult = Math.max(1, jetpackMult);
  const g = planet.surfaceGravity;
  const aJetpack = (1.65 * g + 2.8) * Math.min(1.5, 1 + (effectiveJetpackMult - 1) * 0.6);

  if (input.evaJumpHold && jetpackFuel > 0.5) {
    if (grounded) {
      // Crisp hop impulse on takeoff so low-g and high-g worlds both feel snappy
      vRad = Math.max(vRad, Math.sqrt(2 * g * 1.1) + 2.0);
      grounded = false;
      events.push('EVA_JUMP');
    }
    vRad += (aJetpack - g) * dt;
    jetpackFuel = Math.max(
      0,
      jetpackFuel - (EVA_JETPACK_DRAIN_PER_S / effectiveJetpackMult) * dt
    );
    jetpackFiring = true;
  } else {
    if (!grounded) {
      vRad -= g * dt;
    } else {
      vRad = Math.max(0, vRad);
      jetpackFuel = Math.min(
        100,
        jetpackFuel + EVA_JETPACK_REGEN_PER_S * effectiveJetpackMult * dt
      );
    }
  }

  // Tick active emote and cancel promptly on jetpack or non-moonwalk walking
  if (activeEmote !== null) {
    if (jetpackFiring || (activeEmote !== 'moonwalk' && moveLen > 0.25)) {
      activeEmote = null;
      emoteTimer = 0;
      emoteElapsed = 0;
    } else {
      emoteElapsed += dt;
      emoteTimer = Math.max(0, emoteTimer - dt);
      if (emoteTimer <= 0) {
        activeEmote = null;
        emoteTimer = 0;
        emoteElapsed = 0;
      }
    }
  }

  // Soft vertical velocity cap (generous enough for Cosmic Bounce Pad +16 m/s jumps!)
  vRad = MathUtils.clamp(vRad, -24, 20.0);

  const nextVel = vTan.clone().addScaledVector(up, vRad);
  const nextPos = pos.clone().addScaledVector(nextVel, dt);

  // Spherical surface constraint & altitude ceiling
  const nextRel = nextPos.clone().sub(center);
  const nextR = nextRel.length();
  const nextUp = nextR > 1e-5 ? nextRel.clone().divideScalar(nextR) : up;

  if (nextR <= planet.radius) {
    nextPos.copy(center).addScaledVector(nextUp, planet.radius);
    const radialVelAfter = nextVel.dot(nextUp);
    if (radialVelAfter < 0) {
      nextVel.addScaledVector(nextUp, -radialVelAfter);
    }
    grounded = true;
  } else if (nextR >= planet.radius + EVA_MAX_ALTITUDE) {
    nextPos.copy(center).addScaledVector(nextUp, planet.radius + EVA_MAX_ALTITUDE);
    const radialVelAfter = nextVel.dot(nextUp);
    if (radialVelAfter > 0) {
      nextVel.addScaledVector(nextUp, -radialVelAfter);
    }
    grounded = false;
  } else if (nextR > planet.radius + 0.08) {
    grounded = false;
  }

  // Find nearest uncollected crystal within mining radius
  let nearbyNodeId: string | null = null;
  let nearestDist = EVA_MINING_RADIUS;
  for (const node of crystals) {
    if (node.collected) continue;
    const dx = node.position.x - nextPos.x;
    const dy = node.position.y - nextPos.y;
    const dz = node.position.z - nextPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= nearestDist) {
      nearestDist = dist;
      nearbyNodeId = node.id;
    }
  }

  let miningNodeId: string | null = null;
  let collected: { resource: ResourceId; amount: number } | null = null;
  let crystalsChanged = false;

  const updatedCrystals = crystals.map((node) => {
    if (node.collected) return node;

    if (interactHold && node.id === nearbyNodeId) {
      miningNodeId = node.id;
      const nextProgress = Math.min(1, node.harvestProgress + dt / EVA_MINING_TIME_S);
      crystalsChanged = true;
      if (nextProgress >= 1) {
        collected = { resource: node.resource, amount: node.amount };
        events.push('CRYSTAL_COLLECTED');
        return { ...node, harvestProgress: 1, collected: true };
      }
      return { ...node, harvestProgress: nextProgress };
    }

    if (node.harvestProgress > 0) {
      crystalsChanged = true;
      return { ...node, harvestProgress: Math.max(0, node.harvestProgress - dt * 0.8) };
    }
    return node;
  });

  if (collected) {
    miningNodeId = null;
    nearbyNodeId = null;
  }

  const distanceToShip = nextPos.distanceTo(shipVec);
  const nearShip = distanceToShip <= EVA_SHIP_BOARD_RADIUS;

  // Detect nearest built robot toy within 6.8 m and auto-launch on Cosmic Bounce Pad (< 2.6 m)
  let nearbyToyId: RobotToyId | null = null;
  let nearestToyDist = 6.8;
  let autoBounced = false;

  if (builtToys && builtToys.length > 0) {
    for (const toy of builtToys) {
      const dx = toy.position.x - nextPos.x;
      const dy = toy.position.y - nextPos.y;
      const dz = toy.position.z - nextPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= nearestToyDist) {
        nearestToyDist = dist;
        nearbyToyId = toy.id;
      }
      if (toy.id === 'bounce_pad' && dist < 2.6 && grounded) {
        const radNow = nextVel.dot(nextUp);
        nextVel.addScaledVector(nextUp, Math.max(0, 14.5 - radNow));
        nextPos.addScaledVector(nextUp, 0.25);
        grounded = false;
        autoBounced = true;
        events.push('BOUNCE_PAD');
      }
    }
  }

  const nextEva: EvaState = {
    ...eva,
    position: toTuple(nextPos),
    velocity: toTuple(nextVel),
    headingYaw,
    jetpackFuel,
    grounded,
    jetpackFiring,
    walking,
    miningNodeId,
    nearbyNodeId,
    nearbyToyId,
    nearShip,
    distanceToShip,
    activeEmote,
    emoteTimer,
    emoteElapsed,
  };

  return {
    eva: nextEva,
    crystals: crystalsChanged ? updatedCrystals : crystals,
    collected,
    events,
    autoBounced,
  };
}
