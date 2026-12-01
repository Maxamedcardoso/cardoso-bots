/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#040711',
          900: '#070c1b',
          850: '#0b1227',
          800: '#101a36',
          700: '#1a274d',
        },
        cyber: {
          cyan: '#22d3ee',
          blue: '#38bdf8',
          indigo: '#6366f1',
          violet: '#8b5cf6',
        },
      },
      boxShadow: {
        glow: '0 0 40px -10px rgba(34, 211, 238, 0.35)',
        card: '0 16px 40px -24px rgba(0, 0, 0, 0.85)',
      },
    },
  },
  plugins: [],
};
