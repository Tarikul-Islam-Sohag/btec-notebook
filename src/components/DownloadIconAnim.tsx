import React from 'react';

export type DownloadAnimState = 'idle' | 'downloading' | 'done';

interface DownloadIconAnimProps {
  state: DownloadAnimState;
  size?: number;
  className?: string;
}

/**
 * Lightweight 60fps DroitLab-style download icon micro-interaction:
 * idle (arrow) -> downloading (circular ring sweep + subtle arrow bounce) -> done (pop + SVG checkmark draw).
 * Uses only GPU-friendly transform, opacity, and stroke-dashoffset.
 */
export const DownloadIconAnim: React.FC<DownloadIconAnimProps> = ({
  state,
  size = 18,
  className = '',
}) => {
  if (state === 'downloading') {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className="absolute inset-0 btec-dl-ring-spin"
        >
          <circle
            cx="12"
            cy="12"
            r="9.5"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="2.4"
          />
          <circle
            cx="12"
            cy="12"
            r="9.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="24 40"
          />
        </svg>
        <svg
          width={Math.round(size * 0.56)}
          height={Math.round(size * 0.56)}
          viewBox="0 0 24 24"
          fill="none"
          className="btec-dl-arrow-anim"
        >
          <path
            d="M12 5v12m0 0l-5-5m5 5l5-5"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (state === 'done') {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 btec-dl-check-pop ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" fill="currentColor" fillOpacity="0.2" />
          <path
            d="M7.5 12.5l3.1 3.1 6-6.2"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="btec-dl-check-path"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:translate-y-0.5 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};
