import React, { useCallback } from 'react';
import { Button, Flash, Spinner } from '@primer/react';
import {
  GlobeIcon,
  LinkExternalIcon,
  PasteIcon,
  GearIcon,
} from '@primer/octicons-react';
import type { KytarioErrorDetails } from '../../utils/api';

interface UrlImportPanelProps {
  url: string;
  onUrlChange: (url: string) => void;
  onSubmit: () => void;
  onBlurNormalize: () => void;
  isProcessing: boolean;
  fetchDetails: KytarioErrorDetails | null;
  showProxyConfig: boolean;
  onToggleProxyConfig: () => void;
  proxyInput: string;
  onProxyInputChange: (value: string) => void;
  onSaveProxyAndRetry: () => void;
  onClearProxy: () => void;
  onSwitchToPasteTab: () => void;
}

/**
 * Import-from-Kytario-URL panel built with GitHub Primer components and styling.
 */
export function UrlImportPanel({
  url,
  onUrlChange,
  onSubmit,
  onBlurNormalize,
  isProcessing,
  fetchDetails,
  showProxyConfig,
  onToggleProxyConfig,
  proxyInput,
  onProxyInputChange,
  onSaveProxyAndRetry,
  onClearProxy,
  onSwitchToPasteTab,
}: UrlImportPanelProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && !isProcessing) {
        e.preventDefault();
        onSubmit();
      }
    },
    [isProcessing, onSubmit],
  );

  return (
    <div className="space-y-3" role="group" aria-label="Import from Kytario URL">
      <div>
        <label htmlFor="kytario-url-input" className="block text-xs font-semibold text-[#1f2328] mb-1">
          Kytario songbook link or code
        </label>
        <p className="text-xs text-[#656d76] mb-2 leading-relaxed">
          Paste a public Kytario link or short code and press Enter to import.
        </p>
        <input
          id="kytario-url-input"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={url}
          onChange={(e) => onUrlChange(e.target.value.toLowerCase())}
          onBlur={onBlurNormalize}
          onKeyDown={handleKeyDown}
          placeholder="https://kytario.com/... or songbook code"
          disabled={isProcessing}
          aria-busy={isProcessing}
          className="w-full text-xs sm:text-sm border border-[#d0d7de] rounded-md px-3 py-2 bg-white text-[#1f2328] placeholder-[#8c959f] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da] disabled:opacity-60"
        />
      </div>

      <Button
        type="button"
        variant="primary"
        size="medium"
        onClick={onSubmit}
        disabled={isProcessing}
        aria-busy={isProcessing}
        leadingVisual={isProcessing ? () => <Spinner size="small" /> : () => <GlobeIcon size={16} />}
        className="w-full"
      >
        {isProcessing ? 'Fetching Data...' : 'Import from Kytario'}
      </Button>

      {fetchDetails && (
        <div
          className="mt-3 p-3 bg-[#f6f8fa] border border-[#d0d7de] rounded-md space-y-2.5 text-left"
          role="alert"
        >
          <Flash variant="warning">
            <span className="font-semibold block mb-0.5">Static hosting relay notice</span>
            Automatic import tried public CORS relays but could not fetch this songbook.
            Configure a Cloudflare Worker proxy or use the quick 2-step manual JSON import below.
          </Flash>

          <div className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2">
            <div className="text-xs font-semibold text-[#1f2328]">Quick 2-step import</div>
            <ol className="text-xs text-[#656d76] list-decimal list-inside space-y-1.5 leading-relaxed">
              <li>
                Open the songbook JSON data directly in your browser:
                <div className="mt-1">
                  <a
                    href={fetchDetails.apiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#ddf4ff] text-[#0969da] rounded-md border border-[#54aeff]/40 font-mono text-[11px] font-semibold hover:bg-[#b6e3ff] transition-colors"
                  >
                    <span>Open {fetchDetails.token} JSON Data</span>
                    <LinkExternalIcon size={14} aria-hidden="true" />
                  </a>
                </div>
              </li>
              <li>
                Press{' '}
                <kbd className="px-1.5 py-0.5 bg-[#f6f8fa] border border-[#d0d7de] rounded font-mono text-[10px] font-semibold text-[#1f2328]">
                  Ctrl+A
                </kbd>{' '}
                then{' '}
                <kbd className="px-1.5 py-0.5 bg-[#f6f8fa] border border-[#d0d7de] rounded font-mono text-[10px] font-semibold text-[#1f2328]">
                  Ctrl+C
                </kbd>{' '}
                to copy all text.
              </li>
              <li>
                Switch to the{' '}
                <button
                  type="button"
                  onClick={onSwitchToPasteTab}
                  className="text-[#0969da] font-semibold underline cursor-pointer"
                >
                  Paste JSON tab
                </button>{' '}
                and press{' '}
                <kbd className="px-1.5 py-0.5 bg-[#f6f8fa] border border-[#d0d7de] rounded font-mono text-[10px] font-semibold text-[#1f2328]">
                  Ctrl+V
                </kbd>
                .
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap gap-2 pt-0.5">
            <a
              href={fetchDetails.apiUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1f883d] text-white hover:bg-[#1a7f37] transition-colors shadow-sm"
            >
              <LinkExternalIcon size={14} />
              <span>1. Open JSON Tab</span>
            </a>
            <Button
              type="button"
              variant="default"
              size="medium"
              leadingVisual={() => <PasteIcon size={14} />}
              onClick={onSwitchToPasteTab}
              className="flex-1 min-w-[130px]"
            >
              2. Go to Paste Tab
            </Button>
          </div>

          <div className="pt-2 border-t border-[#d0d7de]">
            <Button
              type="button"
              variant="invisible"
              size="small"
              leadingVisual={() => <GearIcon size={14} />}
              onClick={onToggleProxyConfig}
              aria-expanded={showProxyConfig}
              aria-controls="proxy-config-panel"
              className="w-full justify-between"
            >
              <span>Configure Cloudflare Worker Proxy ({showProxyConfig ? 'Hide' : 'Set URL'})</span>
            </Button>
            {showProxyConfig && (
              <div
                id="proxy-config-panel"
                className="mt-2 p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] text-xs space-y-2"
              >
                <p className="text-[#656d76] leading-relaxed text-[11px]">
                  Enter your Cloudflare Worker URL (e.g.{' '}
                  <code className="bg-[#f6f8fa] px-1 py-0.5 rounded text-[#1f2328] font-mono border border-[#d0d7de]">
                    https://kytario-proxy.workers.dev
                  </code>
                  ):
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="proxy-url-input"
                    type="url"
                    aria-label="Custom proxy URL"
                    value={proxyInput}
                    onChange={(e) => onProxyInputChange(e.target.value)}
                    placeholder="https://kytario-proxy.workers.dev"
                    className="flex-1 text-xs border border-[#d0d7de] rounded-md px-2.5 py-1.5 bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da]"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    onClick={onSaveProxyAndRetry}
                    className="shrink-0"
                  >
                    Save &amp; Retry
                  </Button>
                </div>
                {proxyInput && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="invisible"
                      size="small"
                      onClick={onClearProxy}
                    >
                      Reset to default
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
