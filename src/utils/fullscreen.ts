export interface VendorDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitCurrentFullScreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  mozFullScreenEnabled?: boolean;
  msFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
}

export interface VendorElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

export function getActiveFullscreenElement(doc: Document | null | undefined): Element | null {
  if (!doc) return null;
  const vendorDoc = doc as VendorDocument;
  return (
    doc.fullscreenElement ||
    vendorDoc.webkitFullscreenElement ||
    vendorDoc.webkitCurrentFullScreenElement ||
    vendorDoc.mozFullScreenElement ||
    vendorDoc.msFullscreenElement ||
    null
  );
}

export function isFullscreenActive(doc: Document | null | undefined): boolean {
  return Boolean(getActiveFullscreenElement(doc));
}

export function isFullscreenSupported(
  doc: Document | null | undefined,
  root: HTMLElement | null | undefined,
): boolean {
  if (!doc || !root) return false;
  const vendorDoc = doc as VendorDocument;
  const vendorRoot = root as VendorElement;

  const hasRequestMethod = Boolean(
    root.requestFullscreen ||
      vendorRoot.webkitRequestFullscreen ||
      vendorRoot.mozRequestFullScreen ||
      vendorRoot.msRequestFullscreen,
  );
  if (!hasRequestMethod) return false;

  if (doc.fullscreenEnabled === false) return false;
  if (vendorDoc.webkitFullscreenEnabled === false) return false;
  if (vendorDoc.mozFullScreenEnabled === false) return false;
  if (vendorDoc.msFullscreenEnabled === false) return false;

  return true;
}

export async function enterFullscreen(root: HTMLElement): Promise<void> {
  const vendorRoot = root as VendorElement;
  if (root.requestFullscreen) {
    try {
      await root.requestFullscreen({ navigationUI: 'hide' });
      return;
    } catch (err) {
      // Older browsers may reject FullscreenOptions dictionary with TypeError; retry without options.
      if (err instanceof TypeError) {
        await root.requestFullscreen();
        return;
      }
      throw err;
    }
  }
  if (vendorRoot.webkitRequestFullscreen) {
    await vendorRoot.webkitRequestFullscreen();
    return;
  }
  if (vendorRoot.mozRequestFullScreen) {
    await vendorRoot.mozRequestFullScreen();
    return;
  }
  if (vendorRoot.msRequestFullscreen) {
    await vendorRoot.msRequestFullscreen();
    return;
  }
  throw new Error('Fullscreen API unavailable');
}

export async function exitFullscreen(doc: Document): Promise<void> {
  const vendorDoc = doc as VendorDocument;
  if (doc.exitFullscreen) {
    await doc.exitFullscreen();
    return;
  }
  if (vendorDoc.webkitExitFullscreen) {
    await vendorDoc.webkitExitFullscreen();
    return;
  }
  if (vendorDoc.mozCancelFullScreen) {
    await vendorDoc.mozCancelFullScreen();
    return;
  }
  if (vendorDoc.msExitFullscreen) {
    await vendorDoc.msExitFullscreen();
  }
}
