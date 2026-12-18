import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Platform, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { rem, vars } from 'nativewind'
import { useAppearanceStore } from '../store/appearanceStore'
import { fontFileName, fontOf, loadFont } from './fonts'
import { COLOR_THEMES, FONT_SIZE, SURFACES } from './options'

const ThemeContext = createContext(null)

// 1rem on the phone at the default size; the text size setting scales the whole app (text and spacing), like the web zoom
const BASE_REM = 14

const clampSize = (size) => Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Number(size) || FONT_SIZE.default))

/** soft tint of the theme colour, for selected chips and icon backgrounds */
function softOf(hex, dark) {
  const n = parseInt(hex.slice(1), 16)
  const mix = dark ? 0.22 : 0.12
  const base = dark ? 0 : 255
  const part = (shift) => Math.round(((n >> shift) & 255) * mix + base * (1 - mix))
  return `rgb(${part(16)}, ${part(8)}, ${part(0)})`
}

export function ThemeProvider({ children }) {
  const { themeMode, colorTheme, fontFamily, fontSize } = useAppearanceStore()
  const [loadedFont, setLoadedFont] = useState(null)
  const dark = themeMode === 'dark'
  const theme = COLOR_THEMES.find((item) => item.id === colorTheme) || COLOR_THEMES[0]
  const font = fontOf(fontFamily)
  const scale = clampSize(fontSize) / FONT_SIZE.default

  useEffect(() => {
    let live = true
    loadFont(font.id)
      .then(() => live && setLoadedFont(font.id))
      .catch(() => live && setLoadedFont(null))
    return () => {
      live = false
    }
  }, [font.id])

  useEffect(() => {
    const size = Math.round(BASE_REM * scale * 100) / 100
    if (Platform.OS === 'web') globalThis.document.documentElement.style.fontSize = `${size}px`
    else rem.set(size)
  }, [scale])

  const value = useMemo(() => {
    const surface = dark ? SURFACES.dark : SURFACES.light
    const colors = { ...surface, primary: theme.primary, accent: theme.accent, soft: softOf(theme.primary, dark) }
    const fontReady = loadedFont === font.id
    return {
      dark,
      colors,
      scale,
      font,
      fontReady,
      // a font file for a weight, or null (the phone font / not loaded yet)
      familyFor: (weight) => (fontReady ? fontFileName(font, weight) : null),
      cssVars: vars({
        '--bg-main': colors.page,
        '--bg-input': colors.card,
        '--text-main': colors.ink,
        '--text-muted': colors.muted,
        '--surface-border': colors.line,
        '--theme-base': colors.primary,
        '--primary-color-start': colors.accent,
        '--theme-soft': colors.soft,
      }),
    }
  }, [dark, theme, scale, font, loadedFont])

  useEffect(() => {
    if (Platform.OS !== 'web') return
    const family = value.familyFor(400)
    globalThis.document.body.style.fontFamily = family ? `${family}, system-ui, sans-serif` : 'system-ui, sans-serif'
  }, [value])

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[value.cssVars, { flex: 1, backgroundColor: value.colors.page }]}>{children}</View>
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
