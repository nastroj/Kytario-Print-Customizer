import React, { useId } from 'react';
import { ToggleSwitch } from '@primer/react';

export interface MaterialToggleProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

/**
 * GitHub Primer Toggle Switch wrapper preserving compact alignment and click-isolation
 * inside interactive card headers.
 */
export const MaterialToggle = React.memo(function MaterialToggle({
  id,
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  className = '',
}: MaterialToggleProps) {
  const generatedId = useId();
  const labelId = id || `toggle-label-${generatedId.replace(/:/g, '')}`;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`shrink-0 inline-flex items-center ${className}`}
    >
      <span id={labelId} className="sr-only">
        {ariaLabel || 'Toggle setting'}
      </span>
      <ToggleSwitch
        aria-labelledby={labelId}
        checked={checked}
        disabled={disabled}
        onChange={(nextChecked) => {
          if (!disabled) {
            onChange(nextChecked);
          }
        }}
        size="small"
      />
    </div>
  );
});
