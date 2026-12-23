import React, { useEffect, useRef, useState } from 'react';
import { Check, Dices, RefreshCw, RotateCcw, Sparkles, User, X } from 'lucide-react';
import {
  CHARACTER_SIZES,
  getOutfitById,
  getRandomCallsign,
  getSizeById,
  OUTFIT_CATALOG,
  type PilotProfile,
} from '../data/outfits';
import { useI18n } from '../i18n/i18n';
import { PreviewStage } from '../scene/PreviewStage';
import type { EmoteId } from '../types/game';

export interface PilotCustomizerModalProps {
  open: boolean;
  pilot: PilotProfile;
  onUpdatePilot: (patch: Partial<PilotProfile>) => void;
  onClose: () => void;
}

const EMOTE_BUTTONS: { id: EmoteId; keyNum: string; emoji: string; labelKey: string }[] = [
  { id: 'peace', keyNum: '1', emoji: '✌️', labelKey: 'emote.peace' },
  { id: 'dance', keyNum: '2', emoji: '🕺', labelKey: 'emote.dance' },
  { id: 'wave', keyNum: '3', emoji: '👋', labelKey: 'emote.wave' },
  { id: 'moonwalk', keyNum: '4', emoji: '🌙', labelKey: 'emote.moonwalk' },
  { id: 'flex', keyNum: '5', emoji: '💪', labelKey: 'emote.flex' },
];

export const PilotCustomizerModal: React.FC<PilotCustomizerModalProps> = ({
  open,
  pilot,
  onUpdatePilot,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const [autoRotate, setAutoRotate] = useState(true);
  const [activeTestEmote, setActiveTestEmote] = useState<EmoteId | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<PreviewStage | null>(null);
  const emoteClearRef = useRef<number | null>(null);

  const activeOutfit = getOutfitById(pilot.outfitId);
  const activeSize = getSizeById(pilot.sizeId);

  const handleTestEmote = (emote: EmoteId) => {
    stageRef.current?.triggerEmote(emote);
    setActiveTestEmote(emote);
    if (emoteClearRef.current !== null) {
      window.clearTimeout(emoteClearRef.current);
    }
    emoteClearRef.current = window.setTimeout(() => {
      setActiveTestEmote(null);
      emoteClearRef.current = null;
    }, 2400);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (!isTyping) {
        const match = EMOTE_BUTTONS.find((b) => b.keyNum === e.key);
        if (match) {
          e.preventDefault();
          handleTestEmote(match.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const container = previewContainerRef.current;
    if (!container) return;

    let stage: PreviewStage | null = null;
    try {
      stage = new PreviewStage(container, 'astronaut');
      stage.setPilot(pilot);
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
      if (emoteClearRef.current !== null) {
        window.clearTimeout(emoteClearRef.current);
        emoteClearRef.current = null;
      }
      stage?.dispose();
      stageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !stageRef.current) return;
    stageRef.current.setPilot(pilot);
  }, [open, pilot]);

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
      aria-labelledby="pilot-locker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal pilot-modal pilot-modal-split">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('pilot.kicker')}</span>
            <h2 id="pilot-locker-title" className="modal-title">
              <User size={19} className="title-icon-cyan" />
              {t('pilot.title')}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Pilot Locker"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2-Column Split Layout */}
        <div className="pilot-split-body">
          {/* LEFT COLUMN: Scrollable Callsign + 5 Sizes + 20 Outfits */}
          <div className="pilot-controls-col">
            {/* Callsign Row */}
            <div className="pilot-callsign-box is-inline-box">
              <label htmlFor="pilot-nickname-input" className="pilot-field-label mono">
                {t('pilot.callsignLabel')}
              </label>
              <div className="pilot-callsign-row">
                <input
                  id="pilot-nickname-input"
                  type="text"
                  className="pilot-nickname-input"
                  maxLength={18}
                  value={pilot.nickname}
                  placeholder={t('pilot.callsignPlaceholder')}
                  onChange={(e) => onUpdatePilot({ nickname: e.target.value })}
                />
                <button
                  type="button"
                  className="pilot-dice-btn"
                  onClick={() => onUpdatePilot({ nickname: getRandomCallsign(lang) })}
                  title={t('pilot.randomBtn')}
                >
                  <Dices size={14} />
                  <span>{t('pilot.randomBtn')}</span>
                </button>
              </div>
            </div>

            {/* Compact 5 Character Size Cards */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">
                <Sparkles size={12} />
                {t('pilot.sizeSection')}
              </h3>
              <div className="pilot-size-grid is-compact-sizes">
                {CHARACTER_SIZES.map((sz) => {
                  const selected = pilot.sizeId === sz.id;
                  const barH = Math.round(14 + sz.scaleY * 14);
                  const barW = Math.round(7 + sz.scaleXZ * 7);
                  return (
                    <button
                      key={sz.id}
                      type="button"
                      className={`pilot-size-card is-compact-card ${selected ? 'is-selected' : ''}`}
                      onClick={() => onUpdatePilot({ sizeId: sz.id })}
                      aria-pressed={selected}
                    >
                      <div className="size-silhouette-bar-wrap" aria-hidden="true">
                        <span
                          className="size-silhouette-bar"
                          style={{
                            height: `${barH}px`,
                            width: `${barW}px`,
                            background: activeOutfit.suitColor,
                            borderColor: activeOutfit.accentColor,
                          }}
                        />
                      </div>
                      <strong className="pilot-size-name">
                        {lang === 'ru' ? sz.nameRu : sz.nameEn}
                      </strong>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Compact 20 Outfits Grid (4 Columns) */}
            <section className="pilot-section">
              <h3 className="pilot-section-title">{t('pilot.outfitSection')}</h3>
              <div className="pilot-outfit-grid is-compact-outfits">
                {OUTFIT_CATALOG.map((outfit) => {
                  const selected = pilot.outfitId === outfit.id;
                  return (
                    <button
                      key={outfit.id}
                      type="button"
                      className={`pilot-outfit-card is-compact-outfit ${
                        selected ? 'is-selected' : ''
                      }`}
                      onClick={() => onUpdatePilot({ outfitId: outfit.id })}
                      title={lang === 'ru' ? outfit.taglineRu : outfit.taglineEn}
                      aria-pressed={selected}
                    >
                      <div className="pilot-outfit-top">
                        <span
                          className="pilot-outfit-swatch"
                          style={{
                            background: `linear-gradient(135deg, ${outfit.suitColor} 50%, ${outfit.accentColor} 50%)`,
                            borderColor: selected ? '#2CE6FF' : outfit.visorColor,
                          }}
                        >
                          <span
                            className="pilot-visor-glint"
                            style={{ background: outfit.visorColor }}
                          />
                        </span>
                        <span className="pilot-outfit-emoji" aria-hidden="true">
                          {outfit.icon}
                        </span>
                        {selected && (
                          <span className="pilot-selected-check" aria-hidden="true">
                            <Check size={11} />
                          </span>
                        )}
                      </div>
                      <strong className="pilot-outfit-name">
                        {lang === 'ru' ? outfit.nameRu : outfit.nameEn}
                      </strong>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Interactive 3D Character Preview Stage + Emote Tester */}
          <aside className="pilot-preview-col">
            <div className="preview-3d-box pilot-3d-stage">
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

            {/* 5 Emote Test Buttons */}
            <div className="pilot-emote-tester">
              <span className="pilot-field-label mono">{t('pilot.emotesTitle')}</span>
              <div className="pilot-emote-row">
                {EMOTE_BUTTONS.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    className={`pilot-emote-btn ${activeTestEmote === em.id ? 'is-active' : ''}`}
                    onClick={() => handleTestEmote(em.id)}
                  >
                    <kbd>{em.keyNum}</kbd>
                    <span>{em.emoji}</span>
                    <span className="pilot-emote-label">{t(em.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Outfit Tagline & Size Summary */}
            <div className="pilot-active-summary">
              <div className="pilot-active-head">
                <span className="pilot-active-icon">{activeOutfit.icon}</span>
                <strong>{pilot.nickname.trim() || 'Star Hopper'}</strong>
                <span className="pilot-active-size-pill mono">
                  {lang === 'ru' ? activeSize.nameRu : activeSize.nameEn}
                </span>
              </div>
              <p className="pilot-active-tagline">
                <strong>{lang === 'ru' ? activeOutfit.nameRu : activeOutfit.nameEn}:</strong>{' '}
                {lang === 'ru' ? activeOutfit.taglineRu : activeOutfit.taglineEn}
              </p>
            </div>
          </aside>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-primary-orange" onClick={onClose}>
            {t('pilot.doneBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
