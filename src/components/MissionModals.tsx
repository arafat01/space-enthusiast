import React from 'react';
import {
  AlertOctagon,
  Award,
  Compass,
  Flame,
  Gauge,
  GraduationCap,
  HelpCircle,
  Play,
  RotateCcw,
  Rocket,
  ShieldAlert,
  Sparkles,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { DIFFICULTIES } from '../data/difficulty';
import { PLANETS, RESOURCE_META } from '../data/planets';
import type {
  DifficultyId,
  FailureReport,
  PlanetId,
  SaveProgress,
} from '../types/game';

/* =========================================================================
   1. TITLE OVERLAY (Floats cleanly over live 3D Earth launchpad)
   ========================================================================= */

export interface TitleOverlayProps {
  difficulty: DifficultyId;
  progress: SaveProgress;
  hasSavedExpedition?: boolean;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onStartMission: () => void;
  onStartWalkthrough?: () => void;
  onOpenGuide: () => void;
  onResetProgress?: () => void;
}

const DIFF_ORDER: DifficultyId[] = ['easy', 'normal', 'hard'];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  difficulty,
  progress,
  hasSavedExpedition,
  onSelectDifficulty,
  onStartMission,
  onStartWalkthrough,
  onOpenGuide,
  onResetProgress,
}) => {
  const isReturning =
    hasSavedExpedition ??
    (progress.totalLandings > 0 ||
      progress.discoveredPlanets.length > 1 ||
      progress.outposts.length > 1);

  return (
    <div className="title-overlay-shell" role="dialog" aria-label="Space Enthusiast Mission Start">
      <div className="title-console-card">
        <div className="title-emblem-row">
          <span className="nasa-patch-pill mono">SPACE ENTHUSIAST · 3D AVIONICS</span>
          {isReturning && (
            <span className="save-status-pill mono">
              {progress.discoveredPlanets.length}/6 WORLDS · {progress.outposts.length} OUTPOSTS
            </span>
          )}
        </div>

        <h1 className="title-main-heading">SPACE ENTHUSIAST</h1>
        <p className="title-tagline">
          Launch multi-stage rockets from Earth across the Moon, Mars, Venus, Mercury, and Titan.
          Navigate with the 3D Glass-Globe Radar, brave planetary weather, mine exotic crystals,
          and build deep-space Outposts.
        </p>

        {/* Difficulty Selector */}
        <div className="title-diff-section">
          <span className="title-section-kicker">SELECT FLIGHT DIFFICULTY</span>
          <div className="diff-card-list" role="radiogroup" aria-label="Difficulty Selection">
            {DIFF_ORDER.map((id) => {
              const cfg = DIFFICULTIES[id];
              const selected = difficulty === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`diff-select-card ${selected ? 'is-selected' : ''} diff-${id}`}
                  onClick={() => onSelectDifficulty(id)}
                >
                  <div className="diff-card-head">
                    <span className="diff-radio-dot" />
                    <strong>{cfg.label}</strong>
                  </div>
                  <p>{cfg.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="title-cta-row">
          <div className="title-primary-actions">
            <button
              type="button"
              className="btn-launch-expedition"
              onClick={onStartMission}
            >
              <Play size={18} />
              <span>{isReturning ? 'CONTINUE MISSION' : 'LAUNCH MISSION'}</span>
            </button>

            {onStartWalkthrough && (
              <button
                type="button"
                className="btn-title-walkthrough"
                onClick={onStartWalkthrough}
              >
                <GraduationCap size={17} />
                <span>FLIGHT SCHOOL WALKTHROUGH</span>
              </button>
            )}
          </div>

          {onStartWalkthrough && (
            <p className="title-walkthrough-note">
              New to spaceflight? Take the 1-minute visual tour while safely paused!
            </p>
          )}

          <button
            type="button"
            className="btn-title-guide"
            onClick={onOpenGuide}
          >
            <HelpCircle size={17} />
            <span>HOW TO READ 3D RADAR</span>
          </button>
        </div>

        {isReturning && onResetProgress && (
          <div className="title-footer-meta">
            <span className="mono">
              ACTIVE PAD: {PLANETS[progress.currentLaunchpad]?.outpostName.toUpperCase()}
            </span>
            <button
              type="button"
              className="btn-reset-link"
              onClick={onResetProgress}
            >
              Reset Save
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   2. FAILURE POST-MORTEM MODAL
   ========================================================================= */

export interface FailureModalProps {
  report: FailureReport | null;
  launchpadName?: string;
  onRetryCheckpoint: () => void;
  onRelaunchOutpost: () => void;
  onOpenHangar: () => void;
}

export const FailureModal: React.FC<FailureModalProps> = ({
  report,
  launchpadName = 'Outpost Launchpad',
  onRetryCheckpoint,
  onRelaunchOutpost,
  onOpenHangar,
}) => {
  if (!report) return null;

  return (
    <div
      className="modal-backdrop failure-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="failure-modal-title"
    >
      <div className="retro-modal failure-modal">
        <div className="modal-header failure-header">
          <div className="modal-title-group">
            <span className="modal-kicker kicker-danger">
              TELEMETRY LOSS · POST-MORTEM ANALYSIS
            </span>
            <h2 id="failure-modal-title" className="modal-title title-danger">
              <AlertOctagon size={22} />
              {report.title}
            </h2>
          </div>
        </div>

        <div className="modal-body failure-body">
          <p className="failure-detail-text">{report.detail}</p>

          {/* Post-Mortem Telemetry Strip */}
          {(report.impactSpeed !== undefined ||
            report.tiltDeg !== undefined ||
            report.temperature !== undefined) && (
            <div className="failure-telemetry-grid">
              {report.impactSpeed !== undefined && (
                <div className="fail-stat-card">
                  <Gauge size={16} className="fail-stat-icon" />
                  <span className="fail-stat-label">IMPACT SPEED</span>
                  <span className="fail-stat-val mono">
                    {report.impactSpeed.toFixed(1)} m/s
                  </span>
                </div>
              )}
              {report.tiltDeg !== undefined && (
                <div className="fail-stat-card">
                  <Compass size={16} className="fail-stat-icon" />
                  <span className="fail-stat-label">LANDING TILT</span>
                  <span className="fail-stat-val mono">
                    {Math.round(report.tiltDeg)}°
                  </span>
                </div>
              )}
              {report.temperature !== undefined && (
                <div className="fail-stat-card">
                  <Flame size={16} className="fail-stat-icon" />
                  <span className="fail-stat-label">PEAK HULL TEMP</span>
                  <span className="fail-stat-val mono">
                    {Math.round(report.temperature)} K
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Actionable Pilot Tip */}
          <div className="failure-tip-box">
            <ShieldAlert size={18} className="tip-icon" />
            <div>
              <span className="tip-kicker">FLIGHT DIRECTOR TIP</span>
              <p>{report.tip}</p>
            </div>
          </div>

          <p className="failure-reassurance">
            Your collected resources, upgrades, and built Outposts are safely preserved.
          </p>
        </div>

        <div className="modal-footer failure-footer">
          {report.canRetryCheckpoint && (
            <button
              type="button"
              className="btn-retry-checkpoint"
              onClick={onRetryCheckpoint}
            >
              <RotateCcw size={16} />
              <span>RETRY APPROACH CHECKPOINT</span>
            </button>
          )}
          <button
            type="button"
            className="btn-primary-orange"
            onClick={onRelaunchOutpost}
          >
            <Rocket size={16} />
            <span>FREE RELAUNCH ({launchpadName.toUpperCase()})</span>
          </button>
          <button
            type="button"
            className="btn-secondary-slate"
            onClick={onOpenHangar}
          >
            <Wrench size={15} />
            <span>HANGAR</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   3. DISCOVERY & TITAN VICTORY BANNER
   ========================================================================= */

export interface DiscoveryBannerProps {
  planetId: PlanetId | null;
  isVictory?: boolean;
  bonusText?: string;
  onDismiss: () => void;
}

export const DiscoveryBanner: React.FC<DiscoveryBannerProps> = ({
  planetId,
  isVictory = false,
  bonusText,
  onDismiss,
}) => {
  if (!planetId) return null;
  const planet = PLANETS[planetId];
  const resMeta = planet.resource ? RESOURCE_META[planet.resource] : null;

  const rewardLabel =
    bonusText ??
    (resMeta
      ? `+5 ${resMeta.short} First Discovery Science Bonus!`
      : '+5 Expedition Science Bonus!');

  return (
    <div
      className={`discovery-banner-wrap ${isVictory ? 'is-victory' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="discovery-card">
        <div className="discovery-icon-badge">
          {isVictory ? <Trophy size={24} /> : <Award size={24} />}
        </div>

        <div className="discovery-content">
          <span className="discovery-kicker">
            {isVictory ? (
              <>
                <Sparkles size={12} /> SPACE ENTHUSIAST EXPEDITION COMPLETE · TITAN CONQUERED
              </>
            ) : (
              <>FIRST PLANETARY LANDING DISCOVERY</>
            )}
          </span>
          <h3 className="discovery-title">
            {isVictory
              ? `VICTORY ON ${planet.name.toUpperCase()}!`
              : `WELCOME TO ${planet.name.toUpperCase()}`}
          </h3>
          <p className="discovery-sub">
            {isVictory
              ? 'You mastered every world from Earth to Saturn’s hazy methane moon! Continue free-roam exploration, plant flags, or max out every Tier 4 upgrade.'
              : `${planet.subtitle} — ${planet.weatherLabel}`}
          </p>
          <div className="discovery-reward-pill mono">{rewardLabel}</div>
        </div>

        <button
          type="button"
          className="discovery-close-btn"
          onClick={onDismiss}
          aria-label="Dismiss Discovery Banner"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};
