import React, { useEffect, useRef, useState } from 'react';
import { Check, Dices, Flame, RefreshCw, Rocket, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  getLiveryById,
  getPlumeById,
  getRandomShipName,
  ROCKET_BOOSTERS,
  ROCKET_DECALS,
  ROCKET_FINS,
  ROCKET_LIVERIES,
  ROCKET_NOSES,
  ROCKET_PLUMES,
  type RocketDesign,
} from '../data/rocketDesign';
import { useI18n } from '../i18n/i18n';
import { PreviewStage } from '../scene/PreviewStage';

export interface ShipDesignerModalProps {
  open: boolean;
  design: RocketDesign;
  onUpdateDesign: (patch: Partial<RocketDesign>) => void;
  onClose: () => void;
}

export const ShipDesignerModal: React.FC<ShipDesignerModalProps> = ({
  open,
  design,
  onUpdateDesign,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const [autoRotate, setAutoRotate] = useState(true);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<PreviewStage | null>(null);

  const activeLivery = getLiveryById(design.liveryId);
  const activePlume = getPlumeById(design.plumeId);
  const activeDecal =
    ROCKET_DECALS.find((d) => d.id === design.decalId) ?? ROCKET_DECALS[0];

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
      stage = new PreviewStage(container, 'rocket');
      stage.setRocketDesign(design);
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
    stageRef.current.setRocketDesign(design);
  }, [open, design]);

  useEffect(() => {
    if (!open || !stageRef.current) return;
    stageRef.current.setAutoRotate(autoRotate);
  }, [open, autoRotate]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ship-designer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal ship-designer-modal">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('ship.kicker')}</span>
            <h2 id="ship-designer-title" className="modal-title">
              <Rocket size={19} className="title-icon-orange" />
              {t('ship.title')}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Spaceship Designer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Responsive 2-Column Split (Stacks with 3D Preview on top for mobile/tablet) */}
        <div className="ship-split-body">
          {/* LEFT COLUMN: Scrollable Workshop Controls */}
          <div className="ship-controls-col">
            {/* Ship Name + Dice */}
            <div className="pilot-callsign-box is-inline-box">
              <label htmlFor="ship-name-input" className="pilot-field-label mono">
                {t('ship.nameLabel')}
              </label>
              <div className="pilot-callsign-row">
                <input
                  id="ship-name-input"
                  type="text"
                  className="pilot-nickname-input"
                  maxLength={22}
                  value={design.name}
                  placeholder={t('ship.namePlaceholder')}
                  onChange={(e) => onUpdateDesign({ name: e.target.value })}
                />
                <button
                  type="button"
                  className="pilot-dice-btn"
                  onClick={() => onUpdateDesign({ name: getRandomShipName(lang) })}
                  title={t('ship.randomName')}
                >
                  <Dices size={14} />
                  <span>{t('ship.randomName')}</span>
                </button>
              </div>
            </div>

            {/* 10 Hull Paint Liveries */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">
                <Sparkles size={12} />
                {t('ship.liverySection')}
              </h3>
              <div className="ship-livery-grid">
                {ROCKET_LIVERIES.map((liv) => {
                  const selected = design.liveryId === liv.id;
                  return (
                    <button
                      key={liv.id}
                      type="button"
                      className={`ship-livery-card ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdateDesign({ liveryId: liv.id })}
                      aria-pressed={selected}
                    >
                      <span
                        className="ship-livery-swatch"
                        style={{
                          background: `linear-gradient(135deg, ${liv.hullColor} 52%, ${liv.accentColor} 52%)`,
                          borderColor: selected ? '#2CE6FF' : liv.trimColor,
                        }}
                      >
                        {selected && (
                          <span className="ship-swatch-check">
                            <Check size={10} />
                          </span>
                        )}
                      </span>
                      <span className="ship-livery-name">
                        {lang === 'ru' ? liv.nameRu : liv.nameEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4 Nose Cone Styles */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">{t('ship.noseSection')}</h3>
              <div className="ship-parts-grid">
                {ROCKET_NOSES.map((part) => {
                  const selected = design.noseStyle === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      className={`ship-part-pill ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdateDesign({ noseStyle: part.id })}
                      title={lang === 'ru' ? part.descRu : part.descEn}
                      aria-pressed={selected}
                    >
                      <strong>{lang === 'ru' ? part.nameRu : part.nameEn}</strong>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4 Tail Fin Styles */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">{t('ship.finSection')}</h3>
              <div className="ship-parts-grid">
                {ROCKET_FINS.map((part) => {
                  const selected = design.finStyle === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      className={`ship-part-pill ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdateDesign({ finStyle: part.id })}
                      title={lang === 'ru' ? part.descRu : part.descEn}
                      aria-pressed={selected}
                    >
                      <strong>{lang === 'ru' ? part.nameRu : part.nameEn}</strong>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4 Side Booster Packs */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">{t('ship.boosterSection')}</h3>
              <div className="ship-parts-grid">
                {ROCKET_BOOSTERS.map((part) => {
                  const selected = design.boosterStyle === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      className={`ship-part-pill ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdateDesign({ boosterStyle: part.id })}
                      title={lang === 'ru' ? part.descRu : part.descEn}
                      aria-pressed={selected}
                    >
                      <strong>{lang === 'ru' ? part.nameRu : part.nameEn}</strong>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 5 Exhaust Plume Colors */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">
                <Flame size={12} />
                {t('ship.plumeSection')}
              </h3>
              <div className="ship-plume-row">
                {ROCKET_PLUMES.map((plume) => {
                  const selected = design.plumeId === plume.id;
                  return (
                    <button
                      key={plume.id}
                      type="button"
                      className={`ship-plume-pill ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdateDesign({ plumeId: plume.id })}
                      aria-pressed={selected}
                    >
                      <span
                        className="ship-plume-dot"
                        style={{
                          background: `radial-gradient(circle, ${plume.innerColor}, ${plume.outerColor})`,
                          boxShadow: `0 0 10px ${plume.lightColor}`,
                        }}
                      />
                      <span>{lang === 'ru' ? plume.nameRu : plume.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 6 Hull Emblems / Decals */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">{t('ship.decalSection')}</h3>
              <div className="ship-decal-grid">
                {ROCKET_DECALS.map((decal) => {
                  const selected = design.decalId === decal.id;
                  return (
                    <button
                      key={decal.id}
                      type="button"
                      className={`ship-decal-pill ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdateDesign({ decalId: decal.id })}
                      aria-pressed={selected}
                    >
                      <span className="ship-decal-icon" aria-hidden="true">
                        {decal.icon}
                      </span>
                      <span>{lang === 'ru' ? decal.nameRu : decal.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Interactive 3D Rocket Preview */}
          <aside className="ship-preview-col">
            <div className="preview-3d-box ship-3d-stage">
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

            <div className="pilot-active-summary">
              <div className="pilot-active-head">
                <span className="ship-decal-icon">{activeDecal.icon}</span>
                <strong>{design.name.trim() || 'Solaris I'}</strong>
                <span className="pilot-active-size-pill mono">
                  {lang === 'ru' ? activeLivery.nameRu : activeLivery.nameEn}
                </span>
              </div>
              <p className="pilot-active-tagline mono">
                {lang === 'ru' ? activePlume.nameRu : activePlume.nameEn} ·{' '}
                {lang === 'ru' ? activeDecal.nameRu : activeDecal.nameEn}
              </p>
            </div>
          </aside>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-primary-orange" onClick={onClose}>
            {t('ship.doneBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
