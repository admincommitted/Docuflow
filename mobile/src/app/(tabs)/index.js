import { useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  DoorOpen,
  FileCheck,
  Hourglass,
  Search,
  Truck,
  Bell,
} from 'lucide-react-native'
import Text from '../../components/Text'
import HomeCharts, { chartQueries } from '../../components/HomeCharts'
import { cardLift, HeaderButton, Screen, SectionTitle, Segmented } from '../../components/ui'
import WaitingForYou from '../../components/WaitingForYou'
import { totalOf, useAlertsStore } from '../../alerts/alertsStore'
import { analyticsApi } from '../../api/analytics'
import { ErrorBox, Loading } from '../../components/bits'
import { jobsApi } from '../../api/jobs'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

// the web dashboard counts the phone shows, and the list each one opens
const TILES = {
  import: [
    { key: 'count1lbl', label: 'Bill of entry today', icon: ArrowDownToLine, to: { type: 'import', view: 'today' } },
    { key: 'count2lbl', label: 'Yesterday BOE', icon: CalendarClock, to: { type: 'import', view: 'yesterday' } },
    { key: 'count6lbl', label: "Today's gatepass", icon: DoorOpen, to: { type: 'import', view: 'gatepass' } },
    { key: 'count18lbl', label: 'Release pending', icon: Hourglass, to: { type: 'import', view: 'pending' }, warn: true },
  ],
  export: [
    { key: 'count3lbl', label: 'Shipping bill today', icon: ArrowUpFromLine, to: { type: 'export', view: 'today' } },
    { key: 'count4lbl', label: 'Yesterday SB', icon: CalendarClock, to: { type: 'export', view: 'yesterday' } },
    { key: 'count5lbl', label: 'LEO today', icon: FileCheck, to: { type: 'export', view: 'today' } },
    { key: 'count19lbl', label: 'Handover pending', icon: Truck, to: { type: 'export', view: 'pending' }, warn: true },
  ],
}

const greeting = () => {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

const number = (value) => (Number(value) || 0).toLocaleString('en-IN')

function open(to) {
  // at: so the same tile opens its list again after the user moved away from it
  router.navigate({ pathname: '/jobs', params: { ...to, at: Date.now() } })
}

function Tile({ tile, value }) {
  const { colors, dark } = useTheme()
  const Icon = tile.icon
  const alert = tile.warn && value > 0
  return (
    <Pressable
      onPress={() => open(tile.to)}
      accessibilityRole="button"
      accessibilityLabel={`${tile.label}: ${number(value)}`}
      style={cardLift(dark)}
      className="w-[48.5%] rounded-2xl bg-card px-3.5 py-3.5 active:opacity-70"
    >
      <View className="flex-row items-start justify-between">
        <Text className={`text-2xl font-bold ${alert ? 'text-amber-600' : ''}`}>{number(value)}</Text>
        <View className={`h-9 w-9 items-center justify-center rounded-full ${alert ? 'bg-amber-100' : 'bg-soft'}`}>
          <Icon size={18} color={alert ? '#b45309' : colors.primary} />
        </View>
      </View>
      <Text className="mt-1.5 text-[13px] text-muted" numberOfLines={1}>
        {tile.label}
      </Text>
    </Pressable>
  )
}

function TileGroup({ title, tiles, values }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <View className="flex-row flex-wrap justify-between gap-y-3">
        {tiles.map((tile) => (
          <Tile key={tile.key} tile={tile} value={values[tile.key]} />
        ))}
      </View>
    </>
  )
}

export default function HomeScreen() {
  const user = useSessionStore((state) => state.user)
  const pages = useSessionStore((state) => state.pages)
  const queryClient = useQueryClient()
  const unread = useAlertsStore((state) => totalOf(state.counts))
  const seesCounts = canOpen(pages, 'dashboard')
  const seesCharts = canOpen(pages, 'dashboard-analytics')
  const [tab, setTab] = useState('overview')
  const counts = useQuery({ queryKey: ['counts'], queryFn: () => jobsApi.counts(false), enabled: seesCounts })
  const values = useMemo(
    () => Object.fromEntries((counts.data?.counts ?? []).map((count) => [count.key, count.value])),
    [counts.data],
  )

  // once the counts are in, the charts load quietly so the Analytics tab opens at once
  const countsReady = Boolean(counts.data) || !seesCounts
  useEffect(() => {
    if (seesCharts && countsReady) {
      queryClient.prefetchQuery(chartQueries.summary)
      queryClient.prefetchQuery(chartQueries.yearly('Import'))
    }
  }, [seesCharts, countsReady, queryClient])

  const [pulling, setPulling] = useState(false)
  // pull down reads again on the server (not its kept copy), for the open tab only
  const refresh = () => {
    const again = (queryKey, queryFn) => queryClient.fetchQuery({ queryKey, queryFn, staleTime: 0 })
    const jobs =
      tab === 'charts'
        ? [
            again(['analytics', 'summary'], () => analyticsApi.summary(true)),
            again(['analytics', 'pending'], () => analyticsApi.pending(true)),
          ]
        : [again(['counts'], () => jobsApi.counts(true))]
    setPulling(true)
    Promise.allSettled(jobs).finally(() => setPulling(false))
  }

  const firstName = (user?.name || '').split(' ')[0]
  const updated = counts.data?.loadedAt
    ? new Date(counts.data.loadedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <Screen
      title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
      subtitle={updated ? `Counts as of ${updated} · pull down to refresh` : "Today's shipments at a glance"}
      right={
        <View className="flex-row gap-2">
          <View>
            <HeaderButton icon={Bell} label={unread ? `Alerts, ${unread} new` : 'Alerts'} onPress={() => router.push('/alerts')} />
            {unread ? (
              <View pointerEvents="none" className="absolute -right-1 -top-1 min-w-[18px] items-center rounded-full bg-red-600 px-1">
                <Text className="text-[10px] font-bold" style={{ color: '#ffffff' }}>
                  {unread > 9 ? '9+' : unread}
                </Text>
              </View>
            ) : null}
          </View>
          <HeaderButton icon={Search} label="Search jobs" onPress={() => router.push('/search')} />
        </View>
      }
      refreshing={pulling}
      onRefresh={seesCounts || seesCharts ? refresh : undefined}
    >
      {seesCharts ? (
        <View className="mb-1">
          <Segmented
            small
            value={tab}
            onChange={setTab}
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'charts', label: 'Analytics' },
            ]}
          />
        </View>
      ) : null}
      {tab === 'charts' && seesCharts ? (
        <HomeCharts />
      ) : !seesCounts ? (
        <Text className="mt-4 text-sm text-muted">Use the Jobs tab to see your shipments.</Text>
      ) : counts.isLoading ? (
        <Loading label="Loading today's counts…" kind="tiles" />
      ) : counts.error ? (
        <ErrorBox message={counts.error.message} onRetry={() => counts.refetch()} />
      ) : (
        <>
          {canOpen(pages, 'import-operation') ? <TileGroup title="Import" tiles={TILES.import} values={values} /> : null}
          {canOpen(pages, 'export-operation') ? <TileGroup title="Export" tiles={TILES.export} values={values} /> : null}
          <WaitingForYou pages={pages} values={values} />
        </>
      )}
    </Screen>
  )
}
