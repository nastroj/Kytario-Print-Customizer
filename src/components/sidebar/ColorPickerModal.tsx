import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@primer/react';
import {
  XIcon,
  CheckIcon,
  CopyIcon,
  SyncIcon,
} from '@primer/octicons-react';
import {
  PRINT_COLOR_PRESETS,
  addRecentColor,
  clamp,
  getContrastTextColor,
  getRecentColors,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  normalizeHex,
  rgbToHex,
  rgbToHsv,
  type HsvColor,
} from '../../utils/colorUtils';

export interface ColorPickerModalProps {
  isOpen: boolean;
  title: string;
  value: string;
  defaultColor?: string;
  onConfirm: (hex: string) => void;
  onCancel: () => void;
}

type ChannelMode = 'rgb' | 'hsv';

/**
 * GitHub Primer Color Picker Dialog with 2D Saturation/Value spectrum, Hue slider,
 * RGB/HSV numeric inputs, print palette swatches, and recent colors.
 */
export function ColorPickerModal({
  isOpen,
  title,
  value,
  defaultColor,
  onConfirm,
  onCancel,
}: ColorPickerModalProps) {
  const initialHex = normalizeHex(value) ?? '#1f2328';
  const normalizedDefault = defaultColor ? normalizeHex(defaultColor) : null;

  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(initialHex));
  const [selectedHex, setSelectedHex] = useState<string>(initialHex);
  const [hexInput, setHexInput] = useState<string>(initialHex.slice(1).toUpperCase());
  const [channelMode, setChannelMode] = useState<ChannelMode>('rgb');
  const [recentColors, setRecentColors] = useState<string[]>(() => getRecentColors());
  const [copied, setCopied] = useState(false);
  const [isDraggingSpectrum, setIsDraggingSpectrum] = useState(false);
  const [isDraggingHue, setIsDraggingHue] = useState(false);

  const spectrumRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const startHex = normalizeHex(value) ?? '#1f2328';
      setHsv(hexToHsv(startHex));
      setSelectedHex(startHex);
      setHexInput(startHex.slice(1).toUpperCase());
      setRecentColors(getRecentColors());
      setCopied(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, value]);

  const currentHex = selectedHex;
  const currentRgb = hexToRgb(currentHex);

  const applyHsv = useCallback((next: HsvColor) => {
    const clampedHsv: HsvColor = {
      h: ((Math.round(next.h) % 360) + 360) % 360,
      s: clamp(Math.round(next.s), 0, 100),
      v: clamp(Math.round(next.v), 0, 100),
    };
    const nextHex = hsvToHex(clampedHsv.h, clampedHsv.s, clampedHsv.v);
    setHsv(clampedHsv);
    setSelectedHex(nextHex);
    setHexInput(nextHex.slice(1).toUpperCase());
  }, []);

  const applyHex = useCallback((hex: string) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    setHsv((prev) => {
      const next = hexToHsv(norm);
      if (next.s === 0) {
        return { h: prev.h, s: 0, v: next.v };
      }
      return next;
    });
    setSelectedHex(norm);
    setHexInput(norm.slice(1).toUpperCase());
  }, []);

  const updateSpectrumFromClientPos = useCallback((clientX: number, clientY: number) => {
    const el = spectrumRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clamp((clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((clientY - rect.top) / rect.height, 0, 1);
    setHsv((prev) => {
      const next: HsvColor = {
        h: prev.h,
        s: Math.round(x * 100),
        v: Math.round((1 - y) * 100),
      };
      const nextHex = hsvToHex(next.h, next.s, next.v);
      setSelectedHex(nextHex);
      setHexInput(nextHex.slice(1).toUpperCase());
      return next;
    });
  }, []);

  const handleSpectrumPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingSpectrum(true);
    updateSpectrumFromClientPos(e.clientX, e.clientY);
  };

  const handleSpectrumPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSpectrum) return;
    e.preventDefault();
    updateSpectrumFromClientPos(e.clientX, e.clientY);
  };

  const handleSpectrumPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSpectrum) return;
    setIsDraggingSpectrum(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleSpectrumKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    let handled = true;
    if (e.key === 'ArrowLeft') applyHsv({ ...hsv, s: hsv.s - step });
    else if (e.key === 'ArrowRight') applyHsv({ ...hsv, s: hsv.s + step });
    else if (e.key === 'ArrowUp') applyHsv({ ...hsv, v: hsv.v + step });
    else if (e.key === 'ArrowDown') applyHsv({ ...hsv, v: hsv.v - step });
    else handled = false;
    if (handled) e.preventDefault();
  };

  const updateHueFromClientPos = useCallback((clientX: number) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const nextHue = Math.round(ratio * 359);
    setHsv((prev) => {
      const next: HsvColor = { ...prev, h: nextHue };
      const nextHex = hsvToHex(next.h, next.s, next.v);
      setSelectedHex(nextHex);
      setHexInput(nextHex.slice(1).toUpperCase());
      return next;
    });
  }, []);

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingHue(true);
    updateHueFromClientPos(e.clientX);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingHue) return;
    e.preventDefault();
    updateHueFromClientPos(e.clientX);
  };

  const handleHuePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingHue) return;
    setIsDraggingHue(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleHueKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 15 : 3;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      applyHsv({ ...hsv, h: (hsv.h - step + 360) % 360 });
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      applyHsv({ ...hsv, h: (hsv.h + step) % 360 });
    }
  };

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
    setHexInput(raw.toUpperCase());
    if (raw.length === 6) {
      const norm = normalizeHex(raw);
      if (norm) {
        setSelectedHex(norm);
        setHsv((prev) => {
          const next = hexToHsv(norm);
          return next.s === 0 ? { h: prev.h, s: 0, v: next.v } : next;
        });
      }
    }
  };

  const commitHexInput = () => {
    const norm = normalizeHex(hexInput);
    if (norm) {
      applyHex(norm);
    } else {
      setHexInput(currentHex.slice(1).toUpperCase());
    }
  };

  const handleRgbChannelChange = (channel: 'r' | 'g' | 'b', rawVal: string) => {
    const cleaned = rawVal.replace(/\D/g, '');
    const parsed = cleaned === '' ? 0 : clamp(parseInt(cleaned, 10), 0, 255);
    const nextRgb = { ...currentRgb, [channel]: parsed };
    const nextHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
    setHsv((prev) => (nextHsv.s === 0 ? { h: prev.h, s: 0, v: nextHsv.v } : nextHsv));
    setSelectedHex(nextHex);
    setHexInput(nextHex.slice(1).toUpperCase());
  };

  const handleHsvChannelChange = (channel: 'h' | 's' | 'v', rawVal: string) => {
    const cleaned = rawVal.replace(/\D/g, '');
    const maxVal = channel === 'h' ? 360 : 100;
    const parsed = cleaned === '' ? 0 : clamp(parseInt(cleaned, 10), 0, maxVal);
    applyHsv({ ...hsv, [channel]: channel === 'h' ? parsed % 360 : parsed });
  };

  const handleCopyHex = async () => {
    try {
      await navigator.clipboard.writeText(currentHex.toUpperCase());
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  const handleConfirm = () => {
    const finalHex = normalizeHex(hexInput) ?? currentHex;
    addRecentColor(finalHex);
    onConfirm(finalHex);
  };

  if (!isOpen) return null;

  const pureHueColor = `hsl(${hsv.h}, 100%, 50%)`;
  const contrastOnCurrent = getContrastTextColor(currentHex);
  const showDefaultReset = Boolean(normalizedDefault && normalizedDefault !== currentHex);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="color-picker-modal-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden animate-in fade-in duration-150"
    >
      <div
        data-color-picker-modal="true"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className="w-[95vw] max-w-[380px] p-4 sm:p-5 rounded-xl bg-white text-[#1f2328] border border-[#d0d7de] shadow-2xl max-h-[92dvh] overflow-y-auto space-y-3"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#d0d7de] pb-3">
          <div className="min-w-0">
            <h3 id="color-picker-modal-title" className="text-sm font-semibold text-[#1f2328] truncate leading-tight">
              {title}
            </h3>
            <p className="text-[11px] font-normal text-[#656d76] mt-0.5">
              Pick a color or enter HEX / RGB / HSV
            </p>
          </div>
          <Button
            variant="invisible"
            size="small"
            leadingVisual={() => <XIcon size={16} />}
            aria-label="Close color picker"
            onClick={onCancel}
          />
        </div>

        {/* 1. 2D Saturation / Brightness Spectrum Square */}
        <div
          ref={spectrumRef}
          role="slider"
          tabIndex={0}
          aria-label="Color saturation and brightness"
          aria-valuetext={`Saturation ${hsv.s}%, Brightness ${hsv.v}%`}
          onPointerDown={handleSpectrumPointerDown}
          onPointerMove={handleSpectrumPointerMove}
          onPointerUp={handleSpectrumPointerUp}
          onPointerCancel={handleSpectrumPointerUp}
          onKeyDown={handleSpectrumKeyDown}
          className="relative w-full h-44 sm:h-48 rounded-md overflow-hidden border border-[#d0d7de] shadow-inner cursor-crosshair select-none touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0969da]"
          style={{ backgroundColor: pureHueColor }}
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))' }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' }}
          />
          <div
            className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.35)] transition-transform duration-75 ${
              isDraggingSpectrum ? 'w-7 h-7 scale-110' : 'w-6 h-6'
            }`}
            style={{
              left: `${hsv.s}%`,
              top: `${100 - hsv.v}%`,
              backgroundColor: currentHex,
            }}
          />
        </div>

        {/* 2. Hue Rainbow Slider */}
        <div
          ref={hueRef}
          role="slider"
          tabIndex={0}
          aria-label="Hue"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={hsv.h}
          onPointerDown={handleHuePointerDown}
          onPointerMove={handleHuePointerMove}
          onPointerUp={handleHuePointerUp}
          onPointerCancel={handleHuePointerUp}
          onKeyDown={handleHueKeyDown}
          className="relative w-full h-7 flex items-center cursor-pointer select-none touch-none focus:outline-none"
        >
          <div
            className="w-full h-3.5 rounded-full border border-[#d0d7de] shadow-inner"
            style={{
              background:
                'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            }}
          />
          <div
            className={`absolute -translate-x-1/2 pointer-events-none rounded-full bg-white border border-[#8c959f] shadow-md flex items-center justify-center transition-transform duration-75 ${
              isDraggingHue ? 'w-7 h-7 scale-110' : 'w-6 h-6'
            }`}
            style={{ left: `${(hsv.h / 359) * 100}%` }}
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/10"
              style={{ backgroundColor: pureHueColor }}
            />
          </div>
        </div>

        {/* 3. Original vs. New Preview + #HEX Field */}
        <div className="flex items-stretch gap-2.5">
          <div className="flex rounded-md overflow-hidden border border-[#d0d7de] shrink-0 h-9 w-24">
            <button
              type="button"
              onClick={() => applyHex(initialHex)}
              title={`Original: ${initialHex.toUpperCase()} (tap to revert)`}
              className="flex-1 h-full relative cursor-pointer transition-opacity hover:opacity-90 flex items-center justify-center"
              style={{ backgroundColor: initialHex }}
            >
              <span
                className="text-[9px] font-bold tracking-tight uppercase opacity-80"
                style={{ color: getContrastTextColor(initialHex) }}
              >
                Old
              </span>
            </button>
            <div
              className="flex-1 h-full flex items-center justify-center border-l border-black/10"
              style={{ backgroundColor: currentHex }}
              title={`Selected: ${currentHex.toUpperCase()}`}
            >
              <span
                className="text-[9px] font-bold tracking-tight uppercase opacity-90"
                style={{ color: contrastOnCurrent }}
              >
                New
              </span>
            </div>
          </div>

          <div className="flex-1 flex items-center bg-[#f6f8fa] border border-[#d0d7de] rounded-md px-2.5 h-9 focus-within:border-[#0969da] focus-within:ring-1 focus-within:ring-[#0969da] focus-within:bg-white transition-all">
            <span className="text-xs font-bold text-[#656d76] select-none mr-1">#</span>
            <input
              type="text"
              value={hexInput}
              onChange={handleHexInputChange}
              onBlur={commitHexInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitHexInput();
                  e.currentTarget.blur();
                }
              }}
              maxLength={6}
              spellCheck={false}
              autoCapitalize="characters"
              aria-label="Hex color code"
              className="w-full bg-transparent text-xs font-mono font-semibold text-[#1f2328] tracking-wider uppercase focus:outline-none"
            />
            <Button
              variant="invisible"
              size="small"
              onClick={handleCopyHex}
              title={copied ? 'Copied!' : 'Copy HEX code'}
              aria-label="Copy HEX code"
              leadingVisual={() =>
                copied ? (
                  <CheckIcon size={14} className="text-[#1a7f37]" />
                ) : (
                  <CopyIcon size={14} />
                )
              }
            />
          </div>
        </div>

        {/* 4. RGB / HSV Channel Switcher & Numeric Inputs */}
        <div className="p-2.5 bg-[#f6f8fa] rounded-md border border-[#d0d7de] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#656d76]">
              Color Values
            </span>
            <div className="grid grid-cols-2 gap-1">
              <Button
                size="small"
                variant={channelMode === 'rgb' ? 'primary' : 'default'}
                onClick={() => setChannelMode('rgb')}
              >
                RGB
              </Button>
              <Button
                size="small"
                variant={channelMode === 'hsv' ? 'primary' : 'default'}
                onClick={() => setChannelMode('hsv')}
              >
                HSV
              </Button>
            </div>
          </div>

          {channelMode === 'rgb' ? (
            <div className="grid grid-cols-3 gap-2">
              {(['r', 'g', 'b'] as const).map((ch) => (
                <label
                  key={ch}
                  className="flex items-center justify-between bg-white border border-[#d0d7de] rounded px-2 py-1 focus-within:border-[#0969da] focus-within:ring-1 focus-within:ring-[#0969da]"
                >
                  <span className="text-[11px] font-bold text-[#656d76] uppercase select-none">
                    {ch}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={currentRgb[ch]}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => handleRgbChannelChange(ch, e.target.value)}
                    aria-label={ch === 'r' ? 'Red' : ch === 'g' ? 'Green' : 'Blue'}
                    className="w-10 text-right text-xs font-mono font-semibold text-[#1f2328] bg-transparent focus:outline-none"
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {([
                { key: 'h', label: 'H', suffix: '°', aria: 'Hue' },
                { key: 's', label: 'S', suffix: '%', aria: 'Saturation' },
                { key: 'v', label: 'V', suffix: '%', aria: 'Brightness' },
              ] as const).map(({ key, label, suffix, aria }) => (
                <label
                  key={key}
                  className="flex items-center justify-between bg-white border border-[#d0d7de] rounded px-2 py-1 focus-within:border-[#0969da] focus-within:ring-1 focus-within:ring-[#0969da]"
                >
                  <span className="text-[11px] font-bold text-[#656d76] select-none">
                    {label}
                  </span>
                  <div className="flex items-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={hsv[key]}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => handleHsvChannelChange(key, e.target.value)}
                      aria-label={aria}
                      className="w-8 text-right text-xs font-mono font-semibold text-[#1f2328] bg-transparent focus:outline-none"
                    />
                    <span className="text-[10px] text-[#656d76] ml-0.5 select-none">
                      {suffix}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* 5. Quick Swatches */}
        <div className="space-y-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#656d76] block mb-1.5">
              Print Swatches
            </span>
            <div className="grid grid-cols-8 gap-1.5">
              {PRINT_COLOR_PRESETS.map((preset) => {
                const isSelected = currentHex === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => applyHex(preset.hex)}
                    title={`${preset.name} (${preset.hex.toUpperCase()})`}
                    aria-label={`${preset.name} ${preset.hex}`}
                    aria-pressed={isSelected}
                    className={`h-7 rounded border transition-transform active:scale-95 cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? 'ring-2 ring-[#0969da] ring-offset-1 border-[#0969da] scale-105'
                        : 'border-black/15 hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {isSelected && (
                      <CheckIcon size={14} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {recentColors.length > 0 && (
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#656d76] block mb-1.5">
                Recent
              </span>
              <div className="grid grid-cols-8 gap-1.5">
                {recentColors.map((hex) => {
                  const isSelected = currentHex === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applyHex(hex)}
                      title={hex.toUpperCase()}
                      aria-label={`Recent color ${hex}`}
                      aria-pressed={isSelected}
                      className={`h-7 rounded border transition-transform active:scale-95 cursor-pointer flex items-center justify-center ${
                        isSelected
                          ? 'ring-2 ring-[#0969da] ring-offset-1 border-[#0969da] scale-105'
                          : 'border-black/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {isSelected && (
                        <CheckIcon size={14} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="pt-2 border-t border-[#d0d7de] flex items-center justify-between gap-2 w-full">
          {showDefaultReset && normalizedDefault ? (
            <Button
              variant="invisible"
              size="small"
              leadingVisual={() => <SyncIcon size={14} />}
              onClick={() => applyHex(normalizedDefault)}
              title={`Reset to default (${normalizedDefault.toUpperCase()})`}
            >
              Default
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <Button variant="default" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleConfirm}>
              OK
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
