import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, BaseStyles } from '@primer/react';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { createPwaUpdateController } from './utils/pwaUpdate';
import './index.css';

// Register the Workbox service worker immediately so all app shell assets,
// fonts, icons, and PDF worker bundles are precached for full offline use.
// Reload automatically once ONLY when a newly deployed SW actually replaces
// an already-active SW (never on initial install or when nothing changed).
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const updateController = createPwaUpdateController({
    hasInitialController: Boolean(navigator.serviceWorker.controller),
    onReload: () => window.location.reload(),
  });

  navigator.serviceWorker.addEventListener(
    'controllerchange',
    updateController.handleControllerChange,
  );

  registerSW({
    immediate: true,
    onNeedRefresh() {
      updateController.triggerReloadOnce();
    },
    onRegisteredSW(_swUrl, registration) {
      updateController.attachRegistrationListeners(registration);
    },
    onRegisterError(error) {
      console.warn('[PWA] Service worker registration failed:', error);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider colorMode="light">
        <BaseStyles className="min-h-dvh bg-[#ffffff] text-[#1f2328] font-sans print:block print:h-auto print:min-h-0 print:overflow-visible print:bg-white print:text-black">
          <App />
        </BaseStyles>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
);
