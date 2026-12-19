import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Button, IconButton } from '@primer/react';
import { XIcon } from '@primer/octicons-react';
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
  hideMobileClose?: boolean;
  maxWidthClass?: string;
  /** Keep sheet pinned near max height on mobile so filtering search results never collapses the input behind the keyboard. */
  fillHeightOnMobile?: boolean;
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
  hideMobileClose = false,
  maxWidthClass = 'max-w-3xl',
  fillHeightOnMobile = false,
  children,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);

  // Keep inner content mounted during the 260ms exit transition so the sheet slides down cleanly
  const [shouldRenderContent, setShouldRenderContent] = useState(isOpen);
  useEffect(() => {
    if (isOpen) {
      setShouldRenderContent(true);
      return;
    }
    const timer = window.setTimeout(() => setShouldRenderContent(false), 300);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Trap focus while open and dismiss cleanly on Escape
  useFocusTrap(sheetRef, {
    active: isOpen,
    onEscape: onClose,
    initialFocusRef,
  });

  // Track visualViewport (height + offsetTop) so bottom sheets stay above the mobile virtual keyboard
  const [viewport, setViewport] = useState<{
    width: number;
    height: number;
    offsetTop: number;
    layoutHeight: number;
  }>(() => {
    if (typeof window === 'undefined') {
      return { width: 1024, height: 800, offsetTop: 0, layoutHeight: 800 };
    }
    const vv = window.visualViewport;
    return {
      width: vv?.width ?? window.innerWidth,
      height: vv?.height ?? window.innerHeight,
      offsetTop: vv?.offsetTop ?? 0,
      layoutHeight: window.innerHeight,
    };
  });

  useEffect(() => {
    const updateViewport = () => {
      const vv = window.visualViewport;
      setViewport({
        width: vv?.width ?? window.innerWidth,
        height: vv?.height ?? window.innerHeight,
        offsetTop: vv?.offsetTop ?? 0,
        layoutHeight: window.innerHeight,
      });
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updateViewport);
      vv.addEventListener('scroll', updateViewport);
    }
    return () => {
      window.removeEventListener('resize', updateViewport);
      if (vv) {
        vv.removeEventListener('resize', updateViewport);
        vv.removeEventListener('scroll', updateViewport);
      }
    };
  }, [isOpen]);

  const viewportHeight = viewport.height;
  const isMobileWidth = viewport.width < 768;
  const isKeyboardOpen =
    isMobileWidth &&
    (viewport.height < viewport.layoutHeight - 100 || viewport.height <= 540);
  const isCompactVertical = isMobileWidth && viewport.height <= 560;

  const dynamicMaxHeight = useMemo(() => {
    if (viewportHeight <= 560) {
      return Math.max(240, Math.round(viewportHeight - 8));
    }
    if (viewportHeight <= 700) {
      return Math.max(280, Math.round(viewportHeight - 12));
    }
    if (viewportHeight <= 900) {
      return Math.max(280, Math.round(viewportHeight - 20));
    }
    return Math.round(viewportHeight * 0.96);
  }, [viewportHeight]);

  // Lock sheet height when filtering on mobile (or whenever keyboard is open on a searchable sheet)
  // so shrinking results never drop the search input behind the soft keyboard.
  const shouldFillHeight = fillHeightOnMobile && (isMobileWidth || isKeyboardOpen);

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
      className={`fixed left-0 right-0 z-50 flex items-end justify-center print:hidden transition-[visibility] duration-250 ${
        isOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
      style={{
        top: `${viewport.offsetTop}px`,
        height: `${viewport.height}px`,
      }}
      aria-hidden={!isOpen}
    >
      {/* GitHub Primer Backdrop Scrim */}
      <div
        className={`fixed inset-0 bg-[#1f2328]/45 backdrop-blur-[2px] transition-opacity duration-250 ease-[cubic-bezier(0.2,0,0,1)] ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* GitHub Primer Bottom-Rolling Sheet Container */}
      <div
        ref={sheetRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-[98vw] sm:w-[95vw] ${maxWidthClass} bg-white text-[#1f2328] border border-[#d0d7de] rounded-t-xl shadow-[0_8px_32px_rgba(31,35,40,0.18)] z-50 flex flex-col min-h-0 overflow-hidden will-change-transform ${
          shouldFillHeight ? '' : 'h-auto'
        } ${
          isDragging ? '' : 'transition-transform duration-250 ease-[cubic-bezier(0.2,0,0,1)]'
        }`}
        style={{
          maxHeight: `${dynamicMaxHeight}px`,
          ...(shouldFillHeight ? { height: `${dynamicMaxHeight}px` } : {}),
          transform:
            dragOffset > 0
              ? `translateY(${dragOffset}px)`
              : isOpen
                ? 'translateY(0)'
                : 'translateY(100%)',
        }}
      >
        {/* Drag Handle */}
        <div
          className={`w-full shrink-0 select-none touch-pan-y cursor-grab active:cursor-grabbing flex justify-center items-center ${
            isCompactVertical ? 'pt-2 pb-1' : 'pt-3 pb-1.5'
          }`}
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
          <div className="w-10 h-1 bg-[#d0d7de] hover:bg-[#afb8c1] rounded-full transition-colors" />
        </div>

        {shouldRenderContent && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Primer Sheet Header */}
            <div
              className={`px-4 sm:px-6 border-b border-[#d0d7de] shrink-0 flex items-center justify-between gap-3 bg-white ${
                isCompactVertical ? 'pb-2 pt-0.5' : 'pb-3 pt-1'
              }`}
            >
              <div
                className="flex items-center gap-3 min-w-0 flex-1 cursor-grab active:cursor-grabbing select-none touch-pan-y"
                {...dragHandlers}
              >
                {icon && (
                  <div className="flex items-center justify-center shrink-0 text-[#424a53]">
                    {icon}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2
                      id={titleId}
                      className="text-base font-semibold text-[#1f2328] leading-tight truncate"
                    >
                      {title}
                    </h2>
                    {headerExtra}
                  </div>
                  {subtitle && (
                    <div className="text-xs text-[#656d76] mt-0.5 truncate">{subtitle}</div>
                  )}
                </div>
              </div>

              {/* Desktop-only Top Close Button (>= 768px) */}
              <div className="hidden md:flex shrink-0">
                <IconButton
                  variant="invisible"
                  icon={XIcon}
                  onClick={onClose}
                  aria-label={closeLabel}
                />
              </div>
            </div>

            {/* Optional Alert / Status Banner */}
            {banner}

            {/* Optional Sticky Search / Toolbar Area */}
            {toolbar}

            {/* Scrollable Body */}
            <div
              ref={bodyRef}
              className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 bg-[#f6f8fa] ${
                isCompactVertical ? 'py-2.5' : 'py-4'
              } ${bodyClassName}`}
            >
              {children}
            </div>

            {/* Sticky Bottom Footer: renders on desktop when `footer` exists, and on mobile for footer or Close (hidden while mobile keyboard is open to maximize visible results unless footer has actions) */}
            {(footer || !isKeyboardOpen) && (
              <div
                className={`${
                  footer ? 'flex flex-col md:flex-row' : 'flex md:hidden'
                } px-4 sm:px-6 border-t border-[#d0d7de] bg-white shrink-0 items-stretch md:items-center justify-between gap-2 ${
                  isCompactVertical ? 'py-2' : 'py-3'
                } ${footerClassName}`}
                style={{
                  paddingBottom: isCompactVertical
                    ? '0.5rem'
                    : 'max(0.75rem, calc(0.5rem + env(safe-area-inset-bottom, 0px)))',
                }}
              >
                <div className="flex-1 min-w-0">{footer}</div>

                {/* Mobile-only Bottom Close Button (< 768px) unless sheet renders its own single-row footer or keyboard is open */}
                {!hideMobileClose && !isKeyboardOpen && (
                  <div className="flex md:hidden justify-end shrink-0">
                    <Button
                      variant="default"
                      size="medium"
                      leadingVisual={XIcon}
                      onClick={onClose}
                      aria-label={closeLabel}
                    >
                      Close
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
