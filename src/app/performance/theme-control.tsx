'use client';

import { useEffect, useState } from 'react';

const options = ['system', 'light', 'dark'] as const;
type Theme = typeof options[number];

export function ThemeControl({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('.performance-shell');
    if (shell) shell.dataset.performanceTheme = theme;
  }, [theme]);

  return (
    <select
      aria-label="Color theme"
      className="performance-control"
      value={theme}
      onChange={(event) => {
        const value = event.currentTarget.value as Theme;
        setTheme(value);
        document.cookie = 'pacelab-theme=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax'
          + (location.protocol === 'https:' ? '; Secure' : '');
      }}
    >
      {options.map(option => <option key={option} value={option}>{option === 'system' ? 'System theme' : option === 'light' ? 'Light theme' : 'Dark theme'}</option>)}
    </select>
  );
}
