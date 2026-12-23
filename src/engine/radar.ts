import { MathUtils, Quaternion, Vector3 } from 'three';
import { PLANETS } from '../data/planets';
import type { AggregatedStationPerks } from '../data/stations';
import { getShipSpecs } from '../data/upgrades';
import type {
  BrakingZone,
  DifficultyId,
  PlanetId,
  RadarTelemetry,
  ShipPhysicsState,
  UpgradeLevels,
  Vec3Tuple,
} from '../types/game';

function getReactionTimeS(difficulty: DifficultyId): number {
  if (difficulty === 'easy') return 4.5;
  if (difficulty === 'normal') return 3.0;
  return 2.0;
}

function hermiteFade(r: number, r0: number, r1: number): number {
  if (r <= r0) return 1;
  if (r >= r1) return 0;
  const t = (r - r0) / Math.max(1e-5, r1 - r0);
  return 1 - t * t * (3 - 2 * t);
}

function toTuple(v: Vector3): Vec3Tuple {
  return { x: v.x, y: v.y, z: v.z };
}

export function computeRadarTelemetry(
  ship: ShipPhysicsState,
  upgrades: UpgradeLevels,
  difficulty: DifficultyId,
  targetId: PlanetId | null,
  stationPerks?: AggregatedStationPerks
): RadarTelemetry {
  const specs = getShipSpecs(upgrades);
  const maxRadarRange = Math.round(specs.radar.range * (stationPerks?.radarRangeMult ?? 1));

  const qShip = new Quaternion(
    ship.quaternion[0],
    ship.quaternion[1],
    ship.quaternion[2],
    ship.quaternion[3]
  ).normalize();
  const qInv = qShip.clone().invert();

  const vShip = new Vector3(ship.velocity.x, ship.velocity.y, ship.velocity.z);
  const shipSpeed = vShip.length();

  const localVelVec =
    shipSpeed > 0.5
      ? vShip
          .clone()
          .divideScalar(shipSpeed)
          .applyQuaternion(qInv)
          .normalize()
      : new Vector3(0, 0, 0);

  const localRetroVec =
    shipSpeed > 0.05
      ? vShip
          .clone()
          .negate()
          .divideScalar(shipSpeed)
          .applyQuaternion(qInv)
          .normalize()
      : new Vector3(0, -1, 0);

  const defaultScreenMarker = {
    x: 0.5,
    y: 0.5,
    visible: false,
    inFront: false,
  };

  if (!targetId) {
    return {
      targetId: null,
      targetName: 'NO TARGET',
      inRadarRange: false,
      maxRadarRange,
      localTargetDir: { x: 0, y: 1, z: 0 },
      localVelDir: toTuple(localVelVec),
      localRetroDir: toTuple(localRetroVec),
      isTargetInFront: true,
      alignmentAngleDeg: 0,
      centerDistance: 0,
      surfaceDistance: 0,
      closingSpeed: 0,
      lateralSpeed: 0,
      brakingAccel: 0,
      brakingDistance: 0,
      effectiveStopDistance: 0,
      timeToBurnGate: 999,
      safetyRatio: 99,
      zone: 'CRUISE',
      screenMarker: defaultScreenMarker,
    };
  }

  const target = PLANETS[targetId];
  const shipPos = new Vector3(ship.position.x, ship.position.y, ship.position.z);
  const targetPos = new Vector3(target.position.x, target.position.y, target.position.z);

  const rWorld = targetPos.sub(shipPos);
  const centerDistance = rWorld.length();
  const uWorld = rWorld.clone().divideScalar(Math.max(1e-5, centerDistance));

  const uLocal = uWorld.clone().applyQuaternion(qInv).normalize();
  const isTargetInFront = uLocal.y >= 0;
  const alignmentAngleDeg = MathUtils.radToDeg(
    Math.acos(MathUtils.clamp(uLocal.y, -1, 1))
  );

  const hMargin = Math.max(80, 0.5 * target.atmoHeight);
  const surfaceDistance = Math.max(0, centerDistance - target.radius - hMargin);
  const inRadarRange = centerDistance <= maxRadarRange;

  // Target planets are stationary (v_t = 0)
  const closingSpeed = vShip.dot(uWorld);
  const vCloseVec = uWorld.clone().multiplyScalar(closingSpeed);
  const lateralSpeed = vShip.clone().sub(vCloseVec).length();

  // Radial gravity toward target inside target SOI
  let gRadialTowardTarget = 0;
  if (centerDistance <= target.soiRadius) {
    const fade = hermiteFade(centerDistance, 0.85 * target.soiRadius, target.soiRadius);
    const rEff = Math.max(centerDistance, target.radius);
    gRadialTowardTarget = (target.mu / (rEff * rEff)) * fade;
  }

  // Active braking thrust based on difficulty preset, ship alignment, and station perks
  const fMain: number = specs.engines.thrust * (stationPerks?.thrustMult ?? 1);
  let fBrakeActive: number = fMain;
  if (difficulty === 'normal') {
    fBrakeActive = uLocal.y < -0.5 ? fMain : 0.6 * fMain;
  }

  const massCurrent = Math.max(1.0, ship.totalMass || 10.0);
  const brakingAccel = Math.max(2.0, fBrakeActive / massCurrent - gRadialTowardTarget);

  const vClosePos = Math.max(0, closingSpeed);
  const brakingDistance = (vClosePos * vClosePos) / (2 * brakingAccel);
  const reactionTimeS = getReactionTimeS(difficulty);
  const effectiveStopDistance = brakingDistance + vClosePos * reactionTimeS;

  const timeToBurnGate =
    vClosePos > 0.5
      ? (surfaceDistance - effectiveStopDistance) / Math.max(1.0, vClosePos)
      : 999;

  const safetyRatio = surfaceDistance / Math.max(1.0, effectiveStopDistance);

  let zone: BrakingZone;
  if (closingSpeed <= 10) {
    zone = centerDistance <= target.soiRadius ? 'APPROACH_SAFE' : 'CRUISE';
  } else if (safetyRatio > 2.2) {
    zone = 'CRUISE';
  } else if (safetyRatio > 1.25) {
    zone = 'PREPARE';
  } else if (safetyRatio >= 0.9) {
    zone = 'BRAKE_NOW';
  } else {
    zone = 'OVERSHOOT';
  }

  return {
    targetId,
    targetName: target.name,
    inRadarRange,
    maxRadarRange,
    localTargetDir: toTuple(uLocal),
    localVelDir: toTuple(localVelVec),
    localRetroDir: toTuple(localRetroVec),
    isTargetInFront,
    alignmentAngleDeg,
    centerDistance,
    surfaceDistance,
    closingSpeed,
    lateralSpeed,
    brakingAccel,
    brakingDistance,
    effectiveStopDistance,
    timeToBurnGate,
    safetyRatio,
    zone,
    screenMarker: defaultScreenMarker,
  };
}
