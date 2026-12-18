// Same themes, fonts and sizes as the web app (frontend/src/theme/appearanceOptions.js); the server checks these ids
export const COLOR_THEMES = [
  { id: 'ocean', label: 'Electric Blue', primary: '#0b5cff', accent: '#4c8dff' },
  { id: 'teal', label: 'Ubiq Teal', primary: '#0f766e', accent: '#14b8a6' },
  { id: 'indigo', label: 'Indigo', primary: '#4338ca', accent: '#6366f1' },
  { id: 'emerald', label: 'Emerald', primary: '#047857', accent: '#10b981' },
  { id: 'royal', label: 'Royal Purple', primary: '#6d28d9', accent: '#8b5cf6' },
  { id: 'crimson', label: 'Crimson', primary: '#be123c', accent: '#f43f5e' },
  { id: 'amber', label: 'Amber', primary: '#b45309', accent: '#f59e0b' },
  { id: 'cyan', label: 'Cyan', primary: '#0e7490', accent: '#06b6d4' },
  { id: 'slate', label: 'Slate', primary: '#334155', accent: '#64748b' },
  { id: 'graphite', label: 'Graphite', primary: '#27272a', accent: '#52525b' },
]

// each font: its file names (400 / 600 / 700); Segoe UI is the phone's own font
export const FONT_FAMILIES = [
  { id: 'inter', label: 'Inter', family: 'Inter' },
  { id: 'roboto', label: 'Roboto', family: 'Roboto' },
  { id: 'open-sans', label: 'Open Sans', family: 'OpenSans' },
  { id: 'poppins', label: 'Poppins', family: 'Poppins' },
  { id: 'lato', label: 'Lato', family: 'Lato', noSemiBold: true },
  { id: 'nunito-sans', label: 'Nunito Sans', family: 'NunitoSans' },
  { id: 'source-sans', label: 'Source Sans 3', family: 'SourceSans3' },
  { id: 'ibm-plex', label: 'IBM Plex Sans', family: 'IBMPlexSans' },
  { id: 'manrope', label: 'Manrope', family: 'Manrope' },
  { id: 'work-sans', label: 'Work Sans', family: 'WorkSans' },
  { id: 'dm-sans', label: 'DM Sans', family: 'DMSans' },
  { id: 'segoe', label: 'Phone font', family: null },
]

export const FONT_SIZE = { min: 11, max: 18, default: 13 }

export const DEFAULT_APPEARANCE = {
  themeMode: 'light',
  colorTheme: 'ocean',
  fontFamily: 'inter',
  fontSize: FONT_SIZE.default,
  sidebarCollapsed: false,
}

// same surfaces as the web app: light grey page with white cards, or true black.
// Second-level text is a shade of black (light) or white (dark), never a washed-out grey, so it stays easy to read.
export const SURFACES = {
  light: { page: '#f6f7f9', card: '#ffffff', ink: '#0a0a0a', muted: '#333333', line: '#e4e4e7' },
  dark: { page: '#000000', card: '#111113', ink: '#ffffff', muted: '#dedede', line: '#2a2a2e' },
}
