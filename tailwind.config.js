/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,js}'],
  theme: {
    extend: {
      colors: {
        void: '#0b0d14',
        panel: '#11141d',
      },
    },
  },
  plugins: [],
};
