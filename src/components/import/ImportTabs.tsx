import React, { useCallback } from 'react';
import {
  GlobeIcon,
  PasteIcon,
  FileZipIcon,
} from '@primer/octicons-react';

export type ImportTabId = 'url' | 'paste' | 'upload';

interface ImportTabsProps {
  activeTab: ImportTabId;
  onTabChange: (tab: ImportTabId) => void;
}

const IMPORT_TABS = [
  { id: 'url' as const, label: 'Kytario URL', icon: GlobeIcon, panelId: 'import-panel-url' },
  { id: 'paste' as const, label: 'Paste JSON', icon: PasteIcon, panelId: 'import-panel-paste' },
  { id: 'upload' as const, label: 'File / ZIP', icon: FileZipIcon, panelId: 'import-panel-upload' },
];

/**
 * Clean GitHub Primer underline tab navigation for selecting the songbook import method.
 * Equal-width items fit cleanly on narrow mobile viewports without overflow or horizontal scroll.
 */
export function ImportTabs({ activeTab, onTabChange }: ImportTabsProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      let nextIndex: number | null = null;
      if (e.key === 'ArrowRight') {
        nextIndex = (index + 1) % IMPORT_TABS.length;
      } else if (e.key === 'ArrowLeft') {
        nextIndex = (index - 1 + IMPORT_TABS.length) % IMPORT_TABS.length;
      } else if (e.key === 'Home') {
        nextIndex = 0;
      } else if (e.key === 'End') {
        nextIndex = IMPORT_TABS.length - 1;
      }

      if (nextIndex !== null) {
        e.preventDefault();
        const nextTab = IMPORT_TABS[nextIndex];
        onTabChange(nextTab.id);
        document.getElementById(`import-tab-${nextTab.id}`)?.focus();
      }
    },
    [onTabChange],
  );

  return (
    <div className="border-b border-[#d0d7de]">
      <div
        role="tablist"
        aria-label="Songbook import method"
        className="flex w-full -mb-px"
      >
        {IMPORT_TABS.map((tab, index) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`import-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={tab.panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onTabChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={`relative flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2.5 text-xs sm:text-sm rounded-t-md transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0969da] ${
                isSelected
                  ? 'font-semibold text-[#1f2328]'
                  : 'font-normal text-[#656d76] hover:text-[#1f2328] hover:bg-[#f6f8fa]'
              }`}
            >
              <Icon
                size={15}
                aria-hidden="true"
                className={`shrink-0 transition-colors ${
                  isSelected ? 'text-[#1f2328]' : 'text-[#656d76]'
                }`}
              />
              <span className="truncate">{tab.label}</span>
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#fd8c73] rounded-full"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
