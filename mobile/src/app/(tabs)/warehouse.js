import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarDays,
  CircleAlert,
  CircleCheck,
  ChevronRight,
  FileSpreadsheet,
  PackageOpen,
  PackagePlus,
  Search,
  SlidersHorizontal,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react-native'
import Text from '../../components/Text'
import DateField from '../../components/DateField'
import SelectField from '../../components/SelectField'
import FilePicker from '../../components/FilePicker'
import FilterSheet, { ChipChoice, FilterGroup } from '../../components/FilterSheet'
import { SubTypeField, TransportFields, WhenField } from '../../components/WarehouseFields'
import { Badge, Empty, ErrorBox, Facts, Loading, Problem } from '../../components/bits'
import { Button, Card, cardLift, Field, Screen, SectionTitle, Segmented, TAB_BAR_SPACE } from '../../components/ui'
import { partiesQuery } from '../../api/create'
import {
  emptyTransport,
  itemQuery,
  ITEMS_PAGE_SIZE,
  MAX_PHOTOS,
  nowIst,
  reportParams,
  SUPPLY_MODES,
  transportMissing,
  vehiclesQuery,
  warehouseApi,
} from '../../api/warehouse'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { daysAgoIso, dmy, todayIso } from '../../lib/dates'
import { downloadExcel } from '../../lib/exportFile'
import { useTheme } from '../../theme/ThemeProvider'

const WAIT_MS = 400
const emptyStockIn = () => ({ ...emptyTransport(), supplyMode: '', consignee: '', agent: '', dateTime: nowIst() })

/**
 * Stock In: find the BE / SB (or "no BE / SB yet" by hand), take the condition photos with the camera, check the
 * filled-in details, Stock In. Photos come first: that is the slow part on the web (scan, then upload).
 */
function StockIn({ canBe, canManual }) {
  const queryClient = useQueryClient()
  const [manual, setManual] = useState(!canBe)
  const [beNo, setBeNo] = useState('')
  const [beDate, setBeDate] = useState('') // optional: the BE / SB no alone finds its newest shipment
  const [finding, setFinding] = useState(false)
  const [shipment, setShipment] = useState(null)
  const [values, setValues] = useState(emptyStockIn)
  const [photos, setPhotos] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(null)
  const parties = useQuery(partiesQuery)
  const agents = useMemo(
    () => [...new Set((parties.data ?? []).map((party) => party.label))].map((name) => ({ value: name, label: name })),
    [parties.data],
  )
  // a shipment's agent that is not in the list still shows as picked
  const agentOptions =
    values.agent && !agents.some((item) => item.value === values.agent)
      ? [{ value: values.agent, label: values.agent }, ...agents]
      : agents
  const change = (patch) => setValues((current) => ({ ...current, ...patch }))
  const set = (key) => (value) => change({ [key]: value })

  const reset = () => {
    setShipment(null)
    setValues(emptyStockIn())
    setPhotos([])
    setError(null)
  }
  const find = async () => {
    setFinding(true)
    setError(null)
    try {
      const found = await warehouseApi.shipment(beNo.trim(), beDate || undefined)
      if (!found) {
        setShipment(null)
        setError(`No shipment found for BE / SB ${beNo.trim()}${beDate ? ` of ${dmy(beDate)}` : ''}.`)
        return
      }
      setShipment(found)
      setValues({
        ...emptyStockIn(),
        supplyMode: SUPPLY_MODES.includes(found.supplyMode) ? found.supplyMode : '',
        consignee: found.consigneeShipper || '',
        agent: found.agentName || '',
        description: found.description || '',
        boxes: /^\d+$/.test(String(found.pkg ?? '')) ? String(found.pkg) : '',
      })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setFinding(false)
    }
  }

  const inside = shipment?.openEntry
  const formShown = Boolean(manual || shipment) && !inside
  const missing = [
    ...transportMissing(values),
    ...(!values.consignee.trim() ? ['Consignee / shipper'] : []),
    ...(!values.agent.trim() ? ['Agent'] : []),
  ]
  const hint = missing.length ? `Still needed: ${missing.join(', ')}` : null

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await warehouseApi.stockIn(manual ? null : shipment.shipmentId, values, photos)
      queryClient.invalidateQueries({ queryKey: ['warehouse', 'items'] })
      setSaved(manual ? `${values.consignee} · ${values.boxes} boxes` : `BE / SB ${shipment.beNo} · ${values.boxes} boxes`)
      setBeNo('')
      reset()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  if (saved) {
    return (
      <>
        <Card className="mt-3 items-center py-6">
          <CircleCheck size={36} color="#16a34a" />
          <Text className="mt-2 text-base font-bold">Stock in saved</Text>
          <Text className="mt-1 text-center text-sm text-muted">{saved}</Text>
          <Text className="mt-1 text-center text-xs text-muted">It now shows under Inside.</Text>
        </Card>
        <Button className="mt-4" title="Stock in another" icon={PackagePlus} onPress={() => setSaved(null)} />
      </>
    )
  }

  return (
    <>
      {canBe && canManual ? (
        <View className="mt-2">
          <Segmented
            small
            value={manual ? 'manual' : 'be'}
            onChange={(value) => {
              setManual(value === 'manual')
              reset()
            }}
            options={[
              { value: 'be', label: 'With BE / SB' },
              { value: 'manual', label: 'No BE / SB yet' },
            ]}
          />
        </View>
      ) : null}

      {!manual ? (
        <>
          <SectionTitle>Find the shipment</SectionTitle>
          {/* one row: number, date (optional: leave it empty to find the newest shipment of that number), search */}
          <Card>
            <View className="flex-row items-end gap-2">
              <View className="flex-1">
                <Field
                  label="BE / SB no"
                  value={beNo}
                  onChangeText={(text) => {
                    setBeNo(text)
                    if (shipment) reset()
                  }}
                  keyboardType="number-pad"
                  maxLength={100}
                  returnKeyType="search"
                  onSubmitEditing={() => beNo.trim() && find()}
                />
              </View>
              <View className="flex-1">
                <DateField
                  label="Date (optional)"
                  value={beDate}
                  optional
                  chips={false}
                  placeholder="Any"
                  onChange={(iso) => {
                    setBeDate(iso)
                    if (shipment) reset()
                  }}
                />
              </View>
              <Pressable
                onPress={find}
                disabled={!beNo.trim() || finding}
                accessibilityRole="button"
                accessibilityLabel="Find the shipment"
                className={`mb-3 h-12 w-12 items-center justify-center rounded-xl bg-primary ${!beNo.trim() ? 'opacity-40' : 'active:opacity-80'}`}
              >
                {finding ? <ActivityIndicator size="small" color="#ffffff" /> : <Search size={20} color="#ffffff" />}
              </Pressable>
            </View>
            {!beNo.trim() ? <Text className="-mt-1 text-[11px] text-muted">Type the BE / SB no; the date is only needed when the number repeats.</Text> : null}
          </Card>
          {shipment ? (
            <Card className="mt-3">
              <View className="flex-row items-center gap-2">
                <Text className="text-base font-bold">{shipment.beNo}</Text>
                <Text className="text-xs font-medium text-muted">{dmy(shipment.beDate)}</Text>
                <View className="flex-1" />
                {shipment.supplyMode ? <Badge label={shipment.supplyMode} /> : null}
              </View>
              <Text className="mt-0.5 text-sm" numberOfLines={2}>
                {shipment.consigneeShipper}
              </Text>
              <Facts
                className="mt-2"
                items={[
                  ['MAWB', shipment.mawbNo],
                  ['HAWB', shipment.hawbNo],
                  ['Packages', shipment.pkg],
                  ['Agent', shipment.agentName],
                ].filter(([, value]) => value)}
              />
              {shipment.matchCount > 1 ? (
                <Text className="mt-1 text-xs text-muted">
                  {shipment.matchCount} shipments have this BE / SB; the first is used, as on the web.
                </Text>
              ) : null}
            </Card>
          ) : null}
          {inside ? (
            <Pressable
              onPress={() => router.push(`/warehouse/${inside.id}`)}
              onPressIn={() => queryClient.prefetchQuery(itemQuery(inside.id))}
              accessibilityRole="button"
              className="mt-3 flex-row items-center gap-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-3 py-2 active:opacity-70"
            >
              <CircleAlert size={16} color="#b45309" />
              <Text className="flex-1 text-sm" style={{ color: '#b45309' }}>
                Already in the warehouse since {dmy(inside.inDateTime)}
                {inside.createdBy ? ` (by ${inside.createdBy})` : ''}. Tap to open it and stock it out.
              </Text>
              <ChevronRight size={16} color="#b45309" />
            </Pressable>
          ) : null}
        </>
      ) : null}

      {formShown ? (
        <>
          <SectionTitle>Condition photos</SectionTitle>
          <Card>
            <FilePicker files={photos} onChange={setPhotos} onError={setError} max={MAX_PHOTOS} joined={false} />
          </Card>

          <SectionTitle>Shipment</SectionTitle>
          <Card>
            <SubTypeField value={values.supplyMode} onChange={set('supplyMode')} />
            <Field label="Consignee / shipper *" value={values.consignee} onChangeText={set('consignee')} maxLength={100} />
            <View className="mb-3">
              <Text className="mb-1 text-sm font-medium">Agent *</Text>
              <SelectField
                title="Agent"
                value={values.agent}
                options={agentOptions}
                onChange={set('agent')}
                placeholder={parties.isLoading ? 'Loading agents…' : 'Pick the agent'}
              />
            </View>
            <Field label="Description" value={values.description} onChangeText={set('description')} maxLength={4000} />
          </Card>

          <SectionTitle>Transport</SectionTitle>
          <Card>
            <TransportFields values={values} onChange={change} />
            <WhenField label="In" value={values.dateTime} onChange={set('dateTime')} />
            <Field label="Remark" value={values.remark} onChangeText={set('remark')} maxLength={4000} />
          </Card>
        </>
      ) : null}

      {error ? <Problem text={error} /> : null}

      {formShown ? (
        <>
          <Button
            className="mt-4"
            title={photos.length ? `Stock In · ${photos.length} photo${photos.length > 1 ? 's' : ''}` : 'Stock In'}
            icon={PackagePlus}
            loading={saving}
            disabled={Boolean(hint) || saving}
            disabledHint={hint}
            onPress={save}
          />
          {!manual ? (
            <Text className="mt-2 text-center text-xs text-muted">Stock In also moves the DSR to “Goods at our warehouse” (imports).</Text>
          ) : null}
        </>
      ) : null}
    </>
  )
}

function ItemCard({ item, report, onOpen, onPrefetch }) {
  const { colors, dark } = useTheme()
  const days = item.daysIn ?? 0
  const old = !report && days >= 7
  const linked = report ? Boolean(item.beNo) : item.isLinked
  return (
    <Pressable
      onPress={onOpen ? () => onOpen(item) : undefined}
      onPressIn={onPrefetch ? () => onPrefetch(item) : undefined}
      disabled={!onOpen}
      accessibilityRole="button"
      className="mb-3 rounded-2xl border border-line bg-card px-4 py-3.5 active:opacity-70"
      style={cardLift(dark)}
    >
      <View className="flex-row items-center gap-2">
        <Text className="text-base font-bold">{linked ? item.beNo : `Manual #${item.id}`}</Text>
        {!report && item.isLinked && item.beDate ? <Text className="text-xs font-medium text-muted">{dmy(item.beDate)}</Text> : null}
        <View className="flex-1" />
        <Text className="text-sm font-bold">{item.nosBox ?? '—'} boxes</Text>
      </View>
      <Text className="mt-0.5 text-sm" numberOfLines={1}>
        {item.consigneeShipper || '—'}
      </Text>
      <View className="mt-1.5 flex-row flex-wrap items-center gap-2">
        <View className="flex-row items-center gap-1 rounded-md px-1.5 py-0.5" style={{ backgroundColor: old ? '#fef3c7' : colors.soft }}>
          <CalendarDays size={12} color={old ? '#b45309' : colors.primary} />
          <Text className="text-xs font-bold" style={{ color: old ? '#b45309' : colors.primary }}>
            In {dmy(item.inDateTime)}
            {report ? '' : ` · ${days === 0 ? 'today' : days === 1 ? '1 day' : `${days} days`}`}
          </Text>
        </View>
        {report && item.outDateTime ? (
          <View className="flex-row items-center gap-1 rounded-md bg-soft px-1.5 py-0.5">
            <CalendarDays size={12} color={colors.primary} />
            <Text className="text-xs font-bold text-primary">Out {dmy(item.outDateTime)}</Text>
          </View>
        ) : null}
        {item.supplyMode ? <Text className="text-[11px] text-muted">{item.supplyMode}</Text> : null}
        {report && item.supplyType ? <Badge label={item.supplyType} tone={item.supplyType === 'Inward' ? 'green' : 'primary'} /> : null}
        {!report && !item.isLinked ? <Badge label="Not linked" tone="amber" /> : null}
      </View>
    </Pressable>
  )
}

const REPORT_TYPES = [
  { value: 'All', label: 'All' },
  { value: 'Inward', label: 'Inward' },
  { value: 'Outward', label: 'Outward' },
]

/**
 * Inside (goods in the warehouse now) and Report (finished in / out entries), one list: a search box with a filter
 * icon at its end (dates, and In / Out for the report). Typing a search hides the filter and ignores the dates, so
 * the exact entry is found. Report has the web's Excel download.
 */
function EntryList({ report, canOpenEntry }) {
  const queryClient = useQueryClient()
  const { colors } = useTheme()
  const defaults = report ? { from: daysAgoIso(30), to: todayIso(), type: 'All' } : { from: '', to: '', type: 'All' }
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(defaults)
  const [draft, setDraft] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState(null)
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim().length >= 3 ? text.trim() : ''), WAIT_MS)
    return () => clearTimeout(timer)
  }, [text])
  const query = { ...filters, search }
  const list = useInfiniteQuery({
    queryKey: ['warehouse', report ? 'report' : 'items', query],
    queryFn: ({ pageParam }) => (report ? warehouseApi.report(query, pageParam) : warehouseApi.items(query, pageParam)),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  })
  const rows = useMemo(() => list.data?.pages.flatMap((page) => page.rows) ?? [], [list.data])
  const total = list.data?.pages[0]?.total ?? 0
  const boxes = list.data?.pages[0]?.totalBoxes

  const open = (item) => router.push(`/warehouse/${item.id}`)
  const prefetch = (item) => {
    queryClient.prefetchQuery(itemQuery(item.id))
    queryClient.prefetchQuery(vehiclesQuery)
  }
  const download = async () => {
    setExporting(true)
    setProblem(null)
    try {
      const params = reportParams(query)
      await downloadExcel('/warehouse/report/export', params, `warehouse-report-${params.from}-to-${params.to}.xlsx`)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setExporting(false)
    }
  }

  const dated = filters.from || filters.to
  const filtered = report ? filters.type !== 'All' || filters.from !== defaults.from || filters.to !== defaults.to : Boolean(dated)
  const filterText = search
    ? 'Search looks at every date'
    : [
        dated ? `In ${filters.from ? dmy(filters.from) : '…'} to ${filters.to ? dmy(filters.to) : '…'}` : null,
        report && filters.type !== 'All' ? filters.type : null,
      ]
        .filter(Boolean)
        .join(' · ')

  const iconButton = (Icon, label, onPress, busy, iconColor = colors.ink, dot = false) => (
    <Pressable onPress={onPress} disabled={busy} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} className="h-8 w-8 items-center justify-center active:opacity-60">
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon size={18} color={iconColor} />}
      {dot ? <View className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-primary" /> : null}
    </Pressable>
  )

  return (
    <View className="flex-1 px-3">
      <Field
        icon={Search}
        value={text}
        onChangeText={setText}
        placeholder="BE / SB, consignee, agent, vehicle, MAWB"
        right={
          <View className="flex-row items-center">
            {text ? iconButton(X, 'Clear the search', () => setText('')) : iconButton(SlidersHorizontal, 'Filters', () => setDraft({ ...filters }), false, colors.ink, filtered)}
            {report ? iconButton(FileSpreadsheet, 'Download Excel', download, exporting, '#16a34a') : null}
          </View>
        }
      />
      <View className="-mt-1.5 mb-2 flex-row items-center gap-2">
        <Text className="flex-1 text-xs text-muted" numberOfLines={1}>
          <Text className="text-xs font-semibold">
            {total.toLocaleString('en-IN')} {report ? 'entries' : 'inside'}
            {report && boxes ? ` · ${Number(boxes).toLocaleString('en-IN')} boxes` : ''}
          </Text>
          {filterText ? ` · ${filterText}` : ''}
          {list.isFetching && !list.isFetchingNextPage ? ' · loading…' : ''}
        </Text>
        {filtered && !search ? (
          <Pressable onPress={() => setFilters(defaults)} hitSlop={6}>
            <Text className="text-xs font-semibold text-primary">Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {problem ? <Problem text={problem} /> : null}
      {list.isLoading ? (
        <Loading />
      ) : list.error && !rows.length ? (
        <ErrorBox message={list.error.message} onRetry={() => list.refetch()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ItemCard item={item} report={report} onOpen={canOpenEntry ? open : null} onPrefetch={canOpenEntry ? prefetch : null} />
          )}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
          onEndReachedThreshold={0.5}
          initialNumToRender={ITEMS_PAGE_SIZE}
          ListEmptyComponent={
            <Empty
              icon={PackageOpen}
              title={report ? 'No entries' : 'Nothing inside'}
              hint={search ? 'Try another search.' : filtered ? 'Try other dates.' : report ? 'Pick other dates.' : 'Stock In adds goods here.'}
            />
          }
          contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + 24 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={list.isRefetching} onRefresh={() => list.refetch()} tintColor={colors.primary} colors={[colors.primary]} />
          }
        />
      )}
      <FilterSheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        onApply={() => {
          setFilters(draft)
          setDraft(null)
        }}
        onReset={() => setDraft(defaults)}
        applyHint={
          report && (!draft?.from || !draft?.to)
            ? 'Pick both dates'
            : draft?.from && draft?.to && draft.from > draft.to
              ? 'From date is after the To date'
              : null
        }
      >
        {draft ? (
          <>
            <FilterGroup title="In date">
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <DateField label="From" value={draft.from} onChange={(iso) => setDraft((current) => ({ ...current, from: iso }))} optional={!report} chips={false} />
                </View>
                <View className="flex-1">
                  <DateField label="To" value={draft.to} onChange={(iso) => setDraft((current) => ({ ...current, to: iso }))} optional={!report} chips={false} />
                </View>
              </View>
              <ChipChoice
                options={[
                  { value: 7, label: 'Last 7 days' },
                  { value: 30, label: 'Last 30 days' },
                  { value: 90, label: 'Last 90 days' },
                ]}
                value={draft.to === todayIso() ? [7, 30, 90].find((n) => draft.from === daysAgoIso(n - 1)) : undefined}
                onChange={(n) => setDraft((current) => ({ ...current, from: daysAgoIso(n - 1), to: todayIso() }))}
              />
            </FilterGroup>
            {report ? (
              <FilterGroup title="Show">
                <ChipChoice options={REPORT_TYPES} value={draft.type} onChange={(value) => setDraft((current) => ({ ...current, type: value }))} />
              </FilterGroup>
            ) : null}
            <Text className="mb-2 text-xs text-muted">A search finds the entry whatever these dates.</Text>
          </>
        ) : null}
      </FilterSheet>
    </View>
  )
}

/** Warehouse tab: Stock In (with the camera), Inside (Stock Out, photos), Report (Excel); the page keys decide what shows. */
export default function WarehouseScreen() {
  const pages = useSessionStore((state) => state.pages)
  const canBe = canOpen(pages, 'warehouse-be')
  const canManual = canOpen(pages, 'warehouse-manual')
  const canItems = canOpen(pages, 'warehouse-items')
  const canReport = canOpen(pages, 'warehouse-report')
  const views = [
    (canBe || canManual) && { value: 'in', label: 'In' },
    canItems && { value: 'inside', label: 'Inside' },
    canReport && { value: 'report', label: 'Report' },
  ].filter(Boolean)
  const [picked, setPicked] = useState(null)
  const view = views.some((item) => item.value === picked) ? picked : views[0]?.value

  const switcher =
    views.length > 1 ? (
      <View style={{ width: views.length * 62 }}>
        <Segmented small value={view} onChange={setPicked} options={views} />
      </View>
    ) : null

  if (!views.length) {
    return (
      <Screen title="Warehouse">
        <Empty icon={WarehouseIcon} title="No warehouse pages" hint="Ask the admin for Warehouse rights." />
      </Screen>
    )
  }
  if (view === 'inside' || view === 'report') {
    return (
      <Screen title="Warehouse" right={switcher} scroll={false}>
        <EntryList key={view} report={view === 'report'} canOpenEntry={canItems} />
      </Screen>
    )
  }
  return (
    <Screen title="Warehouse" right={switcher}>
      <StockIn canBe={canBe} canManual={canManual} />
    </Screen>
  )
}
