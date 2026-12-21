import { Pressable } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Plus } from 'lucide-react-native'
import { useTheme } from '../theme/ThemeProvider'

// the floating tab bar is ~58 px tall and sits 4 px above the safe edge; the button floats 12 px over it
const OVER_TAB_BAR = 74

/** Room a list must leave at its end so its last row is not hidden under the floating button. */
export const FAB_SPACE = 64

/** The round "+" button at the bottom right, above the tab bar (Jobs: add a BOE / SB); overTabBar false on a page without it. */
export default function Fab({ onPress, onPressIn, label, icon: Icon = Plus, overTabBar = true }) {
  const insets = useSafeAreaInsets()
  const { colors, dark } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="absolute h-14 w-14 items-center justify-center rounded-full active:opacity-80"
      style={{
        right: 16,
        bottom: Math.max(insets.bottom, 10) + (overTabBar ? OVER_TAB_BAR : 8),
        backgroundColor: colors.primary,
        shadowColor: '#000',
        shadowOpacity: dark ? 0.5 : 0.22,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 8,
      }}
    >
      <Icon size={26} color="#ffffff" strokeWidth={2.2} />
    </Pressable>
  )
}
