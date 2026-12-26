import React, { type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BackButton } from './BackButton';

type ModulePageHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  onBack?: () => void;
  actions?: ReactNode;
  className?: string;
};

export function ModulePageHeader({ title, subtitle, icon: Icon, onBack, actions, className = '' }: ModulePageHeaderProps) {
  return (
    <div className={`flex flex-col gap-3 border-b border-emerald-950/10 pb-3.5 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between ${className}`}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {onBack && <BackButton onClick={onBack} className="mt-1.5" />}
        {Icon && (
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f4c29] to-[#15803D] text-[#F5D27A] shadow-md shadow-emerald-950/20 ring-1 ring-[#D89B18]/30 sm:h-11 sm:w-11">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-black leading-tight tracking-tight text-[#112119] dark:text-white sm:text-2xl">{title}</h1>
          {subtitle && (
            <p className="mt-0.5 text-xs font-semibold text-[#4B5D52] dark:text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 pt-0.5">{actions}</div>}
    </div>
  );
}
