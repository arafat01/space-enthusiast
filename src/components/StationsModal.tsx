import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Compass,
  Lock,
  RefreshCw,
  Rocket,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { RESOURCE_META } from '../data/planets';
import { computeStationPerks, STATION_LIST, STATIONS } from '../data/stations';
import { canAfford } from '../data/upgrades';
import { useI18n } from '../i18n/i18n';
import { PreviewStage } from '../scene/PreviewStage';
import type {
  GameMode,
  PlanetId,
  ResourceId,
  ResourceInventory,
  StationConstructionState,
} from '../types/game';

export interface StationsModalProps {
  open: boolean;
  outposts: PlanetId[];
  discoveredPlanets: PlanetId[];
  resources: ResourceInventory;
  mode: GameMode;
  activeConstruction: StationConstructionState | null;
  onSelectTarget?: (planetId: PlanetId) => void;
  onLaunchFromOutpost?: (planetId: PlanetId) => void;
  onClose: () => void;
}

export const StationsModal: React.FC<StationsModalProps> = ({
  open,
  outposts,
  resources,
  mode,
  activeConstruction,
  onSelectTarget,
  onLaunchFromOutpost,
  onClose,
}) => {
  const { lang, t, planetName, resourceShort } = useI18n();
  const [selectedId, setSelectedId] = useState<PlanetId>(() =>
    activeConstruction?.planetId ?? 'moon'
  );
  const [autoRotate, setAutoRotate] = useState(true);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<PreviewStage | null>(null);

  const builtSet = useMemo(() => {
    const s = new Set<PlanetId>(outposts);
    s.add('earth');
    return s;
  }, [outposts]);

  const builtCount = builtSet.size;
  const perks = useMemo(() => computeStationPerks(Array.from(builtSet)), [builtSet]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Mount and cleanly dispose 3D PreviewStage when modal opens/closes
  useEffect(() => {
    if (!open) return;
    const container = previewContainerRef.current;
    if (!container) return;

    let stage: PreviewStage | null = null;
    try {
      stage = new PreviewStage(container, 'station');
      stage.setStation(selectedId);
      stage.setAutoRotate(autoRotate);
      stageRef.current = stage;
    } catch {
      stageRef.current = null;
    }

    const onResize = () => stageRef.current?.resize();
    window.addEventListener('resize', onResize);
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => stageRef.current?.resize())
        : null;
    if (ro) ro.observe(container);

    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      stage?.dispose();
      stageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !stageRef.current) return;
    stageRef.current.setStation(selectedId);
  }, [open, selectedId]);

  useEffect(() => {
    if (!open || !stageRef.current) return;
    stageRef.current.setAutoRotate(autoRotate);
  }, [open, autoRotate]);

  if (!open) return null;

  const selectedBp = STATIONS[selectedId];
  const isSelectedBuilt = builtSet.has(selectedId);
  const isSelectedBuilding = activeConstruction?.planetId === selectedId;
  const costEntries = Object.entries(selectedBp.cost) as [ResourceId, number][];

  const perkPills: string[] = [];
  if (perks.fuelMult > 1.001) {
    perkPills.push(t('stations.perkFuel', { pct: Math.round((perks.fuelMult - 1) * 100) }));
  }
  if (perks.thrustMult > 1.001) {
    perkPills.push(t('stations.perkThrust', { pct: Math.round((perks.thrustMult - 1) * 100) }));
  }
  if (perks.miningYieldMult > 1.001) {
    perkPills.push(t('stations.perkMining', { pct: Math.round((perks.miningYieldMult - 1) * 100) }));
  }
  if (perks.heatLimitBonusK > 0) {
    perkPills.push(t('stations.perkHeat', { k: Math.round(perks.heatLimitBonusK) }));
  }
  if (perks.jetpackMult > 1.001) {
    perkPills.push(t('stations.perkJetpack', { pct: Math.round((perks.jetpackMult - 1) * 100) }));
  }
  if (perks.radarRangeMult > 1.001) {
    perkPills.push(t('stations.perkRadar', { pct: Math.round((perks.radarRangeMult - 1) * 100) }));
  }
  if (perks.warpUnlocked) {
    perkPills.push(t('stations.perkWarp'));
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stations-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal stations-modal">
        {/* Header + Progress + Active Perks */}
        <div className="modal-header stations-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('stations.kicker')}</span>
            <h2 id="stations-modal-title" className="modal-title">
              <Building2 size={19} className="title-icon-cyan" />
              {t('stations.title', { built: builtCount })}
            </h2>
          </div>

          <div className="stations-progress-wrap">
            <div className="stations-progress-track">
              <div
                className="stations-progress-fill"
                style={{ width: `${Math.round((builtCount / 6) * 100)}%` }}
              />
            </div>
            <span className="mono stations-progress-num">{builtCount}/6</span>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Space Stations"
          >
            <X size={18} />
          </button>
        </div>

        {/* Active Combined Perks Strip */}
        <div className="stations-perks-bar">
          <span className="stations-perks-label mono">{t('stations.activePerks')}</span>
          <div className="stations-perks-chips">
            {perkPills.map((pill) => (
              <span key={pill} className="station-perk-pill mono">
                <Sparkles size={11} />
                {pill}
              </span>
            ))}
          </div>
        </div>

        {/* 2-Column Split Body */}
        <div className="stations-split-body">
          {/* LEFT COLUMN: 6 Station Cards */}
          <div className="stations-list-col">
            {STATION_LIST.map((bp) => {
              const isBuilt = builtSet.has(bp.planetId);
              const isBuilding = activeConstruction?.planetId === bp.planetId;
              const isReady =
                !isBuilt &&
                !isBuilding &&
                (mode === 'freeflight' || canAfford(resources, bp.cost));
              const isSelected = bp.planetId === selectedId;

              let statusText = t('stations.statusLocked');
              let statusClass = 'st-locked';
              if (isBuilt) {
                statusText = t('stations.statusBuilt');
                statusClass = 'st-built';
              } else if (isBuilding && activeConstruction) {
                statusText = t('stations.statusBuilding', {
                  pct: Math.round(activeConstruction.progress * 100),
                });
                statusClass = 'st-building';
              } else if (isReady) {
                statusText = t('stations.statusReady');
                statusClass = 'st-ready';
              }

              return (
                <button
                  key={bp.planetId}
                  type="button"
                  className={`station-card-item ${isSelected ? 'is-selected' : ''} ${statusClass}`}
                  onClick={() => setSelectedId(bp.planetId)}
                >
                  <div className="station-card-top">
                    <span
                      className="planet-swatch-dot"
                      style={{ background: bp.accentColor }}
                    />
                    <div className="station-card-titles">
                      <strong>{lang === 'ru' ? bp.nameRu : bp.nameEn}</strong>
                      <span className="station-card-planet">
                        {planetName(bp.planetId)} ·{' '}
                        <span className="station-stars" aria-label={`Difficulty ${bp.difficultyStars}`}>
                          {Array.from({ length: bp.difficultyStars }).map((_, i) => (
                            <Star key={i} size={9} fill="currentColor" />
                          ))}
                        </span>
                        {bp.buildDurationS > 0 && (
                          <span className="mono"> · {bp.buildDurationS}s</span>
                        )}
                      </span>
                    </div>
                    <span className={`station-status-pill mono ${statusClass}`}>
                      {isBuilt && <Check size={10} />}
                      {!isBuilt && !isBuilding && !isReady && <Lock size={10} />}
                      {statusText}
                    </span>
                  </div>
                  <p className="station-card-perk-preview">
                    {lang === 'ru' ? bp.perkTitleRu : bp.perkTitleEn}
                  </p>
                </button>
              );
            })}
          </div>

          {/* RIGHT COLUMN: 3D Preview Stage + Perk & Blueprint Details */}
          <div className="stations-detail-col">
            <div className="preview-3d-box station-3d-stage">
              <div ref={previewContainerRef} className="preview-3d-canvas-mount" />
              <div className="preview-3d-toolbar">
                <span className="preview-drag-hint mono">{t('pilot.dragHint')}</span>
                <div className="preview-3d-btns">
                  <button
                    type="button"
                    className={`preview-tool-btn ${autoRotate ? 'is-active' : ''}`}
                    onClick={() => setAutoRotate((v) => !v)}
                    title={t('pilot.autoSpin')}
                  >
                    <RefreshCw size={12} />
                  </button>
                  <button
                    type="button"
                    className="preview-tool-btn"
                    onClick={() => stageRef.current?.resetView()}
                    title={t('pilot.resetView')}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>
            </div>

            <div className="station-detail-header">
              <div>
                <h3>{lang === 'ru' ? selectedBp.nameRu : selectedBp.nameEn}</h3>
                <p>{lang === 'ru' ? selectedBp.taglineRu : selectedBp.taglineEn}</p>
              </div>
            </div>

            {/* Glowing Perk Highlight Box */}
            <div
              className="station-perk-highlight"
              style={{ borderColor: `${selectedBp.accentColor}88` }}
            >
              <span className="station-perk-kicker mono">
                <Sparkles size={12} /> {t('stations.whatGives')}
              </span>
              <strong>{lang === 'ru' ? selectedBp.perkTitleRu : selectedBp.perkTitleEn}</strong>
              <p>{lang === 'ru' ? selectedBp.perkDetailRu : selectedBp.perkDetailEn}</p>
            </div>

            {/* Construction Blueprint & Cross-Planet Resource Recipe */}
            <div className="station-blueprint-box">
              <div className="station-bp-head">
                <span className="station-bp-kicker mono">{t('stations.blueprintTitle')}</span>
                <span className="station-bp-time mono">
                  <Clock size={11} />{' '}
                  {selectedBp.buildDurationS > 0
                    ? t('stations.buildTime', { sec: selectedBp.buildDurationS })
                    : t('stations.instantHome')}
                </span>
              </div>

              {mode === 'freeflight' && selectedBp.planetId !== 'earth' ? (
                <div className="station-sandbox-badge mono">
                  <Sparkles size={12} />
                  {t('stations.freeSandbox')}
                </div>
              ) : costEntries.length > 0 ? (
                <div className="station-recipe-grid">
                  {costEntries.map(([rKey, need]) => {
                    const meta = RESOURCE_META[rKey];
                    const have = resources[rKey] ?? 0;
                    const met = isSelectedBuilt || have >= need;
                    return (
                      <div
                        key={rKey}
                        className={`station-recipe-chip ${met ? 'is-met' : 'is-short'}`}
                      >
                        <span className="res-dot" style={{ background: meta.color }} />
                        <div className="recipe-chip-text">
                          <strong className="mono">
                            {have} / {need} {resourceShort(rKey)}
                          </strong>
                          <span>
                            {t('stations.mineOn', { planet: planetName(meta.planetId) })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Action Footer */}
            <div className="station-detail-actions">
              {isSelectedBuilt && onLaunchFromOutpost && (
                <button
                  type="button"
                  className="btn-primary-orange"
                  onClick={() => {
                    onLaunchFromOutpost(selectedId);
                    onClose();
                  }}
                >
                  <Rocket size={15} />
                  <span>{t('stations.launchHere')}</span>
                </button>
              )}

              {!isSelectedBuilt && !isSelectedBuilding && onSelectTarget && (
                <button
                  type="button"
                  className="btn-station-lock"
                  onClick={() => {
                    onSelectTarget(selectedId);
                    onClose();
                  }}
                >
                  <Compass size={15} />
                  <span>{t('stations.lockRadar')}</span>
                </button>
              )}

              <button type="button" className="btn-secondary-slate" onClick={onClose}>
                {t('stations.close')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
