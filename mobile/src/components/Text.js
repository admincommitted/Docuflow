import { Platform, Text as NativeText, StyleSheet } from 'react-native'
import { cssInterop } from 'nativewind'
import { useTheme } from '../theme/ThemeProvider'

/**
 * All text of the app: the user's font in the right weight file (Android does not make bold from one file), and the
 * theme's text colour unless a class or style sets one. Classes work as usual: <Text className="text-sm font-semibold">.
 */

const COLOR_CLASS = /(^|\s)text-(ink|muted|primary|accent|white|black|red-\d+|green-\d+|amber-\d+|blue-\d+)(\s|$)/
const WEIGHT_CLASS = { 'font-bold': 700, 'font-semibold': 600, 'font-medium': 500 }

const weightOfClass = (className = '') =>
  className
    .split(/\s+/)
    .map((name) => WEIGHT_CLASS[name])
    .find(Boolean) ?? 400

// phone: NativeWind turns the classes into a style object, so the weight and colour are read from it
function PhoneText({ style, ...props }) {
  const { colors, familyFor } = useTheme()
  const flat = StyleSheet.flatten(style) || {}
  const family = familyFor(flat.fontWeight ?? 400)
  const fontStyle = family ? { fontFamily: family, fontWeight: undefined } : null
  return <NativeText {...props} style={[{ color: colors.ink }, flat, fontStyle]} />
}
cssInterop(PhoneText, { className: 'style' })

// web preview: the classes stay CSS classes, so an inline colour is added only when no class or style gives one
function WebText({ className = '', style, ...props }) {
  const { colors, familyFor } = useTheme()
  const flat = StyleSheet.flatten(style) || {}
  const family = familyFor(weightOfClass(className))
  const color = COLOR_CLASS.test(className) || flat.color ? null : { color: colors.ink }
  return <NativeText {...props} className={className} style={[color, family && { fontFamily: family }, flat]} />
}

export default Platform.OS === 'web' ? WebText : PhoneText
