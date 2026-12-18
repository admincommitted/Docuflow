import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Bell, ChevronRight } from 'lucide-react-native'
import Text from '../components/Text'
import StackScreen from '../components/StackScreen'
import { Empty } from '../components/bits'
import { Card } from '../components/ui'
import { useAlertsStore } from '../alerts/alertsStore'
import { refreshCounts, SOURCES } from '../alerts/checkAlerts'
import { useTheme } from '../theme/ThemeProvider'

const timeOf = (at) => {
  const minutes = Math.round((Date.now() - at) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  return `${Math.round(minutes / 60)} h ago`
}

/** Work waiting for the user, read fresh when this page opens; tap a line for its list, already filtered. */
export default function AlertsScreen() {
  const { colors } = useTheme()
  const counts = useAlertsStore((state) => state.counts)
  const at = useAlertsStore((state) => state.at)
  const [checking, setChecking] = useState(true)

  const refresh = async () => {
    setChecking(true)
    await refreshCounts()
    setChecking(false)
  }
  useEffect(() => {
    let live = true
    refreshCounts().finally(() => live && setChecking(false))
    return () => {
      live = false
    }
  }, [])

  const lines = SOURCES.filter((source) => counts?.[source.key] != null)
  const waiting = lines.filter((source) => counts[source.key] > 0)

  return (
    <StackScreen
      title="Alerts"
      subtitle={checking ? 'Checking…' : at ? `Checked ${timeOf(at)} · pull down to check again` : 'Pull down to check'}
      refreshing={checking && Boolean(counts)}
      onRefresh={refresh}
    >
      {lines.length ? (
        <Card className="mt-1 py-0">
          {lines.map((source, index) => {
            const count = counts[source.key]
            return (
              <Pressable
                key={source.key}
                onPress={() => router.push({ ...source.to, params: { ...source.to.params, at: Date.now() } })}
                accessibilityRole="button"
                className={`flex-row items-center gap-3 py-3.5 active:opacity-70 ${index < lines.length - 1 ? 'border-b border-line' : ''}`}
              >
                <View className={`h-2.5 w-2.5 rounded-full ${count ? 'bg-red-600' : 'bg-line'}`} />
                <Text className={`flex-1 text-sm ${count ? 'font-bold' : 'text-muted'}`}>{source.label(count)}</Text>
                <ChevronRight size={16} color={colors.muted} />
              </Pressable>
            )
          })}
        </Card>
      ) : (
        <Empty
          icon={Bell}
          title={checking ? 'Checking…' : 'Nothing to watch'}
          hint="Expenses and bills to approve, jobs to pay and your DSR plan show here for those who handle them."
        />
      )}
      {lines.length && !waiting.length && !checking ? (
        <Text className="mt-3 text-center text-sm text-muted">All clear, nothing is waiting for you.</Text>
      ) : null}
    </StackScreen>
  )
}
