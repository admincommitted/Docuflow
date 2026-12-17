import { COLOR_THEMES, DEFAULT_APPEARANCE, FONT_FAMILIES, FONT_SIZE } from './appearanceOptions'
import { refreshLegacyColors } from './legacyColors'

const LIGHT_SURFACES = {
  '--bg-main': '#f6f7f9',
  '--bg-input': '#ffffff',
  '--text-main': '#0a0a0a',
  '--text-muted': '#333333', // secondary text: a lighter black, not grey
  '--surface-border': '#e7e9ee',
}

// true black, the theme colour only on buttons / active items
const DARK_SURFACES = {
  '--bg-main': '#000000',
  '--bg-input': '#0b0b0c',
  '--text-main': '#f5f5f5',
  '--text-muted': '#e0e0e0', // secondary text: a softer white, not grey
  '--surface-border': '#222225',
}

const loadedFonts = new Set()

function loadGoogleFont(font) {
  if (!font.google || loadedFonts.has(font.id)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font.google)}:wght@400;500;600;700&display=swap`
  document.head.appendChild(link)
  loadedFonts.add(font.id)
}

const clampFontSize = (size) => Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Number(size) || FONT_SIZE.default))

/** Puts the user's appearance on <html>: colour variables, dark / light, font family and size (the whole app scales). */
export function applyAppearance(appearance) {
  const settings = { ...DEFAULT_APPEARANCE, ...appearance }
  const root = document.documentElement
  const theme = COLOR_THEMES.find((item) => item.id === settings.colorTheme) || COLOR_THEMES[0]
  const font = FONT_FAMILIES.find((item) => item.id === settings.fontFamily) || FONT_FAMILIES[0]
  const isDark = settings.themeMode === 'dark'

  root.dataset.theme = isDark ? 'dark' : 'light'
  const variables = {
    ...(isDark ? DARK_SURFACES : LIGHT_SURFACES),
    '--theme-base': theme.primary,
    '--primary-color-start': theme.accent,
    '--lg-head': isDark ? '#f5f5f5' : '#111827',
    '--lg-line': isDark ? '#222225' : '#e7e9ee',
    '--lg-page': isDark ? '#141416' : '#f3f4f6',
    '--app-font': font.stack,
  }
  for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value)
  // old browsers: the theme colours are worked out again in plain rgb
  refreshLegacyColors()

  loadGoogleFont(font)
  // zoom on the app container, not on <html>: popups (menus, selects, tooltips) are placed in <body> by pixel
  // position, and a zoomed <html> would scale those positions too and push them off screen
  root.style.zoom = ''
  const app = document.getElementById('root')
  if (app) app.style.zoom = String(clampFontSize(settings.fontSize) / FONT_SIZE.default)
}
