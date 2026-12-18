import { Platform, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Haptics from 'expo-haptics'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

/** The tab bar floats above the bottom edge as a slim rounded card; the open tab shows a solid icon and label in the theme colour. */
export default function FloatingTabBar({ state, descriptors, emitter, navigateToTab }) {
  const insets = useSafeAreaInsets()
  const { colors, dark } = useTheme()
  // tabs hidden for this user (href: null becomes display: none) are left out
  const routes = state.routes.filter((route) => descriptors[route.key].options.tabBarItemStyle?.display !== 'none')
  // a page opened from Menu (DSR, Profile) keeps the Menu tab lit
  const current = state.routes[state.index]
  const litName = descriptors[current.key].options.tabOf ?? current.name

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(insets.bottom, 10) + 4 }}
    >
      <View
        className="flex-row rounded-2xl border border-line bg-card px-1 py-0.5"
        style={{
          shadowColor: '#000',
          shadowOpacity: dark ? 0.5 : 0.12,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 10,
        }}
      >
        {routes.map((route) => {
          const { options } = descriptors[route.key]
          const focused = route.name === litName
          const onIt = current.key === route.key
          const Icon = focused && options.tabIconActive ? options.tabIconActive : options.tabIcon
          const open = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
            if (onIt || event.defaultPrevented) return
            if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {})
            navigateToTab(route.key)
          }
          return (
            <Pressable
              key={route.key}
              onPress={open}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.title}
              className="flex-1 items-center justify-center py-1.5"
            >
              <Icon size={20} color={focused ? colors.primary : colors.muted} strokeWidth={1.8} />
              <Text
                numberOfLines={1}
                className={`mt-0.5 text-[10px] ${focused ? 'font-bold' : 'font-medium'}`}
                style={{ color: focused ? colors.primary : colors.muted }}
              >
                {options.title}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
