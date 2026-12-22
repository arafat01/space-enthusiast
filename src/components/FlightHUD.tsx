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
import type { SpotlightTarget } from './WalkthroughModal';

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
  label: string;
  keyHint: string;
}

const CHECKLIST_STEPS: ChecklistItem[] = [
  { id: 'launch', label: 'Launch', keyHint: 'SPACE' },
  { id: 'gravity', label: 'Steer Up', keyHint: 'WASD' },
  { id: 'boosters', label: 'Drop Side Boosters', keyHint: 'X' },
  { id: 'fairing', label: 'Drop Nose Cone', keyHint: 'F' },
  { id: 'cruise', label: 'Radar Cruise', keyHint: 'TAB' },
  { id: 'brake', label: 'Hit Brakes', keyHint: 'B' },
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
        ? 'Side Boosters empty — press [X] to drop 12t of dead weight!'
        : 'Side Boosters dropped cleanly. Continue climbing.';
    case 3:
      return ship.fairingAttached
        ? 'Thin air reached — press [F] to drop Nose Cone & unlock Parachute.'
        : 'Nose Cone dropped. Proceed to space cruise.';
    case 4:
      return radar.isTargetInFront
        ? 'Center the Cyan Dot in the radar crosshair and press [Z] to glide & save fuel.'
        : 'Target is behind you — turn toward the Hollow Amber Rim Arrow!';
    case 5:
      if (difficulty === 'hard') {
        return 'Flip 180° onto the ⊗ Retrograde icon and fire main engines to slow down!';
      }
      if (difficulty === 'normal') {
        return 'Hold [B] (Hit Brakes) for reverse thrusters, or flip 180° onto ⊗ & burn!';
      }
      return 'Hold [B] (Hit Brakes) — autopilot flips around and slows you down!';
    case 6:
      if (targetPlanet && targetPlanet.atmoHeight <= 0) {
        return `${targetPlanet.name} has NO air (vacuum) — skip Parachute, slow down with rockets!`;
      }
      return ship.fairingAttached
        ? 'Drop Nose Cone [F] first before opening Parachute [P]!'
        : 'Slow below safe speed, then press [P] to open Parachute canopy.';
    case 7:
    default:
      if (ship.landedPlanet) {
        return 'Touchdown confirmed! Press [E] for Spacewalk (EVA) to mine crystals & build an Outpost.';
      }
      return ship.legsDeployed
        ? 'Landing Legs locked! Stay upright (<15°) and ease down gently (<8 m/s).'
        : 'Press [G] to deploy Landing Legs, stay upright, and touch down softly!';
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
    chuteSubLabel = 'NO AIR';
    chuteStatusClass = 'sw-blocked';
  } else if (ship.fairingAttached) {
    chuteSubLabel = 'DROP NOSE CONE FIRST';
    chuteStatusClass = 'sw-warn';
  }

  // Boosters switch state
  const boostersEmpty = ship.boostersAttached && ship.boosterFuel <= 0.5 && ship.phase !== 'PRELAUNCH';
  const boostersSubLabel = !ship.boostersAttached
    ? 'DROPPED'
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
    ? 'DROPPED'
    : fairingSuggested
    ? 'DROP IN SPACE'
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

  const hasSpotlight = spotlightTarget !== null;

  return (
    <div className={`flight-hud-layer ${hasSpotlight ? 'has-walkthrough-spotlight' : ''}`}>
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
          {isPaused && (
            <span className="hud-paused-badge mono" role="status">
              <Pause size={12} />
              PAUSED
            </span>
          )}
          {onOpenWalkthrough && (
            <button
              type="button"
              className="hud-bar-btn btn-flight-school"
              onClick={onOpenWalkthrough}
              title="Open Interactive 9-Lesson Visual Flight School (pauses game)"
            >
              <GraduationCap size={15} />
              <span>FLIGHT SCHOOL</span>
            </button>
          )}
          {canOpenHangar && (
            <button
              type="button"
              className={`hud-bar-btn btn-hangar-highlight ${
                spotlightTarget === 'eva' ? 'is-spotlight' : ''
              }`}
              onClick={onOpenHangar}
              title="Open Rocket Hangar to upgrade Fuel, Engines, Radar & Heat Shield"
            >
              <Wrench size={14} />
              <span>HANGAR</span>
            </button>
          )}
          <button
            type="button"
            className="hud-bar-btn"
            onClick={onToggleCamera}
            title="Switch between Chase View and Inside Cockpit View [C]"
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
            title="Quick Reference: How to Read the 3D Radar [H]"
          >
            <HelpCircle size={14} />
            <span>RADAR ?</span>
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
      {(!showTouchControls || spotlightTarget === 'steering') && (
        <div
          className={`controls-hint-bar ${
            spotlightTarget === 'steering' ? 'is-spotlight' : ''
          }`}
          aria-label="Flight Controls Quick Reference"
        >
          <span><kbd>W</kbd><kbd>S</kbd> Nose Up/Down</span>
          <span><kbd>A</kbd><kbd>D</kbd> Turn Left/Right</span>
          <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd> Power</span>
          <span><kbd>Z</kbd> Cut 0%</span>
          <span><kbd>B</kbd> Hit Brakes</span>
          <span><kbd>C</kbd> Cockpit</span>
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
            title="Engine power — hold Shift/Ctrl to adjust, click the bar, or press Z to glide at 0%"
          >
            <span className="inst-micro">POWER</span>
            <div
              className="throttle-track is-clickable"
              role="slider"
              aria-label="Engine Power"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={throttlePct}
              title="Click to set engine power (Shift/Ctrl to adjust, or Z to cut to 0%)"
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

            <div
              className={`gauge-row ${spotlightTarget === 'boosters' ? 'is-spotlight' : ''}`}
              title="Side Boosters — strap-on orange rockets that help you escape Earth. Press [X] to drop them once 0%!"
            >
              <div className="gauge-label-row">
                <span className="inst-micro">SIDE BOOSTERS</span>
                <span className="mono gauge-num">
                  {ship.boostersAttached ? `${boosterFuelPct}%` : 'DROPPED'}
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
              title="Ship Heat — rises when entering thick air too fast or flying near the Sun. Upgrade Heat Shield in Hangar!"
            >
              <div className="gauge-label-row">
                <span className="inst-micro">
                  <Flame size={11} className="inline-icon" /> SHIP HEAT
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
              <div className="num-cell" title="Altitude above the nearest planet surface">
                <span className="inst-micro">ALT</span>
                <span className="num-val mono">{formatDistance(ship.altitude)}</span>
              </div>
              <div
                className="num-cell"
                title="Climb / fall speed (m/s). Keep slower than -8 m/s when touching down!"
              >
                <span className="inst-micro">CLIMB</span>
                <span
                  className={`num-val mono ${
                    ship.verticalSpeed < -15 ? 'text-warn' : ''
                  }`}
                >
                  {ship.verticalSpeed >= 0 ? '+' : ''}
                  {ship.verticalSpeed.toFixed(1)}
                </span>
              </div>
              <div
                className="num-cell"
                title="Sideways drift speed across the ground (m/s). Slow drift before landing."
              >
                <span className="inst-micro">DRIFT</span>
                <span className="num-val mono">{ship.horizontalSpeed.toFixed(1)}</span>
              </div>
              <div
                className="num-cell"
                title="Rocket tilt angle from straight upright (0° = vertical). Land under 16°!"
              >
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
              title="Ignite main engine & orange side boosters for liftoff [SPACE]"
            >
              <Rocket size={18} />
              <span>[SPACE] IGNITE LAUNCH</span>
            </button>
          )}

          {canExitForEva && (
            <button
              type="button"
              className={`primary-stage-cta cta-eva ${
                spotlightTarget === 'eva' ? 'is-spotlight' : ''
              }`}
              onClick={onEnterEva}
              title="Step outside as the astronaut [E] to mine crystals, plant your flag & build an Outpost"
            >
              <UserCheck size={18} />
              <span>[E] SPACEWALK (EVA)</span>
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
              title="Drop the two empty orange side rockets [X] once their bar hits 0% so you don't waste fuel"
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">X</kbd>
              </div>
              <span className="sw-title">DROP SIDE BOOSTERS</span>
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
              title="Pop off the pointed Nose Cone [F] once in space — required to free your Parachute!"
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">F</kbd>
              </div>
              <span className="sw-title">DROP NOSE CONE</span>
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
              title="Hold [B] to fire reverse braking thrusters when the outer radar ring turns Amber or Orange"
            >
              <div className="sw-top-row">
                <span className="sw-led" />
                <kbd className="sw-kbd">B</kbd>
              </div>
              <span className="sw-title">HIT BRAKES</span>
              <span className="sw-sub mono">
                {ship.brakingActive ? 'BRAKING' : 'HOLD TO SLOW'}
              </span>
            </button>

            <button
              type="button"
              className={`tactile-switch ${chuteStatusClass} ${
                spotlightTarget === 'chute' ? 'is-spotlight' : ''
              }`}
              onClick={onDeployParachute}
              disabled={chuteDisabled || ship.phase === 'PRELAUNCH'}
              title="Open striped Parachute [P] in planets with air (does not work on airless Moon or Mercury!)"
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
              } ${spotlightTarget === 'chute' ? 'is-spotlight' : ''}`}
              onClick={onToggleLegs}
              title="Extend shock-absorbing Landing Legs [G] before touching down on any planet"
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
