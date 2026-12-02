import React from 'react';
import { Check } from 'lucide-react';

interface AuthStepperProps {
  /** Resolved (already translated) step labels. */
  steps: string[];
  /** Index of the currently active step. Steps before it render as complete. */
  currentIndex: number;
  /** When true, every step renders as complete (final success state). */
  finished?: boolean;
}

/**
 * Clean, modern horizontal step indicator for auth header banners.
 * Renders numbered badges that turn into checks, with progress-filled connectors.
 */
export function AuthStepper({ steps, currentIndex, finished = false }: AuthStepperProps) {
  return (
    <div
      className="mt-5 flex items-center gap-1.5 border-t border-white/15 pt-4 sm:gap-2.5"
      role="list"
      aria-label="Progress"
    >
      {steps.map((label, i) => {
        const done = finished || i < currentIndex;
        const active = !finished && i === currentIndex;
        return (
          <React.Fragment key={label}>
            {i > 0 && (
              <div
                aria-hidden="true"
                className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/15"
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-emerald-300 to-amber-300 transition-all duration-500 ${
                    done || active ? 'w-full' : 'w-0'
                  }`}
                />
              </div>
            )}
            <div
              role="listitem"
              className={`flex min-w-0 items-center gap-1.5 rounded-full px-2 py-1 transition-all duration-300 sm:gap-2 sm:px-2.5 ${
                active
                  ? 'bg-white/15 ring-1 ring-white/30 shadow-sm backdrop-blur-xs'
                  : done
                    ? 'bg-emerald-950/35 ring-1 ring-emerald-300/30'
                    : 'bg-white/5 ring-1 ring-white/10'
              }`}
            >
              <span
                aria-current={active ? 'step' : undefined}
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black transition-all duration-300 sm:h-6 sm:w-6 ${
                  done
                    ? 'bg-emerald-400 text-emerald-950 shadow-xs'
                    : active
                      ? 'bg-amber-300 text-emerald-950 shadow-sm ring-2 ring-amber-200/60'
                      : 'bg-white/15 text-emerald-100/80'
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span
                className={`hidden truncate text-[11px] tracking-tight sm:inline ${
                  active
                    ? 'font-bold text-white'
                    : done
                      ? 'font-semibold text-emerald-100'
                      : 'font-medium text-emerald-100/65'
                }`}
              >
                {label}
              </span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default AuthStepper;
