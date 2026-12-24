import * as THREE from 'three';
import type { PilotProfile } from '../data/outfits';
import { PLANETS, PLANET_ORDER } from '../data/planets';
import type {
  CameraMode,
  CrystalNode,
  DeployedRobotState,
  EvaState,
  PlanetId,
  RadarTelemetry,
  RobotCallState,
  RocketDesign,
  ShipPhysicsState,
  StationConstructionState,
  StationLocation,
  StationScreenMarker,
  ToyInteractionEvent,
  Vec3Tuple,
} from '../types/game';
import { AstronautModel } from './AstronautModel';
import { CockpitModel } from './CockpitModel';
import { SolarSystemWorld } from './PlanetBuilder';
import { RocketModel, createDetachedPartMesh, disposeDetachedPartMesh } from './RocketModel';

export interface ScreenMarker {
  x: number;
  y: number;
  visible: boolean;
  inFront: boolean;
}

export interface PlanetScreenMarker extends ScreenMarker {
  distance: number;
}

export interface RenderFrameParams {
  ship: ShipPhysicsState;
  eva: EvaState;
  radar: RadarTelemetry;
  cameraMode: CameraMode;
  outposts: PlanetId[];
  crystals: CrystalNode[];
  pilot?: PilotProfile;
  rocketDesign?: RocketDesign;
  robots?: Partial<Record<PlanetId, DeployedRobotState>>;
  robotCall?: RobotCallState | null;
  lastToyEvent?: ToyInteractionEvent | null;
  activeConstruction?: StationConstructionState | null;
  stationLocations?: Partial<Record<PlanetId, StationLocation>>;
  flagsPlanted?: Array<{ planetId: PlanetId; position: Vec3Tuple; normal: Vec3Tuple }>;
  dt: number;
  elapsedTime: number;
}

interface AtmoSkyProfile {
  surfaceColor: THREE.Color;
  midColor: THREE.Color;
  fogDensity: number;
}

const SPACE_BG_COLOR = new THREE.Color('#050914');
const SPACE_HEMI_SKY = new THREE.Color('#90BCFF');
const SPACE_HEMI_GROUND = new THREE.Color('#141B30');

const ATMO_SKY_PROFILES: Partial<Record<PlanetId, AtmoSkyProfile>> = {
  earth: {
    surfaceColor: new THREE.Color('#4DA6E8'),
    midColor: new THREE.Color('#184685'),
    fogDensity: 0.0016,
  },
  mars: {
    surfaceColor: new THREE.Color('#C6764E'),
    midColor: new THREE.Color('#6E3422'),
    fogDensity: 0.0022,
  },
  venus: {
    surfaceColor: new THREE.Color('#D49336'),
    midColor: new THREE.Color('#8C561B'),
    fogDensity: 0.0038,
  },
  titan: {
    surfaceColor: new THREE.Color('#A66026'),
    midColor: new THREE.Color('#592F14'),
    fogDensity: 0.0042,
  },
};

// Rotates standard Three.js camera/cockpit frame (-Z forward, +Y up, +X right)
// into ship-local frame (+Y nose forward, +Z dorsal up, +X right)
const SHIP_TO_COCKPIT_QUAT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  Math.PI / 2
);

export class SolarSystemRenderer {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sceneBgColor = new THREE.Color('#050914');
  private readonly atmoFog = new THREE.FogExp2('#4DA6E8', 0);

  private readonly world: SolarSystemWorld;
  private readonly rocket: RocketModel;
  private readonly cockpit: CockpitModel;
  private readonly astronaut: AstronautModel;

  private readonly detachedMeshes = new Map<string, THREE.Group>();

  // Pre-allocated all-planet screen markers (zero per-frame allocations)
  private readonly planetMarkers: Record<PlanetId, PlanetScreenMarker> = {
    earth: { x: 0.5, y: 0.5, visible: false, inFront: false, distance: 0 },
    moon: { x: 0.5, y: 0.5, visible: false, inFront: false, distance: 0 },
    mars: { x: 0.5, y: 0.5, visible: false, inFront: false, distance: 0 },
    venus: { x: 0.5, y: 0.5, visible: false, inFront: false, distance: 0 },
    mercury: { x: 0.5, y: 0.5, visible: false, inFront: false, distance: 0 },
    titan: { x: 0.5, y: 0.5, visible: false, inFront: false, distance: 0 },
  };
  private stationMarkers: StationScreenMarker[] = [];

  // Orbital pointer-drag camera offsets (CHASE mode) + independent GTA/CS2 EVA camera
  private isDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private orbitYaw = 0;
  private orbitPitch = 0.22;
  private chaseDistance = 19.5;
  private evaCameraYaw = 0;
  private evaCameraPitch = 0.28;

  // GTA / CS2-style Pointer Lock & optional virtual flight stick mouse-steer state
  private pointerLocked = false;
  private mouseSteerEnabled = false;
  private mouseAimX = 0;
  private mouseAimY = 0;
  private lastMouseSteerTime = 0;
  private readonly pointerLockListeners = new Set<(locked: boolean) => void>();

  // Smooth camera tracking state
  private cameraInitialized = false;
  private readonly smoothCamPos = new THREE.Vector3();
  private readonly smoothCamLook = new THREE.Vector3();
  private readonly smoothCamUp = new THREE.Vector3(0, 1, 0);
  private readonly smoothAstroFocus = new THREE.Vector3();
  private lastWasEva = false;
  private lastCameraMode: CameraMode = 'CHASE';
  private impactShake = 0;
  private lastPhase: ShipPhysicsState['phase'] = 'PRELAUNCH';

  // Reusable scratch math objects (zero hot-loop allocations)
  private readonly tmpShipPos = new THREE.Vector3();
  private readonly tmpShipQuat = new THREE.Quaternion();
  private readonly tmpShipNose = new THREE.Vector3();
  private readonly tmpShipDorsal = new THREE.Vector3();
  private readonly tmpShipRight = new THREE.Vector3();
  private readonly tmpPlanetPos = new THREE.Vector3();
  private readonly tmpSurfaceNormal = new THREE.Vector3();
  private readonly tmpDesiredPos = new THREE.Vector3();
  private readonly tmpDesiredLook = new THREE.Vector3();
  private readonly tmpDesiredUp = new THREE.Vector3();
  private readonly tmpOffset = new THREE.Vector3();
  private readonly tmpRef = new THREE.Vector3();
  private readonly tmpEast = new THREE.Vector3();
  private readonly tmpNorth = new THREE.Vector3();
  private readonly tmpTangentFwd = new THREE.Vector3();
  private readonly tmpTangentRight = new THREE.Vector3();
  private readonly tmpAstroPos = new THREE.Vector3();
  private readonly tmpShake = new THREE.Vector3();
  private readonly tmpProject = new THREE.Vector3();
  private readonly tmpCamSpace = new THREE.Vector3();
  private readonly tmpCockpitQuat = new THREE.Quaternion();
  private readonly tmpCockpitOffset = new THREE.Vector3();
  private readonly tmpInvCamMatrix = new THREE.Matrix4();
  private readonly worldZ = new THREE.Vector3(0, 0, 1);
  private readonly worldX = new THREE.Vector3(1, 0, 0);

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      logarithmicDepthBuffer: true,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    const dom = this.renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.touchAction = 'none';
    this.container.appendChild(dom);

    this.scene = new THREE.Scene();
    this.scene.background = this.sceneBgColor;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.2, 110000);
    this.renderer.setSize(width, height, false);

    // Rich Pixar-meets-Outer-Wilds ambient & rim fill complementing SolarSystemWorld's radial Sun PointLight
    this.hemiLight = new THREE.HemisphereLight('#90BCFF', '#141B30', 0.62);
    this.scene.add(this.hemiLight);

    const rimLight = new THREE.DirectionalLight('#66D4FF', 0.34);
    rimLight.position.set(-1, 0.6, -0.8).normalize();
    this.scene.add(rimLight);

    // Build all world & actor 3D sub-models
    this.world = new SolarSystemWorld();
    this.scene.add(this.world.group);

    this.rocket = new RocketModel();
    this.scene.add(this.rocket.group);

    this.cockpit = new CockpitModel();
    this.cockpit.group.visible = false;
    this.scene.add(this.cockpit.group);

    this.astronaut = new AstronautModel();
    this.astronaut.group.visible = false;
    this.scene.add(this.astronaut.group);

    // Bind Pointer Lock + mouse-drag orbital camera controls
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onDocPointerLockChange);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.pointerLocked || this.mouseSteerEnabled || this.lastWasEva) {
      e.preventDefault();
    }
  };

  private readonly onDocPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked === locked) return;
    this.pointerLocked = locked;
    if (!locked) {
      this.mouseAimX = 0;
      this.mouseAimY = 0;
    }
    for (const cb of this.pointerLockListeners) {
      cb(locked);
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    // Guard against occasional OS/browser pointer-lock first-frame delta spikes
    const mx = THREE.MathUtils.clamp(e.movementX, -140, 140);
    const my = THREE.MathUtils.clamp(e.movementY, -140, 140);

    if (this.lastWasEva) {
      this.evaCameraYaw += mx * 0.0026;
      this.evaCameraPitch = THREE.MathUtils.clamp(this.evaCameraPitch + my * 0.0022, -0.12, 1.08);
    } else if (this.mouseSteerEnabled) {
      this.mouseAimX = THREE.MathUtils.clamp(this.mouseAimX + mx * 0.0028, -1, 1);
      this.mouseAimY = THREE.MathUtils.clamp(this.mouseAimY + my * 0.0028, -1, 1);
      this.lastMouseSteerTime = performance.now() * 0.001;
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;

    // Right-click in flight mouse-steer mode recenters virtual flight stick immediately
    if (e.button === 2 && !this.lastWasEva && this.mouseSteerEnabled) {
      this.mouseAimX = 0;
      this.mouseAimY = 0;
      return;
    }

    // Request GTA / CS2-style Pointer Lock on left-click in EVA or active Flight Mouse-Steer mode
    if (e.button === 0 && !this.pointerLocked && (this.lastWasEva || this.mouseSteerEnabled)) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Fallback smoothly to drag look if Pointer Lock is disallowed by environment
      }
    }

    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.pointerLocked) return;
    if (!this.isDragging || (this.activePointerId !== null && e.pointerId !== this.activePointerId)) {
      return;
    }
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const sens = 0.0062;
    if (this.lastWasEva) {
      this.evaCameraYaw += dx * sens;
      this.evaCameraPitch = THREE.MathUtils.clamp(this.evaCameraPitch + dy * sens, -0.12, 1.08);
    } else {
      this.orbitYaw -= dx * sens;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * sens, -1.05, 1.2);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.lastWasEva || this.lastCameraMode === 'COCKPIT') return;
    this.chaseDistance = THREE.MathUtils.clamp(this.chaseDistance + e.deltaY * 0.012, 11.5, 42);
  };

  public getEvaCameraYaw(): number {
    return this.evaCameraYaw;
  }

  public setMouseSteerEnabled(enabled: boolean): void {
    this.mouseSteerEnabled = enabled;
    if (!enabled) {
      this.mouseAimX = 0;
      this.mouseAimY = 0;
      if (this.pointerLocked && !this.lastWasEva) {
        this.exitPointerLock();
      }
    }
  }

  public getMouseFlightSteer(): {
    pitch: number;
    yaw: number;
    reticleX: number;
    reticleY: number;
    locked: boolean;
  } {
    const active = this.pointerLocked && this.mouseSteerEnabled && !this.lastWasEva;
    if (!active) {
      return { pitch: 0, yaw: 0, reticleX: 0, reticleY: 0, locked: false };
    }
    const applyDeadzone = (v: number): number => {
      const a = Math.abs(v);
      if (a <= 0.06) return 0;
      return Math.sign(v) * ((a - 0.06) / (1 - 0.06));
    };
    return {
      pitch: -applyDeadzone(this.mouseAimY),
      yaw: applyDeadzone(this.mouseAimX),
      reticleX: this.mouseAimX,
      reticleY: this.mouseAimY,
      locked: true,
    };
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore browser exit errors
      }
    }
  }

  public onPointerLockChange(cb: (locked: boolean) => void): () => void {
    this.pointerLockListeners.add(cb);
    return () => {
      this.pointerLockListeners.delete(cb);
    };
  }

  public resetCameraOrbit(): void {
    this.orbitYaw = 0;
    this.orbitPitch = 0.22;
    this.evaCameraYaw = 0;
    this.evaCameraPitch = 0.28;
    this.mouseAimX = 0;
    this.mouseAimY = 0;
    this.chaseDistance = 19.5;
  }

  public syncFlag(planetId: PlanetId, pos: Vec3Tuple, normal: Vec3Tuple): void {
    this.world.syncFlags(planetId, pos, normal);
  }

  public resize(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
  }

  public getPlanetMarkers(): Record<PlanetId, PlanetScreenMarker> {
    return this.planetMarkers;
  }

  public getCameraForward(): Vec3Tuple {
    this.camera.getWorldDirection(this.tmpCamSpace).normalize();
    return { x: this.tmpCamSpace.x, y: this.tmpCamSpace.y, z: this.tmpCamSpace.z };
  }

  public getStationMarkers(): StationScreenMarker[] {
    return this.stationMarkers;
  }

  private syncDetachedParts(ship: ShipPhysicsState): void {
    const activeIds = new Set<string>();

    for (const part of ship.detachedParts) {
      activeIds.add(part.id);
      let mesh = this.detachedMeshes.get(part.id);
      if (!mesh) {
        mesh = createDetachedPartMesh(part.kind);
        this.scene.add(mesh);
        this.detachedMeshes.set(part.id, mesh);
      }
      mesh.position.set(part.position.x, part.position.y, part.position.z);
      mesh.quaternion.set(
        part.quaternion[0],
        part.quaternion[1],
        part.quaternion[2],
        part.quaternion[3]
      );
    }

    for (const [id, mesh] of this.detachedMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        disposeDetachedPartMesh(mesh);
        this.detachedMeshes.delete(id);
      }
    }
  }

  private computeShakeOffset(ship: ShipPhysicsState, eva: EvaState, dt: number, elapsedTime: number): void {
    // Brief, soft damped impact thud ONLY on crash/failure — ZERO continuous shake during flight or EVA!
    if (ship.phase === 'FAILURE' && this.lastPhase !== 'FAILURE') {
      this.impactShake = 1.0;
    }
    this.lastPhase = ship.phase;

    if (this.impactShake > 0) {
      this.impactShake *= Math.exp(-dt * 6.5);
      if (this.impactShake < 0.002) {
        this.impactShake = 0;
      }
    }

    if (eva.active || this.impactShake <= 0) {
      this.tmpShake.set(0, 0, 0);
      return;
    }

    // Soft, low-frequency damped impact thud (scales gently inside cockpit)
    const modeScale = this.lastCameraMode === 'COCKPIT' ? 0.16 : 1.0;
    const m = this.impactShake * this.impactShake * 0.28 * modeScale;

    this.tmpShake.set(
      Math.sin(elapsedTime * 19.0) * m,
      Math.cos(elapsedTime * 16.0) * m,
      Math.sin(elapsedTime * 14.0) * m * 0.6
    );
  }

  private updateCamera(
    ship: ShipPhysicsState,
    eva: EvaState,
    cameraMode: CameraMode,
    dt: number,
    elapsedTime: number
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const wasEva = this.lastWasEva;
    const modeChanged = this.lastCameraMode !== cameraMode || wasEva !== eva.active;
    this.lastCameraMode = cameraMode;
    this.lastWasEva = eva.active;

    if (wasEva && !eva.active && !this.mouseSteerEnabled && this.pointerLocked) {
      this.exitPointerLock();
    }

    this.computeShakeOffset(ship, eva, safeDt, elapsedTime);

    // =========================================================================
    // CASE A: DECOUPLED GTA / CS2-STYLE EVA 3RD-PERSON SPHERICAL CAMERA
    // =========================================================================
    if (eva.active && eva.planetId) {
      this.rocket.setCockpitMode(false);
      this.cockpit.group.visible = false;

      // On first frame entering EVA from rocket, start behind astronaut's initial heading;
      // thereafter evaCameraYaw is 100% independent and NEVER auto-recenters while walking!
      if (modeChanged && !wasEva) {
        this.evaCameraYaw = eva.headingYaw;
        this.evaCameraPitch = 0.28;
      }

      const planet = PLANETS[eva.planetId];
      this.tmpPlanetPos.set(planet.position.x, planet.position.y, planet.position.z);
      this.tmpAstroPos.set(eva.position.x, eva.position.y, eva.position.z);

      // Single unified smooth focus point prevents any competing camera/target damping jitter during Space jumps
      const snapEva = !this.cameraInitialized || modeChanged;
      if (snapEva) {
        this.smoothAstroFocus.copy(this.tmpAstroPos);
      } else {
        const focusLerp = 1 - Math.exp(-safeDt * 18.0);
        this.smoothAstroFocus.lerp(this.tmpAstroPos, focusLerp);
      }

      // Canonical spherical tangent basis (identical to AstronautModel & EVA physics)
      this.tmpSurfaceNormal.copy(this.smoothAstroFocus).sub(this.tmpPlanetPos).normalize();
      if (Math.abs(this.tmpSurfaceNormal.z) < 0.92) {
        this.tmpRef.set(0, 0, -1);
      } else {
        this.tmpRef.set(0, 1, 0);
      }
      this.tmpEast.crossVectors(this.tmpRef, this.tmpSurfaceNormal).normalize();
      this.tmpNorth.crossVectors(this.tmpSurfaceNormal, this.tmpEast).normalize();

      // camFwd = east * sin(evaCameraYaw) + north * cos(evaCameraYaw)
      this.tmpTangentFwd
        .copy(this.tmpEast)
        .multiplyScalar(Math.sin(this.evaCameraYaw))
        .addScaledVector(this.tmpNorth, Math.cos(this.evaCameraYaw))
        .normalize();
      this.tmpTangentRight.crossVectors(this.tmpTangentFwd, this.tmpSurfaceNormal).normalize();

      const charH = this.astronaut.getCharacterHeight();
      const baseBack = 5.4 + charH * 0.5;
      const camBack = baseBack * Math.cos(this.evaCameraPitch);
      const camHeight = charH * 0.92 + (4.5 + charH * 0.35) * Math.sin(this.evaCameraPitch);
      const lookHeight = charH * 0.72;

      this.tmpDesiredPos
        .copy(this.smoothAstroFocus)
        .addScaledVector(this.tmpTangentFwd, -camBack)
        .addScaledVector(this.tmpSurfaceNormal, camHeight)
        .addScaledVector(this.tmpTangentRight, 0.55 + charH * 0.06);

      // Prevent camera from clipping below planet surface
      const distFromCenter = this.tmpDesiredPos.distanceTo(this.tmpPlanetPos);
      const minSurfaceR = planet.radius + 1.25;
      if (distFromCenter < minSurfaceR) {
        this.tmpDesiredPos
          .sub(this.tmpPlanetPos)
          .normalize()
          .multiplyScalar(minSurfaceR)
          .add(this.tmpPlanetPos);
      }

      this.tmpDesiredLook
        .copy(this.smoothAstroFocus)
        .addScaledVector(this.tmpSurfaceNormal, lookHeight)
        .addScaledVector(this.tmpTangentFwd, 4.0);

      const upLerp = snapEva ? 1.0 : 1 - Math.exp(-safeDt * 12.0);
      this.smoothCamPos.copy(this.tmpDesiredPos);
      this.smoothCamLook.copy(this.tmpDesiredLook);
      this.smoothCamUp.lerp(this.tmpSurfaceNormal, upLerp).normalize();
      this.cameraInitialized = true;

      this.camera.position.copy(this.smoothCamPos);
      this.camera.up.copy(this.smoothCamUp);
      this.camera.lookAt(this.smoothCamLook);
      return;
    }

    // =========================================================================
    // CASE B: 1ST-PERSON COCKPIT MODE (INSIDE RETRO-NASA CANOPY)
    // =========================================================================
    if (cameraMode === 'COCKPIT') {
      this.rocket.setCockpitMode(true);
      this.cockpit.group.visible = true;

      // Mount cockpit at rocket capsule position aligned with ship nose (+Y -> cockpit -Z) & dorsal (+Z -> cockpit +Y)
      this.tmpCockpitQuat.copy(this.tmpShipQuat).multiply(SHIP_TO_COCKPIT_QUAT);
      this.tmpCockpitOffset.set(0, 2.05, 0).applyQuaternion(this.tmpShipQuat);
      this.cockpit.group.position.copy(this.tmpShipPos).add(this.tmpCockpitOffset);
      this.cockpit.group.quaternion.copy(this.tmpCockpitQuat);

      // Position camera at pilot eye point inside canopy looking straight out front glass
      this.tmpOffset.set(0, 0.08, 0.24).applyQuaternion(this.tmpCockpitQuat);
      this.camera.position.copy(this.cockpit.group.position).add(this.tmpOffset).add(this.tmpShake);
      this.camera.quaternion.copy(this.tmpCockpitQuat);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.tmpCockpitQuat);

      // Sync smooth chase state so switching back to CHASE starts cleanly nearby
      this.smoothCamPos.copy(this.camera.position);
      this.smoothCamLook.copy(this.tmpShipPos).addScaledVector(this.tmpShipNose, 10);
      this.smoothCamUp.copy(this.tmpShipDorsal);
      this.cameraInitialized = true;
      return;
    }

    // =========================================================================
    // CASE C: 3RD-PERSON CHASE CAMERA WITH MOUSE-DRAG ORBIT & SMOOTH AUTO-RECENTER
    // =========================================================================
    this.rocket.setCockpitMode(false);
    this.cockpit.group.visible = false;

    // Auto-recenter orbital drag smoothly during active flight
    if (!this.isDragging && ship.phase !== 'PRELAUNCH') {
      const recenter = Math.exp(-safeDt * 1.45);
      this.orbitYaw *= recenter;
      this.orbitPitch = THREE.MathUtils.lerp(0.22, this.orbitPitch, recenter);
    }

    const dominantCfg = ship.dominantPlanet ? PLANETS[ship.dominantPlanet] : null;
    // Stay horizon-framed while lifting off land & climbing through lower cloud decks,
    // then smoothly transition to full orbital chase framing as the planet curves into a sphere!
    const padTransitionStart = dominantCfg
      ? dominantCfg.atmoHeight > 0
        ? dominantCfg.atmoHeight * 0.36
        : Math.max(45, dominantCfg.radius * 0.22)
      : 0;
    const padTransitionTop = dominantCfg
      ? dominantCfg.atmoHeight > 0
        ? dominantCfg.atmoHeight * 1.12
        : Math.max(120, dominantCfg.radius * 0.55)
      : 0;
    const nearSurface = dominantCfg !== null && ship.altitude < padTransitionTop;

    // Compute orbital space chase framing (behind tail -Y, dorsal +Z, looking ahead of nose)
    const spaceBlend = dominantCfg
      ? THREE.MathUtils.smoothstep(ship.altitude, padTransitionStart, padTransitionTop)
      : 1.0;

    // 1. Space-relative desired offset
    const spaceDist = this.chaseDistance;
    // Build orthonormal camera-orbit frame in ship space: back = -nose, up = dorsal, right = right
    const cosP = Math.cos(this.orbitPitch);
    const sinP = Math.sin(this.orbitPitch);
    const cosY = Math.cos(this.orbitYaw);
    const sinY = Math.sin(this.orbitYaw);

    // Default space view (orbitYaw=0, orbitPitch=0.22): behind tail & slightly dorsal
    const spaceLocalX = sinY * cosP * spaceDist;
    const spaceLocalY = -cosY * cosP * spaceDist;
    const spaceLocalZ = sinP * spaceDist + 3.2;

    const spaceDesiredPos = this.tmpOffset
      .copy(this.tmpShipPos)
      .addScaledVector(this.tmpShipRight, spaceLocalX)
      .addScaledVector(this.tmpShipNose, spaceLocalY)
      .addScaledVector(this.tmpShipDorsal, spaceLocalZ);

    if (nearSurface && dominantCfg) {
      // 2. Planet-horizon grounded framing so launchpad & landing never clip into ground!
      this.tmpPlanetPos.set(dominantCfg.position.x, dominantCfg.position.y, dominantCfg.position.z);
      this.tmpSurfaceNormal.copy(this.tmpShipPos).sub(this.tmpPlanetPos).normalize();

      // Project ship dorsal (+Z) onto planet tangent plane for stable camera azimuth
      this.tmpTangentFwd
        .copy(this.tmpShipDorsal)
        .addScaledVector(this.tmpSurfaceNormal, -this.tmpShipDorsal.dot(this.tmpSurfaceNormal));
      if (this.tmpTangentFwd.lengthSq() < 1e-4) {
        this.tmpTangentFwd
          .copy(Math.abs(this.tmpSurfaceNormal.z) < 0.9 ? this.worldZ : this.worldX)
          .addScaledVector(
            this.tmpSurfaceNormal,
            -(Math.abs(this.tmpSurfaceNormal.z) < 0.9 ? this.tmpSurfaceNormal.z : this.tmpSurfaceNormal.x)
          );
      }
      this.tmpTangentFwd.normalize();
      this.tmpTangentRight.crossVectors(this.tmpSurfaceNormal, this.tmpTangentFwd).normalize();

      const surfPitch = THREE.MathUtils.clamp(this.orbitPitch, -0.18, 1.12);
      const horizR = spaceDist * Math.cos(surfPitch);
      const vertH = spaceDist * Math.sin(surfPitch) + 1.4;

      const padX = Math.sin(this.orbitYaw) * horizR;
      const padZ = Math.cos(this.orbitYaw) * horizR;

      this.tmpDesiredPos
        .copy(this.tmpShipPos)
        .addScaledVector(this.tmpTangentRight, padX)
        .addScaledVector(this.tmpTangentFwd, padZ)
        .addScaledVector(this.tmpSurfaceNormal, vertH);

      // Blend smoothly from surface horizon framing to full 3D space chase framing as altitude increases
      this.tmpDesiredPos.lerp(spaceDesiredPos, spaceBlend);

      // Hard safety clamp above planet surface terrain
      const camR = this.tmpDesiredPos.distanceTo(this.tmpPlanetPos);
      const minR = dominantCfg.radius + 2.2;
      if (camR < minR) {
        this.tmpDesiredPos
          .sub(this.tmpPlanetPos)
          .normalize()
          .multiplyScalar(minR)
          .add(this.tmpPlanetPos);
      }

      this.tmpDesiredUp.copy(this.tmpSurfaceNormal).lerp(this.tmpShipDorsal, spaceBlend).normalize();
      this.tmpDesiredLook
        .copy(this.tmpShipPos)
        .addScaledVector(this.tmpSurfaceNormal, 1.1 * (1 - spaceBlend))
        .addScaledVector(this.tmpShipNose, 2.2 * spaceBlend);
    } else {
      this.tmpDesiredPos.copy(spaceDesiredPos);
      this.tmpDesiredUp.copy(this.tmpShipDorsal);
      this.tmpDesiredLook.copy(this.tmpShipPos).addScaledVector(this.tmpShipNose, 2.2);
    }

    const snap = !this.cameraInitialized || modeChanged;
    const posLerp = snap ? 1.0 : 1 - Math.exp(-safeDt * 8.5);
    const lookLerp = snap ? 1.0 : 1 - Math.exp(-safeDt * 12.0);
    const upLerp = snap ? 1.0 : 1 - Math.exp(-safeDt * 6.5);

    this.smoothCamPos.lerp(this.tmpDesiredPos, posLerp);
    this.smoothCamLook.lerp(this.tmpDesiredLook, lookLerp);
    this.smoothCamUp.lerp(this.tmpDesiredUp, upLerp).normalize();
    this.cameraInitialized = true;

    this.camera.position.copy(this.smoothCamPos).add(this.tmpShake);
    this.camera.up.copy(this.smoothCamUp);
    this.camera.lookAt(this.smoothCamLook);
  }

  private updateAllPlanetMarkers(): void {
    this.camera.updateMatrixWorld();
    this.tmpInvCamMatrix.copy(this.camera.matrixWorld).invert();

    for (const id of PLANET_ORDER) {
      const cfg = PLANETS[id];
      const marker = this.planetMarkers[id];

      this.tmpProject.set(cfg.position.x, cfg.position.y, cfg.position.z);
      const centerDist = this.tmpProject.distanceTo(this.tmpShipPos);
      marker.distance = Math.max(0, centerDist - cfg.radius);

      this.tmpCamSpace.copy(this.tmpProject).applyMatrix4(this.tmpInvCamMatrix);
      // Three.js camera looks down -Z, so planet is in front when camera-space z < -0.1
      const inFront = this.tmpCamSpace.z < -0.1;

      this.tmpProject.project(this.camera);
      let x = (this.tmpProject.x + 1) * 0.5;
      let y = (1 - this.tmpProject.y) * 0.5;

      // Flip behind-camera projection so off-screen HUD indicators point toward the true edge
      if (!inFront) {
        x = 1 - x;
        y = 1 - y;
      }

      marker.x = x;
      marker.y = y;
      marker.inFront = inFront;
      marker.visible = inFront && x >= 0 && x <= 1 && y >= 0 && y <= 1;
    }
  }

  private updateStationMarkers(
    outposts: PlanetId[],
    stationLocations: Partial<Record<PlanetId, StationLocation>> | undefined,
    activeConstruction: StationConstructionState | null | undefined,
    ship: ShipPhysicsState,
    eva: EvaState
  ): void {
    const next: StationScreenMarker[] = [];
    const observerPos = eva.active
      ? this.tmpOffset.set(eva.position.x, eva.position.y, eva.position.z)
      : this.tmpOffset.set(ship.position.x, ship.position.y, ship.position.z);

    const projectBeacon = (
      planetId: PlanetId,
      worldPos: Vec3Tuple,
      normal: Vec3Tuple,
      isBuilding: boolean,
      progress: number
    ) => {
      const cfg = PLANETS[planetId];
      // Float marker 14 m above the station roof/pad along the surface normal
      this.tmpProject.set(
        worldPos.x + normal.x * 14,
        worldPos.y + normal.y * 14,
        worldPos.z + normal.z * 14
      );
      const dist = this.tmpProject.distanceTo(observerPos);

      if (eva.active) {
        if (eva.planetId !== planetId) return;
        // Hide if standing right inside the station pad (< 12 m)
        if (!isBuilding && dist < 12) return;
      } else {
        const isRelevant =
          planetId === ship.dominantPlanet || dist < cfg.soiRadius * 1.35;
        if (!isRelevant) return;
        // Hide once docked right on this station's pad (< 22 m)
        if (ship.landedPlanet === planetId && dist < 22) return;
      }

      this.tmpCamSpace.copy(this.tmpProject).applyMatrix4(this.tmpInvCamMatrix);
      const inFront = this.tmpCamSpace.z < -0.1;

      this.tmpProject.project(this.camera);
      let x = (this.tmpProject.x + 1) * 0.5;
      let y = (1 - this.tmpProject.y) * 0.5;
      if (!inFront) {
        x = 1 - x;
        y = 1 - y;
      }

      const visible = inFront && x >= 0.03 && x <= 0.97 && y >= 0.07 && y <= 0.88;
      next.push({
        planetId,
        x,
        y,
        visible,
        inFront,
        distance: dist,
        isBuilding,
        progress,
      });
    };

    const builtSet = new Set<PlanetId>(outposts);
    for (const id of builtSet) {
      const cfg = PLANETS[id];
      const loc = stationLocations?.[id];
      if (loc) {
        projectBeacon(id, loc.position, loc.normal, false, 1);
      } else {
        projectBeacon(
          id,
          { x: cfg.position.x, y: cfg.position.y + cfg.radius, z: cfg.position.z },
          { x: 0, y: 1, z: 0 },
          false,
          1
        );
      }
    }

    if (activeConstruction && !builtSet.has(activeConstruction.planetId)) {
      projectBeacon(
        activeConstruction.planetId,
        activeConstruction.position,
        activeConstruction.normal,
        true,
        activeConstruction.progress
      );
    }

    this.stationMarkers = next;
  }

  /**
   * Computes seamless sky-to-space atmospheric transitions (daytime sky background,
   * exponential horizon fog, starfield fading, atmospheric lighting bounce, and
   * camera-altitude cloud shell fading) from the live camera position.
   */
  private updateAtmosphericSky(): void {
    let bestPlanetId: PlanetId | null = null;
    let bestSkyBlend = 0;

    for (const id of PLANET_ORDER) {
      const cfg = PLANETS[id];
      if (cfg.atmoHeight <= 0) continue;

      this.tmpPlanetPos.set(cfg.position.x, cfg.position.y, cfg.position.z);
      const camDist = this.camera.position.distanceTo(this.tmpPlanetPos);
      const camAlt = Math.max(0, camDist - cfg.radius);
      const maxAtmoAlt = cfg.atmoHeight * 1.15;

      if (camAlt < maxAtmoAlt) {
        const atmoRatio = THREE.MathUtils.clamp(1 - camAlt / maxAtmoAlt, 0, 1);
        const skyBlend = Math.pow(atmoRatio, 1.35);
        if (skyBlend > bestSkyBlend) {
          bestSkyBlend = skyBlend;
          bestPlanetId = id;
        }
      }
    }

    const profile = bestPlanetId ? ATMO_SKY_PROFILES[bestPlanetId] : undefined;

    if (profile && bestSkyBlend > 0.001) {
      // Smooth 2-stage atmospheric sky gradient: deep space -> stratosphere -> daytime surface sky
      if (bestSkyBlend < 0.45) {
        const t = bestSkyBlend / 0.45;
        this.sceneBgColor.copy(SPACE_BG_COLOR).lerp(profile.midColor, t);
      } else {
        const t = (bestSkyBlend - 0.45) / 0.55;
        this.sceneBgColor.copy(profile.midColor).lerp(profile.surfaceColor, t);
      }

      // Soft horizon haze fog scaled cleanly by skyBlend (vanishes completely into orbit)
      this.atmoFog.color.copy(this.sceneBgColor);
      this.atmoFog.density = profile.fogDensity * bestSkyBlend;
      this.scene.fog = this.atmoFog;

      // Fade stars & Milky-Way sky dome naturally out in bright daytime atmosphere
      this.world.setStarfieldOpacity(1 - bestSkyBlend * 0.94);

      // Gentle atmospheric daylight sky-bounce on HemisphereLight for lush daytime terrain & clouds
      this.hemiLight.color.copy(SPACE_HEMI_SKY).lerp(profile.surfaceColor, bestSkyBlend * 0.45);
      this.hemiLight.groundColor.copy(SPACE_HEMI_GROUND).lerp(profile.midColor, bestSkyBlend * 0.35);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.62, 1.15, bestSkyBlend);
    } else {
      // Deep space or vacuum world (The Moon / Mercury): stark starry black sky right to the ground!
      this.sceneBgColor.copy(SPACE_BG_COLOR);
      this.scene.fog = null;
      this.world.setStarfieldOpacity(1.0);
      this.hemiLight.color.copy(SPACE_HEMI_SKY);
      this.hemiLight.groundColor.copy(SPACE_HEMI_GROUND);
      this.hemiLight.intensity = 0.62;
    }

    // Update altitude-dependent global cloud shell clipping fade & 3D cloud deck LOD
    this.world.updateAtmosphereCamera(this.camera.position);
  }

  public render(params: RenderFrameParams): ScreenMarker {
    const {
      ship,
      eva,
      radar,
      cameraMode,
      outposts,
      crystals,
      pilot,
      rocketDesign,
      robots,
      robotCall,
      lastToyEvent,
      activeConstruction,
      stationLocations,
      flagsPlanted,
      dt,
      elapsedTime,
    } = params;

    // 1. Apply custom rocket design & update rocket world transform + animations
    if (rocketDesign) {
      this.rocket.applyRocketDesign(rocketDesign);
    }
    this.tmpShipPos.set(ship.position.x, ship.position.y, ship.position.z);
    this.tmpShipQuat.set(
      ship.quaternion[0],
      ship.quaternion[1],
      ship.quaternion[2],
      ship.quaternion[3]
    ).normalize();

    this.tmpShipNose.set(0, 1, 0).applyQuaternion(this.tmpShipQuat).normalize();
    this.tmpShipDorsal.set(0, 0, 1).applyQuaternion(this.tmpShipQuat).normalize();
    this.tmpShipRight.set(1, 0, 0).applyQuaternion(this.tmpShipQuat).normalize();

    this.rocket.group.position.copy(this.tmpShipPos);
    this.rocket.group.quaternion.copy(this.tmpShipQuat);
    this.rocket.update(ship, dt, elapsedTime);

    // 2. Sync detached tumbling boosters & fairing halves
    this.syncDetachedParts(ship);

    // 3. Apply custom astronaut outfit/size & update AstronautModel when on EVA
    if (pilot) {
      this.astronaut.applyPilotProfile(pilot);
    }
    if (eva.active && eva.planetId) {
      this.astronaut.update(eva, PLANETS[eva.planetId].position, dt, elapsedTime);
    } else {
      this.astronaut.group.visible = false;
    }

    // 4. Sync optional externally tracked planted flags & update SolarSystemWorld
    if (flagsPlanted) {
      for (const f of flagsPlanted) {
        this.world.syncFlags(f.planetId, f.position, f.normal);
      }
    }
    this.world.update(
      ship,
      eva,
      outposts,
      crystals,
      elapsedTime,
      dt,
      activeConstruction,
      stationLocations,
      robots,
      robotCall,
      lastToyEvent
    );

    // 5. Update active camera (EVA / COCKPIT / CHASE) + cockpit interior live telemetry
    this.updateCamera(ship, eva, cameraMode, dt, elapsedTime);
    if (!eva.active && cameraMode === 'COCKPIT') {
      this.cockpit.update(ship, radar, elapsedTime);
    }

    // Smoothly decay virtual flight mouse-steer stick toward center when mouse stops moving
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    if (!eva.active && this.mouseSteerEnabled && this.pointerLocked) {
      if (performance.now() * 0.001 - this.lastMouseSteerTime > 0.15) {
        const decay = Math.exp(-safeDt * 2.2);
        this.mouseAimX *= decay;
        this.mouseAimY *= decay;
      }
    } else {
      this.mouseAimX = 0;
      this.mouseAimY = 0;
    }

    // 6. Apply seamless sky-to-space atmospheric background, fog, star fade, and cloud shell LOD
    this.updateAtmosphericSky();

    // 7. Render frame & project all 6 planet centers + built/building space stations to normalized screen space (0..1)
    this.renderer.render(this.scene, this.camera);
    this.updateAllPlanetMarkers();
    this.updateStationMarkers(outposts, stationLocations, activeConstruction, ship, eva);

    const targetId = ship.lockedTarget ?? radar.targetId;
    if (!targetId) {
      return { x: 0.5, y: 0.5, visible: false, inFront: false };
    }
    const targetMarker = this.planetMarkers[targetId];
    return {
      x: targetMarker.x,
      y: targetMarker.y,
      visible: targetMarker.visible,
      inFront: targetMarker.inFront,
    };
  }

  public dispose(): void {
    this.exitPointerLock();
    this.pointerLockListeners.clear();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onDocPointerLockChange);
    dom.removeEventListener('wheel', this.onWheel);

    for (const mesh of this.detachedMeshes.values()) {
      this.scene.remove(mesh);
      disposeDetachedPartMesh(mesh);
    }
    this.detachedMeshes.clear();

    this.rocket.dispose();
    this.cockpit.dispose();
    this.astronaut.dispose();
    this.world.dispose();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
