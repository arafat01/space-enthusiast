import { Vector3 } from 'three';
import { DIFFICULTIES } from '../data/difficulty';
import {
  DEFAULT_PILOT_PROFILE,
  isValidCharacterSizeId,
  isValidOutfitId,
} from '../data/outfits';
import { PLANET_ORDER, PLANETS, RESOURCE_META } from '../data/planets';
import { canAfford, deductCost, getShipSpecs, UPGRADE_CATALOG } from '../data/upgrades';
import type {
  ApproachCheckpoint,
  BrakingZone,
  CameraMode,
  ControlInput,
  CrystalNode,
  DifficultyId,
  EvaState,
  FailureReport,
  HudAlert,
  HudPreferences,
  PilotProfile,
  PlanetId,
  RadarTelemetry,
  ResourceId,
  ResourceInventory,
  SaveProgress,
  ShipPhysicsState,
  UpgradeKey,
  UpgradeLevels,
  Vec3Tuple,
} from '../types/game';
import { createInitialEvaState, spawnPlanetCrystals, stepEvaPhysics } from './evaPhysics';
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

const SAVE_STORAGE_KEY = 'space_enthusiast_save_v1';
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
  paused: boolean;
  pilot: PilotProfile;
  controlsLearned: boolean;
  hudPreferences: HudPreferences;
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
    nearShip: false,
    distanceToShip: 0,
    flagPlanted: false,
    flagPosition: null,
    flagNormal: null,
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

function createDefaultSave(): SaveProgress {
  return {
    difficulty: 'normal',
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
    pilot: { ...DEFAULT_PILOT_PROFILE },
    controlsLearned: false,
    hudPreferences: defaultHudPreferences(),
  };
}

function isValidPlanetId(value: unknown): value is PlanetId {
  return typeof value === 'string' && PLANET_ORDER.includes(value as PlanetId);
}

function isValidDifficulty(value: unknown): value is DifficultyId {
  return value === 'easy' || value === 'normal' || value === 'hard';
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

function loadSaveFromStorage(): SaveProgress {
  const fallback = createDefaultSave();
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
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
      controlsLearned,
      hudPreferences: sanitizeHudPreferences(parsed.hudPreferences, controlsLearned),
    };
  } catch {
    return fallback;
  }
}

function persistSaveToStorage(save: SaveProgress): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or private-browsing write errors
  }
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

  private timedAlerts: TimedAlert[] = [];
  private alertSeq = 0;
  private failure: FailureReport | null = null;
  private checkpoint: ApproachCheckpoint | null = null;
  private hangarOpen = false;
  private radarGuideOpen = false;
  private walkthroughOpen = false;
  private pilotModalOpen = false;
  private paused = false;
  private pilot: PilotProfile;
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
  private cachedSnapshot: GameSnapshot;

  constructor() {
    const saved = loadSaveFromStorage();
    this.difficulty = saved.difficulty;
    this.resources = saved.resources;
    this.tripCargo = saved.tripCargo;
    this.upgrades = saved.upgrades;
    this.discoveredPlanets = saved.discoveredPlanets;
    this.outposts = saved.outposts;
    this.flagsPlanted = saved.flagsPlanted;
    this.currentLaunchpad = saved.currentLaunchpad;
    this.totalLandings = saved.totalLandings;
    this.pilot = { ...saved.pilot };
    this.controlsLearned = saved.controlsLearned;
    this.hudPreferences = { ...saved.hudPreferences };

    const initialTarget = pickDefaultTarget(this.currentLaunchpad);
    this.ship = createInitialShipState(this.currentLaunchpad, this.upgrades, initialTarget);
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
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
    return {
      screen: this.screen,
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
      paused: this.paused,
      pilot: { ...this.pilot },
      controlsLearned: this.controlsLearned,
      hudPreferences: { ...this.hudPreferences },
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

  private saveProgress(): void {
    persistSaveToStorage({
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
      controlsLearned: this.controlsLearned,
      hudPreferences: { ...this.hudPreferences },
    });
  }

  private applyDifficultySpecToShip(): void {
    const specs = getShipSpecs(this.upgrades);
    const effectiveMaxQ =
      this.difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;
    this.ship = {
      ...this.ship,
      maxCoreFuel: specs.fuel.mass,
      maxTemperature: specs.heatShield.tMax,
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
    const planet = PLANETS[planetId];
    const effectiveMaxQ =
      this.difficulty === 'hard' ? specs.landing.qMax * 0.85 : specs.landing.qMax;

    const restaged: ShipPhysicsState = {
      ...this.ship,
      coreFuel: specs.fuel.mass,
      maxCoreFuel: specs.fuel.mass,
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
      maxTemperature: specs.heatShield.tMax,
      maxSafeQ: effectiveMaxQ,
      landedPlanet: planetId,
      launchOrigin: planetId,
    };
    restaged.totalMass = computeShipMass(restaged);
    this.ship = restaged;
  }

  private handlePhysicsEvents(events: PhysicsEvent[]): void {
    for (const evt of events) {
      switch (evt.type) {
        case 'IGNITION':
          this.emitSound('IGNITION');
          this.pushAlert('info', 'LIFTOFF!', evt.message);
          break;
        case 'BOOSTER_BURNOUT':
          this.pushAlert('warning', 'SIDE BOOSTERS EMPTY — PRESS [X]', 'Drop empty side boosters to fly much farther.');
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

  startGame(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
    this.screen = 'PLAYING';
    this.failure = null;
    this.checkpoint = null;
    this.hangarOpen = false;
    this.radarGuideOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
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

    const target = pickDefaultTarget(this.currentLaunchpad);
    this.ship = createInitialShipState(this.currentLaunchpad, this.upgrades, target);
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
    );
    this.emitSound('UI_CLICK');
    this.saveProgress();
    this.notify();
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
    this.hangarOpen = false;
    this.radarGuideOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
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

    const moon = PLANETS.moon;
    const base = createInitialShipState('earth', this.upgrades, 'moon');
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
      'moon'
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
    this.screen = 'TITLE';
    this.hangarOpen = false;
    this.radarGuideOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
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
      this.ship.lockedTarget
    );
    if (!DIFFICULTIES[d].checkpointEnabled) {
      this.checkpoint = null;
    }
    this.saveProgress();
    this.notify();
  }

  update(dt: number, input: ControlInput, interactHold: boolean): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    if (clampedDt === 0) return;

    // Pause simulation completely whenever menus, walkthrough, radar guide, pilot customizer, or hangar are open
    if (
      this.screen !== 'PLAYING' ||
      this.failure !== null ||
      this.paused ||
      this.walkthroughOpen ||
      this.radarGuideOpen ||
      this.hangarOpen ||
      this.pilotModalOpen
    ) {
      this.accumulator = 0;
      return;
    }

    this.elapsedTime += clampedDt;
    this.pruneAlerts();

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
          subDt
        );
        this.eva = res.eva;
        this.crystals = res.crystals;

        if (res.collected) {
          const { resource, amount } = res.collected;
          const meta = RESOURCE_META[resource];
          const atOutpost =
            this.eva.planetId !== null && this.outposts.includes(this.eva.planetId);
          if (atOutpost) {
            this.resources = {
              ...this.resources,
              [resource]: this.resources[resource] + amount,
            };
          } else {
            this.tripCargo = {
              ...this.tripCargo,
              [resource]: this.tripCargo[resource] + amount,
            };
          }
          this.emitSound('CRYSTAL_COLLECTED');
          this.pushAlert(
            'success',
            `+${amount} ${meta.short.toUpperCase()} COLLECTED`,
            meta.name
          );
          this.saveProgress();
        }
      } else {
        const result = stepShipPhysics(
          this.ship,
          input,
          this.upgrades,
          this.difficulty,
          this.elapsedTime,
          subDt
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
          this.strandedTimer += FIXED_DT;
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

    // Bank cargo and restage ship automatically if landing at Earth or a built Outpost
    if (this.outposts.includes(planetId)) {
      this.bankTripCargo(true);
      this.currentLaunchpad = planetId;
      this.restageShipAtCurrentPad(planetId);
    }

    // Spawn surface mineral crystals for this landing
    this.crystals = spawnPlanetCrystals(planetId, this.ship.position);
    this.landedCrystalsPlanet = planetId;

    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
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
    const boostersReady = this.ship.boostersAttached && this.ship.boosterFuel > 0;
    const shipMass = computeShipMass(this.ship);
    const padWeight = shipMass * originPlanet.surfaceGravity;
    // Target a calm, steady TWR ~1.28 liftoff (paired with the smooth ascent speed limiter)
    // so tilting 25-35° keeps climbing cleanly instead of sinking back toward the ground
    const desiredTotalThrust = Math.max(padWeight * 1.28, shipMass * 3.0);
    const initialBoosterThrust = boostersReady ? BOOSTER_THRUST * 0.76 : 0;
    const neededMainThrust = Math.max(0, desiredTotalThrust - initialBoosterThrust);
    const calmThrottle = Math.min(
      1.0,
      Math.max(boostersReady ? 0.3 : 0.42, neededMainThrust / Math.max(1, specs.engines.thrust))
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
    this.hangarOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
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
        this.ship.lockedTarget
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
        this.ship.lockedTarget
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
      planetId
    );
    this.lastBrakingZone = this.radar.zone;
    this.emitSound('UI_CLICK');
    this.notify();
  }

  private lastEvaToggleAt = 0;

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
    this.hangarOpen = false;
    this.radarGuideOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
    this.emitSound('UI_CLICK');
    this.pushAlert('info', `SPACEWALK — ${PLANETS[planetId].name.toUpperCase()}`, 'Mine crystals [Hold E], plant flag, or build Outpost [O].');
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
    };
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
    const planetId = this.eva.active ? this.eva.planetId : this.ship.landedPlanet;
    if (!planetId) return;

    if (this.outposts.includes(planetId)) {
      this.pushAlert('info', 'OUTPOST ALREADY BUILT', `${PLANETS[planetId].outpostName} is operational.`);
      this.notify();
      return;
    }

    const planet = PLANETS[planetId];
    const combined = combineInventories(this.resources, this.tripCargo);
    if (!canAfford(combined, planet.outpostCost)) {
      this.pushAlert('warning', 'INSUFFICIENT RESOURCES', `Gather more minerals to build ${planet.outpostName}.`);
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

    // Establishing an Outpost immediately banks any remaining trip cargo and restages the lander
    this.resources = combineInventories(nextResources, nextTripCargo);
    this.tripCargo = emptyInventory();
    this.outposts = [...this.outposts, planetId];
    this.currentLaunchpad = planetId;
    this.restageShipAtCurrentPad(planetId);

    this.emitSound('OUTPOST_BUILT');
    this.pushAlert(
      'success',
      `${planet.outpostName.toUpperCase()} BUILT!`,
      'Unlocked forward launchpad, refuel bay & Hangar access.'
    );
    this.saveProgress();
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

    if (!canAfford(this.resources, nextTierSpec.cost)) {
      this.pushAlert('warning', 'INSUFFICIENT RESOURCES', `Cannot afford ${nextTierSpec.name}.`);
      this.notify();
      return;
    }

    this.resources = deductCost(this.resources, nextTierSpec.cost);
    this.upgrades = {
      ...this.upgrades,
      [key]: currentTier + 1,
    };

    // Immediately upgrade ship stats if currently parked on a launchpad
    if (this.ship.phase === 'PRELAUNCH' && this.ship.landedPlanet && this.outposts.includes(this.ship.landedPlanet)) {
      this.restageShipAtCurrentPad(this.ship.landedPlanet);
    } else {
      this.applyDifficultySpecToShip();
    }

    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
    );
    this.emitSound('UPGRADE_BOUGHT');
    this.pushAlert('success', `UPGRADED: ${nextTierSpec.name}`, nextTierSpec.summary);
    this.saveProgress();
    this.notify();
  }

  selectLaunchpad(planetId: PlanetId): void {
    if (!this.outposts.includes(planetId)) {
      this.pushAlert('warning', 'OUTPOST REQUIRED', `Build an Outpost on ${PLANETS[planetId].name} first.`);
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
    this.hangarOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
    this.paused = false;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.lastBrakingZone = 'CRUISE';
    this.accumulator = 0;

    const lockedTarget =
      this.ship.lockedTarget && this.ship.lockedTarget !== targetPad
        ? this.ship.lockedTarget
        : pickDefaultTarget(targetPad);

    this.ship = createInitialShipState(targetPad, this.upgrades, lockedTarget);
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
    );

    this.emitSound('UI_CLICK');
    this.pushAlert('info', `READY AT ${PLANETS[targetPad].outpostName.toUpperCase()}`, 'Fuel, side boosters & nose cone ready.');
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
    this.hangarOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
    this.paused = false;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.accumulator = 0;
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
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
    this.hangarOpen = v;
    if (v) {
      this.radarGuideOpen = false;
      this.walkthroughOpen = false;
      this.pilotModalOpen = false;
    }
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setRadarGuideOpen(v: boolean): void {
    this.radarGuideOpen = v;
    if (v) {
      this.hangarOpen = false;
      this.walkthroughOpen = false;
      this.pilotModalOpen = false;
    }
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setWalkthroughOpen(v: boolean): void {
    this.walkthroughOpen = v;
    if (v) {
      this.hangarOpen = false;
      this.radarGuideOpen = false;
      this.pilotModalOpen = false;
    }
    this.emitSound('UI_CLICK');
    this.notify();
  }

  setPilotModalOpen(open: boolean): void {
    this.pilotModalOpen = open;
    if (open) {
      this.hangarOpen = false;
      this.radarGuideOpen = false;
      this.walkthroughOpen = false;
    }
    this.emitSound('UI_CLICK');
    this.notify();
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
        window.localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }

    const fresh = createDefaultSave();
    this.screen = 'TITLE';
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
    this.controlsLearned = fresh.controlsLearned;
    this.hudPreferences = { ...fresh.hudPreferences };
    this.activeFlightTimeS = 0;
    this.hasLaunched = false;
    this.hasSteered = false;
    this.hasThrottled = false;
    this.manualShowControlsOverride = false;
    this.timedAlerts = [];
    this.failure = null;
    this.checkpoint = null;
    this.hangarOpen = false;
    this.radarGuideOpen = false;
    this.walkthroughOpen = false;
    this.pilotModalOpen = false;
    this.paused = false;
    this.discoveryBanner = null;
    this.eva = emptyEvaState();
    this.crystals = [];
    this.landedCrystalsPlanet = null;
    this.currentLandingFlag = null;
    this.strandedTimer = 0;
    this.isStrandedInSpace = false;
    this.lastBrakingZone = 'CRUISE';

    this.ship = createInitialShipState(
      this.currentLaunchpad,
      this.upgrades,
      pickDefaultTarget(this.currentLaunchpad)
    );
    this.applyDifficultySpecToShip();
    this.radar = computeRadarTelemetry(
      this.ship,
      this.upgrades,
      this.difficulty,
      this.ship.lockedTarget
    );
    this.notify();
  }
}
