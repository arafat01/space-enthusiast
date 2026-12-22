import React from 'react';
import {
  Building2,
  Check,
  Flag,
  Flame,
  Gem,
  Pickaxe,
  Rocket,
  Wrench,
} from 'lucide-react';
import { PLANETS, RESOURCE_META } from '../data/planets';
import { canAfford } from '../data/upgrades';
import { LanguageSwitcher, useI18n } from '../i18n/i18n';
import type {
  CrystalNode,
  EvaState,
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
  onMineHold: (active: boolean) => void;
  onBoardShip: () => void;
  onPlantFlag: () => void;
  onBuildOutpost: () => void;
  onOpenHangar: () => void;
}

const RESOURCE_KEYS: ResourceId[] = ['he3', 'feIce', 'sul', 'ti', 'ch4'];

export const EvaHUD: React.FC<EvaHUDProps> = ({
  eva,
  ship,
  crystals,
  resources,
  outposts,
  pointerLocked = false,
  onMineHold,
  onBoardShip,
  onPlantFlag,
  onBuildOutpost,
  onOpenHangar,
}) => {
  const { t, planetName, planetWeather, planetOutpostName, resourceName, resourceShort } = useI18n();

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
      {/* TOP EVA STATUS BAR */}
      <header className="eva-top-bar">
        <div className="eva-planet-pill">
          <span
            className="planet-swatch-dot"
            style={{ background: planet.accentColor }}
          />
          <span className="eva-planet-title">
            {t('eva.surfaceTitle', { planet: planetName(planetId).toUpperCase() })}
          </span>
          <span className="env-divider">·</span>
          <span className="mono eva-grav">{planet.gravityG.toFixed(2)}g</span>
          <span className="env-divider">·</span>
          <span className="eva-weather">{planetWeather(planetId)}</span>
        </div>

        <div className="eva-top-right">
          <div className="eva-resource-strip" aria-label={t('hangar.collectedRes')}>
            {RESOURCE_KEYS.map((resKey) => {
              const meta = RESOURCE_META[resKey];
              return (
                <div key={resKey} className="res-chip" title={resourceName(resKey)}>
                  <span className="res-dot" style={{ background: meta.color }} />
                  <span className="res-code mono">{resourceShort(resKey)}</span>
                  <span className="res-count mono">{resources[resKey] ?? 0}</span>
                </div>
              );
            })}
          </div>
          <LanguageSwitcher compact />
        </div>
      </header>

      {/* CENTER MINING PROGRESS BANNER (when near or harvesting a crystal) */}
      {activeNode && !activeNode.collected && (
        <div className="eva-mining-prompt" role="status">
          <div className="mining-prompt-header">
            <Gem
              size={16}
              style={{ color: RESOURCE_META[activeNode.resource].color }}
            />
            <span>
              {eva.miningNodeId ? t('eva.mining') : t('eva.near')}
              <strong>{resourceName(activeNode.resource).toUpperCase()}</strong>
              {' '}(+{activeNode.amount})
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
          <span className="mining-hint">{t('eva.miningHint')}</span>
        </div>
      )}

      {/* TINY GTA/CS2 CENTER AIM DOT WHEN MOUSE-LOOK IS LOCKED */}
      {pointerLocked && <div className="eva-center-dot" aria-hidden="true" />}

      {/* BOTTOM-CENTER EVA CONTROLS STRIP */}
      <div
        className={`eva-controls-strip ${pointerLocked ? 'is-locked' : ''}`}
        aria-label="EVA Controls"
      >
        {pointerLocked ? (
          <>
            <span className="eva-ctrl-active-badge mono">{t('eva.ctrlMouseLookActive')}</span>
            <span><kbd>ESC</kbd> {t('eva.ctrlEscCursor')}</span>
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {t('eva.ctrlMove')}</span>
            <span><kbd>Shift</kbd> {t('eva.ctrlSprint')}</span>
            <span><kbd>Space</kbd> {t('eva.ctrlJetpackShort')}</span>
          </>
        ) : (
          <>
            <span className="eva-ctrl-mouse-cue">{t('eva.ctrlClickLook')}</span>
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {t('eva.ctrlWalk')}</span>
            <span><kbd>Shift</kbd> {t('eva.ctrlSprint')}</span>
            <span><kbd>Space</kbd> {t('eva.ctrlJumpJet')}</span>
            <span><kbd>E</kbd> {t('eva.ctrlMineBoard')}</span>
          </>
        )}
      </div>

      {/* BOTTOM EVA CONSOLE */}
      <div className="eva-bottom-dock">
        {/* Left: Suit Telemetry */}
        <section className="eva-suit-panel">
          <div className="eva-stat-block">
            <div className="gauge-label-row">
              <span className="inst-micro">
                <Flame size={11} className="inline-icon" /> {t('eva.jetpack')}
              </span>
              <span className="mono gauge-num">{jetpackPct}%</span>
            </div>
            <div className="gauge-track">
              <div
                className={`gauge-fill fill-cyan ${jetpackPct < 20 ? 'is-low' : ''}`}
                style={{ width: `${jetpackPct}%` }}
              />
            </div>
            <span className="eva-micro-hint">{t('eva.jetpackHint')}</span>
          </div>

          <div className="eva-counters-row">
            <div className="eva-counter-box">
              <span className="inst-micro">{t('eva.crystalsLeft')}</span>
              <span className="eva-counter-val mono">
                <Gem size={14} className="inline-icon-cyan" />
                {remainingCrystals}/{totalCrystals}
              </span>
            </div>
            <div className="eva-counter-box">
              <span className="inst-micro">{t('eva.landerDist')}</span>
              <span
                className={`eva-counter-val mono ${
                  eva.nearShip ? 'text-mint' : ''
                }`}
              >
                {Math.round(eva.distanceToShip)} {t('unit.m')}
              </span>
            </div>
          </div>
        </section>

        {/* Right: Tactile EVA Action Buttons */}
        <section className="eva-action-bank" aria-label="Surface EVA Actions">
          <button
            type="button"
            className={`eva-action-btn ${
              activeNode && !activeNode.collected ? 'eva-btn-mine-ready' : ''
            } ${eva.miningNodeId ? 'is-pressing' : ''}`}
            disabled={!activeNode || activeNode.collected}
            onPointerDown={(e) => {
              if (!activeNode || activeNode.collected) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              onMineHold(true);
            }}
            onPointerUp={() => onMineHold(false)}
            onPointerCancel={() => onMineHold(false)}
            onLostPointerCapture={() => onMineHold(false)}
          >
            <Pickaxe size={16} />
            <div className="eva-btn-text">
              <span>{t('eva.mineCrystal')}</span>
              <kbd>{t('eva.holdE')}</kbd>
            </div>
          </button>

          <button
            type="button"
            className={`eva-action-btn ${eva.flagPlanted ? 'eva-btn-done' : ''}`}
            onClick={onPlantFlag}
            disabled={eva.flagPlanted}
          >
            {eva.flagPlanted ? <Check size={16} /> : <Flag size={16} />}
            <div className="eva-btn-text">
              <span>{eva.flagPlanted ? t('eva.flagPlanted') : t('eva.plantFlag')}</span>
              <kbd>F</kbd>
            </div>
          </button>

          <button
            type="button"
            className={`eva-action-btn eva-outpost-btn ${
              outpostBuilt
                ? 'eva-btn-done'
                : affordableOutpost
                ? 'eva-btn-outpost-ready'
                : ''
            }`}
            onClick={onBuildOutpost}
            disabled={outpostBuilt || !affordableOutpost}
          >
            {outpostBuilt ? <Check size={16} /> : <Building2 size={16} />}
            <div className="eva-btn-text">
              <span>{outpostBuilt ? t('eva.outpostBuilt') : t('eva.buildOutpost')}</span>
              {outpostBuilt ? (
                <span className="outpost-built-tag mono">{planetOutpostName(planetId)}</span>
              ) : (
                <div className="outpost-cost-inline">
                  {outpostEntries.map(([rKey, amt]) => {
                    const hasEnough = (resources[rKey] ?? 0) >= amt;
                    return (
                      <span
                        key={rKey}
                        className={`cost-mini-chip mono ${hasEnough ? 'has-ok' : 'has-short'}`}
                      >
                        {amt} {resourceShort(rKey)}
                      </span>
                    );
                  })}
                  <kbd>O</kbd>
                </div>
              )}
            </div>
          </button>

          <button
            type="button"
            className={`eva-action-btn ${eva.nearShip ? 'eva-btn-board-ready' : ''}`}
            onClick={onBoardShip}
            disabled={!eva.nearShip}
          >
            <Rocket size={16} />
            <div className="eva-btn-text">
              <span>{t('eva.boardRocket')}</span>
              <kbd>{eva.nearShip ? 'E' : t('eva.walkCloser')}</kbd>
            </div>
          </button>

          {outpostBuilt && (
            <button
              type="button"
              className="eva-action-btn eva-btn-hangar"
              onClick={onOpenHangar}
            >
              <Wrench size={16} />
              <div className="eva-btn-text">
                <span>{t('eva.openHangar')}</span>
                <span className="outpost-built-tag">{t('eva.upgrades')}</span>
              </div>
            </button>
          )}
        </section>
      </div>
    </div>
  );
};
