export type Theme = 'light' | 'dark';

const THEME_KEY = 'theme';
// The landing page's own choice (public/landing-boot.js). Read here only as a fallback, never written.
const LANDING_THEME_KEY = 'landing-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function asTheme(value: string | null | undefined): Theme | null {
  return value === 'light' || value === 'dark' ? value : null;
}

function readKey(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function getStoredTheme(): Theme | null {
  return asTheme(readKey(THEME_KEY));
}

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(DARK_QUERY).matches;
}

/**
 * The theme to show: the one saved with the dashboard's switch; else the one chosen on the landing page ("system" there
 * saves nothing); else the device's setting. Every page follows it, the signed-out pages included.
 */
export function resolveTheme(
  stored: string | null | undefined,
  landing: string | null | undefined,
  systemDark: boolean,
): Theme {
  return asTheme(stored) ?? asTheme(landing) ?? (systemDark ? 'dark' : 'light');
}

function currentTheme(): Theme {
  return resolveTheme(readKey(THEME_KEY), readKey(LANDING_THEME_KEY), systemPrefersDark());
}

function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('theme-change', { detail: theme }));
  }
}

function setTheme(theme: Theme) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(THEME_KEY, theme);
  }
  applyTheme(theme);
}

export function initTheme() {
  applyTheme(currentTheme());
  // While nothing is saved, follow the device live (a phone switching to dark at sunset, say).
  if (typeof window !== 'undefined' && window.matchMedia) {
    window.matchMedia(DARK_QUERY).addEventListener('change', () => {
      if (!getStoredTheme()) applyTheme(currentTheme());
    });
  }
}

/** Flips the theme on screen and saves the result, so the first press always changes what the person sees. */
export function toggleTheme(): Theme {
  const showingDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const next: Theme = showingDark ? 'light' : 'dark';
  setTheme(next);
  return next;
}
