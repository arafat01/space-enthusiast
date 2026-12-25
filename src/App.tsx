import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundEngine } from './audio/SoundEngine';
import { EvaHUD } from './components/EvaHUD';
import { FlightHUD } from './components/FlightHUD';
import { HangarModal } from './components/HangarModal';
import { IosInstallBanner, LandscapeGuard } from './components/LandscapeGuard';
import { DiscoveryBanner, FailureModal, TitleOverlay } from './components/MissionModals';
import { MobileControls } from './components/MobileControls';
import { PilotCustomizerModal } from './components/PilotCustomizerModal';
import { RadarGuideModal } from './components/RadarGuideModal';
import { RobotsModal } from './components/RobotsModal';
import { SaveManagerModal } from './components/SaveManagerModal';
import { ShipDesignerModal } from './components/ShipDesignerModal';
import { StationsModal } from './components/StationsModal';
import { WalkthroughModal, type SpotlightTarget } from './components/WalkthroughModal';
import { PLANETS, RESOURCE_META } from './data/planets';
import {
  createEmptyControlInput,
  GameController,
  type GameSnapshot,
  type SoundEventType,
} from './engine/gameStore';
import { hideNativeSplash, isNativeIosApp, nativeHaptics } from './native/iosBridge';
import {
  SolarSystemRenderer,
  type PlanetScreenMarker,
  type ScreenMarker,
} from './scene/SolarSystemRenderer';
import type {
  ControlInput,
  PlanetId,
  ResourceInventory,
  SaveProgress,
  StationScreenMarker,
  UpgradeKey,
} from './types/game';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeIosApp()) return true;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth < 768
  );
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<GameController | null>(null);
  const rendererRef = useRef<SolarSystemRenderer | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  if (!controllerRef.current) {
    controllerRef.current = new GameController();
  }
  if (!soundRef.current) {
    soundRef.current = new SoundEngine();
  }

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() =>
    controllerRef.current!.getSnapshot()
  );
  const [screenMarker, setScreenMarker] = useState<ScreenMarker>({
    x: 0.5,
    y: 0.5,
    visible: false,
    inFront: false,
  });
  const [planetMarkers, setPlanetMarkers] = useState<
    Record<PlanetId, PlanetScreenMarker> | undefined
  >(undefined);
  const [stationMarkers, setStationMarkers] = useState<StationScreenMarker[]>([]);
  const [muted, setMuted] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() =>
    detectTouchDevice()
  );
  const [spotlightTarget, setSpotlightTarget] = useState<SpotlightTarget>(null);
  const [mouseSteerEnabled, setMouseSteerEnabled] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [mouseReticle, setMouseReticle] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const mouseSteerEnabledRef = useRef(false);

  // Live zero-allocation input refs
  const keysRef = useRef<Set<string>>(new Set());
  const touchStickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchThrottleRef = useRef<number | null>(null);
  const uiBrakeHoldRef = useRef<boolean>(false);
  const uiJetpackHoldRef = useRef<boolean>(false);
  const uiMineHoldRef = useRef<boolean>(false);
  const syncedFlagsRef = useRef<Set<string>>(new Set());

  // Subscribe to controller snapshots & sound events
  useEffect(() => {
    const controller = controllerRef.current!;
    const sound = soundRef.current!;

    const unsubSnap = controller.subscribe((nextSnap) => {
      setSnapshot(nextSnap);
    });

    const unsubSound = controller.onSoundEvent((evt: SoundEventType) => {
      switch (evt) {
        case 'IGNITION':
          sound.playIgnition();
          nativeHaptics.ignition();
          break;
        case 'BOOSTER_SEP':
          sound.playStageSep();
          nativeHaptics.stageSep();
          break;
        case 'FAIRING_SEP':
          sound.playFairingPop();
          nativeHaptics.fairingPop();
          break;
        case 'CHUTE_OPEN':
          sound.playChuteOpen();
          nativeHaptics.chuteOpen();
          break;
        case 'CHUTE_WARN':
        case 'CHUTE_SHRED':
          sound.playChuteBlocked();
          nativeHaptics.warning();
          break;
        case 'LEGS_TOGGLE':
          sound.playUiClick();
          nativeHaptics.stageSep();
          break;
        case 'TOUCHDOWN_SAFE':
          sound.playTouchdown();
          nativeHaptics.touchdownSafe();
          break;
        case 'TOUCHDOWN_BOUNCE':
          sound.playStageSep();
          nativeHaptics.touchdownBounce();
          break;
        case 'CRASH':
          sound.playCrash();
          nativeHaptics.crash();
          break;
        case 'HEAT_WARN':
          sound.playThermalAlarm();
          nativeHaptics.warning();
          break;
        case 'BRAKE_PREPARE':
          sound.playRadarChime('PREPARE');
          nativeHaptics.uiTap();
          break;
        case 'BRAKE_NOW':
          sound.playRadarChime('BRAKE_NOW');
          nativeHaptics.warning();
          break;
        case 'OVERSHOOT':
          sound.playRadarChime('OVERSHOOT');
          nativeHaptics.warning();
          break;
        case 'CRYSTAL_COLLECTED':
          sound.playCrystalCollect();
          nativeHaptics.crystalCollect();
          break;
        case 'FLAG_PLANTED':
        case 'OUTPOST_BUILT':
          sound.playFlagPlant();
          nativeHaptics.success();
          break;
        case 'UPGRADE_BOUGHT':
          sound.playUpgrade();
          nativeHaptics.success();
          break;
        case 'ROBOT_CHIRP':
          sound.playRobotChirp();
          nativeHaptics.robotChirp();
          break;
        case 'LASER_SHOT':
          sound.playLaserShot();
          nativeHaptics.laserShot();
          break;
        case 'BOUNCE_PAD':
          sound.playBouncePad();
          nativeHaptics.bouncePad();
          break;
        case 'PARTY_FIREWORKS':
          sound.playPartyFireworks();
          nativeHaptics.partyFireworks();
          break;
        case 'CHECKPOINT_SAVED':
        case 'UI_CLICK':
          sound.playUiClick();
          nativeHaptics.uiTap();
          break;
      }
    });

    return () => {
      unsubSnap();
      unsubSound();
    };
  }, []);

  // Mount Three.js SolarSystemRenderer and run 60Hz loop
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new SolarSystemRenderer(container);
    rendererRef.current = renderer;
    renderer.setMouseSteerEnabled(mouseSteerEnabledRef.current);
    void hideNativeSplash();
    const unsubPointerLock = renderer.onPointerLockChange((locked) => {
      setPointerLocked(locked);
    });

    const handleResize = () => renderer.resize();
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTime = performance.now();
    let titleElapsed = 0;
    let lastHudSync = 0;

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const controller = controllerRef.current!;
      const sound = soundRef.current!;
      const keys = keysRef.current;
      const stick = touchStickRef.current;

      const input: ControlInput = createEmptyControlInput();
      const snapBefore = controller.getSnapshot();
      const inEva = snapBefore.eva.active;

      // Auto-release pointer lock if any modal/menu/failure is open
      if (
        renderer.isPointerLocked() &&
        (snapBefore.screen !== 'PLAYING' ||
          snapBefore.hangarOpen ||
          snapBefore.radarGuideOpen ||
          snapBefore.walkthroughOpen ||
          snapBefore.pilotModalOpen ||
          snapBefore.stationsModalOpen ||
          snapBefore.saveManagerOpen ||
          snapBefore.shipDesignerOpen ||
          snapBefore.robotsModalOpen ||
          snapBefore.failure !== null)
      ) {
        renderer.exitPointerLock();
      }

      // Keyboard + Touch stick + Mouse Flight Steer merging
      const keyPitch =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const keyYaw =
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const keyRoll =
        (keys.has('KeyE') && !inEva && !snapBefore.ship.landedPlanet ? 1 : 0) -
        (keys.has('KeyQ') ? 1 : 0);

      const mouseSteer = renderer.getMouseFlightSteer();
      const mPitch = !inEva && mouseSteer.locked ? mouseSteer.pitch : 0;
      const mYaw = !inEva && mouseSteer.locked ? mouseSteer.yaw : 0;

      input.pitch = Math.max(-1, Math.min(1, keyPitch - stick.y + mPitch));
      input.yaw = Math.max(-1, Math.min(1, keyYaw + stick.x + mYaw));
      input.roll = keyRoll;

      input.throttleUp =
        keys.has('ShiftLeft') ||
        keys.has('ShiftRight');
      input.throttleDown = keys.has('ControlLeft') || keys.has('ControlRight');
      input.throttleOverride = touchThrottleRef.current;
      input.brakeHold = keys.has('KeyB') || uiBrakeHoldRef.current;

      input.evaMoveX = Math.max(-1, Math.min(1, keyYaw + stick.x));
      input.evaMoveZ = Math.max(-1, Math.min(1, keyPitch - stick.y));
      input.evaJumpHold = keys.has('Space') || uiJetpackHoldRef.current;
      input.evaCameraYaw = renderer.getEvaCameraYaw();
      input.evaSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

      const interactHold = keys.has('KeyE') || uiMineHoldRef.current;

      if (snapBefore.screen === 'PLAYING') {
        controller.update(dt, input, interactHold);
      } else {
        titleElapsed += dt;
      }

      const snap = controller.getSnapshot();

      // Sync newly planted flag into 3D world
      if (
        snap.eva.flagPlanted &&
        snap.eva.planetId &&
        snap.eva.flagPosition &&
        snap.eva.flagNormal
      ) {
        const key = `${snap.eva.planetId}:${Math.round(snap.eva.flagPosition.x)}`;
        if (!syncedFlagsRef.current.has(key)) {
          syncedFlagsRef.current.add(key);
          renderer.syncFlag(
            snap.eva.planetId,
            snap.eva.flagPosition,
            snap.eva.flagNormal
          );
        }
      }

      const marker = renderer.render({
        ship: snap.ship,
        eva: snap.eva,
        radar: snap.radar,
        cameraMode: snap.cameraMode,
        outposts: snap.outposts,
        crystals: snap.crystals,
        pilot: snap.pilot,
        rocketDesign: snap.rocketDesign,
        robots: snap.robots,
        robotCall: snap.robotCall,
        lastToyEvent: snap.lastToyEvent,
        activeConstruction: snap.activeConstruction,
        stationLocations: snap.stationLocations,
        dt,
        elapsedTime: snap.screen === 'PLAYING' ? snap.elapsedTime : titleElapsed,
      });

      sound.updateContinuous(snap.ship, snap.eva);

      // Sync HUD telemetry & 3D planet markers at crisp 15Hz (keeps WebGL 60FPS & cuts React GC in half)
      if (now - lastHudSync >= 66) {
        lastHudSync = now;
        const allMarkers = renderer.getPlanetMarkers();
        setSnapshot(snap);
        setScreenMarker({ ...marker });
        setMouseReticle({
          x: mouseSteer.reticleX,
          y: mouseSteer.reticleY,
          active: !snap.eva.active && mouseSteer.locked,
        });
        setPlanetMarkers({
          earth: { ...allMarkers.earth },
          moon: { ...allMarkers.moon },
          mars: { ...allMarkers.mars },
          venus: { ...allMarkers.venus },
          mercury: { ...allMarkers.mercury },
          titan: { ...allMarkers.titan },
        });
        setStationMarkers(renderer.getStationMarkers().map((m) => ({ ...m })));
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      unsubPointerLock();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      soundRef.current?.unlock();
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl instanceof HTMLInputElement ||
        targetEl instanceof HTMLTextAreaElement ||
        targetEl?.isContentEditable === true;

      const controller = controllerRef.current!;
      const snap = controller.getSnapshot();

      if (e.code === 'Escape') {
        if (snap.robotsModalOpen) controller.setRobotsModalOpen(false);
        else if (snap.shipDesignerOpen) controller.setShipDesignerOpen(false);
        else if (snap.saveManagerOpen) controller.setSaveManagerOpen(false);
        else if (snap.stationsModalOpen) controller.setStationsModalOpen(false);
        else if (snap.pilotModalOpen) controller.setPilotModalOpen(false);
        else if (snap.walkthroughOpen) controller.setWalkthroughOpen(false);
        else if (snap.radarGuideOpen) controller.setRadarGuideOpen(false);
        else if (snap.hangarOpen) controller.setHangarOpen(false);
        return;
      }

      if (
        isTyping ||
        snap.pilotModalOpen ||
        snap.stationsModalOpen ||
        snap.saveManagerOpen ||
        snap.shipDesignerOpen ||
        snap.robotsModalOpen
      ) {
        return;
      }

      if (e.repeat) {
        keysRef.current.add(e.code);
        return;
      }
      keysRef.current.add(e.code);

      if (e.code === 'KeyH') {
        controller.setRadarGuideOpen(!snap.radarGuideOpen);
        return;
      }

      if (
        snap.screen !== 'PLAYING' ||
        snap.hangarOpen ||
        snap.radarGuideOpen ||
        snap.walkthroughOpen
      ) {
        return;
      }

      if (snap.failure) return;

      // Global HUD visibility shortcuts (work in both Flight & EVA)
      if (e.code === 'KeyL') {
        controller.setHudPreferences({
          showChecklist: !snap.hudPreferences.showChecklist,
        });
        return;
      }
      if (e.code === 'KeyV') {
        controller.setHudPreferences({
          minimalHud: !snap.hudPreferences.minimalHud,
        });
        return;
      }

      if (snap.eva.active) {
        if (e.code === 'Digit1') {
          controller.triggerEmote('peace');
        } else if (e.code === 'Digit2') {
          controller.triggerEmote('dance');
        } else if (e.code === 'Digit3') {
          controller.triggerEmote('wave');
        } else if (e.code === 'Digit4') {
          controller.triggerEmote('moonwalk');
        } else if (e.code === 'Digit5') {
          controller.triggerEmote('flex');
        } else if (e.code === 'KeyR') {
          controller.callRobot();
        } else if (e.code === 'KeyT') {
          controller.interactWithToy(rendererRef.current?.getCameraForward());
        } else if (e.code === 'KeyF') {
          controller.plantFlag();
        } else if (e.code === 'KeyO') {
          controller.buildOutpost();
        } else if (e.code === 'KeyE' && snap.eva.nearShip) {
          controller.boardShip();
        }
        return;
      }

      // Flight shortcuts
      switch (e.code) {
        case 'Space':
          if (snap.ship.phase === 'PRELAUNCH') {
            e.preventDefault();
            controller.launchIgnite();
          }
          break;
        case 'KeyX':
          controller.dropBoosters();
          break;
        case 'KeyF':
          controller.shedFairing();
          break;
        case 'KeyP':
          controller.deployParachute();
          break;
        case 'KeyG':
          controller.toggleLegs();
          break;
        case 'KeyC':
          controller.toggleCamera();
          break;
        case 'Tab':
          e.preventDefault();
          controller.cycleTarget(e.shiftKey ? -1 : 1);
          break;
        case 'KeyM': {
          const next = !mouseSteerEnabledRef.current;
          mouseSteerEnabledRef.current = next;
          setMouseSteerEnabled(next);
          rendererRef.current?.setMouseSteerEnabled(next);
          if (!next && rendererRef.current?.isPointerLocked()) {
            rendererRef.current.exitPointerLock();
          }
          break;
        }
        case 'KeyZ':
          controller.cutThrottle();
          break;
        case 'KeyE':
          if (snap.ship.landedPlanet !== null) {
            controller.enterEva();
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
      uiBrakeHoldRef.current = false;
      uiJetpackHoldRef.current = false;
      uiMineHoldRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Derive SaveProgress view for modals
  const saveProgress: SaveProgress = useMemo(
    () => ({
      mode: snapshot.mode,
      difficulty: snapshot.difficulty,
      resources: snapshot.resources,
      tripCargo: snapshot.tripCargo,
      upgrades: snapshot.upgrades,
      discoveredPlanets: snapshot.discoveredPlanets,
      outposts: snapshot.outposts,
      flagsPlanted: snapshot.flagsPlanted,
      currentLaunchpad: snapshot.currentLaunchpad,
      totalLandings: snapshot.totalLandings,
      pilot: snapshot.pilot,
      rocketDesign: snapshot.rocketDesign,
      robots: snapshot.robots,
      controlsLearned: snapshot.controlsLearned,
      hudPreferences: snapshot.hudPreferences,
    }),
    [snapshot]
  );

  // Combined banked resources + current expedition tripCargo (exact pool buildOutpost uses)
  const availableResources: ResourceInventory = useMemo(
    () => ({
      he3: (snapshot.resources.he3 ?? 0) + (snapshot.tripCargo.he3 ?? 0),
      feIce: (snapshot.resources.feIce ?? 0) + (snapshot.tripCargo.feIce ?? 0),
      sul: (snapshot.resources.sul ?? 0) + (snapshot.tripCargo.sul ?? 0),
      ti: (snapshot.resources.ti ?? 0) + (snapshot.tripCargo.ti ?? 0),
      ch4: (snapshot.resources.ch4 ?? 0) + (snapshot.tripCargo.ch4 ?? 0),
    }),
    [snapshot.resources, snapshot.tripCargo]
  );

  // Merge live screenMarker into radar prop for FlightHUD
  const liveRadar = useMemo(
    () => ({
      ...snapshot.radar,
      screenMarker,
    }),
    [snapshot.radar, screenMarker]
  );

  const canOpenHangar =
    snapshot.ship.landedPlanet !== null &&
    snapshot.outposts.includes(snapshot.ship.landedPlanet);

  const handleToggleMute = useCallback(() => {
    const sound = soundRef.current!;
    sound.unlock();
    const next = !sound.isMuted();
    sound.setMuted(next);
    setMuted(next);
  }, []);

  const handleToggleMouseSteer = useCallback(() => {
    soundRef.current?.unlock();
    const next = !mouseSteerEnabledRef.current;
    mouseSteerEnabledRef.current = next;
    setMouseSteerEnabled(next);
    rendererRef.current?.setMouseSteerEnabled(next);
    if (!next && rendererRef.current?.isPointerLocked()) {
      rendererRef.current.exitPointerLock();
    }
  }, []);

  const handleStartMission = useCallback(() => {
    soundRef.current?.unlock();
    controllerRef.current!.startGame(snapshot.difficulty);
  }, [snapshot.difficulty]);

  const handleLaunch = useCallback(() => {
    soundRef.current?.unlock();
    controllerRef.current!.launchIgnite();
  }, []);

  const handleBuyUpgrade = useCallback((key: UpgradeKey) => {
    soundRef.current?.unlock();
    controllerRef.current!.buyUpgrade(key);
  }, []);

  const handleLaunchFromOutpost = useCallback((planetId: PlanetId) => {
    soundRef.current?.unlock();
    controllerRef.current!.selectLaunchpad(planetId);
    controllerRef.current!.relaunchFromPad(planetId);
    controllerRef.current!.setHangarOpen(false);
  }, []);

  const discoveryBonusText = useMemo(() => {
    const b = snapshot.discoveryBanner;
    if (!b) return undefined;
    if (b.bonusResource && b.bonusAmount > 0) {
      return `+${b.bonusAmount} ${RESOURCE_META[b.bonusResource].name} First-Landing Bonus`;
    }
    return undefined;
  }, [snapshot.discoveryBanner]);

  const hasSavedExpedition =
    snapshot.totalLandings > 0 ||
    snapshot.discoveredPlanets.length > 1 ||
    snapshot.outposts.length > 1;

  const deployedRobotValues = Object.values(snapshot.robots).filter(Boolean);
  const robotsCount = deployedRobotValues.length;
  const unreadRobotFacts = deployedRobotValues.reduce(
    (sum, r) => sum + (r?.unreadFacts ?? 0) + (r?.unreadBuilds ?? 0),
    0
  );

  return (
    <div
      className="app-root"
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        overflow: 'hidden',
        background: '#0B1020',
      }}
    >
      {/* Live 3D Three.js WebGL Viewport */}
      <div
        ref={containerRef}
        id="webgl-viewport"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />

      {/* Title Screen Overlay over Live 3D Earth Launchpad */}
      {snapshot.screen === 'TITLE' && (
        <TitleOverlay
          difficulty={snapshot.difficulty}
          progress={saveProgress}
          hasSavedExpedition={hasSavedExpedition}
          pilot={snapshot.pilot}
          mode={snapshot.mode}
          saveSlots={snapshot.saveSlots}
          activeSlotId={snapshot.activeSlotId}
          rocketDesign={snapshot.rocketDesign}
          robotsCount={robotsCount}
          unreadRobotFacts={unreadRobotFacts}
          onSelectDifficulty={(d) => {
            soundRef.current?.unlock();
            controllerRef.current!.setDifficulty(d);
          }}
          onStartMission={handleStartMission}
          onResumeGame={() => {
            soundRef.current?.unlock();
            controllerRef.current!.resumeGame();
          }}
          onStartNewCampaign={() => {
            soundRef.current?.unlock();
            controllerRef.current!.startNewGame('campaign', snapshot.difficulty);
          }}
          onStartFreeFlight={() => {
            soundRef.current?.unlock();
            controllerRef.current!.startNewGame('freeflight', snapshot.difficulty);
          }}
          onStartWalkthrough={() => {
            soundRef.current?.unlock();
            controllerRef.current!.startGameWithWalkthrough(snapshot.difficulty);
          }}
          onPracticeLanding={() => {
            soundRef.current?.unlock();
            controllerRef.current!.startPracticeMoonLanding(snapshot.difficulty);
          }}
          onOpenGuide={() => {
            soundRef.current?.unlock();
            controllerRef.current!.setRadarGuideOpen(true);
          }}
          onOpenPilotModal={() => {
            soundRef.current?.unlock();
            controllerRef.current!.setPilotModalOpen(true);
          }}
          onOpenStations={() => {
            soundRef.current?.unlock();
            controllerRef.current!.setStationsModalOpen(true);
          }}
          onOpenSaves={() => {
            soundRef.current?.unlock();
            controllerRef.current!.setSaveManagerOpen(true);
          }}
          onOpenShipDesigner={() => {
            soundRef.current?.unlock();
            controllerRef.current!.setShipDesignerOpen(true);
          }}
          onOpenRobots={() => {
            soundRef.current?.unlock();
            controllerRef.current!.setRobotsModalOpen(true);
          }}
          onResetProgress={() => {
            soundRef.current?.unlock();
            controllerRef.current!.resetSave();
          }}
        />
      )}

      {/* Active Gameplay HUDs */}
      {snapshot.screen === 'PLAYING' && !snapshot.eva.active && (
        <FlightHUD
          ship={snapshot.ship}
          radar={liveRadar}
          planetMarkers={planetMarkers}
          stationMarkers={stationMarkers}
          difficulty={snapshot.difficulty}
          cameraMode={snapshot.cameraMode}
          alerts={snapshot.alerts}
          canOpenHangar={canOpenHangar}
          muted={muted}
          showTouchControls={showTouchControls}
          spotlightTarget={snapshot.walkthroughOpen ? spotlightTarget : null}
          isPaused={snapshot.paused || snapshot.walkthroughOpen}
          mouseSteerEnabled={mouseSteerEnabled}
          pointerLocked={pointerLocked}
          mouseReticle={mouseReticle}
          pilot={snapshot.pilot}
          hudPreferences={snapshot.hudPreferences}
          mode={snapshot.mode}
          activeConstruction={snapshot.activeConstruction}
          outpostsCount={snapshot.outposts.length}
          robotsCount={robotsCount}
          unreadRobotFacts={unreadRobotFacts}
          onUpdateHudPreferences={(patch) =>
            controllerRef.current!.setHudPreferences(patch)
          }
          onOpenPilotModal={() => controllerRef.current!.setPilotModalOpen(true)}
          onOpenStations={() => controllerRef.current!.setStationsModalOpen(true)}
          onOpenSaves={() => controllerRef.current!.setSaveManagerOpen(true)}
          onOpenShipDesigner={() => controllerRef.current!.setShipDesignerOpen(true)}
          onOpenRobots={() => controllerRef.current!.setRobotsModalOpen(true)}
          onToggleFastForward={() =>
            controllerRef.current!.toggleConstructionFastForward()
          }
          onToggleMouseSteer={handleToggleMouseSteer}
          onLaunch={handleLaunch}
          onDropBoosters={() => controllerRef.current!.dropBoosters()}
          onShedFairing={() => controllerRef.current!.shedFairing()}
          onToggleBrake={(active) => {
            uiBrakeHoldRef.current = active;
          }}
          onDeployParachute={() => controllerRef.current!.deployParachute()}
          onToggleLegs={() => controllerRef.current!.toggleLegs()}
          onEnterEva={() => controllerRef.current!.enterEva()}
          onToggleCamera={() => controllerRef.current!.toggleCamera()}
          onCycleTarget={(dir) => controllerRef.current!.cycleTarget(dir)}
          onSelectTarget={(planetId) => controllerRef.current!.setTarget(planetId)}
          onOpenHangar={() => controllerRef.current!.setHangarOpen(true)}
          onOpenGuide={() => controllerRef.current!.setRadarGuideOpen(true)}
          onOpenWalkthrough={() => controllerRef.current!.setWalkthroughOpen(true)}
          onToggleMute={handleToggleMute}
          onToggleTouch={() => setShowTouchControls((v) => !v)}
          onReturnToMenu={() => controllerRef.current!.returnToTitle()}
          onCutThrottle={() => controllerRef.current!.cutThrottle()}
          onSetThrottle={(val) => controllerRef.current!.setThrottle(val)}
        />
      )}

      {snapshot.screen === 'PLAYING' && snapshot.eva.active && (
        <EvaHUD
          eva={snapshot.eva}
          ship={snapshot.ship}
          crystals={snapshot.crystals}
          resources={availableResources}
          outposts={snapshot.outposts}
          stationMarkers={stationMarkers}
          pointerLocked={pointerLocked}
          pilot={snapshot.pilot}
          hudPreferences={snapshot.hudPreferences}
          mode={snapshot.mode}
          activeConstruction={snapshot.activeConstruction}
          robotsCount={robotsCount}
          unreadRobotFacts={unreadRobotFacts}
          hasPlanetRobot={Boolean(
            snapshot.eva.planetId && snapshot.robots[snapshot.eva.planetId]
          )}
          planetRobot={
            snapshot.eva.planetId
              ? snapshot.robots[snapshot.eva.planetId] ?? null
              : null
          }
          robotCall={snapshot.robotCall}
          onCallRobot={() => {
            soundRef.current?.unlock();
            controllerRef.current!.callRobot();
          }}
          onInteractToy={() => {
            soundRef.current?.unlock();
            controllerRef.current!.interactWithToy(
              rendererRef.current?.getCameraForward()
            );
          }}
          onUpdateHudPreferences={(patch) =>
            controllerRef.current!.setHudPreferences(patch)
          }
          onOpenPilotModal={() => controllerRef.current!.setPilotModalOpen(true)}
          onOpenStations={() => controllerRef.current!.setStationsModalOpen(true)}
          onOpenSaves={() => controllerRef.current!.setSaveManagerOpen(true)}
          onOpenShipDesigner={() => controllerRef.current!.setShipDesignerOpen(true)}
          onOpenRobots={() => controllerRef.current!.setRobotsModalOpen(true)}
          onTriggerEmote={(emote) => controllerRef.current!.triggerEmote(emote)}
          onToggleFastForward={() =>
            controllerRef.current!.toggleConstructionFastForward()
          }
          onReturnToMenu={() => controllerRef.current!.returnToTitle()}
          onMineHold={(active) => {
            uiMineHoldRef.current = active;
          }}
          onBoardShip={() => controllerRef.current!.boardShip()}
          onPlantFlag={() => controllerRef.current!.plantFlag()}
          onBuildOutpost={() => controllerRef.current!.buildOutpost()}
          onOpenHangar={() => controllerRef.current!.setHangarOpen(true)}
        />
      )}

      {/* Responsive Mobile / Touch Controls */}
      {snapshot.screen === 'PLAYING' &&
        showTouchControls &&
        !snapshot.hangarOpen &&
        !snapshot.radarGuideOpen &&
        !snapshot.walkthroughOpen &&
        !snapshot.pilotModalOpen &&
        !snapshot.stationsModalOpen &&
        !snapshot.saveManagerOpen &&
        !snapshot.shipDesignerOpen &&
        !snapshot.robotsModalOpen &&
        !snapshot.failure && (
          <MobileControls
            mode={snapshot.eva.active ? 'EVA' : 'FLIGHT'}
            throttle={snapshot.ship.throttle}
            canLaunch={snapshot.ship.phase === 'PRELAUNCH'}
            canEnterEva={
              snapshot.ship.landedPlanet !== null &&
              snapshot.ship.phase !== 'FAILURE'
            }
            onLaunch={handleLaunch}
            onEnterEva={() => controllerRef.current!.enterEva()}
            onStickChange={(x, y) => {
              touchStickRef.current = { x, y };
            }}
            onThrottleChange={(val) => {
              touchThrottleRef.current = val;
            }}
            onBrakeHold={(active) => {
              uiBrakeHoldRef.current = active;
            }}
            onJetpackHold={(active) => {
              uiJetpackHoldRef.current = active;
            }}
          />
        )}

      {/* Pilot Locker: Nickname, 20 Outfits, 5 Character Sizes + Interactive 3D Preview */}
      <PilotCustomizerModal
        open={snapshot.pilotModalOpen}
        pilot={snapshot.pilot}
        onUpdatePilot={(patch) => controllerRef.current!.setPilotProfile(patch)}
        onClose={() => controllerRef.current!.setPilotModalOpen(false)}
      />

      {/* Spaceship Designer Workshop + Interactive 3D Rocket Preview */}
      <ShipDesignerModal
        open={snapshot.shipDesignerOpen}
        design={snapshot.rocketDesign}
        onUpdateDesign={(patch) => controllerRef.current!.setRocketDesign(patch)}
        onClose={() => controllerRef.current!.setShipDesignerOpen(false)}
      />

      {/* WALL-E Planet Explorer Robots & Discovered Planet Facts Modal */}
      <RobotsModal
        open={snapshot.robotsModalOpen}
        robots={snapshot.robots}
        outposts={snapshot.outposts}
        resources={availableResources}
        mode={snapshot.mode}
        onDeployRobot={(planetId) => {
          soundRef.current?.unlock();
          controllerRef.current!.deployRobot(planetId);
        }}
        onMarkRead={(planetId) => controllerRef.current!.markRobotRead(planetId)}
        onFastBuildToy={(planetId) => {
          soundRef.current?.unlock();
          controllerRef.current!.fastBuildRobotToy(planetId);
        }}
        onClose={() => controllerRef.current!.setRobotsModalOpen(false)}
      />

      {/* Space Stations Showcase & Interactive 3D Blueprint Modal */}
      <StationsModal
        open={snapshot.stationsModalOpen}
        outposts={snapshot.outposts}
        discoveredPlanets={snapshot.discoveredPlanets}
        resources={availableResources}
        mode={snapshot.mode}
        activeConstruction={snapshot.activeConstruction}
        onSelectTarget={(planetId) => {
          soundRef.current?.unlock();
          controllerRef.current!.setTarget(planetId);
          controllerRef.current!.setStationsModalOpen(false);
        }}
        onLaunchFromOutpost={(planetId) => {
          soundRef.current?.unlock();
          const ctrl = controllerRef.current!;
          if (ctrl.getSnapshot().screen !== 'PLAYING') {
            ctrl.startGame(ctrl.getSnapshot().difficulty);
          }
          ctrl.selectLaunchpad(planetId);
          ctrl.setStationsModalOpen(false);
        }}
        onClose={() => controllerRef.current!.setStationsModalOpen(false)}
      />

      {/* Multi-Slot Expedition Saves & SE2 Save Code Manager */}
      <SaveManagerModal
        open={snapshot.saveManagerOpen}
        saveSlots={snapshot.saveSlots}
        activeSlotId={snapshot.activeSlotId}
        onResumeSlot={(slotId) => {
          soundRef.current?.unlock();
          controllerRef.current!.resumeGame(slotId);
          controllerRef.current!.setSaveManagerOpen(false);
        }}
        onDeleteSlot={(slotId) => {
          soundRef.current?.unlock();
          controllerRef.current!.deleteSaveSlot(slotId);
        }}
        onExportCode={(slotId) => controllerRef.current!.exportSaveCode(slotId)}
        onImportCode={(code) => {
          soundRef.current?.unlock();
          return controllerRef.current!.importSaveCode(code);
        }}
        onStartNew={(mode) => {
          soundRef.current?.unlock();
          controllerRef.current!.startNewGame(mode, snapshot.difficulty);
          controllerRef.current!.setSaveManagerOpen(false);
        }}
        onClose={() => controllerRef.current!.setSaveManagerOpen(false)}
      />

      {/* Interactive Hangar & Outpost Launchpad Modal */}
      <HangarModal
        open={snapshot.hangarOpen}
        progress={saveProgress}
        onBuyUpgrade={handleBuyUpgrade}
        onLaunchFromOutpost={handleLaunchFromOutpost}
        onOpenShipDesigner={() => {
          controllerRef.current!.setHangarOpen(false);
          controllerRef.current!.setShipDesignerOpen(true);
        }}
        onClose={() => controllerRef.current!.setHangarOpen(false)}
      />

      {/* Interactive 9-Lesson Visual Flight School Walkthrough */}
      <WalkthroughModal
        open={snapshot.walkthroughOpen}
        difficulty={snapshot.difficulty}
        onPracticeLanding={() =>
          controllerRef.current!.startPracticeMoonLanding(snapshot.difficulty)
        }
        onClose={() => controllerRef.current!.setWalkthroughOpen(false)}
        onSpotlightChange={setSpotlightTarget}
      />

      {/* Interactive "How to Read the 3D Radar" Visual Guide */}
      <RadarGuideModal
        open={snapshot.radarGuideOpen}
        difficulty={snapshot.difficulty}
        onClose={() => controllerRef.current!.setRadarGuideOpen(false)}
      />

      {/* Crash / Thermal / Fuel Telemetry Post-Mortem */}
      <FailureModal
        report={snapshot.failure}
        launchpadName={PLANETS[snapshot.currentLaunchpad].outpostName}
        onRetryCheckpoint={() => controllerRef.current!.retryCheckpoint()}
        onRelaunchOutpost={() => controllerRef.current!.relaunchFromPad()}
        onOpenHangar={() => {
          controllerRef.current!.relaunchFromPad();
          controllerRef.current!.setHangarOpen(true);
        }}
      />

      {/* First-Landing Discovery / Titan Victory Banner */}
      <DiscoveryBanner
        planetId={snapshot.discoveryBanner?.planetId ?? null}
        isVictory={snapshot.discoveryBanner?.planetId === 'titan'}
        bonusText={discoveryBonusText}
        onDismiss={() => controllerRef.current!.dismissDiscoveryBanner()}
      />

      {/* iPhone Fullscreen Safari Install Tip (only on mobile Safari Title Screen) */}
      {snapshot.screen === 'TITLE' && <IosInstallBanner />}

      {/* Landscape-Only Rotation Guard for Mobile Web / PWA */}
      <LandscapeGuard />
    </div>
  );
}
