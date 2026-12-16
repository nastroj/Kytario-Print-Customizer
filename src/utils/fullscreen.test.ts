import { describe, expect, it, vi } from 'vitest';
import {
  enterFullscreen,
  exitFullscreen,
  getActiveFullscreenElement,
  isFullscreenActive,
  isFullscreenSupported,
  type VendorDocument,
  type VendorElement,
} from './fullscreen';

describe('fullscreen utilities', () => {
  it('detects standard and vendor-prefixed active fullscreen elements', () => {
    const el = {} as Element;
    expect(isFullscreenActive(null)).toBe(false);
    expect(isFullscreenActive({ fullscreenElement: null } as unknown as Document)).toBe(false);
    expect(getActiveFullscreenElement({ fullscreenElement: el } as unknown as Document)).toBe(el);
    expect(
      isFullscreenActive({
        fullscreenElement: null,
        webkitFullscreenElement: el,
      } as unknown as VendorDocument),
    ).toBe(true);
    expect(
      isFullscreenActive({
        fullscreenElement: null,
        webkitCurrentFullScreenElement: el,
      } as unknown as VendorDocument),
    ).toBe(true);
    expect(
      isFullscreenActive({
        fullscreenElement: null,
        mozFullScreenElement: el,
      } as unknown as VendorDocument),
    ).toBe(true);
  });

  it('checks fullscreen support and explicit disablement flags accurately', () => {
    const docEnabled = { fullscreenEnabled: true } as unknown as Document;
    const docBlocked = { fullscreenEnabled: false } as unknown as Document;
    const rootWithStd = { requestFullscreen: vi.fn() } as unknown as HTMLElement;
    const rootWithWebkit = { webkitRequestFullscreen: vi.fn() } as unknown as VendorElement;
    const rootWithoutApi = {} as unknown as HTMLElement;

    expect(isFullscreenSupported(docEnabled, rootWithStd)).toBe(true);
    expect(isFullscreenSupported(docEnabled, rootWithWebkit)).toBe(true);
    expect(isFullscreenSupported(docBlocked, rootWithStd)).toBe(false);
    expect(isFullscreenSupported(docEnabled, rootWithoutApi)).toBe(false);
  });

  it('requests fullscreen with navigationUI hide and falls back cleanly on TypeError', async () => {
    const requestFullscreen = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Invalid options'))
      .mockResolvedValueOnce(undefined);
    const root = { requestFullscreen } as unknown as HTMLElement;

    await enterFullscreen(root);

    expect(requestFullscreen).toHaveBeenCalledTimes(2);
    expect(requestFullscreen).toHaveBeenNthCalledWith(1, { navigationUI: 'hide' });
    expect(requestFullscreen).toHaveBeenNthCalledWith(2);
  });

  it('exits fullscreen via standard or vendor-prefixed methods', async () => {
    const exitStd = vi.fn().mockResolvedValue(undefined);
    await exitFullscreen({ exitFullscreen: exitStd } as unknown as Document);
    expect(exitStd).toHaveBeenCalledTimes(1);

    const exitWebkit = vi.fn();
    await exitFullscreen({ webkitExitFullscreen: exitWebkit } as unknown as VendorDocument);
    expect(exitWebkit).toHaveBeenCalledTimes(1);
  });
});
