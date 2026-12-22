import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  Flame,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Home,
  Info,
  Mouse,
  Pause,
  Rocket,
  Sparkles,
  Sun,
  UserCheck,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { PLANET_ORDER, PLANETS } from '../data/planets';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
import type {
  CameraMode,
  DifficultyId,
  FlightPhase,
  HudAlert,
  PlanetConfig,
  PlanetId,
  RadarTelemetry,
  ShipPhysicsState,
} from '../types/game';
import { CockpitRadar } from './CockpitRadar';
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
  onSelectTarget?: (planetId: PlanetId) => void;
  mouseSteerEnabled?: boolean;
  pointerLocked?: boolean;
  mouseReticle?: { x: number; y: number; active: boolean };
  onToggleMouseSteer?: () => void;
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

function renderWeatherIcon(weatherType: PlanetConfig['weatherType']) {
  switch (weatherType) {
    case 'rain':
      return <CloudRain size={13} />;
    case 'solar':
      return <Sun size={13} />;
    case 'dust':
    case 'gale':
      return <Wind size={13} />;
    case 'vacuum':
      return <Sparkles size={13} />;
    default:
      return <Info size={13} />;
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
  onSelectTarget,
  mouseSteerEnabled = false,
  pointerLocked = false,
  mouseReticle,
  onToggleMouseSteer,
  onLaunch,
  onDropBoosters,
  onShedFairing,
  onToggleBrake,
  onDeployParachute,
  onToggleLegs,
  onEnterEva,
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
  const { t, planetName, planetWeather, translateAlert, formatDist } = useI18n();
  const [checklistCollapsed, setChecklistCollapsed] = useState(false);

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

  const activeCue = getActiveStepCue();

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

  // Parachute switch state logic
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
    chuteSubLabel = t('sw.dropNoseConeFirst');
    chuteStatusClass = 'sw-warn';
  }

  // Boosters switch state
  const boostersEmpty = ship.boostersAttached && ship.boosterFuel <= 0.5 && ship.phase !== 'PRELAUNCH';
  const boostersSubLabel = !ship.boostersAttached
    ? t('inst.dropped')
    : boostersEmpty
    ? t('sw.emptyDrop')
    : ship.boostersIgnited
    ? t('sw.burn', { pct: boosterFuelPct })
    : t('sw.armed');

  // Fairing switch state
  const fairingSuggested =
    ship.fairingAttached &&
    ship.phase !== 'PRELAUNCH' &&
    (ship.phase === 'FAIRING_SEP' || !hasAtmosphere || ship.altitude > 48);
  const fairingSubLabel = !ship.fairingAttached
    ? t('inst.dropped')
    : fairingSuggested
    ? t('sw.dropInSpace')
    : t('sw.sealed');

  // Safely landed check for EVA button (available on any landed surface)
  const canExitForEva = ship.landedPlanet !== null && ship.phase !== 'FAILURE';

  // 3D Sky Target Diamond Overlay coordinates & edge clamping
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
        style={{
          left: `${posX}%`,
          top: `${posY}%`,
        }}
        aria-hidden="true"
      >
        {isOnScreen ? (
          <div className="sky-diamond-reticle">
            <span className="sky-diamond-shape" />
            <span className="sky-diamond-core" />
          </div>
        ) : (
          <div
            className="sky-edge-chevron"
            style={{ transform: `rotate(${chevronDeg}deg)` }}
          >
            <svg width="22" height="22" viewBox="0 0 22 22">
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

  // Braking Banner Logic
  const showBrakingBanner =
    radar.targetId !== null &&
    ship.phase !== 'PRELAUNCH' &&
    ship.landedPlanet === null &&
    (radar.zone === 'PREPARE' || radar.zone === 'BRAKE_NOW' || radar.zone === 'OVERSHOOT');

  let brakingBannerText = '';
  let brakingBannerClass = '';
  if (radar.zone === 'OVERSHOOT') {
    brakingBannerText =
      difficulty === 'hard' ? t('banner.overshootHard') : t('banner.overshootAssist');
    brakingBannerClass = 'banner-overshoot';
  } else if (radar.zone === 'BRAKE_NOW') {
    brakingBannerText =
      difficulty === 'hard' ? t('banner.brakeHard') : t('banner.brakeAssist');
    brakingBannerClass = 'banner-brake';
  } else if (radar.zone === 'PREPARE') {
    brakingBannerText = t('banner.prepare');
    brakingBannerClass = 'banner-prepare';
  }

  const renderAmbientPlanetLabels = () => {
    if (!planetMarkers) return null;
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
          <span
            className="sky-planet-dot"
            style={{ background: planet.accentColor }}
          />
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

  return (
    <div className={`flight-hud-layer ${hasSpotlight ? 'has-walkthrough-spotlight' : ''}`}>
      {/* Virtual Mouse-Steer Reticle (War Thunder / No Man's Sky style) */}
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
            {/* Tiny center reference crosshair dot */}
            <circle cx={0} cy={0} r={2.4} fill="#F4F1EA" opacity="0.9" />
            <line x1={-7} y1={0} x2={-3.5} y2={0} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <line x1={3.5} y1={0} x2={7} y2={0} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <line x1={0} y1={-7} x2={0} y2={-3.5} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            <line x1={0} y1={3.5} x2={0} y2={7} stroke="rgba(244,241,234,0.65)" strokeWidth="1.1" />
            {/* Glowing cyan aiming ring */}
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

      {/* TOP MISSION BAR */}
      <header className="hud-top-bar">
        <div className="hud-top-left">
          <div className="target-selector-pill">
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => onCycleTarget(-1)}
              title={t('tip.prevTarget')}
              aria-label={t('tip.prevTarget')}
            >
              <ChevronLeft size={15} />
            </button>
            <div className="target-selector-center">
              <span className="top-micro-label">{t('hud.targetTab')}</span>
              <span className="target-selector-name">
                {targetPlanet ? (
                  <>
                    <span
                      className="planet-swatch-dot"
                      style={{ background: targetPlanet.accentColor }}
                    />
                    {planetName(targetPlanet.id)}
                  </>
                ) : (
                  t('hud.none')
                )}
              </span>
            </div>
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => onCycleTarget(1)}
              title={t('tip.nextTarget')}
              aria-label={t('tip.nextTarget')}
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="planet-env-badge">
            <span className="env-planet-name">
              {currentPlanet ? planetName(currentPlanet.id).toUpperCase() : t('hud.deepSpace')}
            </span>
            <span className="env-divider">·</span>
            <span className="env-grav mono">
              {currentPlanet ? `${currentPlanet.gravityG.toFixed(2)}g` : '0.00g'}
            </span>
            <span className="env-divider">·</span>
            <span className="env-weather">
              {currentPlanet ? renderWeatherIcon(currentPlanet.weatherType) : <Sparkles size={13} />}
              <span>{currentPlanet ? planetWeather(currentPlanet.id) : t('hud.vacuumSpace')}</span>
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
          {onOpenWalkthrough && (
            <button
              type="button"
              className="hud-bar-btn btn-flight-school"
              onClick={onOpenWalkthrough}
              title={t('tip.flightSchool')}
            >
              <GraduationCap size={15} />
              <span>{t('hud.flightSchool')}</span>
            </button>
          )}
          {canOpenHangar && (
            <button
              type="button"
              className={`hud-bar-btn btn-hangar-highlight ${
                spotlightTarget === 'eva' ? 'is-spotlight' : ''
              }`}
              onClick={onOpenHangar}
              title={t('tip.hangar')}
            >
              <Wrench size={14} />
              <span>{t('hud.hangar')}</span>
            </button>
          )}
          <button
            type="button"
            className="hud-bar-btn"
            onClick={onToggleCamera}
            title={t('tip.camera')}
          >
            <Camera size={14} />
            <span>{cameraMode === 'COCKPIT' ? t('hud.cockpit') : t('hud.chase')} [C]</span>
          </button>
          {onToggleMouseSteer && (
            <button
              type="button"
              className={`hud-bar-btn ${mouseSteerEnabled ? 'btn-mouse-active' : ''}`}
              onClick={onToggleMouseSteer}
              title={t('tip.mouseSteer')}
              aria-pressed={mouseSteerEnabled}
            >
              <Mouse size={14} />
              <span>{t('hud.mouseSteer')}</span>
            </button>
          )}
          <button
            type="button"
            className={`hud-bar-btn icon-only ${showTouchControls ? 'is-active' : ''}`}
            onClick={onToggleTouch}
            title={t('tip.touch')}
            aria-label={t('tip.touch')}
          >
            <Gamepad2 size={15} />
          </button>
          <button
            type="button"
            className={`hud-bar-btn icon-only ${muted ? 'is-muted' : ''}`}
            onClick={onToggleMute}
            title={muted ? t('tip.unmute') : t('tip.mute')}
            aria-label={muted ? t('tip.unmute') : t('tip.mute')}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            className="hud-bar-btn btn-guide-cyan"
            onClick={onOpenGuide}
            title={t('tip.radarGuide')}
          >
            <HelpCircle size={14} />
            <span>{t('hud.radarGuide')}</span>
          </button>
          <LanguageSwitcher compact />
          <button
            type="button"
            className="hud-bar-btn icon-only"
            onClick={onReturnToMenu}
            title={t('tip.menu')}
            aria-label={t('tip.menu')}
          >
            <Home size={15} />
          </button>
        </div>
      </header>

      {/* TOP-CENTER CORNER-CASE ALERT STACK */}
      {alerts.length > 0 && (
        <div className="hud-alert-stack" role="status" aria-live="polite">
          {alerts.slice(0, 4).map((rawAlert) => {
            const alert = translateAlert(rawAlert);
            return (
              <div key={alert.id} className={`hud-alert-pill sev-${alert.severity}`}>
                <AlertTriangle size={14} className="alert-icon" />
                <div className="alert-text">
                  <strong>{alert.title}</strong>
                  {alert.detail && <span>{alert.detail}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LEFT COLLAPSIBLE 8-STEP FLIGHT CHECKLIST */}
      <aside className={`flight-checklist-panel ${checklistCollapsed ? 'is-collapsed' : ''}`}>
        <button
          type="button"
          className="checklist-header-btn"
          onClick={() => setChecklistCollapsed((v) => !v)}
          aria-expanded={!checklistCollapsed}
        >
          <span className="checklist-title">{t('hud.flightSequence')}</span>
          <span className="checklist-step-badge mono">
            {Math.min(8, activeStepIdx + 1)}/8
          </span>
          {checklistCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>

        {!checklistCollapsed && (
          <>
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
              <p>{activeCue}</p>
            </div>
          </>
        )}
      </aside>

      {/* ALWAYS-VISIBLE QUICK CONTROLS STRIP */}
      {(!showTouchControls || spotlightTarget === 'steering') && (
        <div
          className={`controls-hint-bar ${
            spotlightTarget === 'steering' ? 'is-spotlight' : ''
          }`}
          aria-label="Flight Controls Quick Reference"
        >
          <span><kbd>W</kbd><kbd>S</kbd> {t('ctrl.noseUpDown')}</span>
          <span><kbd>A</kbd><kbd>D</kbd> {t('ctrl.turnLR')}</span>
          <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd> {t('ctrl.power')}</span>
          <span><kbd>Z</kbd> {t('ctrl.cut0')}</span>
          <span><kbd>B</kbd> {t('ctrl.hitBrakes')}</span>
          <span><kbd>C</kbd> {t('ctrl.cockpit')}</span>
          {mouseSteerEnabled && !pointerLocked && (
            <span className="ctrl-mouse-hint">
              {t('ctrl.clickSkyMouse')} · <kbd>M</kbd> {t('ctrl.mouseToggle')}
            </span>
          )}
        </div>
      )}

      {/* BOTTOM AVIONICS CONSOLE */}
      <div className="hud-bottom-dock">
        {/* BOTTOM-LEFT INSTRUMENT CLUSTER */}
        <section className="instrument-cluster" aria-label="Flight Telemetry Instruments">
          {/* Vertical Engine Power Column */}
          <div
            className={`throttle-column ${
              spotlightTarget === 'throttle' || spotlightTarget === 'launch' ? 'is-spotlight' : ''
            }`}
            title={t('tip.power')}
          >
            <span className="inst-micro">{t('inst.power')}</span>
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
              <div
                className="throttle-fill"
                style={{ height: `${throttlePct}%` }}
              />
              <div className="throttle-ticks" aria-hidden="true">
                <span />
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
                {t('inst.cutZ')}
              </button>
            )}
          </div>

          {/* Fuel, Heat & Flight Numbers */}
          <div className="telemetry-bars-col">
            <div className="gauge-row">
              <div className="gauge-label-row">
                <span className="inst-micro">{t('inst.coreFuel')}</span>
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
                <span className="inst-micro">{t('inst.sideBoosters')}</span>
                <span className="mono gauge-num">
                  {ship.boostersAttached ? `${boosterFuelPct}%` : t('inst.dropped')}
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
                  <Flame size={11} className="inline-icon" /> {t('inst.shipHeat')}
                </span>
                <span className="mono gauge-num">
                  {Math.round(ship.temperature)}K
                </span>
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

            <div className="flight-numbers-grid">
              <div className="num-cell" title={t('tip.alt')}>
                <span className="inst-micro">{t('inst.alt')}</span>
                <span className="num-val mono">{formatDist(ship.altitude)}</span>
              </div>
              <div className="num-cell" title={t('tip.climb')}>
                <span className="inst-micro">{t('inst.climb')}</span>
                <span
                  className={`num-val mono ${
                    ship.verticalSpeed < -15 ? 'text-warn' : ''
                  }`}
                >
                  {ship.verticalSpeed >= 0 ? '+' : ''}
                  {ship.verticalSpeed.toFixed(1)}
                </span>
              </div>
              <div className="num-cell" title={t('tip.drift')}>
                <span className="inst-micro">{t('inst.drift')}</span>
                <span className="num-val mono">{ship.horizontalSpeed.toFixed(1)}</span>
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

        {/* BOTTOM-CENTER: BRAKING BANNER + 3D GLASS-GLOBE RADAR */}
        <section className="hud-center-console">
          {showBrakingBanner && (
            <div className={`braking-banner ${brakingBannerClass}`} role="alert">
              <AlertTriangle size={15} />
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

        {/* BOTTOM-RIGHT: PRIMARY ACTION + 5 ILLUMINATED TACTILE STAGE SWITCHES */}
        <section
          className={`stage-switch-bank ${
            spotlightTarget === 'eva' && !canExitForEva ? 'is-spotlight' : ''
          }`}
          aria-label="Rocket Stage Controls"
        >
          {ship.phase === 'PRELAUNCH' && (
            <button
              type="button"
              className={`primary-stage-cta cta-launch ${
                spotlightTarget === 'launch' ? 'is-spotlight' : ''
              }`}
              onClick={onLaunch}
              title={t('tip.launchCta')}
            >
              <Rocket size={18} />
              <span>{t('sw.igniteLaunch')}</span>
            </button>
          )}

          {canExitForEva && (
            <button
              type="button"
              className={`primary-stage-cta cta-eva ${
                spotlightTarget === 'eva' ? 'is-spotlight' : ''
              }`}
              onClick={onEnterEva}
              title={t('tip.evaCta')}
            >
              <UserCheck size={18} />
              <span>{t('sw.spacewalkEva')}</span>
            </button>
          )}

          <div className="tactile-switch-grid">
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
              <span className="sw-title">{t('sw.dropBoosters')}</span>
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
              <span className="sw-title">{t('sw.dropFairing')}</span>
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
              <span className="sw-title">{t('sw.hitBrakes')}</span>
              <span className="sw-sub mono">
                {ship.brakingActive ? t('sw.braking') : t('sw.holdToSlow')}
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
              <span className="sw-title">{t('sw.parachute')}</span>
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
              <span className="sw-title">{t('sw.landingLegs')}</span>
              <span className="sw-sub mono">
                {ship.legsDeployed ? t('sw.deployedLocked') : t('sw.stowed')}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
