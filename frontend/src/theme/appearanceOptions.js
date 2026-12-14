/** Colour themes: `primary` drives buttons, active menu, focus; `accent` is the second end of gradients. */
export const COLOR_THEMES = [
  { id: 'ocean', label: 'Electric Blue', primary: '#0b5cff', accent: '#4c8dff' },
  { id: 'teal', label: 'Docuflow Teal', primary: '#0f766e', accent: '#14b8a6' },
  { id: 'indigo', label: 'Indigo', primary: '#4338ca', accent: '#6366f1' },
  { id: 'emerald', label: 'Emerald', primary: '#047857', accent: '#10b981' },
  { id: 'royal', label: 'Royal Purple', primary: '#6d28d9', accent: '#8b5cf6' },
  { id: 'crimson', label: 'Crimson', primary: '#be123c', accent: '#f43f5e' },
  { id: 'amber', label: 'Amber', primary: '#b45309', accent: '#f59e0b' },
  { id: 'cyan', label: 'Cyan', primary: '#0e7490', accent: '#06b6d4' },
  { id: 'slate', label: 'Slate', primary: '#334155', accent: '#64748b' },
  { id: 'graphite', label: 'Graphite', primary: '#27272a', accent: '#52525b' },
]

/** Font families; `google` is the Google Fonts family name, loaded only when the font is picked. */
export const FONT_FAMILIES = [
  { id: 'inter', label: 'Inter', stack: "'Inter', system-ui, sans-serif", google: 'Inter' },
  { id: 'roboto', label: 'Roboto', stack: "'Roboto', system-ui, sans-serif", google: 'Roboto' },
  { id: 'open-sans', label: 'Open Sans', stack: "'Open Sans', system-ui, sans-serif", google: 'Open Sans' },
  { id: 'poppins', label: 'Poppins', stack: "'Poppins', system-ui, sans-serif", google: 'Poppins' },
  { id: 'lato', label: 'Lato', stack: "'Lato', system-ui, sans-serif", google: 'Lato' },
  { id: 'nunito-sans', label: 'Nunito Sans', stack: "'Nunito Sans', system-ui, sans-serif", google: 'Nunito Sans' },
  {
    id: 'source-sans',
    label: 'Source Sans 3',
    stack: "'Source Sans 3', system-ui, sans-serif",
    google: 'Source Sans 3',
  },
  { id: 'ibm-plex', label: 'IBM Plex Sans', stack: "'IBM Plex Sans', system-ui, sans-serif", google: 'IBM Plex Sans' },
  { id: 'manrope', label: 'Manrope', stack: "'Manrope', system-ui, sans-serif", google: 'Manrope' },
  { id: 'work-sans', label: 'Work Sans', stack: "'Work Sans', system-ui, sans-serif", google: 'Work Sans' },
  { id: 'dm-sans', label: 'DM Sans', stack: "'DM Sans', system-ui, sans-serif", google: 'DM Sans' },
  { id: 'segoe', label: 'Segoe UI (system)', stack: "'Segoe UI', system-ui, sans-serif", google: null },
]

export const FONT_SIZE = { min: 11, max: 18, default: 13 }

export const DEFAULT_APPEARANCE = {
  themeMode: 'light',
  colorTheme: 'ocean',
  fontFamily: 'inter',
  fontSize: FONT_SIZE.default,
  sidebarCollapsed: false,
}
