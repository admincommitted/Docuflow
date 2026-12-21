import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, ChevronRight, ClipboardList, Database, FilePlus2, FileText } from 'lucide-react-native'
import Avatar from '../../components/Avatar'
import Text from '../../components/Text'
import { Card, Screen, SectionTitle } from '../../components/ui'
import { profileApi } from '../../api/client'
import { dsrApi } from '../../api/dsr'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { totalOf, useAlertsStore } from '../../alerts/alertsStore'
import { useTheme } from '../../theme/ThemeProvider'
import { mastersFor } from '../../masters/catalogue'
import { masterListQuery } from '../../api/masters'
import { canEditQuotations, canSeeQuotations, quotationListQuery } from '../../api/quotations'


/** one row of the menu; the page's data starts loading as the finger touches it (onPressIn) */
function Row({ icon: Icon, title, note, badge, onPress, onPrefetch, last }) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPrefetch}
      accessibilityRole="button"
      accessibilityLabel={title}
      className={`flex-row items-center gap-3 px-3 py-3 active:bg-soft ${last ? '' : 'border-b border-line'}`}
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-soft">
        <Icon size={18} color={colors.primary} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold">{title}</Text>
        {note ? <Text className="mt-0.5 text-xs text-muted">{note}</Text> : null}
      </View>
      {badge ? (
        <View className="min-w-5 items-center rounded-full bg-red-600 px-1.5 py-0.5">
          <Text className="text-[10px] font-bold text-white">{badge}</Text>
        </View>
      ) : null}
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  )
}

/** Menu tab: the pages that do not need their own tab (DSR, Profile, alerts …); new modules are added here. */
export default function MenuScreen() {
  const queryClient = useQueryClient()
  const { colors } = useTheme()
  const user = useSessionStore((state) => state.user) ?? {}
  const pages = useSessionStore((state) => state.pages)
  const { data: profile } = useQuery({ queryKey: ['profile'], queryFn: profileApi.get, staleTime: 5 * 60 * 1000 })
  const unread = useAlertsStore((state) => totalOf(state.counts))
  const dsr = canOpen(pages, 'dsr-review', 'dsr-close', 'dsr-plan')
  const addBoe = canOpen(pages, 'import-operation', 'export-operation')
  const role = user.designation || user.roles?.join(', ')
  const masters = mastersFor(pages)
  // Quotation page: view, estimate, edit; Quotation View alone: view and estimate only (the server checks the same)
  const quotations = canSeeQuotations(pages)

  // the DSR page opens on "My plan" (planners) or "All open", first page, no filter
  const prefetchDsr = () => {
    const filters = { view: canOpen(pages, 'dsr-plan') ? 'none' : 'all', recordType: '', priority: false, search: '', from: '', to: '' }
    queryClient.prefetchInfiniteQuery({
      queryKey: ['dsr', filters],
      queryFn: ({ pageParam }) => dsrApi.list(filters, pageParam),
      initialPageParam: 1,
    })
  }
  const prefetchProfile = () => queryClient.prefetchQuery({ queryKey: ['profile'], queryFn: profileApi.get })

  const pagesList = [
    dsr && {
      icon: ClipboardList,
      title: 'DSR',
      note: 'Open and closed DSR, plan and return',
      onPress: () => router.navigate('/dsr'),
      onPrefetch: prefetchDsr,
    },
    addBoe && {
      icon: FilePlus2,
      title: 'Add BOE / SB',
      note: 'By hand, with the document or photos',
      onPress: () => router.push('/new-job'),
    },
    masters.length > 0 && {
      icon: Database,
      title: 'Masters',
      note: masters.map((master) => master.title).slice(0, 4).join(', ') + (masters.length > 4 ? ' …' : ''),
      onPress: () => router.push('/masters'),
      onPrefetch: () => masters.forEach((master) => queryClient.prefetchQuery(masterListQuery(master, master.params?.({})))),
    },
    quotations && {
      icon: FileText,
      title: 'Quotation',
      note: canEditQuotations(pages) ? 'Client rate cards: add, renew, estimate, share' : 'Client rate cards: view, estimate, share',
      onPress: () => router.push('/quotations'),
      onPrefetch: () => queryClient.prefetchQuery(quotationListQuery({ status: 'active', expiry: '' })),
    },
    {
      icon: Bell,
      title: 'Alerts',
      note: 'New work for you, and phone notifications',
      badge: unread ? (unread > 9 ? '9+' : String(unread)) : null,
      onPress: () => router.push('/alerts'),
    },
  ].filter(Boolean)

  return (
    <Screen title="Menu">
      <Pressable
        onPress={() => router.navigate('/profile')}
        onPressIn={prefetchProfile}
        accessibilityRole="button"
        accessibilityLabel="Profile"
        className="mt-1 active:opacity-80"
      >
        <Card className="flex-row items-center gap-3">
          <Avatar name={user.name} photoVersion={profile?.photoVersion} size={48} />
          <View className="flex-1">
            <Text className="text-base font-bold" numberOfLines={1}>
              {user.name || 'Profile'}
            </Text>
            <Text className="mt-0.5 text-xs text-muted" numberOfLines={1}>
              {role ? `${role} · ` : ''}Profile, look, text size, sign out
            </Text>
          </View>
          <ChevronRight size={18} color={colors.muted} />
        </Card>
      </Pressable>

      <SectionTitle>Pages</SectionTitle>
      <View className="overflow-hidden rounded-xl border border-line bg-card">
        {pagesList.map((item, index) => (
          <Row key={item.title} {...item} last={index === pagesList.length - 1} />
        ))}
      </View>
      <Text className="mt-3 px-1 text-xs text-muted">More pages come here as they move to the phone.</Text>
    </Screen>
  )
}
