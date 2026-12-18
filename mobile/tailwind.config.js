// Same colour names as the web app: the values come from the user's theme (src/theme), set as CSS variables on the root
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  presets: [require('nativewind/preset')],
  // dark / light comes from the user's Profile setting, not the phone's
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        page: 'var(--bg-main)',
        card: 'var(--bg-input)',
        ink: 'var(--text-main)',
        muted: 'var(--text-muted)',
        line: 'var(--surface-border)',
        primary: 'var(--theme-base)',
        accent: 'var(--primary-color-start)',
        soft: 'var(--theme-soft)',
      },
    },
  },
}
