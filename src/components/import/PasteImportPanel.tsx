import { CheckCircle2, Loader2 } from 'lucide-react';

interface PasteImportPanelProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isProcessing: boolean;
}

/**
 * Paste-JSON import panel with an accessible labelled textarea and a
 * live character-count hint.
 */
export function PasteImportPanel({
  value,
  onChange,
  onSubmit,
  isProcessing,
}: PasteImportPanelProps) {
  const isEmpty = value.trim().length === 0;

  return (
    <div className="space-y-3 py-2" role="group" aria-label="Paste songbook JSON">
      <label htmlFor="paste-json-input" className="sr-only">
        Kytario songbook JSON payload
      </label>
      <textarea
        id="paste-json-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Paste your Kytario songbook JSON payload here..."
        rows={7}
        disabled={isProcessing}
        aria-describedby="paste-json-help"
        className="w-full rounded-2xl border border-stone-300/80 p-3.5 text-xs font-mono focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600 resize-none bg-[#FAF8F5] text-stone-900 disabled:opacity-60 transition-all"
      />
      <p id="paste-json-help" className="text-[11px] text-stone-500 ml-1" aria-live="polite">
        {value.length > 0
          ? `${value.length.toLocaleString()} characters pasted`
          : 'Copy the JSON from kytario.com and paste it above.'}
      </p>
      <button
        type="button"
        onClick={onSubmit}
        disabled={isProcessing || isEmpty}
        aria-busy={isProcessing}
        className={`w-full text-[#FAF8F5] text-xs sm:text-sm font-bold py-3 rounded-2xl transition-all flex items-center justify-center gap-2 shadow-sm min-h-[46px] cursor-pointer ${
          isProcessing || isEmpty
            ? 'bg-stone-800 pointer-events-none opacity-70'
            : 'bg-[#1C1917] hover:bg-stone-800 active:bg-stone-950'
        }`}
      >
        {isProcessing ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#FAF8F5]" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-amber-400" aria-hidden="true" />
        )}
        <span>{isProcessing ? 'Processing Songbook...' : 'Load Pasted Songbook'}</span>
      </button>
    </div>
  );
}
