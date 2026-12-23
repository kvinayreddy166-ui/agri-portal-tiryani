import React, { useMemo, useRef, useState } from 'react';
import { OLMS_MANUFACTURERS, type OlmsManufacturer } from '../data/olmsManufacturersData';

const MAX_RESULTS = 20;

type ManufacturerSearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSelect: (item: OlmsManufacturer) => void;
  placeholder?: string;
  className?: string;
};

function searchManufacturers(query: string): OlmsManufacturer[] {
  const trimmed = query.trim().toLowerCase();
  if (trimmed.length < 2) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: { item: OlmsManufacturer; score: number }[] = [];

  for (const item of OLMS_MANUFACTURERS) {
    const nameLow = item.manufacturerName.toLowerCase();
    const licLow = item.licenseId.toLowerCase();
    const addrLow = item.completeAddress.toLowerCase();
    const haystack = `${nameLow} ${licLow} ${addrLow}`;

    if (!tokens.every((tok) => haystack.includes(tok))) {
      continue;
    }

    let score = 0;
    if (nameLow.startsWith(trimmed)) score += 100;
    else if (nameLow.includes(` ${trimmed}`)) score += 70;
    else if (nameLow.includes(trimmed)) score += 50;
    else if (licLow.includes(trimmed)) score += 40;
    else score += 20;

    // Slightly favor rows that have both a PIN code and a license ID
    if (item.pinCode) score += 4;
    if (item.licenseId) score += 2;

    scored.push({ item, score: score - item.manufacturerName.length * 0.01 });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_RESULTS).map((entry) => entry.item);
}

export function ManufacturerSearchInput({
  value,
  onChange,
  onSelect,
  placeholder,
  className = '',
}: ManufacturerSearchInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const suggestions = useMemo(() => (open ? searchManufacturers(value) : []), [open, value]);

  const handleSelect = (item: OlmsManufacturer) => {
    onSelect(item);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0 && activeIndex < suggestions.length) {
      event.preventDefault();
      handleSelect(suggestions[activeIndex]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        rows={2}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || 'Type manufacturer name, city, or license no.'}
        className={className}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-autocomplete="list"
      />

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {suggestions.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <li
                key={`${item.manufacturerName}-${item.licenseId}-${idx}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(event) => {
                  // Prevent textarea blur before selection fires
                  event.preventDefault();
                  handleSelect(item);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`cursor-pointer px-2.5 py-1.5 text-xs transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold leading-snug">{item.manufacturerName}</span>
                  {item.licenseId && (
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {item.licenseId}
                    </span>
                  )}
                </div>
                {item.completeAddress && (
                  <div className="mt-0.5 line-clamp-2 text-[10px] text-slate-500 dark:text-slate-400">
                    {item.completeAddress}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
