import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Database } from 'lucide-react-native'
import StackScreen from '../../components/StackScreen'
import Text from '../../components/Text'
import { Empty } from '../../components/bits'
import { cardLift } from '../../components/ui'
import { masterListQuery } from '../../api/masters'
import { mastersFor } from '../../masters/catalogue'
import { useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

/** Masters: one card per master the user may open (same list and names as the web Masters menu). */
export default function MastersHome() {
  const pages = useSessionStore((state) => state.pages)
  const queryClient = useQueryClient()
  const { colors, dark } = useTheme()
  const masters = mastersFor(pages)

  return (
    <StackScreen title="Masters" subtitle={`${masters.length} master${masters.length === 1 ? '' : 's'} · tap one to open`}>
      {!masters.length ? (
        <Empty icon={Database} title="No masters for you" hint="Ask the admin for the master pages." />
      ) : (
        <View className="mt-1 flex-row flex-wrap justify-between gap-y-3">
          {masters.map((master) => {
            const Icon = master.icon
            const firstFilters = Object.fromEntries(master.filters.map((filter) => [filter.key, filter.initial]))
            return (
              <Pressable
                key={master.key}
                // the list starts loading as the finger touches the card
                onPressIn={() => queryClient.prefetchQuery(masterListQuery(master, master.params?.(firstFilters)))}
                onPress={() => router.push(`/masters/${master.key}`)}
                accessibilityRole="button"
                accessibilityLabel={master.title}
                className="w-[48.5%] rounded-2xl border border-line bg-card p-3 active:opacity-80"
                style={cardLift(dark)}
              >
                <View className="flex-row items-start justify-between">
                  <View className="h-10 w-10 items-center justify-center rounded-xl bg-soft">
                    <Icon size={20} color={colors.primary} />
                  </View>
                  <ChevronRight size={16} color={colors.muted} />
                </View>
                <Text className="mt-2.5 text-sm font-bold" numberOfLines={2}>
                  {master.title}
                </Text>
                <Text className="mt-0.5 text-[11px] leading-4 text-muted" numberOfLines={2}>
                  {master.note}
                </Text>
                {!master.canEdit ? <Text className="mt-1 text-[10px] font-semibold text-muted">View only</Text> : null}
              </Pressable>
            )
          })}
        </View>
      )}
    </StackScreen>
  )
}
