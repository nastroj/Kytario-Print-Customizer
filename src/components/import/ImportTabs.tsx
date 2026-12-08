import React from 'react';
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

/**
 * GitHub Primer style tabs for selecting the songbook import method.
 */
export function ImportTabs({ activeTab, onTabChange }: ImportTabsProps) {
  const tabs = [
    { id: 'url' as const, label: 'Kytario URL', icon: GlobeIcon, panelId: 'import-panel-url' },
    { id: 'paste' as const, label: 'Paste JSON', icon: PasteIcon, panelId: 'import-panel-paste' },
    { id: 'upload' as const, label: 'File / ZIP', icon: FileZipIcon, panelId: 'import-panel-upload' },
  ];

  return (
    <nav
      aria-label="Songbook import method"
      className="flex border-b border-[#d0d7de] w-full"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`import-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={tab.panelId}
            onClick={() => onTabChange(tab.id)}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-all cursor-pointer select-none ${
              isActive
                ? 'border-[#0969da] text-[#1f2328] font-semibold bg-white'
                : 'border-transparent text-[#656d76] hover:text-[#1f2328] hover:border-[#d0d7de] bg-transparent'
            }`}
          >
            <Icon size={16} className={isActive ? 'text-[#0969da]' : 'text-[#656d76]'} />
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
