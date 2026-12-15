import { useState } from 'react'
import { Eraser, LoaderCircle, PackagePlus, Search } from 'lucide-react'
import { Button, DateInput, FormField, Input } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import WarehouseForm, { SUPPLY_MODES, emptyStockIn, useWarehouseForm, validateStockIn } from './WarehouseForm'
import { fetchShipment, stockIn } from './warehouseApi'
import { FactsStrip, Notice, SaveBar, dmyHm, firstError } from './warehouseShared'

// Warehouse BE/SB (old Warehouse > Warehouse BE/SB): find the shipment by BE / SB No + date, then Stock In.

export default function BeSbTab() {
  const [beNo, setBeNo] = useState('')
  const [beDate, setBeDate] = useState('')
  const [searching, setSearching] = useState(false)
  const [shipment, setShipment] = useState(null)
  const [searchedDate, setSearchedDate] = useState('')
  const [saving, setSaving] = useState(false)
  const form = useWarehouseForm(emptyStockIn)

  const search = async (event) => {
    event.preventDefault()
    if (!beNo.trim() || !beDate) {
      notify.warning('Fill the BE / SB No and the BE / SB date')
      return
    }
    setSearching(true)
    try {
      const found = await fetchShipment(beNo.trim(), beDate)
      setShipment(found)
      if (!found) {
        form.reset()
        notify.warning('No shipment found for this BE / SB', { description: `${beNo.trim()} of ${dmyHm(beDate)}` })
        return
      }
      setSearchedDate(beDate)
      form.reset({
        supplyMode: SUPPLY_MODES.includes(found.recordType) ? found.recordType : '',
        consignee: found.consignee,
        agent: found.agent,
        description: found.description,
        boxes: /^\d+$/.test(found.boxes) ? found.boxes : '',
      })
    } catch (error) {
      notify.error('Search failed', { description: errorMessage(error) })
    } finally {
      setSearching(false)
    }
  }

  const clear = () => {
    setBeNo('')
    setBeDate('')
    setShipment(null)
    form.reset()
  }

  const save = async () => {
    const problems = validateStockIn(form.values)
    if (Object.keys(problems).length) {
      form.setErrors(problems)
      notify.error('Fill the required boxes', { description: firstError(problems) })
      return
    }
    setSaving(true)
    try {
      await stockIn(shipment, searchedDate, form.values, form.files)
      notify.success('Stock in saved', { description: `BE / SB ${shipment.beNo} is now in the warehouse` })
      clear()
    } catch (error) {
      notify.error('Stock in not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const inside = shipment?.openEntry
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
      <form
        onSubmit={search}
        className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
      >
        <FormField label="BE / SB No" className="tw:w-40">
          <Input
            leftIcon={Search}
            value={beNo}
            maxLength={100}
            placeholder="BOE / LEO No"
            onChange={(event) => setBeNo(event.target.value)}
          />
        </FormField>
        <FormField label="BE / SB date" className="tw:w-32">
          <DateInput value={beDate} onValueChange={setBeDate} />
        </FormField>
        <div className="tw:flex tw:items-center tw:gap-1.5">
          <Button type="submit" variant="default" disabled={searching}>
            {searching ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
          </Button>
          <Button type="button" onClick={clear} disabled={searching || saving}>
            <Eraser /> Clear
          </Button>
        </div>
      </form>

      {!shipment ? (
        <Notice>Search a BE / SB No and date to stock that shipment in.</Notice>
      ) : (
        <>
          <FactsStrip
            facts={[
              ['Record type', shipment.recordType || 'Unknown port'],
              ['BE / SB', [shipment.beNo, dmyHm(shipment.beDate || searchedDate)].filter(Boolean).join(' · ')],
              ['Shipment Id', String(shipment.emailConfigId)],
              ['MAWB', shipment.mawb],
              ['HAWB', shipment.hawb],
              ['Consignee / shipper', shipment.consignee],
              ['Agent', shipment.agent],
            ]}
          />
          {inside && (
            <Notice tone="warning">
              Already in the warehouse since {dmyHm(inside.inDateTime) || '-'}
              {inside.createdBy ? ` (by ${inside.createdBy})` : ''}. Stock it out from Warehouse Items first.
            </Notice>
          )}
          <WarehouseForm
            mode="besb"
            values={form.values}
            onChange={form.change}
            errors={form.errors}
            files={form.files}
            onFilesChange={form.setFiles}
            shipment={shipment}
            disabled={saving || Boolean(inside)}
          />
          <SaveBar
            note='Stock In also moves the DSR status to "Goods / Shipment at our warehouse" (imports)'
            onClear={clear}
            onSave={save}
            saving={saving}
            disabled={Boolean(inside)}
            saveIcon={PackagePlus}
            saveLabel="Stock In"
          />
        </>
      )}
    </div>
  )
}
