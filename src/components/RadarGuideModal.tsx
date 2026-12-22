import React, { useEffect } from 'react';
import { Compass, Gamepad2, Keyboard, ListChecks, X } from 'lucide-react';
import { useI18n } from '../i18n/i18n';
import type { DifficultyId } from '../types/game';

export interface RadarGuideModalProps {
  open: boolean;
  difficulty: DifficultyId;
  onClose: () => void;
  onOpenVideoTutorial?: () => void;
}

const STEP_META = [
  { num: '01', titleKey: 'step.launch', descKey: 'guide.step1' },
  { num: '02', titleKey: 'step.gravity', descKey: 'guide.step2' },
  { num: '03', titleKey: 'step.boosters', descKey: 'guide.step3' },
  { num: '04', titleKey: 'step.fairing', descKey: 'guide.step4' },
  { num: '05', titleKey: 'step.cruise', descKey: 'guide.step5' },
  { num: '06', titleKey: 'step.brake', descKey: 'guide.step6' },
  { num: '07', titleKey: 'step.chute', descKey: 'guide.step7' },
  { num: '08', titleKey: 'step.touchdown', descKey: 'guide.step8' },
];

export const RadarGuideModal: React.FC<RadarGuideModalProps> = ({
  open,
  difficulty,
  onClose,
  onOpenVideoTutorial,
}) => {
  const { t, difficultyLabel } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="radar-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal radar-guide-modal">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('guide.kicker')}</span>
            <h2 id="radar-guide-title" className="modal-title">
              <Compass size={20} className="title-icon-cyan" />
              {t('guide.title')}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Radar Guide"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body guide-scroll">
          {/* Plain-English / Plain-Russian Metaphor Intro */}
          <section className="guide-intro-box">
            <div className="guide-intro-text">
              <h3>{t('guide.whatSphereTitle')}</h3>
              <p>{t('guide.whatSphereBody')}</p>
            </div>
            <div className="guide-diff-note">
              <span className="diff-note-kicker">
                {t('guide.activeMode', { mode: difficultyLabel(difficulty).toUpperCase() })}
              </span>
              <p>
                {difficulty === 'easy' && t('guide.diffEasy')}
                {difficulty === 'normal' && t('guide.diffNormal')}
                {difficulty === 'hard' && t('guide.diffHard')}
              </p>
            </div>
          </section>

          {/* 4 Visual Symbol Key Cards */}
          <section className="guide-section">
            <h3 className="guide-section-title">{t('guide.sec1')}</h3>
            <div className="guide-key-grid">
              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <line x1="32" y1="32" x2="45" y2="19" stroke="#2CE6FF" strokeWidth="1.5" strokeDasharray="3 2" />
                  <circle cx="45" cy="19" r="9" fill="rgba(44,230,255,0.22)" />
                  <circle cx="45" cy="19" r="5" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1.2" />
                  <circle cx="32" cy="32" r="2" fill="#F4F1EA" />
                </svg>
                <div>
                  <h4>{t('guide.sym1Title')}</h4>
                  <p>{t('guide.sym1Desc')}</p>
                </div>
              </div>

              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <line x1="32" y1="32" x2="14" y2="44" stroke="#FFB020" strokeWidth="1.2" strokeDasharray="2 3" />
                  <g transform="translate(12, 46) rotate(145)">
                    <polygon
                      points="7,0 -5,-5.5 -2,0 -5,5.5"
                      fill="#0B1020"
                      stroke="#FFB020"
                      strokeWidth="2"
                    />
                  </g>
                </svg>
                <div>
                  <h4>{t('guide.sym2Title')}</h4>
                  <p>{t('guide.sym2Desc')}</p>
                </div>
              </div>

              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <rect x="21" y="21" width="22" height="22" rx="3" fill="none" stroke="#38E59B" strokeWidth="1.5" />
                  <line x1="16" y1="32" x2="26" y2="32" stroke="#38E59B" strokeWidth="1.6" />
                  <line x1="38" y1="32" x2="48" y2="32" stroke="#38E59B" strokeWidth="1.6" />
                  <line x1="32" y1="16" x2="32" y2="26" stroke="#38E59B" strokeWidth="1.6" />
                  <line x1="32" y1="38" x2="32" y2="48" stroke="#38E59B" strokeWidth="1.6" />
                  <circle cx="32" cy="32" r="4.5" fill="#38E59B" />
                </svg>
                <div>
                  <h4>{t('guide.sym3Title')}</h4>
                  <p>{t('guide.sym3Desc')}</p>
                </div>
              </div>

              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <g transform="translate(32, 32)">
                    <circle cx="0" cy="0" r="10" fill="rgba(255,138,56,0.18)" stroke="#FF8A38" strokeWidth="2" />
                    <line x1="-6" y1="-6" x2="6" y2="6" stroke="#FFB020" strokeWidth="2" />
                    <line x1="6" y1="-6" x2="-6" y2="6" stroke="#FFB020" strokeWidth="2" />
                    <line x1="0" y1="-15" x2="0" y2="-10" stroke="#FF8A38" strokeWidth="1.8" />
                    <line x1="-15" y1="0" x2="-10" y2="0" stroke="#FF8A38" strokeWidth="1.8" />
                    <line x1="10" y1="0" x2="15" y2="0" stroke="#FF8A38" strokeWidth="1.8" />
                  </g>
                </svg>
                <div>
                  <h4>{t('guide.sym4Title')}</h4>
                  <p>{t('guide.sym4Desc')}</p>
                </div>
              </div>
            </div>
          </section>

          {/* Outer Braking Ring Colors */}
          <section className="guide-section">
            <h3 className="guide-section-title">{t('guide.sec2')}</h3>
            <div className="guide-ring-grid">
              <div className="ring-legend-card ring-mint">
                <span className="ring-dot" style={{ background: '#38E59B' }} />
                <div>
                  <strong>{t('guide.ringMintTitle')}</strong>
                  <p>{t('guide.ringMintDesc')}</p>
                </div>
              </div>
              <div className="ring-legend-card ring-amber">
                <span className="ring-dot" style={{ background: '#FFB020' }} />
                <div>
                  <strong>{t('guide.ringAmberTitle')}</strong>
                  <p>{t('guide.ringAmberDesc')}</p>
                </div>
              </div>
              <div className="ring-legend-card ring-orange">
                <span className="ring-dot" style={{ background: '#FF5A26' }} />
                <div>
                  <strong>{t('guide.ringOrangeTitle')}</strong>
                  <p>{t('guide.ringOrangeDesc')}</p>
                </div>
              </div>
              <div className="ring-legend-card ring-red">
                <span className="ring-dot" style={{ background: '#FF4757' }} />
                <div>
                  <strong>{t('guide.ringRedTitle')}</strong>
                  <p>{t('guide.ringRedDesc')}</p>
                </div>
              </div>
            </div>
            <p className="guide-safe-note">
              <span className="ring-dot-inline" style={{ background: '#2CE6FF' }} />
              <strong>{t('guide.safeApproachTitle')}</strong> {t('guide.safeApproachDesc')}
            </p>
          </section>

          {/* 8-Step Flight Sequence */}
          <section className="guide-section">
            <h3 className="guide-section-title">
              <ListChecks size={15} />
              {t('guide.sec3')}
            </h3>
            <div className="guide-steps-grid">
              {STEP_META.map((step) => (
                <div key={step.num} className="guide-step-chip">
                  <span className="guide-step-num mono">{step.num}</span>
                  <div>
                    <strong>{t(step.titleKey)}</strong>
                    <p>{t(step.descKey)}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Controls Summary */}
          <section className="guide-section">
            <div className="guide-controls-cols">
              <div className="guide-controls-box">
                <h4>
                  <Keyboard size={15} /> {t('guide.kbTitle')}
                </h4>
                <ul className="controls-list">
                  <li><kbd>SPACE</kbd> {t('guide.kb1')}</li>
                  <li><kbd>W</kbd><kbd>S</kbd><kbd>A</kbd><kbd>D</kbd> {t('guide.kb2')}</li>
                  <li><kbd>Q</kbd><kbd>E</kbd> {t('guide.kb3')}</li>
                  <li><kbd>SHIFT</kbd> / <kbd>CTRL</kbd> {t('guide.kb4')}</li>
                  <li>{t('guide.kb5')}</li>
                  <li>{t('guide.kb6')}</li>
                  <li>{t('guide.kb7')}</li>
                </ul>
              </div>
              <div className="guide-controls-box">
                <h4>
                  <Gamepad2 size={15} /> {t('guide.touchTitle')}
                </h4>
                <ul className="controls-list">
                  <li>{t('guide.touch1')}</li>
                  <li>{t('guide.touch2')}</li>
                  <li>{t('guide.touch3')}</li>
                  <li>{t('guide.touch4')}</li>
                </ul>
              </div>
            </div>
          </section>
        </div>

        <div className="modal-footer">
          {onOpenVideoTutorial && (
            <button
              type="button"
              className="btn-guide-video"
              onClick={onOpenVideoTutorial}
            >
              {t('guide.watchVideoBtn')}
            </button>
          )}
          <button type="button" className="btn-primary-orange" onClick={onClose}>
            {t('guide.closeBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
