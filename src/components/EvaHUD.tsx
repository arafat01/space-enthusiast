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
  onMineHold,
  onBoardShip,
  onPlantFlag,
  onBuildOutpost,
  onOpenHangar,
}) => {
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
          <span className="eva-planet-title">SURFACE EVA · {planet.name.toUpperCase()}</span>
          <span className="env-divider">·</span>
          <span className="mono eva-grav">{planet.gravityG.toFixed(2)}g</span>
          <span className="env-divider">·</span>
          <span className="eva-weather">{planet.weatherLabel}</span>
        </div>

        <div className="eva-resource-strip" aria-label="Collected Resources">
          {RESOURCE_KEYS.map((resKey) => {
            const meta = RESOURCE_META[resKey];
            return (
              <div key={resKey} className="res-chip">
                <span className="res-dot" style={{ background: meta.color }} />
                <span className="res-code mono">{meta.short}</span>
                <span className="res-count mono">{resources[resKey] ?? 0}</span>
              </div>
            );
          })}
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
              {eva.miningNodeId ? 'MINING ' : 'NEAR '}
              <strong>{RESOURCE_META[activeNode.resource].name.toUpperCase()}</strong>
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
          <span className="mining-hint">
            Hold <kbd>E</kbd> or press &amp; hold <strong>MINE</strong> button to extract
          </span>
        </div>
      )}

      {/* BOTTOM EVA CONSOLE */}
      <div className="eva-bottom-dock">
        {/* Left: Suit Telemetry */}
        <section className="eva-suit-panel">
          <div className="eva-stat-block">
            <div className="gauge-label-row">
              <span className="inst-micro">
                <Flame size={11} className="inline-icon" /> EVA JETPACK
              </span>
              <span className="mono gauge-num">{jetpackPct}%</span>
            </div>
            <div className="gauge-track">
              <div
                className={`gauge-fill fill-cyan ${jetpackPct < 20 ? 'is-low' : ''}`}
                style={{ width: `${jetpackPct}%` }}
              />
            </div>
            <span className="eva-micro-hint">Hold [SPACE] for thrust</span>
          </div>

          <div className="eva-counters-row">
            <div className="eva-counter-box">
              <span className="inst-micro">CRYSTALS LEFT</span>
              <span className="eva-counter-val mono">
                <Gem size={14} className="inline-icon-cyan" />
                {remainingCrystals}/{totalCrystals}
              </span>
            </div>
            <div className="eva-counter-box">
              <span className="inst-micro">LANDER DIST</span>
              <span
                className={`eva-counter-val mono ${
                  eva.nearShip ? 'text-mint' : ''
                }`}
              >
                {Math.round(eva.distanceToShip)} m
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
              <span>MINE CRYSTAL</span>
              <kbd>HOLD E</kbd>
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
              <span>{eva.flagPlanted ? 'FLAG PLANTED' : 'PLANT FLAG'}</span>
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
              <span>{outpostBuilt ? 'OUTPOST BUILT' : 'BUILD OUTPOST'}</span>
              {outpostBuilt ? (
                <span className="outpost-built-tag mono">{planet.outpostName}</span>
              ) : (
                <div className="outpost-cost-inline">
                  {outpostEntries.map(([rKey, amt]) => {
                    const hasEnough = (resources[rKey] ?? 0) >= amt;
                    return (
                      <span
                        key={rKey}
                        className={`cost-mini-chip mono ${hasEnough ? 'has-ok' : 'has-short'}`}
                      >
                        {amt} {RESOURCE_META[rKey].short}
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
              <span>BOARD ROCKET</span>
              <kbd>{eva.nearShip ? 'E' : 'WALK CLOSER'}</kbd>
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
                <span>OPEN HANGAR</span>
                <span className="outpost-built-tag">UPGRADES</span>
              </div>
            </button>
          )}
        </section>
      </div>
    </div>
  );
};
