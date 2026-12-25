import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

const isNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export function isNativeIosApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    window.matchMedia?.('(display-mode: standalone)').matches
  );
}

/**
 * Returns true when running in regular iPhone/iPad Safari (not yet installed to Home Screen
 * and not inside the native Capacitor iOS app), so we can offer a clean 1-line install tip.
 */
export function shouldShowIosInstallTip(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNative() || isStandalonePwa()) return false;
  const ua = window.navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  return isIosDevice;
}

/**
 * Initializes native iOS shell: locks landscape orientation, hides status bar for edge-to-edge
 * fullscreen WebGL, and prepares Taptic Engine haptics.
 */
export async function initNativeIosApp(): Promise<void> {
  if (isNative()) {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setOverlaysWebView({ overlay: true });
      await StatusBar.hide();
    } catch {
      // Ignore on unsupported platforms
    }

    try {
      await ScreenOrientation.lock({ orientation: 'landscape' });
    } catch {
      // Info.plist also enforces landscape-only on iOS
    }
  } else if (typeof screen !== 'undefined') {
    try {
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      await orient.lock?.('landscape');
    } catch {
      // Mobile Safari doesn't allow programmatic lock; LandscapeGuard handles rotation UX
    }
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNative()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 320 });
  } catch {
    // Ignore if already hidden
  }
}

function webVibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore
  }
}

function impact(style: ImpactStyle, fallbackMs: number): void {
  if (isNative()) {
    void Haptics.impact({ style }).catch(() => {});
  } else {
    webVibrate(fallbackMs);
  }
}

function notify(type: NotificationType, fallbackPattern: number[]): void {
  if (isNative()) {
    void Haptics.notification({ type }).catch(() => {});
  } else {
    webVibrate(fallbackPattern);
  }
}

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

/**
 * Native iOS Taptic Engine feedback patterns (with Android Vibration API fallback).
 * Zero-throw on desktop browsers.
 */
export const nativeHaptics = {
  ignition(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Heavy, 45);
    window.setTimeout(() => impact(ImpactStyle.Medium, 28), 90);
    window.setTimeout(() => impact(ImpactStyle.Medium, 24), 190);
  },
  stageSep(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Medium, 26);
  },
  fairingPop(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Light, 16);
  },
  chuteOpen(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Medium, 22);
    window.setTimeout(() => impact(ImpactStyle.Light, 14), 110);
  },
  touchdownSafe(): void {
    if (!hapticsEnabled) return;
    notify(NotificationType.Success, [24, 40, 32]);
  },
  touchdownBounce(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Heavy, 35);
  },
  crash(): void {
    if (!hapticsEnabled) return;
    notify(NotificationType.Error, [60, 45, 80]);
  },
  warning(): void {
    if (!hapticsEnabled) return;
    notify(NotificationType.Warning, [20, 35, 20]);
  },
  laserShot(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Medium, 18);
    window.setTimeout(() => impact(ImpactStyle.Light, 14), 65);
  },
  bouncePad(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Heavy, 32);
  },
  partyFireworks(): void {
    if (!hapticsEnabled) return;
    notify(NotificationType.Success, [18, 35, 18, 35, 28]);
    window.setTimeout(() => impact(ImpactStyle.Light, 12), 180);
    window.setTimeout(() => impact(ImpactStyle.Light, 12), 340);
  },
  robotChirp(): void {
    if (!hapticsEnabled) return;
    impact(ImpactStyle.Light, 12);
    window.setTimeout(() => impact(ImpactStyle.Light, 12), 85);
  },
  crystalCollect(): void {
    if (!hapticsEnabled) return;
    if (isNative()) {
      void Haptics.selectionChanged().catch(() => {});
    } else {
      webVibrate(12);
    }
  },
  success(): void {
    if (!hapticsEnabled) return;
    notify(NotificationType.Success, [20, 30, 26]);
  },
  uiTap(): void {
    if (!hapticsEnabled) return;
    if (isNative()) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    }
  },
};
