import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  FolderOpen,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Home,
  Mouse,
  Paintbrush,
  Pause,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { getOutfitById, type PilotProfile } from '../data/outfits';
import { PLANET_ORDER, PLANETS } from '../data/planets';
import { STATIONS } from '../data/stations';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
import type {
  CameraMode,
  DifficultyId,
  FlightPhase,
  GameMode,
  HudAlert,
  HudPreferences,
  PlanetId,
  RadarTelemetry,
  ShipPhysicsState,
  StationConstructionState,
  StationScreenMarker,
} from '../types/game';
import { CockpitRadar } from './CockpitRadar';
import { StationWaypoints } from './StationWaypoints';
import type { SpotlightTarget } from './WalkthroughModal';

export interface SkyPlanetMarker {
  x: number;
  y: number;
  visible: boolean;
  inFront: boolean;
  distance: number;
}

export interface FlightHUDProps {
  ship: ShipPhysicsState;
  radar: RadarTelemetry;
  difficulty: DifficultyId;
  cameraMode: CameraMode;
  alerts: HudAlert[];
  canOpenHangar: boolean;
  muted: boolean;
  showTouchControls: boolean;
  spotlightTarget?: SpotlightTarget;
  isPaused?: boolean;
  planetMarkers?: Record<PlanetId, SkyPlanetMarker>;
  stationMarkers?: StationScreenMarker[];
  onSelectTarget?: (planetId: PlanetId) => void;
  mouseSteerEnabled?: boolean;
  pointerLocked?: boolean;
  mouseReticle?: { x: number; y: number; active: boolean };
  onToggleMouseSteer?: () => void;
  pilot?: PilotProfile;
  hudPreferences?: HudPreferences;
  mode?: GameMode;
  activeConstruction?: StationConstructionState | null;
  outpostsCount?: number;
  robotsCount?: number;
  unreadRobotFacts?: number;
  onUpdateHudPreferences?: (patch: Partial<HudPreferences>) => void;
  onOpenPilotModal?: () => void;
  onOpenShipDesigner?: () => void;
  onOpenRobots?: () => void;
  onOpenStations?: () => void;
  onOpenSaves?: () => void;
  onToggleFastForward?: () => void;
  onLaunch: () => void;
  onDropBoosters: () => void;
  onShedFairing: () => void;
  onToggleBrake: (active: boolean) => void;
  onDeployParachute: () => void;
  onToggleLegs: () => void;
  onEnterEva: () => void;
  onToggleCamera: () => void;
  onCycleTarget: (dir: 1 | -1) => void;
  onOpenHangar: () => void;
  onOpenGuide: () => void;
  onOpenWalkthrough?: () => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onReturnToMenu: () => void;
  onCutThrottle?: () => void;
  onSetThrottle?: (val: number) => void;
}

interface ChecklistItem {
  id: string;
  labelKey: string;
  keyHint: string;
}

const CHECKLIST_STEPS: ChecklistItem[] = [
  { id: 'launch', labelKey: 'step.launch', keyHint: 'SPACE' },
  { id: 'gravity', labelKey: 'step.gravity', keyHint: 'WASD' },
  { id: 'boosters', labelKey: 'step.boosters', keyHint: 'X' },
  { id: 'fairing', labelKey: 'step.fairing', keyHint: 'F' },
  { id: 'cruise', labelKey: 'step.cruise', keyHint: 'TAB' },
  { id: 'brake', labelKey: 'step.brake', keyHint: 'B' },
  { id: 'chute', labelKey: 'step.chute', keyHint: 'P' },
  { id: 'touchdown', labelKey: 'step.touchdown', keyHint: 'G' },
];

const DEFAULT_PREFS: HudPreferences = {
  showChecklist: false,
  showControls: true,
  showPlanetLabels: true,
  minimalHud: false,
};

function getPhaseStepIndex(phase: FlightPhase): number {
  switch (phase) {
    case 'PRELAUNCH':
    case 'LAUNCH':
      return 0;
    case 'GRAVITY_TURN':
      return 1;
    case 'BOOSTER_SEP':
      return 2;
    case 'FAIRING_SEP':
      return 3;
    case 'RADAR_CRUISE':
      return 4;
    case 'RETRO_BRAKING':
      return 5;
    case 'PARACHUTE_DEPLOY':
      return 6;
    case 'LANDING_ROCKETS':
    case 'EVA_SURFACE':
      return 7;
    case 'FAILURE':
    default:
      return 7;
  }
}

export const FlightHUD: React.FC<FlightHUDProps> = ({
  ship,
  radar,
  difficulty,
  cameraMode,
  alerts,
  canOpenHangar,
  muted,
  showTouchControls,
  spotlightTarget = null,
  isPaused = false,
  planetMarkers,
  stationMarkers,
  onSelectTarget,
  mouseSteerEnabled = false,
  pointerLocked = false,
  mouseReticle,
  onToggleMouseSteer,
  pilot,
  hudPreferences,
  activeConstruction = null,
  outpostsCount = 1,
  robotsCount = 0,
  unreadRobotFacts = 0,
  onUpdateHudPreferences,
  onOpenPilotModal,
  onOpenShipDesigner,
  onOpenRobots,
  onOpenStations,
  onOpenSaves,
  onToggleFastForward,
  onDropBoosters,
  onShedFairing,
  onToggleBrake,
  onDeployParachute,
  onToggleLegs,
  onToggleCamera,
  onCycleTarget,
  onOpenHangar,
  onOpenGuide,
  onOpenWalkthrough,
  onToggleMute,
  onToggleTouch,
  onReturnToMenu,
  onCutThrottle,
  onSetThrottle,
}) => {
  const { lang, t, planetName, planetWeather, translateAlert, formatDist } = useI18n();
  const [panelsMenuOpen, setPanelsMenuOpen] = useState(false);
  const panelsWrapRef = useRef<HTMLDivElement | null>(null);

  const prefs: HudPreferences = hudPreferences ?? DEFAULT_PREFS;
  const activeOutfit = pilot ? getOutfitById(pilot.outfitId) : null;

  useEffect(() => {
    if (!panelsMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (panelsWrapRef.current && !panelsWrapRef.current.contains(e.target as Node)) {
        setPanelsMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [panelsMenuOpen]);

  const currentPlanetId = ship.landedPlanet ?? ship.dominantPlanet;
  const currentPlanet = currentPlanetId ? PLANETS[currentPlanetId] : null;
  const targetPlanet = radar.targetId ? PLANETS[radar.targetId] : null;

  const activeStepIdx = getPhaseStepIndex(ship.phase);

  const getActiveStepCue = (): string => {
    if (ship.phase === 'PRELAUNCH') return t('cue.prelaunch');
    switch (activeStepIdx) {
      case 0:
        return t('cue.launch');
      case 1:
        return t('cue.gravity');
      case 2:
        return ship.boostersAttached ? t('cue.boostersEmpty') : t('cue.boostersDone');
      case 3:
        return ship.fairingAttached ? t('cue.fairingReady') : t('cue.fairingDone');
      case 4:
        return radar.isTargetInFront ? t('cue.cruiseFront') : t('cue.cruiseBehind');
      case 5:
        if (difficulty === 'hard') return t('cue.brakeHard');
        if (difficulty === 'normal') return t('cue.brakeNormal');
        return t('cue.brakeEasy');
      case 6:
        if (targetPlanet && targetPlanet.atmoHeight <= 0) {
          return t('cue.chuteNoAtmo', { planet: planetName(targetPlanet.id) });
        }
        return ship.fairingAttached ? t('cue.chuteNeedFairing') : t('cue.chuteReady');
      case 7:
      default:
        if (ship.landedPlanet) return t('cue.touchdownLanded');
        return ship.legsDeployed ? t('cue.touchdownLegsOn') : t('cue.touchdownLegsOff');
    }
  };

  // Gauges (BOOSTER_FUEL_MAX = 24)
  const throttlePct = Math.round(Math.max(0, Math.min(1, ship.throttle)) * 100);
  const coreFuelPct =
    ship.maxCoreFuel > 0
      ? Math.round(Math.max(0, Math.min(1, ship.coreFuel / ship.maxCoreFuel)) * 100)
      : 0;
  const boosterFuelPct = Math.round(Math.max(0, Math.min(1, ship.boosterFuel / 24)) * 100);
  const heatRatio =
    ship.maxTemperature > 0 ? Math.max(0, Math.min(1.15, ship.temperature / ship.maxTemperature)) : 0;
  const heatPct = Math.round(Math.min(100, heatRatio * 100));
  const heatDanger = heatRatio >= 0.8;

  // Parachute switch state
  const hasAtmosphere = currentPlanet !== null && currentPlanet.atmoHeight > 0;
  let chuteSubLabel = t('sw.ready');
  let chuteStatusClass = 'sw-ready';
  let chuteDisabled = false;
  if (ship.chuteState === 'OPEN') {
    chuteSubLabel = t('sw.open');
    chuteStatusClass = 'sw-active-mint';
    chuteDisabled = true;
  } else if (ship.chuteState === 'DEPLOYING') {
    chuteSubLabel = t('sw.deploying');
    chuteStatusClass = 'sw-active-cyan';
    chuteDisabled = true;
  } else if (ship.chuteState === 'DESTROYED') {
    chuteSubLabel = t('sw.destroyed');
    chuteStatusClass = 'sw-danger';
    chuteDisabled = true;
  } else if (!hasAtmosphere) {
    chuteSubLabel = t('sw.noAir');
    chuteStatusClass = 'sw-blocked';
  } else if (ship.fairingAttached) {
    chuteSubLabel = t('sw.coneShort');
    chuteStatusClass = 'sw-warn';
  }

  const boostersEmpty = ship.boostersAttached && ship.boosterFuel <= 0.5 && ship.phase !== 'PRELAUNCH';
  const boostersSubLabel = !ship.boostersAttached
    ? t('inst.dropped')
    : boostersEmpty
    ? '0%'
    : ship.boostersIgnited
    ? `${boosterFuelPct}%`
    : t('sw.armed');

  const fairingSuggested =
    ship.fairingAttached &&
    ship.phase !== 'PRELAUNCH' &&
    (ship.phase === 'FAIRING_SEP' || !hasAtmosphere || ship.altitude > 48);
  const fairingSubLabel = !ship.fairingAttached
    ? t('inst.dropped')
    : fairingSuggested
    ? t('sw.ready')
    : t('sw.sealed');

  const canExitForEva =
    ship.landedPlanet !== null && ship.phase !== 'PRELAUNCH' && ship.phase !== 'FAILURE';

  // 3D Sky Target Diamond Overlay
  const renderSkyTargetMarker = () => {
    if (!radar.targetId || !targetPlanet) return null;

    const minX = 4.5;
    const maxX = 95.5;
    const minY = 11.5;
    const maxY = 80;

    const rawX = radar.screenMarker.x * 100;
    const rawY = radar.screenMarker.y * 100;
    const isOnScreen =
      radar.screenMarker.visible &&
      radar.screenMarker.inFront &&
      rawX >= minX &&
      rawX <= maxX &&
      rawY >= minY &&
      rawY <= maxY;

    let posX = rawX;
    let posY = rawY;
    let chevronDeg = 0;

    if (!isOnScreen) {
      let vx = radar.screenMarker.inFront ? rawX - 50 : radar.localTargetDir.x * 50;
      let vy = radar.screenMarker.inFront ? rawY - 46 : -radar.localTargetDir.z * 50;
      if (Math.hypot(vx, vy) < 0.001) {
        vx = 0;
        vy = -1;
      }
      const halfW = (maxX - minX) / 2;
      const halfH = (maxY - minY) / 2;
      const cxScreen = (minX + maxX) / 2;
      const cyScreen = (minY + maxY) / 2;
      const scaleX = Math.abs(vx) > 0.0001 ? halfW / Math.abs(vx) : 9999;
      const scaleY = Math.abs(vy) > 0.0001 ? halfH / Math.abs(vy) : 9999;
      const tScale = Math.min(scaleX, scaleY);
      posX = Math.max(minX, Math.min(maxX, cxScreen + vx * tScale));
      posY = Math.max(minY, Math.min(maxY, cyScreen + vy * tScale));
      chevronDeg = (Math.atan2(vy, vx) * 180) / Math.PI;
    }

    const isLocked = radar.isTargetInFront && radar.alignmentAngleDeg < 8;
    const markerStateClass = !radar.isTargetInFront
      ? 'is-behind'
      : isLocked
      ? 'is-locked'
      : 'is-front';

    return (
      <div
        className={`sky-target-marker ${isOnScreen ? 'is-onscreen' : 'is-offscreen'} ${markerStateClass}`}
        style={{ left: `${posX}%`, top: `${posY}%` }}
        aria-hidden="true"
      >
        {isOnScreen ? (
          <div className="sky-diamond-reticle">
            <span className="sky-diamond-shape" />
            <span className="sky-diamond-core" />
          </div>
        ) : (
          <div className="sky-edge-chevron" style={{ transform: `rotate(${chevronDeg}deg)` }}>
            <svg width="20" height="20" viewBox="0 0 22 22">
              <polygon
                points="19,11 5,4 9,11 5,18"
                fill={radar.isTargetInFront ? '#2CE6FF' : 'rgba(11,16,32,0.85)'}
                stroke={radar.isTargetInFront ? '#2CE6FF' : '#FFB020'}
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        )}
        <div className="sky-target-tag">
          <span className="sky-target-name">{planetName(targetPlanet.id).toUpperCase()}</span>
          <span className="sky-target-dist mono">{formatDist(radar.surfaceDistance)}</span>
        </div>
      </div>
    );
  };

  // Braking Banner Logic (only urgent states)
  const showBrakingBanner =
    radar.targetId !== null &&
    ship.phase !== 'PRELAUNCH' &&
    ship.landedPlanet === null &&
    (radar.zone === 'BRAKE_NOW' || radar.zone === 'OVERSHOOT');

  const brakingBannerText =
    radar.zone === 'OVERSHOOT'
      ? difficulty === 'hard'
        ? t('banner.overshootHard')
        : t('banner.overshootAssist')
      : difficulty === 'hard'
      ? t('banner.brakeHard')
      : t('banner.brakeAssist');

  const brakingBannerClass = radar.zone === 'OVERSHOOT' ? 'banner-overshoot' : 'banner-brake';

  const renderAmbientPlanetLabels = () => {
    if (!planetMarkers || prefs.showPlanetLabels === false) return null;
    return PLANET_ORDER.map((id) => {
      if (id === radar.targetId || id === ship.landedPlanet) return null;
      const m = planetMarkers[id];
      if (!m || !m.visible || !m.inFront || m.distance <= 180) return null;

      const xPct = m.x * 100;
      const yPct = m.y * 100;
      if (xPct < 3 || xPct > 97 || yPct < 8 || yPct > 82) return null;

      const planet = PLANETS[id];
      const name = planetName(id);
      return (
        <button
          key={id}
          type="button"
          className="sky-planet-pill"
          style={{ left: `${xPct}%`, top: `${yPct}%` }}
          onClick={() => onSelectTarget?.(id)}
          title={t('hud.clickToLock', { planet: name })}
        >
          <span className="sky-planet-dot" style={{ background: planet.accentColor }} />
          <span className="sky-planet-pill-name">{name.toUpperCase()}</span>
          <span className="sky-planet-pill-sep">·</span>
          <span className="sky-planet-pill-dist mono">{formatDist(m.distance)}</span>
        </button>
      );
    });
  };

  const showMouseReticle =
    mouseSteerEnabled && pointerLocked && Boolean(mouseReticle?.active);
  const reticleDx = showMouseReticle && mouseReticle ? mouseReticle.x * 110 : 0;
  const reticleDy = showMouseReticle && mouseReticle ? mouseReticle.y * 110 : 0;

  const hasSpotlight = spotlightTarget !== null;
  const showSideDecks = !prefs.minimalHud || hasSpotlight;
  const showWhisperPrompt =
    prefs.showControls &&
    !showTouchControls &&
    (ship.phase === 'PRELAUNCH' || canExitForEva);

  return (
    <div
      className={`flight-hud-layer ${hasSpotlight ? 'has-walkthrough-spotlight' : ''} ${
        prefs.minimalHud ? 'is-minimal-hud' : ''
      }`}
    >
      {/* Virtual Mouse-Steer Reticle */}
      {showMouseReticle && (
        <div className="mouse-reticle-overlay" aria-hidden="true">
          <svg className="mouse-reticle-svg" viewBox="-150 -150 300 300">
            <line
              x1={0}
              y1={0}
              x2={reticleDx}
              y2={reticleDy}
              stroke="rgba(44, 230, 255, 0.55)"
              strokeWidth="1.4"
              strokeDasharray="3 3"
            />
            <circle cx={0} cy={0} r={2.4} fill="#F4F1EA" opacity="0.9" />
            <line x1={-7} y1={0} x2={-3.5} y2={0} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <line x1={3.5} y1={0} x2={7} y2={0} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <line x1={0} y1={-7} x2={0} y2={-3.5} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <line x1={0} y1={3.5} x2={0} y2={7} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <g transform={`translate(${reticleDx}, ${reticleDy})`}>
              <circle
                cx={0}
                cy={0}
                r={14}
                fill="rgba(44, 230, 255, 0.08)"
                stroke="#2CE6FF"
                strokeWidth="1.8"
              />
              <circle cx={0} cy={0} r={2} fill="#2CE6FF" />
            </g>
          </svg>
        </div>
      )}

      {/* Pointer-Lock Active Pill */}
      {pointerLocked && (
        <div className="pointer-lock-pill mono" role="status">
          <Mouse size={12} />
          <span>{t('hud.mouseActivePill')}</span>
        </div>
      )}

      {/* All-Planet Subtle Clickable Sky Labels */}
      {renderAmbientPlanetLabels()}

      {/* 3D Sky Target Diamond Overlay */}
      {renderSkyTargetMarker()}

      {/* 3D Built/Building Space Station Waypoint Markers */}
      <StationWaypoints markers={stationMarkers} hidden={prefs.minimalHud} />

      {/* SLIM TOP BAR */}
      <header className="hud-top-bar is-slim">
        <div className="hud-top-left">
          <div className="target-selector-pill is-compact-pill" title={t('hud.targetTab')}>
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => onCycleTarget(-1)}
              title={t('tip.prevTarget')}
              aria-label={t('tip.prevTarget')}
            >
              <ChevronLeft size={14} />
            </button>
            <div className="target-inline-readout">
              {targetPlanet ? (
                <>
                  <span
                    className="planet-swatch-dot"
                    style={{ background: targetPlanet.accentColor }}
                  />
                  <span className="target-selector-name">{planetName(targetPlanet.id)}</span>
                  <span className="env-divider">·</span>
                  <span className="mono target-inline-dist">{formatDist(radar.surfaceDistance)}</span>
                </>
              ) : (
                <span className="target-selector-name">{t('hud.none')}</span>
              )}
            </div>
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => onCycleTarget(1)}
              title={t('tip.nextTarget')}
              aria-label={t('tip.nextTarget')}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <div
            className="planet-env-badge is-compact-env"
            title={currentPlanet ? planetWeather(currentPlanet.id) : t('hud.vacuumSpace')}
          >
            <span className="env-planet-name">
              {currentPlanet ? planetName(currentPlanet.id).toUpperCase() : t('hud.deepSpace')}
            </span>
            <span className="env-divider">·</span>
            <span className="env-grav mono">
              {currentPlanet ? `${currentPlanet.gravityG.toFixed(1)}g` : '0g'}
            </span>
          </div>
        </div>

        <div className="hud-top-right">
          {isPaused && (
            <span className="hud-paused-badge mono" role="status">
              <Pause size={12} />
              {t('hud.paused')}
            </span>
          )}

          {pilot && onOpenPilotModal && (
            <button
              type="button"
              className="hud-bar-btn pilot-chip-btn"
              onClick={onOpenPilotModal}
              title={t('hud.pilotLockerTip')}
            >
              <span
                className="pilot-chip-dot"
                style={{
                  background: activeOutfit
                    ? `linear-gradient(135deg, ${activeOutfit.suitColor} 50%, ${activeOutfit.accentColor} 50%)`
                    : '#2CE6FF',
                }}
              />
              <span className="pilot-chip-name">{pilot.nickname.trim() || 'Pilot'}</span>
            </button>
          )}

          {onOpenStations && (
            <button
              type="button"
              className="hud-bar-btn btn-stations-pill"
              onClick={onOpenStations}
              title={t('hud.stationsTip')}
            >
              <Building2 size={13} />
              <span className="mono">{outpostsCount}/6</span>
            </button>
          )}

          {onOpenRobots && (
            <button
              type="button"
              className={`hud-bar-btn btn-robots-pill ${
                unreadRobotFacts > 0 ? 'has-unread-pulse' : ''
              }`}
              onClick={onOpenRobots}
              title={t('hud.robotsTip')}
            >
              <Bot size={13} />
              <span className="mono">{robotsCount}/6</span>
              {unreadRobotFacts > 0 && <span className="unread-dot-pip" />}
            </button>
          )}

          {onOpenShipDesigner && (
            <button
              type="button"
              className="hud-bar-btn icon-only btn-ship-designer-icon"
              onClick={onOpenShipDesigner}
              title={t('hud.shipTip')}
              aria-label={t('ship.title')}
            >
              <Paintbrush size={14} />
            </button>
          )}

          {onOpenSaves && (
            <button
              type="button"
              className="hud-bar-btn icon-only"
              onClick={onOpenSaves}
              title={t('hud.savesTip')}
              aria-label={t('hud.savesTip')}
            >
              <FolderOpen size={14} />
            </button>
          )}

          {canOpenHangar && (
            <button
              type="button"
              className={`hud-bar-btn icon-only btn-hangar-highlight ${
                spotlightTarget === 'eva' ? 'is-spotlight' : ''
              }`}
              onClick={onOpenHangar}
              title={t('tip.hangar')}
              aria-label={t('hud.hangar')}
            >
              <Wrench size={14} />
            </button>
          )}

          <button
            type="button"
            className="hud-bar-btn icon-only"
            onClick={onToggleCamera}
            title={`${cameraMode === 'COCKPIT' ? t('hud.cockpit') : t('hud.chase')} — ${t('tip.camera')}`}
            aria-label={t('tip.camera')}
          >
            <Camera size={14} />
          </button>

          {onToggleMouseSteer && (
            <button
              type="button"
              className={`hud-bar-btn icon-only ${mouseSteerEnabled ? 'btn-mouse-active' : ''}`}
              onClick={onToggleMouseSteer}
              title={t('tip.mouseSteer')}
              aria-label={t('hud.mouseSteer')}
              aria-pressed={mouseSteerEnabled}
            >
              <Mouse size={14} />
            </button>
          )}

          {/* HUD Panels Hide/Show Dropdown */}
          {onUpdateHudPreferences && (
            <div className="hud-panels-menu-wrap" ref={panelsWrapRef}>
              <button
                type="button"
                className={`hud-bar-btn ${panelsMenuOpen || prefs.minimalHud ? 'is-active' : ''}`}
                onClick={() => setPanelsMenuOpen((v) => !v)}
                title={t('hud.panelsTitle')}
                aria-expanded={panelsMenuOpen}
              >
                <SlidersHorizontal size={13} />
                <span>{t('hud.panelsBtn')}</span>
              </button>

              {panelsMenuOpen && (
                <div className="hud-panels-popover" role="menu">
                  <span className="hud-popover-title mono">{t('hud.panelsTitle')}</span>

                  <label className="hud-popover-toggle">
                    <input
                      type="checkbox"
                      checked={prefs.showChecklist}
                      onChange={(e) => onUpdateHudPreferences({ showChecklist: e.target.checked })}
                    />
                    <span>{t('hud.optChecklist')}</span>
                  </label>

                  <label className="hud-popover-toggle">
                    <input
                      type="checkbox"
                      checked={prefs.showControls}
                      onChange={(e) => onUpdateHudPreferences({ showControls: e.target.checked })}
                    />
                    <span className="hud-toggle-stack">
                      <span>{t('hud.optControls')}</span>
                      <small>{t('hud.optControlsHint')}</small>
                    </span>
                  </label>

                  <label className="hud-popover-toggle">
                    <input
                      type="checkbox"
                      checked={prefs.showPlanetLabels}
                      onChange={(e) =>
                        onUpdateHudPreferences({ showPlanetLabels: e.target.checked })
                      }
                    />
                    <span>{t('hud.optPlanetLabels')}</span>
                  </label>

                  <label className="hud-popover-toggle">
                    <input
                      type="checkbox"
                      checked={prefs.minimalHud}
                      onChange={(e) => onUpdateHudPreferences({ minimalHud: e.target.checked })}
                    />
                    <span>{t('hud.optMinimalHud')}</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {onOpenWalkthrough && (
            <button
              type="button"
              className="hud-bar-btn icon-only btn-flight-school"
              onClick={onOpenWalkthrough}
              title={t('tip.flightSchool')}
              aria-label={t('hud.flightSchool')}
            >
              <GraduationCap size={15} />
            </button>
          )}

          <button
            type="button"
            className="hud-bar-btn icon-only btn-guide-cyan"
            onClick={onOpenGuide}
            title={t('tip.radarGuide')}
            aria-label={t('hud.radarGuide')}
          >
            <HelpCircle size={14} />
          </button>

          <button
            type="button"
            className={`hud-bar-btn icon-only ${showTouchControls ? 'is-active' : ''}`}
            onClick={onToggleTouch}
            title={t('tip.touch')}
            aria-label={t('tip.touch')}
          >
            <Gamepad2 size={14} />
          </button>

          <button
            type="button"
            className={`hud-bar-btn icon-only ${muted ? 'is-muted' : ''}`}
            onClick={onToggleMute}
            title={muted ? t('tip.unmute') : t('tip.mute')}
            aria-label={muted ? t('tip.unmute') : t('tip.mute')}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          <LanguageSwitcher compact />

          <button
            type="button"
            className="hud-bar-btn icon-only"
            onClick={onReturnToMenu}
            title={t('tip.menu')}
            aria-label={t('tip.menu')}
          >
            <Home size={14} />
          </button>
        </div>
      </header>

      {/* MINI LIVE CONSTRUCTION BADGE WHILE IN SHIP */}
      {activeConstruction && (() => {
        const bp = STATIONS[activeConstruction.planetId];
        const pct = Math.round(Math.max(0, Math.min(1, activeConstruction.progress)) * 100);
        const remS = Math.ceil(
          Math.max(0, activeConstruction.durationS - activeConstruction.elapsedS) /
            (activeConstruction.fastForward ? 4 : 1)
        );
        const m = Math.floor(remS / 60);
        const s = remS % 60;
        return (
          <div className="construction-mini-pill" role="status">
            <span className="planet-swatch-dot" style={{ background: bp.accentColor }} />
            <span className="construction-mini-name">
              {lang === 'ru' ? bp.nameRu : bp.nameEn}
            </span>
            <span className="mono construction-mini-pct">{pct}%</span>
            <span className="mono construction-mini-time">
              {m}:{String(s).padStart(2, '0')}
            </span>
            {onToggleFastForward && (
              <button
                type="button"
                className={`btn-fast-forward is-mini ${
                  activeConstruction.fastForward ? 'is-active' : ''
                }`}
                onClick={onToggleFastForward}
                title={t('build.fastForward')}
              >
                <Zap size={11} />
                <span>4×</span>
              </button>
            )}
          </div>
        );
      })()}

      {/* TOP-CENTER ALERT STACK (MAX 2 CLEAN TOASTS) */}
      {alerts.length > 0 && (
        <div className="hud-alert-stack" role="status" aria-live="polite">
          {alerts.slice(-2).map((rawAlert) => {
            const alert = translateAlert(rawAlert);
            return (
              <div key={alert.id} className={`hud-alert-pill sev-${alert.severity}`}>
                <AlertTriangle size={13} className="alert-icon" />
                <div className="alert-text">
                  <strong>{alert.title}</strong>
                  {alert.detail && <span>{alert.detail}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* OPTIONAL 8-STEP FLIGHT CHECKLIST (HIDDEN BY DEFAULT — TOGGLE VIA HUD MENU OR [L]) */}
      {prefs.showChecklist && (
        <aside className="flight-checklist-panel">
          <div className="checklist-header-bar">
            <span className="checklist-title">{t('hud.flightSequence')}</span>
            <span className="checklist-step-badge mono">
              {Math.min(8, activeStepIdx + 1)}/8
            </span>
          </div>

          <ol className="checklist-list">
            {CHECKLIST_STEPS.map((step, idx) => {
              const isDone =
                idx < activeStepIdx ||
                (step.id === 'boosters' && !ship.boostersAttached) ||
                (step.id === 'fairing' && !ship.fairingAttached) ||
                (step.id === 'touchdown' && ship.landedPlanet !== null && ship.phase !== 'PRELAUNCH');
              const isActive = idx === activeStepIdx && !isDone;
              const isSkipped =
                step.id === 'chute' && targetPlanet !== null && targetPlanet.atmoHeight <= 0;

              return (
                <li
                  key={step.id}
                  className={`checklist-item ${isActive ? 'is-active' : ''} ${
                    isDone ? 'is-done' : ''
                  } ${isSkipped ? 'is-skipped' : ''}`}
                >
                  <span className="checklist-marker">
                    {isDone ? <Check size={11} /> : <span className="mono">{idx + 1}</span>}
                  </span>
                  <span className="checklist-label">
                    {t(step.labelKey)}
                    {isSkipped ? ` ${t('hud.na')}` : ''}
                  </span>
                  <kbd className="checklist-kbd">{step.keyHint}</kbd>
                </li>
              );
            })}
          </ol>

          <div className="checklist-live-cue">
            <span className="cue-pulse-dot" />
            <p>{getActiveStepCue()}</p>
          </div>
        </aside>
      )}

      {/* WHISPER-CLEAN SINGLE-KEY PROMPT (Only during onboarding / showControls, ZERO giant banners) */}
      {showWhisperPrompt && (
        <div
          className={`minimal-key-prompt ${
            spotlightTarget === 'launch' || spotlightTarget === 'eva' ? 'is-spotlight' : ''
          }`}
          role="status"
        >
          {ship.phase === 'PRELAUNCH' ? (
            <>
              <kbd>SPACE</kbd>
              <span>{t('hud.whisperLaunch')}</span>
            </>
          ) : (
            <>
              <kbd>E</kbd>
              <span>{t('hud.whisperExitEva')}</span>
            </>
          )}
        </div>
      )}

      {/* AUTO-HIDING QUICK CONTROLS STRIP */}
      {((prefs.showControls && !prefs.minimalHud && !showTouchControls) ||
        spotlightTarget === 'steering') && (
        <div
          className={`controls-hint-bar ${
            spotlightTarget === 'steering' ? 'is-spotlight' : ''
          }`}
          aria-label="Flight Controls Quick Reference"
        >
          <span><kbd>WASD</kbd> {t('ctrl.noseUpDown')}</span>
          <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd> {t('inst.pwrShort')}</span>
          <span><kbd>Z</kbd> 0%</span>
          <span><kbd>B</kbd> {t('sw.brakeShort')}</span>
          <span><kbd>C</kbd> {t('ctrl.cockpit')}</span>
          {mouseSteerEnabled && !pointerLocked && (
            <span className="ctrl-mouse-hint">
              {t('ctrl.clickSkyMouse')} · <kbd>M</kbd>
            </span>
          )}
        </div>
      )}

      {/* BOTTOM AVIONICS CONSOLE */}
      <div className={`hud-bottom-dock ${!showSideDecks ? 'is-minimal-dock' : ''}`}>
        {/* BOTTOM-LEFT COMPACT TELEMETRY CLUSTER */}
        {showSideDecks && (
          <section className="instrument-cluster is-compact-cluster" aria-label="Flight Telemetry">
            <div
              className={`throttle-column ${
                spotlightTarget === 'throttle' || spotlightTarget === 'launch' ? 'is-spotlight' : ''
              }`}
              title={t('tip.power')}
            >
              <span className="inst-micro">{t('inst.pwrShort')}</span>
              <div
                className="throttle-track is-clickable"
                role="slider"
                aria-label={t('inst.power')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={throttlePct}
                title={t('tip.power')}
                onClick={(e) => {
                  if (!onSetThrottle) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
                  onSetThrottle(Math.max(0, Math.min(1, ratio)));
                }}
              >
                <div className="throttle-fill" style={{ height: `${throttlePct}%` }} />
                <div className="throttle-ticks" aria-hidden="true">
                  <span />
                  <span />
                </div>
              </div>
              <span className="throttle-val mono">{throttlePct}%</span>
              {onCutThrottle && (
                <button
                  type="button"
                  className="throttle-cut-btn mono"
                  onClick={onCutThrottle}
                  title={t('tip.cutZ')}
                >
                  Z
                </button>
              )}
            </div>

            <div className="telemetry-bars-col">
              <div className="gauge-row" title={t('inst.coreFuel')}>
                <div className="gauge-label-row">
                  <span className="inst-micro">{t('inst.fuelShort')}</span>
                  <span className="mono gauge-num">{coreFuelPct}%</span>
                </div>
                <div className="gauge-track">
                  <div
                    className={`gauge-fill fill-cyan ${coreFuelPct < 20 ? 'is-low' : ''}`}
                    style={{ width: `${coreFuelPct}%` }}
                  />
                </div>
              </div>

              <div
                className={`gauge-row ${spotlightTarget === 'boosters' ? 'is-spotlight' : ''}`}
                title={t('tip.sideBoosters')}
              >
                <div className="gauge-label-row">
                  <span className="inst-micro">{t('inst.srbShort')}</span>
                  <span className="mono gauge-num">
                    {ship.boostersAttached ? `${boosterFuelPct}%` : '---'}
                  </span>
                </div>
                <div className="gauge-track">
                  <div
                    className="gauge-fill fill-gold"
                    style={{ width: ship.boostersAttached ? `${boosterFuelPct}%` : '0%' }}
                  />
                </div>
              </div>

              <div
                className={`gauge-row ${heatDanger ? 'heat-critical-pulse' : ''} ${
                  spotlightTarget === 'heat' ? 'is-spotlight' : ''
                }`}
                title={t('tip.shipHeat')}
              >
                <div className="gauge-label-row">
                  <span className="inst-micro">
                    <Flame size={10} className="inline-icon" />
                    {t('inst.heatShort')}
                  </span>
                  <span className="mono gauge-num">{Math.round(ship.temperature)}K</span>
                </div>
                <div className="gauge-track">
                  <div
                    className={`gauge-fill ${
                      heatDanger ? 'fill-red' : heatRatio > 0.55 ? 'fill-orange' : 'fill-mint'
                    }`}
                    style={{ width: `${heatPct}%` }}
                  />
                </div>
              </div>

              <div className="flight-numbers-grid is-compact-nums">
                <div className="num-cell" title={t('tip.alt')}>
                  <span className="inst-micro">{t('inst.alt')}</span>
                  <span className="num-val mono">{formatDist(ship.altitude)}</span>
                </div>
                <div className="num-cell" title={t('tip.climb')}>
                  <span className="inst-micro">{t('inst.spdShort')}</span>
                  <span
                    className={`num-val mono ${ship.verticalSpeed < -15 ? 'text-warn' : ''}`}
                  >
                    {ship.verticalSpeed >= 0 ? '+' : ''}
                    {ship.verticalSpeed.toFixed(0)}
                  </span>
                </div>
                <div className="num-cell" title={t('tip.tilt')}>
                  <span className="inst-micro">{t('inst.tilt')}</span>
                  <span
                    className={`num-val mono ${
                      ship.tiltDeg > 22 && ship.altitude < 120 ? 'text-warn' : ''
                    }`}
                  >
                    {Math.round(ship.tiltDeg)}°
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* BOTTOM-CENTER: URGENT BRAKING BANNER + 3D GLASS-GLOBE RADAR */}
        <section className="hud-center-console">
          {showBrakingBanner && (
            <div className={`braking-banner ${brakingBannerClass}`} role="alert">
              <AlertTriangle size={14} />
              <span>{brakingBannerText}</span>
            </div>
          )}
          <div
            className={`radar-spotlight-wrap ${
              spotlightTarget === 'radar' ? 'is-spotlight' : ''
            }`}
          >
            <CockpitRadar
              radar={radar}
              difficulty={difficulty}
              onOpenGuide={onOpenGuide}
            />
          </div>
        </section>

        {/* BOTTOM-RIGHT: COMPACT 5 STAGE SWITCHES (NO BULKY LAUNCH/EVA BUTTONS) */}
        {showSideDecks && (
          <section
            className={`stage-switch-bank is-compact-bank ${
              spotlightTarget === 'eva' ? 'is-spotlight' : ''
            }`}
            aria-label="Rocket Stage Controls"
          >
            <div className="tactile-switch-grid is-compact-switches">
              <button
                type="button"
                className={`tactile-switch ${
                  !ship.boostersAttached
                    ? 'sw-done'
                    : boostersEmpty
                    ? 'sw-pulse-amber'
                    : 'sw-ready'
                } ${spotlightTarget === 'boosters' ? 'is-spotlight' : ''}`}
                onClick={onDropBoosters}
                disabled={!ship.boostersAttached || ship.phase === 'PRELAUNCH'}
                title={t('tip.dropBoosters')}
              >
                <div className="sw-top-row">
                  <span className="sw-led" />
                  <kbd className="sw-kbd">X</kbd>
                </div>
                <span className="sw-title">{t('sw.boostersShort')}</span>
                <span className="sw-sub mono">{boostersSubLabel}</span>
              </button>

              <button
                type="button"
                className={`tactile-switch ${
                  !ship.fairingAttached
                    ? 'sw-done'
                    : fairingSuggested
                    ? 'sw-pulse-cyan'
                    : 'sw-ready'
                } ${spotlightTarget === 'fairing' ? 'is-spotlight' : ''}`}
                onClick={onShedFairing}
                disabled={!ship.fairingAttached || ship.phase === 'PRELAUNCH'}
                title={t('tip.dropFairing')}
              >
                <div className="sw-top-row">
                  <span className="sw-led" />
                  <kbd className="sw-kbd">F</kbd>
                </div>
                <span className="sw-title">{t('sw.coneShort')}</span>
                <span className="sw-sub mono">{fairingSubLabel}</span>
              </button>

              <button
                type="button"
                className={`tactile-switch ${
                  ship.brakingActive
                    ? 'sw-active-orange'
                    : radar.zone === 'BRAKE_NOW' || radar.zone === 'OVERSHOOT'
                    ? 'sw-pulse-amber'
                    : 'sw-ready'
                } ${spotlightTarget === 'brake' ? 'is-spotlight' : ''}`}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onToggleBrake(true);
                }}
                onPointerUp={() => onToggleBrake(false)}
                onPointerCancel={() => onToggleBrake(false)}
                onLostPointerCapture={() => onToggleBrake(false)}
                disabled={ship.phase === 'PRELAUNCH'}
                title={t('tip.brake')}
              >
                <div className="sw-top-row">
                  <span className="sw-led" />
                  <kbd className="sw-kbd">B</kbd>
                </div>
                <span className="sw-title">{t('sw.brakeShort')}</span>
                <span className="sw-sub mono">
                  {ship.brakingActive ? t('sw.braking') : 'RETRO'}
                </span>
              </button>

              <button
                type="button"
                className={`tactile-switch ${chuteStatusClass} ${
                  spotlightTarget === 'chute' ? 'is-spotlight' : ''
                }`}
                onClick={onDeployParachute}
                disabled={chuteDisabled || ship.phase === 'PRELAUNCH'}
                title={t('tip.chute')}
              >
                <div className="sw-top-row">
                  <span className="sw-led" />
                  <kbd className="sw-kbd">P</kbd>
                </div>
                <span className="sw-title">{t('sw.chuteShort')}</span>
                <span className="sw-sub mono">{chuteSubLabel}</span>
              </button>

              <button
                type="button"
                className={`tactile-switch sw-span-2 ${
                  ship.legsDeployed ? 'sw-active-mint' : 'sw-ready'
                } ${spotlightTarget === 'chute' ? 'is-spotlight' : ''}`}
                onClick={onToggleLegs}
                title={t('tip.legs')}
              >
                <div className="sw-top-row">
                  <span className="sw-led" />
                  <kbd className="sw-kbd">G</kbd>
                </div>
                <span className="sw-title">{t('sw.legsShort')}</span>
                <span className="sw-sub mono">
                  {ship.legsDeployed ? t('sw.deployedLocked') : t('sw.stowed')}
                </span>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
