import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react'
import {
  Button,
  Checkbox,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  DateInput,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  IconButton,
  Input,
  NumberInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchSelect,
  Segmented,
  SelectBox,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { today } from '@/utils/dates'
import { fetchQuotation, fetchQuotationOptions, saveQuotation } from './quotationApi'
import {
  addDays,
  addYears,
  BASIS_OPTIONS,
  BLOCK_RULES,
  MODE_OPTIONS,
  PERCENT_OF_OPTIONS,
  SLAB_ON_OPTIONS,
  SLAB_RULE_OPTIONS,
  TYPE_OPTIONS,
  UNIT_OPTIONS,
} from './quotationShared'

// New / Edit / Copy of a quotation: the card's header, then its charge lines in one grid (a slab line opens its
// slab rows under it).

const GRID = 'tw:grid tw:grid-cols-2 tw:gap-2 tw:sm:grid-cols-3 tw:lg:grid-cols-6'
const CONTAINER_TYPES = ['FCL', 'LCL']
const CONTAINER_SIZES = ['20', '40']
const DEFAULT_GST = '18'

let nextKey = 1
const newKey = () => `line-${nextKey++}`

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

const text = (value) => (value == null ? '' : String(value))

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
  validFrom: today(),
  validTo: addDays(addYears(today(), 1), -1),
  containerType: '',
  containerSize: '',
})

const headerFromServer = (card, copy) => {
  // a copy starts the day after the old card ends and runs a year
  const validFrom = copy ? addDays(card.validTo, 1) : card.validFrom
  return {
    clientId: text(card.clientId),
    subClientId: text(card.subClientId),
    type: card.type || 'Import',
    mode: card.mode || 'Air',
    cargoTypeId: text(card.cargoTypeId),
    ports: card.ports,
    validFrom,
    validTo: copy ? addDays(addYears(validFrom, 1), -1) : card.validTo,
    containerType: card.containerType || '',
    containerSize: card.containerSize || '',
  }
}

const orNull = (value) => (value === '' || value == null ? null : value)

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

/** Ports: several codes, or none for "any port". */
function PortPicker({ ports, value, onChange }) {
  const [open, setOpen] = useState(false)
  const toggle = (port) => onChange(value.includes(port) ? value.filter((item) => item !== port) : [...value, port])
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="tw:flex tw:h-7 tw:w-full tw:min-w-0 tw:items-center tw:justify-between tw:gap-1.5 tw:rounded-md tw:border tw:border-input tw:bg-background tw:px-2 tw:py-0 tw:text-left tw:text-entry tw:font-normal tw:text-foreground tw:outline-none tw:cursor-pointer tw:transition-[border-color,box-shadow] tw:duration-150 tw:hover:border-input-hover tw:focus-visible:border-ring tw:data-[state=open]:border-ring"
        >
          <span className="tw:truncate">{value.length ? value.join(', ') : 'Any port'}</span>
          <ChevronDown
            className={cn(
              'tw:size-3.5 tw:shrink-0 tw:text-muted-foreground tw:transition-transform',
              open && 'tw:rotate-180',
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="tw:w-(--radix-popover-trigger-width) tw:min-w-56 tw:p-0">
        <Command>
          <CommandInput placeholder="Search port" />
          <CommandList>
            <CommandEmpty>No port</CommandEmpty>
            <CommandGroup>
              <CommandItem value="__any__" onSelect={() => onChange([])}>
                <Check className={cn('tw:size-3.5', value.length ? 'tw:opacity-0' : 'tw:opacity-100')} />
                Any port
              </CommandItem>
              {ports.map((port) => (
                <CommandItem key={port} value={port} onSelect={() => toggle(port)}>
                  <Check className={cn('tw:size-3.5', value.includes(port) ? 'tw:opacity-100' : 'tw:opacity-0')} />
                  {port}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

const dash = <span className="tw:px-1 tw:text-muted-foreground">-</span>
// tight cells: the boxes inside give the column its width
const CELL = 'tw:px-1 tw:py-0.5'

function SlabRows({ slab, onChange }) {
  const setRow = (index, name, value) =>
    onChange({ ...slab, rows: slab.rows.map((row, at) => (at === index ? { ...row, [name]: value } : row)) })
  const addRow = () => {
    const last = slab.rows.at(-1)
    const from = last?.to !== '' && last?.to != null ? String(Number(last.to) + 1) : ''
    onChange({ ...slab, rows: [...slab.rows, { from, to: '', amount: '' }] })
  }
  const block = BLOCK_RULES.includes(slab.rule)
  return (
    <div className="tw:flex tw:flex-wrap tw:items-start tw:gap-3 tw:rounded-md tw:border tw:border-dashed tw:border-border tw:bg-muted/40 tw:p-2">
      <div className="tw:flex tw:flex-col tw:gap-1.5">
        <FormField label="Slab rule *">
          <SelectBox
            options={SLAB_RULE_OPTIONS}
            value={slab.rule}
            onValueChange={(rule) => onChange({ ...slab, rule })}
            className="tw:w-64"
          />
        </FormField>
        {block && (
          <FormField label="Block size *">
            <NumberInput
              value={slab.blockSize}
              decimals={0}
              className="tw:w-24"
              onValueChange={(blockSize) => onChange({ ...slab, blockSize })}
            />
          </FormField>
        )}
      </div>
      <div className="tw:flex tw:flex-col tw:gap-1.5">
        <div className="tw:w-max tw:overflow-hidden tw:rounded-md tw:border tw:border-border">
          <Table mobileCards={false} className="tw:w-max">
            <TableHeader>
              <TableRow className="tw:hover:bg-transparent">
                <TableHead className={cn(CELL, 'tw:w-8')}>#</TableHead>
                <TableHead className={CELL}>From</TableHead>
                <TableHead className={CELL}>To</TableHead>
                <TableHead className={CELL}>Amount (Rs)</TableHead>
                <TableHead className={cn(CELL, 'tw:w-8')} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {slab.rows.map((row, index) => (
                <TableRow key={index} className="tw:hover:bg-transparent">
                  <TableCell className={cn(CELL, 'tw:text-muted-foreground')}>{index + 1}</TableCell>
                  <TableCell className={CELL}>
                    <NumberInput
                      value={row.from}
                      className="tw:w-24 tw:max-md:w-16"
                      onValueChange={(value) => setRow(index, 'from', value)}
                    />
                  </TableCell>
                  <TableCell className={CELL}>
                    <NumberInput
                      value={row.to}
                      className="tw:w-24 tw:max-md:w-16"
                      placeholder={index === slab.rows.length - 1 ? 'and above' : ''}
                      onValueChange={(value) => setRow(index, 'to', value)}
                    />
                  </TableCell>
                  <TableCell className={CELL}>
                    <NumberInput
                      value={row.amount}
                      className="tw:w-28 tw:max-md:w-20"
                      onValueChange={(value) => setRow(index, 'amount', value)}
                    />
                  </TableCell>
                  <TableCell className={CELL}>
                    <IconButton
                      icon={Trash2}
                      label="Remove this slab"
                      size="icon-sm"
                      className="tw:text-red-600 tw:hover:bg-red-500/10"
                      disabled={slab.rows.length === 1}
                      onClick={() => onChange({ ...slab, rows: slab.rows.filter((_, at) => at !== index) })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="tw:flex tw:items-center tw:gap-2">
          <Button size="sm" onClick={addRow} disabled={slab.rows.length >= 50}>
            <Plus /> Add slab
          </Button>
          <span className="tw:text-[11px] tw:whitespace-normal tw:text-muted-foreground">
            Next slab starts at the last &quot;To&quot; + 1; leave the last &quot;To&quot; blank for &quot;and
            above&quot;
          </span>
        </div>
      </div>
    </div>
  )
}

const ON_WIDTH = 'tw:w-40'
const NUMBER_WIDTH = 'tw:w-20'

function OnCell({ line, onChange }) {
  if (line.basis === 'perUnit')
    return (
      <SelectBox
        options={UNIT_OPTIONS}
        value={line.unit}
        onValueChange={(unit) => onChange({ unit })}
        className={ON_WIDTH}
      />
    )
  if (line.basis === 'percent')
    return (
      <SelectBox
        options={PERCENT_OF_OPTIONS}
        value={line.percentOf}
        onValueChange={(percentOf) => onChange({ percentOf })}
        className={ON_WIDTH}
      />
    )
  if (line.basis === 'slab')
    return (
      <SelectBox
        options={SLAB_ON_OPTIONS}
        value={line.slab.on}
        onValueChange={(on) => onChange({ slab: { ...line.slab, on } })}
        className={ON_WIDTH}
      />
    )
  return dash
}

function AmountCell({ line, onChange }) {
  if (line.basis === 'slab') return dash
  if (line.basis === 'percent')
    return (
      <NumberInput
        value={line.percent}
        placeholder="%"
        className={NUMBER_WIDTH}
        onValueChange={(percent) => onChange({ percent })}
      />
    )
  const placeholder = { flat: 'Amount', perUnit: 'Rate', actual: '0' }[line.basis]
  return (
    <NumberInput
      value={line.amount}
      placeholder={placeholder}
      className={NUMBER_WIDTH}
      onValueChange={(amount) => onChange({ amount })}
    />
  )
}

const HAS_LIMITS = ['perUnit', 'percent']
const LINE_COLUMNS = [
  ['#', 'tw:w-8'],
  ['Action', 'tw:w-10'],
  ['Charge *', 'tw:w-64'],
  ['Basis *', 'tw:w-28'],
  ['On', 'tw:w-40'],
  ['Amount / rate / %', NUMBER_WIDTH],
  ['Min (Rs)', NUMBER_WIDTH],
  ['Max (Rs)', NUMBER_WIDTH],
  ['Mandatory', 'tw:w-16'],
  ['GST %', 'tw:w-16'],
  ['Narration', 'tw:w-60'],
]

function LinesGrid({ lines, setLines, chargeOptions }) {
  const change = (key, patch) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const changeBasis = (line, basis) =>
    change(line.key, { basis, ...(basis === 'actual' && line.gst === DEFAULT_GST ? { gst: '0' } : {}) })

  return (
    <div className="tw:overflow-auto tw:rounded-lg tw:border tw:border-border">
      <Table className="tw:md:w-max tw:md:min-w-full">
        <TableHeader sticky>
          <TableRow className="tw:hover:bg-transparent">
            {LINE_COLUMNS.map(([label, width]) => (
              <TableHead key={label} className={cn(CELL, 'tw:text-left', width)}>
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line, index) => {
            const limits = HAS_LIMITS.includes(line.basis)
            return [
              <TableRow key={line.key} className="tw:hover:bg-transparent">
                <TableCell className={cn(CELL, 'tw:text-muted-foreground')}>{index + 1}</TableCell>
                <TableCell className={CELL}>
                  <IconButton
                    icon={Trash2}
                    label="Remove this line"
                    size="icon-sm"
                    className="tw:text-red-600 tw:hover:bg-red-500/10"
                    disabled={lines.length === 1}
                    onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                  />
                </TableCell>
                <TableCell className={CELL}>
                  <SearchSelect
                    options={chargeOptions}
                    value={line.chargeId}
                    onValueChange={(chargeId) => change(line.key, { chargeId })}
                    placeholder="Pick a charge"
                    className="tw:w-64"
                    contentClassName="tw:min-w-80"
                  />
                </TableCell>
                <TableCell className={CELL}>
                  <SelectBox
                    options={BASIS_OPTIONS}
                    value={line.basis}
                    onValueChange={(basis) => changeBasis(line, basis)}
                    className="tw:w-28"
                  />
                </TableCell>
                <TableCell className={CELL}>
                  <OnCell line={line} onChange={(patch) => change(line.key, patch)} />
                </TableCell>
                <TableCell className={CELL}>
                  <AmountCell line={line} onChange={(patch) => change(line.key, patch)} />
                </TableCell>
                <TableCell className={CELL}>
                  {limits ? (
                    <NumberInput
                      value={line.min}
                      placeholder="None"
                      className={NUMBER_WIDTH}
                      onValueChange={(min) => change(line.key, { min })}
                    />
                  ) : (
                    dash
                  )}
                </TableCell>
                <TableCell className={CELL}>
                  {limits ? (
                    <NumberInput
                      value={line.max}
                      placeholder="None"
                      className={NUMBER_WIDTH}
                      onValueChange={(max) => change(line.key, { max })}
                    />
                  ) : (
                    dash
                  )}
                </TableCell>
                <TableCell className={cn(CELL, 'tw:text-center')}>
                  <Checkbox
                    aria-label="Mandatory: always billed"
                    checked={line.mandatory}
                    onCheckedChange={(checked) => change(line.key, { mandatory: checked === true })}
                  />
                  {/* the phone card leaves out the column name of a tick */}
                  <span className="tw:text-[12px] tw:md:hidden">Mandatory</span>
                </TableCell>
                <TableCell className={CELL}>
                  <NumberInput
                    value={line.gst}
                    decimals={2}
                    className="tw:w-16"
                    onValueChange={(gst) => change(line.key, { gst })}
                  />
                </TableCell>
                <TableCell className={CELL}>
                  <Input
                    value={line.narration}
                    maxLength={500}
                    placeholder="Blank = the rate in words"
                    className="tw:w-60"
                    onChange={(event) => change(line.key, { narration: event.target.value })}
                  />
                </TableCell>
              </TableRow>,
              line.basis === 'slab' && (
                <TableRow key={`${line.key}-slab`} className="tw:hover:bg-transparent">
                  <TableCell className={CELL} colSpan={2} />
                  <TableCell className={cn(CELL, 'tw:pb-1.5')} colSpan={LINE_COLUMNS.length - 2}>
                    <SlabRows slab={line.slab} onChange={(slab) => change(line.key, { slab })} />
                  </TableCell>
                </TableRow>
              ),
            ]
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** mode: 'new' | 'edit' | 'copy'; quotation: the list row (edit / copy) */
export default function QuotationForm({ mode, quotation, onClose, onSaved }) {
  const [options, setOptions] = useState(null)
  const [header, setHeader] = useState(emptyHeader)
  const [lines, setLines] = useState(() => [emptyLine()])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showMore, setShowMore] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        const [loadedOptions, card] = await Promise.all([
          fetchQuotationOptions(),
          quotation ? fetchQuotation(quotation.id) : null,
        ])
        setOptions(loadedOptions)
        if (card) {
          const loadedHeader = headerFromServer(card, mode === 'copy')
          setHeader(loadedHeader)
          setLines(card.lines.length ? card.lines.map(lineFromServer) : [emptyLine()])
          setShowMore(Boolean(loadedHeader.containerType || loadedHeader.containerSize))
        }
      } catch (error) {
        notify.error('Quotation not loaded', { description: errorMessage(error) })
        onClose()
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [quotation, mode, onClose])

  const clientOptions = useMemo(
    () =>
      (options?.clients || [])
        .filter((client) => client.active || [header.clientId, header.subClientId].includes(String(client.id)))
        .map((client) => ({ value: String(client.id), label: client.name })),
    [options, header.clientId, header.subClientId],
  )
  const cargoOptions = useMemo(
    () =>
      (options?.cargoTypes || [])
        .filter((cargo) => cargo.active || String(cargo.id) === header.cargoTypeId)
        .map((cargo) => ({ value: String(cargo.id), label: cargo.name })),
    [options, header.cargoTypeId],
  )
  const chargeOptions = useMemo(
    () =>
      (options?.charges || [])
        .filter((charge) => charge.active || lines.some((line) => line.chargeId === String(charge.id)))
        .map((charge) => ({ value: String(charge.id), label: charge.name, hint: charge.hint })),
    [options, lines],
  )

  const set = (name) => (value) => setHeader((current) => ({ ...current, [name]: value ?? '' }))

  const save = async (event) => {
    event.preventDefault()
    if (!header.clientId) return notify.warning('Pick the client')
    if (!header.cargoTypeId) return notify.warning('Pick the cargo type')
    if (!header.validFrom || !header.validTo) return notify.warning('Give the valid from and to dates')
    if (header.validFrom > header.validTo) return notify.warning('"Valid from" must be on or before "Valid to"')
    const missing = lines.findIndex((line) => !line.chargeId)
    if (missing >= 0) return notify.warning(`Line ${missing + 1}: pick a charge`)
    setSaving(true)
    try {
      const answer = await saveQuotation(mode === 'edit' ? quotation.id : null, requestBody(header, lines))
      notify.success(answer.message || 'Quotation saved')
      onSaved()
    } catch (error) {
      notify.error('Quotation not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const title = {
    new: 'New quotation',
    edit: `Edit quotation #${quotation?.id}`,
    copy: `Copy of quotation #${quotation?.id}`,
  }[mode]
  const subtitle =
    mode === 'copy'
      ? 'Saved as a new active quotation; set the new validity'
      : 'Rates agreed with the client; * is required'

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-[calc(100vw-2rem)]" onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{quotation ? `${quotation.clientName} · ${subtitle}` : subtitle}</DialogDescription>
        </DialogHeader>
        {loading ? (
          <DialogBody>
            <div className={GRID}>
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="tw:h-11" />
              ))}
            </div>
            <Skeleton className="tw:h-32" />
          </DialogBody>
        ) : (
          <form className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col" onSubmit={save}>
            <DialogBody>
              <div className={GRID}>
                <FormField label="Client *">
                  <SearchSelect
                    options={clientOptions}
                    value={header.clientId}
                    onValueChange={set('clientId')}
                    placeholder="Pick the client"
                    required
                  />
                </FormField>
                <FormField label="Sub-agent">
                  <SearchSelect
                    options={clientOptions}
                    value={header.subClientId}
                    onValueChange={set('subClientId')}
                    placeholder="None"
                  />
                </FormField>
                <FormField label="Cargo type *">
                  <SearchSelect
                    options={cargoOptions}
                    value={header.cargoTypeId}
                    onValueChange={set('cargoTypeId')}
                    placeholder="Pick the cargo type"
                    required
                  />
                </FormField>
                <FormField label="Ports">
                  <PortPicker ports={options.ports} value={header.ports} onChange={set('ports')} />
                </FormField>
                <FormField label="Import / Export *">
                  <Segmented options={TYPE_OPTIONS} value={header.type} onValueChange={set('type')} />
                </FormField>
                <FormField label="Air / Sea *">
                  <Segmented options={MODE_OPTIONS} value={header.mode} onValueChange={set('mode')} />
                </FormField>
                <FormField label="Valid from *">
                  <DateInput
                    value={header.validFrom}
                    onValueChange={set('validFrom')}
                    maxDate={header.validTo || undefined}
                    required
                  />
                </FormField>
                <FormField label="Valid to *">
                  <DateInput
                    value={header.validTo}
                    onValueChange={set('validTo')}
                    minDate={header.validFrom || undefined}
                    required
                  />
                </FormField>
                <div className="tw:flex tw:items-end">
                  <Button variant="ghost" onClick={() => setShowMore((open) => !open)}>
                    {showMore ? <ChevronDown /> : <ChevronRight />} More
                  </Button>
                </div>
                {showMore && (
                  <>
                    <FormField label="Container type">
                      <SelectBox
                        options={CONTAINER_TYPES}
                        value={header.containerType}
                        onValueChange={set('containerType')}
                        placeholder="Any"
                        clearable
                        clearLabel="Any"
                      />
                    </FormField>
                    <FormField label="Container size">
                      <SelectBox
                        options={CONTAINER_SIZES}
                        value={header.containerSize}
                        onValueChange={set('containerSize')}
                        placeholder="Any"
                        clearable
                        clearLabel="Any"
                      />
                    </FormField>
                  </>
                )}
              </div>
              <div className="tw:flex tw:items-center tw:gap-2">
                <p className="tw:m-0 tw:text-[12px] tw:font-semibold tw:text-strip-title">Charge lines</p>
                <span className="tw:text-[11px] tw:text-muted-foreground">
                  Mandatory = always billed; others only when the expense is there
                </span>
                <Button
                  className="tw:ml-auto"
                  onClick={() => setLines((current) => [...current, emptyLine()])}
                  disabled={lines.length >= 100}
                >
                  <Plus /> Add line
                </Button>
              </div>
              <LinesGrid lines={lines} setLines={setLines} chargeOptions={chargeOptions} />
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="default" disabled={saving}>
                {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />}
                {mode === 'edit' ? 'Update quotation' : 'Save quotation'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
