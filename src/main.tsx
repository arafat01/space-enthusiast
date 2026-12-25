import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './i18n/i18n';
import './index.css';
import { initNativeIosApp, isNativeIosApp } from './native/iosBridge';

// Initialize native iOS shell (Landscape lock, fullscreen status bar, Taptic Engine)
void initNativeIosApp();

// Register offline Service Worker on Web / iOS Home Screen PWA (skip inside native Capacitor bundle)
if (
  !isNativeIosApp() &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol !== 'capacitor:' &&
  window.location.hostname !== 'localhost'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>
);
