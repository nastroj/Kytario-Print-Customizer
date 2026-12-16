export interface PwaUpdateControllerOptions {
  hasInitialController: boolean;
  onReload: () => void;
  minUpdateCheckIntervalMs?: number;
  periodicUpdateIntervalMs?: number;
  now?: () => number;
}

export function createPwaUpdateController({
  hasInitialController,
  onReload,
  minUpdateCheckIntervalMs = 60_000,
  periodicUpdateIntervalMs = 60 * 60 * 1000,
  now = () => Date.now(),
}: PwaUpdateControllerOptions) {
  let hasController = hasInitialController;
  let isReloading = false;
  let lastCheckAt = 0;

  const triggerReloadOnce = () => {
    if (isReloading) return;
    isReloading = true;
    onReload();
  };

  const handleControllerChange = () => {
    // On a visitor's very first load, clientsClaim triggers controllerchange once
    // when the initial service worker takes over. Never reload on that initial claim;
    // only reload when an existing active controller is replaced by a newly deployed one.
    if (!hasController) {
      hasController = true;
      return;
    }
    triggerReloadOnce();
  };

  const checkForUpdates = (
    registration: Pick<ServiceWorkerRegistration, 'update'> | undefined,
    force = false,
  ) => {
    if (!registration) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const currentTime = now();
    if (!force && lastCheckAt > 0 && currentTime - lastCheckAt < minUpdateCheckIntervalMs) {
      return;
    }

    lastCheckAt = currentTime;
    void Promise.resolve(registration.update()).catch(() => {
      // Offline or transient network errors during background update checks stay silent.
    });
  };

  const attachRegistrationListeners = (
    registration: Pick<ServiceWorkerRegistration, 'update'> | undefined,
  ) => {
    if (!registration || typeof window === 'undefined' || typeof document === 'undefined') {
      return () => {};
    }

    // Immediate update check after registration so returning tabs don't rely on HTTP cache heuristics.
    checkForUpdates(registration, true);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates(registration);
      }
    };

    const handleOnline = () => {
      checkForUpdates(registration, true);
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdates(registration);
      }
    }, periodicUpdateIntervalMs);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  };

  return {
    triggerReloadOnce,
    handleControllerChange,
    checkForUpdates,
    attachRegistrationListeners,
  };
}
