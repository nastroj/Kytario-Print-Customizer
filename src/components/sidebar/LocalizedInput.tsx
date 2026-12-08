import React, { useState, useEffect, useRef, useCallback } from 'react';

export interface LocalizedInputProps {
  id?: string;
  value?: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  title?: string;
  disabled?: boolean;
  type?: 'text' | 'url' | 'search' | 'email';
  debounceMs?: number;
  ariaLabel?: string;
}

export const LocalizedInput = React.memo(function LocalizedInput({
  id,
  value,
  onChange,
  placeholder,
  className = '',
  title,
  disabled = false,
  type = 'text',
  debounceMs = 200,
  ariaLabel,
}: LocalizedInputProps) {
  const [localVal, setLocalVal] = useState<string>(value ?? '');
  const isFocusedRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestValRef = useRef<string>(value ?? '');

  useEffect(() => {
    latestValRef.current = value ?? '';
    if (!isFocusedRef.current) {
      setLocalVal(value ?? '');
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const flush = useCallback(
    (valToCommit: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (valToCommit !== latestValRef.current) {
        latestValRef.current = valToCommit;
        onChange(valToCommit);
      }
    },
    [onChange],
  );

  const handleChange = (nextVal: string) => {
    setLocalVal(nextVal);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      flush(nextVal);
    }, debounceMs);
  };

  return (
    <input
      id={id}
      type={type}
      value={localVal}
      onChange={(e) => handleChange(e.target.value)}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        flush(localVal);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          flush(localVal);
        }
      }}
      placeholder={placeholder}
      className={`w-full px-2.5 py-1.5 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] placeholder-[#8c959f] focus:border-[#0969da] focus:ring-1 focus:ring-[#0969da] focus:outline-none transition-colors shadow-2xs disabled:bg-[#f6f8fa] disabled:opacity-60 ${className}`}
      title={title}
      disabled={disabled}
      aria-label={ariaLabel || title || placeholder}
    />
  );
});

export interface LocalizedTextareaProps {
  id?: string;
  value?: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  title?: string;
  disabled?: boolean;
  rows?: number;
  debounceMs?: number;
  ariaLabel?: string;
}

export const LocalizedTextarea = React.memo(function LocalizedTextarea({
  id,
  value,
  onChange,
  placeholder,
  className = '',
  title,
  disabled = false,
  rows = 2,
  debounceMs = 250,
  ariaLabel,
}: LocalizedTextareaProps) {
  const [localVal, setLocalVal] = useState<string>(value ?? '');
  const isFocusedRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestValRef = useRef<string>(value ?? '');

  useEffect(() => {
    latestValRef.current = value ?? '';
    if (!isFocusedRef.current) {
      setLocalVal(value ?? '');
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const flush = useCallback(
    (valToCommit: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (valToCommit !== latestValRef.current) {
        latestValRef.current = valToCommit;
        onChange(valToCommit);
      }
    },
    [onChange],
  );

  const handleChange = (nextVal: string) => {
    setLocalVal(nextVal);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      flush(nextVal);
    }, debounceMs);
  };

  return (
    <textarea
      id={id}
      rows={rows}
      value={localVal}
      onChange={(e) => handleChange(e.target.value)}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        flush(localVal);
      }}
      placeholder={placeholder}
      className={`w-full px-2.5 py-1.5 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] placeholder-[#8c959f] focus:border-[#0969da] focus:ring-1 focus:ring-[#0969da] focus:outline-none transition-colors shadow-2xs resize-none disabled:bg-[#f6f8fa] disabled:opacity-60 ${className}`}
      title={title}
      disabled={disabled}
      aria-label={ariaLabel || title || placeholder}
    />
  );
});
