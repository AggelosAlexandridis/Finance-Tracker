import { useEffect, useState } from 'react';

const THEME_KEY = 'tracker-theme';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme(preference: string) {
  const dark = preference === 'dark' || (preference === 'auto' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function useTheme() {
  const [preference, setPreference] = useState(() => localStorage.getItem(THEME_KEY) || 'dark');

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, preference);
    } catch {}
    applyTheme(preference);
    if (preference !== 'auto') return;

    const followSystem = () => applyTheme('auto');
    darkQuery.addEventListener('change', followSystem);
    return () => darkQuery.removeEventListener('change', followSystem);
  }, [preference]);

  return [preference, setPreference] as const;
}
