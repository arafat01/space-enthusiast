import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Flag,
  Flame,
  Gem,
  Home,
  Pickaxe,
  Rocket,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react';
import { getOutfitById, type PilotProfile } from '../data/outfits';
import { PLANETS, RESOURCE_META } from '../data/planets';
import { canAfford } from '../data/upgrades';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
import type {
  CrystalNode,
  EvaState,
  HudPreferences,
  PlanetId,
  ResourceId,
  ResourceInventory,
  ShipPhysicsState,
} from '../types/game';

export interface EvaHUDProps {
  eva: EvaState;
  ship: ShipPhysicsState;
  crystals: CrystalNode[];
  resources: ResourceInventory;
  outposts: PlanetId[];
  pointerLocked?: boolean;
  pilot?: PilotProfile;
  hudPreferences?: HudPreferences;
  onUpdateHudPreferences?: (patch: Partial<HudPreferences>) => void;
  onOpenPilotModal?: () => void;
  onReturnToMenu?: () => void;
  onMineHold: (active: boolean) => void;
  onBoardShip: () => void;
  onPlantFlag: () => void;
  onBuildOutpost: () => void;
  onOpenHangar: () => void;
}

const RESOURCE_KEYS: ResourceId[] = ['he3', 'feIce', 'sul', 'ti', 'ch4'];

const DEFAULT_PREFS: HudPreferences = {
  showChecklist: false,
  showControls: true,
  showPlanetLabels: true,
  minimalHud: false,
};

export const EvaHUD: React.FC<EvaHUDProps> = ({
  eva,
  ship,
  crystals,
  resources,
  outposts,
  pointerLocked = false,
  pilot,
  hudPreferences,
  onUpdateHudPreferences,
  onOpenPilotModal,
  onReturnToMenu,
  onMineHold,
  onBoardShip,
  onPlantFlag,
  onBuildOutpost,
  onOpenHangar,
}) => {
  const { t, planetName, planetWeather, planetOutpostName, resourceName, resourceShort } = useI18n();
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

  const planetCrystals = crystals.filter((c) => c.planetId === planetId);
  const remainingCrystals = planetCrystals.filter((c) => !c.collected).length;
  const totalCrystals = planetCrystals.length;

  const activeNode =
    crystals.find((c) => c.id === eva.miningNodeId) ??
    crystals.find((c) => c.id === eva.nearbyNodeId) ??
    null;

  const outpostBuilt = planetId === 'earth' || outposts.includes(planetId);
  const outpostEntries = Object.entries(planet.outpostCost) as [ResourceId, number][];
  const affordableOutpost = !outpostBuilt && canAfford(resources, planet.outpostCost);
  const jetpackPct = Math.round(Math.max(0, Math.min(100, eva.jetpackFuel)));

  return (
    <div className="eva-hud-layer">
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

      {/* TINY GTA/CS2 CENTER AIM DOT WHEN MOUSE-LOOK IS LOCKED */}
      {pointerLocked && <div className="eva-center-dot" aria-hidden="true" />}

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
                  : affordableOutpost
                  ? 'eva-btn-outpost-ready'
                  : ''
              }`}
              onClick={onBuildOutpost}
              disabled={outpostBuilt || !affordableOutpost}
              title={
                outpostBuilt
                  ? planetOutpostName(planetId)
                  : `${t('eva.buildOutpost')}: ${outpostEntries
                      .map(([r, a]) => `${a} ${resourceShort(r)}`)
                      .join(', ')}`
              }
            >
              {outpostBuilt ? <Check size={14} /> : <Building2 size={14} />}
              <span>{t('eva.outpostShort')}</span>
              {!outpostBuilt &&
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
