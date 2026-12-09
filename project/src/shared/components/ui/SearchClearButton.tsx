import React from 'react';
import { X } from 'lucide-react';

interface SearchClearButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

export function SearchClearButton({
  onClick,
  label = 'Clear search',
  className = '',
}: SearchClearButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`absolute right-2.5 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200 ${className}`.trim()}
    >
      <X className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
