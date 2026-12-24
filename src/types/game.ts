import type { CharacterSizeId, OutfitId, PilotProfile } from '../data/outfits';
import type {
  DeployedRobotState,
  RobotCallState,
  RobotToyId,
  ToyInteractionEvent,
} from '../data/robots';
import type {
  RocketBoosterStyle,
  RocketDecalId,
  RocketDesign,
  RocketFinStyle,
  RocketLiveryId,
  RocketNoseStyle,
  RocketPlumeId,
} from '../data/rocketDesign';
export type {
  CharacterSizeId,
  DeployedRobotState,
  OutfitId,
  PilotProfile,
  RobotCallState,
  RobotToyId,
  RocketBoosterStyle,
  RocketDecalId,
  RocketDesign,
  RocketFinStyle,
  RocketLiveryId,
  RocketNoseStyle,
  RocketPlumeId,
  ToyInteractionEvent,
};

export type PlanetId = 'earth' | 'moon' | 'mars' | 'venus' | 'mercury' | 'titan';
export type ResourceId = 'he3' | 'feIce' | 'sul' | 'ti' | 'ch4';
export type DifficultyId = 'easy' | 'normal' | 'hard';
export type UpgradeKey = 'fuel' | 'engines' | 'heatShield' | 'radar' | 'landing';
export type CameraMode = 'CHASE' | 'COCKPIT';
export type GameMode = 'campaign' | 'freeflight';
export type EmoteId = 'peace' | 'dance' | 'wave' | 'moonwalk' | 'flex';

export type FlightPhase =
  | 'PRELAUNCH'
  | 'LAUNCH'
  | 'GRAVITY_TURN'
  | 'BOOSTER_SEP'
  | 'FAIRING_SEP'
  | 'RADAR_CRUISE'
  | 'RETRO_BRAKING'
  | 'PARACHUTE_DEPLOY'
  | 'LANDING_ROCKETS'
  | 'EVA_SURFACE'
  | 'FAILURE';

export type BrakingZone =
  | 'CRUISE'
  | 'PREPARE'
  | 'BRAKE_NOW'
  | 'OVERSHOOT'
  | 'APPROACH_SAFE';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface PlanetConfig {
  readonly id: PlanetId;
  readonly name: string;
  readonly subtitle: string;
  readonly position: Vec3Tuple;
  readonly radius: number;
  readonly soiRadius: number;
  readonly surfaceGravity: number;
  readonly gravityG: number;
  readonly mu: number;
  readonly atmoHeight: number;
  readonly scaleHeight: number;
  readonly surfaceDensity: number;
  readonly ambientTemp: number;
  readonly convCoeff: number;
  readonly windBase: Vec3Tuple;
  readonly windGust: number;
  readonly weatherLabel: string;
  readonly weatherType: 'clear' | 'vacuum' | 'dust' | 'gale' | 'solar' | 'rain';
  readonly resource: ResourceId | null;
  readonly resourceName: string | null;
  readonly hasHaze: boolean;
  readonly colorPrimary: string;
  readonly colorSecondary: string;
  readonly atmosphereColor: string;
  readonly accentColor: string;
  readonly outpostCost: Partial<Record<ResourceId, number>>;
  readonly outpostName: string;
}

export interface CrystalNode {
  id: string;
  planetId: PlanetId;
  position: Vec3Tuple;
  normal: Vec3Tuple;
  resource: ResourceId;
  amount: number;
  collected: boolean;
  harvestProgress: number; // 0..1
}

export interface DetachedPart {
  id: string;
  kind: 'booster_left' | 'booster_right' | 'fairing_left' | 'fairing_right';
  position: Vec3Tuple;
  velocity: Vec3Tuple;
  quaternion: [number, number, number, number];
  angularVelocity: Vec3Tuple;
  age: number;
}

export interface ShipPhysicsState {
  position: Vec3Tuple;
  velocity: Vec3Tuple;
  quaternion: [number, number, number, number];
  angularVelocity: Vec3Tuple;
  coreFuel: number;
  maxCoreFuel: number;
  boosterFuel: number;
  boostersAttached: boolean;
  boostersIgnited: boolean;
  fairingAttached: boolean;
  chuteState: 'STOWED' | 'DEPLOYING' | 'OPEN' | 'DESTROYED';
  chuteInflate: number;
  legsDeployed: boolean;
  throttle: number;
  brakingActive: boolean;
  retroThrustersActive: boolean;
  temperature: number;
  maxTemperature: number;
  dynamicPressure: number;
  maxSafeQ: number;
  altitude: number;
  verticalSpeed: number;
  horizontalSpeed: number;
  tiltDeg: number;
  speed: number;
  totalMass: number;
  currentWindSpeed: number;
  phase: FlightPhase;
  dominantPlanet: PlanetId | null;
  landedPlanet: PlanetId | null;
  lockedTarget: PlanetId | null;
  launchOrigin: PlanetId;
  detachedParts: DetachedPart[];
}

export interface EvaState {
  active: boolean;
  planetId: PlanetId | null;
  position: Vec3Tuple;
  velocity: Vec3Tuple;
  headingYaw: number;
  jetpackFuel: number; // 0..100
  grounded: boolean;
  jetpackFiring: boolean;
  walking: boolean;
  miningNodeId: string | null;
  nearbyNodeId: string | null;
  nearbyToyId: RobotToyId | null;
  nearShip: boolean;
  distanceToShip: number;
  flagPlanted: boolean;
  flagPosition: Vec3Tuple | null;
  flagNormal: Vec3Tuple | null;
  activeEmote: EmoteId | null;
  emoteTimer: number;
  emoteElapsed: number;
}

export interface PlanetScreenMarker {
  x: number;
  y: number;
  visible: boolean;
  inFront: boolean;
  distance: number;
}

export interface StationScreenMarker {
  planetId: PlanetId;
  x: number;
  y: number;
  visible: boolean;
  inFront: boolean;
  distance: number;
  isBuilding: boolean;
  progress: number;
}

export interface RadarTelemetry {
  targetId: PlanetId | null;
  targetName: string;
  inRadarRange: boolean;
  maxRadarRange: number;
  localTargetDir: Vec3Tuple;      // ship-local unit vector (+Y = nose, +X = right, +Z = dorsal)
  localVelDir: Vec3Tuple;         // ship-local unit velocity / prograde vector (0,0,0 when speed < 0.5)
  localRetroDir: Vec3Tuple;       // ship-local retrograde vector
  isTargetInFront: boolean;       // localTargetDir.y >= 0
  alignmentAngleDeg: number;      // 0..180 deg off nose
  centerDistance: number;
  surfaceDistance: number;
  closingSpeed: number;
  lateralSpeed: number;
  brakingAccel: number;
  brakingDistance: number;
  effectiveStopDistance: number;
  timeToBurnGate: number;
  safetyRatio: number;
  zone: BrakingZone;
  screenMarker: { x: number; y: number; visible: boolean; inFront: boolean };
}

export interface DifficultyConfig {
  readonly id: DifficultyId;
  readonly label: string;
  readonly subtitle: string;
  readonly sasKp: number;
  readonly sasKd: number;
  readonly brakeMode: 'AUTO_RETROGRADE' | 'NOSE_RETRO_THRUSTERS' | 'MANUAL_FLIP';
  readonly safeVertSpeed: number;
  readonly safeHorizSpeed: number;
  readonly safeTiltDeg: number;
  readonly windMult: number;
  readonly heatMult: number;
  readonly fuelMult: number;
  readonly autoSafeChute: boolean;
  readonly autoDeployLegs: boolean;
  readonly checkpointEnabled: boolean;
}

export interface UpgradeLevels {
  fuel: number;       // 1..4
  engines: number;    // 1..4
  heatShield: number; // 1..4
  radar: number;      // 1..4
  landing: number;    // 1..4
}

export type ResourceInventory = Record<ResourceId, number>;

export interface HudAlert {
  id: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  detail?: string;
}

export interface FailureReport {
  reason: 'IMPACT_FAST' | 'IMPACT_TILT' | 'NO_LEGS' | 'OVERHEAT' | 'FUEL_STRANDED' | 'SUN_MELT';
  title: string;
  detail: string;
  tip: string;
  impactSpeed?: number;
  tiltDeg?: number;
  temperature?: number;
  canRetryCheckpoint: boolean;
}

export interface ApproachCheckpoint {
  planetId: PlanetId;
  ship: ShipPhysicsState;
}

export interface ControlInput {
  pitch: number;        // -1..1
  yaw: number;          // -1..1
  roll: number;         // -1..1
  throttleUp: boolean;
  throttleDown: boolean;
  throttleOverride: number | null; // 0..1 for mobile slider
  brakeHold: boolean;
  evaMoveX: number;     // -1..1
  evaMoveZ: number;     // -1..1
  evaJumpHold: boolean;
  evaCameraYaw: number; // radians, camera heading in local east/north tangent frame
  evaSprint: boolean;   // Shift key sprint on foot
}

export interface HudPreferences {
  showChecklist: boolean;
  showControls: boolean;
  showPlanetLabels: boolean;
  minimalHud: boolean;
}

export interface StationConstructionState {
  planetId: PlanetId;
  position: Vec3Tuple;
  normal: Vec3Tuple;
  elapsedS: number;
  durationS: number;
  progress: number; // 0..1
  stage: 1 | 2 | 3 | 4;
  fastForward: boolean;
}

export interface StationLocation {
  position: Vec3Tuple;
  normal: Vec3Tuple;
}

export interface SavedShipCheckpoint {
  position: Vec3Tuple;
  velocity: Vec3Tuple;
  quaternion: [number, number, number, number];
  coreFuel: number;
  maxCoreFuel: number;
  boosterFuel: number;
  boostersAttached: boolean;
  boostersIgnited: boolean;
  fairingAttached: boolean;
  chuteState: ShipPhysicsState['chuteState'];
  legsDeployed: boolean;
  throttle: number;
  phase: FlightPhase;
  dominantPlanet: PlanetId | null;
  landedPlanet: PlanetId | null;
  lockedTarget: PlanetId | null;
  launchOrigin: PlanetId;
}

export interface SavedEvaCheckpoint {
  active: boolean;
  planetId: PlanetId | null;
  position: Vec3Tuple;
  headingYaw: number;
  jetpackFuel: number;
  flagPlanted: boolean;
  flagPosition: Vec3Tuple | null;
  flagNormal: Vec3Tuple | null;
}

export interface SaveProgress {
  mode: GameMode;
  difficulty: DifficultyId;
  resources: ResourceInventory;
  tripCargo: ResourceInventory;
  upgrades: UpgradeLevels;
  discoveredPlanets: PlanetId[];
  outposts: PlanetId[];
  flagsPlanted: PlanetId[];
  currentLaunchpad: PlanetId;
  totalLandings: number;
  pilot: PilotProfile;
  rocketDesign: RocketDesign;
  robots: Partial<Record<PlanetId, DeployedRobotState>>;
  controlsLearned: boolean;
  hudPreferences: HudPreferences;
}

export interface GameSaveSlot {
  id: string;
  name: string;
  mode: GameMode;
  createdAt: number;
  updatedAt: number;
  playTimeS: number;
  progress: SaveProgress;
  lastShip?: SavedShipCheckpoint;
  lastEva?: SavedEvaCheckpoint;
  activeConstruction?: StationConstructionState | null;
  stationLocations?: Partial<Record<PlanetId, StationLocation>>;
}
