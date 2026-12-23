import React, { useEffect, useRef, useState } from 'react';
import { Flame, OctagonAlert, Rocket, UserCheck } from 'lucide-react';
import { useI18n } from '../i18n/i18n';

export interface MobileControlsProps {
  mode: 'FLIGHT' | 'EVA';
  throttle: number;
  onStickChange: (x: number, y: number) => void;
  onThrottleChange: (val: number | null) => void;
  onBrakeHold: (active: boolean) => void;
  onJetpackHold: (active: boolean) => void;
  onLaunch?: () => void;
  onEnterEva?: () => void;
  canLaunch?: boolean;
  canEnterEva?: boolean;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  mode,
  throttle,
  onStickChange,
  onThrottleChange,
  onBrakeHold,
  onJetpackHold,
  onLaunch,
  onEnterEva,
  canLaunch = false,
  canEnterEva = false,
}) => {
  const { t } = useI18n();
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const sliderTrackRef = useRef<HTMLDivElement | null>(null);
  const quickThrottleTimerRef = useRef<number | null>(null);

  const [stickPos, setStickPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [brakePressed, setBrakePressed] = useState(false);
  const [jetpackPressed, setJetpackPressed] = useState(false);

  useEffect(() => {
    return () => {
      if (quickThrottleTimerRef.current !== null) {
        window.clearTimeout(quickThrottleTimerRef.current);
      }
      onStickChange(0, 0);
      onBrakeHold(false);
      onJetpackHold(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStickFromEvent = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.38;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    const normX = Math.max(-1, Math.min(1, dx / maxRadius));
    const normY = Math.max(-1, Math.min(1, dy / maxRadius));
    setStickPos({ x: dx, y: dy });
    onStickChange(normX, normY);
  };

  const resetStick = () => {
    setStickActive(false);
    setStickPos({ x: 0, y: 0 });
    onStickChange(0, 0);
  };

  const updateThrottleFromEvent = (clientY: number) => {
    const el = sliderTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / rect.height;
    const clamped = Math.max(0, Math.min(1, ratio));
    onThrottleChange(clamped);
  };

  const pulseQuickThrottle = (targetVal: number) => {
    if (quickThrottleTimerRef.current !== null) {
      window.clearTimeout(quickThrottleTimerRef.current);
    }
    onThrottleChange(targetVal);
    quickThrottleTimerRef.current = window.setTimeout(() => {
      onThrottleChange(null);
      quickThrottleTimerRef.current = null;
    }, 90);
  };

  const throttlePct = Math.round(Math.max(0, Math.min(1, throttle)) * 100);

  return (
    <div className="mobile-controls-layer" aria-label="Touch Controls">
      {/* LEFT VIRTUAL GIMBAL / WALK THUMBSTICK */}
      <div className="mobile-stick-dock">
        <div
          ref={stickBaseRef}
          className={`virtual-stick-base ${stickActive ? 'is-active' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setStickActive(true);
            updateStickFromEvent(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!stickActive) return;
            e.preventDefault();
            updateStickFromEvent(e.clientX, e.clientY);
          }}
          onPointerUp={() => resetStick()}
          onPointerCancel={() => resetStick()}
          onLostPointerCapture={() => resetStick()}
        >
          <span className="stick-cross-h" aria-hidden="true" />
          <span className="stick-cross-v" aria-hidden="true" />
          <div
            className="virtual-stick-knob"
            style={{
              transform: `translate(${stickPos.x}px, ${stickPos.y}px)`,
            }}
          />
        </div>
        <span className="mobile-control-label mono">
          {mode === 'FLIGHT' ? t('mobile.gimbalSteer') : t('mobile.evaWalk')}
        </span>
      </div>

      {/* RIGHT THROTTLE + BRAKE / CONTEXT ACTION (FLIGHT) OR JETPACK (EVA) */}
      <div className="mobile-right-dock">
        {mode === 'FLIGHT' ? (
          <>
            {canLaunch && onLaunch && (
              <button
                type="button"
                className="mobile-hold-btn btn-mobile-launch"
                onClick={onLaunch}
              >
                <Rocket size={18} />
                <span>{t('mobile.launch')}</span>
              </button>
            )}

            {canEnterEva && onEnterEva && (
              <button
                type="button"
                className="mobile-hold-btn btn-mobile-eva"
                onClick={onEnterEva}
              >
                <UserCheck size={18} />
                <span>{t('mobile.eva')}</span>
              </button>
            )}

            <div className="mobile-throttle-widget">
              <button
                type="button"
                className="throttle-quick-btn"
                onClick={() => pulseQuickThrottle(1)}
              >
                {t('mobile.max')}
              </button>
              <div
                ref={sliderTrackRef}
                className="mobile-throttle-track"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateThrottleFromEvent(e.clientY);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 0 && e.pressure === 0) return;
                  e.preventDefault();
                  updateThrottleFromEvent(e.clientY);
                }}
                onPointerUp={() => onThrottleChange(null)}
                onPointerCancel={() => onThrottleChange(null)}
                onLostPointerCapture={() => onThrottleChange(null)}
              >
                <div
                  className="mobile-throttle-fill"
                  style={{ height: `${throttlePct}%` }}
                />
                <div
                  className="mobile-throttle-handle"
                  style={{ bottom: `${throttlePct}%` }}
                />
              </div>
              <button
                type="button"
                className="throttle-quick-btn"
                onClick={() => pulseQuickThrottle(0)}
              >
                {t('mobile.cut')}
              </button>
              <span className="mobile-control-label mono">{throttlePct}%</span>
            </div>

            <button
              type="button"
              className={`mobile-hold-btn btn-hold-brake ${brakePressed ? 'is-pressed' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                setBrakePressed(true);
                onBrakeHold(true);
              }}
              onPointerUp={() => {
                setBrakePressed(false);
                onBrakeHold(false);
              }}
              onPointerCancel={() => {
                setBrakePressed(false);
                onBrakeHold(false);
              }}
              onLostPointerCapture={() => {
                setBrakePressed(false);
                onBrakeHold(false);
              }}
            >
              <OctagonAlert size={18} />
              <span>{t('mobile.brake')}</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            className={`mobile-hold-btn btn-hold-jetpack ${jetpackPressed ? 'is-pressed' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              setJetpackPressed(true);
              onJetpackHold(true);
            }}
            onPointerUp={() => {
              setJetpackPressed(false);
              onJetpackHold(false);
            }}
            onPointerCancel={() => {
              setJetpackPressed(false);
              onJetpackHold(false);
            }}
            onLostPointerCapture={() => {
              setJetpackPressed(false);
              onJetpackHold(false);
            }}
          >
            <Flame size={22} />
            <span>{t('mobile.jetpack')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
