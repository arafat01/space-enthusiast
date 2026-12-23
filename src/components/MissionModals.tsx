import React from 'react';
import {
  AlertOctagon,
  Award,
  Compass,
  Flame,
  Gauge,
  GraduationCap,
  HelpCircle,
  Moon,
  Play,
  RotateCcw,
  Rocket,
  ShieldAlert,
  Sparkles,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { getOutfitById, getSizeById, type PilotProfile } from '../data/outfits';
import { PLANETS } from '../data/planets';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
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
  pilot?: PilotProfile;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onStartMission: () => void;
  onStartWalkthrough?: () => void;
  onPracticeLanding?: () => void;
  onOpenGuide: () => void;
  onOpenPilotModal?: () => void;
  onResetProgress?: () => void;
}

const DIFF_ORDER: DifficultyId[] = ['easy', 'normal', 'hard'];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  difficulty,
  progress,
  hasSavedExpedition,
  pilot,
  onSelectDifficulty,
  onStartMission,
  onStartWalkthrough,
  onPracticeLanding,
  onOpenGuide,
  onOpenPilotModal,
  onResetProgress,
}) => {
  const { lang, t, difficultyLabel, difficultySubtitle, planetOutpostName } = useI18n();
  const activePilot = pilot ?? progress.pilot;
  const activeOutfit = activePilot ? getOutfitById(activePilot.outfitId) : null;
  const activeSize = activePilot ? getSizeById(activePilot.sizeId) : null;

  const isReturning =
    hasSavedExpedition ??
    (progress.totalLandings > 0 ||
      progress.discoveredPlanets.length > 1 ||
      progress.outposts.length > 1);

  return (
    <div className="title-overlay-shell" role="dialog" aria-label="Space Enthusiast Mission Start">
      <div className="title-console-card">
        <div className="title-emblem-row">
          <span className="nasa-patch-pill mono">{t('title.kicker')}</span>
          <LanguageSwitcher />
        </div>

        {isReturning && (
          <div className="title-save-row">
            <span className="save-status-pill mono">
              {t('title.worldsStats', {
                worlds: progress.discoveredPlanets.length,
                outposts: progress.outposts.length,
              })}
            </span>
          </div>
        )}

        <h1 className="title-main-heading">{t('title.heading')}</h1>
        <p className="title-tagline">{t('title.tagline')}</p>

        {/* Compact Pilot Badge Row (Nickname + Outfit + Size + Customize) */}
        {activePilot && activeOutfit && activeSize && onOpenPilotModal && (
          <div className="title-pilot-row">
            <div className="title-pilot-info">
              <span
                className="title-pilot-swatch"
                style={{
                  background: `linear-gradient(135deg, ${activeOutfit.suitColor} 50%, ${activeOutfit.accentColor} 50%)`,
                }}
              >
                <span>{activeOutfit.icon}</span>
              </span>
              <div className="title-pilot-text">
                <strong>{activePilot.nickname.trim() || 'Star Hopper'}</strong>
                <span className="mono">
                  {lang === 'ru' ? activeOutfit.nameRu : activeOutfit.nameEn} ·{' '}
                  {lang === 'ru' ? activeSize.nameRu : activeSize.nameEn}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn-title-customize"
              onClick={onOpenPilotModal}
            >
              <Sparkles size={13} />
              <span>{t('title.customizePilot')}</span>
            </button>
          </div>
        )}

        {/* Difficulty Selector */}
        <div className="title-diff-section">
          <span className="title-section-kicker">{t('title.selectDiff')}</span>
          <div className="diff-card-list" role="radiogroup" aria-label={t('title.selectDiff')}>
            {DIFF_ORDER.map((id) => {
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
                    <strong>{difficultyLabel(id)}</strong>
                  </div>
                  <p>{difficultySubtitle(id)}</p>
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
              <span>{isReturning ? t('title.continueMission') : t('title.launchMission')}</span>
            </button>

            {(onStartWalkthrough || onPracticeLanding) && (
              <div className="title-secondary-actions">
                {onStartWalkthrough && (
                  <button
                    type="button"
                    className="btn-title-walkthrough"
                    onClick={onStartWalkthrough}
                  >
                    <GraduationCap size={16} />
                    <span>{t('title.walkthroughBtn')}</span>
                  </button>
                )}

                {onPracticeLanding && (
                  <button
                    type="button"
                    className="btn-practice-landing"
                    onClick={onPracticeLanding}
                    title={t('wt.practiceLandingTitle')}
                  >
                    <Moon size={16} />
                    <span>{t('title.practiceLanding')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {(onStartWalkthrough || onPracticeLanding) && (
            <p className="title-walkthrough-note">{t('title.walkthroughNote')}</p>
          )}

          <button
            type="button"
            className="btn-title-guide"
            onClick={onOpenGuide}
          >
            <HelpCircle size={17} />
            <span>{t('title.radarGuideBtn')}</span>
          </button>
        </div>

        {isReturning && onResetProgress && (
          <div className="title-footer-meta">
            <span className="mono">
              {t('title.activePad', {
                pad: planetOutpostName(progress.currentLaunchpad).toUpperCase(),
              })}
            </span>
            <button
              type="button"
              className="btn-reset-link"
              onClick={onResetProgress}
            >
              {t('title.resetSave')}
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
  const { t, lang, planetOutpostName, translateFailure } = useI18n();
  if (!report) return null;

  const localizedReport = translateFailure(report);

  // Translate matching English outpost name when in Russian
  let localizedPad = launchpadName;
  if (lang === 'ru') {
    for (const id of Object.keys(PLANETS) as PlanetId[]) {
      if (PLANETS[id].outpostName.toLowerCase() === launchpadName.toLowerCase()) {
        localizedPad = planetOutpostName(id);
        break;
      }
    }
  }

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
            <span className="modal-kicker kicker-danger">{t('fail.kicker')}</span>
            <h2 id="failure-modal-title" className="modal-title title-danger">
              <AlertOctagon size={22} />
              {localizedReport.title}
            </h2>
          </div>
        </div>

        <div className="modal-body failure-body">
          <p className="failure-detail-text">{localizedReport.detail}</p>

          {/* Post-Mortem Telemetry Strip */}
          {(localizedReport.impactSpeed !== undefined ||
            localizedReport.tiltDeg !== undefined ||
            localizedReport.temperature !== undefined) && (
            <div className="failure-telemetry-grid">
              {localizedReport.impactSpeed !== undefined && (
                <div className="fail-stat-card">
                  <Gauge size={16} className="fail-stat-icon" />
                  <span className="fail-stat-label">{t('fail.impactSpeed')}</span>
                  <span className="fail-stat-val mono">
                    {localizedReport.impactSpeed.toFixed(1)} {t('unit.ms')}
                  </span>
                </div>
              )}
              {localizedReport.tiltDeg !== undefined && (
                <div className="fail-stat-card">
                  <Compass size={16} className="fail-stat-icon" />
                  <span className="fail-stat-label">{t('fail.landingTilt')}</span>
                  <span className="fail-stat-val mono">
                    {Math.round(localizedReport.tiltDeg)}°
                  </span>
                </div>
              )}
              {localizedReport.temperature !== undefined && (
                <div className="fail-stat-card">
                  <Flame size={16} className="fail-stat-icon" />
                  <span className="fail-stat-label">{t('fail.peakTemp')}</span>
                  <span className="fail-stat-val mono">
                    {Math.round(localizedReport.temperature)} K
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Actionable Pilot Tip */}
          <div className="failure-tip-box">
            <ShieldAlert size={18} className="tip-icon" />
            <div>
              <span className="tip-kicker">{t('fail.tipKicker')}</span>
              <p>{localizedReport.tip}</p>
            </div>
          </div>

          <p className="failure-reassurance">{t('fail.reassurance')}</p>
        </div>

        <div className="modal-footer failure-footer">
          {localizedReport.canRetryCheckpoint && (
            <button
              type="button"
              className="btn-retry-checkpoint"
              onClick={onRetryCheckpoint}
            >
              <RotateCcw size={16} />
              <span>{t('fail.retryCheckpoint')}</span>
            </button>
          )}
          <button
            type="button"
            className="btn-primary-orange"
            onClick={onRelaunchOutpost}
          >
            <Rocket size={16} />
            <span>{t('fail.relaunchOutpost', { pad: localizedPad.toUpperCase() })}</span>
          </button>
          <button
            type="button"
            className="btn-secondary-slate"
            onClick={onOpenHangar}
          >
            <Wrench size={15} />
            <span>{t('fail.hangar')}</span>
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
  const { t, lang, planetName, planetSubtitle, planetWeather, resourceName } = useI18n();
  if (!planetId) return null;

  const planet = PLANETS[planetId];
  const localizedPlanetName = planetName(planetId).toUpperCase();

  const rewardLabel =
    lang === 'ru'
      ? planet.resource
        ? t('disc.defaultBonus', { res: resourceName(planet.resource) })
        : t('disc.genericBonus')
      : bonusText ??
        (planet.resource
          ? t('disc.defaultBonus', { res: resourceName(planet.resource) })
          : t('disc.genericBonus'));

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
                <Sparkles size={12} /> {t('disc.victoryKicker')}
              </>
            ) : (
              <>{t('disc.firstKicker')}</>
            )}
          </span>
          <h3 className="discovery-title">
            {isVictory
              ? t('disc.victoryTitle', { planet: localizedPlanetName })
              : t('disc.welcomeTitle', { planet: localizedPlanetName })}
          </h3>
          <p className="discovery-sub">
            {isVictory
              ? t('disc.victorySub')
              : `${planetSubtitle(planetId)} — ${planetWeather(planetId)}`}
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
