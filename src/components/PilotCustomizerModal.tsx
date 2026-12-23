import React, { useEffect } from 'react';
import { Check, Dices, Sparkles, User, X } from 'lucide-react';
import {
  CHARACTER_SIZES,
  getOutfitById,
  getRandomCallsign,
  getSizeById,
  OUTFIT_CATALOG,
  type PilotProfile,
} from '../data/outfits';
import { useI18n } from '../i18n/i18n';

export interface PilotCustomizerModalProps {
  open: boolean;
  pilot: PilotProfile;
  onUpdatePilot: (patch: Partial<PilotProfile>) => void;
  onClose: () => void;
}

export const PilotCustomizerModal: React.FC<PilotCustomizerModalProps> = ({
  open,
  pilot,
  onUpdatePilot,
  onClose,
}) => {
  const { lang, t } = useI18n();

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

  if (!open) return null;

  const activeOutfit = getOutfitById(pilot.outfitId);
  const activeSize = getSizeById(pilot.sizeId);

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
      <div className="retro-modal pilot-modal">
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

        {/* Live Pilot Summary + Callsign Input */}
        <div className="pilot-top-strip">
          <div className="pilot-preview-badge">
            <span
              className="pilot-preview-swatch"
              style={{
                background: `linear-gradient(135deg, ${activeOutfit.suitColor} 52%, ${activeOutfit.accentColor} 52%)`,
                boxShadow: `0 0 12px ${activeOutfit.accentColor}66`,
              }}
            >
              <span className="pilot-preview-emoji">{activeOutfit.icon}</span>
            </span>
            <div className="pilot-preview-meta">
              <strong>{pilot.nickname.trim() || 'Star Hopper'}</strong>
              <span className="mono">
                {lang === 'ru' ? activeOutfit.nameRu : activeOutfit.nameEn} ·{' '}
                {lang === 'ru' ? activeSize.nameRu : activeSize.nameEn}
              </span>
            </div>
          </div>

          <div className="pilot-callsign-box">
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
                <Dices size={15} />
                <span>{t('pilot.randomBtn')}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="modal-body pilot-modal-scroll">
          {/* 5 Character Size Cards */}
          <section className="pilot-section">
            <h3 className="pilot-section-title">
              <Sparkles size={13} />
              {t('pilot.sizeSection')}
            </h3>
            <div className="pilot-size-grid">
              {CHARACTER_SIZES.map((sz) => {
                const selected = pilot.sizeId === sz.id;
                const bodyH = Math.round(14 * sz.scaleY);
                const bodyW = Math.round(11 * sz.scaleXZ);
                const headR = Math.round(5.4 * sz.headScale);
                const legsH = Math.round(8 * sz.scaleY);
                const baseY = 44;
                const bodyTopY = baseY - legsH - bodyH;
                const headCy = bodyTopY - headR + 1;

                return (
                  <button
                    key={sz.id}
                    type="button"
                    className={`pilot-size-card ${selected ? 'is-selected' : ''}`}
                    onClick={() => onUpdatePilot({ sizeId: sz.id })}
                    aria-pressed={selected}
                  >
                    <svg className="pilot-size-svg" viewBox="0 0 44 48" aria-hidden="true">
                      <line x1="8" y1="45" x2="36" y2="45" stroke="rgba(154,179,214,0.28)" strokeWidth="1.5" />
                      {/* Legs */}
                      <rect
                        x={22 - bodyW * 0.44}
                        y={baseY - legsH}
                        width={Math.max(3, bodyW * 0.34)}
                        height={legsH}
                        rx="1.5"
                        fill={activeOutfit.trimColor}
                      />
                      <rect
                        x={22 + bodyW * 0.1}
                        y={baseY - legsH}
                        width={Math.max(3, bodyW * 0.34)}
                        height={legsH}
                        rx="1.5"
                        fill={activeOutfit.trimColor}
                      />
                      {/* Torso */}
                      <rect
                        x={22 - bodyW / 2}
                        y={bodyTopY}
                        width={bodyW}
                        height={bodyH}
                        rx="3.5"
                        fill={activeOutfit.suitColor}
                        stroke={activeOutfit.accentColor}
                        strokeWidth="1.2"
                      />
                      {/* Helmet + Visor */}
                      <circle
                        cx="22"
                        cy={headCy}
                        r={headR}
                        fill={activeOutfit.suitColor}
                        stroke={activeOutfit.accentColor}
                        strokeWidth="1.2"
                      />
                      <ellipse
                        cx="22"
                        cy={headCy}
                        rx={headR * 0.62}
                        ry={headR * 0.42}
                        fill={activeOutfit.visorColor}
                      />
                    </svg>
                    <strong className="pilot-size-name">
                      {lang === 'ru' ? sz.nameRu : sz.nameEn}
                    </strong>
                    <span className="pilot-size-sub">
                      {lang === 'ru' ? sz.subtitleRu : sz.subtitleEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 20 Cool & Funny Outfits Grid */}
          <section className="pilot-section">
            <h3 className="pilot-section-title">{t('pilot.outfitSection')}</h3>
            <div className="pilot-outfit-grid">
              {OUTFIT_CATALOG.map((outfit) => {
                const selected = pilot.outfitId === outfit.id;
                return (
                  <button
                    key={outfit.id}
                    type="button"
                    className={`pilot-outfit-card ${selected ? 'is-selected' : ''}`}
                    onClick={() => onUpdatePilot({ outfitId: outfit.id })}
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
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                    <strong className="pilot-outfit-name">
                      {lang === 'ru' ? outfit.nameRu : outfit.nameEn}
                    </strong>
                    <p className="pilot-outfit-tagline">
                      {lang === 'ru' ? outfit.taglineRu : outfit.taglineEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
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
