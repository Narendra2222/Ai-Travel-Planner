/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        alabaster: '#FAF9F6',
        sand: '#E8E4DC',
        forest: {
          50: '#EAF4F2',
          100: '#D2E7E3',
          500: '#16766C',
          600: '#0D5C54',
          700: '#09423C',
          900: '#0B3A36',
        },
        ink: {
          900: '#0F172A',
          600: '#57534E',
        },
        navy: {
          50: '#f4f3ef',
          100: '#e8e4dc',
          200: '#d3cdc2',
          300: '#a8a29e',
          400: '#78716c',
          500: '#57534e',
          600: '#0D5C54',
          700: '#09423C',
          800: '#162032',
          900: '#0f172a',
          950: '#091326',
        },
        brand: {
          50: '#EAF4F2',
          100: '#D2E7E3',
          500: '#16766C',
          600: '#0D5C54',
          700: '#09423C',
        },
        tealaccent: {
          50: '#EAF4F2',
          500: '#0D5C54',
          600: '#09423C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.03), 0 8px 24px -12px rgba(15, 23, 42, 0.08)',
        'card-hover': '0 4px 12px rgba(15, 23, 42, 0.05), 0 20px 40px -16px rgba(15, 23, 42, 0.14)',
        editorial: '0 2px 6px rgba(15, 23, 42, 0.03), 0 18px 45px -20px rgba(15, 23, 42, 0.12)',
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.55s ease-out both',
      },
      keyframes: {
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
