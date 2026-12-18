import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlashList } from '@shopify/flash-list'
import { CircleArrowLeft, CircleArrowRight, PackageSearch, Search } from 'lucide-react-native'
import Text from '../../components/Text'
import JobCard from '../../components/JobCard'
import ListHeader from '../../components/ListHeader'
import Fab, { FAB_SPACE } from '../../components/Fab'
import FilterSheet, { ChipChoice, FilterGroup } from '../../components/FilterSheet'
import DateField from '../../components/DateField'
import { Empty, ErrorBox, Loading, Problem } from '../../components/bits'
import { TAB_BAR_SPACE } from '../../components/ui'
import { jobsApi, RANGE_VIEW, SEARCH_FIELDS, summaryQuery, VIEWS } from '../../api/jobs'
import { shareCsv } from '../../lib/exportFile'
import { daysAgoIso, dmy, todayIso } from '../../lib/dates'
import { partiesQuery } from '../../api/create'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

// the same icons as the web: arrow in = Import, arrow out = Export
const TYPES = [
  { value: 'import', label: 'Import', icon: CircleArrowLeft },
  { value: 'export', label: 'Export', icon: CircleArrowRight },
]
const MODES = [
  { value: 'both', label: 'Air and Sea' },
  { value: 'Air', label: 'Air only' },
  { value: 'Sea', label: 'Sea only' },
]

// rows typed in the search box are first filtered on the phone; Enter asks the server
const matches = (job, text) =>
  [job.beNo, job.jobId, job.partyName, job.mawbNo, job.hawbNo, job.docketNo, job.portCode, job.status]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(text))

export default function JobsScreen() {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const allowedTypes = TYPES.filter((type) => canOpen(pages, `${type.value}-operation`))
  const params = useLocalSearchParams()

  // the first list comes from the link (a Home tile), so no other list loads first
  const [type, setType] = useState(
    allowedTypes.some((item) => item.value === params.type) ? params.type : (allowedTypes[0]?.value ?? 'import'),
  )
  const [view, setView] = useState(params.view || 'today')
  const [shipmentType, setShipmentType] = useState('both')
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [field, setField] = useState('besb')
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState(null) // 'delayed' | 'docs'
  const [range, setRange] = useState({ from: daysAgoIso(30), to: todayIso() })
  const [draft, setDraft] = useState(null) // the filter sheet's values while it is open
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState(null)

  // a Home tile opens a list: /jobs?type=import&view=pending (the screen state follows the link)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (params.type && allowedTypes.some((item) => item.value === params.type)) setType(params.type)
    if (params.view) setView(params.view)
    if (params.view && params.view !== 'search') setSearch('')
    setOnly(null)
    // only when the link changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.type, params.view, params.at])

  const filters = { view, search, field, shipmentType, ...(view === 'range' ? range : {}) }
  const list = useQuery({
    queryKey: ['jobs', type, filters],
    queryFn: () => jobsApi.list(type, filters),
    placeholderData: keepPreviousData,
    enabled: view !== 'search' || search.length >= 3,
  })

  const rows = useMemo(() => list.data?.shipments ?? [], [list.data])
  const local = text.trim().toLowerCase()
  const shown = useMemo(() => {
    let result = rows
    if (only === 'delayed') result = result.filter((job) => job.delay)
    if (only === 'docs') result = result.filter((job) => job.missingDocs?.length)
    if (local && view !== 'search') result = result.filter((job) => matches(job, local))
    return result
  }, [rows, only, local, view])
  const delayedCount = useMemo(() => rows.filter((job) => job.delay).length, [rows])
  const docsCount = useMemo(() => rows.filter((job) => job.missingDocs?.length).length, [rows])

  const views = VIEWS[type]
  const typeLabel = type === 'import' ? 'BE' : 'SB'
  const fieldLabel = (key) => (key === 'besb' ? `${typeLabel} no` : SEARCH_FIELDS.find((item) => item.key === key).label)

  const runSearch = () => {
    if (text.trim().length < 3) return
    setSearch(text.trim())
    setView('search')
    setOnly(null)
  }
  const openSearch = (next) => {
    setSearchOpen(next)
    if (!next && view === 'search') {
      setSearch('')
      setView('today')
    }
  }
  const openJob = (job) => router.push(`/job/${type}/${job.id}`)
  const prefetch = (job) => queryClient.prefetchQuery(summaryQuery(type, job.id))

  // the filter sheet opens with what is in use now
  const openFilters = () =>
    setDraft({ view: view === 'search' ? 'today' : view, ...range, only, shipmentType, field })
  const applyFilters = () => {
    setView(draft.view)
    setRange({ from: draft.from, to: draft.to })
    setOnly(draft.only)
    setShipmentType(draft.shipmentType)
    setField(draft.field)
    setSearch('')
    setDraft(null)
  }
  const changeDraft = (patch) => setDraft((current) => ({ ...current, ...patch }))
  const filtered = view !== 'today' || Boolean(only) || shipmentType !== 'both' || field !== 'besb'

  // Excel: the rows on screen as a CSV, like the web list's Excel button
  const exportRows = async () => {
    setExporting(true)
    setProblem(null)
    try {
      const isImport = type === 'import'
      await shareCsv(`${isImport ? 'import' : 'export'}-jobs-${todayIso()}.csv`, [
        { header: `${typeLabel} no`, value: (job) => job.beNo },
        { header: `${typeLabel} date`, value: (job) => dmy(job.beDate) },
        { header: 'Job no', value: (job) => job.jobId },
        { header: isImport ? 'Importer' : 'Exporter', value: (job) => job.partyName },
        { header: 'Port', value: (job) => job.portCode },
        { header: 'MAWB / MBL', value: (job) => job.mawbNo },
        { header: 'HAWB / HBL', value: (job) => job.hawbNo },
        { header: 'Packages', value: (job) => job.packages },
        { header: 'Weight (kg)', value: (job) => job.weight },
        ...(isImport
          ? [
              { header: 'Assessable value', value: (job) => job.assessableValue },
              { header: 'Duty', value: (job) => job.dutyValue },
              { header: 'IGM no', value: (job) => job.igmNo },
              { header: 'Gatepass', value: (job) => dmy(job.gatepassDate) || job.gatepassNo },
            ]
          : [
              { header: 'FOB value', value: (job) => job.fobValue },
              { header: 'Invoice value', value: (job) => job.invoiceValue },
              { header: 'LEO date', value: (job) => dmy(job.leoDate) },
              { header: 'Destination', value: (job) => job.destination },
            ]),
        { header: 'Docket', value: (job) => job.docketNo },
        { header: 'Status', value: (job) => job.status },
      ], shown)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setExporting(false)
    }
  }

  // one short line under the header says what the list shows
  const listName =
    view === 'search'
      ? `${fieldLabel(field)} "${search}"`
      : view === 'range'
        ? `${dmy(range.from)} to ${dmy(range.to)}`
        : (views.find((item) => item.key === view)?.label ?? '')
  const summary = [
    listName,
    only === 'delayed' ? 'Delayed' : only === 'docs' ? 'Docs missing' : null,
    shipmentType !== 'both' ? shipmentType : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <ListHeader
        title="Jobs"
        middle={
          allowedTypes.length > 1 ? (
            <View className="flex-row rounded-full border border-line bg-card p-0.5">
              {allowedTypes.map((item) => {
                const active = item.value === type
                const Icon = item.icon
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => {
                      setType(item.value)
                      setOnly(null)
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: active }}
                    className={`h-8 w-9 items-center justify-center rounded-full ${active ? 'bg-primary' : ''}`}
                  >
                    <Icon size={18} color={active ? '#ffffff' : colors.muted} />
                  </Pressable>
                )
              })}
            </View>
          ) : null
        }
        searchOpen={searchOpen}
        onSearchOpen={openSearch}
        text={text}
        onText={setText}
        onSubmit={runSearch}
        placeholder={`Filter, Enter searches ${fieldLabel(field)}`}
        onFilter={openFilters}
        filtered={filtered}
        onDownload={shown.length ? exportRows : null}
        downloading={exporting}
      />
      <View className="flex-row items-center gap-1 px-3 pb-1.5">
        <Text className="flex-1 text-xs text-muted" numberOfLines={1}>
          <Text className="text-sm font-bold text-primary">{TYPES.find((item) => item.value === type)?.label}</Text>
          {' · '}
          <Text className="text-xs font-semibold">{summary}</Text>
          {list.isLoading || list.isPlaceholderData
            ? ' · loading…'
            : ` · ${shown.length.toLocaleString('en-IN')} of ${(list.data?.total ?? rows.length).toLocaleString('en-IN')}`}
          {list.data?.truncated ? ' · newest only' : ''}
          {list.isFetching && rows.length ? ' · refreshing…' : ''}
        </Text>
        {searchOpen && text.trim().length >= 3 && view !== 'search' ? (
          <Pressable onPress={runSearch} hitSlop={6}>
            <Text className="text-xs font-semibold text-primary">Search all</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="flex-1 px-3">
        {list.isLoading || list.isPlaceholderData ? (
          <Loading label="Loading jobs…" />
        ) : list.error && !rows.length ? (
          <ErrorBox message={list.error.message} onRetry={() => list.refetch()} />
        ) : (
          <FlashList
            data={shown}
            keyExtractor={(job) => String(job.id)}
            renderItem={({ item }) => <JobCard job={item} type={type} onOpen={openJob} onPrefetch={prefetch} />}
            ListEmptyComponent={
              <Empty
                icon={PackageSearch}
                title="No jobs here"
                hint={view === 'search' ? 'Check the number, or pick another field in ⋮.' : 'Pick another list in ⋮.'}
              />
            }
            contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + FAB_SPACE + insets.bottom }}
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
      {problem ? (
        <View className="absolute left-3 right-3" style={{ bottom: TAB_BAR_SPACE + insets.bottom + 8 }}>
          <Problem text={problem} />
        </View>
      ) : null}
      <FilterSheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        onApply={applyFilters}
        onReset={() => changeDraft({ view: 'today', from: daysAgoIso(30), to: todayIso(), only: null, shipmentType: 'both', field: 'besb' })}
        applyHint={draft?.view === 'range' && draft.from > draft.to ? 'From date is after the To date' : null}
      >
        {draft ? (
          <>
            <FilterGroup title="List">
              <ChipChoice
                options={[...views, RANGE_VIEW].map((item) => ({ value: item.key, label: item.label }))}
                value={draft.view}
                onChange={(value) => changeDraft({ view: value })}
              />
              {draft.view === 'range' ? (
                <View className="mt-3 flex-row items-end gap-2">
                  <View className="flex-1">
                    <DateField label="From" value={draft.from} onChange={(iso) => changeDraft({ from: iso })} chips={false} />
                  </View>
                  <View className="flex-1">
                    <DateField label="To" value={draft.to} onChange={(iso) => changeDraft({ to: iso })} chips={false} />
                  </View>
                  <Pressable
                    onPress={applyFilters}
                    disabled={draft.from > draft.to}
                    accessibilityRole="button"
                    accessibilityLabel="Show jobs of these dates"
                    className={`mb-3 h-10 w-10 items-center justify-center rounded-xl bg-primary ${draft.from > draft.to ? 'opacity-40' : 'active:opacity-80'}`}
                  >
                    <Search size={18} color="#ffffff" />
                  </Pressable>
                </View>
              ) : null}
            </FilterGroup>
            <FilterGroup title="Show only">
              <ChipChoice
                options={[
                  { value: null, label: 'All jobs', count: rows.length },
                  { value: 'delayed', label: 'Delayed', count: delayedCount, disabled: !delayedCount },
                  { value: 'docs', label: 'Docs missing', count: docsCount, disabled: !docsCount },
                ]}
                value={draft.only}
                onChange={(value) => changeDraft({ only: value })}
              />
            </FilterGroup>
            <FilterGroup title="Mode">
              <ChipChoice options={MODES} value={draft.shipmentType} onChange={(value) => changeDraft({ shipmentType: value })} />
            </FilterGroup>
            <FilterGroup title="Search box looks in">
              <ChipChoice
                options={SEARCH_FIELDS.map((item) => ({ value: item.key, label: fieldLabel(item.key) }))}
                value={draft.field}
                onChange={(value) => changeDraft({ field: value })}
              />
              <Text className="mt-2 text-xs text-muted">A search finds the job whatever the list or dates above.</Text>
            </FilterGroup>
          </>
        ) : null}
      </FilterSheet>
      <Fab
        label={type === 'import' ? 'Add BOE' : 'Add SB'}
        onPress={() => router.push({ pathname: '/new-job', params: { type } })}
        onPressIn={() => queryClient.prefetchQuery(partiesQuery)}
      />
    </View>
  )
}
