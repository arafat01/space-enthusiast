import { MathUtils, Quaternion, Vector3 } from 'three';
import { DIFFICULTIES } from '../data/difficulty';
import {
  DEFAULT_PILOT_PROFILE,
  isValidCharacterSizeId,
  isValidOutfitId,
} from '../data/outfits';
import { PLANET_ORDER, PLANETS, RESOURCE_META } from '../data/planets';
import {
  getToySurfaceAnchor,
  ROBOT_CATALOG,
  ROBOT_TOY_ORDER,
  ROBOT_TOYS,
} from '../data/robots';
import { DEFAULT_ROCKET_DESIGN, sanitizeRocketDesign } from '../data/rocketDesign';
import {
  computeStationPerks,
  STATIONS,
  type AggregatedStationPerks,
} from '../data/stations';
import { canAfford, deductCost, getShipSpecs, UPGRADE_CATALOG } from '../data/upgrades';
import type {
  ApproachCheckpoint,
  BrakingZone,
  CameraMode,
  ControlInput,
  CrystalNode,
  DeployedRobotState,
  DifficultyId,
  EmoteId,
  EvaState,
  FailureReport,
  FlightPhase,
  GameMode,
  GameSaveSlot,
  HudAlert,
  HudPreferences,
  PilotProfile,
  PlanetId,
  RadarTelemetry,
  ResourceId,
  ResourceInventory,
  RobotCallState,
  RobotToyId,
  RocketDesign,
  SavedEvaCheckpoint,
  SavedShipCheckpoint,
  SaveProgress,
  ShipPhysicsState,
  StationConstructionState,
  StationLocation,
  ToyInteractionEvent,
  UpgradeKey,
  UpgradeLevels,
  Vec3Tuple,
} from '../types/game';
import {
  buildEvaTangentBasis,
  createInitialEvaState,
  spawnPlanetCrystals,
  stepEvaPhysics,
} from './evaPhysics';
import {
  BOOSTER_FUEL_MAX,
  BOOSTER_THRUST,
  computeShipMass,
  createInitialShipState,
  FIXED_DT,
  SHIP_HALF_HEIGHT,
  stepShipPhysics,
  toggleLandingLegs,
  triggerBoosterSeparation,
  triggerFairingSeparation,
  triggerParachute,
  type PhysicsEvent,
} from './physics';
import { computeRadarTelemetry } from './radar';

const SAVE_SLOTS_STORAGE_KEY = 'space_enthusiast_saves_v2';
const LEGACY_SAVE_STORAGE_KEY = 'space_enthusiast_save_v1';
const MAX_SAVE_SLOTS = 12;
const AUTO_SAVE_INTERVAL_S = 5.0;
const ALERT_TTL_S = 4.5;
const MAX_ALERTS = 4;

export type ScreenMode = 'TITLE' | 'PLAYING';

export type SoundEventType =
  | 'IGNITION'
  | 'BOOSTER_SEP'
  | 'FAIRING_SEP'
  | 'CHUTE_OPEN'
  | 'CHUTE_SHRED'
  | 'CHUTE_WARN'
  | 'LEGS_TOGGLE'
  | 'TOUCHDOWN_SAFE'
  | 'TOUCHDOWN_BOUNCE'
  | 'CRASH'
  | 'HEAT_WARN'
  | 'BRAKE_PREPARE'
  | 'BRAKE_NOW'
  | 'OVERSHOOT'
  | 'CRYSTAL_COLLECTED'
  | 'FLAG_PLANTED'
  | 'OUTPOST_BUILT'
  | 'UPGRADE_BOUGHT'
  | 'CHECKPOINT_SAVED'
  | 'ROBOT_CHIRP'
  | 'LASER_SHOT'
  | 'BOUNCE_PAD'
  | 'PARTY_FIREWORKS'
  | 'UI_CLICK';

export type SoundEventCallback = (event: SoundEventType) => void;
export type SnapshotListener = (snapshot: GameSnapshot) => void;

export interface DiscoveryBanner {
  planetId: PlanetId;
  planetName: string;
  bonusResource: ResourceId | null;
  bonusAmount: number;
}

export interface GameSnapshot {
  screen: ScreenMode;
  mode: GameMode;
  difficulty: DifficultyId;
  cameraMode: CameraMode;
  ship: ShipPhysicsState;
  radar: RadarTelemetry;
  eva: EvaState;
  crystals: CrystalNode[];
  resources: ResourceInventory;
  tripCargo: ResourceInventory;
  upgrades: UpgradeLevels;
  discoveredPlanets: PlanetId[];
  outposts: PlanetId[];
  flagsPlanted: PlanetId[];
  currentLaunchpad: PlanetId;
  totalLandings: number;
  alerts: HudAlert[];
  failure: FailureReport | null;
  checkpoint: ApproachCheckpoint | null;
  hangarOpen: boolean;
  radarGuideOpen: boolean;
  walkthroughOpen: boolean;
  pilotModalOpen: boolean;
  stationsModalOpen: boolean;
  saveManagerOpen: boolean;
  shipDesignerOpen: boolean;
  robotsModalOpen: boolean;
  paused: boolean;
  pilot: PilotProfile;
  rocketDesign: RocketDesign;
  robots: Partial<Record<PlanetId, DeployedRobotState>>;
  robotCall: RobotCallState | null;
  lastToyEvent: ToyInteractionEvent | null;
  controlsLearned: boolean;
  hudPreferences: HudPreferences;
  activeSlotId: string | null;
  saveSlots: GameSaveSlot[];
  activeConstruction: StationConstructionState | null;
  stationLocations: Partial<Record<PlanetId, StationLocation>>;
  stationPerks: AggregatedStationPerks;
  discoveryBanner: DiscoveryBanner | null;
  elapsedTime: number;
  isStrandedInSpace: boolean;
}

interface TimedAlert extends HudAlert {
  expiresAt: number;
}

function emptyInventory(): ResourceInventory {
  return { he3: 0, feIce: 0, sul: 0, ti: 0, ch4: 0 };
}

function sandboxInventory(): ResourceInventory {
  return { he3: 99, feIce: 99, sul: 99, ti: 99, ch4: 99 };
}

function emptyEvaState(): EvaState {
  return {
    active: false,
    planetId: null,
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    headingYaw: 0,
    jetpackFuel: 100,
    grounded: true,
    jetpackFiring: false,
    walking: false,
    miningNodeId: null,
    nearbyNodeId: null,
    nearbyToyId: null,
    nearShip: false,
    distanceToShip: 0,
    flagPlanted: false,
    flagPosition: null,
    flagNormal: null,
    activeEmote: null,
    emoteTimer: 0,
    emoteElapsed: 0,
  };
}

function defaultHudPreferences(): HudPreferences {
  return {
    showChecklist: false,
    showControls: true,
    showPlanetLabels: true,
    minimalHud: false,
  };
}

function createDefaultSave(
  mode: GameMode = 'campaign',
  difficulty: DifficultyId = 'normal',
  pilot?: PilotProfile,
  hudPreferences?: HudPreferences,
  controlsLearned = false,
  rocketDesign?: RocketDesign
): SaveProgress {
  if (mode === 'freeflight') {
    return {
      mode: 'freeflight',
      difficulty,
      resources: sandboxInventory(),
      tripCargo: emptyInventory(),
      upgrades: { fuel: 4, engines: 4, heatShield: 4, radar: 4, landing: 4 },
      discoveredPlanets: [...PLANET_ORDER],
      outposts: [...PLANET_ORDER],
      flagsPlanted: [],
      currentLaunchpad: 'earth',
      totalLandings: 0,
      pilot: pilot ? { ...pilot } : { ...DEFAULT_PILOT_PROFILE },
      rocketDesign: rocketDesign ? { ...rocketDesign } : { ...DEFAULT_ROCKET_DESIGN },
      robots: {
        earth: {
          planetId: 'earth',
          deployedAt: Date.now(),
          exploreElapsedS: 0,
          discoveredCount: 1,
          unreadFacts: 1,
          builtToys: [],
          buildingToyId: null,
          toyBuildElapsedS: 0,
          unreadBuilds: 0,
        },
      },
      controlsLearned,
      hudPreferences: hudPreferences ? { ...hudPreferences } : defaultHudPreferences(),
    };
  }

  return {
    mode: 'campaign',
    difficulty,
    resources: emptyInventory(),
    tripCargo: emptyInventory(),
    upgrades: {
      fuel: 1,
      engines: 1,
      heatShield: 1,
      radar: 1,
      landing: 1,
    },
    discoveredPlanets: ['earth'],
    outposts: ['earth'],
    flagsPlanted: [],
    currentLaunchpad: 'earth',
    totalLandings: 0,
    pilot: pilot ? { ...pilot } : { ...DEFAULT_PILOT_PROFILE },
    rocketDesign: rocketDesign ? { ...rocketDesign } : { ...DEFAULT_ROCKET_DESIGN },
    robots: {},
    controlsLearned,
    hudPreferences: hudPreferences ? { ...hudPreferences } : defaultHudPreferences(),
  };
}

function isValidPlanetId(value: unknown): value is PlanetId {
  return typeof value === 'string' && PLANET_ORDER.includes(value as PlanetId);
}

function isValidDifficulty(value: unknown): value is DifficultyId {
  return value === 'easy' || value === 'normal' || value === 'hard';
}

function isValidGameMode(value: unknown): value is GameMode {
  return value === 'campaign' || value === 'freeflight';
}

function isValidFlightPhase(value: unknown): value is FlightPhase {
  return (
    value === 'PRELAUNCH' ||
    value === 'LAUNCH' ||
    value === 'GRAVITY_TURN' ||
    value === 'BOOSTER_SEP' ||
    value === 'FAIRING_SEP' ||
    value === 'RADAR_CRUISE' ||
    value === 'RETRO_BRAKING' ||
    value === 'PARACHUTE_DEPLOY' ||
    value === 'LANDING_ROCKETS' ||
    value === 'EVA_SURFACE' ||
    value === 'FAILURE'
  );
}

function isValidChuteState(value: unknown): value is ShipPhysicsState['chuteState'] {
  return (
    value === 'STOWED' ||
    value === 'DEPLOYING' ||
    value === 'OPEN' ||
    value === 'DESTROYED'
  );
}

function sanitizeVec3(raw: unknown, fallback: Vec3Tuple = { x: 0, y: 0, z: 0 }): Vec3Tuple {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const rec = raw as Record<string, unknown>;
  const x = typeof rec.x === 'number' && Number.isFinite(rec.x) ? rec.x : fallback.x;
  const y = typeof rec.y === 'number' && Number.isFinite(rec.y) ? rec.y : fallback.y;
  const z = typeof rec.z === 'number' && Number.isFinite(rec.z) ? rec.z : fallback.z;
  return { x, y, z };
}

function sanitizeQuat(raw: unknown): [number, number, number, number] {
  if (!Array.isArray(raw) || raw.length !== 4) return [0, 0, 0, 1];
  const nums = raw.map((n, i) =>
    typeof n === 'number' && Number.isFinite(n) ? n : i === 3 ? 1 : 0
  );
  const q = new Quaternion(nums[0], nums[1], nums[2], nums[3]);
  if (q.lengthSq() < 1e-6) return [0, 0, 0, 1];
  q.normalize();
  return [q.x, q.y, q.z, q.w];
}

function sanitizeInventory(raw: unknown): ResourceInventory {
  const inv = emptyInventory();
  if (!raw || typeof raw !== 'object') return inv;
  const rec = raw as Record<string, unknown>;
  for (const key of Object.keys(inv) as ResourceId[]) {
    const val = rec[key];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      inv[key] = Math.floor(val);
    }
  }
  return inv;
}

function sanitizeUpgrades(raw: unknown): UpgradeLevels {
  const base: UpgradeLevels = { fuel: 1, engines: 1, heatShield: 1, radar: 1, landing: 1 };
  if (!raw || typeof raw !== 'object') return base;
  const rec = raw as Record<string, unknown>;
  for (const key of Object.keys(base) as UpgradeKey[]) {
    const val = rec[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      base[key] = Math.min(4, Math.max(1, Math.floor(val)));
    }
  }
  return base;
}

function sanitizePilotProfile(raw: unknown): PilotProfile {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PILOT_PROFILE };
  }
  const rec = raw as Record<string, unknown>;
  const rawNick = typeof rec.nickname === 'string' ? rec.nickname.trim().slice(0, 24) : '';
  return {
    nickname: rawNick.length > 0 ? rawNick : DEFAULT_PILOT_PROFILE.nickname,
    outfitId: isValidOutfitId(rec.outfitId) ? rec.outfitId : DEFAULT_PILOT_PROFILE.outfitId,
    sizeId: isValidCharacterSizeId(rec.sizeId) ? rec.sizeId : DEFAULT_PILOT_PROFILE.sizeId,
  };
}

function sanitizeHudPreferences(raw: unknown, controlsLearned: boolean): HudPreferences {
  const base = defaultHudPreferences();
  base.showControls = !controlsLearned;
  if (!raw || typeof raw !== 'object') return base;
  const rec = raw as Record<string, unknown>;
  return {
    showChecklist: typeof rec.showChecklist === 'boolean' ? rec.showChecklist : base.showChecklist,
    showControls: typeof rec.showControls === 'boolean' ? rec.showControls : base.showControls,
    showPlanetLabels:
      typeof rec.showPlanetLabels === 'boolean' ? rec.showPlanetLabels : base.showPlanetLabels,
    minimalHud: typeof rec.minimalHud === 'boolean' ? rec.minimalHud : base.minimalHud,
  };
}

function isValidToyId(value: unknown): value is RobotToyId {
  return typeof value === 'string' && ROBOT_TOY_ORDER.includes(value as RobotToyId);
}

function sanitizeDeployedRobots(
  raw: unknown
): Partial<Record<PlanetId, DeployedRobotState>> {
  const out: Partial<Record<PlanetId, DeployedRobotState>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const rec = raw as Record<string, unknown>;
  for (const id of PLANET_ORDER) {
    const entry = rec[id];
    if (!entry || typeof entry !== 'object') continue;
    const r = entry as Record<string, unknown>;
    const maxFacts = ROBOT_CATALOG[id].factsEn.length;
    const deployedAt =
      typeof r.deployedAt === 'number' && Number.isFinite(r.deployedAt)
        ? r.deployedAt
        : Date.now();
    const exploreElapsedS =
      typeof r.exploreElapsedS === 'number' && Number.isFinite(r.exploreElapsedS)
        ? Math.max(0, r.exploreElapsedS)
        : 0;
    const discoveredCount =
      typeof r.discoveredCount === 'number' && Number.isFinite(r.discoveredCount)
        ? MathUtils.clamp(Math.floor(r.discoveredCount), 1, maxFacts)
        : 1;
    const unreadFacts =
      typeof r.unreadFacts === 'number' && Number.isFinite(r.unreadFacts)
        ? MathUtils.clamp(Math.floor(r.unreadFacts), 0, discoveredCount)
        : 0;

    const builtToys: RobotToyId[] = Array.isArray(r.builtToys)
      ? Array.from(new Set(r.builtToys.filter(isValidToyId)))
      : [];
    let buildingToyId: RobotToyId | null =
      isValidToyId(r.buildingToyId) && !builtToys.includes(r.buildingToyId)
        ? r.buildingToyId
        : null;
    const toyBuildElapsedS =
      typeof r.toyBuildElapsedS === 'number' && Number.isFinite(r.toyBuildElapsedS)
        ? Math.max(0, r.toyBuildElapsedS)
        : 0;
    const unreadBuilds =
      typeof r.unreadBuilds === 'number' && Number.isFinite(r.unreadBuilds)
        ? MathUtils.clamp(Math.floor(r.unreadBuilds), 0, builtToys.length)
        : 0;

    // Auto-start next toy build if an older save already unlocked all 6 facts
    if (
      discoveredCount >= maxFacts &&
      builtToys.length < ROBOT_TOY_ORDER.length &&
      buildingToyId === null
    ) {
      buildingToyId = ROBOT_TOY_ORDER.find((t) => !builtToys.includes(t)) ?? null;
    }

    out[id] = {
      planetId: id,
      deployedAt,
      exploreElapsedS,
      discoveredCount,
      unreadFacts,
      builtToys,
      buildingToyId,
      toyBuildElapsedS,
      unreadBuilds,
    };
  }
  return out;
}

function cloneRobotsMap(
  robots: Partial<Record<PlanetId, DeployedRobotState>>
): Partial<Record<PlanetId, DeployedRobotState>> {
  const out: Partial<Record<PlanetId, DeployedRobotState>> = {};
  for (const id of PLANET_ORDER) {
    const r = robots[id];
    if (r) {
      out[id] = {
        ...r,
        builtToys: [...r.builtToys],
      };
    }
  }
  return out;
}

function sanitizeSaveProgress(raw: unknown): SaveProgress {
  if (!raw || typeof raw !== 'object') return createDefaultSave();
  const parsed = raw as Record<string, unknown>;
  const mode: GameMode = isValidGameMode(parsed.mode) ? parsed.mode : 'campaign';

  const outposts: PlanetId[] = Array.isArray(parsed.outposts)
    ? Array.from(new Set(parsed.outposts.filter(isValidPlanetId)))
    : ['earth'];
  if (!outposts.includes('earth')) outposts.unshift('earth');

  const discoveredPlanets: PlanetId[] = Array.isArray(parsed.discoveredPlanets)
    ? Array.from(new Set(parsed.discoveredPlanets.filter(isValidPlanetId)))
    : ['earth'];
  if (!discoveredPlanets.includes('earth')) discoveredPlanets.unshift('earth');

  const flagsPlanted: PlanetId[] = Array.isArray(parsed.flagsPlanted)
    ? Array.from(new Set(parsed.flagsPlanted.filter(isValidPlanetId)))
    : [];

  const currentLaunchpad: PlanetId =
    isValidPlanetId(parsed.currentLaunchpad) && outposts.includes(parsed.currentLaunchpad)
      ? parsed.currentLaunchpad
      : 'earth';

  const controlsLearned =
    typeof parsed.controlsLearned === 'boolean' ? parsed.controlsLearned : false;

  return {
    mode,
    difficulty: isValidDifficulty(parsed.difficulty) ? parsed.difficulty : 'normal',
    resources: sanitizeInventory(parsed.resources),
    tripCargo: sanitizeInventory(parsed.tripCargo),
    upgrades: sanitizeUpgrades(parsed.upgrades),
    discoveredPlanets,
    outposts,
    flagsPlanted,
    currentLaunchpad,
    totalLandings:
      typeof parsed.totalLandings === 'number' && Number.isFinite(parsed.totalLandings)
        ? Math.max(0, Math.floor(parsed.totalLandings))
        : 0,
    pilot: sanitizePilotProfile(parsed.pilot),
    rocketDesign: sanitizeRocketDesign(parsed.rocketDesign),
    robots: sanitizeDeployedRobots(parsed.robots),
    controlsLearned,
    hudPreferences: sanitizeHudPreferences(parsed.hudPreferences, controlsLearned),
  };
}

function sanitizeSavedShip(raw: unknown): SavedShipCheckpoint | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  if (!rec.position || typeof rec.position !== 'object') return undefined;

  const launchOrigin: PlanetId = isValidPlanetId(rec.launchOrigin) ? rec.launchOrigin : 'earth';
  return {
    position: sanitizeVec3(rec.position),
    velocity: sanitizeVec3(rec.velocity),
    quaternion: sanitizeQuat(rec.quaternion),
    coreFuel:
      typeof rec.coreFuel === 'number' && Number.isFinite(rec.coreFuel)
        ? Math.max(0, rec.coreFuel)
        : 14,
    maxCoreFuel:
      typeof rec.maxCoreFuel === 'number' && Number.isFinite(rec.maxCoreFuel)
        ? Math.max(1, rec.maxCoreFuel)
        : 14,
    boosterFuel:
      typeof rec.boosterFuel === 'number' && Number.isFinite(rec.boosterFuel)
        ? Math.max(0, rec.boosterFuel)
        : 0,
    boostersAttached: Boolean(rec.boostersAttached),
    boostersIgnited: Boolean(rec.boostersIgnited),
    fairingAttached: Boolean(rec.fairingAttached),
    chuteState: isValidChuteState(rec.chuteState) ? rec.chuteState : 'STOWED',
    legsDeployed: typeof rec.legsDeployed === 'boolean' ? rec.legsDeployed : true,
    throttle:
      typeof rec.throttle === 'number' && Number.isFinite(rec.throttle)
        ? MathUtils.clamp(rec.throttle, 0, 1)
        : 0,
    phase: isValidFlightPhase(rec.phase) ? rec.phase : 'PRELAUNCH',
    dominantPlanet: isValidPlanetId(rec.dominantPlanet) ? rec.dominantPlanet : null,
    landedPlanet: isValidPlanetId(rec.landedPlanet) ? rec.landedPlanet : null,
    lockedTarget: isValidPlanetId(rec.lockedTarget) ? rec.lockedTarget : null,
    launchOrigin,
  };
}

function sanitizeSavedEva(raw: unknown): SavedEvaCheckpoint | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const active = Boolean(rec.active);
  const planetId = isValidPlanetId(rec.planetId) ? rec.planetId : null;
  if (!active || !planetId) return undefined;
  return {
    active: true,
    planetId,
    position: sanitizeVec3(rec.position),
    headingYaw:
      typeof rec.headingYaw === 'number' && Number.isFinite(rec.headingYaw) ? rec.headingYaw : 0,
    jetpackFuel:
      typeof rec.jetpackFuel === 'number' && Number.isFinite(rec.jetpackFuel)
        ? MathUtils.clamp(rec.jetpackFuel, 0, 100)
        : 100,
    flagPlanted: Boolean(rec.flagPlanted),
    flagPosition: rec.flagPosition ? sanitizeVec3(rec.flagPosition) : null,
    flagNormal: rec.flagNormal ? sanitizeVec3(rec.flagNormal, { x: 0, y: 1, z: 0 }) : null,
  };
}

function sanitizeConstruction(raw: unknown): StationConstructionState | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (!isValidPlanetId(rec.planetId)) return null;
  const durationS =
    typeof rec.durationS === 'number' && Number.isFinite(rec.durationS) && rec.durationS > 0
      ? rec.durationS
      : Math.max(1, STATIONS[rec.planetId].buildDurationS);
  const elapsedS =
    typeof rec.elapsedS === 'number' && Number.isFinite(rec.elapsedS)
      ? MathUtils.clamp(rec.elapsedS, 0, durationS)
      : 0;
  const progress = MathUtils.clamp(elapsedS / durationS, 0, 1);
  const stage: 1 | 2 | 3 | 4 =
    progress < 0.25 ? 1 : progress < 0.55 ? 2 : progress < 0.85 ? 3 : 4;
  return {
    planetId: rec.planetId,
    position: sanitizeVec3(rec.position),
    normal: sanitizeVec3(rec.normal, { x: 0, y: 1, z: 0 }),
    elapsedS,
    durationS,
    progress,
    stage,
    fastForward: Boolean(rec.fastForward),
  };
}

function sanitizeStationLocations(raw: unknown): Partial<Record<PlanetId, StationLocation>> {
  const out: Partial<Record<PlanetId, StationLocation>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const rec = raw as Record<string, unknown>;
  for (const id of PLANET_ORDER) {
    const loc = rec[id];
    if (loc && typeof loc === 'object') {
      const lrec = loc as Record<string, unknown>;
      if (lrec.position && lrec.normal) {
        out[id] = {
          position: sanitizeVec3(lrec.position),
          normal: sanitizeVec3(lrec.normal, { x: 0, y: 1, z: 0 }),
        };
      }
    }
  }
  return out;
}

function generateSlotId(): string {
  return `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeSaveSlot(raw: unknown): GameSaveSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (!rec.progress || typeof rec.progress !== 'object') return null;

  const progress = sanitizeSaveProgress(rec.progress);
  const mode: GameMode = isValidGameMode(rec.mode) ? rec.mode : progress.mode;
  progress.mode = mode;

  const now = Date.now();
  const createdAt =
    typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : now;
  const updatedAt =
    typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : now;
  const playTimeS =
    typeof rec.playTimeS === 'number' && Number.isFinite(rec.playTimeS) && rec.playTimeS >= 0
      ? rec.playTimeS
      : 0;
  const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 40) : '';
  const id =
    typeof rec.id === 'string' && rec.id.trim().length > 0 ? rec.id.trim() : generateSlotId();

  return {
    id,
    name: rawName.length > 0 ? rawName : mode === 'freeflight' ? 'Free Flight' : 'Campaign',
    mode,
    createdAt,
    updatedAt,
    playTimeS,
    progress,
    lastShip: sanitizeSavedShip(rec.lastShip),
    lastEva: sanitizeSavedEva(rec.lastEva),
    activeConstruction: sanitizeConstruction(rec.activeConstruction),
    stationLocations: sanitizeStationLocations(rec.stationLocations),
  };
}

function sortAndTrimSlots(slots: GameSaveSlot[]): GameSaveSlot[] {
  return [...slots]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVE_SLOTS);
}

function loadSaveSlotsFromStorage(): GameSaveSlot[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const rawV2 = window.localStorage.getItem(SAVE_SLOTS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        const clean = parsed
          .map((item) => sanitizeSaveSlot(item))
          .filter((item): item is GameSaveSlot => item !== null);
        if (clean.length > 0) {
          return sortAndTrimSlots(clean);
        }
      }
    }

    // Automatic migration from legacy single-slot v1 save
    const rawV1 = window.localStorage.getItem(LEGACY_SAVE_STORAGE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      const progress = sanitizeSaveProgress(parsedV1);
      const now = Date.now();
      const migrated: GameSaveSlot = {
        id: 'slot_legacy_1',
        name: 'Campaign #1',
        mode: progress.mode,
        createdAt: now,
        updatedAt: now,
        playTimeS: 0,
        progress,
        activeConstruction: null,
        stationLocations: {},
      };
      persistSaveSlotsToStorage([migrated]);
      return [migrated];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function persistSaveSlotsToStorage(slots: GameSaveSlot[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVE_SLOTS_STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota or private-browsing write errors
  }
}

function encodeBase64Utf8(json: string): string {
  if (typeof btoa === 'function') {
    return btoa(unescape(encodeURIComponent(json)));
  }
  return json;
}

function decodeBase64Utf8(encoded: string): string {
  if (typeof atob === 'function') {
    return decodeURIComponent(escape(atob(encoded)));
  }
  return encoded;
}

function cloneShipState(ship: ShipPhysicsState): ShipPhysicsState {
  return {
    ...ship,
    position: { ...ship.position },
    velocity: { ...ship.velocity },
    quaternion: [ship.quaternion[0], ship.quaternion[1], ship.quaternion[2], ship.quaternion[3]],
    angularVelocity: { ...ship.angularVelocity },
    detachedParts: ship.detachedParts.map((part) => ({
      ...part,
      position: { ...part.position },
      velocity: { ...part.velocity },
      quaternion: [part.quaternion[0], part.quaternion[1], part.quaternion[2], part.quaternion[3]],
      angularVelocity: { ...part.angularVelocity },
    })),
  };
}

function serializeShipCheckpoint(ship: ShipPhysicsState): SavedShipCheckpoint {
  return {
    position: { ...ship.position },
    velocity: { ...ship.velocity },
    quaternion: [ship.quaternion[0], ship.quaternion[1], ship.quaternion[2], ship.quaternion[3]],
    coreFuel: ship.coreFuel,
    maxCoreFuel: ship.maxCoreFuel,
    boosterFuel: ship.boosterFuel,
    boostersAttached: ship.boostersAttached,
    boostersIgnited: ship.boostersIgnited,
    fairingAttached: ship.fairingAttached,
    chuteState: ship.chuteState,
    legsDeployed: ship.legsDeployed,
    throttle: ship.throttle,
    phase: ship.phase === 'FAILURE' ? 'PRELAUNCH' : ship.phase,
    dominantPlanet: ship.dominantPlanet,
    landedPlanet: ship.landedPlanet,
    lockedTarget: ship.lockedTarget,
    launchOrigin: ship.launchOrigin,
  };
}

function serializeEvaCheckpoint(eva: EvaState): SavedEvaCheckpoint | undefined {
  if (!eva.active || !eva.planetId) return undefined;
  return {
    active: true,
    planetId: eva.planetId,
    position: { ...eva.position },
    headingYaw: eva.headingYaw,
    jetpackFuel: eva.jetpackFuel,
    flagPlanted: eva.flagPlanted,
    flagPosition: eva.flagPosition ? { ...eva.flagPosition } : null,
    flagNormal: eva.flagNormal ? { ...eva.flagNormal } : null,
  };
}

function reconstructShipFromCheckpoint(
  cp: SavedShipCheckpoint,
  upgrades: UpgradeLevels,
  difficulty: DifficultyId,
  stationPerks: AggregatedStationPerks
): ShipPhysicsState {
  const base = createInitialShipState(
    cp.launchOrigin,
    upgrades,
    cp.lockedTarget,
    stationPerks
  );
  const specs = getShipSpecs(upgrades);
  const effectiveMaxQ =
    difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;
  const maxCoreFuel = specs.fuel.mass * stationPerks.fuelMult;
  const maxTemperature = specs.heatShield.tMax + stationPerks.heatLimitBonusK;

  const posVec = new Vector3(cp.position.x, cp.position.y, cp.position.z);
  const velVec = new Vector3(cp.velocity.x, cp.velocity.y, cp.velocity.z);
  const q = new Quaternion(
    cp.quaternion[0],
    cp.quaternion[1],
    cp.quaternion[2],
    cp.quaternion[3]
  ).normalize();

  let domPlanetId = cp.dominantPlanet;
  if (!domPlanetId) {
    for (const id of PLANET_ORDER) {
      const p = PLANETS[id];
      const d = Math.hypot(
        posVec.x - p.position.x,
        posVec.y - p.position.y,
        posVec.z - p.position.z
      );
      if (d <= p.soiRadius) {
        domPlanetId = id;
        break;
      }
    }
  }

  let altitude = 99999;
  let verticalSpeed = 0;
  let horizontalSpeed = 0;
  let tiltDeg = 0;
  let ambientTemp = 250;

  if (domPlanetId) {
    const p = PLANETS[domPlanetId];
    ambientTemp = p.ambientTemp;
    const rel = new Vector3(
      posVec.x - p.position.x,
      posVec.y - p.position.y,
      posVec.z - p.position.z
    );
    const r = rel.length();
    const up = r > 1e-5 ? rel.divideScalar(r) : new Vector3(0, 1, 0);
    altitude = Math.max(0, r - p.radius - SHIP_HALF_HEIGHT);
    verticalSpeed = velVec.dot(up);
    horizontalSpeed = velVec.clone().addScaledVector(up, -verticalSpeed).length();
    const nose = new Vector3(0, 1, 0).applyQuaternion(q).normalize();
    tiltDeg = MathUtils.radToDeg(Math.acos(MathUtils.clamp(nose.dot(up), -1, 1)));
  }

  const coreFuel = Math.min(maxCoreFuel, Math.max(0, cp.coreFuel));
  const restored: ShipPhysicsState = {
    ...base,
    position: { ...cp.position },
    velocity: { ...cp.velocity },
    quaternion: [q.x, q.y, q.z, q.w],
    angularVelocity: { x: 0, y: 0, z: 0 },
    coreFuel,
    maxCoreFuel,
    boosterFuel: Math.min(BOOSTER_FUEL_MAX, Math.max(0, cp.boosterFuel)),
    boostersAttached: cp.boostersAttached,
    boostersIgnited: cp.boostersIgnited,
    fairingAttached: cp.fairingAttached,
    chuteState: cp.chuteState,
    chuteInflate: cp.chuteState === 'OPEN' ? 1 : 0,
    legsDeployed: cp.legsDeployed,
    throttle: cp.throttle,
    temperature: ambientTemp,
    maxTemperature,
    maxSafeQ: effectiveMaxQ,
    altitude,
    verticalSpeed,
    horizontalSpeed,
    tiltDeg,
    speed: velVec.length(),
    phase: cp.phase,
    dominantPlanet: domPlanetId,
    landedPlanet: cp.landedPlanet,
    lockedTarget: cp.lockedTarget,
    launchOrigin: cp.launchOrigin,
    detachedParts: [],
  };
  restored.totalMass = computeShipMass(restored);
  return restored;
}

function pickDefaultTarget(origin: PlanetId): PlanetId {
  switch (origin) {
    case 'earth':
      return 'moon';
    case 'moon':
      return 'mars';
    case 'mars':
      return 'titan';
    case 'venus':
      return 'mercury';
    case 'mercury':
      return 'venus';
    case 'titan':
      return 'earth';
  }
}

function combineInventories(a: ResourceInventory, b: ResourceInventory): ResourceInventory {
  return {
    he3: a.he3 + b.he3,
    feIce: a.feIce + b.feIce,
    sul: a.sul + b.sul,
    ti: a.ti + b.ti,
    ch4: a.ch4 + b.ch4,
  };
}

function hasAnyCargo(inv: ResourceInventory): boolean {
  return inv.he3 > 0 || inv.feIce > 0 || inv.sul > 0 || inv.ti > 0 || inv.ch4 > 0;
}

export function createEmptyControlInput(): ControlInput {
  return {
    pitch: 0,
    yaw: 0,
    roll: 0,
    throttleUp: false,
    throttleDown: false,
    throttleOverride: null,
    brakeHold: false,
    evaMoveX: 0,
    evaMoveZ: 0,
    evaJumpHold: false,
    evaCameraYaw: 0,
    evaSprint: false,
  };
}

export class GameController {
  private listeners = new Set<SnapshotListener>();
  private soundListeners = new Set<SoundEventCallback>();

  private screen: ScreenMode = 'TITLE';
  private mode: GameMode = 'campaign';
  private difficulty: DifficultyId;
  private cameraMode: CameraMode = 'CHASE';
  private ship: ShipPhysicsState;
  private radar: RadarTelemetry;
  private eva: EvaState = emptyEvaState();
  private crystals: CrystalNode[] = [];
  private landedCrystalsPlanet: PlanetId | null = null;
  private currentLandingFlag: { position: Vec3Tuple; normal: Vec3Tuple } | null = null;

  private resources: ResourceInventory;
  private tripCargo: ResourceInventory;
  private upgrades: UpgradeLevels;
  private discoveredPlanets: PlanetId[];
  private outposts: PlanetId[];
  private flagsPlanted: PlanetId[];
  private currentLaunchpad: PlanetId;
  private totalLandings: number;

  private saveSlots: GameSaveSlot[] = [];
  private activeSlotId: string | null = null;
  private playTimeS = 0;
  private autoSaveTimer = 0;

  private activeConstruction: StationConstructionState | null = null;
  private stationLocations: Partial<Record<PlanetId, StationLocation>> = {};

  private timedAlerts: TimedAlert[] = [];
  private alertSeq = 0;
  private failure: FailureReport | null = null;
  private checkpoint: ApproachCheckpoint | null = null;
  private hangarOpen = false;
  private radarGuideOpen = false;
  private walkthroughOpen = false;
  private pilotModalOpen = false;
  private stationsModalOpen = false;
  private saveManagerOpen = false;
  private shipDesignerOpen = false;
  private robotsModalOpen = false;
  private paused = false;
  private pilot: PilotProfile;
  private rocketDesign: RocketDesign;
  private robots: Partial<Record<PlanetId, DeployedRobotState>>;
  private robotCall: RobotCallState | null = null;
  private lastToyEvent: ToyInteractionEvent | null = null;
  private toyEventNonce = 0;
  private controlsLearned: boolean;
  private hudPreferences: HudPreferences;
  private discoveryBanner: DiscoveryBanner | null = null;

  private elapsedTime = 0;
  private accumulator = 0;
  private activeFlightTimeS = 0;
  private hasLaunched = false;
  private hasSteered = false;
  private hasThrottled = false;
  private manualShowControlsOverride = false;
  private strandedTimer = 0;
  private isStrandedInSpace = false;
  private lastBrakingZone: BrakingZone = 'CRUISE';
  private lastEvaToggleAt = 0;
  private cachedSnapshot: GameSnapshot;

  constructor() {
    this.saveSlots = loadSaveSlotsFromStorage();
    const initialSlot = this.saveSlots[0] ?? null;
    const saved = initialSlot ? initialSlot.progress : createDefaultSave();

    this.activeSlotId = initialSlot ? initialSlot.id : null;
    this.playTimeS = initialSlot ? initialSlot.playTimeS : 0;
    this.activeConstruction = initialSlot?.activeConstruction
      ? { ...initialSlot.activeConstruction }
      : null;
    this.stationLocations = initialSlot?.stationLocations
      ? { ...initialSlot.stationLocations }
      : {};

    this.mode = saved.mode;
    this.difficulty = saved.difficulty;
    this.resources = { ...saved.resources };
    this.tripCargo = { ...saved.tripCargo };
    this.upgrades = { ...saved.upgrades };
    this.discoveredPlanets = [...saved.discoveredPlanets];
    this.outposts = [...saved.outposts];
    this.flagsPlanted = [...saved.flagsPlanted];
    this.currentLaunchpad = saved.currentLaunchpad;
    this.totalLandings = saved.totalLandings;
    this.pilot = { ...saved.pilot };
    this.rocketDesign = { ...saved.rocketDesign };
    this.robots = cloneRobotsMap(saved.robots);
    this.controlsLearned = saved.controlsLearned;
    this.hudPreferences = { ...saved.hudPreferences };

    const perks = this.getStationPerks();
    const initialTarget = pickDefaultTarget(this.currentLaunchpad);
    this.ship = createInitialShipState(
      this.currentLaunchpad,
      this.upgrades,
      initialTarget,
      perks,
      this.stationLocations[this.currentLaunchpad]
    );
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      perks
    );
    this.cachedSnapshot = this.buildSnapshot();
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onSoundEvent(cb: SoundEventCallback): () => void {
    this.soundListeners.add(cb);
    return () => {
      this.soundListeners.delete(cb);
    };
  }

  getSnapshot(): GameSnapshot {
    return this.cachedSnapshot;
  }

  private getStationPerks(): AggregatedStationPerks {
    return computeStationPerks(this.outposts);
  }

  private emitSound(event: SoundEventType): void {
    for (const cb of this.soundListeners) {
      cb(event);
    }
  }

  private pushAlert(
    severity: HudAlert['severity'],
    title: string,
    detail?: string,
    ttl = ALERT_TTL_S
  ): void {
    const now = this.elapsedTime;
    const existingIdx = this.timedAlerts.findIndex((a) => a.title === title);
    const nextAlert: TimedAlert = {
      id: `alert_${++this.alertSeq}`,
      severity,
      title,
      detail,
      expiresAt: now + ttl,
    };

    if (existingIdx >= 0) {
      this.timedAlerts[existingIdx] = nextAlert;
    } else {
      this.timedAlerts = [...this.timedAlerts, nextAlert].slice(-MAX_ALERTS);
    }
  }

  private pruneAlerts(): boolean {
    const before = this.timedAlerts.length;
    if (before === 0) return false;
    this.timedAlerts = this.timedAlerts.filter((a) => a.expiresAt > this.elapsedTime);
    return this.timedAlerts.length !== before;
  }

  private buildSnapshot(): GameSnapshot {
    const stationPerks = this.getStationPerks();
    return {
      screen: this.screen,
      mode: this.mode,
      difficulty: this.difficulty,
      cameraMode: this.cameraMode,
      ship: this.ship,
      radar: this.radar,
      eva: this.eva,
      crystals: this.crystals,
      resources: { ...this.resources },
      tripCargo: { ...this.tripCargo },
      upgrades: { ...this.upgrades },
      discoveredPlanets: [...this.discoveredPlanets],
      outposts: [...this.outposts],
      flagsPlanted: [...this.flagsPlanted],
      currentLaunchpad: this.currentLaunchpad,
      totalLandings: this.totalLandings,
      alerts: this.timedAlerts.map(({ id, severity, title, detail }) => ({
        id,
        severity,
        title,
        detail,
      })),
      failure: this.failure,
      checkpoint: this.checkpoint,
      hangarOpen: this.hangarOpen,
      radarGuideOpen: this.radarGuideOpen,
      walkthroughOpen: this.walkthroughOpen,
      pilotModalOpen: this.pilotModalOpen,
      stationsModalOpen: this.stationsModalOpen,
      saveManagerOpen: this.saveManagerOpen,
      shipDesignerOpen: this.shipDesignerOpen,
      robotsModalOpen: this.robotsModalOpen,
      paused: this.paused,
      pilot: { ...this.pilot },
      rocketDesign: { ...this.rocketDesign },
      robots: cloneRobotsMap(this.robots),
      robotCall: this.robotCall ? { ...this.robotCall } : null,
      lastToyEvent: this.lastToyEvent ? { ...this.lastToyEvent, aimDir: { ...this.lastToyEvent.aimDir } } : null,
      controlsLearned: this.controlsLearned,
      hudPreferences: { ...this.hudPreferences },
      activeSlotId: this.activeSlotId,
      saveSlots: this.saveSlots,
      activeConstruction: this.activeConstruction ? { ...this.activeConstruction } : null,
      stationLocations: { ...this.stationLocations },
      stationPerks,
      discoveryBanner: this.discoveryBanner,
      elapsedTime: this.elapsedTime,
      isStrandedInSpace: this.isStrandedInSpace,
    };
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.cachedSnapshot);
    }
  }

  private currentProgressPayload(): SaveProgress {
    return {
      mode: this.mode,
      difficulty: this.difficulty,
      resources: { ...this.resources },
      tripCargo: { ...this.tripCargo },
      upgrades: { ...this.upgrades },
      discoveredPlanets: [...this.discoveredPlanets],
      outposts: [...this.outposts],
      flagsPlanted: [...this.flagsPlanted],
      currentLaunchpad: this.currentLaunchpad,
      totalLandings: this.totalLandings,
      pilot: { ...this.pilot },
      rocketDesign: { ...this.rocketDesign },
      robots: cloneRobotsMap(this.robots),
      controlsLearned: this.controlsLearned,
      hudPreferences: { ...this.hudPreferences },
    };
  }

  private saveProgress(): void {
    const progress = this.currentProgressPayload();
    const now = Date.now();

    if (!this.activeSlotId) {
      // Ensure we always have a slot when saving an active run
      if (this.screen !== 'PLAYING' && this.saveSlots.length === 0) {
        return;
      }
      const nextNum = this.saveSlots.length + 1;
      const newSlot: GameSaveSlot = {
        id: generateSlotId(),
        name: this.mode === 'freeflight' ? `Free Flight #${nextNum}` : `Campaign #${nextNum}`,
        mode: this.mode,
        createdAt: now,
        updatedAt: now,
        playTimeS: this.playTimeS,
        progress,
        lastShip:
          this.screen === 'PLAYING' && this.failure === null
            ? serializeShipCheckpoint(this.ship)
            : undefined,
        lastEva:
          this.screen === 'PLAYING' && this.failure === null
            ? serializeEvaCheckpoint(this.eva)
            : undefined,
        activeConstruction: this.activeConstruction ? { ...this.activeConstruction } : null,
        stationLocations: { ...this.stationLocations },
      };
      this.activeSlotId = newSlot.id;
      this.saveSlots = sortAndTrimSlots([newSlot, ...this.saveSlots]);
      persistSaveSlotsToStorage(this.saveSlots);
      return;
    }

    const idx = this.saveSlots.findIndex((s) => s.id === this.activeSlotId);
    const existing = idx >= 0 ? this.saveSlots[idx] : null;
    const updatedSlot: GameSaveSlot = {
      id: this.activeSlotId,
      name:
        existing?.name ??
        (this.mode === 'freeflight' ? 'Free Flight #1' : 'Campaign #1'),
      mode: this.mode,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      playTimeS: this.playTimeS,
      progress,
      lastShip:
        this.screen === 'PLAYING' && this.failure === null
          ? serializeShipCheckpoint(this.ship)
          : existing?.lastShip,
      lastEva:
        this.screen === 'PLAYING' && this.failure === null
          ? serializeEvaCheckpoint(this.eva)
          : existing?.lastEva,
      activeConstruction: this.activeConstruction ? { ...this.activeConstruction } : null,
      stationLocations: { ...this.stationLocations },
    };

    const nextSlots =
      idx >= 0
        ? this.saveSlots.map((s, i) => (i === idx ? updatedSlot : s))
        : [updatedSlot, ...this.saveSlots];

    this.saveSlots = sortAndTrimSlots(nextSlots);
    persistSaveSlotsToStorage(this.saveSlots);
  }

  private closeAllModals(): void {
    this.hangarOpen = false;
    this.radarGuideOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
    this.stationsModalOpen = false;
    this.saveManagerOpen = false;
    this.shipDesignerOpen = false;
    this.robotsModalOpen = false;
  }

  private applyDifficultySpecToShip(): void {
    const specs = getShipSpecs(this.upgrades);
    const perks = this.getStationPerks();
    const effectiveMaxQ =
      this.difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;
    const maxCoreFuel = specs.fuel.mass * perks.fuelMult;
    const maxTemperature = specs.heatShield.tMax + perks.heatLimitBonusK;
    this.ship = {
      ...this.ship,
      maxCoreFuel,
      coreFuel: Math.min(this.ship.coreFuel, maxCoreFuel),
      maxTemperature,
      maxSafeQ: effectiveMaxQ,
    };
  }

  private bankTripCargo(announce = true): boolean {
    if (!hasAnyCargo(this.tripCargo)) return false;
    this.resources = combineInventories(this.resources, this.tripCargo);
    this.tripCargo = emptyInventory();
    if (announce) {
      this.pushAlert('success', 'CARGO BANKED', 'Collected minerals stored in Hangar inventory.');
    }
    return true;
  }

  private restageShipAtCurrentPad(planetId: PlanetId): void {
    const specs = getShipSpecs(this.upgrades);
    const perks = this.getStationPerks();
    const planet = PLANETS[planetId];
    const effectiveMaxQ =
      this.difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;
    const maxCoreFuel = specs.fuel.mass * perks.fuelMult;
    const maxTemperature = specs.heatShield.tMax + perks.heatLimitBonusK;

    const restaged: ShipPhysicsState = {
      ...this.ship,
      coreFuel: maxCoreFuel,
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
      maxSafeQ: effectiveMaxQ,
      landedPlanet: planetId,
      launchOrigin: planetId,
    };
    restaged.totalMass = computeShipMass(restaged);
    this.ship = restaged;
  }

  /**
   * Transports and docks the rocket onto the built Space Station's circular launchpad deck
   * (using the custom built stationLocations[planetId] if present, or default +Y pole station),
   * aligned perpendicular to the planet surface, refueled & restaged.
   */
  private dockShipAtStationPad(planetId: PlanetId): void {
    const planet = PLANETS[planetId];
    const customLoc = this.stationLocations[planetId];
    const padPos = customLoc
      ? new Vector3(customLoc.position.x, customLoc.position.y, customLoc.position.z)
      : new Vector3(planet.position.x, planet.position.y + planet.radius, planet.position.z);
    const up = customLoc
      ? new Vector3(customLoc.normal.x, customLoc.normal.y, customLoc.normal.z)
      : new Vector3(0, 1, 0);
    if (up.lengthSq() < 1e-6) {
      up.set(0, 1, 0);
    } else {
      up.normalize();
    }

    const q = new Quaternion();
    if (up.y < -0.9999) {
      q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
    } else {
      q.setFromUnitVectors(new Vector3(0, 1, 0), up);
    }

    const padDeckOffset = SHIP_HALF_HEIGHT + (planetId === 'earth' ? 0 : 0.55);
    const dockedPos: Vec3Tuple = {
      x: padPos.x + up.x * padDeckOffset,
      y: padPos.y + up.y * padDeckOffset,
      z: padPos.z + up.z * padDeckOffset,
    };

    this.restageShipAtCurrentPad(planetId);
    this.ship = {
      ...this.ship,
      position: dockedPos,
      velocity: { x: 0, y: 0, z: 0 },
      quaternion: [q.x, q.y, q.z, q.w],
      angularVelocity: { x: 0, y: 0, z: 0 },
      altitude: 0,
      verticalSpeed: 0,
      horizontalSpeed: 0,
      speed: 0,
      tiltDeg: 0,
      phase: this.eva.active ? 'EVA_SURFACE' : 'PRELAUNCH',
      dominantPlanet: planetId,
      landedPlanet: planetId,
      launchOrigin: planetId,
    };

    if (this.eva.active && this.eva.planetId === planetId) {
      const distToShip = Math.hypot(
        this.eva.position.x - dockedPos.x,
        this.eva.position.y - dockedPos.y,
        this.eva.position.z - dockedPos.z
      );
      this.eva = {
        ...this.eva,
        distanceToShip: distToShip,
        nearShip: distToShip <= 7.0,
      };
    }
  }

  private handlePhysicsEvents(events: PhysicsEvent[]): void {
    for (const evt of events) {
      switch (evt.type) {
        case 'IGNITION':
          this.emitSound('IGNITION');
          this.pushAlert('info', 'LIFTOFF!', evt.message);
          break;
        case 'BOOSTER_BURNOUT':
          this.pushAlert(
            'warning',
            'SIDE BOOSTERS EMPTY — PRESS [X]',
            'Drop empty side boosters to fly much farther.'
          );
          break;
        case 'BOOSTER_SEP':
          this.emitSound('BOOSTER_SEP');
          this.pushAlert('success', 'SIDE BOOSTERS DROPPED', evt.message);
          break;
        case 'FAIRING_SEP':
          this.emitSound('FAIRING_SEP');
          this.pushAlert('success', 'NOSE CONE DROPPED', evt.message);
          break;
        case 'FAIRING_EARLY_WARN':
          this.emitSound('FAIRING_SEP');
          this.pushAlert('warning', 'HIGH AIR DRAG & SHIP HEAT', evt.message);
          break;
        case 'CHUTE_BLOCKED_FAIRING':
          this.emitSound('CHUTE_WARN');
          this.pushAlert('danger', 'PARACHUTE BLOCKED', evt.message);
          break;
        case 'CHUTE_VACUUM':
          this.emitSound('CHUTE_WARN');
          this.pushAlert('danger', 'NO AIR — PARACHUTE OFF', evt.message);
          break;
        case 'CHUTE_OPEN':
          this.emitSound('CHUTE_OPEN');
          this.pushAlert('success', 'PARACHUTE OPENED', evt.message);
          break;
        case 'CHUTE_SHRED':
          this.emitSound('CHUTE_SHRED');
          this.pushAlert('danger', 'PARACHUTE RIPPED!', evt.message);
          break;
        case 'LEGS_TOGGLE':
          this.emitSound('LEGS_TOGGLE');
          this.pushAlert('info', evt.message ?? 'Landing legs toggled');
          break;
        case 'HEAT_WARN':
          this.emitSound('HEAT_WARN');
          this.pushAlert('warning', 'SHIP HEAT WARNING', evt.message);
          break;
        case 'FUEL_EMPTY':
          this.emitSound('CHUTE_WARN');
          this.pushAlert('danger', 'OUT OF FUEL', evt.message);
          break;
        case 'TOUCHDOWN_SAFE':
          this.emitSound('TOUCHDOWN_SAFE');
          this.pushAlert('success', 'SAFE LANDING!', evt.message);
          break;
        case 'TOUCHDOWN_BOUNCE':
          this.emitSound('TOUCHDOWN_BOUNCE');
          this.pushAlert('warning', 'HARD BOUNCE', evt.message);
          break;
        case 'CHECKPOINT_SAVED':
          this.emitSound('CHECKPOINT_SAVED');
          this.pushAlert('info', 'APPROACH CHECKPOINT SAVED', evt.message);
          break;
        case 'CRASH':
          this.emitSound('CRASH');
          this.pushAlert('danger', 'SHIP DAMAGED', evt.message);
          break;
      }
    }
  }

  startNewGame(mode: GameMode, difficulty: DifficultyId, customName?: string): void {
    const fresh = createDefaultSave(
      mode,
      difficulty,
      this.pilot,
      this.hudPreferences,
      this.controlsLearned,
      this.rocketDesign
    );

    const sameModeCount = this.saveSlots.filter((s) => s.mode === mode).length;
    const defaultName =
      mode === 'freeflight'
        ? `Free Flight #${sameModeCount + 1}`
        : `Campaign #${sameModeCount + 1}`;
    const slotName =
      customName && customName.trim().length > 0
        ? customName.trim().slice(0, 40)
        : defaultName;

    this.mode = fresh.mode;
    this.difficulty = fresh.difficulty;
    this.screen = 'PLAYING';
    this.resources = { ...fresh.resources };
    this.tripCargo = { ...fresh.tripCargo };
    this.upgrades = { ...fresh.upgrades };
    this.discoveredPlanets = [...fresh.discoveredPlanets];
    this.outposts = [...fresh.outposts];
    this.flagsPlanted = [...fresh.flagsPlanted];
    this.currentLaunchpad = fresh.currentLaunchpad;
    this.totalLandings = 0;
    this.rocketDesign = { ...fresh.rocketDesign };
    this.robots = cloneRobotsMap(fresh.robots);
    this.robotCall = null;
    this.lastToyEvent = null;
    this.playTimeS = 0;
    this.autoSaveTimer = 0;
    this.activeConstruction = null;
    this.stationLocations = {};
    this.timedAlerts = [];
    this.failure = null;
    this.checkpoint = null;
    this.closeAllModals();
    this.paused = false;
    this.discoveryBanner = null;
    this.eva = emptyEvaState();
    this.crystals = [];
    this.landedCrystalsPlanet = null;
    this.currentLandingFlag = null;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.lastBrakingZone = 'CRUISE';
    this.accumulator = 0;
    this.cameraMode = 'CHASE';

    const perks = this.getStationPerks();
    const target = pickDefaultTarget(this.currentLaunchpad);
    this.ship = createInitialShipState(this.currentLaunchpad, this.upgrades, target, perks);
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      perks
    );

    const now = Date.now();
    const slot: GameSaveSlot = {
      id: generateSlotId(),
      name: slotName,
      mode,
      createdAt: now,
      updatedAt: now,
      playTimeS: 0,
      progress: this.currentProgressPayload(),
      lastShip: serializeShipCheckpoint(this.ship),
      activeConstruction: null,
      stationLocations: {},
    };
    this.activeSlotId = slot.id;
    this.saveSlots = sortAndTrimSlots([slot, ...this.saveSlots]);
    persistSaveSlotsToStorage(this.saveSlots);

    this.emitSound('UI_CLICK');
    if (mode === 'freeflight') {
      this.pushAlert(
        'success',
        'FREE FLIGHT SANDBOX READY',
        'All 6 launchpads & Tier 4 upgrades unlocked. Explore freely!'
      );
    }
    this.notify();
  }

  resumeGame(slotId?: string): void {
    const targetId = slotId ?? this.activeSlotId ?? this.saveSlots[0]?.id;
    const slot = targetId ? this.saveSlots.find((s) => s.id === targetId) : undefined;
    if (!slot) {
      this.startNewGame('campaign', this.difficulty);
      return;
    }

    const prog = slot.progress;
    this.activeSlotId = slot.id;
    this.mode = slot.mode;
    this.difficulty = prog.difficulty;
    this.resources = { ...prog.resources };
    this.tripCargo = { ...prog.tripCargo };
    this.upgrades = { ...prog.upgrades };
    this.discoveredPlanets = [...prog.discoveredPlanets];
    this.outposts = [...prog.outposts];
    this.flagsPlanted = [...prog.flagsPlanted];
    this.currentLaunchpad = prog.currentLaunchpad;
    this.totalLandings = prog.totalLandings;
    this.pilot = { ...prog.pilot };
    this.rocketDesign = { ...prog.rocketDesign };
    this.robots = cloneRobotsMap(prog.robots);
    this.robotCall = null;
    this.lastToyEvent = null;
    this.controlsLearned = prog.controlsLearned;
    this.hudPreferences = { ...prog.hudPreferences };
    this.playTimeS = slot.playTimeS;
    this.autoSaveTimer = 0;
    this.activeConstruction = slot.activeConstruction ? { ...slot.activeConstruction } : null;
    this.stationLocations = slot.stationLocations ? { ...slot.stationLocations } : {};

    this.screen = 'PLAYING';
    this.failure = null;
    this.checkpoint = null;
    this.closeAllModals();
    this.paused = false;
    this.discoveryBanner = null;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.accumulator = 0;
    this.currentLandingFlag = null;

    const perks = this.getStationPerks();

    if (slot.lastShip) {
      this.ship = reconstructShipFromCheckpoint(
        slot.lastShip,
        this.upgrades,
        this.difficulty,
        perks
      );
    } else {
      const target = pickDefaultTarget(this.currentLaunchpad);
      this.ship = createInitialShipState(
        this.currentLaunchpad,
        this.upgrades,
        target,
        perks,
        this.stationLocations[this.currentLaunchpad]
      );
      this.applyDifficultySpecToShip();
    }

    // Restore EVA state if player saved while spacewalking on a planet surface
    if (slot.lastEva && slot.lastEva.active && slot.lastEva.planetId) {
      const evaPlanet = slot.lastEva.planetId;
      const evaPos = slot.lastEva.position;
      const distToShip = Math.hypot(
        evaPos.x - this.ship.position.x,
        evaPos.y - this.ship.position.y,
        evaPos.z - this.ship.position.z
      );
      this.eva = {
        active: true,
        planetId: evaPlanet,
        position: { ...evaPos },
        velocity: { x: 0, y: 0, z: 0 },
        headingYaw: slot.lastEva.headingYaw,
        jetpackFuel: slot.lastEva.jetpackFuel,
        grounded: true,
        jetpackFiring: false,
        walking: false,
        miningNodeId: null,
        nearbyNodeId: null,
        nearbyToyId: null,
        nearShip: distToShip <= 7.0,
        distanceToShip: distToShip,
        flagPlanted: slot.lastEva.flagPlanted,
        flagPosition: slot.lastEva.flagPosition ? { ...slot.lastEva.flagPosition } : null,
        flagNormal: slot.lastEva.flagNormal ? { ...slot.lastEva.flagNormal } : null,
        activeEmote: null,
        emoteTimer: 0,
        emoteElapsed: 0,
      };
      if (this.eva.flagPosition && this.eva.flagNormal) {
        this.currentLandingFlag = {
          position: this.eva.flagPosition,
          normal: this.eva.flagNormal,
        };
      }
      this.ship = { ...this.ship, phase: 'EVA_SURFACE', landedPlanet: evaPlanet, throttle: 0 };
      this.crystals = spawnPlanetCrystals(evaPlanet, this.ship.position);
      this.landedCrystalsPlanet = evaPlanet;
    } else {
      this.eva = emptyEvaState();
      if (this.ship.landedPlanet) {
        this.crystals = spawnPlanetCrystals(this.ship.landedPlanet, this.ship.position);
        this.landedCrystalsPlanet = this.ship.landedPlanet;
      } else {
        this.crystals = [];
        this.landedCrystalsPlanet = null;
      }
    }

    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      perks
    );
    this.lastBrakingZone = this.radar.zone;

    this.emitSound('UI_CLICK');
    this.pushAlert('info', `RESUMED: ${slot.name.toUpperCase()}`);
    this.saveProgress();
    this.notify();
  }

  deleteSaveSlot(slotId: string): void {
    const next = this.saveSlots.filter((s) => s.id !== slotId);
    this.saveSlots = next;
    if (this.activeSlotId === slotId) {
      this.activeSlotId = next[0]?.id ?? null;
    }
    persistSaveSlotsToStorage(this.saveSlots);
    this.emitSound('UI_CLICK');
    this.notify();
  }

  exportSaveCode(slotId?: string): string {
    const targetId = slotId ?? this.activeSlotId ?? this.saveSlots[0]?.id;
    if (targetId && targetId === this.activeSlotId && this.screen === 'PLAYING') {
      this.saveProgress();
    }
    const slot = targetId ? this.saveSlots.find((s) => s.id === targetId) : undefined;
    const payload: GameSaveSlot =
      slot ?? {
        id: generateSlotId(),
        name: this.mode === 'freeflight' ? 'Free Flight' : 'Campaign',
        mode: this.mode,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        playTimeS: this.playTimeS,
        progress: this.currentProgressPayload(),
        lastShip: serializeShipCheckpoint(this.ship),
        lastEva: serializeEvaCheckpoint(this.eva),
        activeConstruction: this.activeConstruction ? { ...this.activeConstruction } : null,
        stationLocations: { ...this.stationLocations },
      };

    return 'SE2:' + encodeBase64Utf8(JSON.stringify(payload));
  }

  importSaveCode(rawCode: string): { ok: boolean; error?: string; slotId?: string } {
    const trimmed = rawCode.trim();
    if (!trimmed.startsWith('SE2:')) {
      return { ok: false, error: 'Invalid save code format (must start with SE2:).' };
    }

    try {
      const jsonStr = decodeBase64Utf8(trimmed.slice(4).trim());
      const parsed = JSON.parse(jsonStr);
      const slot = sanitizeSaveSlot(parsed);
      if (!slot) {
        return { ok: false, error: 'Save code is corrupted or missing mission progress.' };
      }

      if (this.saveSlots.some((s) => s.id === slot.id)) {
        slot.id = generateSlotId();
      }
      slot.updatedAt = Date.now();

      this.saveSlots = sortAndTrimSlots([slot, ...this.saveSlots]);
      persistSaveSlotsToStorage(this.saveSlots);
      this.emitSound('CHECKPOINT_SAVED');
      this.pushAlert('success', 'SAVE IMPORTED', `Loaded "${slot.name}" into Save Manager.`);
      this.notify();
      return { ok: true, slotId: slot.id };
    } catch {
      return { ok: false, error: 'Could not decode save code. Please copy the entire SE2: string.' };
    }
  }

  startGame(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
    if (this.activeSlotId && this.saveSlots.some((s) => s.id === this.activeSlotId)) {
      const slot = this.saveSlots.find((s) => s.id === this.activeSlotId)!;
      slot.progress.difficulty = difficulty;
      this.resumeGame(this.activeSlotId);
      return;
    }
    this.startNewGame('campaign', difficulty);
  }

  startGameWithWalkthrough(difficulty: DifficultyId): void {
    this.startGame(difficulty);
    this.walkthroughOpen = true;
    this.notify();
  }

  startPracticeMoonLanding(difficulty?: DifficultyId): void {
    const activeDiff = difficulty ?? this.difficulty;
    this.difficulty = activeDiff;
    this.screen = 'PLAYING';
    this.failure = null;
    this.closeAllModals();
    this.paused = false;
    this.discoveryBanner = null;
    this.eva = emptyEvaState();
    this.crystals = [];
    this.landedCrystalsPlanet = null;
    this.currentLandingFlag = null;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.lastBrakingZone = 'APPROACH_SAFE';
    this.cameraMode = 'CHASE';
    this.accumulator = 0;

    const perks = this.getStationPerks();
    const moon = PLANETS.moon;
    const base = createInitialShipState('earth', this.upgrades, 'moon', perks);
    const alt = 135;
    const practiceShip: ShipPhysicsState = {
      ...base,
      position: {
        x: moon.position.x + 12,
        y: moon.position.y + moon.radius + SHIP_HALF_HEIGHT + alt,
        z: moon.position.z - 8,
      },
      velocity: { x: -2.2, y: -12.0, z: 1.4 },
      quaternion: [0, 0, 0, 1],
      angularVelocity: { x: 0, y: 0, z: 0 },
      boostersAttached: false,
      boostersIgnited: false,
      boosterFuel: 0,
      fairingAttached: false,
      legsDeployed: true,
      throttle: 0,
      altitude: alt,
      verticalSpeed: -12.0,
      horizontalSpeed: Math.hypot(-2.2, 1.4),
      speed: Math.hypot(-2.2, -12.0, 1.4),
      phase: 'LANDING_ROCKETS',
      dominantPlanet: 'moon',
      landedPlanet: null,
      lockedTarget: 'moon',
      launchOrigin: 'earth',
      detachedParts: [],
    };
    practiceShip.totalMass = computeShipMass(practiceShip);

    this.ship = practiceShip;
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      'moon',
      perks
    );
    this.checkpoint = DIFFICULTIES[activeDiff].checkpointEnabled
      ? { planetId: 'moon', ship: cloneShipState(this.ship) }
      : null;

    this.emitSound('UI_CLICK');
    this.pushAlert(
      'info',
      'MOON LANDING PRACTICE',
      'Hold [B] for upright landing brake, or feather [Shift]/[Ctrl] for soft touchdown!'
    );
    this.notify();
  }

  returnToTitle(): void {
    if (this.screen === 'PLAYING') {
      this.saveProgress();
    }
    this.screen = 'TITLE';
    this.closeAllModals();
    this.paused = false;
    this.failure = null;
    this.accumulator = 0;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setDifficulty(d: DifficultyId): void {
    this.difficulty = d;
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      this.getStationPerks()
    );
    if (!DIFFICULTIES[d].checkpointEnabled) {
      this.checkpoint = null;
    }
    this.saveProgress();
    this.notify();
  }

  private tickStationConstruction(dt: number): void {
    if (!this.activeConstruction) return;
    const c = this.activeConstruction;
    const rate = c.fastForward ? 4 : 1;
    const elapsedS = Math.min(c.durationS, c.elapsedS + dt * rate);
    const progress = MathUtils.clamp(elapsedS / Math.max(1, c.durationS), 0, 1);
    const stage: 1 | 2 | 3 | 4 =
      progress < 0.25 ? 1 : progress < 0.55 ? 2 : progress < 0.85 ? 3 : 4;

    if (progress >= 1) {
      const planetId = c.planetId;
      const bp = STATIONS[planetId];
      if (!this.outposts.includes(planetId)) {
        this.outposts = [...this.outposts, planetId];
      }
      this.stationLocations = {
        ...this.stationLocations,
        [planetId]: { position: { ...c.position }, normal: { ...c.normal } },
      };
      this.activeConstruction = null;
      this.currentLaunchpad = planetId;
      this.bankTripCargo(false);

      if (this.ship.landedPlanet === planetId || this.eva.planetId === planetId) {
        this.dockShipAtStationPad(planetId);
      } else {
        this.applyDifficultySpecToShip();
      }

      this.radar = computeRadarTelemetry(
        this.ship,
        this.upgrades,
        this.difficulty,
        this.ship.lockedTarget,
        this.getStationPerks()
      );
      this.emitSound('OUTPOST_BUILT');
      this.pushAlert(
        'success',
        `${bp.nameEn.toUpperCase()} ONLINE!`,
        `Ship docked on station pad · ${bp.perkTitleEn}: ${bp.perkDetailEn}`,
        6.5
      );
      this.saveProgress();
      return;
    }

    this.activeConstruction = {
      ...c,
      elapsedS,
      progress,
      stage,
    };
  }

  private tickRobots(dt: number): void {
    let shouldSave = false;
    let changed = false;
    const nextRobots: Partial<Record<PlanetId, DeployedRobotState>> = { ...this.robots };

    for (const planetId of PLANET_ORDER) {
      const bot = this.robots[planetId];
      if (!bot) continue;

      const bp = ROBOT_CATALOG[planetId];
      const maxFacts = bp.factsEn.length;
      let nextElapsed = bot.exploreElapsedS;
      let nextDiscovered = bot.discoveredCount;
      let nextUnread = bot.unreadFacts;
      let builtToys = [...bot.builtToys];
      let buildingToyId = bot.buildingToyId;
      let toyBuildElapsedS = bot.toyBuildElapsedS;
      let unreadBuilds = bot.unreadBuilds;

      if (nextDiscovered < maxFacts) {
        nextElapsed += dt;
        while (
          nextDiscovered < maxFacts &&
          nextElapsed >= nextDiscovered * bp.discoveryIntervalS
        ) {
          nextDiscovered += 1;
          nextUnread += 1;
          shouldSave = true;
          this.emitSound('CHECKPOINT_SAVED');
          this.pushAlert(
            'info',
            `🤖 ${bp.code} "${bp.nameEn}" — NEW ${PLANETS[planetId].name.toUpperCase()} FACT!`,
            `Open Explorer Robots to read discovery #${nextDiscovered}`,
            5.5
          );
        }
      }

      // Post-facts interactive toy construction (5 min -> 10 min -> 20 min) in background!
      if (nextDiscovered >= maxFacts && builtToys.length < ROBOT_TOY_ORDER.length) {
        if (!buildingToyId) {
          const nextToyId = ROBOT_TOY_ORDER.find((t) => !builtToys.includes(t)) ?? null;
          if (nextToyId) {
            buildingToyId = nextToyId;
            toyBuildElapsedS = 0;
            shouldSave = true;
            const toy = ROBOT_TOYS[nextToyId];
            this.emitSound('CHECKPOINT_SAVED');
            this.pushAlert(
              'info',
              `🤖 ${bp.code} "${bp.nameEn}" STARTED BUILDING ${toy.nameEn.toUpperCase()}!`,
              `All 6 facts found! Ready in ${Math.round(toy.buildDurationS / 60)} min on ${PLANETS[planetId].name}.`,
              6.0
            );
          }
        } else {
          const toy = ROBOT_TOYS[buildingToyId];
          toyBuildElapsedS += dt;
          if (toyBuildElapsedS >= toy.buildDurationS) {
            builtToys = [...builtToys, buildingToyId];
            unreadBuilds += 1;
            toyBuildElapsedS = 0;
            shouldSave = true;
            const completedToy = toy;
            buildingToyId = ROBOT_TOY_ORDER.find((t) => !builtToys.includes(t)) ?? null;
            this.emitSound('OUTPOST_BUILT');
            this.pushAlert(
              'success',
              `🎉 ${bp.code} "${bp.nameEn}" BUILT ${completedToy.nameEn.toUpperCase()} ON ${PLANETS[planetId].name.toUpperCase()}!`,
              `${completedToy.icon} Visit ${PLANETS[planetId].name} on foot to try it out!`,
              7.0
            );
          }
        }
      }

      nextRobots[planetId] = {
        ...bot,
        exploreElapsedS: nextElapsed,
        discoveredCount: nextDiscovered,
        unreadFacts: nextUnread,
        builtToys,
        buildingToyId,
        toyBuildElapsedS,
        unreadBuilds,
      };
      changed = true;
    }

    if (changed) {
      this.robots = nextRobots;
    }
    if (shouldSave) {
      this.saveProgress();
    }
  }

  private tickRobotCall(dt: number): void {
    if (!this.robotCall) return;
    if (
      !this.eva.active ||
      !this.eva.planetId ||
      this.robotCall.planetId !== this.eva.planetId
    ) {
      this.robotCall = null;
      return;
    }

    if (!this.robotCall.arrived) {
      const nextTravel = this.robotCall.travelRemainingS - dt;
      if (nextTravel <= 0) {
        this.robotCall = {
          ...this.robotCall,
          arrived: true,
          travelRemainingS: 0,
          remainingS: 9.5,
        };
        this.emitSound('ROBOT_CHIRP');
      } else {
        this.robotCall = {
          ...this.robotCall,
          travelRemainingS: nextTravel,
        };
      }
    } else {
      const nextRemaining = this.robotCall.remainingS - dt;
      if (nextRemaining <= 0) {
        this.robotCall = null;
      } else {
        this.robotCall = {
          ...this.robotCall,
          remainingS: nextRemaining,
        };
      }
    }
  }

  update(dt: number, input: ControlInput, interactHold: boolean): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    if (clampedDt === 0) return;

    // Pause simulation completely whenever menus, walkthrough, radar guide, pilot customizer,
    // stations directory, save manager, ship designer, robots modal, or hangar are open
    if (
      this.screen !== 'PLAYING' ||
      this.failure !== null ||
      this.paused ||
      this.walkthroughOpen ||
      this.radarGuideOpen ||
      this.hangarOpen ||
      this.pilotModalOpen ||
      this.stationsModalOpen ||
      this.saveManagerOpen ||
      this.shipDesignerOpen ||
      this.robotsModalOpen
    ) {
      this.accumulator = 0;
      return;
    }

    this.elapsedTime += clampedDt;
    this.playTimeS += clampedDt;
    this.autoSaveTimer += clampedDt;
    this.pruneAlerts();

    // Advance on-planet station construction cleanly in real time (or 4x fast-forward)
    this.tickStationConstruction(clampedDt);

    // Continuously explore & build interactive toys for all deployed WALL-E robots in background
    this.tickRobots(clampedDt);

    // Advance active Call-Robot greeting state
    this.tickRobotCall(clampedDt);

    const perks = this.getStationPerks();

    // Precompute built toys on current EVA planet for proximity detection & auto bounce pad
    let evaBuiltToys: { id: RobotToyId; position: Vec3Tuple }[] | undefined;
    if (this.eva.active && this.eva.planetId) {
      const planetBot = this.robots[this.eva.planetId];
      if (planetBot && planetBot.builtToys.length > 0) {
        const stationLoc = this.stationLocations[this.eva.planetId];
        evaBuiltToys = planetBot.builtToys.map((toyId) => ({
          id: toyId,
          position: getToySurfaceAnchor(this.eva.planetId!, toyId, stationLoc).position,
        }));
      }
    }

    // Evenly sub-step exact frame dt (subDt <= FIXED_DT) so every rendered frame advances
    // rocket & astronaut positions smoothly with zero 0-step/2-step beat jitter!
    const subSteps = Math.max(1, Math.min(4, Math.ceil(clampedDt / FIXED_DT)));
    const subDt = clampedDt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      if (this.eva.active) {
        const res = stepEvaPhysics(
          this.eva,
          this.ship.position,
          this.crystals,
          input,
          interactHold,
          subDt,
          perks.jetpackMult,
          evaBuiltToys
        );
        this.eva = res.eva;
        this.crystals = res.crystals;

        if (res.autoBounced && this.eva.planetId) {
          this.lastToyEvent = {
            id: ++this.toyEventNonce,
            planetId: this.eva.planetId,
            toyId: 'bounce_pad',
            aimDir: { x: 0, y: 1, z: 0 },
          };
          this.emitSound('BOUNCE_PAD');
        }

        if (res.collected) {
          const { resource, amount } = res.collected;
          const boostedAmount = Math.max(1, Math.round(amount * perks.miningYieldMult));
          const meta = RESOURCE_META[resource];
          const atOutpost =
            this.eva.planetId !== null && this.outposts.includes(this.eva.planetId);
          if (atOutpost) {
            this.resources = {
              ...this.resources,
              [resource]: this.resources[resource] + boostedAmount,
            };
          } else {
            this.tripCargo = {
              ...this.tripCargo,
              [resource]: this.tripCargo[resource] + boostedAmount,
            };
          }
          this.emitSound('CRYSTAL_COLLECTED');
          this.pushAlert(
            'success',
            `+${boostedAmount} ${meta.short.toUpperCase()} COLLECTED`,
            perks.miningYieldMult > 1 ? `${meta.name} (Foundry Bonus!)` : meta.name
          );
          if (
            this.eva.planetId &&
            this.crystals.length > 0 &&
            this.crystals.every((c) => c.collected)
          ) {
            const wave = Math.max(1, Math.floor(this.elapsedTime) % 9999);
            this.crystals = spawnPlanetCrystals(this.eva.planetId, this.eva.position, wave);
            this.pushAlert(
              'info',
              'NEW MINERAL VEINS DETECTED',
              `Fresh ${meta.name} deposits located nearby.`
            );
          }
          this.saveProgress();
        }
      } else {
        const result = stepShipPhysics(
          this.ship,
          input,
          this.upgrades,
          this.difficulty,
          this.elapsedTime,
          subDt,
          perks
        );
        this.ship = result.ship;
        this.radar = result.radar;

        // Auto-Learn Controls Onboarding: fade out control hints once pilot has flown >= 22 s
        if (this.ship.landedPlanet === null && !this.controlsLearned) {
          this.activeFlightTimeS += subDt;
          if (
            Math.abs(input.pitch) > 0.05 ||
            Math.abs(input.yaw) > 0.05 ||
            Math.abs(input.roll) > 0.05
          ) {
            this.hasSteered = true;
          }
          if (
            input.throttleUp ||
            input.throttleDown ||
            input.throttleOverride !== null ||
            this.ship.throttle > 0.05
          ) {
            this.hasThrottled = true;
          }
          if (
            this.activeFlightTimeS >= 22 &&
            (this.hasLaunched || this.hasSteered || this.hasThrottled)
          ) {
            this.controlsLearned = true;
            if (!this.manualShowControlsOverride) {
              this.hudPreferences = { ...this.hudPreferences, showControls: false };
            }
            this.saveProgress();
          }
        }

        if (result.events.length > 0) {
          this.handlePhysicsEvents(result.events);
        }

        // Radar braking zone sound transitions (non-spamming)
        if (this.ship.landedPlanet === null && this.radar.targetId !== null) {
          if (this.radar.zone !== this.lastBrakingZone) {
            if (this.radar.zone === 'PREPARE') {
              this.emitSound('BRAKE_PREPARE');
            } else if (this.radar.zone === 'BRAKE_NOW') {
              this.emitSound('BRAKE_NOW');
            } else if (this.radar.zone === 'OVERSHOOT') {
              this.emitSound('OVERSHOOT');
            }
            this.lastBrakingZone = this.radar.zone;
          }
        } else {
          this.lastBrakingZone = 'CRUISE';
        }

        // Easy-mode Approach Checkpoint on entering target SOI (r <= 0.95 * R_SOI)
        if (
          DIFFICULTIES[this.difficulty].checkpointEnabled &&
          this.ship.landedPlanet === null &&
          this.ship.lockedTarget !== null &&
          this.ship.dominantPlanet === this.ship.lockedTarget
        ) {
          const targetPlanet = PLANETS[this.ship.lockedTarget];
          if (
            this.radar.centerDistance <= 0.95 * targetPlanet.soiRadius &&
            (!this.checkpoint || this.checkpoint.planetId !== this.ship.lockedTarget)
          ) {
            this.checkpoint = {
              planetId: this.ship.lockedTarget,
              ship: cloneShipState(this.ship),
            };
            this.emitSound('CHECKPOINT_SAVED');
            this.pushAlert(
              'info',
              'APPROACH CHECKPOINT SAVED',
              `Entered ${targetPlanet.name} SOI — instant retry armed.`
            );
          }
        }

        // Stranded-in-space detector (fuel empty outside any SOI for > 5s)
        const noFuel =
          this.ship.coreFuel <= 0 &&
          !(this.ship.boostersAttached && this.ship.boosterFuel > 0);
        if (noFuel && this.ship.landedPlanet === null && this.ship.dominantPlanet === null) {
          this.strandedTimer += subDt;
          if (this.strandedTimer >= 5.0) {
            this.isStrandedInSpace = true;
          }
        } else {
          this.strandedTimer = 0;
          this.isStrandedInSpace = false;
        }

        // Handle safe touchdown
        if (result.touchdownPlanet) {
          this.onSafeTouchdown(result.touchdownPlanet);
        }

        // Handle crash / overheat failure
        if (result.failure) {
          const canRetry =
            DIFFICULTIES[this.difficulty].checkpointEnabled && this.checkpoint !== null;
          this.failure = {
            ...result.failure,
            canRetryCheckpoint: canRetry,
          };
          if (this.difficulty === 'hard' && hasAnyCargo(this.tripCargo)) {
            this.tripCargo = emptyInventory();
            this.pushAlert(
              'danger',
              'UNBANKED CARGO LOST',
              'Hard mode crash destroyed unbanked trip samples.'
            );
          }
          this.saveProgress();
          break;
        }
      }
    }

    if (this.autoSaveTimer >= AUTO_SAVE_INTERVAL_S) {
      this.autoSaveTimer = 0;
      this.saveProgress();
    }

    this.notify();
  }

  private onSafeTouchdown(planetId: PlanetId): void {
    const planet = PLANETS[planetId];
    this.totalLandings += 1;
    this.checkpoint = null;
    this.currentLandingFlag = null;

    // Auto-Learn Controls: completing a landing also marks controls learned
    if (!this.controlsLearned) {
      this.controlsLearned = true;
      if (!this.manualShowControlsOverride) {
        this.hudPreferences = { ...this.hudPreferences, showControls: false };
      }
    }

    // First-Landing Science Bonus (+5 local resource) on non-Earth planets
    if (planetId !== 'earth' && !this.discoveredPlanets.includes(planetId)) {
      this.discoveredPlanets = [...this.discoveredPlanets, planetId];
      if (planet.resource) {
        this.resources = {
          ...this.resources,
          [planet.resource]: this.resources[planet.resource] + 5,
        };
      }
      this.discoveryBanner = {
        planetId,
        planetName: planet.name,
        bonusResource: planet.resource,
        bonusAmount: planet.resource ? 5 : 0,
      };
    }

    // Bank cargo and automatically transport/dock ship onto built Space Station pad
    if (this.outposts.includes(planetId)) {
      this.bankTripCargo(true);
      this.currentLaunchpad = planetId;
      this.dockShipAtStationPad(planetId);
      const bp = STATIONS[planetId];
      this.pushAlert(
        'success',
        `DOCKED AT ${bp.nameEn.toUpperCase()}`,
        'Ship transported to station pad, refueled & restaged!',
        5.0
      );
    }

    // Spawn surface mineral crystals for this landing
    this.crystals = spawnPlanetCrystals(planetId, this.ship.position);
    this.landedCrystalsPlanet = planetId;

    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      this.getStationPerks()
    );
    this.saveProgress();
  }

  launchIgnite(): void {
    if (this.eva.active || this.failure !== null || this.ship.phase !== 'PRELAUNCH') {
      return;
    }
    const hasPropellant =
      this.ship.coreFuel > 0 || (this.ship.boostersAttached && this.ship.boosterFuel > 0);
    if (!hasPropellant) {
      this.pushAlert('danger', 'NO PROPELLANT', 'Return to Outpost/Earth Hangar to refuel.');
      this.notify();
      return;
    }

    const origin = this.ship.landedPlanet ?? this.ship.launchOrigin;
    const originPlanet = PLANETS[origin];
    const specs = getShipSpecs(this.upgrades);
    const perks = this.getStationPerks();
    const effectiveThrust = specs.engines.thrust * perks.thrustMult;
    const boostersReady = this.ship.boostersAttached && this.ship.boosterFuel > 0;
    const shipMass = computeShipMass(this.ship);
    const padWeight = shipMass * originPlanet.surfaceGravity;
    // Target a calm, steady TWR ~1.28 liftoff (paired with the smooth ascent speed limiter)
    const desiredTotalThrust = Math.max(padWeight * 1.28, shipMass * 3.0);
    const initialBoosterThrust = boostersReady ? BOOSTER_THRUST * 0.76 : 0;
    const neededMainThrust = Math.max(0, desiredTotalThrust - initialBoosterThrust);
    const calmThrottle = Math.min(
      1.0,
      Math.max(boostersReady ? 0.3 : 0.42, neededMainThrust / Math.max(1, effectiveThrust))
    );

    this.ship = {
      ...this.ship,
      throttle: calmThrottle,
      phase: 'LAUNCH',
      landedPlanet: null,
      launchOrigin: origin,
      boostersIgnited: boostersReady,
      chuteState:
        this.ship.chuteState === 'OPEN' || this.ship.chuteState === 'DEPLOYING'
          ? 'STOWED'
          : this.ship.chuteState,
      chuteInflate: 0,
    };
    this.hasLaunched = true;
    this.closeAllModals();
    this.paused = false;
    this.crystals = [];
    this.landedCrystalsPlanet = null;
    this.currentLandingFlag = null;

    this.emitSound('IGNITION');
    this.pushAlert(
      'info',
      'IGNITION — LIFTOFF!',
      'Steer with [W/A/S/D] · [Shift/Ctrl] Throttle · [Z] Cut Engines'
    );
    this.saveProgress();
    this.notify();
  }

  cutThrottle(): void {
    if (this.eva.active || this.failure !== null) return;
    this.ship = { ...this.ship, throttle: 0 };
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setThrottle(val: number): void {
    if (this.eva.active || this.failure !== null) return;
    const clamped = Math.max(0, Math.min(1, val));
    this.ship = { ...this.ship, throttle: clamped };
    this.notify();
  }

  dropBoosters(): void {
    if (this.eva.active || this.failure !== null) return;
    const { ship, event } = triggerBoosterSeparation(this.ship);
    this.ship = ship;
    if (event) {
      this.handlePhysicsEvents([event]);
      this.radar = computeRadarTelemetry(
        this.ship,
        this.upgrades,
        this.difficulty,
        this.ship.lockedTarget,
        this.getStationPerks()
      );
      this.notify();
    }
  }

  shedFairing(): void {
    if (this.eva.active || this.failure !== null) return;
    const { ship, event } = triggerFairingSeparation(this.ship);
    this.ship = ship;
    if (event) {
      this.handlePhysicsEvents([event]);
      this.radar = computeRadarTelemetry(
        this.ship,
        this.upgrades,
        this.difficulty,
        this.ship.lockedTarget,
        this.getStationPerks()
      );
      this.notify();
    }
  }

  deployParachute(): void {
    if (this.eva.active || this.failure !== null) return;
    const { ship, event } = triggerParachute(this.ship, this.upgrades, this.difficulty);
    this.ship = ship;
    if (event) {
      this.handlePhysicsEvents([event]);
      this.notify();
    }
  }

  toggleLegs(): void {
    if (this.eva.active || this.failure !== null) return;
    const { ship, event } = toggleLandingLegs(this.ship);
    this.ship = ship;
    if (event) {
      this.handlePhysicsEvents([event]);
      this.notify();
    }
  }

  toggleCamera(): void {
    this.cameraMode = this.cameraMode === 'CHASE' ? 'COCKPIT' : 'CHASE';
    this.emitSound('UI_CLICK');
    this.notify();
  }

  cycleTarget(dir = 1): void {
    const candidates = PLANET_ORDER.filter((id) => id !== this.ship.landedPlanet);
    if (candidates.length === 0) return;

    const currentIdx = this.ship.lockedTarget
      ? candidates.indexOf(this.ship.lockedTarget)
      : -1;
    const step = dir >= 0 ? 1 : -1;
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + step + candidates.length) % candidates.length;

    this.setTarget(candidates[nextIdx]);
  }

  setTarget(planetId: PlanetId | null): void {
    this.ship = {
      ...this.ship,
      lockedTarget: planetId,
    };
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      planetId,
      this.getStationPerks()
    );
    this.lastBrakingZone = this.radar.zone;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  enterEva(): void {
    const now = Date.now();
    if (now - this.lastEvaToggleAt < 450) return;
    if (this.eva.active || this.failure !== null || !this.ship.landedPlanet) {
      return;
    }
    this.lastEvaToggleAt = now;
    const planetId = this.ship.landedPlanet;

    if (this.landedCrystalsPlanet !== planetId) {
      this.crystals = spawnPlanetCrystals(planetId, this.ship.position);
      this.landedCrystalsPlanet = planetId;
    }

    const alreadyFlagged = this.flagsPlanted.includes(planetId);
    const nextEva = createInitialEvaState(this.ship, planetId, alreadyFlagged);
    if (this.currentLandingFlag) {
      nextEva.flagPosition = this.currentLandingFlag.position;
      nextEva.flagNormal = this.currentLandingFlag.normal;
    }

    this.eva = nextEva;
    this.ship = {
      ...this.ship,
      phase: 'EVA_SURFACE',
      throttle: 0,
    };
    this.closeAllModals();
    this.emitSound('UI_CLICK');
    this.pushAlert(
      'info',
      `SPACEWALK — ${PLANETS[planetId].name.toUpperCase()}`,
      'Mine crystals [Hold E], emotes [1-5], plant flag, or build Station [O].'
    );
    this.saveProgress();
    this.notify();
  }

  boardShip(): void {
    const now = Date.now();
    if (now - this.lastEvaToggleAt < 450) return;
    if (!this.eva.active) return;
    if (!this.eva.nearShip) {
      this.pushAlert('warning', 'TOO FAR FROM LANDER', 'Move within 7 m of your spacecraft to board.');
      this.notify();
      return;
    }
    this.lastEvaToggleAt = now;

    const planetId = this.eva.planetId ?? this.ship.landedPlanet;
    this.eva = {
      ...this.eva,
      active: false,
      walking: false,
      jetpackFiring: false,
      miningNodeId: null,
      nearbyToyId: null,
      activeEmote: null,
      emoteTimer: 0,
      emoteElapsed: 0,
    };
    this.robotCall = null;
    this.ship = {
      ...this.ship,
      phase: 'PRELAUNCH',
      landedPlanet: planetId,
    };

    if (planetId && this.outposts.includes(planetId)) {
      this.bankTripCargo(true);
      this.restageShipAtCurrentPad(planetId);
    } else if (this.difficulty !== 'hard') {
      // Easy & Normal safely bank collected EVA cargo upon boarding
      this.bankTripCargo(true);
    }

    this.emitSound('UI_CLICK');
    this.pushAlert(
      'info',
      'BOARDED LANDER',
      planetId && this.outposts.includes(planetId)
        ? 'Refueled & restaged at Outpost. Ready for launch or Hangar.'
        : 'Press [Space] to launch from surface or return to Outpost Hangar.'
    );
    this.saveProgress();
    this.notify();
  }

  triggerEmote(emote: EmoteId): void {
    if (!this.eva.active) return;
    const duration = emote === 'dance' || emote === 'moonwalk' ? 4.5 : 3.6;
    this.eva = {
      ...this.eva,
      activeEmote: emote,
      emoteElapsed: 0,
      emoteTimer: duration,
    };
    this.emitSound(emote === 'flex' ? 'FLAG_PLANTED' : 'UI_CLICK');
    this.notify();
  }

  plantFlag(): void {
    if (!this.eva.active || !this.eva.planetId) return;
    if (this.eva.flagPlanted && this.eva.flagPosition) return;

    const planetId = this.eva.planetId;
    const planet = PLANETS[planetId];
    const center = new Vector3(planet.position.x, planet.position.y, planet.position.z);
    const evaPos = new Vector3(this.eva.position.x, this.eva.position.y, this.eva.position.z);
    const normal = evaPos.clone().sub(center).normalize();
    const flagPos = center.clone().addScaledVector(normal, planet.radius);

    const posTuple: Vec3Tuple = { x: flagPos.x, y: flagPos.y, z: flagPos.z };
    const normTuple: Vec3Tuple = { x: normal.x, y: normal.y, z: normal.z };

    this.eva = {
      ...this.eva,
      flagPlanted: true,
      flagPosition: posTuple,
      flagNormal: normTuple,
    };
    this.currentLandingFlag = { position: posTuple, normal: normTuple };

    if (!this.flagsPlanted.includes(planetId)) {
      this.flagsPlanted = [...this.flagsPlanted, planetId];
    }

    this.emitSound('FLAG_PLANTED');
    this.pushAlert('success', 'FLAG PLANTED', `Claimed surface site on ${planet.name}!`);
    this.saveProgress();
    this.notify();
  }

  buildOutpost(): void {
    if (!this.eva.active || !this.eva.planetId) {
      this.pushAlert(
        'info',
        'STEP OUTSIDE TO BUILD',
        'Exit your lander on a planet surface [E] to start Space Station construction.'
      );
      this.notify();
      return;
    }

    const planetId = this.eva.planetId;
    if (planetId === 'earth') {
      this.pushAlert('info', 'STATION ALREADY ONLINE', `${STATIONS.earth.nameEn} is operational.`);
      this.notify();
      return;
    }

    const alreadyBuilt =
      this.mode === 'freeflight'
        ? Boolean(this.stationLocations[planetId])
        : this.outposts.includes(planetId);
    if (alreadyBuilt) {
      this.pushAlert(
        'info',
        'STATION ALREADY BUILT',
        `${STATIONS[planetId].nameEn} is operational.`
      );
      this.notify();
      return;
    }

    if (this.activeConstruction !== null) {
      this.pushAlert(
        'info',
        'CONSTRUCTION IN PROGRESS',
        `${STATIONS[this.activeConstruction.planetId].nameEn} is currently assembling (${Math.round(this.activeConstruction.progress * 100)}%).`
      );
      this.notify();
      return;
    }

    const planet = PLANETS[planetId];
    const bp = STATIONS[planetId];

    if (this.mode !== 'freeflight') {
      const combined = combineInventories(this.resources, this.tripCargo);
      if (!canAfford(combined, planet.outpostCost)) {
        this.pushAlert(
          'warning',
          'INSUFFICIENT RESOURCES',
          `Gather more minerals to build ${bp.nameEn}.`
        );
        this.notify();
        return;
      }

      // Deduct cost from banked resources first, then tripCargo
      const nextResources = { ...this.resources };
      const nextTripCargo = { ...this.tripCargo };
      for (const [k, rawCost] of Object.entries(planet.outpostCost)) {
        const resId = k as ResourceId;
        let remaining = rawCost ?? 0;
        const fromBank = Math.min(nextResources[resId], remaining);
        nextResources[resId] -= fromBank;
        remaining -= fromBank;
        if (remaining > 0) {
          nextTripCargo[resId] = Math.max(0, nextTripCargo[resId] - remaining);
        }
      }
      this.resources = nextResources;
      this.tripCargo = nextTripCargo;
    }

    // Place construction anchor 18 m ahead of astronaut's current heading on the sphere surface
    const center = new Vector3(planet.position.x, planet.position.y, planet.position.z);
    const evaPos = new Vector3(this.eva.position.x, this.eva.position.y, this.eva.position.z);
    const up = evaPos.clone().sub(center).normalize();
    const { east, north } = buildEvaTangentBasis(up);
    const yaw = Number.isFinite(this.eva.headingYaw) ? this.eva.headingYaw : 0;
    const facingDir = east
      .clone()
      .multiplyScalar(Math.sin(yaw))
      .addScaledVector(north, Math.cos(yaw))
      .normalize();

    const arcRad = 18.0 / planet.radius;
    const siteNormal = up
      .clone()
      .multiplyScalar(Math.cos(arcRad))
      .addScaledVector(facingDir, Math.sin(arcRad))
      .normalize();
    const sitePos = center.clone().addScaledVector(siteNormal, planet.radius);

    const durationS = Math.max(1, bp.buildDurationS);
    this.activeConstruction = {
      planetId,
      position: { x: sitePos.x, y: sitePos.y, z: sitePos.z },
      normal: { x: siteNormal.x, y: siteNormal.y, z: siteNormal.z },
      elapsedS: 0,
      durationS,
      progress: 0,
      stage: 1,
      fastForward: false,
    };

    this.emitSound('UI_CLICK');
    this.pushAlert(
      'info',
      `BUILDING ${bp.nameEn.toUpperCase()}`,
      `Assembling on site (${durationS}s) — toggle 4× Fast-Forward anytime!`
    );
    this.saveProgress();
    this.notify();
  }

  toggleConstructionFastForward(): void {
    if (!this.activeConstruction) return;
    this.activeConstruction = {
      ...this.activeConstruction,
      fastForward: !this.activeConstruction.fastForward,
    };
    this.emitSound('UI_CLICK');
    this.notify();
  }

  buyUpgrade(key: UpgradeKey): void {
    const currentTier = this.upgrades[key];
    if (currentTier >= 4) return;

    const category = UPGRADE_CATALOG.find((c) => c.key === key);
    if (!category) return;
    const nextTierSpec = category.tiers.find((t) => t.tier === currentTier + 1);
    if (!nextTierSpec) return;

    // Allow spending from banked resources (plus tripCargo if currently on an Outpost/Earth)
    const atOutpost =
      this.ship.landedPlanet !== null && this.outposts.includes(this.ship.landedPlanet);
    if (atOutpost) {
      this.bankTripCargo(false);
    }

    if (this.mode !== 'freeflight') {
      if (!canAfford(this.resources, nextTierSpec.cost)) {
        this.pushAlert('warning', 'INSUFFICIENT RESOURCES', `Cannot afford ${nextTierSpec.name}.`);
        this.notify();
        return;
      }
      this.resources = deductCost(this.resources, nextTierSpec.cost);
    }

    this.upgrades = {
      ...this.upgrades,
      [key]: currentTier + 1,
    };

    // Immediately upgrade ship stats if currently parked on a launchpad
    if (
      this.ship.phase === 'PRELAUNCH' &&
      this.ship.landedPlanet &&
      this.outposts.includes(this.ship.landedPlanet)
    ) {
      this.restageShipAtCurrentPad(this.ship.landedPlanet);
    } else {
      this.applyDifficultySpecToShip();
    }

    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      this.getStationPerks()
    );
    this.emitSound('UPGRADE_BOUGHT');
    this.pushAlert('success', `UPGRADED: ${nextTierSpec.name}`, nextTierSpec.summary);
    this.saveProgress();
    this.notify();
  }

  selectLaunchpad(planetId: PlanetId): void {
    if (!this.outposts.includes(planetId)) {
      this.pushAlert(
        'warning',
        'STATION REQUIRED',
        `Build ${STATIONS[planetId].nameEn} on ${PLANETS[planetId].name} first.`
      );
      this.notify();
      return;
    }
    this.relaunchFromPad(planetId);
  }

  relaunchFromPad(planetId?: PlanetId): void {
    const targetPad =
      planetId && this.outposts.includes(planetId) ? planetId : this.currentLaunchpad;

    // Bank trip cargo if safely returning (or Easy/Normal relaunch); Hard crash already cleared tripCargo
    if (this.failure === null || this.difficulty !== 'hard') {
      this.bankTripCargo(false);
    }

    this.currentLaunchpad = targetPad;
    this.failure = null;
    this.checkpoint = null;
    this.eva = emptyEvaState();
    this.crystals = [];
    this.landedCrystalsPlanet = null;
    this.currentLandingFlag = null;
    this.closeAllModals();
    this.paused = false;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.lastBrakingZone = 'CRUISE';
    this.accumulator = 0;

    const perks = this.getStationPerks();
    const lockedTarget =
      this.ship.lockedTarget && this.ship.lockedTarget !== targetPad
        ? this.ship.lockedTarget
        : pickDefaultTarget(targetPad);

    this.ship = createInitialShipState(
      targetPad,
      this.upgrades,
      lockedTarget,
      perks,
      this.stationLocations[targetPad]
    );
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      perks
    );

    this.emitSound('UI_CLICK');
    this.pushAlert(
      'info',
      `READY AT ${STATIONS[targetPad].nameEn.toUpperCase()}`,
      'Fuel, side boosters & nose cone ready.'
    );
    this.saveProgress();
    this.notify();
  }

  retryCheckpoint(): void {
    if (!DIFFICULTIES[this.difficulty].checkpointEnabled || !this.checkpoint) {
      return;
    }
    this.ship = cloneShipState(this.checkpoint.ship);
    this.applyDifficultySpecToShip();
    this.failure = null;
    this.eva = emptyEvaState();
    this.closeAllModals();
    this.paused = false;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.accumulator = 0;
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      this.getStationPerks()
    );
    this.lastBrakingZone = this.radar.zone;

    this.emitSound('CHECKPOINT_SAVED');
    this.pushAlert(
      'info',
      'APPROACH CHECKPOINT RESTORED',
      `Resuming ${PLANETS[this.checkpoint.planetId].name} approach.`
    );
    this.notify();
  }

  setHangarOpen(v: boolean): void {
    if (v) this.closeAllModals();
    this.hangarOpen = v;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setRadarGuideOpen(v: boolean): void {
    if (v) this.closeAllModals();
    this.radarGuideOpen = v;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setWalkthroughOpen(v: boolean): void {
    if (v) this.closeAllModals();
    this.walkthroughOpen = v;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setPilotModalOpen(open: boolean): void {
    if (open) this.closeAllModals();
    this.pilotModalOpen = open;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setStationsModalOpen(open: boolean): void {
    if (open) this.closeAllModals();
    this.stationsModalOpen = open;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setSaveManagerOpen(open: boolean): void {
    if (open) {
      if (this.screen === 'PLAYING') {
        this.saveProgress();
      }
      this.closeAllModals();
    }
    this.saveManagerOpen = open;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setShipDesignerOpen(open: boolean): void {
    if (open) this.closeAllModals();
    this.shipDesignerOpen = open;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setRobotsModalOpen(open: boolean): void {
    if (open) this.closeAllModals();
    this.robotsModalOpen = open;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setRocketDesign(patch: Partial<RocketDesign>): void {
    const merged = sanitizeRocketDesign({
      ...this.rocketDesign,
      ...patch,
    });
    if (typeof patch.name === 'string') {
      // Allow editing / clearing the ship name field cleanly up to 22 chars
      merged.name = patch.name.slice(0, 22);
    }
    this.rocketDesign = merged;
    this.emitSound('UI_CLICK');
    this.saveProgress();
    this.notify();
  }

  deployRobot(planetId: PlanetId): void {
    if (!this.outposts.includes(planetId)) {
      this.pushAlert(
        'warning',
        'STATION REQUIRED',
        `Build ${STATIONS[planetId].nameEn} on ${PLANETS[planetId].name} first to deploy its robot.`
      );
      this.notify();
      return;
    }
    if (this.robots[planetId]) {
      return;
    }

    const bp = ROBOT_CATALOG[planetId];
    if (this.mode !== 'freeflight') {
      const combined = combineInventories(this.resources, this.tripCargo);
      if (!canAfford(combined, bp.cost)) {
        this.pushAlert(
          'warning',
          'INSUFFICIENT RESOURCES',
          `Gather more minerals to deploy ${bp.code} "${bp.nameEn}".`
        );
        this.notify();
        return;
      }

      const nextResources = { ...this.resources };
      const nextTripCargo = { ...this.tripCargo };
      for (const [k, rawCost] of Object.entries(bp.cost)) {
        const resId = k as ResourceId;
        let remaining = rawCost ?? 0;
        const fromBank = Math.min(nextResources[resId], remaining);
        nextResources[resId] -= fromBank;
        remaining -= fromBank;
        if (remaining > 0) {
          nextTripCargo[resId] = Math.max(0, nextTripCargo[resId] - remaining);
        }
      }
      this.resources = nextResources;
      this.tripCargo = nextTripCargo;
    }

    this.robots = {
      ...this.robots,
      [planetId]: {
        planetId,
        deployedAt: Date.now(),
        exploreElapsedS: 0,
        discoveredCount: 1,
        unreadFacts: 1,
        builtToys: [],
        buildingToyId: null,
        toyBuildElapsedS: 0,
        unreadBuilds: 0,
      },
    };

    this.emitSound('UPGRADE_BOUGHT');
    this.pushAlert(
      'success',
      `🤖 ${bp.code} "${bp.nameEn.toUpperCase()}" DEPLOYED!`,
      `Now exploring ${PLANETS[planetId].name} — discovery #1 ready to read!`
    );
    this.saveProgress();
    this.notify();
  }

  markRobotRead(planetId: PlanetId): void {
    const bot = this.robots[planetId];
    if (!bot || (bot.unreadFacts === 0 && bot.unreadBuilds === 0)) return;
    this.robots = {
      ...this.robots,
      [planetId]: {
        ...bot,
        unreadFacts: 0,
        unreadBuilds: 0,
      },
    };
    this.saveProgress();
    this.notify();
  }

  callRobot(): void {
    if (!this.eva.active || !this.eva.planetId) return;
    const planetId = this.eva.planetId;
    const bot = this.robots[planetId];
    if (!bot) {
      this.pushAlert(
        'info',
        'NO ROBOT ON THIS PLANET',
        `Open Explorer Robots (🤖) to deploy ${ROBOT_CATALOG[planetId].code} "${ROBOT_CATALOG[planetId].nameEn}" here!`
      );
      this.notify();
      return;
    }

    this.robotCall = {
      planetId,
      active: true,
      arrived: false,
      travelRemainingS: 2.2,
      remainingS: 9.5,
      greetingEn: 'Hi boss! What do you need?',
      greetingRu: 'Привет, босс! Что тебе нужно?',
    };
    this.emitSound('ROBOT_CHIRP');
    this.notify();
  }

  interactWithToy(aimDir?: Vec3Tuple): void {
    if (!this.eva.active || !this.eva.planetId || !this.eva.nearbyToyId) return;
    const planetId = this.eva.planetId;
    const toyId = this.eva.nearbyToyId;

    this.lastToyEvent = {
      id: ++this.toyEventNonce,
      planetId,
      toyId,
      aimDir: aimDir ? { ...aimDir } : { x: 0, y: 1, z: 0 },
    };

    if (toyId === 'laser_cannon') {
      this.emitSound('LASER_SHOT');
    } else if (toyId === 'bounce_pad') {
      const planet = PLANETS[planetId];
      const up = new Vector3(
        this.eva.position.x - planet.position.x,
        this.eva.position.y - planet.position.y,
        this.eva.position.z - planet.position.z
      ).normalize();
      const vel = new Vector3(
        this.eva.velocity.x,
        this.eva.velocity.y,
        this.eva.velocity.z
      );
      const radNow = vel.dot(up);
      vel.addScaledVector(up, Math.max(0, 16.0 - radNow));
      this.eva = {
        ...this.eva,
        position: {
          x: this.eva.position.x + up.x * 0.3,
          y: this.eva.position.y + up.y * 0.3,
          z: this.eva.position.z + up.z * 0.3,
        },
        velocity: { x: vel.x, y: vel.y, z: vel.z },
        grounded: false,
      };
      this.emitSound('BOUNCE_PAD');
    } else if (toyId === 'party_stage') {
      this.eva = {
        ...this.eva,
        activeEmote: 'dance',
        emoteElapsed: 0,
        emoteTimer: 4.5,
      };
      this.emitSound('PARTY_FIREWORKS');
    }

    this.notify();
  }

  fastBuildRobotToy(planetId: PlanetId): void {
    if (this.mode !== 'freeflight') return;
    const bot = this.robots[planetId];
    if (!bot) return;

    const bp = ROBOT_CATALOG[planetId];
    const maxFacts = bp.factsEn.length;

    if (bot.discoveredCount < maxFacts) {
      const firstToyId = ROBOT_TOY_ORDER.find((t) => !bot.builtToys.includes(t)) ?? null;
      const addedFacts = maxFacts - bot.discoveredCount;
      this.robots = {
        ...this.robots,
        [planetId]: {
          ...bot,
          discoveredCount: maxFacts,
          exploreElapsedS: maxFacts * bp.discoveryIntervalS,
          unreadFacts: bot.unreadFacts + addedFacts,
          buildingToyId: firstToyId,
          toyBuildElapsedS: 0,
        },
      };
      if (firstToyId) {
        const toy = ROBOT_TOYS[firstToyId];
        this.emitSound('CHECKPOINT_SAVED');
        this.pushAlert(
          'info',
          `🤖 ${bp.code} "${bp.nameEn}" STARTED BUILDING ${toy.nameEn.toUpperCase()}!`,
          `All 6 facts unlocked! Ready in ${Math.round(toy.buildDurationS / 60)} min on ${PLANETS[planetId].name}.`
        );
      }
      this.saveProgress();
      this.notify();
      return;
    }

    if (bot.buildingToyId) {
      const completedId = bot.buildingToyId;
      const completedToy = ROBOT_TOYS[completedId];
      const nextBuilt = bot.builtToys.includes(completedId)
        ? [...bot.builtToys]
        : [...bot.builtToys, completedId];
      const nextBuilding = ROBOT_TOY_ORDER.find((t) => !nextBuilt.includes(t)) ?? null;

      this.robots = {
        ...this.robots,
        [planetId]: {
          ...bot,
          builtToys: nextBuilt,
          buildingToyId: nextBuilding,
          toyBuildElapsedS: 0,
          unreadBuilds: bot.unreadBuilds + 1,
        },
      };
      this.emitSound('OUTPOST_BUILT');
      this.pushAlert(
        'success',
        `🎉 ${bp.code} "${bp.nameEn}" BUILT ${completedToy.nameEn.toUpperCase()} ON ${PLANETS[planetId].name.toUpperCase()}!`,
        `${completedToy.icon} Visit ${PLANETS[planetId].name} on foot to try it out!`,
        7.0
      );
      this.saveProgress();
      this.notify();
    }
  }

  setPilotProfile(patch: Partial<PilotProfile>): void {
    const next: PilotProfile = { ...this.pilot };
    if (typeof patch.nickname === 'string') {
      next.nickname = patch.nickname.slice(0, 24);
    }
    if (patch.outfitId !== undefined && isValidOutfitId(patch.outfitId)) {
      next.outfitId = patch.outfitId;
    }
    if (patch.sizeId !== undefined && isValidCharacterSizeId(patch.sizeId)) {
      next.sizeId = patch.sizeId;
    }
    this.pilot = next;
    this.saveProgress();
    this.notify();
  }

  setHudPreferences(patch: Partial<HudPreferences>): void {
    if (patch.showControls !== undefined) {
      this.manualShowControlsOverride = true;
    }
    this.hudPreferences = {
      ...this.hudPreferences,
      ...patch,
    };
    this.emitSound('UI_CLICK');
    this.saveProgress();
    this.notify();
  }

  setPaused(v: boolean): void {
    this.paused = v;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  dismissDiscoveryBanner(): void {
    this.discoveryBanner = null;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  resetSave(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(SAVE_SLOTS_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_SAVE_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }

    const fresh = createDefaultSave();
    this.screen = 'TITLE';
    this.mode = fresh.mode;
    this.difficulty = fresh.difficulty;
    this.cameraMode = 'CHASE';
    this.resources = fresh.resources;
    this.tripCargo = fresh.tripCargo;
    this.upgrades = fresh.upgrades;
    this.discoveredPlanets = fresh.discoveredPlanets;
    this.outposts = fresh.outposts;
    this.flagsPlanted = fresh.flagsPlanted;
    this.currentLaunchpad = fresh.currentLaunchpad;
    this.totalLandings = fresh.totalLandings;
    this.pilot = { ...fresh.pilot };
    this.rocketDesign = { ...fresh.rocketDesign };
    this.robots = cloneRobotsMap(fresh.robots);
    this.robotCall = null;
    this.lastToyEvent = null;
    this.controlsLearned = fresh.controlsLearned;
    this.hudPreferences = { ...fresh.hudPreferences };
    this.saveSlots = [];
    this.activeSlotId = null;
    this.playTimeS = 0;
    this.autoSaveTimer = 0;
    this.activeConstruction = null;
    this.stationLocations = {};
    this.activeFlightTimeS = 0;
    this.hasLaunched = false;
    this.hasSteered = false;
    this.hasThrottled = false;
    this.manualShowControlsOverride = false;
    this.timedAlerts = [];
    this.failure = null;
    this.checkpoint = null;
    this.closeAllModals();
    this.paused = false;
    this.discoveryBanner = null;
    this.eva = emptyEvaState();
    this.crystals = [];
    this.landedCrystalsPlanet = null;
    this.currentLandingFlag = null;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.lastBrakingZone = 'CRUISE';

    const perks = this.getStationPerks();
    this.ship = createInitialShipState(
      this.currentLaunchpad,
      this.upgrades,
      pickDefaultTarget(this.currentLaunchpad),
      perks
    );
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget,
      perks
    );
    this.notify();
  }
}
