import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlashList } from '@shopify/flash-list'
import { Inbox } from 'lucide-react-native'
import Text from '../../components/Text'
import WorkCard from '../../components/WorkCard'
import ListHeader from '../../components/ListHeader'
import FilterSheet, { ChipChoice, FilterGroup } from '../../components/FilterSheet'
import DateField from '../../components/DateField'
import WorkTickBar from '../../components/WorkTickBar'
import { Empty, ErrorBox, Loading, Problem } from '../../components/bits'
import { Segmented, TAB_BAR_SPACE } from '../../components/ui'
import { WORK_KINDS, WORK_PAGE_SIZE, countsQuery, kindOf, workApi, workFileQuery, workParams } from '../../api/work'
import { downloadExcel } from '../../lib/exportFile'
import { dmy } from '../../lib/dates'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

const WAIT_MS = 400
const short = (count) => (count == null ? '' : count > 999 ? ` ${Math.floor(count / 1000)}k+` : ` ${count}`)

export default function WorkQueueScreen() {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const kinds = WORK_KINDS.filter((kind) => canOpen(pages, kind.page, 'approvals'))
  const params = useLocalSearchParams()
  const [kind, setKind] = useState(kinds[0]?.key ?? 'expenses')
  const [statusByKind, setStatusByKind] = useState({})
  const [recordType, setRecordType] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [dates, setDates] = useState({ from: '', to: '' })
  // Home and Alerts open a list ready filtered: ?kind=expenses&status=pending&from=…&to=…&at=… (at: open it again)
  const link = [params.kind, params.status, params.from, params.to, params.at].join('|')
  const [askedLink, setAskedLink] = useState(null)
  if (params.kind && link !== askedLink) {
    setAskedLink(link)
    if (kinds.some((item) => item.key === params.kind)) {
      setKind(params.kind)
      if (params.status) setStatusByKind((current) => ({ ...current, [params.kind]: params.status }))
      setDates({ from: params.from || '', to: params.to || '' })
      setSearch('')
      setText('')
    }
  }
  const config = kindOf(kind)
  const status = statusByKind[kind] ?? config.statuses[0].key
  const [draft, setDraft] = useState(null) // the filter sheet's values while it is open
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState(null)
  const [notice, setNotice] = useState(null) // what the tick bar just did

  useEffect(() => {
    const timer = setTimeout(() => {
      const value = text.trim()
      setSearch(value.length >= 3 ? value : '')
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text])

  const counts = useQuery(countsQuery)
  const typeFilter = kind === 'billing' ? '' : recordType
  const filters = { status, recordType: typeFilter, search, ...dates }
  const list = useInfiniteQuery({
    queryKey: ['work', 'list', kind, filters],
    queryFn: ({ pageParam }) => workApi.list(kind, filters, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  })
  // while another list loads, the old rows stay faded (switching)
  const rows = useMemo(() => list.data?.pages.flatMap((page) => page.rows) ?? [], [list.data])
  const total = list.data?.pages[0]?.total ?? 0
  // ticks belong to one list: a new kind, status, search or dates starts with none
  const listKey = JSON.stringify([kind, filters])
  const [tickState, setTickState] = useState({ listKey: null, keys: [] })
  const tickedKeys = tickState.listKey === listKey ? tickState.keys : []
  const rowKey = (row) => `${row.recordType}-${row.shipmentId}`
  const tickedRows = rows.filter((row) => tickedKeys.includes(rowKey(row)))
  const toggleTick = (row) => {
    const key = rowKey(row)
    let keys = tickedKeys.includes(key) ? tickedKeys.filter((item) => item !== key) : [...tickedKeys, key]
    // a bulk bill is for one party: ticking a bulk job ticks the party's other bulk jobs shown and unticks other parties
    if (kind === 'billing' && status === 'bulk' && row.chip === 'bulk' && !tickedKeys.includes(key)) {
      keys = rows.filter((other) => other.chip === 'bulk' && (other.agent || '') === (row.agent || '')).map(rowKey)
    }
    setTickState({ listKey, keys })
  }
  const ticking = Boolean(config.ticks && tickedKeys.length)

  const refresh = () => {
    counts.refetch()
    list.refetch()
  }

  if (!kinds.length) {
    return (
      <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
        <Empty icon={Inbox} title="No work queue for you" hint="Ask the admin for the approval or accounts pages." />
      </View>
    )
  }

  const openFilters = () => setDraft({ status, recordType, ...dates })
  const changeDraft = (patch) => setDraft((current) => ({ ...current, ...patch }))
  const applyFilters = () => {
    setStatusByKind((current) => ({ ...current, [kind]: draft.status }))
    setRecordType(draft.recordType)
    setDates({ from: draft.from, to: draft.to })
    setDraft(null)
  }
  const filtered = Boolean(recordType) || status !== config.statuses[0].key || Boolean(dates.from || dates.to)

  // the web's Excel of this list (same filters)
  const download = async () => {
    setExporting(true)
    setProblem(null)
    try {
      await downloadExcel(`/approvals/${kind}/export`, workParams(filters), `work-queue-${kind}.xlsx`)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setExporting(false)
    }
  }

  const statusLabel = config.statuses.find((item) => item.key === status)?.label
  const summary = [
    statusLabel,
    typeFilter || null,
    !search && (dates.from || dates.to) ? `${dates.from ? dmy(dates.from) : '…'} to ${dates.to ? dmy(dates.to) : '…'}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const switching = list.isPlaceholderData

  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <ListHeader
        title="Work"
        searchOpen={searchOpen}
        onSearchOpen={(next) => {
          setSearchOpen(next)
          if (!next) setText('')
        }}
        text={text}
        onText={setText}
        placeholder="BE / SB, job, party, docket"
        onFilter={openFilters}
        filtered={filtered}
        onDownload={total ? download : null}
        downloading={exporting}
      />
      <View className="px-3 pb-1.5">
        {kinds.length > 1 ? (
          <Segmented
            small
            value={kind}
            onChange={setKind}
            options={kinds.map((item) => ({ value: item.key, label: `${item.label}${short(counts.data?.[item.key])}` }))}
          />
        ) : null}
        <Text className="mt-1.5 text-xs text-muted" numberOfLines={1}>
          <Text className="text-xs font-semibold">{summary}</Text>
          {list.isLoading
            ? ' · loading…'
            : switching
              ? ' · loading…'
              : ` · ${total.toLocaleString('en-IN')} job(s)${search ? ` matching "${search}"` : ''}${rows.length < total ? ` · showing ${rows.length}` : ''}`}
        </Text>
        {problem ? <Problem text={problem} /> : null}
        {notice ? (
          <Pressable onPress={() => setNotice(null)} className="mt-1.5 rounded-xl border border-green-600/30 bg-green-600/10 px-3 py-2">
            <Text className="text-sm text-green-700">{notice}</Text>
          </Pressable>
        ) : null}
        {config.ticks && !ticking && rows.length ? (
          <Text className="mt-0.5 text-[11px] text-muted">
            {kind === 'billing' ? 'Long-press jobs to tick them: mark for bulk, bulk bill, send.' : 'Long-press bills to tick them and approve together.'}
          </Text>
        ) : null}
      </View>

      <View className="flex-1 px-3" >
        {list.isLoading || switching ? (
          <Loading label="Loading…" />
        ) : list.error && !rows.length ? (
          <ErrorBox message={list.error.message} onRetry={() => list.refetch()} />
        ) : (
          <FlashList
            data={rows}
            keyExtractor={rowKey}
            extraData={tickedKeys}
            renderItem={({ item }) => (
              <WorkCard
                kind={kind}
                row={item}
                ticked={config.ticks ? tickedKeys.includes(rowKey(item)) : null}
                ticking={ticking}
                onTick={config.ticks ? toggleTick : undefined}
                onPrefetch={(row) => queryClient.prefetchQuery(workFileQuery(row.recordType, row.shipmentId))}
                onOpen={(row) => router.push(`/work/${kind}/${row.recordType}/${row.shipmentId}`)}
              />
            )}
            onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
            onEndReachedThreshold={0.6}
            ListFooterComponent={list.isFetchingNextPage ? <Loading label={`Loading ${WORK_PAGE_SIZE} more…`} count={1} /> : null}
            ListEmptyComponent={
              <Empty
                icon={Inbox}
                title={status === config.statuses[0].key && !search ? 'Nothing waits here' : 'No job here'}
                hint="Pick another list in ⋮, or change the search."
              />
            }
            contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom + (ticking ? 110 : 0) }}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={list.isRefetching && !list.isFetchingNextPage}
                onRefresh={refresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          />
        )}
      </View>
      {list.error && rows.length ? (
        <Pressable onPress={() => list.refetch()} className="absolute left-3 right-3 top-24 rounded-xl bg-soft px-3 py-2">
          <Text className="text-sm text-red-600">{list.error.message}</Text>
        </Pressable>
      ) : null}
      {config.ticks ? (
        <WorkTickBar
          kind={kind}
          ticked={tickedRows}
          pages={pages}
          dates={dates}
          onClear={() => setTickState({ listKey, keys: [] })}
          onProblem={(text) => {
            setNotice(null)
            setProblem(text)
          }}
          onDone={(text) => {
            setTickState({ listKey, keys: [] })
            setNotice(text)
            queryClient.invalidateQueries({ queryKey: ['work'] })
          }}
        />
      ) : null}
      <FilterSheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        onApply={applyFilters}
        onReset={() => changeDraft({ status: config.statuses[0].key, recordType: '', from: '', to: '' })}
        applyHint={draft?.from && draft?.to && draft.from > draft.to ? 'From date is after the To date' : null}
      >
        {draft ? (
          <>
            <FilterGroup title="List">
              <ChipChoice options={config.statuses.map((item) => ({ value: item.key, label: item.label }))} value={draft.status} onChange={(value) => changeDraft({ status: value })} />
            </FilterGroup>
            {kind !== 'billing' ? (
              <FilterGroup title="Type">
                <ChipChoice
                  options={[
                    { value: '', label: 'Import and Export' },
                    { value: 'Import', label: 'Import only' },
                    { value: 'Export', label: 'Export only' },
                  ]}
                  value={draft.recordType}
                  onChange={(value) => changeDraft({ recordType: value })}
                />
              </FilterGroup>
            ) : null}
            <FilterGroup title="Date">
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <DateField label="From" value={draft.from} onChange={(iso) => changeDraft({ from: iso })} optional chips={false} />
                </View>
                <View className="flex-1">
                  <DateField label="To" value={draft.to} onChange={(iso) => changeDraft({ to: iso })} optional chips={false} />
                </View>
              </View>
              <Text className="text-xs text-muted">A search finds the job whatever these dates.</Text>
            </FilterGroup>
          </>
        ) : null}
      </FilterSheet>
    </View>
  )
}
