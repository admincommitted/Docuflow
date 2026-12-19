import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft } from 'lucide-react-native'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

/**
 * A page opened on top of the tabs (job details, search …): back arrow, title, scrolling content.
 * `title` is always the page's name; what it is about (BE / SB no, party) goes in `subtitle`.
 */
export default function StackScreen({ title, subtitle, right, children, scroll = true, refreshing, onRefresh, subtitleLines = 1 }) {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const Body = scroll ? ScrollView : View
  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-1 px-1.5 pb-1.5 pt-1.5">
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
        >
          <ChevronLeft size={24} color={colors.ink} />
        </Pressable>
        <View className="flex-1">
          <Text className="text-lg font-bold" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text className="text-xs text-muted" numberOfLines={subtitleLines}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      <Body
        className="flex-1"
        contentContainerStyle={scroll ? { paddingHorizontal: 12, paddingBottom: insets.bottom + 24 } : undefined}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          scroll && onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.primary} />
          ) : undefined
        }
      >
        {children}
      </Body>
    </View>
  )
}
