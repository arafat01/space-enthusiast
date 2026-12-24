import React from 'react';
import { STATIONS } from '../data/stations';
import { useI18n } from '../i18n/i18n';
import type { StationScreenMarker } from '../types/game';

interface StationWaypointsProps {
  markers?: StationScreenMarker[];
  hidden?: boolean;
}

function formatWaypointDist(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

export const StationWaypoints: React.FC<StationWaypointsProps> = ({
  markers,
  hidden = false,
}) => {
  const { lang } = useI18n();
  if (hidden || !markers || markers.length === 0) return null;

  return (
    <div className="station-waypoints-layer" aria-hidden="true">
      {markers.map((m) => {
        const bp = STATIONS[m.planetId];
        const label = lang === 'ru' ? bp.nameRu : bp.nameEn;
        const pct = Math.round(Math.max(0, Math.min(1, m.progress)) * 100);

        if (m.visible && m.inFront) {
          return (
            <div
              key={`${m.planetId}-${m.isBuilding ? 'build' : 'built'}`}
              className={`station-waypoint is-onscreen ${m.isBuilding ? 'is-building' : ''}`}
              style={{
                left: `${m.x * 100}%`,
                top: `${m.y * 100}%`,
                borderColor: m.isBuilding ? '#FFB020' : bp.accentColor,
              }}
            >
              <span
                className="station-wp-hex"
                style={{ background: m.isBuilding ? '#FFB020' : bp.accentColor }}
              />
              <span className="station-wp-name">{label}</span>
              <span className="station-wp-dist mono">
                {m.isBuilding ? `${pct}% · ${formatWaypointDist(m.distance)}` : formatWaypointDist(m.distance)}
              </span>
            </div>
          );
        }

        // Off-screen directional edge indicator pointing straight toward the station
        const dx = m.x - 0.5;
        const dy = m.y - 0.5;
        const angleRad = Math.atan2(dy, dx);
        const angleDeg = (angleRad * 180) / Math.PI;
        const edgeX = Math.max(0.06, Math.min(0.94, 0.5 + Math.cos(angleRad) * 0.44));
        const edgeY = Math.max(0.11, Math.min(0.84, 0.5 + Math.sin(angleRad) * 0.37));

        return (
          <div
            key={`${m.planetId}-${m.isBuilding ? 'build' : 'built'}`}
            className={`station-waypoint is-edge ${m.isBuilding ? 'is-building' : ''}`}
            style={{
              left: `${edgeX * 100}%`,
              top: `${edgeY * 100}%`,
              borderColor: m.isBuilding ? '#FFB020' : bp.accentColor,
            }}
          >
            <span
              className="station-wp-arrow"
              style={{
                transform: `rotate(${angleDeg}deg)`,
                color: m.isBuilding ? '#FFB020' : bp.accentColor,
              }}
            >
              ▶
            </span>
            <span className="station-wp-name">{label}</span>
            <span className="station-wp-dist mono">
              {m.isBuilding ? `${pct}% · ${formatWaypointDist(m.distance)}` : formatWaypointDist(m.distance)}
            </span>
          </div>
        );
      })}
    </div>
  );
};
