import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const MAX_SUGGESTIONS = 10;
const DROPDOWN_MAX_HEIGHT = 208;
const VIEWPORT_MARGIN = 8;

function rankMatches(query: string, items: string[]): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const prefix: string[] = [];
  const contains: string[] = [];
  for (const item of items) {
    const lower = item.toLowerCase();
    if (lower.startsWith(q)) {
      prefix.push(item);
      if (prefix.length >= MAX_SUGGESTIONS) return prefix;
    } else if (lower.includes(q)) {
      contains.push(item);
    }
  }
  return [...prefix, ...contains].slice(0, MAX_SUGGESTIONS);
}

type DropdownCoords = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
};

export function SuggestionInput({
  value,
  onChange,
  suggestions,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder?: string;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [coords, setCoords] = useState<DropdownCoords | null>(null);

  const matches = useMemo(() => (open ? rankMatches(value, suggestions) : []), [open, value, suggestions]);

  const updatePosition = () => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const openUpward = spaceBelow < 140 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(80, Math.min(DROPDOWN_MAX_HEIGHT, openUpward ? spaceAbove : spaceBelow));
    const width = Math.min(rect.width, window.innerWidth - VIEWPORT_MARGIN * 2);
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, window.innerWidth - width - VIEWPORT_MARGIN));

    setCoords(
      openUpward
        ? { bottom: window.innerHeight - rect.top + 4, left, width, maxHeight }
        : { top: rect.bottom + 4, left, width, maxHeight }
    );
  };

  useLayoutEffect(() => {
    if (open && matches.length > 0) {
      updatePosition();
    }
  }, [open, matches.length, value]);

  useEffect(() => {
    if (!open || matches.length === 0) return;
    const handle = () => updatePosition();
    window.addEventListener('scroll', handle, true);
    window.addEventListener('resize', handle);
    return () => {
      window.removeEventListener('scroll', handle, true);
      window.removeEventListener('resize', handle);
    };
  }, [open, matches.length]);

  const handleClear = () => {
    onChange('');
    setOpen(false);
  };

  return (
    <div className="relative w-full min-w-0">
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={`${className} min-w-0${value ? ' pr-7' : ''}`}
      />
      {value && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label="Clear"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
      {open && matches.length > 0 && coords && typeof document !== 'undefined'
        ? createPortal(
            <ul
              role="listbox"
              style={{
                position: 'fixed',
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
                width: coords.width,
                maxHeight: coords.maxHeight,
              }}
              className="z-[120] overflow-x-hidden overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              {matches.map((item) => (
                <li key={item} className="min-w-0">
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onChange(item);
                      setOpen(false);
                    }}
                    className="block w-full whitespace-normal break-words px-2.5 py-2 text-left text-xs font-medium leading-snug text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-slate-200 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                  >
                    {item}
                  </button>
                </li>
              ))}
            </ul>,
            document.body
          )
        : null}
    </div>
  );
}
