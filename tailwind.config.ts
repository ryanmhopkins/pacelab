import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'bg-canvas': 'var(--bg-canvas)',
        'bg-surface': 'var(--bg-surface)',
        'bg-solid': 'var(--bg-solid)',
        'bg-subtle': 'var(--bg-subtle)',
        'border': 'var(--border)',
        'border-strong': 'var(--border-strong)',
        'ink': 'var(--ink)',
        'ink-secondary': 'var(--ink-secondary)',
        'ink-muted': 'var(--ink-muted)',
        'accent': 'var(--accent)',
        'accent-hover': 'var(--accent-hover)',
        'accent-soft': 'var(--accent-soft)',
        'accent-border': 'var(--accent-border)',
        'green': 'var(--green)',
        'green-soft': 'var(--green-soft)',
        'orange': 'var(--orange)',
        'orange-soft': 'var(--orange-soft)',
        'red': 'var(--red)',
        'red-soft': 'var(--red-soft)',
        'indigo': 'var(--indigo)',
        'indigo-soft': 'var(--indigo-soft)',
        'teal': 'var(--teal)',
        'teal-soft': 'var(--teal-soft)',
        'card-cardio': 'var(--card-cardio)',
        'card-strength': 'var(--card-strength)',
        'card-conditioning': 'var(--card-conditioning)',
        'card-mind': 'var(--card-mind)',
        'card-walk': 'var(--card-walk)',
      },
    },
  },
} satisfies Config;
