import { MathUtils, Quaternion, Vector3 } from 'three';
import { DIFFICULTIES } from '../data/difficulty';
import { PLANET_ORDER, PLANETS, SUN_CONFIG } from '../data/planets';
import type { AggregatedStationPerks } from '../data/stations';
import { getShipSpecs } from '../data/upgrades';
import type {
  ControlInput,
  DetachedPart,
  DifficultyId,
  FailureReport,
  FlightPhase,
  PlanetConfig,
  PlanetId,
  RadarTelemetry,
  ShipPhysicsState,
  StationLocation,
  UpgradeLevels,
  Vec3Tuple,
} from '../types/game';
import { computeRadarTelemetry } from './radar';

export const FIXED_DT = 1 / 60;
export const SHIP_HALF_HEIGHT = 4.2;

const CORE_DRY_MASS = 10.0;
const BOOSTER_DRY_MASS = 12.0;
export const BOOSTER_FUEL_MAX = 24.0;
const BOOSTER_BURN_RATE = 0.55; // t/s -> ~43.6 s calm, unhurried liftoff burn
export const BOOSTER_THRUST = 540.0; // kN (smoothly governed by ascent speed cap)
const FAIRING_MASS = 2.5;
const DETACHED_PART_TTL = 25.0;

const LOCAL_UP = new Vector3(0, 1, 0);
const LOCAL_RIGHT = new Vector3(1, 0, 0);

export type PhysicsEventType =
  | 'IGNITION'
  | 'BOOSTER_BURNOUT'
  | 'BOOSTER_SEP'
  | 'FAIRING_SEP'
  | 'FAIRING_EARLY_WARN'
  | 'CHUTE_BLOCKED_FAIRING'
  | 'CHUTE_VACUUM'
  | 'CHUTE_OPEN'
  | 'CHUTE_SHRED'
  | 'LEGS_TOGGLE'
  | 'HEAT_WARN'
  | 'FUEL_EMPTY'
  | 'TOUCHDOWN_SAFE'
  | 'TOUCHDOWN_BOUNCE'
  | 'CHECKPOINT_SAVED'
  | 'CRASH';

export interface PhysicsEvent {
  type: PhysicsEventType;
  message?: string;
}

export interface StepPhysicsResult {
  ship: ShipPhysicsState;
  radar: RadarTelemetry;
  events: PhysicsEvent[];
  failure: FailureReport | null;
  touchdownPlanet: PlanetId | null;
}

function toTuple(v: Vector3): Vec3Tuple {
  return { x: v.x, y: v.y, z: v.z };
}

function fromTuple(t: Vec3Tuple): Vector3 {
  return new Vector3(t.x, t.y, t.z);
}

function hermiteFade(r: number, r0: number, r1: number): number {
  if (r <= r0) return 1;
  if (r >= r1) return 0;
  const t = (r - r0) / Math.max(1e-5, r1 - r0);
  return 1 - t * t * (3 - 2 * t);
}

export function computeShipMass(ship: {
  coreFuel: number;
  boosterFuel: number;
  boostersAttached: boolean;
  fairingAttached: boolean;
}): number {
  return (
    CORE_DRY_MASS +
    Math.max(0, ship.coreFuel) +
    (ship.boostersAttached ? BOOSTER_DRY_MASS + Math.max(0, ship.boosterFuel) : 0) +
    (ship.fairingAttached ? FAIRING_MASS : 0)
  );
}

export function computeAtmoDensity(planet: PlanetConfig, altitude: number): number {
  if (planet.atmoHeight <= 0 || planet.surfaceDensity <= 0 || planet.scaleHeight <= 0) {
    return 0;
  }
  const h = Math.max(0, altitude);
  if (h >= planet.atmoHeight) return 0;
  const ratio = h / planet.atmoHeight;
  return planet.surfaceDensity * Math.exp(-h / planet.scaleHeight) * (1 - ratio * ratio);
}

function findDominantPlanet(pos: Vector3): { planet: PlanetConfig; dist: number; rel: Vector3 } | null {
  let best: { planet: PlanetConfig; dist: number; rel: Vector3; norm: number } | null = null;
  for (const id of PLANET_ORDER) {
    const p = PLANETS[id];
    const rel = new Vector3(
      pos.x - p.position.x,
      pos.y - p.position.y,
      pos.z - p.position.z
    );
    const dist = rel.length();
    if (dist <= p.soiRadius) {
      const norm = dist / p.soiRadius;
      if (!best || norm < best.norm) {
        best = { planet: p, dist, rel, norm };
      }
    }
  }
  return best ? { planet: best.planet, dist: best.dist, rel: best.rel } : null;
}

function computeGravityAccel(pos: Vector3): {
  accel: Vector3;
  dominant: { planet: PlanetConfig; dist: number; rel: Vector3 } | null;
  sunDist: number;
} {
  const accel = new Vector3();
  const dominant = findDominantPlanet(pos);

  if (dominant) {
    const { planet, dist, rel } = dominant;
    const fade = hermiteFade(dist, 0.85 * planet.soiRadius, planet.soiRadius);
    const rEff = Math.max(dist, planet.radius);
    const gMag = (planet.mu / (rEff * rEff)) * fade;
    if (dist > 1e-5) {
      accel.addScaledVector(rel, -gMag / dist);
    }
  }

  // Sun danger zone gravity (r_sun < dangerRadius)
  const sunDist = pos.length();
  if (sunDist < SUN_CONFIG.dangerRadius && sunDist > 1e-5) {
    const sunFade = hermiteFade(sunDist, SUN_CONFIG.dangerRadius * 0.78, SUN_CONFIG.dangerRadius);
    const rEff = Math.max(sunDist, SUN_CONFIG.radius);
    const gSun = (SUN_CONFIG.mu / (rEff * rEff)) * sunFade;
    accel.addScaledVector(pos, -gSun / sunDist);
  }

  return { accel, dominant, sunDist };
}

function computeWindVelocity(
  planet: PlanetConfig,
  rho: number,
  up: Vector3,
  windMult: number,
  elapsedTime: number
): Vector3 {
  if (rho <= 0 || planet.surfaceDensity <= 0 || windMult <= 0) {
    return new Vector3();
  }

  const base = fromTuple(planet.windBase);
  const gustScalar =
    planet.windGust *
    (0.6 * Math.sin(0.35 * elapsedTime) + 0.4 * Math.sin(0.91 * elapsedTime + 1.7));

  const baseDir = base.lengthSq() > 1e-4 ? base.clone().normalize() : new Vector3(1, 0, 0);
  const crossDir = new Vector3(-baseDir.z, 0, baseDir.x).normalize();

  const rawWind = base
    .clone()
    .addScaledVector(baseDir, gustScalar)
    .addScaledVector(crossDir, planet.windGust * 0.35 * Math.sin(0.57 * elapsedTime + 0.8));

  rawWind.multiplyScalar(windMult * (rho / planet.surfaceDensity));

  // Project onto local horizontal tangent plane
  rawWind.addScaledVector(up, -rawWind.dot(up));
  return rawWind;
}

function alignQuaternionUpright(qCurrent: Quaternion, targetUp: Vector3): Quaternion {
  const currentNose = LOCAL_UP.clone().applyQuaternion(qCurrent).normalize();
  const delta = new Quaternion().setFromUnitVectors(currentNose, targetUp);
  return delta.multiply(qCurrent).normalize();
}

export function createInitialShipState(
  originPlanet: PlanetId,
  upgrades: UpgradeLevels,
  lockedTarget: PlanetId | null,
  stationPerks?: AggregatedStationPerks,
  stationLocation?: StationLocation
): ShipPhysicsState {
  const planet = PLANETS[originPlanet];
  const specs = getShipSpecs(upgrades);

  const maxCoreFuel = specs.fuel.mass * (stationPerks?.fuelMult ?? 1);
  const coreFuel = maxCoreFuel;
  const maxTemperature = specs.heatShield.tMax + (stationPerks?.heatLimitBonusK ?? 0);
  const totalMass = computeShipMass({
    coreFuel,
    boosterFuel: BOOSTER_FUEL_MAX,
    boostersAttached: true,
    fairingAttached: true,
  });

  let spawnPos: Vec3Tuple = {
    x: planet.position.x,
    y: planet.position.y + planet.radius + SHIP_HALF_HEIGHT,
    z: planet.position.z,
  };
  let spawnQuat: [number, number, number, number] = [0, 0, 0, 1];

  if (stationLocation) {
    const up = new Vector3(
      stationLocation.normal.x,
      stationLocation.normal.y,
      stationLocation.normal.z
    );
    if (up.lengthSq() < 1e-6) {
      up.set(0, 1, 0);
    } else {
      up.normalize();
    }
    const q = new Quaternion();
    if (up.y < -0.9999) {
      q.setFromAxisAngle(LOCAL_RIGHT, Math.PI);
    } else {
      q.setFromUnitVectors(LOCAL_UP, up);
    }
    spawnQuat = [q.x, q.y, q.z, q.w];
    // Stand flush on top of the built station's circular launchpad deck
    const padDeckOffset = SHIP_HALF_HEIGHT + 0.55;
    spawnPos = {
      x: stationLocation.position.x + up.x * padDeckOffset,
      y: stationLocation.position.y + up.y * padDeckOffset,
      z: stationLocation.position.z + up.z * padDeckOffset,
    };
  }

  return {
    position: spawnPos,
    velocity: { x: 0, y: 0, z: 0 },
    quaternion: spawnQuat,
    angularVelocity: { x: 0, y: 0, z: 0 },
    coreFuel,
    maxCoreFuel,
    boosterFuel: BOOSTER_FUEL_MAX,
    boostersAttached: true,
    boostersIgnited: false,
    fairingAttached: true,
    chuteState: 'STOWED',
    chuteInflate: 0,
    legsDeployed: true,
    throttle: 0,
    brakingActive: false,
    retroThrustersActive: false,
    temperature: planet.ambientTemp,
    maxTemperature,
    dynamicPressure: 0,
    maxSafeQ: specs.landing.qMax,
    altitude: 0,
    verticalSpeed: 0,
    horizontalSpeed: 0,
    tiltDeg: 0,
    speed: 0,
    totalMass,
    currentWindSpeed: 0,
    phase: 'PRELAUNCH',
    dominantPlanet: originPlanet,
    landedPlanet: originPlanet,
    lockedTarget,
    launchOrigin: originPlanet,
    detachedParts: [],
  };
}

export function stepDetachedParts(parts: DetachedPart[], dt: number): DetachedPart[] {
  if (parts.length === 0) return parts;

  const nextParts: DetachedPart[] = [];
  for (const part of parts) {
    const age = part.age + dt;
    if (age >= DETACHED_PART_TTL) continue;

    const pos = fromTuple(part.position);
    const vel = fromTuple(part.velocity);
    const omega = fromTuple(part.angularVelocity);
    const q = new Quaternion(
      part.quaternion[0],
      part.quaternion[1],
      part.quaternion[2],
      part.quaternion[3]
    ).normalize();

    const { accel, dominant } = computeGravityAccel(pos);
    vel.addScaledVector(accel, dt);
    pos.addScaledVector(vel, dt);

    // Stop detached parts from sinking through planet surface
    if (dominant) {
      const rel = pos.clone().sub(fromTuple(dominant.planet.position));
      const r = rel.length();
      if (r < dominant.planet.radius + 0.8 && r > 1e-5) {
        const up = rel.divideScalar(r);
        pos.copy(fromTuple(dominant.planet.position)).addScaledVector(up, dominant.planet.radius + 0.8);
        vel.multiplyScalar(0.35);
        omega.multiplyScalar(0.5);
      }
    }

    const wMag = omega.length();
    if (wMag > 1e-5) {
      const dq = new Quaternion().setFromAxisAngle(omega.clone().divideScalar(wMag), wMag * dt);
      q.multiply(dq).normalize();
    }

    nextParts.push({
      ...part,
      position: toTuple(pos),
      velocity: toTuple(vel),
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: toTuple(omega),
      age,
    });
  }

  return nextParts;
}

export function triggerBoosterSeparation(
  ship: ShipPhysicsState
): { ship: ShipPhysicsState; event: PhysicsEvent | null } {
  if (!ship.boostersAttached) {
    return { ship, event: null };
  }

  const pos = fromTuple(ship.position);
  const vel = fromTuple(ship.velocity);
  const q = new Quaternion(
    ship.quaternion[0],
    ship.quaternion[1],
    ship.quaternion[2],
    ship.quaternion[3]
  ).normalize();

  const rightWorld = LOCAL_RIGHT.clone().applyQuaternion(q).normalize();
  const noseWorld = LOCAL_UP.clone().applyQuaternion(q).normalize();
  const ts = Date.now();

  const leftPos = pos.clone().addScaledVector(rightWorld, -1.8);
  const rightPos = pos.clone().addScaledVector(rightWorld, 1.8);
  const leftVel = vel
    .clone()
    .addScaledVector(rightWorld, -4.0)
    .addScaledVector(noseWorld, -1.2);
  const rightVel = vel
    .clone()
    .addScaledVector(rightWorld, 4.0)
    .addScaledVector(noseWorld, -1.2);

  const newParts: DetachedPart[] = [
    ...ship.detachedParts,
    {
      id: `booster_left_${ts}`,
      kind: 'booster_left',
      position: toTuple(leftPos),
      velocity: toTuple(leftVel),
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: { x: 0.35, y: 0.2, z: 0.85 },
      age: 0,
    },
    {
      id: `booster_right_${ts}`,
      kind: 'booster_right',
      position: toTuple(rightPos),
      velocity: toTuple(rightVel),
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: { x: -0.35, y: -0.2, z: -0.85 },
      age: 0,
    },
  ];

  const nextShip: ShipPhysicsState = {
    ...ship,
    boostersAttached: false,
    boostersIgnited: false,
    boosterFuel: 0,
    detachedParts: newParts,
  };
  nextShip.totalMass = computeShipMass(nextShip);

  return {
    ship: nextShip,
    event: {
      type: 'BOOSTER_SEP',
      message: 'Side boosters dropped (-12 t lighter!)',
    },
  };
}

export function triggerFairingSeparation(
  ship: ShipPhysicsState
): { ship: ShipPhysicsState; event: PhysicsEvent | null } {
  if (!ship.fairingAttached) {
    return { ship, event: null };
  }

  const pos = fromTuple(ship.position);
  const vel = fromTuple(ship.velocity);
  const q = new Quaternion(
    ship.quaternion[0],
    ship.quaternion[1],
    ship.quaternion[2],
    ship.quaternion[3]
  ).normalize();

  const rightWorld = LOCAL_RIGHT.clone().applyQuaternion(q).normalize();
  const noseWorld = LOCAL_UP.clone().applyQuaternion(q).normalize();
  const ts = Date.now();

  const basePos = pos.clone().addScaledVector(noseWorld, 3.4);
  const leftPos = basePos.clone().addScaledVector(rightWorld, -0.85);
  const rightPos = basePos.clone().addScaledVector(rightWorld, 0.85);

  const leftVel = vel
    .clone()
    .addScaledVector(rightWorld, -3.2)
    .addScaledVector(noseWorld, 1.5);
  const rightVel = vel
    .clone()
    .addScaledVector(rightWorld, 3.2)
    .addScaledVector(noseWorld, 1.5);

  const newParts: DetachedPart[] = [
    ...ship.detachedParts,
    {
      id: `fairing_left_${ts}`,
      kind: 'fairing_left',
      position: toTuple(leftPos),
      velocity: toTuple(leftVel),
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: { x: 0.4, y: 0.3, z: 1.2 },
      age: 0,
    },
    {
      id: `fairing_right_${ts}`,
      kind: 'fairing_right',
      position: toTuple(rightPos),
      velocity: toTuple(rightVel),
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: { x: -0.4, y: -0.3, z: -1.2 },
      age: 0,
    },
  ];

  const nextShip: ShipPhysicsState = {
    ...ship,
    fairingAttached: false,
    detachedParts: newParts,
  };
  nextShip.totalMass = computeShipMass(nextShip);

  const planet = ship.dominantPlanet ? PLANETS[ship.dominantPlanet] : null;
  const earlyInAtmo =
    planet !== null &&
    planet.atmoHeight > 0 &&
    ship.altitude < 0.6 * planet.atmoHeight &&
    ship.speed > 40;

  return {
    ship: nextShip,
    event: earlyInAtmo
      ? {
          type: 'FAIRING_EARLY_WARN',
          message: 'NOSE CONE DROPPED TOO EARLY — HIGH AIR DRAG & SHIP HEAT',
        }
      : {
          type: 'FAIRING_SEP',
          message: 'Nose cone dropped — Parachute bay ready',
        },
  };
}

export function triggerParachute(
  ship: ShipPhysicsState,
  upgrades: UpgradeLevels,
  difficulty: DifficultyId
): { ship: ShipPhysicsState; event: PhysicsEvent | null } {
  if (
    ship.chuteState === 'OPEN' ||
    ship.chuteState === 'DEPLOYING' ||
    ship.chuteState === 'DESTROYED'
  ) {
    return { ship, event: null };
  }

  if (ship.fairingAttached) {
    return {
      ship,
      event: {
        type: 'CHUTE_BLOCKED_FAIRING',
        message: 'NOSE CONE BLOCKING PARACHUTE — DROP NOSE CONE FIRST [F]',
      },
    };
  }

  const planet = ship.dominantPlanet ? PLANETS[ship.dominantPlanet] : null;
  if (!planet || planet.surfaceDensity <= 0) {
    return {
      ship,
      event: {
        type: 'CHUTE_VACUUM',
        message: 'NO AIR ON THIS WORLD — PARACHUTE CANNOT WORK! USE LANDING ENGINES',
      },
    };
  }

  const specs = getShipSpecs(upgrades);
  const diff = DIFFICULTIES[difficulty];
  const effectiveMaxQ = difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;

  if (ship.dynamicPressure > effectiveMaxQ && !diff.autoSafeChute) {
    return {
      ship: {
        ...ship,
        chuteState: 'DESTROYED',
        chuteInflate: 0,
      },
      event: {
        type: 'CHUTE_SHRED',
        message: 'PARACHUTE RIPPED — MOVING TOO FAST! USE LANDING ENGINES',
      },
    };
  }

  const armedWait = diff.autoSafeChute && ship.dynamicPressure > effectiveMaxQ;
  return {
    ship: {
      ...ship,
      chuteState: 'DEPLOYING',
      chuteInflate: 0,
    },
    event: {
      type: 'CHUTE_OPEN',
      message: armedWait
        ? 'Parachute armed — waiting to slow down to safe speed'
        : 'Parachute opened — slowing descent',
    },
  };
}

export function toggleLandingLegs(
  ship: ShipPhysicsState
): { ship: ShipPhysicsState; event: PhysicsEvent | null } {
  if (ship.landedPlanet !== null) {
    return { ship, event: null };
  }
  const legsDeployed = !ship.legsDeployed;
  return {
    ship: {
      ...ship,
      legsDeployed,
    },
    event: {
      type: 'LEGS_TOGGLE',
      message: legsDeployed ? 'Landing legs deployed' : 'Landing legs retracted',
    },
  };
}

function updateFlightPhase(
  current: FlightPhase,
  ship: ShipPhysicsState,
  radar: RadarTelemetry,
  dominant: PlanetConfig | null
): FlightPhase {
  if (current === 'FAILURE' || current === 'EVA_SURFACE' || ship.landedPlanet !== null) {
    return current;
  }

  const origin = PLANETS[ship.launchOrigin];
  const originExitAlt = origin.atmoHeight > 0 ? origin.atmoHeight : 40;

  // Entering target proximity / final descent takes priority
  if (dominant && dominant.id !== ship.launchOrigin) {
    if (dominant.surfaceDensity === 0 && ship.altitude < 160) {
      return 'LANDING_ROCKETS';
    }
    if (dominant.surfaceDensity > 0 && ship.altitude < 90) {
      return 'LANDING_ROCKETS';
    }
    if (
      ship.chuteState === 'DEPLOYING' ||
      ship.chuteState === 'OPEN' ||
      (dominant.surfaceDensity > 0 &&
        ship.altitude < 0.78 * dominant.atmoHeight &&
        ship.speed < 95)
    ) {
      return 'PARACHUTE_DEPLOY';
    }
    return 'RETRO_BRAKING';
  }

  // Returning to launch origin planet during descent
  if (
    dominant &&
    dominant.id === ship.launchOrigin &&
    (current === 'RADAR_CRUISE' ||
      current === 'RETRO_BRAKING' ||
      current === 'PARACHUTE_DEPLOY' ||
      current === 'LANDING_ROCKETS')
  ) {
    if (dominant.surfaceDensity === 0 && ship.altitude < 160) return 'LANDING_ROCKETS';
    if (dominant.surfaceDensity > 0 && ship.altitude < 90) return 'LANDING_ROCKETS';
    if (
      ship.chuteState === 'DEPLOYING' ||
      ship.chuteState === 'OPEN' ||
      (dominant.surfaceDensity > 0 &&
        ship.altitude < 0.78 * dominant.atmoHeight &&
        ship.verticalSpeed < -2)
    ) {
      return 'PARACHUTE_DEPLOY';
    }
    if (ship.verticalSpeed < -2) return 'RETRO_BRAKING';
  }

  // Ascent & deep-space cruise transitions
  if (current === 'LAUNCH') {
    if (ship.altitude >= 28) return 'GRAVITY_TURN';
    return 'LAUNCH';
  }

  if (current === 'GRAVITY_TURN') {
    if (ship.boostersAttached && ship.boosterFuel <= 0) return 'BOOSTER_SEP';
    if (!ship.boostersAttached && ship.fairingAttached && ship.altitude > originExitAlt) {
      return 'FAIRING_SEP';
    }
    if (!dominant) return 'RADAR_CRUISE';
    return 'GRAVITY_TURN';
  }

  if (current === 'BOOSTER_SEP') {
    if (ship.altitude > originExitAlt && ship.fairingAttached) return 'FAIRING_SEP';
    if (!dominant) return 'RADAR_CRUISE';
    if (!ship.boostersAttached && !ship.fairingAttached && !dominant) return 'RADAR_CRUISE';
    return 'BOOSTER_SEP';
  }

  if (current === 'FAIRING_SEP') {
    if (!dominant) return 'RADAR_CRUISE';
    return 'FAIRING_SEP';
  }

  if (current === 'RADAR_CRUISE') {
    if (
      radar.targetId !== null &&
      (radar.zone === 'PREPARE' || radar.zone === 'BRAKE_NOW' || radar.zone === 'OVERSHOOT')
    ) {
      return 'RETRO_BRAKING';
    }
    return 'RADAR_CRUISE';
  }

  if (current === 'RETRO_BRAKING') {
    if (!dominant && radar.zone === 'CRUISE') {
      return 'RADAR_CRUISE';
    }
    return 'RETRO_BRAKING';
  }

  return current;
}

export function stepShipPhysics(
  ship: ShipPhysicsState,
  input: ControlInput,
  upgrades: UpgradeLevels,
  difficulty: DifficultyId,
  elapsedTime: number,
  dt: number,
  stationPerks?: AggregatedStationPerks
): StepPhysicsResult {
  const specs = getShipSpecs(upgrades);
  const diff = DIFFICULTIES[difficulty];
  const effectiveMaxQ = difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;
  const perkFuelMult = stationPerks?.fuelMult ?? 1;
  const perkThrustMult = stationPerks?.thrustMult ?? 1;
  const perkHeatBonusK = stationPerks?.heatLimitBonusK ?? 0;
  const perkCoolingMult = stationPerks?.coolingMult ?? 1;
  const maxCoreFuel = specs.fuel.mass * perkFuelMult;
  const effectiveTMax = specs.heatShield.tMax + perkHeatBonusK;
  const effectiveFMain = specs.engines.thrust * perkThrustMult;
  const events: PhysicsEvent[] = [];

  // Detached parts always keep tumbling cleanly
  const detachedParts = stepDetachedParts(ship.detachedParts, dt);

  if (ship.phase === 'FAILURE' || ship.phase === 'EVA_SURFACE') {
    const frozenShip: ShipPhysicsState = {
      ...ship,
      maxCoreFuel,
      maxTemperature: effectiveTMax,
      maxSafeQ: effectiveMaxQ,
      detachedParts,
    };
    const radar = computeRadarTelemetry(
      frozenShip,
      upgrades,
      difficulty,
      frozenShip.lockedTarget,
      stationPerks
    );
    return { ship: frozenShip, radar, events, failure: null, touchdownPlanet: null };
  }

  // Update throttle from inputs (smooth, deliberate response)
  let throttle = ship.throttle;
  if (input.throttleOverride !== null) {
    throttle = MathUtils.clamp(input.throttleOverride, 0, 1);
  } else {
    if (input.throttleUp) throttle = Math.min(1, throttle + 0.62 * dt);
    if (input.throttleDown) throttle = Math.max(0, throttle - 0.72 * dt);
  }

  // Handle PRELAUNCH parked state on pad/surface
  let phase: FlightPhase = ship.phase;
  let landedPlanet: PlanetId | null = ship.landedPlanet;
  let launchOrigin: PlanetId = ship.launchOrigin;
  let boostersIgnited = ship.boostersIgnited;
  let chuteState = ship.chuteState;
  let chuteInflate = ship.chuteInflate;

  if (phase === 'PRELAUNCH') {
    const padPlanet = landedPlanet ? PLANETS[landedPlanet] : PLANETS[ship.launchOrigin];
    const boostersReady = ship.boostersAttached && ship.boosterFuel > 0;
    const currentMass = computeShipMass(ship);
    const mainThrustAvailable = ship.coreFuel > 0 ? throttle * effectiveFMain : 0;
    const potentialThrust = mainThrustAvailable + (boostersReady ? BOOSTER_THRUST : 0);
    const padWeight = currentMass * padPlanet.surfaceGravity;
    const hasPropellant = ship.coreFuel > 0 || boostersReady;
    const canLiftOff = throttle > 0.05 && hasPropellant && potentialThrust >= padWeight * 0.98;

    if (canLiftOff) {
      phase = 'LAUNCH';
      launchOrigin = landedPlanet ?? ship.launchOrigin;
      landedPlanet = null;
      if (boostersReady) {
        boostersIgnited = true;
      }
      if (chuteState === 'OPEN' || chuteState === 'DEPLOYING') {
        chuteState = 'STOWED';
        chuteInflate = 0;
      }
      events.push({ type: 'IGNITION', message: 'Main engine ignition — liftoff!' });
    } else {
      // Gently equilibrate hull temperature to local ambient while parked
      const nextTemp = MathUtils.lerp(ship.temperature, padPlanet.ambientTemp, Math.min(1, dt * 1.5));
      const parkedShip: ShipPhysicsState = {
        ...ship,
        throttle,
        maxCoreFuel,
        temperature: nextTemp,
        maxTemperature: effectiveTMax,
        maxSafeQ: effectiveMaxQ,
        dynamicPressure: 0,
        brakingActive: false,
        retroThrustersActive: false,
        currentWindSpeed: 0,
        detachedParts,
        totalMass: currentMass,
      };
      const radar = computeRadarTelemetry(
        parkedShip,
        upgrades,
        difficulty,
        parkedShip.lockedTarget,
        stationPerks
      );
      return { ship: parkedShip, radar, events, failure: null, touchdownPlanet: null };
    }
  }

  // Active flight simulation
  const pos = fromTuple(ship.position);
  const vel = fromTuple(ship.velocity);
  const omega = fromTuple(ship.angularVelocity); // Ship-local angular velocity (rad/s)
  const q = new Quaternion(
    ship.quaternion[0],
    ship.quaternion[1],
    ship.quaternion[2],
    ship.quaternion[3]
  ).normalize();

  const { accel: gravAccel, dominant, sunDist } = computeGravityAccel(pos);
  const domPlanet = dominant ? dominant.planet : null;

  // Instantaneous sun impact safeguard
  if (sunDist <= SUN_CONFIG.radius + 25) {
    const meltShip: ShipPhysicsState = {
      ...ship,
      temperature: effectiveTMax,
      maxTemperature: effectiveTMax,
      phase: 'FAILURE',
      throttle: 0,
      velocity: { x: 0, y: 0, z: 0 },
      detachedParts,
    };
    const radar = computeRadarTelemetry(
      meltShip,
      upgrades,
      difficulty,
      meltShip.lockedTarget,
      stationPerks
    );
    events.push({ type: 'CRASH', message: 'SOLAR CORONA VAPORIZATION' });
    return {
      ship: meltShip,
      radar,
      events,
      failure: {
        reason: 'SUN_MELT',
        title: 'VAPORIZED BY SOLAR CORONA',
        detail: 'Spacecraft entered the solar corona and suffered catastrophic thermal disintegration.',
        tip: 'Keep clear of the Sun (r > 2,600 u) or stage from Venus Outpost for Mercury transfers.',
        temperature: effectiveTMax,
        canRetryCheckpoint: diff.checkpointEnabled,
      },
      touchdownPlanet: null,
    };
  }

  // Local planet frame kinematics
  let up = new Vector3(0, 1, 0);
  let altitude = 99999;
  let verticalSpeed = 0;
  let horizontalSpeed = 0;
  let tiltDeg = 0;
  let rho = 0;
  let currentWindSpeed = 0;
  const windVel = new Vector3();

  if (dominant && domPlanet) {
    up = dominant.dist > 1e-5 ? dominant.rel.clone().divideScalar(dominant.dist) : new Vector3(0, 1, 0);
    altitude = Math.max(0, dominant.dist - domPlanet.radius - SHIP_HALF_HEIGHT);
    verticalSpeed = vel.dot(up);
    horizontalSpeed = vel.clone().addScaledVector(up, -verticalSpeed).length();

    const noseNow = LOCAL_UP.clone().applyQuaternion(q).normalize();
    tiltDeg = MathUtils.radToDeg(Math.acos(MathUtils.clamp(noseNow.dot(up), -1, 1)));

    rho = computeAtmoDensity(domPlanet, altitude);
    windVel.copy(computeWindVelocity(domPlanet, rho, up, diff.windMult, elapsedTime));
    currentWindSpeed = windVel.length();
  }

  // Auto-deploy legs on Easy/Normal when descending below 70 u
  let legsDeployed = ship.legsDeployed;
  if (
    diff.autoDeployLegs &&
    !legsDeployed &&
    domPlanet !== null &&
    altitude < 70 &&
    verticalSpeed < 0
  ) {
    legsDeployed = true;
    events.push({ type: 'LEGS_TOGGLE', message: 'Landing legs auto-deployed' });
  }

  // Compute aerodynamic relative velocity and dynamic pressure
  const vRel = vel.clone().sub(windVel);
  const vRelMag = vRel.length();
  const dynamicPressure = 0.5 * rho * vRelMag * vRelMag;

  // Parachute inflation / over-pressure check
  if (chuteState === 'DEPLOYING' || chuteState === 'OPEN') {
    if (rho > 0) {
      if (dynamicPressure > effectiveMaxQ) {
        if (diff.autoSafeChute) {
          // Easy mode safeguard: hold canopy stowed until q <= qMax
          chuteState = 'DEPLOYING';
          chuteInflate = 0;
        } else {
          chuteState = 'DESTROYED';
          chuteInflate = 0;
          events.push({
            type: 'CHUTE_SHRED',
            message: 'PARACHUTE RIPPED — MOVING TOO FAST! USE LANDING ENGINES',
          });
        }
      } else if (chuteState === 'DEPLOYING') {
        if (chuteInflate < 0.3) {
          chuteInflate = Math.min(0.3, chuteInflate + 0.6 * dt);
        } else {
          chuteInflate = Math.min(1.0, chuteInflate + (0.7 / 1.5) * dt);
        }
        if (chuteInflate >= 1.0) {
          chuteInflate = 1.0;
          chuteState = 'OPEN';
        }
      }
    }
  }

  // Attitude control, SAS, and braking mode
  const qInv = q.clone().invert();
  const noseWorld = LOCAL_UP.clone().applyQuaternion(q).normalize();
  const speed = vel.length();

  const emptyDeadWeightBoosters = ship.boostersAttached && ship.boosterFuel <= 0;
  const hasAnyFuel = ship.coreFuel > 0 || (ship.boostersAttached && ship.boosterFuel > 0);

  let torqueAuthority = 1.75 * specs.engines.rcsMult;
  if (emptyDeadWeightBoosters) {
    torqueAuthority *= 0.65; // -35% torque authority penalty when carrying empty boosters
  }
  if (!hasAnyFuel) {
    torqueAuthority *= 0.15; // 15% emergency RCS reserve when fuel depleted
  }

  const manualPitch = MathUtils.clamp(input.pitch, -1, 1);
  const manualYaw = MathUtils.clamp(input.yaw, -1, 1);
  const manualRoll = MathUtils.clamp(input.roll, -1, 1);
  const hasManualSteer =
    Math.abs(manualPitch) > 0.05 ||
    Math.abs(manualYaw) > 0.05 ||
    Math.abs(manualRoll) > 0.05;

  // Pitch: +1 (W/Up) pitches nose UP (+Z) matching top of radar & viewport => +rotX
  // Yaw:   +1 (D/Right) yaws nose RIGHT (+X) matching right of radar & viewport => -rotZ
  // Roll:  +1 (E) rolls clockwise around nose (+Y) => -rotY
  const angAccel = new Vector3(
    manualPitch * torqueAuthority,
    -manualRoll * torqueAuthority * 0.85,
    -manualYaw * torqueAuthority
  );

  // Braking state evaluation
  let brakingActive = false;
  let retroThrustersActive = false;
  let autoBrakeThrottle = 0;
  let autoOrientWorldDir: Vector3 | null = null;
  let autoOrientGain = 0;

  if (input.brakeHold && ship.coreFuel > 0) {
    // Suppress leftover forward throttle so it never fights the brakes
    if (diff.brakeMode !== 'MANUAL_FLIP') {
      throttle = 0;
    }

    const nearPlanetLanding = domPlanet !== null && altitude < 260;

    if (diff.brakeMode === 'AUTO_RETROGRADE') {
      brakingActive = true;

      if (nearPlanetLanding && domPlanet) {
        // UPRIGHT LANDING DESCENT BRAKE: never flips upside-down or circulates!
        const vHorizVec = vel.clone().addScaledVector(up, -verticalSpeed);
        const targetVert = altitude > 90 ? -9.0 : altitude > 30 ? -5.0 : -2.2;

        // Tilt gently (<= 16 deg) against horizontal drift while staying proudly upright
        const tiltDir = up.clone();
        if (horizontalSpeed > 0.6) {
          const maxTiltTan = Math.tan(MathUtils.degToRad(16));
          const tiltMag = Math.min(maxTiltTan, horizontalSpeed * 0.035);
          tiltDir.addScaledVector(vHorizVec, -tiltMag / horizontalSpeed).normalize();
        }
        autoOrientWorldDir = tiltDir;
        autoOrientGain = 6.5;

        // Compute smooth landing rocket thrust to hold calm descent speed without bouncing back up
        const curMass = computeShipMass(ship);
        const localG = domPlanet.mu / Math.pow(Math.max(domPlanet.radius, domPlanet.radius + altitude), 2);
        const hoverThrust = curMass * localG;
        const vertErr = targetVert - verticalSpeed; // positive when falling faster than targetVert
        const needVertBrake = vertErr > -0.4;
        const alignUp = Math.max(0.2, noseWorld.dot(up));

        if (alignUp > 0.65 && (needVertBrake || horizontalSpeed > 2.2)) {
          const desiredUpAccel = Math.max(0, vertErr * 1.45) + (horizontalSpeed > 2.2 ? 0.6 : 0);
          const desiredThrust = hoverThrust + curMass * desiredUpAccel;
          autoBrakeThrottle = MathUtils.clamp(desiredThrust / Math.max(1, effectiveFMain), 0, 1);
        }
        // Also smoothly damp remaining sideways drift via landing RCS
        if (horizontalSpeed > 0.4) {
          retroThrustersActive = true;
        }
      } else if (speed > 4.0) {
        // Deep-space high-speed braking: flip cleanly opposite velocity
        const retroWorld = vel.clone().negate().divideScalar(speed);
        autoOrientWorldDir = retroWorld;
        autoOrientGain = 6.0;

        const alignDot = noseWorld.dot(retroWorld);
        if (alignDot > 0.55) {
          const speedScale = MathUtils.clamp(speed / 12.0, 0.2, 1.0);
          const alignScale = MathUtils.clamp((alignDot - 0.45) / 0.4, 0.25, 1.0);
          autoBrakeThrottle = speedScale * alignScale;
        }
      } else if (speed > 0.4) {
        // Low-speed deep-space deadband: kill last 0..4 m/s smoothly with RCS without spinning!
        retroThrustersActive = true;
      }
    } else if (diff.brakeMode === 'NOSE_RETRO_THRUSTERS') {
      brakingActive = true;
      if (nearPlanetLanding && domPlanet) {
        // Keep upright smoothly while directional retros scrub drift & excess fall speed
        if (!hasManualSteer) {
          autoOrientWorldDir = up;
          autoOrientGain = 4.2;
        }
        const targetVert = altitude > 80 ? -9.5 : altitude > 25 ? -5.0 : -2.5;
        if (verticalSpeed < targetVert || horizontalSpeed > 1.2) {
          retroThrustersActive = true;
        }
      } else if (speed > 0.6) {
        const noseVelDot = noseWorld.dot(vel) / speed;
        if (noseVelDot >= -0.35) {
          retroThrustersActive = true;
        } else {
          autoBrakeThrottle = MathUtils.clamp(speed / 6.0, 0.18, 1.0);
        }
      }
    }
    // MANUAL_FLIP (Hard): [B] disabled
  }

  // SAS upright assist when not manually steering and not auto-retrograde flipping
  const launchGuardAlt = difficulty === 'easy' ? 45 : 30;
  if (!hasManualSteer && !autoOrientWorldDir && domPlanet !== null && difficulty !== 'hard') {
    const earlyLaunchGuard =
      altitude < launchGuardAlt && (phase === 'LAUNCH' || phase === 'GRAVITY_TURN');
    const landingContext =
      altitude < 180 &&
      (verticalSpeed < 5 || phase === 'LANDING_ROCKETS' || phase === 'PARACHUTE_DEPLOY');

    if (earlyLaunchGuard) {
      autoOrientWorldDir = up;
      autoOrientGain = difficulty === 'easy' ? diff.sasKp * 0.95 : diff.sasKp * 0.62;
    } else if (landingContext) {
      autoOrientWorldDir = up;
      autoOrientGain = difficulty === 'easy' ? diff.sasKp * 0.65 : diff.sasKp * 0.35;
    }
  }

  // Launchpad nose-dive guard below 45 m (Easy) / 30 m (Normal) so new players never flip straight into the pad
  if (
    hasManualSteer &&
    !autoOrientWorldDir &&
    domPlanet !== null &&
    difficulty !== 'hard' &&
    altitude < launchGuardAlt &&
    (phase === 'LAUNCH' || phase === 'GRAVITY_TURN')
  ) {
    const maxSafeLaunchTilt = difficulty === 'easy' ? 28 : 38;
    if (tiltDeg > maxSafeLaunchTilt) {
      autoOrientWorldDir = up;
      autoOrientGain = difficulty === 'easy' ? diff.sasKp * 0.95 : diff.sasKp * 0.65;
    }
  }

  if (autoOrientWorldDir) {
    const targetLocal = autoOrientWorldDir.clone().applyQuaternion(qInv).normalize();
    const errAxis = new Vector3().crossVectors(LOCAL_UP, targetLocal);
    const errSin = errAxis.length();
    const errAngle = Math.acos(MathUtils.clamp(targetLocal.y, -1, 1));

    if (errSin > 1e-4) {
      errAxis.divideScalar(errSin);
    } else if (targetLocal.y < 0) {
      // Exact 180-degree opposite vector: break symmetry deterministically
      errAxis.set(1, 0, 0);
    }

    angAccel.addScaledVector(errAxis, autoOrientGain * errAngle);
  }

  // Parachute aerodynamic stabilizing torque (pulls nose opposite to vRel)
  if ((chuteState === 'DEPLOYING' || chuteState === 'OPEN') && chuteInflate > 0.05 && rho > 0 && vRelMag > 1.5) {
    const chuteUpLocal = vRel.clone().negate().divideScalar(vRelMag).applyQuaternion(qInv).normalize();
    const chuteAxis = new Vector3().crossVectors(LOCAL_UP, chuteUpLocal);
    const chuteSin = chuteAxis.length();
    const chuteAngle = Math.acos(MathUtils.clamp(chuteUpLocal.y, -1, 1));
    if (chuteSin > 1e-4) {
      chuteAxis.divideScalar(chuteSin);
      const qFactor = MathUtils.clamp(dynamicPressure / 25, 0.15, 1.2);
      angAccel.addScaledVector(chuteAxis, chuteInflate * qFactor * 3.8 * chuteAngle);
    }
  }

  // Crisp SAS angular rate damping (stops spin promptly when player releases steering keys)
  const dampFactor = hasManualSteer ? diff.sasKd * 0.55 : diff.sasKd * 1.45;
  angAccel.addScaledVector(omega, -dampFactor);

  omega.addScaledVector(angAccel, dt);
  // Calm angular speed ceiling so steering never spins wildly
  const maxOmega = 1.5;
  if (omega.length() > maxOmega) {
    omega.setLength(maxOmega);
  }

  const wMag = omega.length();
  if (wMag > 1e-6) {
    const dq = new Quaternion().setFromAxisAngle(omega.clone().divideScalar(wMag), wMag * dt);
    q.multiply(dq).normalize();
  }

  // Recompute nose world axis after rotation
  const noseAfter = LOCAL_UP.clone().applyQuaternion(q).normalize();

  // Propulsion & fuel burn
  let coreFuel = ship.coreFuel;
  let boosterFuel = ship.boosterFuel;
  const fMain = effectiveFMain;
  const ve = specs.engines.ve;

  const effectiveMainThrottle =
    coreFuel > 0
      ? MathUtils.clamp(
          autoBrakeThrottle > 0 ? Math.max(throttle, autoBrakeThrottle) : throttle,
          0,
          1
        )
      : 0;

  // Cruise speed governor & booster Ascent Speed Limiter prevent runaway acceleration while preserving lift
  const maxCruiseSpeed =
    difficulty === 'easy'
      ? 92 + (upgrades.engines - 1) * 18
      : difficulty === 'normal'
      ? 135 + (upgrades.engines - 1) * 24
      : 230 + (upgrades.engines - 1) * 30;
  const maxAscentSpeed =
    difficulty === 'easy' ? 36 : difficulty === 'normal' ? 52 : 88;
  const boostersActiveNow = ship.boostersAttached && boostersIgnited && boosterFuel > 0;
  const activeSpeedCap = boostersActiveNow ? maxAscentSpeed : maxCruiseSpeed;
  const forwardSpeedAlongNose = vel.dot(noseAfter);

  const preBurnMass = computeShipMass({
    coreFuel,
    boosterFuel,
    boostersAttached: ship.boostersAttached,
    fairingAttached: ship.fairingAttached,
  });
  const gravCounterAlongNose =
    Math.max(0, -gravAccel.dot(noseAfter)) * preBurnMass * 1.12;

  let ascentExcessScale = 1.0;
  if (autoBrakeThrottle <= 0 && forwardSpeedAlongNose > activeSpeedCap * 0.78) {
    ascentExcessScale = MathUtils.clamp(
      (activeSpeedCap - forwardSpeedAlongNose) / (activeSpeedCap * 0.22),
      0.0,
      1.0
    );
  }

  const totalForce = new Vector3();

  // Compute raw main and booster thrust along +Y_local
  const rawMainThrust =
    effectiveMainThrottle > 0 && coreFuel > 0 ? effectiveMainThrottle * fMain : 0;
  let rawBoosterThrust = 0;
  if (boostersActiveNow) {
    const burned = BOOSTER_FUEL_MAX - boosterFuel;
    const ignitionRamp = MathUtils.clamp(0.76 + (burned / 2.0) * 0.24, 0.76, 1.0);
    rawBoosterThrust = BOOSTER_THRUST * ignitionRamp;
  }

  // Apply smooth speed limiter only to excess thrust above gravity support so tilting 25-35° never drops the rocket
  const combinedRawThrust = rawMainThrust + rawBoosterThrust;
  let thrustLimitRatio = 1.0;
  if (ascentExcessScale < 1.0 && combinedRawThrust > gravCounterAlongNose && combinedRawThrust > 1e-4) {
    const cappedTotal =
      gravCounterAlongNose + (combinedRawThrust - gravCounterAlongNose) * ascentExcessScale;
    thrustLimitRatio = MathUtils.clamp(cappedTotal / combinedRawThrust, 0.05, 1.0);
  }

  // Main engine thrust (+Y_local)
  if (rawMainThrust > 0) {
    const mainThrust = rawMainThrust * thrustLimitRatio;
    totalForce.addScaledVector(noseAfter, mainThrust);
    const burn = (mainThrust / ve) * diff.fuelMult * dt;
    const prevFuel = coreFuel;
    coreFuel = Math.max(0, coreFuel - burn);
    if (prevFuel > 0 && coreFuel === 0) {
      throttle = 0;
      brakingActive = false;
      retroThrustersActive = false;
      events.push({
        type: 'FUEL_EMPTY',
        message: 'OUT OF FUEL — EMERGENCY STEERING ONLY',
      });
    }
  }

  // Directional retro-thrusters: opposes velocity in space, or smoothly scrubs horizontal drift & excess fall speed near planets
  if (retroThrustersActive && coreFuel > 0 && speed > 0.35) {
    let retroThrust = 0;
    if (domPlanet !== null && altitude < 220) {
      const vHorizVec = vel.clone().addScaledVector(up, -verticalSpeed);
      const targetVert = altitude > 80 ? -9.0 : altitude > 25 ? -5.0 : -2.4;
      const excessDown = Math.max(0, targetVert - verticalSpeed);
      const horizScale = MathUtils.clamp(horizontalSpeed / 5.0, 0, 1);
      const vertScale = MathUtils.clamp(excessDown / 6.0, 0, 1);

      if (horizontalSpeed > 0.35) {
        const fH = 0.45 * fMain * horizScale;
        totalForce.addScaledVector(vHorizVec, -fH / horizontalSpeed);
        retroThrust += fH;
      }
      if (diff.brakeMode === 'NOSE_RETRO_THRUSTERS' && excessDown > 0.2) {
        const fV = 0.65 * fMain * vertScale;
        totalForce.addScaledVector(up, fV);
        retroThrust += fV;
      }
    } else {
      const retroScale = MathUtils.clamp(speed / 5.0, 0.18, 1.0);
      retroThrust = 0.65 * fMain * retroScale;
      totalForce.addScaledVector(vel, -retroThrust / speed);
    }

    if (retroThrust > 0) {
      const burn = (retroThrust / ve) * diff.fuelMult * dt;
      const prevFuel = coreFuel;
      coreFuel = Math.max(0, coreFuel - burn);
      if (prevFuel > 0 && coreFuel === 0) {
        throttle = 0;
        brakingActive = false;
        retroThrustersActive = false;
        events.push({
          type: 'FUEL_EMPTY',
          message: 'OUT OF FUEL — EMERGENCY STEERING ONLY',
        });
      }
    }
  }

  // Twin side boosters (+Y_local, smooth ignition ramp & calm ascent speed limiter)
  if (boostersActiveNow) {
    totalForce.addScaledVector(noseAfter, rawBoosterThrust * thrustLimitRatio);
    boosterFuel = Math.max(0, boosterFuel - BOOSTER_BURN_RATE * dt);
    if (boosterFuel === 0) {
      boostersIgnited = false;
      // Ease throttle gently on burnout so ship doesn't surge wildly
      throttle = Math.min(throttle, 0.35);
      events.push({
        type: 'BOOSTER_BURNOUT',
        message: 'SIDE BOOSTERS EMPTY — PRESS [X] TO DROP DEAD WEIGHT',
      });
    }
  }

  // Aerodynamic drag force
  let cdA: number;
  if ((chuteState === 'DEPLOYING' || chuteState === 'OPEN') && chuteInflate > 0) {
    cdA =
      0.02 +
      chuteInflate * specs.landing.chuteCdA +
      (ship.boostersAttached ? 0.008 : 0);
  } else if (ship.fairingAttached) {
    cdA = 0.007 + (ship.boostersAttached ? 0.004 : 0);
  } else {
    cdA = 0.02 + (ship.boostersAttached ? 0.008 : 0);
  }

  if (dynamicPressure > 0 && vRelMag > 1e-4) {
    const dragMag = dynamicPressure * cdA;
    totalForce.addScaledVector(vRel, -dragMag / vRelMag);
  }

  // Total mass and translational integration (semi-implicit Euler)
  const totalMass = computeShipMass({
    coreFuel,
    boosterFuel,
    boostersAttached: ship.boostersAttached,
    fairingAttached: ship.fairingAttached,
  });

  const netAccel = totalForce.divideScalar(Math.max(1.0, totalMass)).add(gravAccel);
  vel.addScaledVector(netAccel, dt);

  // Flight-Computer Lateral Drift Alignment (Easy & Normal):
  // Prevents getting "stuck" drifting in an old direction when steering toward a new heading
  const inControlledFlight =
    !brakingActive &&
    phase !== 'LANDING_ROCKETS' &&
    phase !== 'PARACHUTE_DEPLOY' &&
    (domPlanet === null || altitude > 15);
  if (inControlledFlight && difficulty !== 'hard') {
    const isThrusting = effectiveMainThrottle > 0.05 || boostersIgnited;
    const vFwdMag = vel.dot(noseAfter);
    const vLat = vel.clone().addScaledVector(noseAfter, -vFwdMag);
    const latSpeed = vLat.length();

    if (latSpeed > 0.2) {
      let dampRate = 0;
      let redirectFraction = 0;
      if (difficulty === 'easy') {
        dampRate = isThrusting ? 2.1 : domPlanet === null ? 0.38 : 0.15;
        redirectFraction = isThrusting && vFwdMag >= -5 ? 0.42 : 0;
      } else {
        // Normal mode: natural curved steering when thrusting, subtle drift control in deep space
        dampRate = isThrusting ? 1.15 : domPlanet === null ? 0.14 : 0;
        redirectFraction = isThrusting && vFwdMag >= -5 ? 0.28 : 0;
      }

      if (dampRate > 0) {
        const keep = Math.exp(-dampRate * dt);
        const removed = latSpeed * (1 - keep);
        vel.addScaledVector(vLat, -(1 - keep));
        if (redirectFraction > 0 && vFwdMag < maxCruiseSpeed) {
          vel.addScaledVector(noseAfter, removed * redirectFraction);
        }
      }
    }
  }

  // Smooth ascent speed cap while side boosters are burning so liftoff feels steady & predictable
  if (boostersActiveNow) {
    const curSpd = vel.length();
    if (curSpd > maxAscentSpeed) {
      const dampedSpd = maxAscentSpeed + (curSpd - maxAscentSpeed) * Math.exp(-3.0 * dt);
      vel.setLength(dampedSpd);
    }
  }

  // Easy-mode Gentle Approach Speed Cushion: gives 20-30+ relaxed seconds inside target planet SOI
  if (
    difficulty === 'easy' &&
    domPlanet !== null &&
    domPlanet.id !== ship.launchOrigin &&
    !input.throttleUp
  ) {
    const approachSpd = vel.length();
    if (approachSpd > 26) {
      const cushionedSpd = 24 + (approachSpd - 24) * Math.exp(-0.35 * dt);
      vel.setLength(cushionedSpd);
    }
  }

  pos.addScaledVector(vel, dt);

  // Thermal model: dT/dt = k_heat_diff * (Q_aero + Q_solar) + Q_conv - Q_rad
  const sShield = specs.heatShield.heatMult;
  const earlyFairingPenalty =
    !ship.fairingAttached &&
    domPlanet !== null &&
    domPlanet.atmoHeight > 0 &&
    altitude < 0.6 * domPlanet.atmoHeight &&
    verticalSpeed > 40;
  const fFairing = earlyFairingPenalty ? 2.5 : 1.0;

  const qAero =
    2.2e-4 * Math.sqrt(Math.max(0, rho)) * (vRelMag * vRelMag * vRelMag) * sShield * fFairing;

  const rSunEff = Math.max(120, pos.length());
  const qSolar =
    240 * Math.max(0, Math.pow(2779 / rSunEff, 2) - 0.12) * sShield;

  const rawQConv =
    domPlanet !== null && domPlanet.surfaceDensity > 0 && rho > 0
      ? domPlanet.convCoeff * (rho / domPlanet.surfaceDensity) * (domPlanet.ambientTemp - ship.temperature)
      : 0;
  const qConv = rawQConv < 0 ? rawQConv * perkCoolingMult : rawQConv;

  const t4 = ship.temperature * ship.temperature * ship.temperature * ship.temperature;
  const qRad = 1.0e-10 * Math.max(0, t4 - 250 * 250 * 250 * 250) * perkCoolingMult;

  const dTdt = diff.heatMult * (qAero + qSolar) + qConv - qRad;
  const nextTemp = Math.max(70, ship.temperature + dTdt * dt);
  const tMax = effectiveTMax;

  if (nextTemp >= 0.8 * tMax && ship.temperature < 0.8 * tMax) {
    events.push({
      type: 'HEAT_WARN',
      message: 'SHIP HEAT WARNING — SLOW DOWN OR UPGRADE HEAT SHIELD',
    });
  }

  if (nextTemp >= tMax) {
    const isSolarMelt = qSolar > qAero && rSunEff < 3500;
    const failedShip: ShipPhysicsState = {
      ...ship,
      position: toTuple(pos),
      velocity: { x: 0, y: 0, z: 0 },
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: { x: 0, y: 0, z: 0 },
      coreFuel,
      boosterFuel,
      boostersIgnited: false,
      chuteState,
      chuteInflate,
      legsDeployed,
      throttle: 0,
      brakingActive: false,
      retroThrustersActive: false,
      temperature: tMax,
      maxTemperature: tMax,
      dynamicPressure,
      maxSafeQ: effectiveMaxQ,
      altitude,
      verticalSpeed,
      horizontalSpeed,
      tiltDeg,
      speed: 0,
      totalMass,
      currentWindSpeed,
      phase: 'FAILURE',
      dominantPlanet: domPlanet ? domPlanet.id : null,
      landedPlanet: null,
      launchOrigin,
      detachedParts,
    };
    const radar = computeRadarTelemetry(failedShip, upgrades, difficulty, failedShip.lockedTarget);
    events.push({ type: 'CRASH', message: 'HULL STRUCTURAL MELTDOWN' });
    return {
      ship: failedShip,
      radar,
      events,
      failure: {
        reason: isSolarMelt ? 'SUN_MELT' : 'OVERHEAT',
        title: isSolarMelt ? 'SOLAR THERMAL MELTDOWN' : 'ATMOSPHERIC ENTRY OVERHEAT',
        detail: `Hull reached ${Math.round(tMax)} K (heat shield limit exceeded).`,
        tip: isSolarMelt
          ? 'Install Heat Shield Tier 2+ for Mercury/Sun-skim, or launch from Venus Outpost.'
          : 'Retro-brake earlier before entering atmosphere and upgrade your Heat Shield for Venus.',
        temperature: Math.round(tMax),
        canRetryCheckpoint: diff.checkpointEnabled,
      },
      touchdownPlanet: null,
    };
  }

  // Recompute post-integration kinematics relative to dominant planet for surface contact
  const postDom = findDominantPlanet(pos);
  let postAltitude = 99999;
  let postVertSpeed = 0;
  let postHorizSpeed = 0;
  let postTiltDeg = 0;
  let touchdownPlanet: PlanetId | null = null;
  let failure: FailureReport | null = null;

  if (postDom) {
    const p = postDom.planet;
    const postUp =
      postDom.dist > 1e-5 ? postDom.rel.clone().divideScalar(postDom.dist) : new Vector3(0, 1, 0);
    const contactRadius = p.radius + SHIP_HALF_HEIGHT;
    postAltitude = Math.max(0, postDom.dist - contactRadius);
    postVertSpeed = vel.dot(postUp);
    postHorizSpeed = vel.clone().addScaledVector(postUp, -postVertSpeed).length();
    postTiltDeg = MathUtils.radToDeg(
      Math.acos(MathUtils.clamp(noseAfter.dot(postUp), -1, 1))
    );

    // Surface contact check
    if (postDom.dist <= contactRadius) {
      const impactDownSpeed = Math.max(0, -postVertSpeed);
      pos.copy(fromTuple(p.position)).addScaledVector(postUp, contactRadius);
      postAltitude = 0;

      // Ignore gentle pad-settling contact right at liftoff
      const isInitialPadContact =
        phase === 'LAUNCH' && ship.altitude < 1.5 && impactDownSpeed < 1.5;

      if (isInitialPadContact) {
        if (postVertSpeed < 0) {
          vel.addScaledVector(postUp, -postVertSpeed);
          postVertSpeed = 0;
        }
      } else if (postVertSpeed < 1.0) {
        const safeV = diff.safeVertSpeed * specs.landing.speedBonus;
        const safeH = diff.safeHorizSpeed * specs.landing.speedBonus;
        const safeTilt = diff.safeTiltDeg + specs.landing.tiltBonusDeg;

        const missingLegsHard = difficulty === 'hard' && !legsDeployed && (impactDownSpeed > 1.2 || postHorizSpeed > 0.8);
        const safeTouchdown =
          !missingLegsHard &&
          impactDownSpeed <= safeV &&
          postHorizSpeed <= safeH &&
          postTiltDeg <= safeTilt;

        const forgivingBounce =
          !safeTouchdown &&
          (difficulty === 'easy' || difficulty === 'normal') &&
          legsDeployed &&
          impactDownSpeed > safeV &&
          impactDownSpeed <= safeV * 1.3 &&
          postHorizSpeed <= safeH * 1.3 &&
          postTiltDeg <= safeTilt * 1.25;

        if (safeTouchdown) {
          const uprightQ = alignQuaternionUpright(q, postUp);
          q.copy(uprightQ);
          vel.set(0, 0, 0);
          omega.set(0, 0, 0);
          throttle = 0;
          brakingActive = false;
          retroThrustersActive = false;
          boostersIgnited = false;
          if (chuteState === 'OPEN' || chuteState === 'DEPLOYING') {
            chuteState = 'STOWED';
            chuteInflate = 0;
          }
          landedPlanet = p.id;
          touchdownPlanet = p.id;
          phase = 'PRELAUNCH';
          postVertSpeed = 0;
          postHorizSpeed = 0;
          postTiltDeg = 0;
          events.push({
            type: 'TOUCHDOWN_SAFE',
            message: `Safe touchdown on ${p.name}!`,
          });
        } else if (forgivingBounce) {
          // Cushioned strut flex bounce on Easy/Normal
          const horizVec = vel.clone().addScaledVector(postUp, -postVertSpeed);
          vel.copy(horizVec.multiplyScalar(0.5)).addScaledVector(postUp, impactDownSpeed * 0.35);
          pos.addScaledVector(postUp, 0.25);
          postAltitude = 0.25;
          postVertSpeed = vel.dot(postUp);
          postHorizSpeed = horizVec.length();
          events.push({
            type: 'TOUCHDOWN_BOUNCE',
            message: `HARD BOUNCE (${impactDownSpeed.toFixed(1)} m/s) — FEATHER THROTTLE!`,
          });
        } else {
          // Crash failure
          phase = 'FAILURE';
          throttle = 0;
          brakingActive = false;
          retroThrustersActive = false;
          boostersIgnited = false;
          vel.set(0, 0, 0);
          omega.set(0, 0, 0);

          let reason: FailureReport['reason'] = 'IMPACT_FAST';
          let title = `IMPACT FAILURE: TOO FAST (${impactDownSpeed.toFixed(1)} m/s)`;
          let detail = `Touched down at ${impactDownSpeed.toFixed(1)} m/s vertical, ${postHorizSpeed.toFixed(1)} m/s lateral, ${postTiltDeg.toFixed(0)}° tilt (safe limits: ${safeV.toFixed(1)} m/s V, ${safeH.toFixed(1)} m/s H, ${safeTilt.toFixed(0)}°).`;
          let tip = 'Use landing rockets to scrub final speed below safe green bands before touchdown.';

          if (missingLegsHard) {
            reason = 'NO_LEGS';
            title = 'LANDING FAILURE: LEGS RETRACTED';
            detail = 'Contacted planetary surface without landing struts deployed on Hard mode.';
            tip = 'Press [G] to deploy landing legs before touching down on Hard difficulty.';
          } else if (postTiltDeg > safeTilt && impactDownSpeed <= safeV * 1.15) {
            reason = 'IMPACT_TILT';
            title = `TIP-OVER FAILURE (${postTiltDeg.toFixed(0)}° TILT)`;
            detail = `Lander touched down tilted ${postTiltDeg.toFixed(0)}° (limit ${safeTilt.toFixed(0)}°).`;
            tip = 'Level the rocket upright with the horizon marker and counter crosswinds before contact.';
          }

          failure = {
            reason,
            title,
            detail,
            tip,
            impactSpeed: Number(impactDownSpeed.toFixed(1)),
            tiltDeg: Math.round(postTiltDeg),
            canRetryCheckpoint: diff.checkpointEnabled,
          };
          events.push({ type: 'CRASH', message: title });
        }
      }
    }
  }

  const nextShip: ShipPhysicsState = {
    ...ship,
    position: toTuple(pos),
    velocity: toTuple(vel),
    quaternion: [q.x, q.y, q.z, q.w],
    angularVelocity: toTuple(omega),
    coreFuel,
    maxCoreFuel,
    boosterFuel,
    boostersIgnited,
    chuteState,
    chuteInflate,
    legsDeployed,
    throttle,
    brakingActive,
    retroThrustersActive,
    temperature: nextTemp,
    maxTemperature: tMax,
    dynamicPressure,
    maxSafeQ: effectiveMaxQ,
    altitude: postAltitude,
    verticalSpeed: postVertSpeed,
    horizontalSpeed: postHorizSpeed,
    tiltDeg: postTiltDeg,
    speed: vel.length(),
    totalMass,
    currentWindSpeed,
    phase,
    dominantPlanet: postDom ? postDom.planet.id : null,
    landedPlanet,
    launchOrigin,
    detachedParts,
  };

  const radar = computeRadarTelemetry(
    nextShip,
    upgrades,
    difficulty,
    nextShip.lockedTarget,
    stationPerks
  );
  nextShip.phase = updateFlightPhase(
    nextShip.phase,
    nextShip,
    radar,
    postDom ? postDom.planet : null
  );

  return {
    ship: nextShip,
    radar,
    events,
    failure,
    touchdownPlanet,
  };
}
