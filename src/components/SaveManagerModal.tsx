import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Copy,
  Download,
  FolderOpen,
  Play,
  Plus,
  Rocket,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getOutfitById } from '../data/outfits';
import { useI18n } from '../i18n/i18n';
import type { GameMode, GameSaveSlot } from '../types/game';

export interface SaveManagerModalProps {
  open: boolean;
  saveSlots: GameSaveSlot[];
  activeSlotId: string | null;
  onResumeSlot: (slotId: string) => void;
  onDeleteSlot: (slotId: string) => void;
  onExportCode: (slotId: string) => string;
  onImportCode: (code: string) => { ok: boolean; error?: string; slotId?: string };
  onStartNew: (mode: GameMode) => void;
  onClose: () => void;
}

function formatPlayTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatTimestamp(ms: number, lang: 'en' | 'ru'): string {
  try {
    return new Date(ms).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SaveManagerModal: React.FC<SaveManagerModalProps> = ({
  open,
  saveSlots,
  activeSlotId,
  onResumeSlot,
  onDeleteSlot,
  onExportCode,
  onImportCode,
  onStartNew,
  onClose,
}) => {
  const { lang, t, planetName, planetOutpostName } = useI18n();
  const [copiedSlotId, setCopiedSlotId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importInput, setImportInput] = useState('');
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);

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

  const sortedSlots = [...saveSlots].sort((a, b) => b.updatedAt - a.updatedAt);

  const getSlotLocation = (slot: GameSaveSlot): string => {
    if (slot.lastEva?.active && slot.lastEva.planetId) {
      return t('saves.locEva', { planet: planetName(slot.lastEva.planetId) });
    }
    if (slot.lastShip) {
      if (slot.lastShip.landedPlanet) {
        return planetOutpostName(slot.lastShip.landedPlanet);
      }
      if (slot.lastShip.dominantPlanet) {
        return t('saves.locFlight', { planet: planetName(slot.lastShip.dominantPlanet) });
      }
      return t('saves.locSpace');
    }
    return planetOutpostName(slot.progress.currentLaunchpad);
  };

  const handleCopyCode = async (slotId: string) => {
    const code = onExportCode(slotId);
    if (!code) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedSlotId(slotId);
      window.setTimeout(() => {
        setCopiedSlotId((cur) => (cur === slotId ? null : cur));
      }, 2000);
    } catch {
      // Fallback: put code into import input so player can copy manually
      setImportInput(code);
      setCopiedSlotId(slotId);
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importInput.trim();
    if (!trimmed) {
      setImportStatus({ ok: false, msg: t('saves.importEmpty') });
      return;
    }
    const res = onImportCode(trimmed);
    if (res.ok) {
      setImportInput('');
      setImportStatus({ ok: true, msg: t('saves.importSuccess') });
    } else {
      setImportStatus({ ok: false, msg: res.error ?? 'Invalid save code.' });
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal save-manager-modal">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('saves.kicker')}</span>
            <h2 id="save-manager-title" className="modal-title">
              <FolderOpen size={19} className="title-icon-cyan" />
              {t('saves.title')}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Save Manager"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body save-manager-scroll">
          {/* Quick Start New Buttons */}
          <div className="save-new-row">
            <button
              type="button"
              className="btn-save-new is-campaign"
              onClick={() => onStartNew('campaign')}
            >
              <Plus size={14} />
              <span>{t('saves.newCampaign')}</span>
            </button>
            <button
              type="button"
              className="btn-save-new is-freeflight"
              onClick={() => onStartNew('freeflight')}
            >
              <Sparkles size={14} />
              <span>{t('saves.newFreeFlight')}</span>
            </button>
          </div>

          {/* Saved Slots List */}
          {sortedSlots.length === 0 ? (
            <div className="save-empty-box">{t('saves.empty')}</div>
          ) : (
            <div className="save-slots-list">
              {sortedSlots.map((slot) => {
                const isActive = slot.id === activeSlotId;
                const outfit = getOutfitById(slot.progress.pilot.outfitId);
                const stationsBuilt = slot.progress.outposts.length;
                const isConfirming = confirmDeleteId === slot.id;
                const isCopied = copiedSlotId === slot.id;

                return (
                  <article
                    key={slot.id}
                    className={`save-slot-card ${isActive ? 'is-active-slot' : ''}`}
                  >
                    <div className="save-slot-main">
                      <div className="save-slot-head">
                        <span
                          className="save-mode-badge mono"
                          data-mode={slot.mode}
                        >
                          {slot.mode === 'freeflight'
                            ? t('mode.freeflight')
                            : t('mode.campaign')}
                        </span>
                        <strong className="save-slot-name">{slot.name}</strong>
                        {isActive && (
                          <span className="save-active-pill mono">
                            {t('saves.activeBadge')}
                          </span>
                        )}
                      </div>

                      <div className="save-slot-meta">
                        <span className="save-pilot-pill">
                          <span
                            className="pilot-chip-dot"
                            style={{
                              background: `linear-gradient(135deg, ${outfit.suitColor} 50%, ${outfit.accentColor} 50%)`,
                            }}
                          />
                          <span>{slot.progress.pilot.nickname}</span>
                        </span>
                        <span className="save-meta-sep">·</span>
                        <span>{getSlotLocation(slot)}</span>
                        <span className="save-meta-sep">·</span>
                        <span className="mono">
                          <Building2 size={11} className="inline-icon" />
                          {t('saves.stationsStat', { built: stationsBuilt })}
                        </span>
                        <span className="save-meta-sep">·</span>
                        <span className="mono">
                          <Rocket size={11} className="inline-icon" />
                          {t('saves.landingsStat', { count: slot.progress.totalLandings })}
                        </span>
                        <span className="save-meta-sep">·</span>
                        <span className="mono">
                          <Clock size={11} className="inline-icon" />
                          {formatPlayTime(slot.playTimeS)}
                        </span>
                        <span className="save-slot-date mono">
                          {formatTimestamp(slot.updatedAt, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="save-slot-actions">
                      <button
                        type="button"
                        className="btn-slot-resume"
                        onClick={() => onResumeSlot(slot.id)}
                      >
                        <Play size={13} />
                        <span>{t('saves.resume')}</span>
                      </button>

                      <button
                        type="button"
                        className={`btn-slot-copy ${isCopied ? 'is-copied' : ''}`}
                        onClick={() => handleCopyCode(slot.id)}
                        title={t('saves.copyCode')}
                      >
                        {isCopied ? <Check size={13} /> : <Copy size={13} />}
                        <span>{isCopied ? t('saves.copied') : t('saves.copyCode')}</span>
                      </button>

                      {isConfirming ? (
                        <div className="slot-confirm-pair">
                          <button
                            type="button"
                            className="btn-slot-del-confirm"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteSlot(slot.id);
                            }}
                          >
                            {t('saves.confirmDelete')}
                          </button>
                          <button
                            type="button"
                            className="btn-slot-cancel"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            {t('saves.cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn-slot-delete"
                          onClick={() => setConfirmDeleteId(slot.id)}
                          title={t('saves.delete')}
                          aria-label={t('saves.delete')}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Cross-Device Save Code Import Box */}
          <form className="save-import-box" onSubmit={handleImportSubmit}>
            <span className="save-import-title mono">{t('saves.importTitle')}</span>
            <div className="save-import-row">
              <input
                type="text"
                className="save-import-input mono"
                value={importInput}
                onChange={(e) => {
                  setImportInput(e.target.value);
                  if (importStatus) setImportStatus(null);
                }}
                placeholder={t('saves.importPlaceholder')}
              />
              <button type="submit" className="btn-save-import">
                <Download size={14} />
                <span>{t('saves.importBtn')}</span>
              </button>
            </div>
            {importStatus && (
              <p className={`save-import-feedback ${importStatus.ok ? 'is-ok' : 'is-err'}`}>
                {importStatus.msg}
              </p>
            )}
          </form>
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
