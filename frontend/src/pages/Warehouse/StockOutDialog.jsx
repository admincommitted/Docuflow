import { useState } from 'react'
import { LoaderCircle, PackageMinus } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  SelectBox,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import {
  FieldError,
  GRID,
  PhotoPicker,
  Required,
  SPAN,
  SUPPLY_MODES,
  SectionCard,
  TransportFields,
  nowIst,
  toInputDateTime,
  useVehicles,
  useWarehouseForm,
  validateTransport,
} from './WarehouseForm'
import { stockOut } from './warehouseApi'
import { FactsStrip, dmyHm, firstError } from './warehouseShared'

// Stock Out of a warehouse row (old Warehouse_Manual_Update "Out" part): the stored IN details read-only, the out
// transport prefilled from the IN row, out date-time (not before the in time), remark and photos.

const outValuesOf = (entry) => {
  const inAt = toInputDateTime(entry.inDateTime)
  const now = nowIst()
  return {
    supplyMode: SUPPLY_MODES.includes(entry.supplyMode) ? entry.supplyMode : '',
    transportMode: entry.transportMode,
    transporterName: entry.transporterName,
    vehicleNo: entry.vehicleNo,
    driverName: entry.driverName,
    driverMob: entry.driverMob,
    boxes: /^\d+$/.test(entry.boxes) ? entry.boxes : '',
    description: entry.description,
    remark: entry.remark,
    outDateTime: inAt && now < inAt ? inAt : now,
  }
}

function StockOutForm({ entry, onClose, onDone }) {
  const vehicles = useVehicles()
  const form = useWarehouseForm(() => outValuesOf(entry))
  const [saving, setSaving] = useState(false)
  const { values, errors } = form
  const inAt = toInputDateTime(entry.inDateTime)
  const set = (key) => (value) => form.change({ [key]: value })

  const save = async (event) => {
    event.preventDefault()
    const problems = validateTransport(values)
    if (!values.outDateTime) problems.outDateTime = 'Enter the out date-time'
    else if (inAt && values.outDateTime < inAt) problems.outDateTime = `Cannot be before the in time ${dmyHm(inAt)}`
    if (Object.keys(problems).length) {
      form.setErrors(problems)
      notify.error('Fill the required boxes', { description: firstError(problems) })
      return
    }
    setSaving(true)
    try {
      await stockOut(entry.id, values, form.files)
      notify.success('Stock out saved', { description: `BE / SB ${entry.beNo} left the warehouse` })
      onDone()
      onClose()
    } catch (error) {
      notify.error('Stock out not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogHeader>
        <DialogTitle>Stock Out · BE / SB {entry.beNo || '-'}</DialogTitle>
        <DialogDescription>
          {entry.consignee || '-'} · in since {dmyHm(entry.inDateTime) || '-'}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FactsStrip
          className="tw:lg:grid-cols-4"
          facts={[
            ['Consignee / shipper', entry.consignee],
            ['Agent', entry.agent],
            ['Shipment Id', String(entry.emailConfigId || '')],
            ['BE / SB No', entry.beNo],
            ['MAWB', entry.mawb],
            ['HAWB', entry.hawb],
            ['In date-time', dmyHm(entry.inDateTime)],
            ['In vehicle', [entry.vehicleNo, entry.transporterName].filter(Boolean).join(' · ')],
          ]}
        />
        <SectionCard title="Out transport" hint="Prefilled from the gate in; change it to the truck taking the goods">
          <div className="tw:flex tw:flex-col tw:gap-1.5">
            <div className={GRID}>
              <FormField label={<Required>Sub type</Required>} className={SPAN[3]}>
                <SelectBox
                  options={SUPPLY_MODES}
                  value={values.supplyMode}
                  onValueChange={set('supplyMode')}
                  placeholder="Supply mode"
                  disabled={saving}
                />
                <FieldError text={errors.supplyMode} />
              </FormField>
            </div>
            <TransportFields
              values={values}
              onChange={form.change}
              errors={errors}
              vehicles={vehicles}
              disabled={saving}
            />
          </div>
        </SectionCard>
        <SectionCard title="Gate out">
          <div className={GRID}>
            <FormField label={<Required>Out date-time</Required>} className={SPAN[4]}>
              <Input
                type="datetime-local"
                value={values.outDateTime}
                min={inAt || undefined}
                disabled={saving}
                aria-invalid={Boolean(errors.outDateTime) || undefined}
                onChange={(event) => set('outDateTime')(event.target.value)}
              />
              <FieldError text={errors.outDateTime} />
            </FormField>
            <FormField label={<Required>No. of boxes</Required>} className={SPAN[2]}>
              <Input
                value={values.boxes}
                maxLength={6}
                inputMode="numeric"
                disabled={saving}
                aria-invalid={Boolean(errors.boxes) || undefined}
                onChange={(event) => set('boxes')(event.target.value.replace(/\D/g, ''))}
              />
              <FieldError text={errors.boxes} />
            </FormField>
            <FormField label="Description" className={SPAN[6]}>
              <Input
                value={values.description}
                maxLength={4000}
                disabled={saving}
                title={values.description}
                onChange={(event) => set('description')(event.target.value)}
              />
            </FormField>
            <FormField label="Remark" className={SPAN[12]}>
              <Input
                value={values.remark}
                maxLength={2000}
                disabled={saving}
                onChange={(event) => set('remark')(event.target.value)}
              />
            </FormField>
          </div>
        </SectionCard>
        <SectionCard title="Photos" hint="Shipment condition at gate out">
          <PhotoPicker files={form.files} onChange={form.setFiles} disabled={saving} />
        </SectionCard>
      </DialogBody>
      <DialogFooter>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="default" disabled={saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <PackageMinus />} Stock Out
        </Button>
      </DialogFooter>
    </form>
  )
}

/** entry: a linked warehouse row inside the warehouse; null = closed */
export default function StockOutDialog({ entry, onClose, onDone }) {
  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-4xl">
        {entry && <StockOutForm key={entry.id} entry={entry} onClose={onClose} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  )
}
