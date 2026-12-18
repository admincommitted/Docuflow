import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardList, Receipt, Wallet } from 'lucide-react-native'
import Text from './Text'
import { SectionTitle, cardLift } from './ui'
import { countsQuery, workApi } from '../api/work'
import { canOpen } from '../store/sessionStore'
import { useTheme } from '../theme/ThemeProvider'
import { todayIso } from '../lib/dates'

/**
 * What waits for an approver (admin / director / accounts): one line per list, a "Today" and an "All waiting"
 * button. Today = BE / SB date today, the same as the web dashboard. A tap opens the Work list already filtered.
 */
const ROWS = [
  { kind: 'expenses', pages: ['approvals', 'approval-expense'], label: 'Expenses to approve', icon: Wallet, status: 'pending', today: 'count12lbl' },
  { kind: 'bills', pages: ['approvals', 'approval-bill'], label: 'Bills to approve', icon: Receipt, status: 'pending', today: 'count11lbl' },
  { kind: 'accounts', pages: ['account-pay'], label: 'Jobs to pay', icon: Wallet, status: 'toPay', today: 'count14lbl' },
]

// at: so the same button opens its list again after the user moved away from it
function go(row, onlyToday) {
  const day = onlyToday ? todayIso() : ''
  router.navigate({ pathname: '/work-queue', params: { kind: row.kind, status: row.status, from: day, to: day, at: Date.now() } })
}

const number = (value) => (value == null ? '–' : (Number(value) || 0).toLocaleString('en-IN'))

function CountButton({ label, value, warn, onPress, onPressIn }) {
  const busy = Number(value) > 0
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${number(value)}`}
      className={`flex-1 rounded-xl px-3 py-2 active:opacity-70 ${busy && warn ? 'bg-amber-50' : 'bg-soft'}`}
    >
      <Text className={`text-lg font-bold ${busy && warn ? 'text-amber-700' : ''}`}>{number(value)}</Text>
      <Text className="text-[11px] text-muted">{label}</Text>
    </Pressable>
  )
}

export default function WaitingForYou({ pages, values }) {
  const { colors, dark } = useTheme()
  const queryClient = useQueryClient()
  const rows = ROWS.filter((row) => canOpen(pages, ...row.pages))
  const seesDsr = canOpen(pages, 'dsr-review', 'dsr-close', 'dsr-plan')
  const counts = useQuery({ ...countsQuery, enabled: rows.length > 0 })
  if (!rows.length && !seesDsr) return null

  const today = todayIso()
  const filtersOf = (row, onlyToday) => ({ status: row.status, recordType: '', search: '', from: onlyToday ? today : '', to: onlyToday ? today : '' })
  // the list starts loading on touch, so it is there when the screen opens
  const warm = (row, onlyToday) =>
    queryClient.prefetchInfiniteQuery({
      queryKey: ['work', 'list', row.kind, filtersOf(row, onlyToday)],
      queryFn: ({ pageParam }) => workApi.list(row.kind, filtersOf(row, onlyToday), pageParam),
      initialPageParam: 1,
    })

  return (
    <>
      <SectionTitle>Waiting for you</SectionTitle>
      <View className="gap-3">
        {rows.map((row) => {
          const Icon = row.icon
          return (
            <View key={row.kind} style={cardLift(dark)} className="rounded-2xl bg-card p-3">
              <View className="mb-2 flex-row items-center gap-2">
                <View className="h-7 w-7 items-center justify-center rounded-full bg-soft">
                  <Icon size={15} color={colors.primary} />
                </View>
                <Text className="text-sm font-semibold">{row.label}</Text>
              </View>
              <View className="flex-row gap-2">
                <CountButton label="Today" value={values[row.today]} onPress={() => go(row, true)} onPressIn={() => warm(row, true)} />
                <CountButton
                  label="All waiting"
                  value={counts.data?.[row.kind]}
                  warn
                  onPress={() => go(row, false)}
                  onPressIn={() => warm(row, false)}
                />
              </View>
            </View>
          )
        })}
        {seesDsr ? (
          <Pressable
            onPress={() => router.navigate({ pathname: '/dsr', params: { view: 'all', at: Date.now() } })}
            accessibilityRole="button"
            style={cardLift(dark)}
            className="flex-row items-center gap-2 rounded-2xl bg-card p-3 active:opacity-70"
          >
            <View className="h-7 w-7 items-center justify-center rounded-full bg-soft">
              <ClipboardList size={15} color={colors.primary} />
            </View>
            <Text className="flex-1 text-sm font-semibold">DSR open</Text>
            <Text className="text-lg font-bold">{number(values.count13lbl)}</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  )
}
