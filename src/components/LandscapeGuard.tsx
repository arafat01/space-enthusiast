import React, { useEffect, useState } from 'react';
import { RotateCw, Share, X } from 'lucide-react';
import { useI18n } from '../i18n/i18n';
import { isNativeIosApp, shouldShowIosInstallTip } from '../native/iosBridge';

function isPortraitTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const isTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches;
  if (!isTouch) return false;
  return window.innerHeight > window.innerWidth && window.innerWidth <= 1024;
}

export const LandscapeGuard: React.FC = () => {
  const { lang } = useI18n();
  const [portraitTouch, setPortraitTouch] = useState<boolean>(() => isPortraitTouchDevice());
  const [dismissedGuard, setDismissedGuard] = useState(false);

  useEffect(() => {
    const check = () => {
      const p = isPortraitTouchDevice();
      setPortraitTouch(p);
      if (!p) setDismissedGuard(false);
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Native iOS app is hardware-locked to Landscape via Info.plist; show guard on mobile web/PWA in portrait
  if (!portraitTouch || dismissedGuard || isNativeIosApp()) return null;

  return (
    <div className="landscape-guard-overlay" role="dialog" aria-modal="true">
      <div className="landscape-guard-card">
        <div className="landscape-phone-anim" aria-hidden="true">
          <div className="landscape-phone-frame">
            <span className="landscape-phone-notch" />
            <RotateCw size={24} className="landscape-rotate-icon" />
          </div>
        </div>
        <h2 className="landscape-guard-title">
          {lang === 'ru' ? 'Поверните экран горизонтально' : 'Rotate to Landscape'}
        </h2>
        <p className="landscape-guard-desc">
          {lang === 'ru'
            ? 'Space Enthusiast создан для широкоэкранного горизонтального полёта с удобным управлением двумя руками.'
            : 'Space Enthusiast is designed for widescreen Landscape flight with full cockpit radar & dual-thumb controls.'}
        </p>
        <button
          type="button"
          className="landscape-guard-skip"
          onClick={() => setDismissedGuard(true)}
        >
          {lang === 'ru' ? 'Продолжить вертикально' : 'Continue in Portrait anyway'}
        </button>
      </div>
    </div>
  );
};

export const IosInstallBanner: React.FC = () => {
  const { lang } = useI18n();
  const [visible, setVisible] = useState<boolean>(() => {
    if (!shouldShowIosInstallTip()) return false;
    try {
      return window.localStorage.getItem('space_enthusiast_ios_tip_dismissed') !== '1';
    } catch {
      return true;
    }
  });

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem('space_enthusiast_ios_tip_dismissed', '1');
    } catch {
      // Ignore
    }
  };

  return (
    <div className="ios-install-banner" role="note">
      <Share size={14} className="ios-install-icon" />
      <span>
        {lang === 'ru'
          ? 'Полноэкранное приложение iOS: нажмите «Поделиться» → «На экран „Домой“»'
          : 'Play Fullscreen on iPhone: tap Share → Add to Home Screen'}
      </span>
      <button
        type="button"
        className="ios-install-close"
        onClick={dismiss}
        aria-label="Dismiss"
      >
        <X size={13} />
      </button>
    </div>
  );
};
