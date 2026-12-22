import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

import { safeStorage } from '../lib/safeStorage';
type Theme = 'light' | 'dark';
export type Appearance = 'classic' | 'modern';

interface ThemeContextValue {
  theme: Theme;
  isDark: boolean;
  toggleTheme: () => void;
  appearance: Appearance;
  isModern: boolean;
  setAppearance: (appearance: Appearance) => void;
  toggleAppearance: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = 'tiryani-portal-theme';
const APPEARANCE_KEY = 'tiryani-portal-appearance';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window === 'undefined') return 'light';
    const stored = safeStorage.getItem(STORAGE_KEY) as Theme | null;
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [appearance, setAppearanceState] = useState<Appearance>(() => {
    if (typeof window === 'undefined') return 'modern';
    const stored = safeStorage.getItem(APPEARANCE_KEY);
    return stored === 'classic' ? 'classic' : 'modern';
  });

  // The `.dark` class on <html> is applied by AppContent, which knows both the
  // route and auth state — public pages must stay light even when the stored
  // internal theme is dark.
  useEffect(() => {
    safeStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    safeStorage.setItem(APPEARANCE_KEY, appearance);
    if (typeof document !== 'undefined') {
      if (appearance === 'modern') {
        document.documentElement.setAttribute('data-appearance', 'modern');
      } else {
        document.documentElement.removeAttribute('data-appearance');
      }
    }
  }, [appearance]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  const setAppearance = useCallback((next: Appearance) => setAppearanceState(next), []);
  const toggleAppearance = useCallback(
    () => setAppearanceState((a) => (a === 'modern' ? 'classic' : 'modern')),
    []
  );

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      toggleTheme,
      appearance,
      isModern: appearance === 'modern',
      setAppearance,
      toggleAppearance,
    }),
    [theme, toggleTheme, appearance, setAppearance, toggleAppearance]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

// Context modules intentionally export both the provider and hook.
// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
