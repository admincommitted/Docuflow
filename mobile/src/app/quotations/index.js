import { memo, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlashList } from '@shopify/flash-list'
import { FileText } from 'lucide-react-native'
import Text from '../../components/Text'
import ListHeader from '../../components/ListHeader'
import Fab, { FAB_SPACE } from '../../components/Fab'
import FilterSheet, { ChipChoice, FilterGroup } from '../../components/FilterSheet'
import SelectField from '../../components/SelectField'
import { Badge, Empty, ErrorBox, Facts, Loading, Problem } from '../../components/bits'
import { cardLift } from '../../components/ui'
import {
  canEditQuotations,
  canSeeQuotations,
  EXPIRING_DAYS,
  expiryBadge,
  quotationListQuery,
  quotationOptionsQuery,
  quotationQuery,
} from '../../api/quotations'
import { shareCsv } from '../../lib/exportFile'
import { dmy, todayIso } from '../../lib/dates'
import { useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

// server filters: status and expiry change what is read; type, mode, client and the search work on the phone
const DEFAULTS = { status: 'active', expiry: '', type: '', mode: '', clientId: '' }
const STATUS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'all', label: 'All' },
]
const EXPIRY = [
  { value: '', label: 'Any' },
  { value: 'expiring', label: `Ends in ${EXPIRING_DAYS} days` },
  { value: 'expired', label: 'Ended' },
]
const TYPES = [
  { value: '', label: 'Both' },
  { value: 'Import', label: 'Import' },
  { value: 'Export', label: 'Export' },
]
const MODES = [
  { value: '', label: 'Both' },
  { value: 'Air', label: 'Air' },
  { value: 'Sea', label: 'Sea' },
]

const portText = (row) => (row.ports?.length ? row.ports.join(', ') : 'Any port')
const words = (value) => String(value ?? '').toLowerCase()

const QuotationCard = memo(function QuotationCard({ row, today, onOpen, onPrefetch }) {
  const { dark } = useTheme()
  const expiry = expiryBadge(row, today)
  return (
    <Pressable
      onPressIn={() => onPrefetch(row)}
      onPress={() => onOpen(row)}
      accessibilityRole="button"
      accessibilityLabel={`Quotation ${row.id}, ${row.clientName}`}
      className={`mb-3 rounded-2xl border border-line bg-card px-4 py-3 active:opacity-70 ${row.active ? '' : 'opacity-60'}`}
      style={cardLift(dark)}
    >
      <View className="flex-row items-start gap-2">
        <View className="flex-1">
          <Text className="text-[15px] font-bold" numberOfLines={2}>
            {row.clientName || '—'}
          </Text>
          <Text className="mt-0.5 text-xs text-muted" numberOfLines={1}>
            #{row.id}
            {row.subClientName ? ` · ${row.subClientName}` : ''}
          </Text>
        </View>
      </View>
      <View className="mt-2 flex-row flex-wrap gap-1.5">
        <Badge label={row.type} tone="primary" />
        <Badge label={row.mode} tone="grey" />
        {row.cargoTypeName ? <Badge label={row.cargoTypeName} tone="grey" /> : null}
        {row.active ? null : <Badge label="Inactive" tone="grey" />}
        {expiry ? <Badge label={expiry.label} tone={expiry.tone} /> : null}
      </View>
      <Facts
        className="mt-2.5"
        items={[
          ['Valid', `${dmy(row.validFrom)} to ${dmy(row.validTo)}`, 'wide'],
          ['Lines', String(row.lineCount ?? '')],
          ['Ports', portText(row), 'full'],
        ]}
      />
    </Pressable>
  )
})

/**
 * Quotations (client rate cards): search, filters and Excel on top, a card each; + adds one (Quotation page only).
 * The list is small (a few hundred), so it comes whole and the search and the type / mode / client filters are instant.
 */
export default function QuotationList() {
  const pages = useSessionStore((state) => state.pages)
  const canEdit = canEditQuotations(pages)
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const today = todayIso()
  const [filters, setFilters] = useState(DEFAULTS)
  const [draft, setDraft] = useState(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState(null)

  const allowed = canSeeQuotations(pages)
  const list = useQuery({
    ...quotationListQuery({ status: filters.status, expiry: filters.expiry }),
    enabled: allowed,
    placeholderData: keepPreviousData,
  })
  const all = useMemo(() => list.data ?? [], [list.data])
  const clients = useMemo(() => {
    const seen = new Map()
    all.forEach((row) => row.clientId && seen.set(String(row.clientId), row.clientName))
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))
  }, [all])
  const rows = useMemo(() => {
    const query = words(text.trim())
    return all.filter(
      (row) =>
        (!filters.type || row.type === filters.type) &&
        (!filters.mode || row.mode === filters.mode) &&
        (!filters.clientId || String(row.clientId) === filters.clientId) &&
        (!query ||
          [row.id, row.clientName, row.subClientName, row.cargoTypeName, portText(row), row.type, row.mode].some((value) =>
            words(value).includes(query),
          )),
    )
  }, [all, filters, text])

  if (!allowed) {
    return (
      <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
        <ListHeader title="Quotation" onBack={() => router.back()} searchOpen={false} onSearchOpen={() => {}} />
        <Empty icon={FileText} title="Quotation is not open for you" hint="Ask the admin for the Quotation page." />
      </View>
    )
  }

  const filtered = Object.keys(DEFAULTS).some((key) => filters[key] !== DEFAULTS[key])
  const summary = [
    STATUS.find((item) => item.value === filters.status)?.label,
    filters.expiry && EXPIRY.find((item) => item.value === filters.expiry)?.label,
    filters.type,
    filters.mode,
    filters.clientId && clients.find((item) => item.value === filters.clientId)?.label,
  ]
    .filter(Boolean)
    .join(' · ')

  const download = async () => {
    setExporting(true)
    setProblem(null)
    try {
      await shareCsv(
        `quotations-${today}.csv`,
        [
          { header: 'No', value: (row) => row.id },
          { header: 'Client', value: (row) => row.clientName },
          { header: 'Sub client', value: (row) => row.subClientName },
          { header: 'Type', value: (row) => row.type },
          { header: 'Mode', value: (row) => row.mode },
          { header: 'Cargo type', value: (row) => row.cargoTypeName },
          { header: 'Ports', value: portText },
          { header: 'Container', value: (row) => [row.containerType, row.containerSize].filter(Boolean).join(' ') },
          { header: 'Valid from', value: (row) => dmy(row.validFrom) },
          { header: 'Valid to', value: (row) => dmy(row.validTo) },
          { header: 'Lines', value: (row) => row.lineCount },
          { header: 'Status', value: (row) => (row.active ? 'Active' : 'Inactive') },
          { header: 'Updated by', value: (row) => row.updatedBy || row.createdBy },
        ],
        rows,
      )
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setExporting(false)
    }
  }

  // the card's lines start loading as the finger touches it
  const prefetch = (row) => queryClient.prefetchQuery(quotationQuery(row.id))
  const open = (row) => router.push(`/quotations/${row.id}`)

  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <ListHeader
        title="Quotation"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/menu'))}
        searchOpen={searchOpen}
        onSearchOpen={(next) => {
          setSearchOpen(next)
          if (!next) setText('')
        }}
        text={text}
        onText={setText}
        placeholder="Search client, port, cargo, no"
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
            : `${rows.length.toLocaleString('en-IN')} of ${all.length.toLocaleString('en-IN')} quotations${text.trim() ? ` matching "${text.trim()}"` : ''}`}
          {canEdit ? '' : ' · view only'}
        </Text>
        {problem ? <Problem text={problem} /> : null}
      </View>

      <View className="flex-1 px-3">
        {list.isLoading ? (
          <Loading label="Loading quotations…" />
        ) : list.error && !all.length ? (
          <ErrorBox message={list.error.message} onRetry={() => list.refetch()} />
        ) : (
          <FlashList
            data={rows}
            keyExtractor={(row) => String(row.id)}
            renderItem={({ item }) => <QuotationCard row={item} today={today} onOpen={open} onPrefetch={prefetch} />}
            ListEmptyComponent={
              <Empty
                icon={FileText}
                title={all.length ? 'No quotation matches' : 'No quotation here'}
                hint={all.length ? 'Change the search or the filters.' : canEdit ? 'Tap + to add one.' : 'Try the filters: Inactive or All.'}
              />
            }
            contentContainerStyle={{ paddingBottom: insets.bottom + (canEdit ? FAB_SPACE + 16 : 16) }}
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

      {canEdit ? (
        <Fab
          label="Add quotation"
          overTabBar={false}
          onPressIn={() => queryClient.prefetchQuery(quotationOptionsQuery)}
          onPress={() => router.push('/quotations/form')}
        />
      ) : null}

      <FilterSheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        onApply={() => {
          setFilters(draft)
          setDraft(null)
        }}
        onReset={() => setDraft(DEFAULTS)}
      >
        {draft ? (
          <>
            <FilterGroup title="Status">
              <ChipChoice options={STATUS} value={draft.status} onChange={(status) => setDraft((now) => ({ ...now, status }))} />
            </FilterGroup>
            <FilterGroup title="Validity">
              <ChipChoice options={EXPIRY} value={draft.expiry} onChange={(expiry) => setDraft((now) => ({ ...now, expiry }))} />
            </FilterGroup>
            <FilterGroup title="Import / Export">
              <ChipChoice options={TYPES} value={draft.type} onChange={(type) => setDraft((now) => ({ ...now, type }))} />
            </FilterGroup>
            <FilterGroup title="Air / Sea">
              <ChipChoice options={MODES} value={draft.mode} onChange={(mode) => setDraft((now) => ({ ...now, mode }))} />
            </FilterGroup>
            <FilterGroup title="Client">
              <SelectField
                title="Client"
                placeholder="All clients"
                value={draft.clientId}
                options={[{ value: '', label: 'All clients' }, ...clients]}
                onChange={(clientId) => setDraft((now) => ({ ...now, clientId }))}
              />
            </FilterGroup>
          </>
        ) : null}
      </FilterSheet>
    </View>
  )
}
