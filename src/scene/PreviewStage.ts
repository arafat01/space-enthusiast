import * as THREE from 'three';
import { DEFAULT_ROCKET_DESIGN } from '../data/rocketDesign';
import type { EmoteId, PilotProfile, PlanetId, RocketDesign } from '../types/game';
import { AstronautModel } from './AstronautModel';
import { RocketModel } from './RocketModel';
import { RoverModel } from './RoverModel';
import { createSpaceStationModel, type SpaceStationHandle } from './StationFactory';

export type PreviewStageMode = 'astronaut' | 'station' | 'rocket' | 'robot';

const EMOTE_PREVIEW_DURATION: Record<EmoteId, number> = {
  peace: 2.8,
  dance: 4.0,
  wave: 2.6,
  moonwalk: 3.6,
  flex: 3.8,
};

/**
 * Lightweight, leak-free interactive 360° Three.js studio preview viewport for React modals:
 * - `'astronaut'`: Pilot Locker 3D Astronaut Preview (20 outfits, 5 sizes, live `1`–`5` emotes)
 * - `'station'`: Space Stations 3D Gallery (6 bespoke Retro-NASA stations)
 * - `'rocket'`: Spaceship Designer 3D Hangar (10 liveries, 6 decals + custom hull name, 4 noses/fins/boosters, 5 plumes)
 * - `'robot'`: Planet Explorer Robots 3D Gallery (6 bespoke WALL-E bots with live scan demos)
 */
export class PreviewStage {
  private readonly container: HTMLElement;
  private readonly mode: PreviewStageMode;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly pedestalGroup: THREE.Group;
  private readonly starPoints: THREE.Points;
  private readonly floorLight: THREE.PointLight;

  private astronaut: AstronautModel | null = null;
  private station: SpaceStationHandle | null = null;
  private currentStationId: PlanetId | null = null;
  private rocket: RocketModel | null = null;
  private rover: RoverModel | null = null;
  private currentRobotId: PlanetId | null = null;

  // Interactive 360° orbit camera state
  private yaw = 0.25;
  private pitch = 0.22;
  private distance = 4.6;
  private minDistance = 2.4;
  private maxDistance = 9.0;
  private targetY = 1.1;
  private defaultYaw = 0.25;
  private defaultPitch = 0.22;
  private defaultDistance = 4.6;
  private autoRotate = true;

  // Pointer drag state
  private isDragging = false;
  private activePointerId: number | null = null;
  private lastX = 0;
  private lastY = 0;

  // Emote playback state (astronaut mode)
  private activeEmote: EmoteId | null = null;
  private emoteElapsed = 0;
  private emoteDuration = 0;

  // RAF loop state
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private elapsedTime = 0;
  private disposed = false;

  constructor(container: HTMLElement, mode: PreviewStageMode) {
    this.container = container;
    this.mode = mode;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    const dom = this.renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';
    this.container.appendChild(dom);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#091021');

    const w = Math.max(1, container.clientWidth || 320);
    const h = Math.max(1, container.clientHeight || 320);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 400);
    this.renderer.setSize(w, h, false);

    // Crisp studio lighting: soft sky/ground hemisphere + warm key + cool cyan rim + floor bounce
    const hemi = new THREE.HemisphereLight('#B8D8FF', '#19233D', 0.92);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF2DC', 2.15);
    keyLight.position.set(8, 14, 12);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#2CE6FF', 0.95);
    rimLight.position.set(-10, 6, -10);
    this.scene.add(rimLight);

    this.floorLight = new THREE.PointLight('#2CE6FF', 0.85, 22, 1.5);
    this.floorLight.position.set(0, 0.4, 2.2);
    this.scene.add(this.floorLight);

    // Cosmic circular studio pedestal with glowing cyan perimeter ring
    this.pedestalGroup = new THREE.Group();
    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.52, 0.18, 36),
      new THREE.MeshStandardMaterial({ color: '#141E36', roughness: 0.45, metalness: 0.62 })
    );
    pedBase.position.y = -0.09;
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.032, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#2CE6FF' })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.005;
    const pedInner = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 0.98, 36),
      new THREE.MeshBasicMaterial({ color: '#FF5A26', side: THREE.DoubleSide })
    );
    pedInner.rotation.x = -Math.PI / 2;
    pedInner.position.y = 0.008;
    this.pedestalGroup.add(pedBase, pedRing, pedInner);
    this.scene.add(this.pedestalGroup);

    // Subtle cosmic starfield backdrop dots
    const starCount = 260;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = ((i * 73.137) % 100) / 100;
      const v = ((i * 37.911) % 100) / 100;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 75 + (i % 7) * 8;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#CFE6FF',
      size: 0.55,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starPoints);

    // Mount initial subject for selected mode
    if (mode === 'astronaut') {
      this.astronaut = new AstronautModel();
      this.scene.add(this.astronaut.group);
      this.frameForAstronaut();
    } else if (mode === 'station') {
      this.setStation('moon');
    } else if (mode === 'rocket') {
      this.rocket = new RocketModel();
      // Rocket footpads rest at local y = -4.22 -> shift up so footpads sit flush on studio pedestal y = 0!
      this.rocket.group.position.set(0, 4.22, 0);
      this.rocket.applyRocketDesign(DEFAULT_ROCKET_DESIGN);
      this.scene.add(this.rocket.group);
      this.frameForRocket();
    } else {
      this.setRobot('earth');
    }

    // Bind 360° mouse & touch orbit listeners
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });

    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private frameForAstronaut(): void {
    const h = this.astronaut ? this.astronaut.getCharacterHeight() : 2.2;
    this.pedestalGroup.scale.setScalar(Math.max(0.75, h * 0.48));
    this.targetY = h * 0.52;
    this.defaultYaw = 0.24;
    this.defaultPitch = 0.18;
    this.defaultDistance = Math.max(3.6, h * 2.15);
    this.minDistance = Math.max(2.0, h * 1.15);
    this.maxDistance = Math.max(7.5, h * 4.2);
    this.yaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.distance = THREE.MathUtils.clamp(this.defaultDistance, this.minDistance, this.maxDistance);
    this.floorLight.distance = 18;
  }

  private frameForRocket(): void {
    this.pedestalGroup.scale.setScalar(2.45);
    this.targetY = 4.2;
    this.defaultYaw = 0.35;
    this.defaultPitch = 0.16;
    this.defaultDistance = 13.5;
    this.minDistance = 7.2;
    this.maxDistance = 24.0;
    this.yaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.distance = this.defaultDistance;
    this.floorLight.distance = 36;
  }

  private frameForRobot(): void {
    this.pedestalGroup.scale.setScalar(0.88);
    this.targetY = 0.72;
    this.defaultYaw = 0.38;
    this.defaultPitch = 0.24;
    this.defaultDistance = 3.4;
    this.minDistance = 1.9;
    this.maxDistance = 6.8;
    this.yaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.distance = this.defaultDistance;
    this.floorLight.distance = 14;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.autoRotate = false;
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || (this.activePointerId !== null && e.pointerId !== this.activePointerId)) {
      return;
    }
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    this.yaw -= dx * 0.0095;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0075, -0.35, 1.25);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
    this.renderer.domElement.style.cursor = 'grab';
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const step = (this.maxDistance - this.minDistance) * 0.0012;
    this.distance = THREE.MathUtils.clamp(
      this.distance + e.deltaY * step,
      this.minDistance,
      this.maxDistance
    );
  };

  public setPilot(pilot: PilotProfile): void {
    if (this.mode !== 'astronaut' || !this.astronaut) return;
    this.astronaut.applyPilotProfile(pilot);
    const h = this.astronaut.getCharacterHeight();
    this.pedestalGroup.scale.setScalar(Math.max(0.75, h * 0.48));
    this.targetY = h * 0.52;
    this.defaultDistance = Math.max(3.6, h * 2.15);
    this.minDistance = Math.max(2.0, h * 1.15);
    this.maxDistance = Math.max(7.5, h * 4.2);
    this.distance = THREE.MathUtils.clamp(this.defaultDistance, this.minDistance, this.maxDistance);
  }

  public triggerEmote(emote: EmoteId): void {
    if (this.mode !== 'astronaut') return;
    this.activeEmote = emote;
    this.emoteElapsed = 0;
    this.emoteDuration = EMOTE_PREVIEW_DURATION[emote] ?? 3.2;
    this.yaw = 0.18;
    this.pitch = 0.16;
    this.autoRotate = false;
  }

  public setRocketDesign(design: RocketDesign): void {
    if (this.mode !== 'rocket' || !this.rocket) return;
    this.rocket.applyRocketDesign(design);
  }

  public setRobot(planetId: PlanetId): void {
    if (this.mode !== 'robot') return;
    if (this.currentRobotId === planetId && this.rover) return;

    if (this.rover) {
      this.scene.remove(this.rover.group);
      this.rover.dispose();
      this.rover = null;
    }

    const bot = new RoverModel(planetId);
    this.scene.add(bot.group);
    this.rover = bot;
    this.currentRobotId = planetId;
    this.frameForRobot();
  }

  public setStation(planetId: PlanetId): void {
    if (this.mode !== 'station') return;
    if (this.currentStationId === planetId && this.station) return;

    if (this.station) {
      this.scene.remove(this.station.group);
      this.station.dispose();
      this.station = null;
    }

    const handle = createSpaceStationModel(planetId);
    handle.setBuildProgress(1.0);
    handle.group.position.set(0, 0.45, 3.2);
    this.scene.add(handle.group);
    this.station = handle;
    this.currentStationId = planetId;

    const span = Math.max(handle.radius, handle.height);
    this.pedestalGroup.scale.setScalar(Math.max(8, handle.radius * 0.92));
    this.targetY = handle.height * 0.34;
    this.defaultYaw = 0.58;
    this.defaultPitch = 0.38;
    this.defaultDistance = span * 2.25;
    this.minDistance = span * 1.1;
    this.maxDistance = span * 4.2;
    this.yaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.distance = this.defaultDistance;
    this.floorLight.distance = span * 4.0;
  }

  public resetView(): void {
    this.yaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.distance = this.defaultDistance;
    this.autoRotate = true;
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  public resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || 320);
    const h = Math.max(1, this.container.clientHeight || 320);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);
  }

  private readonly tick = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);

    const dt = Math.min(Math.max((nowMs - this.lastTimeMs) * 0.001, 0.001), 0.1);
    this.lastTimeMs = nowMs;
    this.elapsedTime += dt;

    if (this.autoRotate && !this.isDragging) {
      const spinSpeed =
        this.mode === 'astronaut' ? 0.36 : this.mode === 'robot' ? 0.32 : this.mode === 'rocket' ? 0.28 : 0.24;
      this.yaw += spinSpeed * dt;
    }

    if (this.astronaut) {
      if (this.activeEmote) {
        this.emoteElapsed += dt;
        if (this.emoteElapsed >= this.emoteDuration) {
          this.activeEmote = null;
          this.emoteElapsed = 0;
        }
      }
      this.astronaut.setPreviewPose(dt, this.elapsedTime, {
        id: this.activeEmote,
        elapsed: this.emoteElapsed,
      });
    }

    if (this.station) {
      this.station.update(this.elapsedTime, dt);
    }

    if (this.rocket) {
      this.rocket.setPreviewPose(dt, this.elapsedTime);
    }

    if (this.rover) {
      // Alternate cute rolling wheels/head-tilts (4s) and periodic ground scanning cone demo (3s)!
      const demoCycle = this.elapsedTime % 7.0;
      const isScanning = demoCycle >= 4.0;
      const moveSpeed = isScanning ? 0 : 1.8;
      this.rover.update(dt, this.elapsedTime, isScanning, moveSpeed);
    }

    this.starPoints.rotation.y = this.elapsedTime * 0.015;

    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    const cx = Math.sin(this.yaw) * cosP * this.distance;
    const cy = this.targetY + sinP * this.distance;
    const cz = Math.cos(this.yaw) * cosP * this.distance;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, this.targetY, 0);
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);

    if (this.astronaut) {
      this.astronaut.dispose();
      this.astronaut = null;
    }
    if (this.station) {
      this.station.dispose();
      this.station = null;
    }
    if (this.rocket) {
      this.rocket.dispose();
      this.rocket = null;
    }
    if (this.rover) {
      this.rover.dispose();
      this.rover = null;
    }

    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (!geos.has(obj.geometry)) {
          geos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mList) {
          if (!mats.has(m)) {
            mats.add(m);
            m.dispose();
          }
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
