import { describe, expect, it, vi } from 'vitest';
import { createPwaUpdateController } from './pwaUpdate';

describe('createPwaUpdateController', () => {
  it('does not reload on the first-time service worker claim, but reloads if a subsequent deploy replaces it', () => {
    const onReload = vi.fn();
    const controller = createPwaUpdateController({
      hasInitialController: false,
      onReload,
    });

    // Initial SW install claims the page -> should NOT reload
    controller.handleControllerChange();
    expect(onReload).not.toHaveBeenCalled();

    // Later in the same session, a new deployment's SW claims the page -> should reload once
    controller.handleControllerChange();
    expect(onReload).toHaveBeenCalledTimes(1);

    // Duplicate events must never cause a reload loop
    controller.handleControllerChange();
    controller.triggerReloadOnce();
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('reloads once when an existing controller is replaced (or Workbox calls onNeedRefresh)', () => {
    const onReload = vi.fn();
    const controller = createPwaUpdateController({
      hasInitialController: true,
      onReload,
    });

    controller.triggerReloadOnce();
    controller.handleControllerChange();
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('throttles registration.update() checks and never reloads when no new SW is installed', async () => {
    let fakeTime = 1_000_000;
    const onReload = vi.fn();
    const update = vi.fn().mockResolvedValue(undefined);
    const controller = createPwaUpdateController({
      hasInitialController: true,
      onReload,
      minUpdateCheckIntervalMs: 60_000,
      now: () => fakeTime,
    });

    controller.checkForUpdates({ update });
    expect(update).toHaveBeenCalledTimes(1);

    // Within throttle window -> skipped
    fakeTime += 30_000;
    controller.checkForUpdates({ update });
    expect(update).toHaveBeenCalledTimes(1);

    // Past throttle window -> runs again
    fakeTime += 31_000;
    controller.checkForUpdates({ update });
    expect(update).toHaveBeenCalledTimes(2);

    // Force bypasses throttle
    controller.checkForUpdates({ update }, true);
    expect(update).toHaveBeenCalledTimes(3);

    // Update checks alone never trigger reload unless SW actually changed
    expect(onReload).not.toHaveBeenCalled();
  });

  it('swallows offline/network errors from registration.update() silently', async () => {
    const onReload = vi.fn();
    const update = vi.fn().mockRejectedValue(new Error('Network offline'));
    const controller = createPwaUpdateController({
      hasInitialController: true,
      onReload,
    });

    expect(() => controller.checkForUpdates({ update })).not.toThrow();
    await Promise.resolve();
    expect(onReload).not.toHaveBeenCalled();
  });
});
