import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { PrintSettings } from '../types';
import { Book } from 'lucide-react';
import { resolveCoverUrl } from '../utils';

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
  const isLandscape = settings.orientation === 'landscape';

  useEffect(() => {
    if (!showQr || !qrTarget) {
      setQrCodeDataUrl(null);
      return;
    }

    let cancelled = false;
    QRCode.toDataURL(qrTarget, {
      width: 400,
      margin: 1,
      color: {
        dark: '#18181B',
        light: '#FFFFFF',
      },
    })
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

  const qrSizeClass = isLandscape
    ? 'w-32 h-32 sm:w-36 sm:h-36 md:w-40 md:h-40'
    : 'w-44 h-44 sm:w-52 sm:h-52 md:w-60 md:h-60';

  const titleSizeClass = isLandscape
    ? 'text-3xl sm:text-4xl md:text-5xl'
    : 'text-4xl sm:text-5xl md:text-6xl';

  return (
    <div
      className="w-full h-full flex flex-col justify-between p-6 sm:p-8 md:p-10 text-zinc-900 bg-white print:text-black print:bg-white select-none"
      style={{
        textAlign: alignment,
        fontFamily: settings.fontFamily || 'Inter, sans-serif',
      }}
    >
      <div
        className={`flex-1 flex flex-col justify-center ${alignment === 'center' ? 'items-center' : 'items-start'} ${isLandscape ? 'space-y-4 md:space-y-6' : 'space-y-6 md:space-y-8'} my-auto`}
      >
        {customImage && imagePosition === 'above-title' && (
          <div className="max-w-xs max-h-28 sm:max-h-36 mb-2 overflow-hidden rounded-xl shadow-xs">
            <img
              src={customImage}
              alt={isFront ? 'Cover Artwork' : 'Back Cover Artwork'}
              className="max-h-28 sm:max-h-36 w-auto object-contain mx-auto"
            />
          </div>
        )}

        <div className="w-full max-w-4xl px-2">
          <h1
            className={`${titleSizeClass} font-black uppercase tracking-tight leading-tight text-zinc-900 print:text-black`}
            style={settings.titleColor ? { color: settings.titleColor } : {}}
          >
            {displayTitle}
          </h1>

          {subtitle && (
            <p className="mt-2 text-base sm:text-lg md:text-xl font-medium opacity-80 max-w-2xl mx-auto leading-snug">
              {subtitle}
            </p>
          )}

          {coverShowDedication !== false && coverDedication?.trim() && (
            <div className="mt-4 mb-2 max-w-xl mx-auto px-4 py-2.5 rounded-lg bg-black/5 border border-black/10 italic text-sm sm:text-base font-serif opacity-90 leading-relaxed shadow-2xs">
              &ldquo;{coverDedication.trim()}&rdquo;
            </div>
          )}

          {displayUrl && (
            <div
              className={`flex items-center gap-2 ${alignment === 'center' ? 'justify-center' : 'justify-start'} text-sm sm:text-base font-medium opacity-80 mt-2.5`}
            >
              <Book className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 opacity-80" />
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
                className={`${qrSizeClass} object-contain rounded-lg`}
              />
            </div>
          ) : (
            showQr &&
            qrCodeDataUrl && (
              <div className="p-3 sm:p-4 bg-white rounded-2xl shadow-sm border border-black/5 print:border-none print:shadow-none print:bg-transparent transition-transform hover:scale-[1.02]">
                <img
                  src={qrCodeDataUrl}
                  alt={`QR Code to ${qrTarget}`}
                  className={`${qrSizeClass} object-contain`}
                  style={{ mixBlendMode: 'multiply' }}
                />
              </div>
            )
          )}

          {customImage && imagePosition === 'below-qr' && showQr && (
            <div className="mt-3 max-h-20 sm:max-h-24 overflow-hidden rounded-lg shadow-xs">
              <img
                src={customImage}
                alt={isFront ? 'Cover Graphic' : 'Back Cover Graphic'}
                className="max-h-20 sm:max-h-24 w-auto object-contain mx-auto"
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
          <p className="text-[11px] sm:text-xs leading-relaxed opacity-75 max-w-2xl mx-auto whitespace-pre-line">
            {footerText}
          </p>
        </div>
      )}
    </div>
  );
}
