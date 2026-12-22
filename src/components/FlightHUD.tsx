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
  HelpCircle,
  Home,
  Info,
  Rocket,
  Sparkles,
  Sun,
  UserCheck,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { PLANETS } from '../data/planets';
import type {
  CameraMode,
  DifficultyId,
  FlightPhase,
  HudAlert,
  PlanetConfig,
  RadarTelemetry,
  ShipPhysicsState,
} from '../types/game';
import { CockpitRadar, formatDistance } from './CockpitRadar';

export interface FlightHUDProps {
  ship: ShipPhysicsState;
  radar: RadarTelemetry;
  difficulty: DifficultyId;
  cameraMode: CameraMode;
  alerts: HudAlert[];
  canOpenHangar: boolean;
  muted: boolean;
  showTouchControls: boolean;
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
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onReturnToMenu: () => void;
  onCutThrottle?: () => void;
  onSetThrottle?: (val: number) => void;
}

interface ChecklistItem {
  id: string;
  label: string;
  keyHint: string;
}

const CHECKLIST_STEPS: ChecklistItem[] = [
  { id: 'launch', label: 'Launch', keyHint: 'SPACE' },
  { id: 'gravity', label: 'Gravity Turn', keyHint: 'WASD' },
  { id: 'boosters', label: 'Drop Boosters', keyHint: 'X' },
  { id: 'fairing', label: 'Shed Fairing', keyHint: 'F' },
  { id: 'cruise', label: 'Radar Cruise', keyHint: 'TAB' },
  { id: 'brake', label: 'Retro Brake', keyHint: 'B' },
  { id: 'chute', label: 'Parachute', keyHint: 'P' },
  { id: 'touchdown', label: 'Touchdown', keyHint: 'G' },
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

function getActiveStepCue(
  stepIdx: number,
  ship: ShipPhysicsState,
  radar: RadarTelemetry,
  difficulty: DifficultyId,
  targetPlanet: PlanetConfig | null
): string {
  if (ship.phase === 'PRELAUNCH') {
    return 'Press [SPACE] or tap IGNITE LAUNCH to fire main core & solid boosters.';
  }
  switch (stepIdx) {
    case 0:
      return 'Liftoff! Climb straight through dense lower atmosphere.';
    case 1:
      return 'Pitch gently with [W/A/S/D] toward your target diamond & radar cyan dot.';
    case 2:
      return ship.boostersAttached
        ? 'Side boosters depleted — press [X] to jettison dead weight!'
        : 'Boosters separated cleanly. Continue ascent.';
    case 3:
      return ship.fairingAttached
        ? 'Thin air reached — press [F] to shed nose fairing & unlock parachute.'
        : 'Fairing jettisoned. Proceed to interplanetary cruise.';
    case 4:
      return radar.isTargetInFront
        ? 'Center the Cyan Dot in the radar crosshair and cruise toward target.'
        : 'Target is behind you — turn toward the Hollow Amber Rim Arrow!';
    case 5:
      if (difficulty === 'hard') {
        return 'Flip 180° onto the ⊗ Retrograde icon and throttle up main engines!';
      }
      if (difficulty === 'normal') {
        return 'Hold [B] for nose retro-thrusters, or flip 180° onto ⊗ & burn!';
      }
      return 'Hold [B] — autopilot rotates retrograde and fires braking burn!';
    case 6:
      if (targetPlanet && targetPlanet.atmoHeight <= 0) {
        return `${targetPlanet.name} has NO atmosphere — skip parachute, use rockets!`;
      }
      return ship.fairingAttached
        ? 'Shed fairing [F] first before deploying parachute [P]!'
        : 'Slow below safe speed, then press [P] to pop parachute canopy.';
    case 7:
    default:
      if (ship.landedPlanet) {
        return 'Touchdown confirmed! Press [E] to exit lander for surface EVA.';
      }
      return ship.legsDeployed
        ? 'Legs locked! Keep upright (<15°) and cushion descent with short burns.'
        : 'Press [G] to deploy landing legs, stay upright, and touch down gently!';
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
  onToggleMute,
  onToggleTouch,
  onReturnToMenu,
  onCutThrottle,
  onSetThrottle,
}) => {
  const [checklistCollapsed, setChecklistCollapsed] = useState(false);

  const currentPlanetId = ship.landedPlanet ?? ship.dominantPlanet;
  const currentPlanet = currentPlanetId ? PLANETS[currentPlanetId] : null;
  const targetPlanet = radar.targetId ? PLANETS[radar.targetId] : null;

  const activeStepIdx = getPhaseStepIndex(ship.phase);
  const activeCue = getActiveStepCue(activeStepIdx, ship, radar, difficulty, targetPlanet);

  // Gauges
  const throttlePct = Math.round(Math.max(0, Math.min(1, ship.throttle)) * 100);
  const coreFuelPct =
    ship.maxCoreFuel > 0
      ? Math.round(Math.max(0, Math.min(1, ship.coreFuel / ship.maxCoreFuel)) * 100)
      : 0;
  const boosterFuelPct = Math.round(Math.max(0, Math.min(1, ship.boosterFuel / 16)) * 100);
  const heatRatio =
    ship.maxTemperature > 0 ? Math.max(0, Math.min(1.15, ship.temperature / ship.maxTemperature)) : 0;
  const heatPct = Math.round(Math.min(100, heatRatio * 100));
  const heatDanger = heatRatio >= 0.8;

  // Parachute switch state logic
  const hasAtmosphere = currentPlanet !== null && currentPlanet.atmoHeight > 0;
  let chuteSubLabel = 'READY';
  let chuteStatusClass = 'sw-ready';
  let chuteDisabled = false;
  if (ship.chuteState === 'OPEN') {
    chuteSubLabel = 'OPEN';
    chuteStatusClass = 'sw-active-mint';
    chuteDisabled = true;
  } else if (ship.chuteState === 'DEPLOYING') {
    chuteSubLabel = 'DEPLOYING';
    chuteStatusClass = 'sw-active-cyan';
    chuteDisabled = true;
  } else if (ship.chuteState === 'DESTROYED') {
    chuteSubLabel = 'DESTROYED';
    chuteStatusClass = 'sw-danger';
    chuteDisabled = true;
  } else if (!hasAtmosphere) {
    chuteSubLabel = 'NO ATMO';
    chuteStatusClass = 'sw-blocked';
  } else if (ship.fairingAttached) {
    chuteSubLabel = 'FAIRING LOCKED';
    chuteStatusClass = 'sw-warn';
  }

  // Boosters switch state
  const boostersEmpty = ship.boostersAttached && ship.boosterFuel <= 0.5 && ship.phase !== 'PRELAUNCH';
  const boostersSubLabel = !ship.boostersAttached
    ? 'JETTISONED'
    : boostersEmpty
    ? 'EMPTY — DROP!'
    : ship.boostersIgnited
    ? `${boosterFuelPct}% BURN`
    : 'ARMED';

  // Fairing switch state
  const fairingSuggested =
    ship.fairingAttached &&
    ship.phase !== 'PRELAUNCH' &&
    (ship.phase === 'FAIRING_SEP' || !hasAtmosphere || ship.altitude > 48);
  const fairingSubLabel = !ship.fairingAttached
    ? 'SHED'
    : fairingSuggested
    ? 'READY TO SHED'
    : 'SEALED';

  // Safely landed check for EVA button
  const canExitForEva =
    ship.landedPlanet !== null && ship.phase !== 'PRELAUNCH' && ship.phase !== 'FAILURE';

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
      const t = Math.min(scaleX, scaleY);
      posX = Math.max(minX, Math.min(maxX, cxScreen + vx * t));
      posY = Math.max(minY, Math.min(maxY, cyScreen + vy * t));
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
          <span className="sky-target-name">{targetPlanet.name.toUpperCase()}</span>
          <span className="sky-target-dist mono">{formatDistance(radar.surfaceDistance)}</span>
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
      difficulty === 'hard'
        ? 'OVERSHOOT! FLIP 180° & FULL THROTTLE!'
        : 'OVERSHOOT! HOLD [B] MAX RETRO BURN!';
    brakingBannerClass = 'banner-overshoot';
  } else if (radar.zone === 'BRAKE_NOW') {
    brakingBannerText =
      difficulty === 'hard'
        ? 'BRAKE NOW — FLIP 180° TO ⊗ & THROTTLE'
        : 'BRAKE NOW — HOLD [B]';
    brakingBannerClass = 'banner-brake';
  } else if (radar.zone === 'PREPARE') {
    brakingBannerText = 'APPROACHING BRAKE GATE — CUT THROTTLE & PREPARE';
    brakingBannerClass = 'banner-prepare';
  }

  return (
    <div className="flight-hud-layer">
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
              title="Previous Target"
              aria-label="Previous Target"
            >
              <ChevronLeft size={15} />
            </button>
            <div className="target-selector-center">
              <span className="top-micro-label">TARGET [TAB]</span>
              <span className="target-selector-name">
                {targetPlanet ? (
                  <>
                    <span
                      className="planet-swatch-dot"
                      style={{ background: targetPlanet.accentColor }}
                    />
                    {targetPlanet.name}
                  </>
                ) : (
                  'NONE'
                )}
              </span>
            </div>
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => onCycleTarget(1)}
              title="Next Target"
              aria-label="Next Target"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="planet-env-badge">
            <span className="env-planet-name">
              {currentPlanet ? currentPlanet.name.toUpperCase() : 'DEEP SPACE'}
            </span>
            <span className="env-divider">·</span>
            <span className="env-grav mono">
              {currentPlanet ? `${currentPlanet.gravityG.toFixed(2)}g` : '0.00g'}
            </span>
            <span className="env-divider">·</span>
            <span className="env-weather">
              {currentPlanet ? renderWeatherIcon(currentPlanet.weatherType) : <Sparkles size={13} />}
              <span>{currentPlanet ? currentPlanet.weatherLabel : 'Interplanetary Vacuum'}</span>
            </span>
          </div>
        </div>

        <div className="hud-top-right">
          {canOpenHangar && (
            <button
              type="button"
              className="hud-bar-btn btn-hangar-highlight"
              onClick={onOpenHangar}
              title="Open Vehicle Assembly & Outpost Hangar"
            >
              <Wrench size={14} />
              <span>HANGAR</span>
            </button>
          )}
          <button
            type="button"
            className="hud-bar-btn"
            onClick={onToggleCamera}
            title="Toggle Chase / Cockpit Camera [C]"
          >
            <Camera size={14} />
            <span>{cameraMode === 'COCKPIT' ? 'COCKPIT' : 'CHASE'} [C]</span>
          </button>
          <button
            type="button"
            className={`hud-bar-btn icon-only ${showTouchControls ? 'is-active' : ''}`}
            onClick={onToggleTouch}
            title="Toggle On-Screen Touch Controls"
            aria-label="Toggle Touch Controls"
          >
            <Gamepad2 size={15} />
          </button>
          <button
            type="button"
            className={`hud-bar-btn icon-only ${muted ? 'is-muted' : ''}`}
            onClick={onToggleMute}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            className="hud-bar-btn btn-guide-cyan"
            onClick={onOpenGuide}
            title="How to Read the 3D Radar"
          >
            <HelpCircle size={14} />
            <span>GUIDE</span>
          </button>
          <button
            type="button"
            className="hud-bar-btn icon-only"
            onClick={onReturnToMenu}
            title="Return to Title Menu"
            aria-label="Return to Menu"
          >
            <Home size={15} />
          </button>
        </div>
      </header>

      {/* TOP-CENTER CORNER-CASE ALERT STACK */}
      {alerts.length > 0 && (
        <div className="hud-alert-stack" role="status" aria-live="polite">
          {alerts.slice(0, 4).map((alert) => (
            <div key={alert.id} className={`hud-alert-pill sev-${alert.severity}`}>
              <AlertTriangle size={14} className="alert-icon" />
              <div className="alert-text">
                <strong>{alert.title}</strong>
                {alert.detail && <span>{alert.detail}</span>}
              </div>
            </div>
          ))}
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
          <span className="checklist-title">FLIGHT SEQUENCE</span>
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
                      {step.label}
                      {isSkipped ? ' (N/A)' : ''}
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
      {!showTouchControls && (
        <div className="controls-hint-bar" aria-label="Flight Controls Quick Reference">
          <span><kbd>W</kbd><kbd>S</kbd> Pitch Up/Down</span>
          <span><kbd>A</kbd><kbd>D</kbd> Turn Left/Right</span>
          <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd> Throttle</span>
          <span><kbd>Z</kbd> Cut 0%</span>
          <span><kbd>B</kbd> Stop / Brake</span>
          <span><kbd>C</kbd> Cockpit</span>
        </div>
      )}

      {/* BOTTOM AVIONICS CONSOLE */}
      <div className="hud-bottom-dock">
        {/* BOTTOM-LEFT INSTRUMENT CLUSTER */}
        <section className="instrument-cluster" aria-label="Flight Telemetry Instruments">
          {/* Vertical Throttle Column */}
          <div className="throttle-column">
            <span className="inst-micro">THR</span>
            <div
              className="throttle-track is-clickable"
              role="slider"
              aria-label="Engine Throttle"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={throttlePct}
              title="Click to set throttle (Shift/Ctrl or Z to cut)"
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
                title="Cut engines to 0% [Z]"
              >
                CUT [Z]
              </button>
            )}
          </div>

          {/* Fuel, Heat & Flight Numbers */}
          <div className="telemetry-bars-col">
            <div className="gauge-row">
              <div className="gauge-label-row">
                <span className="inst-micro">CORE FUEL</span>
                <span className="mono gauge-num">{coreFuelPct}%</span>
              </div>
              <div className="gauge-track">
                <div
                  className={`gauge-fill fill-cyan ${coreFuelPct < 20 ? 'is-low' : ''}`}
                  style={{ width: `${coreFuelPct}%` }}
                />
              </div>
            </div>

            <div className="gauge-row">
              <div className="gauge-label-row">
                <span className="inst-micro">BOOSTERS</span>
                <span className="mono gauge-num">
                  {ship.boostersAttached ? `${boosterFuelPct}%` : 'SEP'}
                </span>
              </div>
              <div className="gauge-track">
                <div
                  className="gauge-fill fill-gold"
                  style={{ width: ship.boostersAttached ? `${boosterFuelPct}%` : '0%' }}
                />
              </div>
            </div>

            <div className={`gauge-row ${heatDanger ? 'heat-critical-pulse' : ''}`}>
              <div className="gauge-label-row">
                <span className="inst-micro">
                  <Flame size={11} className="inline-icon" /> HULL HEAT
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
              <div className="num-cell">
                <span className="inst-micro">ALT</span>
                <span className="num-val mono">{formatDistance(ship.altitude)}</span>
              </div>
              <div className="num-cell">
                <span className="inst-micro">V-SPD</span>
                <span
                  className={`num-val mono ${
                    ship.verticalSpeed < -15 ? 'text-warn' : ''
                  }`}
                >
                  {ship.verticalSpeed >= 0 ? '+' : ''}
                  {ship.verticalSpeed.toFixed(1)}
                </span>
              </div>
              <div className="num-cell">
                <span className="inst-micro">H-SPD</span>
                <span className="num-val mono">{ship.horizontalSpeed.toFixed(1)}</span>
              </div>
              <div className="num-cell">
                <span className="inst-micro">TILT</span>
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
          <CockpitRadar
            radar={radar}
            difficulty={difficulty}
            onOpenGuide={onOpenGuide}
          />
        </section>

        {/* BOTTOM-RIGHT: PRIMARY ACTION + 5 ILLUMINATED TACTILE STAGE SWITCHES */}
        <section className="stage-switch-bank" aria-label="Rocket Stage Controls">
          {ship.phase === 'PRELAUNCH' && (
            <button
              type="button"
              className="primary-stage-cta cta-launch"
              onClick={onLaunch}
            >
              <Rocket size={18} />
              <span>[SPACE] IGNITE LAUNCH</span>
            </button>
          )}

          {canExitForEva && (
            <button
              type="button"
              className="primary-stage-cta cta-eva"
              onClick={onEnterEva}
            >
              <UserCheck size={18} />
              <span>[E] EXIT FOR EVA</span>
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
              }`}
              onClick={onDropBoosters}
              disabled={!ship.boostersAttached || ship.phase === 'PRELAUNCH'}
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">X</kbd>
              </div>
              <span className="sw-title">DROP BOOSTERS</span>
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
              }`}
              onClick={onShedFairing}
              disabled={!ship.fairingAttached || ship.phase === 'PRELAUNCH'}
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">F</kbd>
              </div>
              <span className="sw-title">SHED FAIRING</span>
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
              }`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onToggleBrake(true);
              }}
              onPointerUp={() => onToggleBrake(false)}
              onPointerCancel={() => onToggleBrake(false)}
              onLostPointerCapture={() => onToggleBrake(false)}
              disabled={ship.phase === 'PRELAUNCH'}
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">B</kbd>
              </div>
              <span className="sw-title">HOLD BRAKE</span>
              <span className="sw-sub mono">
                {ship.brakingActive ? 'FIRING' : 'RETRO'}
              </span>
            </button>

            <button
              type="button"
              className={`tactile-switch ${chuteStatusClass}`}
              onClick={onDeployParachute}
              disabled={chuteDisabled || ship.phase === 'PRELAUNCH'}
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">P</kbd>
              </div>
              <span className="sw-title">PARACHUTE</span>
              <span className="sw-sub mono">{chuteSubLabel}</span>
            </button>

            <button
              type="button"
              className={`tactile-switch sw-span-2 ${
                ship.legsDeployed ? 'sw-active-mint' : 'sw-ready'
              }`}
              onClick={onToggleLegs}
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">G</kbd>
              </div>
              <span className="sw-title">LANDING LEGS</span>
              <span className="sw-sub mono">
                {ship.legsDeployed ? 'DEPLOYED & LOCKED' : 'STOWED'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
