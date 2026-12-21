import { memo, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlashList } from '@shopify/flash-list'
import { Database, Paperclip } from 'lucide-react-native'
import Text from '../../../components/Text'
import ListHeader from '../../../components/ListHeader'
import Fab, { FAB_SPACE } from '../../../components/Fab'
import FilterSheet, { ChipChoice, FilterGroup } from '../../../components/FilterSheet'
import { Badge, Empty, ErrorBox, Facts, Loading, Problem } from '../../../components/bits'
import { cardLift } from '../../../components/ui'
import { agentQuery, masterListQuery, optionQueries } from '../../../api/masters'
import { openDocument } from '../../../api/docs'
import { mastersFor } from '../../../masters/catalogue'
import { shareCsv } from '../../../lib/exportFile'
import { todayIso } from '../../../lib/dates'
import { useSessionStore } from '../../../store/sessionStore'
import { useTheme } from '../../../theme/ThemeProvider'

const words = (value) => String(value ?? '').toLowerCase()

/** One row of a master as a card: title, badges, a line under it and a few facts. Press-in starts loading the form. */
const MasterCard = memo(function MasterCard({ master, row, onOpen, onPrefetch, onFile }) {
  const { colors, dark } = useTheme()
  const card = master.card(row)
  const badges = card.badges.filter(Boolean)
  const hasFile = master.file?.has(row)
  return (
    <Pressable
      onPressIn={() => onPrefetch(row)}
      onPress={() => onOpen(row)}
      accessibilityRole="button"
      accessibilityLabel={card.title}
      className={`mb-3 rounded-2xl border border-line bg-card px-4 py-3 active:opacity-70 ${row.active === false ? 'opacity-60' : ''}`}
      style={cardLift(dark)}
    >
      <View className="flex-row items-start gap-2">
        <View className="flex-1">
          <Text className="text-[15px] font-bold" numberOfLines={2}>
            {card.title || '—'}
          </Text>
          {card.subtitle ? (
            <Text className="mt-0.5 text-xs text-muted" numberOfLines={1}>
              {card.subtitle}
            </Text>
          ) : null}
        </View>
        {hasFile ? (
          <Pressable
            onPress={() => onFile(row)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Open the file"
            className="h-8 w-8 items-center justify-center rounded-full bg-soft active:opacity-60"
          >
            <Paperclip size={15} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
      {badges.length ? (
        <View className="mt-2 flex-row flex-wrap gap-1.5">
          {badges.map((badge) => (
            <Badge key={badge.label} label={badge.label} tone={badge.tone} />
          ))}
        </View>
      ) : null}
      <Facts items={card.facts} className="mt-2.5" />
    </Pressable>
  )
})

/**
 * One master's list: page name on top with search, filters and Excel; cards; the floating + adds one.
 * The whole list comes at once (the biggest, Agents, is ~700 rows), so search and filters work on the phone at once.
 */
export default function MasterList() {
  const { kind } = useLocalSearchParams()
  const pages = useSessionStore((state) => state.pages)
  const master = mastersFor(pages).find((item) => item.key === kind)
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const initial = useMemo(() => Object.fromEntries((master?.filters ?? []).map((filter) => [filter.key, filter.initial])), [master])
  const [filters, setFilters] = useState(initial)
  const [draft, setDraft] = useState(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState(null)

  const params = master?.params?.(filters)
  const list = useQuery({ ...masterListQuery(master ?? { key: kind }, params), enabled: Boolean(master), placeholderData: keepPreviousData })
  const all = useMemo(() => list.data ?? [], [list.data])
  const rows = useMemo(() => {
    if (!master) return []
    const query = words(text.trim())
    return all.filter(
      (row) =>
        master.filters.every((filter) => filter.server || filter.test(row, filters[filter.key])) &&
        (!query || master.search.some((key) => words(row[key]).includes(query))),
    )
  }, [all, master, filters, text])

  if (!master) {
    return (
      <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
        <ListHeader title="Masters" onBack={() => router.back()} searchOpen={false} onSearchOpen={() => {}} />
        <Empty icon={Database} title="This master is not open for you" hint="Ask the admin for its page." />
      </View>
    )
  }

  const filtered = master.filters.some((filter) => filters[filter.key] !== filter.initial)
  const summary = master.filters
    .filter((filter) => filters[filter.key] !== filter.initial || filter.server)
    .map((filter) => {
      const options = typeof filter.options === 'function' ? filter.options(all) : filter.options
      return options.find((option) => option.value === filters[filter.key])?.label
    })
    .filter(Boolean)
    .join(' · ')

  const download = async () => {
    setExporting(true)
    setProblem(null)
    try {
      const columns = master.csv.map(([header, value]) => ({ header, value }))
      await shareCsv(`${master.key}-${todayIso()}.csv`, columns, rows)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setExporting(false)
    }
  }

  const open = (row) =>
    router.push({
      pathname: `/masters/${master.key}/form`,
      params: row ? { id: String(row.id) } : (master.newFrom?.(filters) ?? {}),
    })
  // the form's lists (and an agent's addresses / KYC) start loading as the finger touches
  const prefetch = (row) => {
    ;(master.needs ?? []).forEach((name) => queryClient.prefetchQuery(optionQueries[name]))
    if (master.key === 'agents' && row) queryClient.prefetchQuery(agentQuery(row.id))
  }
  const openFile = async (row) => {
    setProblem(null)
    try {
      await openDocument(master.file.url(row), `${row.name || 'document'}`)
    } catch (failure) {
      setProblem(failure.message)
    }
  }

  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <ListHeader
        title={master.title}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/masters'))}
        searchOpen={searchOpen}
        onSearchOpen={(next) => {
          setSearchOpen(next)
          if (!next) setText('')
        }}
        text={text}
        onText={setText}
        placeholder={`Search ${master.plural}`}
        onFilter={() => setDraft(filters)}
        filtered={filtered}
        onDownload={rows.length ? download : null}
        downloading={exporting}
      />
      <View className="px-3 pb-1.5">
        <Text className="text-xs text-muted" numberOfLines={1}>
          {summary ? <Text className="text-xs font-semibold">{summary} · </Text> : null}
          {list.isLoading
            ? 'loading…'
            : `${rows.length.toLocaleString('en-IN')} of ${all.length.toLocaleString('en-IN')} ${master.plural}${text.trim() ? ` matching "${text.trim()}"` : ''}`}
          {master.canEdit ? '' : ' · view only'}
        </Text>
        {problem ? <Problem text={problem} /> : null}
      </View>

      <View className="flex-1 px-3">
        {list.isLoading ? (
          <Loading label={`Loading ${master.plural}…`} />
        ) : list.error && !all.length ? (
          <ErrorBox message={list.error.message} onRetry={() => list.refetch()} />
        ) : (
          <FlashList
            data={rows}
            keyExtractor={(row) => String(row.id)}
            renderItem={({ item }) => (
              <MasterCard master={master} row={item} onOpen={open} onPrefetch={prefetch} onFile={openFile} />
            )}
            ListEmptyComponent={
              <Empty
                icon={Database}
                title={all.length ? `No ${master.plural} match` : `No ${master.plural} yet`}
                hint={all.length ? 'Change the search or the filters.' : master.canEdit ? 'Tap + to add one.' : null}
              />
            }
            contentContainerStyle={{ paddingBottom: insets.bottom + (master.canEdit ? FAB_SPACE + 16 : 16) }}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={list.isRefetching}
                onRefresh={() => list.refetch()}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          />
        )}
      </View>

      {master.canEdit ? (
        <Fab label={`Add ${master.one ?? master.title}`} overTabBar={false} onPressIn={() => prefetch(null)} onPress={() => open(null)} />
      ) : null}

      <FilterSheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        onApply={() => {
          setFilters(draft)
          setDraft(null)
        }}
        onReset={() => setDraft(initial)}
      >
        {draft
          ? master.filters.map((filter) => (
              <FilterGroup key={filter.key} title={filter.title}>
                <ChipChoice
                  options={typeof filter.options === 'function' ? filter.options(all) : filter.options}
                  value={draft[filter.key]}
                  onChange={(value) => setDraft((current) => ({ ...current, [filter.key]: value }))}
                />
              </FilterGroup>
            ))
          : null}
      </FilterSheet>
    </View>
  )
}
