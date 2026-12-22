import React from 'react';
import { HelpCircle } from 'lucide-react';
import { useI18n } from '../i18n/i18n';
import type { BrakingZone, DifficultyId, RadarTelemetry, Vec3Tuple } from '../types/game';

export interface CockpitRadarProps {
  radar: RadarTelemetry;
  difficulty: DifficultyId;
  onOpenGuide: () => void;
  compact?: boolean;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '---';
  const abs = Math.abs(meters);
  if (abs >= 10000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  if (abs >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

const ZONE_STYLE: Record<BrakingZone, { color: string; className: string }> = {
  CRUISE: { color: '#38E59B', className: 'zone-cruise' },
  PREPARE: { color: '#FFB020', className: 'zone-prepare' },
  BRAKE_NOW: { color: '#FF5A26', className: 'zone-brake' },
  OVERSHOOT: { color: '#FF4757', className: 'zone-overshoot' },
  APPROACH_SAFE: { color: '#2CE6FF', className: 'zone-safe' },
};

export const CockpitRadar: React.FC<CockpitRadarProps> = ({
  radar,
  difficulty,
  onOpenGuide,
  compact = false,
}) => {
  const { t, planetName, formatDist } = useI18n();

  const cx = 90;
  const cy = 90;
  const ringRadius = 80;
  const globeRadius = 66;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const zoneStyle = ZONE_STYLE[radar.zone] ?? ZONE_STYLE.CRUISE;
  const zoneLabel = t(`radar.zone.${radar.zone}`);
  const hasTarget = radar.targetId !== null;
  const localizedTargetName = radar.targetId ? planetName(radar.targetId) : t('radar.noLock');

  // Compute outer braking ring fill ratio: d_eff / d_target
  const rawRatio =
    hasTarget && radar.surfaceDistance > 1
      ? radar.effectiveStopDistance / radar.surfaceDistance
      : 0;
  const brakingRatio = Math.max(0, Math.min(1, Number.isFinite(rawRatio) ? rawRatio : 0));
  const strokeDashoffset = ringCircumference * (1 - brakingRatio);

  // Target direction in ship-local frame (+X right, +Z dorsal/up, +Y forward/nose)
  const txDir = radar.localTargetDir.x;
  const tyDir = -radar.localTargetDir.z;
  const targetPlanarLen = Math.hypot(txDir, tyDir);
  const isLockedOn = hasTarget && radar.isTargetInFront && radar.alignmentAngleDeg < 8;

  // Front hemisphere dot coordinates
  const projRadius = 56;
  const clampedScale = targetPlanarLen > 1 ? 1 / targetPlanarLen : 1;
  const frontX = cx + txDir * clampedScale * projRadius;
  const frontY = cy + tyDir * clampedScale * projRadius;

  // Rear hemisphere rim arrow angle & position
  const rimNx = targetPlanarLen > 0.001 ? txDir / targetPlanarLen : 0;
  const rimNy = targetPlanarLen > 0.001 ? tyDir / targetPlanarLen : -1;
  const rimAngleDeg = (Math.atan2(rimNy, rimNx) * 180) / Math.PI;
  const rimArrowR = 60;
  const rimX = cx + rimNx * rimArrowR;
  const rimY = cy + rimNy * rimArrowR;

  // Retrograde marker projection
  const retroLen3 = Math.hypot(
    radar.localRetroDir.x,
    radar.localRetroDir.y,
    radar.localRetroDir.z
  );
  const showRetro = retroLen3 > 0.15;
  const retroInFront = radar.localRetroDir.y >= 0;
  const rDx = radar.localRetroDir.x;
  const rDy = -radar.localRetroDir.z;
  const rPlanar = Math.hypot(rDx, rDy);
  const rNx = rPlanar > 0.001 ? rDx / rPlanar : 0;
  const rNy = rPlanar > 0.001 ? rDy / rPlanar : 1;
  const retroX = retroInFront
    ? cx + rDx * (rPlanar > 1 ? 1 / rPlanar : 1) * 53
    : cx + rNx * 57;
  const retroY = retroInFront
    ? cy + rDy * (rPlanar > 1 ? 1 / rPlanar : 1) * 53
    : cy + rNy * 57;

  // Prograde velocity marker projection (optional-safe while types evolve)
  const localVelDir = (radar as RadarTelemetry & { localVelDir?: Vec3Tuple }).localVelDir;
  const velLen3 = localVelDir
    ? Math.hypot(localVelDir.x, localVelDir.y, localVelDir.z)
    : 0;
  const showPrograde = velLen3 > 0.15 && localVelDir !== undefined;
  const velInFront = localVelDir ? localVelDir.y >= 0 : true;
  const vDx = localVelDir ? localVelDir.x : 0;
  const vDy = localVelDir ? -localVelDir.z : 0;
  const vPlanar = Math.hypot(vDx, vDy);
  const vNx = vPlanar > 0.001 ? vDx / vPlanar : 0;
  const vNy = vPlanar > 0.001 ? vDy / vPlanar : -1;
  const progradeX = velInFront
    ? cx + vDx * (vPlanar > 1 ? 1 / vPlanar : 1) * 53
    : cx + vNx * 57;
  const progradeY = velInFront
    ? cy + vDy * (vPlanar > 1 ? 1 / vPlanar : 1) * 53
    : cy + vNy * 57;

  // Moving-away check
  const isMovingAway = hasTarget && radar.closingSpeed < -4;

  // Steering guidance text
  let cueText = t('radar.selectTarget');
  let cueClass = 'cue-idle';
  if (hasTarget) {
    if (!radar.inRadarRange) {
      cueText = t('radar.outOfRange');
      cueClass = 'cue-warn';
    } else if (isMovingAway) {
      cueText = t('radar.movingAway');
      cueClass = 'cue-warn';
    } else if (isLockedOn) {
      cueText = t('radar.lockedOn');
      cueClass = 'cue-locked';
    } else if (radar.isTargetInFront) {
      cueText = t('radar.inFront');
      cueClass = 'cue-front';
    } else {
      cueText = t('radar.behind');
      cueClass = 'cue-behind';
    }
  }

  const closingSign = radar.closingSpeed >= 0 ? '+' : '';
  const retroHint =
    difficulty === 'hard'
      ? t('radar.hintHard')
      : difficulty === 'normal'
      ? t('radar.hintNormal')
      : t('radar.hintEasy');

  return (
    <div className={`cockpit-radar-panel ${compact ? 'is-compact' : ''} ${zoneStyle.className}`}>
      <div className="radar-globe-wrap" aria-label="3D Spatial Navigation Radar">
        <svg
          className="radar-svg"
          viewBox="0 0 180 180"
          role="img"
          aria-label={`Radar tracking ${localizedTargetName}`}
        >
          <defs>
            <radialGradient id="radarGlassBg" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#1B2D52" stopOpacity="0.96" />
              <stop offset="55%" stopColor="#0D162E" stopOpacity="0.98" />
              <stop offset="100%" stopColor="#070B17" stopOpacity="1" />
            </radialGradient>
            <linearGradient id="radarSheen" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.18" />
              <stop offset="45%" stopColor="#2CE6FF" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <filter id="radarGlowCyan" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="radarGlowAmber" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer Bezel Base */}
          <circle cx={cx} cy={cy} r={86} fill="#0A1020" stroke="#2B3B5E" strokeWidth="1.5" />

          {/* Outer Braking Gauge Track */}
          <circle
            cx={cx}
            cy={cy}
            r={ringRadius}
            fill="none"
            stroke="#1C2944"
            strokeWidth="6.5"
          />

          {/* Outer Braking Gauge Progress Arc (d_eff / d_target) */}
          <circle
            cx={cx}
            cy={cy}
            r={ringRadius}
            fill="none"
            stroke={zoneStyle.color}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${cx} ${cy})`}
            className={radar.zone === 'OVERSHOOT' ? 'radar-ring-flash' : 'radar-ring-arc'}
          />

          {/* Cardinal Bezel Ticks */}
          {[0, 90, 180, 270].map((deg) => (
            <line
              key={deg}
              x1={cx}
              y1={cy - 85}
              x2={cx}
              y2={cy - 76}
              stroke="#64789C"
              strokeWidth="1.4"
              transform={`rotate(${deg} ${cx} ${cy})`}
            />
          ))}

          {/* Glass Sphere Interior */}
          <circle
            cx={cx}
            cy={cy}
            r={globeRadius}
            fill="url(#radarGlassBg)"
            stroke="rgba(44, 230, 255, 0.32)"
            strokeWidth="1.2"
          />

          {/* 3D Wireframe Globe Latitude & Longitude Lines */}
          <g stroke="rgba(44, 230, 255, 0.16)" fill="none" strokeWidth="0.9">
            <ellipse cx={cx} cy={cy} rx={globeRadius} ry={24} />
            <ellipse cx={cx} cy={cy} rx={24} ry={globeRadius} />
            <circle cx={cx} cy={cy} r={44} strokeDasharray="3 4" />
            <circle cx={cx} cy={cy} r={22} stroke="rgba(44, 230, 255, 0.22)" />
            <line x1={cx - globeRadius} y1={cy} x2={cx + globeRadius} y2={cy} />
            <line x1={cx} y1={cy - globeRadius} x2={cx} y2={cy + globeRadius} />
          </g>

          {/* Subtle Glass Dome Highlight */}
          <path
            d={`M ${cx - 46} ${cy - 34} A 56 56 0 0 1 ${cx + 38} ${cy - 42} A 64 42 0 0 0 ${cx - 46} ${cy - 34} Z`}
            fill="url(#radarSheen)"
          />

          {/* Prograde Velocity Marker (Mint-Green ⊕) */}
          {showPrograde && (
            <g
              transform={`translate(${progradeX}, ${progradeY})`}
              opacity={velInFront ? 0.88 : 0.45}
              className="radar-prograde-marker"
            >
              <circle
                cx={0}
                cy={0}
                r={5.4}
                fill={velInFront ? 'rgba(56, 229, 155, 0.14)' : 'none'}
                stroke="#38E59B"
                strokeWidth="1.35"
                strokeDasharray={velInFront ? undefined : '2.2 1.8'}
              />
              <line x1={-3.6} y1={0} x2={3.6} y2={0} stroke="#38E59B" strokeWidth="1.25" />
              <line x1={0} y1={-3.6} x2={0} y2={3.6} stroke="#38E59B" strokeWidth="1.25" />
              <line x1={0} y1={-8.5} x2={0} y2={-5.4} stroke="#38E59B" strokeWidth="1.1" />
              <line x1={-8.5} y1={0} x2={-5.4} y2={0} stroke="#38E59B" strokeWidth="1.1" />
              <line x1={5.4} y1={0} x2={8.5} y2={0} stroke="#38E59B" strokeWidth="1.1" />
            </g>
          )}

          {/* Retrograde Marker (Crossed Circle ⊗) */}
          {showRetro && (
            <g
              transform={`translate(${retroX}, ${retroY})`}
              opacity={retroInFront ? 0.95 : 0.62}
              className="radar-retro-marker"
            >
              <circle
                cx={0}
                cy={0}
                r={5.8}
                fill={retroInFront ? 'rgba(255, 138, 56, 0.18)' : 'none'}
                stroke="#FF8A38"
                strokeWidth="1.5"
                strokeDasharray={retroInFront ? undefined : '2.2 1.8'}
              />
              <line x1={-3.6} y1={-3.6} x2={3.6} y2={3.6} stroke="#FFB020" strokeWidth="1.4" />
              <line x1={3.6} y1={-3.6} x2={-3.6} y2={3.6} stroke="#FFB020" strokeWidth="1.4" />
              <line x1={0} y1={-9} x2={0} y2={-6} stroke="#FF8A38" strokeWidth="1.2" />
              <line x1={-9} y1={0} x2={-6} y2={0} stroke="#FF8A38" strokeWidth="1.2" />
              <line x1={6} y1={0} x2={9} y2={0} stroke="#FF8A38" strokeWidth="1.2" />
            </g>
          )}

          {/* Target Indicator: IN FRONT (Solid Glowing Cyan Dot + Vector Line) */}
          {hasTarget && radar.isTargetInFront && (
            <g opacity={radar.inRadarRange ? 1 : 0.45}>
              <line
                x1={cx}
                y1={cy}
                x2={frontX}
                y2={frontY}
                stroke={isLockedOn ? '#38E59B' : '#2CE6FF'}
                strokeWidth="1.6"
                strokeDasharray={isLockedOn ? undefined : '3 2.5'}
                opacity="0.78"
              />
              <circle
                cx={frontX}
                cy={frontY}
                r={isLockedOn ? 10 : 8.5}
                fill={isLockedOn ? 'rgba(56, 229, 155, 0.22)' : 'rgba(44, 230, 255, 0.22)'}
                className="radar-target-pulse"
              />
              <circle
                cx={frontX}
                cy={frontY}
                r={5.2}
                fill={isLockedOn ? '#38E59B' : '#2CE6FF'}
                stroke="#F4F1EA"
                strokeWidth="1.2"
                filter="url(#radarGlowCyan)"
              />
              {isLockedOn && (
                <rect
                  x={frontX - 10}
                  y={frontY - 10}
                  width={20}
                  height={20}
                  rx={3}
                  fill="none"
                  stroke="#38E59B"
                  strokeWidth="1.4"
                />
              )}
            </g>
          )}

          {/* Target Indicator: BEHIND (Hollow Pulsing Amber Rim Arrow) */}
          {hasTarget && !radar.isTargetInFront && (
            <g opacity={radar.inRadarRange ? 1 : 0.48}>
              <line
                x1={cx}
                y1={cy}
                x2={rimX - rimNx * 8}
                y2={rimY - rimNy * 8}
                stroke="#FFB020"
                strokeWidth="1.2"
                strokeDasharray="2 4"
                opacity="0.55"
              />
              <g
                transform={`translate(${rimX}, ${rimY}) rotate(${rimAngleDeg})`}
                filter="url(#radarGlowAmber)"
                className="radar-rear-arrow"
              >
                <polygon
                  points="8,0 -6,-6.5 -2.5,0 -6,6.5"
                  fill="rgba(11, 16, 32, 0.85)"
                  stroke="#FFB020"
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          )}

          {/* Center Crosshair (Rocket Nose Reference) */}
          <g
            stroke={isLockedOn ? '#38E59B' : '#F4F1EA'}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.92"
          >
            <line x1={cx - 12} y1={cy} x2={cx - 4.5} y2={cy} />
            <line x1={cx + 4.5} y1={cy} x2={cx + 12} y2={cy} />
            <line x1={cx} y1={cy - 12} x2={cx} y2={cy - 4.5} />
            <line x1={cx} y1={cy + 4.5} x2={cx} y2={cy + 12} />
            <circle cx={cx} cy={cy} r={1.6} fill={isLockedOn ? '#38E59B' : '#2CE6FF'} stroke="none" />
          </g>
        </svg>

        <span className="radar-angle-pill mono">
          {hasTarget ? `${Math.round(radar.alignmentAngleDeg)}°` : '--°'}
        </span>
      </div>

      {/* Tabular Readout Column */}
      <div className="radar-telemetry-col">
        <div className="radar-header-row">
          <div className="radar-target-meta">
            <span className="radar-micro-label">{t('radar.navTarget')}</span>
            <span className="radar-target-name">{localizedTargetName}</span>
          </div>
          <button
            type="button"
            className="radar-guide-btn"
            onClick={onOpenGuide}
            title={t('radar.guideTitle')}
            aria-label={t('radar.guideTitle')}
          >
            <HelpCircle size={14} />
            <span>?</span>
          </button>
        </div>

        <div className={`radar-cue-strip ${cueClass}`}>
          <span className="radar-cue-dot" />
          <span>{cueText}</span>
        </div>

        <div className="radar-readout-grid">
          <div className="radar-stat">
            <span className="radar-stat-label">{t('radar.dist')}</span>
            <span className="radar-stat-val mono">
              {hasTarget ? formatDist(radar.surfaceDistance) : '---'}
            </span>
          </div>
          <div className="radar-stat">
            <span className="radar-stat-label">{t('radar.closeSpd')}</span>
            <span
              className={`radar-stat-val mono ${
                isMovingAway
                  ? 'val-away text-warn'
                  : radar.closingSpeed > 15
                  ? 'val-hot'
                  : 'val-cool'
              }`}
            >
              {hasTarget
                ? `${closingSign}${Math.round(radar.closingSpeed)} ${t('unit.ms')}`
                : '---'}
            </span>
          </div>
          <div className="radar-stat">
            <span className="radar-stat-label">{t('radar.stopDist')}</span>
            <span
              className="radar-stat-val mono"
              style={{ color: zoneStyle.color }}
            >
              {hasTarget ? formatDist(radar.effectiveStopDistance) : '---'}
            </span>
          </div>
        </div>

        <div className="radar-footer-row">
          <span
            className="radar-zone-badge"
            style={{
              borderColor: zoneStyle.color,
              color: zoneStyle.color,
            }}
          >
            {zoneLabel}
          </span>
          <span className="radar-retro-hint mono">{retroHint}</span>
        </div>
      </div>
    </div>
  );
};
