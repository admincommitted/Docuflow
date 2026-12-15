import { useEffect, useMemo, useState } from 'react'
import { FileText, ImagePlus, X } from 'lucide-react'
import { Badge, FileButton, FormField, Input, SearchSelect, Segmented, SelectBox } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useOptions } from '@/hooks/useOptions'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchVehicles } from './warehouseApi'

// The Stock In form of the BE/SB and Manual tabs (one card per section), plus the transport boxes and the photo
// picker that the Stock Out dialog uses too.

export const GRID = 'tw:grid tw:grid-cols-2 tw:gap-x-2 tw:gap-y-1.5 tw:sm:grid-cols-6 tw:lg:grid-cols-12'
export const SPAN = {
  1: 'tw:col-span-1 tw:sm:col-span-1 tw:lg:col-span-1',
  2: 'tw:col-span-1 tw:sm:col-span-2 tw:lg:col-span-2',
  3: 'tw:col-span-2 tw:sm:col-span-3 tw:lg:col-span-3',
  4: 'tw:col-span-2 tw:sm:col-span-3 tw:lg:col-span-4',
  6: 'tw:col-span-2 tw:sm:col-span-6 tw:lg:col-span-6',
  12: 'tw:col-span-2 tw:sm:col-span-6 tw:lg:col-span-12',
}

export const SUPPLY_MODES = ['Air Import', 'Sea Import', 'Air Export', 'Sea Export']
export const OWN_VEHICLE = 'Own Vehicle'
export const TRANSPORTER = 'Transporter'
export const SELF_TRANSPORTER = 'Committed {Self}'
const TRANSPORT_MODES = [
  { value: OWN_VEHICLE, label: 'Own vehicle' },
  { value: TRANSPORTER, label: 'Other transporter' },
]

const MAX_FILES = 10
const MAX_FILE_BYTES = 10 * 1024 * 1024
const IST_OFFSET_MS = 330 * 60000

/** now in India as a datetime-local value ('yyyy-MM-ddTHH:mm'), whatever the PC's time zone */
export const nowIst = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 16)

/** server 'yyyy-MM-dd HH:mm[:ss]' -> datetime-local 'yyyy-MM-ddTHH:mm' */
export const toInputDateTime = (value) => {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(String(value || ''))
  return match ? `${match[1]}T${match[2]}` : ''
}

export const emptyStockIn = () => ({
  supplyMode: '',
  consignee: '',
  agent: '',
  description: '',
  transportMode: OWN_VEHICLE,
  transporterName: SELF_TRANSPORTER,
  vehicleNo: '',
  driverName: '',
  driverMob: '',
  boxes: '',
  inDateTime: nowIst(),
  remark: '',
})

const blank = (value) => !String(value ?? '').trim()

/** errors of the transport part (Stock In and Stock Out) */
export function validateTransport(values) {
  const errors = {}
  if (!values.supplyMode) errors.supplyMode = 'Pick the sub type'
  if (!values.transportMode) errors.transportMode = 'Pick the mode of transport'
  if (blank(values.transporterName)) errors.transporterName = 'Enter the transporter name'
  if (blank(values.vehicleNo)) errors.vehicleNo = 'Enter the vehicle no'
  if (blank(values.driverName)) errors.driverName = 'Enter the driver name'
  const mobileDigits = String(values.driverMob || '').replace(/\D/g, '')
  if (blank(values.driverMob)) errors.driverMob = 'Enter the driver mobile'
  else if (!/^[+\d][\d\s-]*$/.test(values.driverMob.trim()) || mobileDigits.length < 10)
    errors.driverMob = 'Enter a 10 digit mobile no'
  if (blank(values.boxes)) errors.boxes = 'Enter the no. of boxes'
  else if (!/^\d+$/.test(values.boxes.trim()) || Number(values.boxes) < 1) errors.boxes = 'Whole number, 1 or more'
  return errors
}

export function validateStockIn(values) {
  const errors = validateTransport(values)
  if (blank(values.consignee)) errors.consignee = 'Enter the consignee / shipper'
  if (blank(values.agent)) errors.agent = 'Pick the agent'
  if (!values.inDateTime) errors.inDateTime = 'Enter the in date-time'
  else if (values.inDateTime > new Date(Date.now() + IST_OFFSET_MS + 86400000).toISOString().slice(0, 16))
    errors.inDateTime = 'Cannot be more than a day ahead'
  return errors
}

/** values / errors / files of a form; change(patch) also drops the errors of the changed boxes */
export function useWarehouseForm(makeEmpty) {
  const [values, setValues] = useState(makeEmpty)
  const [errors, setErrors] = useState({})
  const [files, setFiles] = useState([])

  const change = (patch) => {
    setValues((current) => ({ ...current, ...patch }))
    setErrors((current) => {
      const next = { ...current }
      for (const key of Object.keys(patch)) delete next[key]
      return next
    })
  }

  const reset = (patch = {}) => {
    setValues({ ...makeEmpty(), ...patch })
    setErrors({})
    setFiles([])
  }

  return { values, change, errors, setErrors, files, setFiles, reset }
}

let vehiclesRequest = null

/** the fixed company vehicles (loaded once per session) */
export function useVehicles() {
  const [vehicles, setVehicles] = useState([])
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        vehiclesRequest ||= fetchVehicles()
        const list = await vehiclesRequest
        if (live) setVehicles(list)
      } catch (error) {
        vehiclesRequest = null
        notify.error('Vehicle list not loaded', { description: errorMessage(error) })
      }
    }
    load()
    return () => {
      live = false
    }
  }, [])
  return vehicles
}

/** agents by name (the table keeps the name, like the old dropdown) */
function useAgentOptions() {
  const clients = useOptions('clients')
  return useMemo(() => {
    const names = [...new Set(clients.map((client) => client.label).filter(Boolean))]
    return names.map((name) => ({ value: name, label: name }))
  }, [clients])
}

export function FieldError({ text }) {
  if (!text) return null
  return <span className="tw:text-[11px] tw:leading-3 tw:text-destructive">{text}</span>
}

export function Required({ children }) {
  return (
    <span>
      {children} <span className="tw:text-destructive">*</span>
    </span>
  )
}

export function SectionCard({ title, hint, children, className }) {
  return (
    <section
      className={cn(
        'tw:flex tw:min-w-0 tw:flex-col tw:rounded-md tw:border tw:border-border tw:bg-background',
        className,
      )}
    >
      <div className="tw:flex tw:min-h-8 tw:items-center tw:gap-2 tw:rounded-t-[5px] tw:bg-(--section-head-bg) tw:px-3 tw:py-1">
        <span className="tw:text-[13px] tw:font-semibold tw:text-(--section-title)">{title}</span>
        {hint && (
          <span className="tw:hidden tw:truncate tw:text-[11px] tw:text-muted-foreground tw:sm:inline">{hint}</span>
        )}
      </div>
      <div className="tw:border-t tw:border-border tw:px-3 tw:py-2">{children}</div>
    </section>
  )
}

/** Mode of transport + vehicle / transporter / driver boxes. onChange(patch). */
export function TransportFields({ values, onChange, errors, vehicles, disabled }) {
  const set = (key) => (value) => onChange({ [key]: value })
  const own = values.transportMode === OWN_VEHICLE
  const vehicleOptions = useMemo(
    () => vehicles.map((vehicle) => ({ value: vehicle.vehicleNo, label: vehicle.vehicleNo, hint: vehicle.driverName })),
    [vehicles],
  )

  const changeMode = (mode) =>
    onChange({
      transportMode: mode,
      transporterName: mode === OWN_VEHICLE ? SELF_TRANSPORTER : '',
      vehicleNo: '',
      driverName: '',
      driverMob: '',
    })

  const pickVehicle = (vehicleNo) => {
    const vehicle = vehicles.find((item) => item.vehicleNo === vehicleNo)
    onChange(
      vehicle
        ? { vehicleNo, driverName: vehicle.driverName, driverMob: vehicle.driverMob }
        : { vehicleNo: vehicleNo || '' },
    )
  }

  return (
    <div className={GRID}>
      <FormField label={<Required>Mode of transport</Required>} className={SPAN[3]}>
        <Segmented
          options={TRANSPORT_MODES}
          value={values.transportMode}
          onValueChange={changeMode}
          disabled={disabled}
          aria-label="Mode of transport"
        />
        <FieldError text={errors.transportMode} />
      </FormField>
      <FormField label={<Required>Vehicle no</Required>} className={SPAN[2]}>
        {own ? (
          <SearchSelect
            options={vehicleOptions}
            value={values.vehicleNo}
            onValueChange={pickVehicle}
            placeholder="Pick or type..."
            emptyText="No company vehicle"
            allowCustom
            disabled={disabled}
            className={cn(errors.vehicleNo && 'tw:border-destructive')}
          />
        ) : (
          <Input
            value={values.vehicleNo}
            maxLength={100}
            placeholder="DL01AB1234"
            disabled={disabled}
            aria-invalid={Boolean(errors.vehicleNo) || undefined}
            onChange={(event) => set('vehicleNo')(event.target.value.toUpperCase())}
          />
        )}
        <FieldError text={errors.vehicleNo} />
      </FormField>
      <FormField label={<Required>Transporter name</Required>} className={SPAN[3]}>
        <Input
          value={values.transporterName}
          maxLength={100}
          readOnly={own}
          disabled={disabled}
          aria-invalid={Boolean(errors.transporterName) || undefined}
          onChange={(event) => set('transporterName')(event.target.value)}
        />
        <FieldError text={errors.transporterName} />
      </FormField>
      <FormField label={<Required>Driver name</Required>} className={SPAN[2]}>
        <Input
          value={values.driverName}
          maxLength={100}
          disabled={disabled}
          aria-invalid={Boolean(errors.driverName) || undefined}
          onChange={(event) => set('driverName')(event.target.value)}
        />
        <FieldError text={errors.driverName} />
      </FormField>
      <FormField label={<Required>Driver mobile</Required>} className={SPAN[2]}>
        <Input
          value={values.driverMob}
          maxLength={15}
          inputMode="tel"
          disabled={disabled}
          aria-invalid={Boolean(errors.driverMob) || undefined}
          onChange={(event) => set('driverMob')(event.target.value)}
        />
        <FieldError text={errors.driverMob} />
      </FormField>
    </div>
  )
}

const allowedFile = (file) => /^image\//.test(file.type) || file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

function FileThumb({ file, url, onRemove, disabled }) {
  return (
    <li className="tw:relative tw:flex tw:w-24 tw:flex-col tw:gap-0.5">
      <div className="tw:flex tw:size-24 tw:items-center tw:justify-center tw:overflow-hidden tw:rounded-md tw:border tw:border-border tw:bg-muted/40">
        {url ? (
          <img src={url} alt={file.name} className="tw:size-full tw:object-cover" />
        ) : (
          <FileText className="tw:size-8 tw:text-muted-foreground" />
        )}
      </div>
      <span className="tw:truncate tw:text-[11px]" title={file.name}>
        {file.name}
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-label={`Remove ${file.name}`}
        title="Remove"
        onClick={onRemove}
        className="tw:absolute tw:top-1 tw:right-1 tw:flex tw:size-5 tw:cursor-pointer tw:items-center tw:justify-center tw:rounded-full tw:border-0 tw:bg-background/90 tw:p-0 tw:text-destructive tw:hover:bg-destructive tw:hover:text-white tw:disabled:cursor-not-allowed"
      >
        <X className="tw:size-3" />
      </button>
    </li>
  )
}

/** Images / PDFs picked for upload (up to 10, 10 MB each), as thumbnails that can be removed before saving. */
export function PhotoPicker({ files, onChange, disabled }) {
  const previews = useMemo(
    () => files.map((file) => (/^image\//.test(file.type) ? URL.createObjectURL(file) : '')),
    [files],
  )
  useEffect(() => () => previews.forEach((url) => url && URL.revokeObjectURL(url)), [previews])

  const add = (picked) => {
    const wrongType = picked.filter((file) => !allowedFile(file))
    const tooBig = picked.filter((file) => allowedFile(file) && file.size > MAX_FILE_BYTES)
    if (wrongType.length)
      notify.warning('Only images and PDFs', { description: wrongType.map((f) => f.name).join(', ') })
    if (tooBig.length) notify.warning('Larger than 10 MB', { description: tooBig.map((f) => f.name).join(', ') })
    const good = picked.filter((file) => allowedFile(file) && file.size <= MAX_FILE_BYTES)
    const next = [...files, ...good]
    if (next.length > MAX_FILES) notify.warning(`At most ${MAX_FILES} files`, { description: 'The rest were left out' })
    onChange(next.slice(0, MAX_FILES))
  }

  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <FileButton
          accept="image/*,application/pdf,.pdf"
          multiple
          onFiles={add}
          disabled={disabled || files.length >= MAX_FILES}
        >
          <ImagePlus /> Add photos
        </FileButton>
        <span className="tw:text-[11px] tw:text-muted-foreground">
          {files.length ? `${files.length} of ${MAX_FILES} files` : `Images or PDF, up to ${MAX_FILES}, 10 MB each`}
        </span>
      </div>
      {files.length > 0 && (
        <ul className="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-2 tw:p-0">
          {files.map((file, index) => (
            <FileThumb
              key={`${file.name}-${file.size}-${file.lastModified}`}
              file={file}
              url={previews[index]}
              disabled={disabled}
              onRemove={() => onChange(files.filter((_, at) => at !== index))}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * mode 'besb' (shipment from the BE / SB search: read-only facts, editable consignee / agent / description) or
 * 'manual' (all typed). onChange(patch).
 */
export default function WarehouseForm({ mode, values, onChange, errors, files, onFilesChange, shipment, disabled }) {
  const vehicles = useVehicles()
  const agents = useAgentOptions()
  const set = (key) => (value) => onChange({ [key]: value })

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
      <SectionCard title="Supply">
        <div className={GRID}>
          <FormField label="Stock type" className={SPAN[2]}>
            <div className="tw:flex tw:h-7 tw:items-center">
              <Badge variant="success">Inward</Badge>
            </div>
          </FormField>
          <FormField label={<Required>Sub type</Required>} className={SPAN[2]}>
            <SelectBox
              options={SUPPLY_MODES}
              value={values.supplyMode}
              onValueChange={set('supplyMode')}
              placeholder="Supply mode"
              disabled={disabled}
            />
            <FieldError text={errors.supplyMode} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Shipment" hint={mode === 'besb' ? 'From the BE / SB; consignee, agent can be corrected' : ''}>
        <div className={GRID}>
          {mode === 'besb' && (
            <>
              <FormField label="Shipment Id" className={SPAN[2]}>
                <Input readOnly value={shipment?.emailConfigId || ''} />
              </FormField>
              <FormField label="BE / SB No" className={SPAN[2]}>
                <Input readOnly value={shipment?.beNo || ''} />
              </FormField>
              <FormField label="MAWB No" className={SPAN[2]}>
                <Input readOnly value={shipment?.mawb || ''} />
              </FormField>
              <FormField label="HAWB No" className={SPAN[2]}>
                <Input readOnly value={shipment?.hawb || ''} title={shipment?.hawb || ''} />
              </FormField>
            </>
          )}
          <FormField label={<Required>Consignee / shipper</Required>} className={SPAN[4]}>
            <Input
              value={values.consignee}
              maxLength={100}
              disabled={disabled}
              aria-invalid={Boolean(errors.consignee) || undefined}
              onChange={(event) => set('consignee')(event.target.value)}
            />
            <FieldError text={errors.consignee} />
          </FormField>
          <FormField label={<Required>Agent</Required>} className={SPAN[4]}>
            <SearchSelect
              options={agents}
              value={values.agent}
              onValueChange={(value) => set('agent')(value || '')}
              placeholder="Search agent..."
              allowCustom={mode === 'besb'}
              disabled={disabled}
              className={cn(errors.agent && 'tw:border-destructive')}
            />
            <FieldError text={errors.agent} />
          </FormField>
          <FormField label="Description" className={SPAN[4]}>
            <Input
              value={values.description}
              maxLength={4000}
              disabled={disabled}
              title={values.description}
              onChange={(event) => set('description')(event.target.value)}
            />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Transport" hint="A company vehicle fills the driver by itself">
        <TransportFields values={values} onChange={onChange} errors={errors} vehicles={vehicles} disabled={disabled} />
      </SectionCard>

      <SectionCard title="Gate in">
        <div className={GRID}>
          <FormField label={<Required>In date-time</Required>} className={SPAN[3]}>
            <Input
              type="datetime-local"
              value={values.inDateTime}
              disabled={disabled}
              aria-invalid={Boolean(errors.inDateTime) || undefined}
              onChange={(event) => set('inDateTime')(event.target.value)}
            />
            <FieldError text={errors.inDateTime} />
          </FormField>
          <FormField label={<Required>No. of boxes</Required>} className={SPAN[1]}>
            <Input
              value={values.boxes}
              maxLength={6}
              inputMode="numeric"
              disabled={disabled}
              aria-invalid={Boolean(errors.boxes) || undefined}
              onChange={(event) => set('boxes')(event.target.value.replace(/\D/g, ''))}
            />
            <FieldError text={errors.boxes} />
          </FormField>
          <FormField label="Remark" className={SPAN[6]}>
            <Input
              value={values.remark}
              maxLength={2000}
              disabled={disabled}
              onChange={(event) => set('remark')(event.target.value)}
            />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Photos" hint="Shipment condition at gate in">
        <PhotoPicker files={files} onChange={onFilesChange} disabled={disabled} />
      </SectionCard>
    </div>
  )
}
