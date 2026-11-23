import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useApp } from './AppContext';

const ThemeContext = createContext(null);

/** Theme lives in the persisted preferences (single source of truth); this applies it to <html>. */
export function ThemeProvider({ children }) {
  const { preferences, setPrefs } = useApp();
  const theme = ['light', 'dark', 'pro'].includes(preferences.theme) ? preferences.theme : 'dark';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const colors = { dark: '#1D1824', light: '#F7F4ED', pro: '#720026' };
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[theme]);
  }, [theme]);

  const setTheme = useCallback((t) => setPrefs({ theme: t }), [setPrefs]);
  const toggle = useCallback(() => {
    const themes = ['dark', 'light', 'pro'];
    setTheme(themes[(themes.indexOf(theme) + 1) % themes.length]);
  }, [theme, setTheme]);
  const value = useMemo(() => ({ theme, setTheme, toggle }), [theme, setTheme, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
};
