/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './index.ts', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Cores do App Easily Pesagem (usadas via arbitrary values no web;
        // registradas aqui para uso como classes nomeadas se necessário)
        primary: '#1F3B56',
        'gray-blue': '#6A8296',
        'bg-gray': '#F0F2F5',
      },
    },
  },
  // Classes construídas em JS (useSync.classesBotao / classesBotaoTeste do
  // ConfigServidorScreen) — as literais já são extraídas pelo `content`, mas o
  // safelist garante que sobrevivam a qualquer poda.
  safelist: [
    'w-full',
    'bg-green-600',
    'bg-red-600',
    'bg-[#1F3B56]',
    'opacity-70',
    'opacity-100',
    'text-white',
    'py-2',
    'rounded',
    'text-xs',
    'font-bold',
    'uppercase',
    'border-green-600',
    'text-green-600',
    'border-red-600',
    'text-red-600',
    'border-[#1F3B56]',
    'text-[#1F3B56]',
    'text-gray-600',
  ],
};
