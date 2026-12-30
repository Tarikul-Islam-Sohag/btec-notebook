import { useLayoutEffect, useRef, useState } from 'react';

export interface PillOption<T extends string | number> {
  value: T;
  label: string;
  shortLabel?: string;
}

interface SegmentedPillGroupProps<T extends string | number> {
  ariaLabel: string;
  options: readonly PillOption<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  fullWidthMobile?: boolean;
  className?: string;
}

/**
 * Sleek segmented pill group with a GPU-composited sliding active indicator.
 * Matches the rounded pill-bar aesthetic in both Light and AMOLED Dark mode.
 */
export function SegmentedPillGroup<T extends string | number>({
  ariaLabel,
  options,
  selected,
  onSelect,
  fullWidthMobile = false,
  className = '',
}: SegmentedPillGroupProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMeasuredRef = useRef(false);
  const [indicator, setIndicator] = useState<{ left: number; width: number; visible: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    visible: false,
    animate: false,
  });

  const activeIndex = selected === null ? -1 : options.findIndex((o) => o.value === selected);

  useLayoutEffect(() => {
    const update = (allowAnimate: boolean) => {
      const container = containerRef.current;
      const btn = activeIndex >= 0 ? btnRefs.current[activeIndex] : null;
      if (!container || !btn) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const left = btn.offsetLeft;
      const width = btn.offsetWidth;
      const animate = allowAnimate && hasMeasuredRef.current;
      hasMeasuredRef.current = true;
      setIndicator((prev) =>
        prev.left === left && prev.width === width && prev.visible && prev.animate === animate
          ? prev
          : { left, width, visible: true, animate }
      );
    };

    update(true);

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => update(false));
    ro.observe(container);
    return () => ro.disconnect();
  }, [activeIndex, options.length]);

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      className={`relative ${
        fullWidthMobile ? 'flex w-full sm:w-auto sm:inline-flex' : 'inline-flex'
      } items-center gap-[2px] p-[3px] rounded-full bg-[#F8FAFC] dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] max-w-full overflow-x-auto no-scrollbar ${className}`}
    >
      {/* Sliding active blue capsule */}
      <span
        aria-hidden="true"
        style={{
          transform: `translate3d(${indicator.left}px, 0, 0)`,
          width: `${indicator.width}px`,
          opacity: indicator.visible ? 1 : 0,
          transition: indicator.animate
            ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease'
            : 'opacity 140ms ease',
        }}
        className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full bg-[#2563EB] shadow-[0_1px_2px_rgba(37,99,235,0.28)] motion-reduce:transition-none"
      />

      {options.map((opt, idx) => {
        const active = opt.value === selected;
        return (
          <button
            key={String(opt.value)}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(opt.value)}
            className={`relative z-10 inline-flex items-center justify-center ${
              fullWidthMobile ? 'flex-1 sm:flex-none px-2 sm:px-3' : 'px-3'
            } h-[30px] sm:h-[32px] rounded-full text-[11.5px] sm:text-[12px] leading-none tracking-[-0.01em] whitespace-nowrap select-none cursor-pointer transition-colors duration-150 btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#0A0A0A] ${
              active
                ? 'text-white font-semibold'
                : 'text-[#475569] dark:text-[#A3A3A3] font-medium hover:text-[#0F172A] dark:hover:text-white hover:bg-[#E2E8F0]/70 dark:hover:bg-white/10'
            }`}
          >
            {opt.shortLabel ? (
              <>
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </>
            ) : (
              opt.label
            )}
          </button>
        );
      })}
    </div>
  );
}
