import React from 'react';

type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const sizeClasses: Record<SpinnerSize, string> = {
  xs: 'h-4 w-4',
  sm: 'h-5 w-5',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
  xl: 'h-10 w-10',
  '2xl': 'h-14 w-14',
};

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
  label?: string;
}

export function Spinner({ size = 'md', className = '', label }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label ?? 'Loading'}
      className={`relative inline-flex shrink-0 items-center justify-center ${sizeClasses[size]} ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-full w-full">
        {/* Subtle full track */}
        <circle
          cx="12"
          cy="12"
          r="9.5"
          stroke="currentColor"
          strokeOpacity="0.14"
          strokeWidth="2.25"
        />
        {/* Primary smooth sweeping arc */}
        <g className="origin-center animate-[spin_0.9s_cubic-bezier(0.45,0.05,0.55,0.95)_infinite] motion-reduce:animate-none">
          <circle
            cx="12"
            cy="12"
            r="9.5"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeDasharray="24 36"
            transform="rotate(-90 12 12)"
          />
          <circle
            cx="12"
            cy="2.5"
            r="1.35"
            fill="currentColor"
            fillOpacity="0.95"
          />
        </g>
        {/* Delicate counter-rotating inner arc */}
        <circle
          cx="12"
          cy="12"
          r="6"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="10 28"
          className="origin-center animate-[spin_1.6s_linear_infinite_reverse] motion-reduce:animate-none"
        />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
