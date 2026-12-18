import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { FlashList } from '@shopify/flash-list'
import { ClipboardX, Undo2, UserCheck, X } from 'lucide-react-native'
import Text from '../../components/Text'
import DsrCard from '../../components/DsrCard'
import ListHeader from '../../components/ListHeader'
import FilterSheet, { ChipChoice, FilterGroup } from '../../components/FilterSheet'
import DateField from '../../components/DateField'
import { Empty, ErrorBox, Loading } from '../../components/bits'
import { Button, ConfirmDialog, TAB_BAR_SPACE } from '../../components/ui'
import { DSR_VIEWS, dsrApi, historyQuery, listParams, PAGE_SIZE } from '../../api/dsr'
import { downloadExcel } from '../../lib/exportFile'
import { dmy } from '../../lib/dates'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

const WAIT_MS = 400
const TYPES = ['Import', 'Export']

export default function DsrScreen() {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const canPlan = canOpen(pages, 'dsr-plan')
  const views = DSR_VIEWS.filter((item) => !item.needs || canOpen(pages, item.needs))

  // planners start on "Not planned" (the DSRs waiting for someone), others on all open
  const defaultView = canPlan ? 'none' : 'all'
  const [view, setView] = useState(defaultView)
  const [recordType, setRecordType] = useState('')
  const [priority, setPriority] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState(() => new Map()) // id -> row
  const [ask, setAsk] = useState(null) // 'plan' | 'return'
  const [notice, setNotice] = useState(null)
  const [dates, setDates] = useState({ from: '', to: '' })
  const [draft, setDraft] = useState(null) // the filter sheet's values while it is open
  const [exporting, setExporting] = useState(false)
  // Home and Alerts open a list of their own: ?view=all&at=… (at: open it again after moving away)
  const params = useLocalSearchParams()
  const link = `${params.view}|${params.at}`
  const [askedLink, setAskedLink] = useState(null)
  if (params.view && link !== askedLink && views.some((item) => item.key === params.view)) {
    setAskedLink(link)
    setView(params.view)
    setRecordType('')
    setPriority(false)
    setDates({ from: '', to: '' })
    setSearch('')
    setText('')
    setSearchOpen(false)
    setPicked(new Map())
  }

  // the server is asked only when typing stops, and only from 3 letters
  useEffect(() => {
    const timer = setTimeout(() => {
      const value = text.trim()
      setSearch(value.length >= 3 ? value : '')
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text])

  const filters = { view, recordType, priority, search, ...dates }
  const list = useInfiniteQuery({
    queryKey: ['dsr', filters],
    queryFn: ({ pageParam }) => dsrApi.list(filters, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  })
  const rows = useMemo(() => list.data?.pages.flatMap((page) => page.rows) ?? [], [list.data])
  const total = list.data?.pages[0]?.total ?? 0
  // a text search is counted only up to 1000: the server then sends 1001 and totalCapped
  const capped = list.data?.pages[0]?.totalCapped
  const totalText = capped ? `${(total - 1).toLocaleString('en-IN')}+` : total.toLocaleString('en-IN')

  const changeView = (next) => {
    setView(next)
    setPicked(new Map())
  }
  const toggle = (row) => {
    if (view === 'closed' || !canPlan) return
    setPicked((current) => {
      const next = new Map(current)
      if (next.has(row.id)) next.delete(row.id)
      else next.set(row.id, row)
      return next
    })
  }

  const pickedRows = [...picked.values()]
  const canPlanAll = pickedRows.length > 0 && pickedRows.every((row) => !row.plannedBy && row.inPlanWindow)
  const canReturnAll = pickedRows.length > 0 && pickedRows.every((row) => row.plannedBy && row.inPlanWindow)

  const planning = useMutation({
    mutationFn: (kind) => (kind === 'plan' ? dsrApi.plan([...picked.keys()]) : dsrApi.giveBack([...picked.keys()])),
    onSuccess: (answer) => {
      setNotice({ tone: 'ok', text: answer.message })
      setPicked(new Map())
      setAsk(null)
      queryClient.invalidateQueries({ queryKey: ['dsr'] })
    },
    onError: (error) => {
      setNotice({ tone: 'error', text: error.message })
      setAsk(null)
    },
  })

  const selecting = picked.size > 0
  const barHint = pickedRows.some((row) => !row.inPlanWindow)
    ? 'Older than 6 months: cannot plan'
    : !canPlanAll && !canReturnAll
      ? 'Mixed: tick one kind only'
      : !canPlanAll
        ? 'Planned: use Return'
        : 'Not planned: use Plan'

  const openFilters = () => setDraft({ view, recordType, priority, ...dates })
  const changeDraft = (patch) => setDraft((current) => ({ ...current, ...patch }))
  const applyFilters = () => {
    if (draft.view !== view) changeView(draft.view)
    setRecordType(draft.recordType)
    setPriority(draft.view === 'closed' ? false : draft.priority)
    setDates({ from: draft.from, to: draft.to })
    setDraft(null)
  }
  const filtered = view !== defaultView || Boolean(recordType) || priority || Boolean(dates.from || dates.to)
  const dateWord = view === 'closed' ? 'Closed' : 'Created'

  // the web's Excel of this list (same filters)
  const download = async () => {
    setExporting(true)
    try {
      const closed = view === 'closed'
      await downloadExcel(`/dsr/${closed ? 'closed' : 'open'}/export`, listParams(filters), `${closed ? 'closed' : 'open'}-dsr.xlsx`)
    } catch (failure) {
      setNotice({ tone: 'error', text: failure.message })
    } finally {
      setExporting(false)
    }
  }

  const summary = [
    views.find((item) => item.key === view)?.label,
    recordType || null,
    priority && view !== 'closed' ? 'Priority' : null,
    !search && (dates.from || dates.to)
      ? `${dateWord} ${dates.from ? dmy(dates.from) : '…'} to ${dates.to ? dmy(dates.to) : '…'}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <ListHeader
        onBack={() => router.navigate('/menu')}
        title="DSR"
        middle={canPlan ? <Text className="text-[11px] text-muted">Long-press to plan</Text> : null}
        searchOpen={searchOpen}
        onSearchOpen={(next) => {
          setSearchOpen(next)
          if (!next) setText('')
        }}
        text={text}
        onText={setText}
        placeholder="BE / SB, job, MAWB, HAWB, docket, party"
        onFilter={openFilters}
        filtered={filtered}
        onDownload={total ? download : null}
        downloading={exporting}
      />
      <View className="px-3 pb-1.5">
        <Text className="text-xs text-muted" numberOfLines={1}>
          <Text className="text-xs font-semibold">{summary}</Text>
          {list.isLoading
            ? ' · loading…'
            : list.isPlaceholderData
              ? ' · searching…'
              : ` · ${totalText}${search ? ` matching "${search}"` : ''}${rows.length < total ? ` · showing ${rows.length}` : ''}`}
          {list.isFetching && !list.isFetchingNextPage && !list.isLoading && !list.isPlaceholderData ? ' · refreshing…' : ''}
        </Text>
        {notice ? (
          <Pressable onPress={() => setNotice(null)} className="mt-1.5 rounded-xl bg-soft px-3 py-2">
            <Text className={`text-sm ${notice.tone === 'error' ? 'text-red-600' : 'text-primary'}`}>{notice.text}</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="flex-1 px-3">
        {list.isLoading || list.isPlaceholderData ? (
          <Loading label="Loading DSRs…" />
        ) : list.error && !rows.length ? (
          <ErrorBox message={list.error.message} onRetry={() => list.refetch()} />
        ) : (
          <FlashList
            data={rows}
            extraData={picked}
            keyExtractor={(row) => String(row.id)}
            renderItem={({ item }) => (
              <DsrCard
                row={item}
                selected={picked.has(item.id)}
                selecting={selecting}
                onToggle={toggle}
                onOpen={(row) => router.push(`/dsr/${row.id}`)}
                onPrefetch={(row) => queryClient.prefetchQuery(historyQuery(row.id))}
              />
            )}
            onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
            onEndReachedThreshold={0.6}
            ListFooterComponent={list.isFetchingNextPage ? <Loading label={`Loading ${PAGE_SIZE} more…`} count={1} /> : null}
            ListEmptyComponent={
              <Empty
                icon={ClipboardX}
                title={view === 'mine' ? 'Nothing planned by you' : 'No DSR here'}
                hint={view === 'mine' ? 'In filters pick "Not planned", long-press DSRs and tap Plan.' : 'Pick another list in filters, or change the search.'}
              />
            }
            contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom + (selecting ? 70 : 0) }}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={list.isRefetching && !list.isFetchingNextPage}
                onRefresh={() => list.refetch()}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          />
        )}
      </View>

      {selecting ? (
        <View
          className="absolute left-3 right-3 flex-row items-center gap-2 rounded-2xl border border-line bg-card p-2"
          style={{ bottom: Math.max(insets.bottom, 10) + 84 }}
        >
          <Pressable onPress={() => setPicked(new Map())} hitSlop={6} className="h-10 w-10 items-center justify-center">
            <X size={18} color={colors.ink} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-sm font-semibold">{picked.size} ticked</Text>
            {/* why a button is off, and what to do */}
            {barHint ? <Text className="text-[11px] text-muted">{barHint}</Text> : null}
          </View>
          <Button
            title="Return"
            variant="outline"
            icon={Undo2}
            disabled={!canReturnAll}
            onPress={() => setAsk('return')}
          />
          <Button
            title="Plan"
            icon={UserCheck}
            disabled={!canPlanAll}
            onPress={() => setAsk('plan')}
          />
        </View>
      ) : null}

      <ConfirmDialog
        open={Boolean(ask)}
        title={ask === 'plan' ? `Plan ${picked.size} DSR?` : `Return ${picked.size} DSR?`}
        message={
          ask === 'plan'
            ? 'They move to your plan, so others see you are handling them.'
            : 'They go back to "Not planned" for anyone to pick up.'
        }
        confirmLabel={ask === 'plan' ? 'Plan' : 'Return'}
        loading={planning.isPending}
        onConfirm={() => planning.mutate(ask)}
        onCancel={() => setAsk(null)}
      />
      <FilterSheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        onApply={applyFilters}
        onReset={() => changeDraft({ view: defaultView, recordType: '', priority: false, from: '', to: '' })}
        applyHint={draft?.from && draft?.to && draft.from > draft.to ? 'From date is after the To date' : null}
      >
        {draft ? (
          <>
            <FilterGroup title="List">
              <ChipChoice options={views.map((item) => ({ value: item.key, label: item.label }))} value={draft.view} onChange={(value) => changeDraft({ view: value })} />
            </FilterGroup>
            <FilterGroup title="Type">
              <ChipChoice
                options={[{ value: '', label: 'Import and Export' }, ...TYPES.map((item) => ({ value: item, label: `${item} only` }))]}
                value={draft.recordType}
                onChange={(value) => changeDraft({ recordType: value })}
              />
            </FilterGroup>
            {draft.view !== 'closed' ? (
              <FilterGroup title="Show only">
                <ChipChoice
                  options={[
                    { value: false, label: 'All' },
                    { value: true, label: 'Priority' },
                  ]}
                  value={draft.priority}
                  onChange={(value) => changeDraft({ priority: value })}
                />
              </FilterGroup>
            ) : null}
            <FilterGroup title={`${draft.view === 'closed' ? 'Closed' : 'Created'} date`}>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <DateField label="From" value={draft.from} onChange={(iso) => changeDraft({ from: iso })} optional chips={false} />
                </View>
                <View className="flex-1">
                  <DateField label="To" value={draft.to} onChange={(iso) => changeDraft({ to: iso })} optional chips={false} />
                </View>
              </View>
              <Text className="text-xs text-muted">A search finds the DSR whatever these dates.</Text>
            </FilterGroup>
          </>
        ) : null}
      </FilterSheet>
    </View>
  )
}
