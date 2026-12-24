import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Lock,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { RESOURCE_META } from '../data/planets';
import { ROBOT_CATALOG, ROBOT_LIST, type DeployedRobotState } from '../data/robots';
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
  onClose: () => void;
}

export const RobotsModal: React.FC<RobotsModalProps> = ({
  open,
  robots,
  outposts,
  resources,
  mode,
  onDeployRobot,
  onMarkRead,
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

  // When modal opens, prefer focusing a robot with unread facts and mark it read
  useEffect(() => {
    if (!open) return;
    const unreadBot = ROBOT_LIST.find((r) => (robots[r.planetId]?.unreadFacts ?? 0) > 0);
    const initialId = unreadBot ? unreadBot.planetId : selectedId;
    if (initialId !== selectedId) {
      setSelectedId(initialId);
    }
    if ((robots[initialId]?.unreadFacts ?? 0) > 0) {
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
    if ((robots[planetId]?.unreadFacts ?? 0) > 0) {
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
              const unread = state?.unreadFacts ?? 0;
              const count = state ? Math.min(6, state.discoveredCount) : 0;
              const miniProgress =
                state && count < 6
                  ? Math.round(
                      ((state.exploreElapsedS % Math.max(1, bp.discoveryIntervalS)) /
                        Math.max(1, bp.discoveryIntervalS)) *
                        100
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
                      <span className="robot-card-planet">{planetName(bp.planetId)}</span>
                    </div>

                    <div className="robot-card-badges">
                      {unread > 0 && (
                        <span className="robot-unread-pill mono">
                          {t('robots.statusNew', { count: unread })}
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
                          background: bp.eyeGlowColor,
                        }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* RIGHT COLUMN: 3D WALL-E Preview + Deploy / Discovered Facts Bullet List */}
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
