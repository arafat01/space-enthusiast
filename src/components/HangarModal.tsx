import React, { useEffect } from 'react';
import {
  ArrowUpCircle,
  Check,
  Compass,
  Flame,
  Fuel,
  Lock,
  MapPin,
  Paintbrush,
  Rocket,
  Shield,
  Wrench,
  X,
} from 'lucide-react';
import { PLANET_ORDER, PLANETS, RESOURCE_META } from '../data/planets';
import { canAfford, UPGRADE_CATALOG } from '../data/upgrades';
import { useI18n } from '../i18n/i18n';
import type { PlanetId, ResourceId, SaveProgress, UpgradeKey } from '../types/game';

export interface HangarModalProps {
  open: boolean;
  progress: SaveProgress;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onLaunchFromOutpost: (planetId: PlanetId) => void;
  onOpenShipDesigner?: () => void;
  onClose: () => void;
}

const RESOURCE_KEYS: ResourceId[] = ['he3', 'feIce', 'sul', 'ti', 'ch4'];

function renderUpgradeIcon(key: UpgradeKey) {
  switch (key) {
    case 'fuel':
      return <Fuel size={17} />;
    case 'engines':
      return <Flame size={17} />;
    case 'heatShield':
      return <Shield size={17} />;
    case 'radar':
      return <Compass size={17} />;
    case 'landing':
      return <ArrowUpCircle size={17} />;
  }
}

export const HangarModal: React.FC<HangarModalProps> = ({
  open,
  progress,
  onBuyUpgrade,
  onLaunchFromOutpost,
  onOpenShipDesigner,
  onClose,
}) => {
  const {
    t,
    planetName,
    planetWeather,
    planetOutpostName,
    resourceName,
    resourceShort,
    upgradeTitle,
    upgradeDesc,
    upgradeTierName,
    upgradeTierSummary,
  } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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
      aria-labelledby="hangar-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal hangar-modal">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-kicker">{t('hangar.kicker')}</span>
            <h2 id="hangar-modal-title" className="modal-title">
              <Wrench size={20} className="title-icon-orange" />
              {t('hangar.title')}
            </h2>
          </div>
          <div className="hangar-header-actions">
            {onOpenShipDesigner && (
              <button
                type="button"
                className="btn-hangar-customize"
                onClick={onOpenShipDesigner}
              >
                <Paintbrush size={14} />
                <span>{t('ship.customizeBtn')}</span>
              </button>
            )}
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close Hangar"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Collected Resources Strip */}
        <div className="hangar-resource-bar">
          <span className="hangar-res-title">{t('hangar.collectedRes')}</span>
          <div className="hangar-res-chips">
            {RESOURCE_KEYS.map((resKey) => {
              const meta = RESOURCE_META[resKey];
              return (
                <div key={resKey} className="hangar-res-chip" title={resourceName(resKey)}>
                  <span className="res-dot" style={{ background: meta.color }} />
                  <span className="res-name">{resourceShort(resKey)}</span>
                  <span className="res-val mono">{progress.resources[resKey] ?? 0}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-body hangar-scroll">
          {/* 5 UPGRADE SYSTEMS */}
          <section className="hangar-section">
            <h3 className="hangar-section-title">{t('hangar.upgradesSection')}</h3>
            <div className="upgrade-cards-grid">
              {UPGRADE_CATALOG.map((cat) => {
                const currentTier = progress.upgrades[cat.key] ?? 1;
                const nextSpec = currentTier < 4 ? cat.tiers[currentTier] : null;
                const affordable = nextSpec ? canAfford(progress.resources, nextSpec.cost) : false;
                const costEntries = nextSpec
                  ? (Object.entries(nextSpec.cost) as [ResourceId, number][])
                  : [];

                return (
                  <article key={cat.key} className="upgrade-card">
                    <div className="upgrade-card-top">
                      <div className="upgrade-icon-badge">{renderUpgradeIcon(cat.key)}</div>
                      <div className="upgrade-head-text">
                        <h4>{upgradeTitle(cat.key)}</h4>
                        <p>{upgradeDesc(cat.key)}</p>
                      </div>
                      <span className="upgrade-tier-pill mono">T{currentTier}/4</span>
                    </div>

                    {/* 4-Segment Tier Progress Bar */}
                    <div className="tier-segments" aria-label={`Tier ${currentTier} of 4`}>
                      {[1, 2, 3, 4].map((tierNum) => (
                        <span
                          key={tierNum}
                          className={`tier-seg ${tierNum <= currentTier ? 'is-filled' : ''}`}
                        />
                      ))}
                    </div>

                    <div className="upgrade-current-box">
                      <span className="upg-sub-label">{t('hangar.installed')}</span>
                      <strong>{upgradeTierName(cat.key, currentTier)}</strong>
                      <span className="upg-summary mono">
                        {upgradeTierSummary(cat.key, currentTier)}
                      </span>
                    </div>

                    {nextSpec ? (
                      <div className="upgrade-next-box">
                        <div className="upg-next-info">
                          <span className="upg-sub-label">
                            {t('hangar.nextTier', { tier: nextSpec.tier })}
                          </span>
                          <strong>{upgradeTierName(cat.key, nextSpec.tier)}</strong>
                          <span className="upg-summary mono">
                            {upgradeTierSummary(cat.key, nextSpec.tier)}
                          </span>
                        </div>
                        <div className="upg-cost-row">
                          {costEntries.map(([rKey, amt]) => {
                            const have = progress.resources[rKey] ?? 0;
                            const ok = have >= amt;
                            return (
                              <span
                                key={rKey}
                                className={`upg-cost-chip mono ${ok ? 'ok' : 'short'}`}
                                title={resourceName(rKey)}
                              >
                                <span
                                  className="res-dot-sm"
                                  style={{ background: RESOURCE_META[rKey].color }}
                                />
                                {have}/{amt} {resourceShort(rKey)}
                              </span>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          className={`btn-upgrade-install ${affordable ? 'is-affordable' : ''}`}
                          disabled={!affordable}
                          onClick={() => onBuyUpgrade(cat.key)}
                        >
                          {affordable
                            ? t('hangar.upgradeTo', { tier: nextSpec.tier })
                            : t('hangar.insufficient')}
                        </button>
                      </div>
                    ) : (
                      <div className="upgrade-max-badge">
                        <Check size={15} />
                        <span>{t('hangar.maxTier')}</span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* OUTPOST LAUNCHPAD SWITCHER */}
          <section className="hangar-section">
            <h3 className="hangar-section-title">
              <MapPin size={15} />
              {t('hangar.outpostsSection')}
            </h3>
            <div className="outpost-cards-grid">
              {PLANET_ORDER.map((planetId) => {
                const planet = PLANETS[planetId];
                const unlocked = planetId === 'earth' || progress.outposts.includes(planetId);
                const isCurrent = progress.currentLaunchpad === planetId;
                const costEntries = Object.entries(planet.outpostCost) as [ResourceId, number][];
                const costStr = costEntries
                  .map(([r, a]) => `${a} ${resourceShort(r)}`)
                  .join(', ');

                return (
                  <article
                    key={planetId}
                    className={`outpost-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${
                      isCurrent ? 'is-current-pad' : ''
                    }`}
                  >
                    <div className="outpost-card-head">
                      <span
                        className="outpost-planet-orb"
                        style={{
                          background: `radial-gradient(circle at 35% 30%, ${planet.colorPrimary}, ${planet.colorSecondary})`,
                          boxShadow: `0 0 12px ${planet.atmosphereColor}55`,
                        }}
                      />
                      <div>
                        <h4>{planetOutpostName(planetId)}</h4>
                        <span className="outpost-meta mono">
                          {planetName(planetId)} · {planet.gravityG.toFixed(2)}g
                        </span>
                      </div>
                      {isCurrent && <span className="pad-active-pill">{t('hangar.active')}</span>}
                    </div>

                    <p className="outpost-weather-note">{planetWeather(planetId)}</p>

                    {unlocked ? (
                      <button
                        type="button"
                        className="btn-outpost-launch"
                        onClick={() => onLaunchFromOutpost(planetId)}
                      >
                        <Rocket size={15} />
                        <span>{t('hangar.assembleLaunch')}</span>
                      </button>
                    ) : (
                      <div className="outpost-locked-footer">
                        <Lock size={13} />
                        <span>
                          {t('hangar.lockedHint', {
                            planet: planetName(planetId),
                            cost: costStr,
                          })}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary-slate" onClick={onClose}>
            {t('hangar.returnPad')}
          </button>
        </div>
      </div>
    </div>
  );
};
