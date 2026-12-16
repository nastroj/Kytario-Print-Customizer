import React from 'react';
import { Button, Spinner } from '@primer/react';
import { CheckCircleIcon } from '@primer/octicons-react';

interface PasteImportPanelProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isProcessing: boolean;
}

/**
 * Paste-JSON import panel using GitHub Primer components and styling.
 */
export function PasteImportPanel({
  value,
  onChange,
  onSubmit,
  isProcessing,
}: PasteImportPanelProps) {
  const isEmpty = value.trim().length === 0;

  return (
    <div className="space-y-3" role="group" aria-label="Paste songbook JSON">
      <div>
        <label htmlFor="paste-json-input" className="block text-xs font-semibold text-[#1f2328] mb-1">
          Kytario songbook JSON payload
        </label>
        <p className="text-xs text-[#656d76] mb-2 leading-relaxed">
          {value.length > 0
            ? `${value.length.toLocaleString()} characters pasted`
            : 'Copy the songbook JSON from kytario.com and paste it below.'}
        </p>
        <textarea
          id="paste-json-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste your Kytario songbook JSON payload here..."
          rows={6}
          disabled={isProcessing}
          className="w-full font-mono text-xs border border-[#d0d7de] rounded-md p-3 bg-white text-[#1f2328] placeholder-[#8c959f] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da] disabled:opacity-60 resize-none"
        />
      </div>

      <Button
        type="button"
        variant="primary"
        size="medium"
        onClick={onSubmit}
        disabled={isProcessing || isEmpty}
        aria-busy={isProcessing}
        leadingVisual={isProcessing ? () => <Spinner size="small" /> : () => <CheckCircleIcon size={16} />}
        className="w-full"
      >
        {isProcessing ? 'Processing Songbook...' : 'Load Pasted Songbook'}
      </Button>
    </div>
  );
}
