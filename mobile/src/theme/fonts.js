import * as Font from 'expo-font'
import { FONT_FAMILIES } from './options'

// only the 3 weights the app uses, file by file: requiring a font package's index would pack all of its 18 files
// (thin to black, plus italics) into the app, 165 files and 13 MB for the 11 fonts. Only the chosen font is loaded.
const FILES = {
  'inter': () => ({
    Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
    Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  }),
  'roboto': () => ({
    Roboto_400Regular: require('@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf'),
    Roboto_600SemiBold: require('@expo-google-fonts/roboto/600SemiBold/Roboto_600SemiBold.ttf'),
    Roboto_700Bold: require('@expo-google-fonts/roboto/700Bold/Roboto_700Bold.ttf'),
  }),
  'open-sans': () => ({
    OpenSans_400Regular: require('@expo-google-fonts/open-sans/400Regular/OpenSans_400Regular.ttf'),
    OpenSans_600SemiBold: require('@expo-google-fonts/open-sans/600SemiBold/OpenSans_600SemiBold.ttf'),
    OpenSans_700Bold: require('@expo-google-fonts/open-sans/700Bold/OpenSans_700Bold.ttf'),
  }),
  'poppins': () => ({
    Poppins_400Regular: require('@expo-google-fonts/poppins/400Regular/Poppins_400Regular.ttf'),
    Poppins_600SemiBold: require('@expo-google-fonts/poppins/600SemiBold/Poppins_600SemiBold.ttf'),
    Poppins_700Bold: require('@expo-google-fonts/poppins/700Bold/Poppins_700Bold.ttf'),
  }),
  'lato': () => ({
    Lato_400Regular: require('@expo-google-fonts/lato/400Regular/Lato_400Regular.ttf'),
    Lato_700Bold: require('@expo-google-fonts/lato/700Bold/Lato_700Bold.ttf'),
  }),
  'nunito-sans': () => ({
    NunitoSans_400Regular: require('@expo-google-fonts/nunito-sans/400Regular/NunitoSans_400Regular.ttf'),
    NunitoSans_600SemiBold: require('@expo-google-fonts/nunito-sans/600SemiBold/NunitoSans_600SemiBold.ttf'),
    NunitoSans_700Bold: require('@expo-google-fonts/nunito-sans/700Bold/NunitoSans_700Bold.ttf'),
  }),
  'source-sans': () => ({
    SourceSans3_400Regular: require('@expo-google-fonts/source-sans-3/400Regular/SourceSans3_400Regular.ttf'),
    SourceSans3_600SemiBold: require('@expo-google-fonts/source-sans-3/600SemiBold/SourceSans3_600SemiBold.ttf'),
    SourceSans3_700Bold: require('@expo-google-fonts/source-sans-3/700Bold/SourceSans3_700Bold.ttf'),
  }),
  'ibm-plex': () => ({
    IBMPlexSans_400Regular: require('@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf'),
    IBMPlexSans_600SemiBold: require('@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf'),
    IBMPlexSans_700Bold: require('@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.ttf'),
  }),
  'manrope': () => ({
    Manrope_400Regular: require('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf'),
    Manrope_600SemiBold: require('@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf'),
    Manrope_700Bold: require('@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf'),
  }),
  'work-sans': () => ({
    WorkSans_400Regular: require('@expo-google-fonts/work-sans/400Regular/WorkSans_400Regular.ttf'),
    WorkSans_600SemiBold: require('@expo-google-fonts/work-sans/600SemiBold/WorkSans_600SemiBold.ttf'),
    WorkSans_700Bold: require('@expo-google-fonts/work-sans/700Bold/WorkSans_700Bold.ttf'),
  }),
  'dm-sans': () => ({
    DMSans_400Regular: require('@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf'),
    DMSans_600SemiBold: require('@expo-google-fonts/dm-sans/600SemiBold/DMSans_600SemiBold.ttf'),
    DMSans_700Bold: require('@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf'),
  }),
}

const WEIGHTS = ['400Regular', '600SemiBold', '700Bold']

export const fontOf = (id) => FONT_FAMILIES.find((font) => font.id === id) || FONT_FAMILIES[0]

/** the font file name for a weight, e.g. Inter_600SemiBold; null for the phone font */
export function fontFileName(font, weight) {
  if (!font.family) return null
  const bold = Number(weight) >= 700 || weight === 'bold'
  const semi = !bold && Number(weight) >= 500
  const name = bold ? '700Bold' : semi ? (font.noSemiBold ? '700Bold' : '600SemiBold') : '400Regular'
  return `${font.family}_${name}`
}

/** loads the 3 weights of one font (the phone font needs nothing) */
export async function loadFont(id) {
  const font = fontOf(id)
  const files = FILES[font.id]
  if (!files) return
  const all = files()
  const wanted = {}
  for (const weight of WEIGHTS) {
    const name = `${font.family}_${weight}`
    if (all[name]) wanted[name] = all[name]
  }
  await Font.loadAsync(wanted)
}
