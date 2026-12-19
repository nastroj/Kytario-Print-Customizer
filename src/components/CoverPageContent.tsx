import { useEffect, useState } from 'react';
import { PrintSettings } from '../types';
import { BookIcon } from '@primer/octicons-react';
import { getLogicalPageMetrics, resolveCoverUrl } from '../utils';

interface CoverPageContentProps {
  variant: 'front' | 'back';
  title: string;
  url?: string;
  shortUrl?: string;
  slug?: string;
  settings: PrintSettings;
}

export function CoverPageContent({
  variant,
  title,
  url,
  shortUrl,
  slug,
  settings,
}: CoverPageContentProps) {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);

  const isFront = variant === 'front';
  const coverType = isFront ? settings.frontCoverType : settings.backCoverType;
  const coverTitle = isFront ? settings.frontCoverTitle : settings.backCoverTitle;
  const coverUrl = isFront ? settings.frontCoverUrl : settings.backCoverUrl;
  const coverQrUrl = isFront ? settings.frontCoverQrUrl : settings.backCoverQrUrl;
  const coverSubtitle = isFront ? settings.frontCoverSubtitle : settings.backCoverSubtitle;
  const coverShowQr = isFront ? settings.frontCoverShowQr : settings.backCoverShowQr;
  const coverShowFooter = isFront ? settings.frontCoverShowFooter : settings.backCoverShowFooter;
  const coverFooterText = isFront ? settings.frontCoverFooterText : settings.backCoverFooterText;
  const coverCustomImage = isFront ? settings.frontCoverCustomImage : settings.backCoverCustomImage;
  const coverImagePosition = isFront
    ? settings.frontCoverImagePosition
    : settings.backCoverImagePosition;
  const coverAlignment = isFront ? settings.frontCoverAlignment : settings.backCoverAlignment;
  const coverShowDedication = isFront
    ? settings.frontCoverShowDedication
    : settings.backCoverShowDedication;
  const coverDedication = isFront ? settings.frontCoverDedication : settings.backCoverDedication;

  const isCustom = coverType === 'custom';

  const displayTitle =
    isCustom && coverTitle?.trim() ? coverTitle.trim() : coverTitle?.trim() || title || 'SONGBOOK';

  const { displayUrl, qrTarget } = resolveCoverUrl({
    isCustom,
    customUrl: coverUrl,
    customQrUrl: coverQrUrl,
    songbookUrl: url,
    songbookShortUrl: shortUrl,
    songbookSlug: slug,
  });

  const subtitle = isCustom ? coverSubtitle?.trim() : undefined;
  const showQr = coverShowQr !== false;
  const showFooter = Boolean(coverShowFooter);
  const footerText =
    isCustom && coverFooterText !== undefined ? coverFooterText : coverFooterText || '';

  const customImage = coverCustomImage;
  const imagePosition = coverImagePosition || 'replace-qr';
  const alignment = coverAlignment || 'center';

  const pageMetrics = getLogicalPageMetrics(settings);
  const isLandscape = pageMetrics.logicalOrientation === 'landscape';
  const minEdgeMm = Math.min(pageMetrics.logicalWidthMm, pageMetrics.logicalHeightMm);
  const coverScale = Math.min(1.42, Math.max(0.62, minEdgeMm / 210));

  useEffect(() => {
    if (!showQr || !qrTarget) {
      setQrCodeDataUrl(null);
      return;
    }

    let cancelled = false;
    // Keep the QR encoder out of the initial app bundle; load it only when a
    // visible cover actually needs a QR code.
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(qrTarget, {
          width: 400,
          margin: 1,
          color: {
            dark: '#18181B',
            light: '#FFFFFF',
          },
        }),
      )
      .then((dataUrl) => {
        if (!cancelled) {
          setQrCodeDataUrl(dataUrl);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(
            `Failed to generate QR code for ${isFront ? 'cover' : 'back cover'}:`,
            err,
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [qrTarget, showQr, isFront]);

  const qrSizePx = Math.round((isLandscape ? 160 : 225) * coverScale);
  const titleFontPx = Math.round((isLandscape ? 46 : 56) * coverScale);
  const subtitleFontPx = Math.round((isLandscape ? 16 : 19) * coverScale);
  const urlFontPx = Math.round((isLandscape ? 14 : 16) * coverScale);
  const padPx = Math.round((isLandscape ? 26 : 36) * coverScale);
  const blockGapPx = Math.round((isLandscape ? 18 : 26) * coverScale);

  return (
    <div
      className="w-full h-full flex flex-col justify-between text-zinc-900 bg-white print:text-black print:bg-white select-none"
      style={{
        padding: `${padPx}px`,
        textAlign: alignment,
        fontFamily: settings.fontFamily || 'Inter, sans-serif',
      }}
    >
      <div
        className={`flex-1 flex flex-col justify-center ${alignment === 'center' ? 'items-center' : 'items-start'} my-auto`}
        style={{ gap: `${blockGapPx}px` }}
      >
        {customImage && imagePosition === 'above-title' && (
          <div className="max-w-xs mb-1 overflow-hidden rounded-xl shadow-xs">
            <img
              src={customImage}
              alt={isFront ? 'Cover Artwork' : 'Back Cover Artwork'}
              style={{ maxHeight: `${Math.round(130 * coverScale)}px` }}
              className="w-auto object-contain mx-auto"
            />
          </div>
        )}

        <div className="w-full max-w-4xl px-2">
          <h1
            className="font-black uppercase tracking-tight leading-tight text-zinc-900 print:text-black"
            style={{
              fontSize: `${titleFontPx}px`,
              ...(settings.titleColor ? { color: settings.titleColor } : {}),
            }}
          >
            {displayTitle}
          </h1>

          {subtitle && (
            <p
              className="mt-2 font-medium opacity-80 max-w-2xl mx-auto leading-snug"
              style={{ fontSize: `${subtitleFontPx}px` }}
            >
              {subtitle}
            </p>
          )}

          {coverShowDedication !== false && coverDedication?.trim() && (
            <div
              className="mt-4 mb-2 max-w-xl mx-auto px-4 py-2.5 rounded-lg bg-black/5 border border-black/10 italic font-serif opacity-90 leading-relaxed shadow-2xs"
              style={{ fontSize: `${Math.round(15 * coverScale)}px` }}
            >
              &ldquo;{coverDedication.trim()}&rdquo;
            </div>
          )}

          {displayUrl && (
            <div
              className={`flex items-center gap-2 ${alignment === 'center' ? 'justify-center' : 'justify-start'} font-medium opacity-80 mt-2.5`}
              style={{ fontSize: `${urlFontPx}px` }}
            >
              <BookIcon className="w-4 h-4 shrink-0 opacity-80" />
              <span className="tracking-wide">{displayUrl}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center justify-center pt-1">
          {customImage && (imagePosition === 'replace-qr' || !showQr) ? (
            <div className="p-3 bg-white rounded-2xl shadow-sm border border-black/5 print:border-none print:shadow-none print:bg-transparent">
              <img
                src={customImage}
                alt={isFront ? 'Custom Cover Art' : 'Custom Back Cover Art'}
                style={{ width: `${qrSizePx}px`, height: `${qrSizePx}px` }}
                className="object-contain rounded-lg"
              />
            </div>
          ) : (
            showQr &&
            qrCodeDataUrl && (
              <div className="p-3 bg-white rounded-2xl shadow-sm border border-black/5 print:border-none print:shadow-none print:bg-transparent transition-transform hover:scale-[1.02]">
                <img
                  src={qrCodeDataUrl}
                  alt={`QR Code to ${qrTarget}`}
                  style={{ width: `${qrSizePx}px`, height: `${qrSizePx}px`, mixBlendMode: 'multiply' }}
                  className="object-contain"
                />
              </div>
            )
          )}

          {customImage && imagePosition === 'below-qr' && showQr && (
            <div className="mt-3 overflow-hidden rounded-lg shadow-xs">
              <img
                src={customImage}
                alt={isFront ? 'Cover Graphic' : 'Back Cover Graphic'}
                style={{ maxHeight: `${Math.round(88 * coverScale)}px` }}
                className="w-auto object-contain mx-auto"
              />
            </div>
          )}
        </div>
      </div>

      {showFooter && footerText && (
        <div
          className={`w-full max-w-3xl ${alignment === 'center' ? 'mx-auto text-center' : 'text-left'} space-y-3 pt-4 shrink-0`}
        >
          <div
            className="h-px w-full bg-current opacity-20 my-2"
            style={{
              borderColor: settings.separatorLineColor || '#a1a1aa',
            }}
          />
          <p
            className="leading-relaxed opacity-75 max-w-2xl mx-auto whitespace-pre-line"
            style={{ fontSize: `${Math.max(9, Math.round(11.5 * coverScale))}px` }}
          >
            {footerText}
          </p>
        </div>
      )}
    </div>
  );
}
