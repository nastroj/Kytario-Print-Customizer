import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface UnifiedBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  id?: string;
  titleId?: string;
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerExtra?: React.ReactNode;
  banner?: React.ReactNode;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  footerClassName?: string;
  bodyClassName?: string;
  bodyRef?: React.RefObject<HTMLDivElement | null>;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  closeLabel?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const UnifiedBottomSheet: React.FC<UnifiedBottomSheetProps> = ({
  isOpen,
  onClose,
  id,
  titleId,
  title,
  subtitle,
  icon,
  headerExtra,
  banner,
  toolbar,
  footer,
  footerClassName = '',
  bodyClassName = '',
  bodyRef,
  initialFocusRef,
  closeLabel = 'Close',
  maxWidthClass = 'max-w-2xl',
  children,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);

  // Keep inner content mounted during the 300ms exit transition so the sheet slides down cleanly
  const [shouldRenderContent, setShouldRenderContent] = useState(isOpen);
  useEffect(() => {
    if (isOpen) {
      setShouldRenderContent(true);
      return;
    }
    const timer = window.setTimeout(() => setShouldRenderContent(false), 320);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Trap focus while open and dismiss cleanly on Escape
  useFocusTrap(sheetRef, {
    active: isOpen,
    onEscape: onClose,
    initialFocusRef,
  });

  // Viewport height listener for dynamic sheet max-height
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800,
  );
  useEffect(() => {
    const handleResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const dynamicMaxHeight = useMemo(() => {
    if (viewportHeight <= 700) return Math.round(viewportHeight * 0.94);
    if (viewportHeight <= 900) return Math.round(viewportHeight * 0.9);
    return Math.min(Math.round(viewportHeight * 0.88), 920);
  }, [viewportHeight]);

  // Swipe-down to dismiss gesture state
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const dragOffsetRef = useRef<number>(0);
  const didDragRef = useRef<boolean>(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      dragOffsetRef.current = 0;
      didDragRef.current = false;
      setDragOffset(0);
      setIsDragging(false);
    }
  }, [isOpen]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartTimeRef.current = performance.now();
    dragOffsetRef.current = 0;
    didDragRef.current = false;
    setIsDragging(true);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    const deltaX = e.touches[0].clientX - (touchStartXRef.current ?? e.touches[0].clientX);
    if (deltaY > 5) {
      didDragRef.current = true;
    }
    if (deltaY > 0 && Math.abs(deltaY) > Math.abs(deltaX) * 0.4) {
      dragOffsetRef.current = deltaY;
      setDragOffset(deltaY);
    } else if (deltaY < 0) {
      dragOffsetRef.current = 0;
      setDragOffset(0);
    }
  }, []);

  const finishDrag = useCallback(() => {
    if (touchStartYRef.current === null) return;
    const finalOffset = dragOffsetRef.current;
    const elapsed = Math.max(1, performance.now() - touchStartTimeRef.current);
    const velocity = finalOffset / elapsed;

    touchStartYRef.current = null;
    touchStartXRef.current = null;
    dragOffsetRef.current = 0;
    setIsDragging(false);
    setDragOffset(0);

    if (finalOffset > 85 || (finalOffset > 28 && velocity > 0.35)) {
      onClose();
    }
  }, [onClose]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      const startY = e.clientY;
      const startTime = performance.now();
      let currentOffset = 0;
      didDragRef.current = false;
      setIsDragging(true);

      const onMouseMove = (moveEvt: MouseEvent) => {
        const deltaY = moveEvt.clientY - startY;
        if (Math.abs(deltaY) > 5) {
          didDragRef.current = true;
        }
        currentOffset = deltaY > 0 ? deltaY : 0;
        dragOffsetRef.current = currentOffset;
        setDragOffset(currentOffset);
      };

      const onMouseUp = () => {
        const elapsed = Math.max(1, performance.now() - startTime);
        const velocity = currentOffset / elapsed;
        setIsDragging(false);
        setDragOffset(0);
        dragOffsetRef.current = 0;
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        if (currentOffset > 85 || (currentOffset > 28 && velocity > 0.35)) {
          onClose();
        }
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [onClose],
  );

  const dragHandlers = useMemo(
    () => ({
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: finishDrag,
      onTouchCancel: finishDrag,
      onMouseDown: handleMouseDown,
    }),
    [handleTouchStart, handleTouchMove, finishDrag, handleMouseDown],
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex print:hidden transition-[visibility] duration-300 ${
        isOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
      aria-hidden={!isOpen}
    >
      {/* Shared Material 3 Backdrop with subtle warm scrim & blur */}
      <div
        className={`fixed inset-0 bg-stone-950/45 backdrop-blur-xs transition-opacity duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Shared Bottom-Rolling Sheet Container */}
      <div
        ref={sheetRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`fixed bottom-0 left-1/2 -translate-x-1/2 w-[95vw] sm:w-[92vw] ${maxWidthClass} h-auto bg-[#FAF8F5] text-stone-900 border border-stone-300/80 rounded-t-[32px] shadow-[0_-20px_50px_rgba(28,25,23,0.2)] z-50 flex flex-col min-h-0 overflow-hidden will-change-transform ${
          isDragging ? '' : 'transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)]'
        } ${isOpen ? 'translate-y-0' : 'translate-y-full'}`}
        style={{
          maxHeight: `${dynamicMaxHeight}px`,
          ...(dragOffset > 0 ? { transform: `translate(-50%, ${dragOffset}px)` } : {}),
        }}
      >
        {/* Material 3 Drag Handle */}
        <div
          className="w-full pt-3.5 pb-2 shrink-0 select-none touch-pan-y cursor-grab active:cursor-grabbing flex justify-center items-center"
          {...dragHandlers}
          onClick={() => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            onClose();
          }}
          title="Click or drag down to close"
        >
          <div className="w-10 h-1.5 bg-stone-300 hover:bg-stone-400 rounded-full transition-colors" />
        </div>

        {shouldRenderContent && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Sheet Header (Desktop X only on top-right) */}
            <div className="px-4 sm:px-6 pb-3.5 pt-1 border-b border-stone-200/90 shrink-0 flex items-center justify-between gap-3">
              <div
                className="flex items-center gap-3 min-w-0 flex-1 cursor-grab active:cursor-grabbing select-none touch-pan-y"
                {...dragHandlers}
              >
                {icon && (
                  <div className="w-10 h-10 rounded-2xl bg-amber-100/90 text-amber-800 flex items-center justify-center shrink-0 border border-amber-300/50">
                    {icon}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2
                      id={titleId}
                      className="text-base sm:text-lg font-bold text-stone-900 leading-tight truncate"
                    >
                      {title}
                    </h2>
                    {headerExtra}
                  </div>
                  {subtitle && (
                    <div className="text-xs text-stone-500 mt-0.5 truncate font-medium">{subtitle}</div>
                  )}
                </div>
              </div>

              {/* Desktop-only Top Close Button (>= 768px) */}
              <button
                type="button"
                onClick={onClose}
                className="hidden md:flex w-9 h-9 rounded-full bg-[#F0ECE4] hover:bg-[#E6E0D4] active:bg-[#DDD5C5] text-stone-600 hover:text-stone-900 transition-colors items-center justify-center cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
                title={closeLabel}
                aria-label={closeLabel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Optional Alert / Status Banner */}
            {banner}

            {/* Optional Sticky Search / Toolbar Area */}
            {toolbar}

            {/* Scrollable Body */}
            <div
              ref={bodyRef}
              className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 ${bodyClassName}`}
            >
              {children}
            </div>

            {/* Sticky Bottom Footer: renders on desktop when `footer` exists, and ALWAYS renders on mobile for bottom-only Close (X) */}
            <div
              className={`${
                footer ? 'flex flex-col sm:flex-row' : 'flex md:hidden'
              } px-4 sm:px-6 py-3.5 border-t border-stone-200/90 bg-[#F4F0E8] shrink-0 items-stretch sm:items-center justify-between gap-3 ${footerClassName}`}
              style={{
                paddingBottom: 'max(0.875rem, calc(0.5rem + env(safe-area-inset-bottom, 0px)))',
              }}
            >
              <div className="flex-1 min-w-0">{footer}</div>

              {/* Mobile-only Bottom Close Button (< 768px) */}
              <button
                type="button"
                onClick={onClose}
                className="flex md:hidden items-center justify-center gap-1.5 w-full sm:w-auto min-w-[44px] min-h-[44px] px-4 rounded-2xl bg-[#EAE4D9] hover:bg-[#DFD7C8] active:bg-[#D5CCB9] text-stone-800 text-xs font-semibold transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
                title={closeLabel}
                aria-label={closeLabel}
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
