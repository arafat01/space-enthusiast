import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  Flag,
  Flame,
  FolderOpen,
  Gem,
  Home,
  Paintbrush,
  Pickaxe,
  Rocket,
  SlidersHorizontal,
  Wrench,
  Zap,
} from 'lucide-react';
import { getOutfitById, type PilotProfile } from '../data/outfits';
import { PLANETS, RESOURCE_META } from '../data/planets';
import {
  ROBOT_CATALOG,
  ROBOT_TOYS,
  type DeployedRobotState,
  type RobotCallState,
} from '../data/robots';
import { STATIONS } from '../data/stations';
import { canAfford } from '../data/upgrades';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
import type {
  CrystalNode,
  EmoteId,
  EvaState,
  GameMode,
  HudPreferences,
  PlanetId,
  ResourceId,
  ResourceInventory,
  ShipPhysicsState,
  StationConstructionState,
  StationScreenMarker,
} from '../types/game';
import { StationWaypoints } from './StationWaypoints';

export interface EvaHUDProps {
  eva: EvaState;
  ship: ShipPhysicsState;
  crystals: CrystalNode[];
  resources: ResourceInventory;
  outposts: PlanetId[];
  stationMarkers?: StationScreenMarker[];
  pointerLocked?: boolean;
  pilot?: PilotProfile;
  hudPreferences?: HudPreferences;
  mode?: GameMode;
  activeConstruction?: StationConstructionState | null;
  robotsCount?: number;
  unreadRobotFacts?: number;
  hasPlanetRobot?: boolean;
  planetRobot?: DeployedRobotState | null;
  robotCall?: RobotCallState | null;
  onUpdateHudPreferences?: (patch: Partial<HudPreferences>) => void;
  onOpenPilotModal?: () => void;
  onOpenShipDesigner?: () => void;
  onOpenRobots?: () => void;
  onCallRobot?: () => void;
  onInteractToy?: () => void;
  onReturnToMenu?: () => void;
  onTriggerEmote?: (emote: EmoteId) => void;
  onToggleFastForward?: () => void;
  onOpenStations?: () => void;
  onOpenSaves?: () => void;
  onMineHold: (active: boolean) => void;
  onBoardShip: () => void;
  onPlantFlag: () => void;
  onBuildOutpost: () => void;
  onOpenHangar: () => void;
}

const RESOURCE_KEYS: ResourceId[] = ['he3', 'feIce', 'sul', 'ti', 'ch4'];

const EMOTE_ITEMS: { id: EmoteId; keyNum: string; emoji: string; labelKey: string }[] = [
  { id: 'peace', keyNum: '1', emoji: '✌️', labelKey: 'emote.peace' },
  { id: 'dance', keyNum: '2', emoji: '🕺', labelKey: 'emote.dance' },
  { id: 'wave', keyNum: '3', emoji: '👋', labelKey: 'emote.wave' },
  { id: 'moonwalk', keyNum: '4', emoji: '🌙', labelKey: 'emote.moonwalk' },
  { id: 'flex', keyNum: '5', emoji: '💪', labelKey: 'emote.flex' },
];

const DEFAULT_PREFS: HudPreferences = {
  showChecklist: false,
  showControls: true,
  showPlanetLabels: true,
  minimalHud: false,
};

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const EvaHUD: React.FC<EvaHUDProps> = ({
  eva,
  ship,
  crystals,
  resources,
  outposts,
  stationMarkers,
  pointerLocked = false,
  pilot,
  hudPreferences,
  mode = 'campaign',
  activeConstruction = null,
  robotsCount = 0,
  unreadRobotFacts = 0,
  hasPlanetRobot = false,
  planetRobot = null,
  robotCall = null,
  onUpdateHudPreferences,
  onOpenPilotModal,
  onOpenShipDesigner,
  onOpenRobots,
  onCallRobot,
  onInteractToy,
  onReturnToMenu,
  onTriggerEmote,
  onToggleFastForward,
  onOpenStations,
  onOpenSaves,
  onMineHold,
  onBoardShip,
  onPlantFlag,
  onBuildOutpost,
  onOpenHangar,
}) => {
  const { lang, t, planetName, planetWeather, planetOutpostName, resourceName, resourceShort } =
    useI18n();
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

  const planetId: PlanetId = eva.planetId ?? ship.landedPlanet ?? 'earth';
  const planet = PLANETS[planetId];
  const robotBp = ROBOT_CATALOG[planetId];

  const planetCrystals = crystals.filter((c) => c.planetId === planetId);
  const remainingCrystals = planetCrystals.filter((c) => !c.collected).length;
  const totalCrystals = planetCrystals.length;

  const activeNode =
    crystals.find((c) => c.id === eva.miningNodeId) ??
    crystals.find((c) => c.id === eva.nearbyNodeId) ??
    null;

  const outpostBuilt = planetId === 'earth' || outposts.includes(planetId);
  const isBuildingHere = activeConstruction?.planetId === planetId;
  const outpostEntries = Object.entries(planet.outpostCost) as [ResourceId, number][];
  const affordableOutpost =
    !outpostBuilt &&
    !isBuildingHere &&
    (mode === 'freeflight' || canAfford(resources, planet.outpostCost));
  const jetpackPct = Math.round(Math.max(0, Math.min(100, eva.jetpackFuel)));

  const builtCount = Math.max(1, outposts.length);

  const constructionBp = activeConstruction ? STATIONS[activeConstruction.planetId] : null;
  const constructionPct = activeConstruction
    ? Math.round(Math.max(0, Math.min(1, activeConstruction.progress)) * 100)
    : 0;
  const constructionRemS = activeConstruction
    ? Math.max(0, activeConstruction.durationS - activeConstruction.elapsedS) /
      (activeConstruction.fastForward ? 4 : 1)
    : 0;

  // Interactive nearby robot toy
  const nearbyToy = eva.nearbyToyId ? ROBOT_TOYS[eva.nearbyToyId] : null;

  // Active WALL-E speech bubble state on this planet
  const showBotSpeech = Boolean(robotCall?.active && robotCall.planetId === planetId);
  const botTraveling = Boolean(showBotSpeech && robotCall && !robotCall.arrived);

  let botStatusLine = '';
  if (planetRobot) {
    if (planetRobot.discoveredCount < 6) {
      botStatusLine = t('eva.botStatusFacts', { count: planetRobot.discoveredCount });
    } else if (planetRobot.buildingToyId) {
      const buildingToy = ROBOT_TOYS[planetRobot.buildingToyId];
      const remS = Math.max(0, buildingToy.buildDurationS - planetRobot.toyBuildElapsedS);
      botStatusLine = t('eva.botStatusBuilding', {
        toy: lang === 'ru' ? buildingToy.nameRu : buildingToy.nameEn,
        time: formatCountdown(remS),
      });
    } else if (planetRobot.builtToys.length >= 3) {
      botStatusLine = t('eva.botStatusAllReady');
    }
  }

  return (
    <div className="eva-hud-layer">
      {/* 3D Built/Building Space Station Waypoint Markers */}
      <StationWaypoints markers={stationMarkers} hidden={prefs.minimalHud} />

      {/* SLIM TOP EVA BAR */}
      <header className="eva-top-bar">
        <div className="eva-planet-pill" title={planetWeather(planetId)}>
          <span className="planet-swatch-dot" style={{ background: planet.accentColor }} />
          <span className="eva-planet-title">{planetName(planetId).toUpperCase()}</span>
          <span className="env-divider">·</span>
          <span className="mono eva-grav">{planet.gravityG.toFixed(2)}g</span>
        </div>

        <div className="eva-top-right">
          {!prefs.minimalHud && (
            <div className="eva-resource-strip" aria-label={t('hangar.collectedRes')}>
              {RESOURCE_KEYS.map((resKey) => {
                const meta = RESOURCE_META[resKey];
                return (
                  <div key={resKey} className="res-chip" title={resourceName(resKey)}>
                    <span className="res-dot" style={{ background: meta.color }} />
                    <span className="res-count mono">{resources[resKey] ?? 0}</span>
                  </div>
                );
              })}
            </div>
          )}

          {onOpenStations && (
            <button
              type="button"
              className="hud-bar-btn btn-stations-pill"
              onClick={onOpenStations}
              title={t('hud.stationsTip')}
            >
              <Building2 size={13} />
              <span className="mono">{builtCount}/6</span>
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
                      checked={prefs.showControls}
                      onChange={(e) => onUpdateHudPreferences({ showControls: e.target.checked })}
                    />
                    <span>{t('hud.optControls')}</span>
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

          <LanguageSwitcher compact />

          {onReturnToMenu && (
            <button
              type="button"
              className="hud-bar-btn icon-only"
              onClick={onReturnToMenu}
              title={t('tip.menu')}
              aria-label={t('tip.menu')}
            >
              <Home size={14} />
            </button>
          )}
        </div>
      </header>

      {/* CHARMING WALL-E SPEECH BUBBLE (UPPER-MIDDLE SKY) */}
      {showBotSpeech && robotCall && (
        <div
          className={`robot-speech-bubble ${robotCall.arrived ? 'is-arrived' : 'is-rolling'}`}
          role="status"
          aria-live="polite"
        >
          <span
            className="robot-speech-avatar"
            style={{
              background: `linear-gradient(135deg, ${robotBp.bodyColor} 55%, ${robotBp.accentColor} 55%)`,
            }}
          >
            🤖
          </span>
          <div className="robot-speech-content">
            {!robotCall.arrived ? (
              <p className="robot-speech-rolling">
                {t('eva.botRolling', {
                  code: robotBp.code,
                  name: lang === 'ru' ? robotBp.nameRu : robotBp.nameEn,
                })}
              </p>
            ) : (
              <>
                <span className="robot-speech-sender mono">
                  {robotBp.code} &ldquo;{lang === 'ru' ? robotBp.nameRu : robotBp.nameEn}&rdquo;
                </span>
                <p className="robot-speech-quote">
                  &ldquo;
                  {lang === 'ru'
                    ? robotCall.greetingRu || 'Привет, босс! Что тебе нужно?'
                    : robotCall.greetingEn || 'Hi boss! What do you need?'}
                  &rdquo;
                </p>
                {botStatusLine && (
                  <span className="robot-speech-status mono">{botStatusLine}</span>
                )}
              </>
            )}
          </div>
          {robotCall.arrived && onOpenRobots && (
            <button
              type="button"
              className="btn-speech-open-bot"
              onClick={onOpenRobots}
            >
              {t('eva.openBotMenu')}
            </button>
          )}
        </div>
      )}

      {/* LIVE STATION CONSTRUCTION PROGRESS CARD */}
      {activeConstruction && constructionBp && (
        <div className="construction-hud-card" role="status" aria-live="polite">
          <div className="construction-head">
            <span
              className="planet-swatch-dot"
              style={{ background: constructionBp.accentColor }}
            />
            <strong className="construction-title">
              {lang === 'ru' ? constructionBp.nameRu : constructionBp.nameEn}
            </strong>
            <span className="construction-timer mono">{formatCountdown(constructionRemS)}</span>
          </div>
          <div className="construction-bar-track">
            <div
              className="construction-bar-fill"
              style={{ width: `${constructionPct}%` }}
            />
          </div>
          <div className="construction-foot">
            <span className="construction-stage mono">
              {t(`build.stage${activeConstruction.stage}`)} · {constructionPct}%
            </span>
            {onToggleFastForward && (
              <button
                type="button"
                className={`btn-fast-forward ${
                  activeConstruction.fastForward ? 'is-active' : ''
                }`}
                onClick={onToggleFastForward}
              >
                <Zap size={12} />
                <span>{t('build.fastForward')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* CENTER MINING PROGRESS BANNER */}
      {activeNode && !activeNode.collected && (
        <div className="eva-mining-prompt" role="status">
          <div className="mining-prompt-header">
            <Gem size={15} style={{ color: RESOURCE_META[activeNode.resource].color }} />
            <span>
              <strong>{resourceName(activeNode.resource)}</strong> (+{activeNode.amount})
            </span>
            <span className="mono mining-pct">
              {Math.round(activeNode.harvestProgress * 100)}%
            </span>
          </div>
          <div className="mining-progress-track">
            <div
              className="mining-progress-fill"
              style={{
                width: `${Math.round(activeNode.harvestProgress * 100)}%`,
                background: RESOURCE_META[activeNode.resource].color,
              }}
            />
          </div>
        </div>
      )}

      {/* SUBTLE INTERACTIVE TOY KEY PROMPT WHEN NEAR A ROBOT TOY */}
      {nearbyToy && prefs.showControls && !prefs.minimalHud && (
        <button
          type="button"
          className="eva-toy-floating-prompt"
          style={{ borderColor: nearbyToy.accentColor }}
          onClick={() => onInteractToy?.()}
        >
          <span>{nearbyToy.icon}</span>
          <strong>{lang === 'ru' ? nearbyToy.actionLabelRu : nearbyToy.actionLabelEn}</strong>
          <kbd>T</kbd>
        </button>
      )}

      {/* TINY GTA/CS2 CENTER AIM DOT WHEN MOUSE-LOOK IS LOCKED */}
      {pointerLocked && <div className="eva-center-dot" aria-hidden="true" />}

      {/* FLOATING EMOTE REACTION PILL */}
      {eva.activeEmote && (
        <div className="emote-toast" key={eva.activeEmote} role="status">
          {t(`emote.toast.${eva.activeEmote}`)}
        </div>
      )}

      {/* COMPACT WHISPER-MINIMAL EMOTE BAR [1]–[5] */}
      {onTriggerEmote && !prefs.minimalHud && (
        <div className="emote-bar" role="toolbar" aria-label="Astronaut Emotes">
          {EMOTE_ITEMS.map((em) => (
            <button
              key={em.id}
              type="button"
              className={`emote-bar-btn ${eva.activeEmote === em.id ? 'is-active' : ''}`}
              onClick={() => onTriggerEmote(em.id)}
              title={`[${em.keyNum}] ${t(em.labelKey)}`}
            >
              <kbd>{em.keyNum}</kbd>
              <span>{em.emoji}</span>
            </button>
          ))}
        </div>
      )}

      {/* AUTO-HIDING EVA CONTROLS STRIP */}
      {prefs.showControls && !prefs.minimalHud && (
        <div
          className={`eva-controls-strip ${pointerLocked ? 'is-locked' : ''}`}
          aria-label="EVA Controls"
        >
          {pointerLocked ? (
            <>
              <span className="eva-ctrl-active-badge mono">{t('eva.ctrlMouseLookActive')}</span>
              <span><kbd>ESC</kbd> {t('eva.ctrlEscCursor')}</span>
              <span><kbd>WASD</kbd> {t('eva.ctrlMove')}</span>
              <span><kbd>Shift</kbd> {t('eva.ctrlSprint')}</span>
              <span><kbd>Space</kbd> {t('eva.ctrlJetpackShort')}</span>
            </>
          ) : (
            <>
              <span className="eva-ctrl-mouse-cue">{t('eva.ctrlClickLook')}</span>
              <span><kbd>WASD</kbd> {t('eva.ctrlWalk')}</span>
              <span><kbd>Shift</kbd> {t('eva.ctrlSprint')}</span>
              <span><kbd>Space</kbd> {t('eva.ctrlJumpJet')}</span>
              <span><kbd>E</kbd> {t('eva.ctrlMineBoard')}</span>
            </>
          )}
        </div>
      )}

      {/* MINIMALIST BOTTOM EVA CONSOLE */}
      {!prefs.minimalHud && (
        <div className="eva-bottom-dock">
          <section className="eva-suit-panel is-compact-suit">
            <div className="eva-stat-block">
              <div className="gauge-label-row">
                <span className="inst-micro">
                  <Flame size={10} className="inline-icon" /> {t('eva.ctrlJetpackShort').toUpperCase()}
                </span>
                <span className="mono gauge-num">{jetpackPct}%</span>
              </div>
              <div className="gauge-track">
                <div
                  className={`gauge-fill fill-cyan ${jetpackPct < 20 ? 'is-low' : ''}`}
                  style={{ width: `${jetpackPct}%` }}
                />
              </div>
            </div>

            <div className="eva-counters-row">
              <div className="eva-counter-box" title={t('eva.crystalsLeft')}>
                <span className="eva-counter-val mono">
                  <Gem size={13} className="inline-icon-cyan" />
                  {remainingCrystals}/{totalCrystals}
                </span>
              </div>
              <div className="eva-counter-box" title={t('eva.landerDist')}>
                <span className={`eva-counter-val mono ${eva.nearShip ? 'text-mint' : ''}`}>
                  <Rocket size={12} className="inline-icon" />
                  {Math.round(eva.distanceToShip)}
                  {t('unit.m')}
                </span>
              </div>
            </div>
          </section>

          {/* Compact Keycap Action Chips */}
          <section className="eva-action-bank is-compact-eva-bank" aria-label="Surface EVA Actions">
            {/* INTERACTIVE TOY ACTION CHIP [T] */}
            {nearbyToy && onInteractToy && (
              <button
                type="button"
                className="eva-chip-action is-toy"
                style={{ borderColor: nearbyToy.accentColor }}
                onClick={onInteractToy}
                title={lang === 'ru' ? nearbyToy.descRu : nearbyToy.descEn}
              >
                <span aria-hidden="true">{nearbyToy.icon}</span>
                <span>{lang === 'ru' ? nearbyToy.actionLabelRu : nearbyToy.actionLabelEn}</span>
                <kbd>T</kbd>
              </button>
            )}

            {/* CALL BOT [R] ACTION CHIP */}
            {hasPlanetRobot && onCallRobot && (
              <button
                type="button"
                className={`eva-chip-action is-bot ${showBotSpeech ? 'is-calling' : ''}`}
                disabled={botTraveling}
                onClick={onCallRobot}
                title={t('hud.robotsTip')}
              >
                <span aria-hidden="true">🤖</span>
                <span>{botTraveling ? t('eva.botOnTheWay') : t('eva.callBot')}</span>
                <kbd>R</kbd>
              </button>
            )}

            <button
              type="button"
              className={`eva-chip-action ${
                activeNode && !activeNode.collected ? 'eva-btn-mine-ready' : ''
              } ${eva.miningNodeId ? 'is-pressing' : ''}`}
              disabled={!activeNode || activeNode.collected}
              title={t('eva.miningHint')}
              onPointerDown={(e) => {
                if (!activeNode || activeNode.collected) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                onMineHold(true);
              }}
              onPointerUp={() => onMineHold(false)}
              onPointerCancel={() => onMineHold(false)}
              onLostPointerCapture={() => onMineHold(false)}
            >
              <Pickaxe size={14} />
              <span>{t('eva.mineShort')}</span>
              <kbd>E</kbd>
            </button>

            <button
              type="button"
              className={`eva-chip-action ${eva.flagPlanted ? 'eva-btn-done' : ''}`}
              onClick={onPlantFlag}
              disabled={eva.flagPlanted}
              title={t('eva.plantFlag')}
            >
              {eva.flagPlanted ? <Check size={14} /> : <Flag size={14} />}
              <span>{t('eva.flagShort')}</span>
              <kbd>F</kbd>
            </button>

            <button
              type="button"
              className={`eva-chip-action ${
                outpostBuilt
                  ? 'eva-btn-done'
                  : isBuildingHere
                  ? 'eva-btn-mine-ready'
                  : affordableOutpost
                  ? 'eva-btn-outpost-ready'
                  : ''
              }`}
              onClick={onBuildOutpost}
              disabled={outpostBuilt || isBuildingHere || !affordableOutpost}
              title={
                outpostBuilt
                  ? planetOutpostName(planetId)
                  : `${t('eva.buildOutpost')}: ${outpostEntries
                      .map(([r, a]) => `${a} ${resourceShort(r)}`)
                      .join(', ')}`
              }
            >
              {outpostBuilt ? <Check size={14} /> : <Building2 size={14} />}
              <span>
                {isBuildingHere
                  ? `${constructionPct}%`
                  : t('eva.outpostShort')}
              </span>
              {!outpostBuilt &&
                !isBuildingHere &&
                mode !== 'freeflight' &&
                outpostEntries.map(([rKey, amt]) => (
                  <span
                    key={rKey}
                    className={`cost-mini-chip mono ${
                      (resources[rKey] ?? 0) >= amt ? 'has-ok' : 'has-short'
                    }`}
                  >
                    {amt} {resourceShort(rKey)}
                  </span>
                ))}
              <kbd>O</kbd>
            </button>

            <button
              type="button"
              className={`eva-chip-action ${eva.nearShip ? 'eva-btn-board-ready' : ''}`}
              onClick={onBoardShip}
              disabled={!eva.nearShip}
              title={eva.nearShip ? t('eva.boardRocket') : t('eva.walkCloser')}
            >
              <Rocket size={14} />
              <span>{t('eva.boardShort')}</span>
              <kbd>E</kbd>
            </button>

            {outpostBuilt && (
              <button
                type="button"
                className="eva-chip-action eva-btn-hangar"
                onClick={onOpenHangar}
                title={t('eva.openHangar')}
              >
                <Wrench size={14} />
                <span>{t('eva.hangarShort')}</span>
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
