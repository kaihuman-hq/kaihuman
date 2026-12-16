/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        // Nexus Theme Colors
        nexus: {
          // Legacy names, now brand tokens (packages/ui/src/brand-tokens.css).
          bg: 'var(--k-bg)',
          panel: 'var(--k-card)',
          border: 'var(--k-line)',
          primary: 'var(--k-acc)',
          secondary: 'var(--k-acc-text)',
          accent: 'var(--k-bad)',
          text: 'var(--k-fg)',
          muted: 'var(--k-mut)',
        },
        k: {
          bg: 'var(--k-bg)',
          pane: 'var(--k-pane)',
          card: 'var(--k-card)',
          fg: 'var(--k-fg)',
          fg2: 'var(--k-fg2)',
          mut: 'var(--k-mut)',
          acc: 'var(--k-acc)',
          lime: 'var(--k-lime)',
          ink: 'var(--k-ink)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        // Inter only (brand); the code editor sets its own monospace.
        mono: ['Inter', 'sans-serif'],
        code: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
