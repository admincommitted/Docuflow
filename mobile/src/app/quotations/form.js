import { useMemo, useState } from 'react'
import { Pressable, Switch, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Plus, Save, Trash2, X } from 'lucide-react-native'
import StackScreen from '../../components/StackScreen'
import Text from '../../components/Text'
import DateField from '../../components/DateField'
import SelectField from '../../components/SelectField'
import FilterSheet, { ChipChoice, FilterGroup } from '../../components/FilterSheet'
import { ErrorBox, Loading, Problem } from '../../components/bits'
import { Button, Card, Field, SectionTitle, Segmented } from '../../components/ui'
import {
  BASIS_OPTIONS,
  BLOCK_RULES,
  canEditQuotations,
  PERCENT_OF_OPTIONS,
  quotationOptionsQuery,
  quotationQuery,
  quotationsApi,
  rupees,
  shiftDate,
  SLAB_ON_OPTIONS,
  SLAB_RULE_OPTIONS,
  UNIT_OPTIONS,
} from '../../api/quotations'
import { todayIso } from '../../lib/dates'
import { useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

// New / Edit / Copy of a quotation, the same body as the web form; the server checks every rule (it names the line).

const DEFAULT_GST = '18'
const TYPES = [
  { value: 'Import', label: 'Import' },
  { value: 'Export', label: 'Export' },
]
const MODES = [
  { value: 'Air', label: 'Air' },
  { value: 'Sea', label: 'Sea' },
]
const CONTAINER_TYPES = [
  { value: '', label: 'Any' },
  { value: 'FCL', label: 'FCL' },
  { value: 'LCL', label: 'LCL' },
]
const CONTAINER_SIZES = [
  { value: '', label: 'Any' },
  { value: '20', label: '20 ft' },
  { value: '40', label: '40 ft' },
]

let nextKey = 1
const newKey = () => `line-${nextKey++}`
const text = (value) => (value == null ? '' : String(value))
const decimal = (value) => value.replace(/[^\d.]/g, '')
const orNull = (value) => (value === '' || value == null ? null : value)
const labelOf = (options, value) => options.find((option) => option.value === value)?.label ?? value

const emptySlab = () => ({ on: 'chargableWt', rule: 'fixed', blockSize: '', rows: [{ from: '1', to: '', amount: '' }] })
const emptyLine = () => ({
  key: newKey(),
  chargeId: '',
  basis: 'flat',
  amount: '',
  unit: 'chargableWT',
  percent: '',
  percentOf: 'TOT_ASS_Val',
  min: '',
  max: '',
  mandatory: false,
  gst: DEFAULT_GST,
  narration: '',
  slab: emptySlab(),
})

const lineFromServer = (line) => ({
  ...emptyLine(),
  chargeId: text(line.chargeId),
  basis: line.basis,
  amount: text(line.amount),
  unit: line.unit || 'chargableWT',
  percent: text(line.percent),
  percentOf: line.percentOf || 'TOT_ASS_Val',
  min: text(line.min),
  max: text(line.max),
  mandatory: line.mandatory,
  gst: text(line.gst),
  narration: line.narration || '',
  slab: line.slab
    ? {
        on: line.slab.on,
        rule: line.slab.rule,
        blockSize: text(line.slab.blockSize),
        rows: line.slab.rows.map((row) => ({ from: text(row.from), to: text(row.to), amount: text(row.amount) })),
      }
    : emptySlab(),
})

const emptyHeader = () => ({
  clientId: '',
  subClientId: '',
  type: 'Import',
  mode: 'Air',
  cargoTypeId: '',
  ports: [],
  validFrom: todayIso(),
  validTo: shiftDate(todayIso(), { years: 1, days: -1 }),
  containerType: '',
  containerSize: '',
})

// a copy starts the day after the old card ends and runs a year
const headerFromServer = (card, copy) => {
  const validFrom = copy ? shiftDate(card.validTo, { days: 1 }) : card.validFrom
  return {
    clientId: text(card.clientId),
    subClientId: text(card.subClientId),
    type: card.type || 'Import',
    mode: card.mode || 'Air',
    cargoTypeId: text(card.cargoTypeId),
    ports: card.ports ?? [],
    validFrom,
    validTo: copy ? shiftDate(validFrom, { years: 1, days: -1 }) : card.validTo,
    containerType: card.containerType || '',
    containerSize: card.containerSize || '',
  }
}

function requestBody(header, lines) {
  return {
    ...header,
    subClientId: orNull(header.subClientId),
    containerType: orNull(header.containerType),
    containerSize: orNull(header.containerSize),
    lines: lines.map((line) => ({
      chargeId: line.chargeId,
      basis: line.basis,
      amount: orNull(line.amount),
      unit: line.basis === 'perUnit' ? line.unit : null,
      percent: orNull(line.percent),
      percentOf: line.basis === 'percent' ? line.percentOf : null,
      min: orNull(line.min),
      max: orNull(line.max),
      mandatory: line.mandatory,
      gst: line.gst === '' ? 0 : line.gst,
      narration: line.narration,
      slab:
        line.basis === 'slab'
          ? {
              ...line.slab,
              blockSize: orNull(line.slab.blockSize),
              rows: line.slab.rows.map((row) => ({ from: row.from || 0, to: orNull(row.to), amount: row.amount || 0 })),
            }
          : null,
    })),
  }
}

/** a line in a few words, for its card in the list (the server writes the exact words on save) */
function shortRule(line) {
  const limits = [line.min && `min ${rupees(line.min)}`, line.max && `max ${rupees(line.max)}`].filter(Boolean).join(', ')
  const tail = limits ? ` (${limits})` : ''
  switch (line.basis) {
    case 'flat':
      return line.amount ? `${rupees(line.amount)} flat` : 'Flat: amount not filled'
    case 'perUnit':
      return `${line.amount ? rupees(line.amount) : '?'} per ${labelOf(UNIT_OPTIONS, line.unit).toLowerCase()}${tail}`
    case 'percent':
      return `${line.percent || '?'}% of ${labelOf(PERCENT_OF_OPTIONS, line.percentOf).toLowerCase()}${tail}`
    case 'actual':
      return 'At actual (amount paid)'
    case 'slab':
      return `Slab on ${labelOf(SLAB_ON_OPTIONS, line.slab.on).toLowerCase()} · ${line.slab.rows.length} rows · ${labelOf(SLAB_RULE_OPTIONS, line.slab.rule)}`
    default:
      return ''
  }
}

/** Ports: several codes, or none for "any port"; a code not in the list can be typed in. */
function PortSheet({ open, ports, value, onClose, onChange }) {
  const { colors } = useTheme()
  const [query, setQuery] = useState('')
  const words = query.trim().toUpperCase()
  const shown = (words ? ports.filter((port) => port.includes(words)) : ports).slice(0, 80)
  const typed = /^[A-Z0-9]{3,10}$/.test(words) && !ports.includes(words)
  const toggle = (port) => onChange(value.includes(port) ? value.filter((item) => item !== port) : [...value, port])
  return (
    <FilterSheet open={open} title="Ports" onClose={onClose} onApply={onClose} applyLabel="Done" onReset={() => onChange([])}>
      <Text className="mb-2 text-xs text-muted">{value.length ? `Picked: ${value.join(', ')}` : 'None picked: the card is for any port.'}</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search or type a port code"
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        className="mb-2 h-10 rounded-lg border border-line px-3 text-base text-ink"
      />
      {typed ? (
        <Pressable onPress={() => toggle(words)} className="mb-1 flex-row items-center gap-2 py-2 active:opacity-60">
          <Plus size={16} color={colors.primary} />
          <Text className="text-sm font-semibold text-primary">Add {words}</Text>
        </Pressable>
      ) : null}
      {[...value.filter((port) => !ports.includes(port)), ...shown].map((port) => {
        const on = value.includes(port)
        return (
          <Pressable
            key={port}
            onPress={() => toggle(port)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            className="flex-row items-center gap-3 border-b border-line py-2.5 active:opacity-60"
          >
            <View
              className="h-5 w-5 items-center justify-center rounded border"
              style={{ borderColor: on ? colors.primary : colors.muted, backgroundColor: on ? colors.primary : 'transparent' }}
            >
              {on ? <Check size={13} color="#fff" /> : null}
            </View>
            <Text className="text-sm">{port}</Text>
          </Pressable>
        )
      })}
      <View className="h-3" />
    </FilterSheet>
  )
}

/** a small number box of the slab table */
function SlabBox({ value, onChange, placeholder, label }) {
  const { colors } = useTheme()
  return (
    <TextInput
      value={value}
      onChangeText={(next) => onChange(decimal(next))}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      keyboardType="decimal-pad"
      accessibilityLabel={label}
      maxLength={14}
      // minWidth 0: three boxes share the row instead of pushing it past the screen
      style={{ minWidth: 0 }}
      className="h-10 flex-1 rounded-lg border border-line px-2 text-sm text-ink"
    />
  )
}

/** One charge line, in a sheet: the charge, how it is worked out (basis), GST, always-charged, narration. */
function LineSheet({ open, line, charges, onClose, onSave }) {
  const [draft, setDraft] = useState(line)
  const [wasFor, setWasFor] = useState(line?.key)
  if (line?.key !== wasFor) {
    setWasFor(line?.key)
    setDraft(line)
  }
  if (!draft) return null
  const set = (key) => (value) => setDraft((now) => ({ ...now, [key]: value }))
  const setSlab = (key) => (value) => setDraft((now) => ({ ...now, slab: { ...now.slab, [key]: value } }))
  const setRow = (index, key) => (value) =>
    setDraft((now) => ({
      ...now,
      slab: { ...now.slab, rows: now.slab.rows.map((row, at) => (at === index ? { ...row, [key]: value } : row)) },
    }))
  const addRow = () =>
    setDraft((now) => {
      const last = now.slab.rows.at(-1)
      const from = last?.to ? String(Number(last.to) + 1) : ''
      return { ...now, slab: { ...now.slab, rows: [...now.slab.rows, { from, to: '', amount: '' }] } }
    })
  const removeRow = (index) =>
    setDraft((now) => ({ ...now, slab: { ...now.slab, rows: now.slab.rows.filter((_, at) => at !== index) } }))

  const hint = !draft.chargeId
    ? 'Pick the charge'
    : ['flat', 'perUnit'].includes(draft.basis) && !draft.amount
      ? 'Fill the amount'
      : draft.basis === 'percent' && !draft.percent
        ? 'Fill the percent'
        : draft.basis === 'slab' && !draft.slab.rows.length
          ? 'Add a slab row'
          : draft.basis === 'slab' && BLOCK_RULES.includes(draft.slab.rule) && !draft.slab.blockSize
            ? 'Fill the block size'
            : null

  return (
    <FilterSheet open={open} title="Charge line" onClose={onClose} onApply={() => onSave(draft)} applyLabel="Done" applyHint={hint}>
      <FilterGroup title="Charge">
        <SelectField title="Charge" placeholder="Pick the charge" value={draft.chargeId} options={charges} onChange={set('chargeId')} />
      </FilterGroup>
      <FilterGroup title="How it is worked out">
        <ChipChoice options={BASIS_OPTIONS} value={draft.basis} onChange={set('basis')} />
      </FilterGroup>

      {draft.basis === 'flat' || draft.basis === 'perUnit' || draft.basis === 'actual' ? (
        <Field
          label={draft.basis === 'perUnit' ? 'Rate per unit (₹)' : draft.basis === 'actual' ? 'Amount (₹, optional)' : 'Amount (₹)'}
          value={draft.amount}
          onChangeText={(value) => set('amount')(decimal(value))}
          keyboardType="decimal-pad"
          placeholder="0"
          maxLength={14}
        />
      ) : null}
      {draft.basis === 'perUnit' ? (
        <FilterGroup title="Per">
          <ChipChoice options={UNIT_OPTIONS} value={draft.unit} onChange={set('unit')} />
        </FilterGroup>
      ) : null}
      {draft.basis === 'percent' ? (
        <>
          <Field
            label="Percent (%)"
            value={draft.percent}
            onChangeText={(value) => set('percent')(decimal(value))}
            keyboardType="decimal-pad"
            placeholder="0.36"
            maxLength={10}
          />
          <FilterGroup title="Of">
            <ChipChoice options={PERCENT_OF_OPTIONS} value={draft.percentOf} onChange={set('percentOf')} />
          </FilterGroup>
        </>
      ) : null}
      {draft.basis === 'perUnit' || draft.basis === 'percent' ? (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="Minimum (₹)" value={draft.min} onChangeText={(value) => set('min')(decimal(value))} keyboardType="decimal-pad" placeholder="None" maxLength={14} />
          </View>
          <View className="flex-1">
            <Field label="Maximum (₹)" value={draft.max} onChangeText={(value) => set('max')(decimal(value))} keyboardType="decimal-pad" placeholder="None" maxLength={14} />
          </View>
        </View>
      ) : null}

      {draft.basis === 'slab' ? (
        <>
          <FilterGroup title="Slab on">
            <ChipChoice options={SLAB_ON_OPTIONS} value={draft.slab.on} onChange={setSlab('on')} />
          </FilterGroup>
          <FilterGroup title="Rule">
            <ChipChoice options={SLAB_RULE_OPTIONS} value={draft.slab.rule} onChange={setSlab('rule')} />
            <Text className="mt-1.5 text-xs text-muted">{SLAB_RULE_OPTIONS.find((rule) => rule.value === draft.slab.rule)?.note}</Text>
          </FilterGroup>
          {BLOCK_RULES.includes(draft.slab.rule) ? (
            <Field
              label="Block size"
              value={draft.slab.blockSize}
              onChangeText={(value) => setSlab('blockSize')(value.replace(/\D/g, ''))}
              keyboardType="number-pad"
              placeholder="e.g. 100"
              maxLength={9}
            />
          ) : null}
          <FilterGroup title="Slab rows (empty To = and above)">
            <View className="mb-1 flex-row gap-2 pr-9">
              <Text className="flex-1 text-[11px] text-muted">From</Text>
              <Text className="flex-1 text-[11px] text-muted">To</Text>
              <Text className="flex-1 text-[11px] text-muted">Amount ₹</Text>
            </View>
            {draft.slab.rows.map((row, index) => (
              <View key={index} className="mb-2 flex-row items-center gap-2">
                <SlabBox value={row.from} onChange={setRow(index, 'from')} placeholder="0" label={`Row ${index + 1} from`} />
                <SlabBox value={row.to} onChange={setRow(index, 'to')} placeholder="above" label={`Row ${index + 1} to`} />
                <SlabBox value={row.amount} onChange={setRow(index, 'amount')} placeholder="0" label={`Row ${index + 1} amount`} />
                <Pressable onPress={() => removeRow(index)} hitSlop={6} accessibilityLabel={`Remove row ${index + 1}`} className="h-7 w-7 items-center justify-center active:opacity-60">
                  <X size={16} color="#dc2626" />
                </Pressable>
              </View>
            ))}
            <Pressable onPress={addRow} className="flex-row items-center gap-1.5 self-start py-1 active:opacity-60">
              <Plus size={15} color="#16a34a" />
              <Text className="text-sm font-semibold text-green-700">Add a row</Text>
            </Pressable>
          </FilterGroup>
        </>
      ) : null}

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="GST %" value={draft.gst} onChangeText={(value) => set('gst')(decimal(value))} keyboardType="decimal-pad" maxLength={5} />
        </View>
        <View className="flex-1 justify-center">
          <Text className="mb-1 text-sm font-medium">Always charged</Text>
          <Switch value={draft.mandatory} onValueChange={set('mandatory')} />
        </View>
      </View>
      <Field label="Narration" value={draft.narration} onChangeText={set('narration')} placeholder="Empty: the rule in words" maxLength={500} />
    </FilterSheet>
  )
}

/** the form, once the lists (and the card being edited) are here */
function QuotationEditor({ options, card, copy }) {
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const [header, setHeader] = useState(() => (card ? headerFromServer(card, copy) : emptyHeader()))
  const [lines, setLines] = useState(() => (card ? card.lines.map(lineFromServer) : []))
  const [editing, setEditing] = useState(null) // the line in the sheet
  const [portsOpen, setPortsOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState(null)
  const editingId = card && !copy ? card.id : null
  const set = (key) => (value) => setHeader((now) => ({ ...now, [key]: value }))

  // inactive entries stay pickable only when this card already uses them
  const pick = (rows, keep) =>
    rows
      .filter((row) => row.active || keep.includes(String(row.id)))
      .map((row) => ({ value: String(row.id), label: row.hint ? `${row.name} · ${row.hint}` : row.name }))
  const clients = useMemo(() => pick(options.clients, [header.clientId, header.subClientId]), [options, header.clientId, header.subClientId])
  const cargoTypes = useMemo(() => pick(options.cargoTypes, [header.cargoTypeId]), [options, header.cargoTypeId])
  const charges = useMemo(() => pick(options.charges, lines.map((line) => line.chargeId)), [options, lines])
  const chargeName = (id) => options.charges.find((row) => String(row.id) === id)?.name ?? 'Charge not picked'

  const hint = !header.clientId
    ? 'Pick the client'
    : !header.cargoTypeId
      ? 'Pick the cargo type'
      : !header.validFrom || !header.validTo
        ? 'Pick the dates'
        : header.validFrom > header.validTo
          ? 'Valid to is before valid from'
          : !lines.length
            ? 'Add at least one charge line'
            : null

  const save = async () => {
    setSaving(true)
    setProblem(null)
    try {
      const answer = await quotationsApi.save(editingId, requestBody(header, lines))
      await queryClient.invalidateQueries({ queryKey: ['quotations'] })
      const id = editingId ?? answer.data?.id
      router.replace({ pathname: `/quotations/${id}`, params: { notice: answer.message || 'Quotation saved' } })
    } catch (failure) {
      setProblem(failure.message)
      setSaving(false)
    }
  }

  return (
    <>
      {copy ? <Text className="mt-1 text-xs text-muted">A copy of #{card.id}: check the dates and the rates, then save it as a new card.</Text> : null}
      <SectionTitle>Card</SectionTitle>
      <Card>
        <Text className="mb-1 text-sm font-medium">Client</Text>
        <SelectField title="Client" placeholder="Pick the client" value={header.clientId} options={clients} onChange={set('clientId')} />
        <View className="h-3" />
        <Text className="mb-1 text-sm font-medium">Sub client</Text>
        <SelectField
          title="Sub client"
          placeholder="None"
          value={header.subClientId}
          options={[{ value: '', label: 'None' }, ...clients]}
          onChange={set('subClientId')}
        />
        <View className="mt-3 flex-row gap-3">
          <View className="flex-1">
            <Text className="mb-1 text-sm font-medium">Type</Text>
            <Segmented small options={TYPES} value={header.type} onChange={set('type')} />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-sm font-medium">Mode</Text>
            <Segmented small options={MODES} value={header.mode} onChange={set('mode')} />
          </View>
        </View>
        <View className="h-3" />
        <Text className="mb-1 text-sm font-medium">Cargo type</Text>
        <SelectField title="Cargo type" placeholder="Pick the cargo type" value={header.cargoTypeId} options={cargoTypes} onChange={set('cargoTypeId')} />
        <View className="h-3" />
        <Text className="mb-1 text-sm font-medium">Ports</Text>
        <Pressable onPress={() => setPortsOpen(true)} accessibilityRole="button" className="h-10 justify-center rounded-lg border border-line px-3 active:opacity-70">
          <Text className="text-sm" numberOfLines={1} style={header.ports.length ? undefined : { color: colors.muted }}>
            {header.ports.length ? header.ports.join(', ') : 'Any port'}
          </Text>
        </Pressable>
        <View className="h-3" />
        <DateField label="Valid from" value={header.validFrom} onChange={set('validFrom')} chips={false} />
        <View className="h-3" />
        <DateField label="Valid to" value={header.validTo} onChange={set('validTo')} chips={false} />
        <View className="h-3" />
        <FilterGroup title="Container type">
          <ChipChoice options={CONTAINER_TYPES} value={header.containerType} onChange={set('containerType')} />
        </FilterGroup>
        <FilterGroup title="Container size">
          <ChipChoice options={CONTAINER_SIZES} value={header.containerSize} onChange={set('containerSize')} />
        </FilterGroup>
      </Card>

      <SectionTitle>Charge lines ({lines.length})</SectionTitle>
      <Card>
        {lines.length ? null : <Text className="py-2 text-sm text-muted">No charge yet. Add the first one below.</Text>}
        {lines.map((line, index) => (
          <Pressable
            key={line.key}
            onPress={() => setEditing(line)}
            accessibilityRole="button"
            className={`flex-row items-center gap-2 py-2.5 active:opacity-60 ${index ? 'border-t border-line' : ''}`}
          >
            <View className="flex-1">
              <Text className="text-sm font-semibold" numberOfLines={1}>
                {chargeName(line.chargeId)}
              </Text>
              <Text className="text-xs text-muted" numberOfLines={2}>
                {shortRule(line)} · GST {line.gst || 0}%{line.mandatory ? ' · always' : ''}
              </Text>
            </View>
            <Pressable
              onPress={() => setLines((now) => now.filter((item) => item.key !== line.key))}
              hitSlop={8}
              accessibilityLabel={`Remove ${chargeName(line.chargeId)}`}
              className="h-8 w-8 items-center justify-center rounded-full active:opacity-60"
            >
              <Trash2 size={16} color="#dc2626" />
            </Pressable>
          </Pressable>
        ))}
        <Pressable onPress={() => setEditing(emptyLine())} className="mt-1 flex-row items-center gap-1.5 self-start py-2 active:opacity-60">
          <Plus size={16} color={colors.primary} />
          <Text className="text-sm font-semibold text-primary">Add a charge line</Text>
        </Pressable>
      </Card>

      {problem ? <Problem text={problem} /> : null}
      <Button className="mt-4" icon={Save} title={editingId ? 'Save changes' : 'Save quotation'} loading={saving} disabled={Boolean(hint)} disabledHint={hint} onPress={save} />
      <View className="h-6" />

      <PortSheet open={portsOpen} ports={options.ports} value={header.ports} onClose={() => setPortsOpen(false)} onChange={set('ports')} />
      <LineSheet
        open={Boolean(editing)}
        line={editing}
        charges={charges}
        onClose={() => setEditing(null)}
        onSave={(saved) => {
          setLines((now) => (now.some((item) => item.key === saved.key) ? now.map((item) => (item.key === saved.key ? saved : item)) : [...now, saved]))
          setEditing(null)
        }}
      />
    </>
  )
}

/** /quotations/form: new; ?id= edit; ?id=&copy=1 a new card from an old one (Quotation page only) */
export default function QuotationForm() {
  const { id, copy } = useLocalSearchParams()
  const pages = useSessionStore((state) => state.pages)
  const canEdit = canEditQuotations(pages)
  const options = useQuery({ ...quotationOptionsQuery, enabled: canEdit })
  const card = useQuery({ ...quotationQuery(id ?? ''), enabled: canEdit && Boolean(id) })
  const isCopy = copy === '1'
  const title = !id ? 'New quotation' : isCopy ? 'Copy quotation' : 'Edit quotation'

  if (!canEdit) {
    return (
      <StackScreen title="Quotation">
        <ErrorBox message="Changing a quotation needs the Quotation page. Ask the admin." />
      </StackScreen>
    )
  }
  const loading = options.isLoading || (id && card.isLoading)
  const error = options.error || (id && card.error)
  return (
    <StackScreen title={title} subtitle={card.data ? `#${card.data.id} · ${card.data.clientName}` : ''}>
      {loading ? (
        <Loading kind="detail" label="Loading…" />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={() => (options.error ? options.refetch() : card.refetch())} />
      ) : (
        <QuotationEditor options={options.data} card={id ? card.data : null} copy={isCopy} />
      )}
    </StackScreen>
  )
}
