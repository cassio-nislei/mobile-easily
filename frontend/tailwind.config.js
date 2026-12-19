/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#1F3B56',
        'gray-blue': '#6A8296',
        'bg-gray': '#F0F2F5',
      },
    },
  },
  plugins: [],
}