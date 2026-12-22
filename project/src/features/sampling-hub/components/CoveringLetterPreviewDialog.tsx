import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface CoveringLetterPreviewDialogProps {
  open: boolean;
  url: string | null;
  onClose: () => void;
  title?: string;
}

export function CoveringLetterPreviewDialog({
  open,
  url,
  onClose,
  title = 'Covering Letter Preview',
}: CoveringLetterPreviewDialogProps) {
  useEffect(() => {
    if (!open || !url) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, url, onClose]);

  if (!open || !url) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <h3 className="font-[var(--font-heading)] text-sm font-black tracking-tight text-slate-900 dark:text-white">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <iframe src={url} className="h-full w-full" title="PDF Preview" />
        </div>
      </div>
    </div>
  );
}
