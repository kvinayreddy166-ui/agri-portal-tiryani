import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

type BackButtonTone = 'light' | 'solid';

type BackButtonProps = {
  onClick: () => void;
  tone?: BackButtonTone;
  /** Text-color class override — replaces the tone palette (use for themed headers). */
  colors?: string;
  className?: string;
  /** Accessible label + tooltip. */
  label?: string;
};

const toneClass: Record<BackButtonTone, string> = {
  light:
    'border-emerald-900/10 bg-gradient-to-b from-white to-slate-50/90 text-emerald-700 shadow-[0_1px_2px_rgba(2,44,34,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-emerald-400/60 hover:from-emerald-50/90 hover:to-emerald-50/50 hover:text-emerald-800 hover:shadow-[0_4px_12px_rgba(6,95,70,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] dark:border-white/10 dark:from-slate-800/90 dark:to-slate-900/90 dark:text-emerald-300 dark:shadow-[0_1px_3px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] dark:hover:border-emerald-500/40 dark:hover:from-emerald-950/70 dark:hover:to-slate-900/90 dark:hover:text-emerald-200 dark:hover:shadow-[0_4px_14px_rgba(16,185,129,0.18)]',
  solid:
    'border-white/25 bg-white/[0.14] text-white shadow-[0_2px_10px_rgba(0,0,0,0.14),inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-md hover:border-white/45 hover:bg-white/[0.24] hover:shadow-[0_6px_18px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.4)]',
};

/**
 * Refined glass back-button tile — arrow glides left on hover with tactile press
 * feedback and subtle specular inner highlight.
 */
export function BackButton({ onClick, tone = 'light', colors, className = '', label }: BackButtonProps) {
  const { t } = useLanguage();
  const resolvedLabel = label || t('Go back', 'వెనుకకు వెళ్లండి');

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={resolvedLabel}
      title={resolvedLabel}
      className={[
        'group relative -ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all duration-200 ease-out before:absolute before:-inset-1 before:content-[\'\'] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-1 active:scale-[0.92] motion-reduce:transition-none',
        colors
          ? `border-white/30 bg-white/[0.14] shadow-[0_2px_10px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-md hover:border-white/50 hover:bg-white/[0.24] ${colors}`
          : toneClass[tone],
        tone === 'solid' || colors ? 'focus-visible:ring-amber-300/80 focus-visible:ring-offset-transparent' : '',
        className,
      ].join(' ')}
    >
      <ArrowLeft
        strokeWidth={2.25}
        className="h-[17px] w-[17px] transition-transform duration-200 ease-out group-hover:-translate-x-0.5 motion-reduce:transform-none"
        aria-hidden="true"
      />
    </button>
  );
}
