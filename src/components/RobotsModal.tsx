import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Hammer,
  Lock,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { RESOURCE_META } from '../data/planets';
import {
  ROBOT_CATALOG,
  ROBOT_LIST,
  ROBOT_TOY_LIST,
  type DeployedRobotState,
} from '../data/robots';
import { STATIONS } from '../data/stations';
import { canAfford } from '../data/upgrades';
import { useI18n } from '../i18n/i18n';
import { PreviewStage } from '../scene/PreviewStage';
import type { GameMode, PlanetId, ResourceId, ResourceInventory } from '../types/game';

export interface RobotsModalProps {
  open: boolean;
  robots: Partial<Record<PlanetId, DeployedRobotState>>;
  outposts: PlanetId[];
  resources: ResourceInventory;
  mode: GameMode;
  onDeployRobot: (planetId: PlanetId) => void;
  onMarkRead: (planetId: PlanetId) => void;
  onFastBuildToy?: (planetId: PlanetId) => void;
  onClose: () => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const RobotsModal: React.FC<RobotsModalProps> = ({
  open,
  robots,
  outposts,
  resources,
  mode,
  onDeployRobot,
  onMarkRead,
  onFastBuildToy,
  onClose,
}) => {
  const { lang, t, planetName, resourceShort } = useI18n();
  const [selectedId, setSelectedId] = useState<PlanetId>('earth');
  const [autoRotate, setAutoRotate] = useState(true);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<PreviewStage | null>(null);

  const builtSet = useMemo(() => {
    const s = new Set<PlanetId>(outposts);
    s.add('earth');
    return s;
  }, [outposts]);

  const deployedCount = useMemo(
    () => ROBOT_LIST.filter((r) => Boolean(robots[r.planetId])).length,
    [robots]
  );

  const totalFactsFound = useMemo(
    () =>
      ROBOT_LIST.reduce(
        (acc, r) => acc + Math.min(6, robots[r.planetId]?.discoveredCount ?? 0),
        0
      ),
    [robots]
  );

  // When modal opens, prefer focusing a robot with unread facts or builds and mark it read
  useEffect(() => {
    if (!open) return;
    const unreadBot = ROBOT_LIST.find((r) => {
      const st = robots[r.planetId];
      return st ? st.unreadFacts + st.unreadBuilds > 0 : false;
    });
    const initialId = unreadBot ? unreadBot.planetId : selectedId;
    if (initialId !== selectedId) {
      setSelectedId(initialId);
    }
    const initState = robots[initialId];
    if (initState && initState.unreadFacts + initState.unreadBuilds > 0) {
      onMarkRead(initialId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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

  useEffect(() => {
    if (!open) return;
    const container = previewContainerRef.current;
    if (!container) return;

    let stage: PreviewStage | null = null;
    try {
      stage = new PreviewStage(container, 'robot');
      stage.setRobot(selectedId);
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
    stageRef.current.setRobot(selectedId);
  }, [open, selectedId]);

  useEffect(() => {
    if (!open || !stageRef.current) return;
    stageRef.current.setAutoRotate(autoRotate);
  }, [open, autoRotate]);

  if (!open) return null;

  const selectedBp = ROBOT_CATALOG[selectedId];
  const selectedState = robots[selectedId];
  const stationBp = STATIONS[selectedId];
  const isStationBuilt = builtSet.has(selectedId);
  const costEntries = Object.entries(selectedBp.cost) as [ResourceId, number][];
  const canDeployNow =
    !selectedState &&
    isStationBuilt &&
    (mode === 'freeflight' || costEntries.length === 0 || canAfford(resources, selectedBp.cost));

  const discoveredCount = selectedState ? Math.min(6, selectedState.discoveredCount) : 0;
  const builtToys = selectedState?.builtToys ?? [];
  const factsPool = lang === 'ru' ? selectedBp.factsRu : selectedBp.factsEn;
  const visibleFacts = factsPool.slice(0, discoveredCount);

  const intervalS = Math.max(1, selectedBp.discoveryIntervalS);
  const nextFactRatio =
    selectedState && discoveredCount < 6
      ? (selectedState.exploreElapsedS % intervalS) / intervalS
      : 1;
  const nextFactSec =
    selectedState && discoveredCount < 6
      ? Math.max(1, Math.ceil(intervalS - (selectedState.exploreElapsedS % intervalS)))
      : 0;

  const handleSelectRobot = (planetId: PlanetId) => {
    setSelectedId(planetId);
    const st = robots[planetId];
    if (st && st.unreadFacts + st.unreadBuilds > 0) {
      onMarkRead(planetId);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="robots-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal robots-modal">
        {/* Header */}
        <div className="modal-header stations-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('robots.kicker')}</span>
            <h2 id="robots-modal-title" className="modal-title">
              <Bot size={19} className="title-icon-cyan" />
              {t('robots.title', { deployed: deployedCount })}
            </h2>
          </div>

          <span className="robots-facts-counter mono">
            <Sparkles size={12} />
            {t('robots.factsFound', { found: totalFactsFound })}
          </span>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Explorer Robots"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2-Column Split Body */}
        <div className="robots-split-body">
          {/* LEFT COLUMN: 6 Planet Explorer Robot Cards */}
          <div className="robots-list-col">
            {ROBOT_LIST.map((bp) => {
              const state = robots[bp.planetId];
              const isSelected = bp.planetId === selectedId;
              const stationReady = builtSet.has(bp.planetId);
              const unreadTotal = state ? state.unreadFacts + state.unreadBuilds : 0;
              const count = state ? Math.min(6, state.discoveredCount) : 0;
              const toysCount = state ? state.builtToys.length : 0;
              const isBuildingToy = Boolean(state?.buildingToyId);

              const miniProgress =
                state && count < 6
                  ? Math.round(
                      ((state.exploreElapsedS % Math.max(1, bp.discoveryIntervalS)) /
                        Math.max(1, bp.discoveryIntervalS)) *
                        100
                    )
                  : state?.buildingToyId
                  ? Math.round(
                      Math.min(
                        1,
                        state.toyBuildElapsedS /
                          Math.max(
                            1,
                            ROBOT_TOY_LIST.find((x) => x.id === state.buildingToyId)
                              ?.buildDurationS ?? 300
                          )
                      ) * 100
                    )
                  : count >= 6
                  ? 100
                  : 0;

              return (
                <button
                  key={bp.planetId}
                  type="button"
                  className={`robot-card-item ${isSelected ? 'is-selected' : ''} ${
                    state ? 'is-deployed' : stationReady ? 'is-ready' : 'is-locked'
                  }`}
                  onClick={() => handleSelectRobot(bp.planetId)}
                >
                  <div className="robot-card-top">
                    <span
                      className="robot-color-dot"
                      style={{
                        background: `linear-gradient(135deg, ${bp.bodyColor} 55%, ${bp.accentColor} 55%)`,
                      }}
                    />
                    <div className="robot-card-titles">
                      <strong>
                        {bp.code} &ldquo;{lang === 'ru' ? bp.nameRu : bp.nameEn}&rdquo;
                      </strong>
                      <span className="robot-card-planet">
                        {planetName(bp.planetId)}
                        {state && (toysCount > 0 || isBuildingToy) && (
                          <span className="robot-card-toy-mini mono">
                            {' '}
                            · {toysCount >= 3 ? `★ 3/3` : `🔨 ${toysCount}/3`}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="robot-card-badges">
                      {unreadTotal > 0 && (
                        <span className="robot-unread-pill mono">
                          {t('robots.statusNew', { count: unreadTotal })}
                        </span>
                      )}
                      {state ? (
                        <span className="station-status-pill mono st-built">
                          <Check size={10} />
                          {t('robots.statusExploring', { count })}
                        </span>
                      ) : stationReady ? (
                        <span className="station-status-pill mono st-ready">
                          {t('robots.statusReady')}
                        </span>
                      ) : (
                        <span className="station-status-pill mono st-locked">
                          <Lock size={10} />
                          {t('robots.statusNeedStation')}
                        </span>
                      )}
                    </div>
                  </div>

                  {state && (
                    <div className="robot-mini-progress-track" aria-hidden="true">
                      <div
                        className="robot-mini-progress-fill"
                        style={{
                          width: `${miniProgress}%`,
                          background: isBuildingToy ? '#FFB020' : bp.eyeGlowColor,
                        }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* RIGHT COLUMN: 3D WALL-E Preview + Deploy + Facts + Planet Projects */}
          <div className="robots-detail-col">
            <div className="preview-3d-box robot-3d-stage">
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

            {/* Robot Identity & Patrol Status */}
            <div className="robot-detail-header">
              <div className="robot-detail-title-row">
                <span className="robot-code-badge mono">{selectedBp.code}</span>
                <h3>{lang === 'ru' ? selectedBp.nameRu : selectedBp.nameEn}</h3>
                <span className="robot-planet-pill mono">{planetName(selectedId)}</span>
              </div>
              <p className="robot-role-text">
                {lang === 'ru' ? selectedBp.roleRu : selectedBp.roleEn}
              </p>
              {selectedState && (
                <span className="robot-patrol-status mono">
                  <Sparkles size={11} />
                  {t('robots.patrollingNear', {
                    station: lang === 'ru' ? stationBp.nameRu : stationBp.nameEn,
                  })}
                </span>
              )}
            </div>

            {/* Deploy Section (if not yet deployed) */}
            {!selectedState && (
              <div className="robot-deploy-box">
                {isStationBuilt ? (
                  <>
                    <div className="robot-cost-row">
                      {mode === 'freeflight' ? (
                        <span className="station-sandbox-badge mono">
                          <Sparkles size={12} />
                          {t('robots.freeSandbox')}
                        </span>
                      ) : costEntries.length === 0 ? (
                        <span className="robot-free-pill mono">
                          <Check size={12} />
                          {t('robots.freeEarth')}
                        </span>
                      ) : (
                        costEntries.map(([rKey, need]) => {
                          const have = resources[rKey] ?? 0;
                          const ok = have >= need;
                          return (
                            <span
                              key={rKey}
                              className={`upg-cost-chip mono ${ok ? 'ok' : 'short'}`}
                            >
                              <span
                                className="res-dot-sm"
                                style={{ background: RESOURCE_META[rKey].color }}
                              />
                              {have}/{need} {resourceShort(rKey)}
                            </span>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      className={`btn-deploy-robot ${canDeployNow ? 'is-ready' : ''}`}
                      disabled={!canDeployNow}
                      onClick={() => onDeployRobot(selectedId)}
                    >
                      <Rocket size={15} />
                      <span>{t('robots.deployBtn')}</span>
                    </button>
                  </>
                ) : (
                  <p className="robot-need-station-note">
                    <Lock size={13} />
                    <span>
                      {t('robots.needStationHint', {
                        station: lang === 'ru' ? stationBp.nameRu : stationBp.nameEn,
                        planet: planetName(selectedId),
                      })}
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* Discovered Planet Facts Bullet List */}
            <section className="robot-facts-box">
              <div className="robot-facts-head">
                <span className="station-bp-kicker mono">
                  {t('robots.factsTitle', { count: discoveredCount })}
                </span>
              </div>

              {visibleFacts.length > 0 ? (
                <ul className="robot-facts-list">
                  {visibleFacts.map((fact, idx) => (
                    <li key={idx} className="robot-fact-item">
                      <span
                        className="robot-fact-bullet"
                        style={{ background: selectedBp.accentColor }}
                        aria-hidden="true"
                      />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="robot-facts-empty">{t('robots.factsEmpty')}</p>
              )}

              {selectedState && discoveredCount < 6 && (
                <div className="robot-scanning-row">
                  <div className="robot-scanning-label">
                    <Search size={12} className="scan-icon-spin" />
                    <span>{t('robots.scanning', { sec: nextFactSec })}</span>
                  </div>
                  <div className="robot-scanning-track">
                    <div
                      className="robot-scanning-fill"
                      style={{
                        width: `${Math.round(nextFactRatio * 100)}%`,
                        background: selectedBp.eyeGlowColor,
                      }}
                    />
                  </div>
                </div>
              )}

              {selectedState && discoveredCount >= 6 && (
                <div className="robot-all-found-pill">{t('robots.allFound')}</div>
              )}
            </section>

            {/* PLANET PROJECTS (3 Interactive Robot Toys: 5m / 10m / 20m) */}
            <section className="robots-projects-section">
              <div className="robots-projects-head">
                <span className="station-bp-kicker mono">
                  <Hammer size={11} className="inline-icon" />{' '}
                  {t('robots.projectsTitle', { built: builtToys.length })}
                </span>

                {mode === 'freeflight' &&
                  selectedState &&
                  builtToys.length < 3 &&
                  onFastBuildToy && (
                    <button
                      type="button"
                      className="btn-sandbox-instant-toy"
                      onClick={() => onFastBuildToy(selectedId)}
                    >
                      <Zap size={12} />
                      <span>{t('robots.instantBuild')}</span>
                    </button>
                  )}
              </div>

              <div className="robot-toys-list">
                {ROBOT_TOY_LIST.map((toy) => {
                  const isBuilt = builtToys.includes(toy.id);
                  const isBuilding = selectedState?.buildingToyId === toy.id;
                  const durationMin = Math.round(toy.buildDurationS / 60);
                  const buildRatio = isBuilding && selectedState
                    ? Math.max(
                        0,
                        Math.min(1, selectedState.toyBuildElapsedS / Math.max(1, toy.buildDurationS))
                      )
                    : 0;
                  const buildPct = Math.round(buildRatio * 100);
                  const remS =
                    isBuilding && selectedState
                      ? Math.max(0, toy.buildDurationS - selectedState.toyBuildElapsedS)
                      : toy.buildDurationS;

                  return (
                    <div
                      key={toy.id}
                      className={`robot-toy-row ${
                        isBuilt ? 'is-built' : isBuilding ? 'is-building' : 'is-queued'
                      }`}
                    >
                      <div className="robot-toy-top">
                        <span className="robot-toy-icon" aria-hidden="true">
                          {toy.icon}
                        </span>
                        <div className="robot-toy-info">
                          <div className="robot-toy-title-line">
                            <strong>{lang === 'ru' ? toy.nameRu : toy.nameEn}</strong>
                            <span className="robot-toy-dur mono">{durationMin}m</span>
                          </div>
                          <p>{lang === 'ru' ? toy.descRu : toy.descEn}</p>
                        </div>

                        {isBuilt && (
                          <span className="robot-toy-built-pill mono">
                            <Check size={10} />
                            {t('robots.builtPlay')}
                          </span>
                        )}
                        {!isBuilt && !isBuilding && (
                          <span className="robot-toy-muted-pill mono">
                            {!selectedState || discoveredCount < 6
                              ? t('robots.unlockAfterFacts')
                              : t('robots.queuedNext')}
                          </span>
                        )}
                      </div>

                      {isBuilding && (
                        <div className="robot-toy-progress-wrap">
                          <div className="robot-toy-progress-track">
                            <div
                              className="robot-toy-progress-fill"
                              style={{
                                width: `${buildPct}%`,
                                background: `linear-gradient(90deg, ${toy.accentColor}, #FFB020)`,
                              }}
                            />
                          </div>
                          <span className="robot-toy-timer mono">
                            {t('robots.buildingLeft', {
                              pct: buildPct,
                              time: formatTimer(remS),
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary-slate" onClick={onClose}>
            {t('stations.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
