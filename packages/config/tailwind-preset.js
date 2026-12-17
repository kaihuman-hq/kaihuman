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
      // Type roles (round-2 section 4.1): size, line, tracking and weight in one key.
      fontSize: {
        'k-display': ['34px', { lineHeight: '40px', letterSpacing: '-0.6px', fontWeight: '600' }],
        'k-title': ['24px', { lineHeight: '30px', letterSpacing: '-0.3px', fontWeight: '600' }],
        'k-headline': ['17px', { lineHeight: '23px', fontWeight: '600' }],
        'k-row': ['15px', { lineHeight: '20px', letterSpacing: '-0.1px', fontWeight: '500' }],
        'k-body': ['14px', { lineHeight: '20px', fontWeight: '400' }],
        'k-ui': ['14px', { lineHeight: '20px', fontWeight: '500' }],
        'k-meta': ['13px', { lineHeight: '18px', fontWeight: '400' }],
        'k-time': ['12.5px', { lineHeight: '16px', fontWeight: '400' }],
        'k-chip': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'k-kbd': ['11.5px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '500' }],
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
