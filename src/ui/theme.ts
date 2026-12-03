'use client';
import { useSyncExternalStore } from 'react';
import { useMedia } from './hooks';

// Colour theme: follow the device (auto), or always light or dark. The choice is a cookie so
// the server renders the right colours first time (no flash); <html data-theme> carries it.

export type ThemeChoice = 'auto' | 'light' | 'dark';
export const THEME_COOKIE = 'via-theme';
export const THEMES: ThemeChoice[] = ['auto', 'light', 'dark'];

const listeners = new Set<() => void>();
const read = (): ThemeChoice => {
  const v = document.documentElement.dataset.theme;
  return v === 'light' || v === 'dark' ? v : 'auto';
};

export function setTheme(c: ThemeChoice) {
  document.cookie = `${THEME_COOKIE}=${c}; path=/; max-age=31536000; samesite=lax`;
  if (c === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = c;
  listeners.forEach(l => l());
}

export function useTheme() {
  const choice = useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, read, () => 'auto' as ThemeChoice);
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  return { choice, dark: choice === 'dark' || (choice === 'auto' && systemDark) };
}
