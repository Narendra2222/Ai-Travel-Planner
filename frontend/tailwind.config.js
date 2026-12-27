/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f4fa',
          100: '#dce5f2',
          200: '#b9cae5',
          300: '#8ba8d3',
          400: '#5a81be',
          500: '#355f9e',
          600: '#25477e',
          700: '#1c3663',
          800: '#15294b',
          900: '#0f1f3a',
          950: '#091326',
        },
        tealaccent: {
          500: '#0d9488',
          600: '#0f766e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 4px 24px -4px rgba(15, 31, 58, 0.08)',
        'card-hover': '0 16px 36px -8px rgba(15, 31, 58, 0.16)',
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
