/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'net-blue': '#406591',
        'rock-dark': '#424041',
        'sea-foam': '#D3E5F3',
        'sea-blue': '#87A3B1',
        'sand-shell': '#9B9289',
        'shell-purple': '#BABBD7',
        terracotta: '#C27D78',
        canvas: '#F7F9FB',
        // WCAG AA high-contrast text ink tokens (preserving Beachcombing hue family)
        'sand-ink': '#6E665E',
        'sea-ink': '#4D6F82',
        'terracotta-ink': '#A35550',
      },
      fontFamily: {
        sans: [
          '"Noto Sans TC"',
          '"Noto Sans JP"',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'sans-serif',
        ],
        jp: ['"Noto Sans JP"', '"Noto Sans TC"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 12px rgba(64, 101, 145, 0.06)',
        float: '0 8px 24px rgba(64, 101, 145, 0.14)',
        sheet: '0 -6px 24px rgba(66, 64, 65, 0.08)',
      },
      keyframes: {
        'sheet-up': {
          '0%': { opacity: '0', transform: 'translateY(28px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(8px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
      },
      animation: {
        'sheet-up': 'sheet-up 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.16s ease-out both',
        'pop-in': 'pop-in 0.2s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
