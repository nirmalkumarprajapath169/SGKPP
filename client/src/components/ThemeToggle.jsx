import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const themeKey = 'sgkpp-theme';
const readTheme = () => document.documentElement.dataset.theme === 'day' ? 'day' : 'night';

function applyTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'day' ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#bfe8ff' : '#080715');
  if (persist) {
    try { localStorage.setItem(themeKey, theme); } catch { /* Keep the in-page choice if storage is unavailable. */ }
  }
  window.dispatchEvent(new CustomEvent('sgkpp-theme-change', { detail: theme }));
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    const sync = () => setTheme(readTheme());
    window.addEventListener('sgkpp-theme-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('sgkpp-theme-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const next = theme === 'night' ? 'day' : 'night';
  return <button type="button" className="icon-button theme-toggle" aria-label={'Switch to ' + next + ' mode'} title={'Switch to ' + next + ' mode'}
    onClick={() => { applyTheme(next); setTheme(next); }}>
    {theme === 'night' ? <Sun size={19}/> : <Moon size={19}/>}
  </button>;
}
