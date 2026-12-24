import React from 'react';
import {
  AlertOctagon,
  Award,
  Bot,
  Building2,
  Compass,
  Flame,
  FolderOpen,
  Gauge,
  GraduationCap,
  HelpCircle,
  Moon,
  Paintbrush,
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
import type { RocketDesign } from '../data/rocketDesign';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
import type {
  DifficultyId,
  FailureReport,
  GameMode,
  GameSaveSlot,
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
  rocketDesign?: RocketDesign;
  robotsCount?: number;
  unreadRobotFacts?: number;
  mode?: GameMode;
  saveSlots?: GameSaveSlot[];
  activeSlotId?: string | null;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onStartMission: () => void;
  onResumeGame?: () => void;
  onStartNewCampaign?: () => void;
  onStartFreeFlight?: () => void;
  onStartWalkthrough?: () => void;
  onPracticeLanding?: () => void;
  onOpenGuide: () => void;
  onOpenPilotModal?: () => void;
  onOpenShipDesigner?: () => void;
  onOpenRobots?: () => void;
  onOpenStations?: () => void;
  onOpenSaves?: () => void;
  onResetProgress?: () => void;
}

const DIFF_ORDER: DifficultyId[] = ['easy', 'normal', 'hard'];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  difficulty,
  progress,
  hasSavedExpedition,
  pilot,
  rocketDesign,
  robotsCount = 0,
  unreadRobotFacts = 0,
  saveSlots = [],
  activeSlotId,
  onSelectDifficulty,
  onStartMission,
  onResumeGame,
  onStartNewCampaign,
  onStartFreeFlight,
  onStartWalkthrough,
  onPracticeLanding,
  onOpenGuide,
  onOpenPilotModal,
  onOpenShipDesigner,
  onOpenRobots,
  onOpenStations,
  onOpenSaves,
  onResetProgress,
}) => {
  const { lang, t, difficultySubtitle, planetName, planetOutpostName } = useI18n();
  const activePilot = pilot ?? progress.pilot;
  const activeOutfit = activePilot ? getOutfitById(activePilot.outfitId) : null;
  const activeSize = activePilot ? getSizeById(activePilot.sizeId) : null;

  const latestSlot =
    saveSlots.find((s) => s.id === activeSlotId) ??
    [...saveSlots].sort((a, b) => b.updatedAt - a.updatedAt)[0] ??
    null;

  const hasResumableSave =
    latestSlot !== null ||
    Boolean(
      hasSavedExpedition ??
        (progress.totalLandings > 0 ||
          progress.discoveredPlanets.length > 1 ||
          progress.outposts.length > 1)
    );

  const builtStationsCount = Math.max(1, progress.outposts.length);

  const resumeBadgeText = latestSlot
    ? `${latestSlot.mode === 'freeflight' ? t('mode.freeflight') : t('mode.campaign')} · ${
        latestSlot.lastEva?.active && latestSlot.lastEva.planetId
          ? planetName(latestSlot.lastEva.planetId)
          : latestSlot.lastShip?.landedPlanet
          ? planetName(latestSlot.lastShip.landedPlanet)
          : latestSlot.lastShip?.dominantPlanet
          ? planetName(latestSlot.lastShip.dominantPlanet)
          : planetName(latestSlot.progress.currentLaunchpad)
      } · ${latestSlot.progress.outposts.length}/6`
    : `${builtStationsCount}/6 · ${planetOutpostName(progress.currentLaunchpad)}`;

  return (
    <div className="title-overlay-shell" role="dialog" aria-label="Space Enthusiast Mission Start">
      <div className="title-console-card is-v2-title">
        <div className="title-emblem-row">
          <span className="nasa-patch-pill mono">{t('title.kicker')}</span>
          <LanguageSwitcher compact />
        </div>

        <div className="title-hero-block">
          <h1 className="title-main-heading">{t('title.heading')}</h1>
          <p className="title-tagline">{t('title.tagline')}</p>
        </div>

        {/* Compact Pilot Badge Row */}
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

        {/* Prominent Resume Last Mission CTA if a saved run exists */}
        {hasResumableSave && (
          <button
            type="button"
            className="btn-launch-expedition btn-resume-primary"
            onClick={onResumeGame ?? onStartMission}
          >
            <Play size={17} />
            <div className="btn-resume-text">
              <span>{t('title.resumeLast')}</span>
              <small className="mono">{resumeBadgeText}</small>
            </div>
          </button>
        )}

        {/* 2-Card Scenario Picker ("Start New Game") */}
        <div className="title-scenario-section">
          <span className="title-section-kicker">{t('title.startNew')}</span>
          <div className="title-scenario-grid">
            <button
              type="button"
              className="scenario-card is-campaign"
              onClick={onStartNewCampaign ?? onStartMission}
            >
              <div className="scenario-card-head">
                <Rocket size={15} className="scenario-icon-cyan" />
                <strong>{t('title.campaignTitle')}</strong>
              </div>
              <p>{t('title.campaignDesc')}</p>
            </button>

            <button
              type="button"
              className="scenario-card is-freeflight"
              onClick={onStartFreeFlight ?? onStartMission}
            >
              <div className="scenario-card-head">
                <Sparkles size={15} className="scenario-icon-gold" />
                <strong>{t('title.freeflightTitle')}</strong>
              </div>
              <p>{t('title.freeflightDesc')}</p>
            </button>
          </div>
        </div>

        {/* Compact Difficulty Pills (1 Slim Row) */}
        <div className="title-diff-row">
          <span className="title-section-kicker">{t('title.selectDiff')}</span>
          <div className="diff-pill-group" role="radiogroup" aria-label={t('title.selectDiff')}>
            {DIFF_ORDER.map((id) => {
              const selected = difficulty === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={difficultySubtitle(id)}
                  className={`diff-pill-btn diff-${id} ${selected ? 'is-selected' : ''}`}
                  onClick={() => onSelectDifficulty(id)}
                >
                  {t(`diff.${id}Short`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Slim Utility Action Row */}
        <div className="title-utility-grid is-6-grid">
          {onOpenStations && (
            <button
              type="button"
              className="title-util-btn is-cyan"
              onClick={onOpenStations}
            >
              <Building2 size={13} />
              <span>{t('title.stationsBtn', { built: builtStationsCount })}</span>
            </button>
          )}
          {onOpenRobots && (
            <button
              type="button"
              className={`title-util-btn is-cyan ${unreadRobotFacts > 0 ? 'has-unread-pulse' : ''}`}
              onClick={onOpenRobots}
              title={t('hud.robotsTip')}
            >
              <Bot size={13} />
              <span>{t('title.robotsBtn', { deployed: robotsCount })}</span>
              {unreadRobotFacts > 0 && <span className="unread-dot-pip" />}
            </button>
          )}
          {onOpenShipDesigner && (
            <button
              type="button"
              className="title-util-btn is-orange"
              onClick={onOpenShipDesigner}
              title={rocketDesign ? `${rocketDesign.name} — ${t('hud.shipTip')}` : t('hud.shipTip')}
            >
              <Paintbrush size={13} />
              <span>{t('title.shipBtn')}</span>
            </button>
          )}
          {onOpenSaves && (
            <button
              type="button"
              className="title-util-btn"
              onClick={onOpenSaves}
            >
              <FolderOpen size={13} />
              <span>{t('title.savesBtn', { count: saveSlots.length })}</span>
            </button>
          )}
          {onPracticeLanding && (
            <button
              type="button"
              className="title-util-btn is-mint"
              onClick={onPracticeLanding}
              title={t('wt.practiceLandingTitle')}
            >
              <Moon size={13} />
              <span>{t('title.practiceLanding')}</span>
            </button>
          )}
          {onStartWalkthrough && (
            <button
              type="button"
              className="title-util-btn"
              onClick={onStartWalkthrough}
            >
              <GraduationCap size={13} />
              <span>{t('title.walkthroughBtn')}</span>
            </button>
          )}
        </div>

        <div className="title-footer-meta">
          <button
            type="button"
            className="btn-reset-link is-guide-link"
            onClick={onOpenGuide}
          >
            <HelpCircle size={12} />
            <span>{t('title.radarGuideBtn')}</span>
          </button>
          {hasResumableSave && onResetProgress && (
            <button
              type="button"
              className="btn-reset-link"
              onClick={onResetProgress}
            >
              {t('title.resetSave')}
            </button>
          )}
        </div>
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
