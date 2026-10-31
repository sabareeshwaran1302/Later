/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#f7f4ec',
        card: '#fffdf8',
        ink: '#1d1b18',
        muted: '#6f6a60',
        line: '#e2dccd',
        accent: '#b5451b',
        'accent-dark': '#8f3412',
        sage: '#2f5d50',
        'sage-soft': '#e6efe9',
        amber: '#9a6a13',
        'amber-soft': '#f8eed8',
        'rose-soft': '#f7e4df',
      },
      fontFamily: {
        display: ['Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(29, 27, 24, 0.04), 0 8px 24px -18px rgba(29, 27, 24, 0.35)',
      },
    },
  },
  plugins: [],
};
