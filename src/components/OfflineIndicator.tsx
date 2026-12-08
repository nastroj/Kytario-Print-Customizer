import React from 'react';
import { CloudOfflineIcon } from '@primer/octicons-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      id="pwa-offline-indicator"
      className="fixed left-4 z-50 flex items-center gap-2.5 rounded-md bg-white text-[#1f2328] px-3.5 py-2 text-xs font-medium shadow-lg border border-[#d0d7de] animate-in fade-in slide-in-from-bottom-2 duration-200"
      style={{ bottom: 'max(1rem, calc(0.75rem + env(safe-area-inset-bottom, 0px)))' }}
    >
      <CloudOfflineIcon size={16} className="text-[#0969da] shrink-0" />
      <span>Offline Mode — Cached songbooks and templates available</span>
    </div>
  );
};
