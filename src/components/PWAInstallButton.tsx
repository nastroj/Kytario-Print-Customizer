import React, { useState } from 'react';
import { Button } from '@primer/react';
import {
  DownloadIcon,
  ShareIcon,
  PlusCircleIcon,
  XIcon,
  DeviceMobileIcon,
} from '@primer/octicons-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'sidebar' | 'minimal';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'primary',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const renderButton = () => {
    if (variant === 'sidebar') {
      return (
        <Button
          id="pwa-install-sidebar-btn"
          variant="default"
          size="medium"
          leadingVisual={() => <DownloadIcon size={16} />}
          onClick={handleClick}
          className={`w-full justify-between ${className}`}
          title={isIOS ? 'Install on iOS' : 'Install Kytario App'}
        >
          <span>{isIOS ? 'Install on iOS' : 'Install App (PWA)'}</span>
        </Button>
      );
    }

    if (variant === 'minimal') {
      return (
        <Button
          id="pwa-install-minimal-btn"
          variant="invisible"
          size="small"
          leadingVisual={() => <DownloadIcon size={14} />}
          onClick={handleClick}
          className={className}
          title="Install as Progressive Web App"
        >
          Install
        </Button>
      );
    }

    return (
      <Button
        id="pwa-install-primary-btn"
        variant="default"
        size="medium"
        leadingVisual={() => <DownloadIcon size={16} />}
        onClick={handleClick}
        className={className}
      >
        {isIOS ? 'Install on iOS' : 'Install App'}
      </Button>
    );
  };

  return (
    <>
      {renderButton()}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-ios-modal-title"
          className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-150"
        >
          <div
            id="pwa-ios-modal-content"
            onClick={(e) => e.stopPropagation()}
            className="w-[94vw] max-w-sm p-5 rounded-xl bg-white text-[#1f2328] border border-[#d0d7de] shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-[#ddf4ff] border border-[#54aeff]/40 flex items-center justify-center text-[#0969da]">
                  <DeviceMobileIcon size={18} />
                </div>
                <div>
                  <h3 id="pwa-ios-modal-title" className="text-sm font-semibold text-[#1f2328]">
                    Install Kytario
                  </h3>
                  <p className="text-[11px] font-normal text-[#656d76]">
                    Add to iPhone or iPad Home Screen
                  </p>
                </div>
              </div>
              <Button
                variant="invisible"
                size="small"
                leadingVisual={() => <XIcon size={16} />}
                aria-label="Close"
                onClick={() => setShowIOSGuide(false)}
              />
            </div>

            <ol className="space-y-3 text-xs text-[#1f2328] pt-1">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f6f8fa] border border-[#d0d7de] text-[11px] font-bold text-[#1f2328]">
                  1
                </span>
                <span className="leading-relaxed text-[#656d76]">
                  Tap the{' '}
                  <strong className="text-[#1f2328] inline-flex items-center gap-1 font-semibold">
                    <ShareIcon size={14} className="inline text-[#0969da]" /> Share
                  </strong>{' '}
                  button in Safari&apos;s navigation bar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f6f8fa] border border-[#d0d7de] text-[11px] font-bold text-[#1f2328]">
                  2
                </span>
                <span className="leading-relaxed text-[#656d76]">
                  Scroll down the menu and tap{' '}
                  <strong className="text-[#1f2328] inline-flex items-center gap-1 font-semibold">
                    <PlusCircleIcon size={14} className="inline text-[#1f2328]" /> Add to Home Screen
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f6f8fa] border border-[#d0d7de] text-[11px] font-bold text-[#1f2328]">
                  3
                </span>
                <span className="leading-relaxed text-[#656d76]">
                  Tap <strong className="text-[#1f2328] font-semibold">Add</strong> in the top right to launch
                  Kytario with full-screen offline access.
                </span>
              </li>
            </ol>

            <div className="pt-2 border-t border-[#d0d7de]">
              <Button variant="primary" onClick={() => setShowIOSGuide(false)} className="w-full">
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
