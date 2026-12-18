/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sankofa: {
          yellow: '#FFD700',
          solar: '#FACC15',
          graphite: '#111827',
          slate: '#374151',
          surface: '#F9FAFB',
          border: '#E5E7EB',
          success: '#16A34A',
          coral: '#EA580C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        dyslexic: ['"OpenDyslexic"', '"Comic Sans MS"', 'Verdana', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
