import { useState } from 'react'
import { Link2, LoaderCircle, Search } from 'lucide-react'
import {
  Button,
  DateInput,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchShipment, linkItem } from './warehouseApi'
import { FactsStrip, Notice, dmyHm } from './warehouseShared'

// Link a manual entry to its real BE / SB (old "Shipment Update" part of Warehouse_Manual_Update). The server looks
// the shipment up again by BE / SB No + date; the client only shows what it found.

function LinkForm({ entry, onClose, onLinked }) {
  const [beNo, setBeNo] = useState('')
  const [beDate, setBeDate] = useState('')
  const [searching, setSearching] = useState(false)
  const [found, setFound] = useState(null)
  const [saving, setSaving] = useState(false)

  const search = async (event) => {
    event.preventDefault()
    if (!beNo.trim() || !beDate) {
      notify.warning('Fill the BE / SB No and the BE / SB date')
      return
    }
    setSearching(true)
    try {
      const shipment = await fetchShipment(beNo.trim(), beDate)
      setFound(shipment ? { shipment, beNo: beNo.trim(), beDate } : null)
      if (!shipment) notify.warning('No shipment found for this BE / SB')
    } catch (error) {
      notify.error('Search failed', { description: errorMessage(error) })
    } finally {
      setSearching(false)
    }
  }

  const confirm = async () => {
    setSaving(true)
    try {
      await linkItem(entry.id, found.beNo, found.beDate)
      notify.success('Entry linked', { description: `Now BE / SB ${found.shipment.beNo}; it can be stocked out` })
      onLinked()
      onClose()
    } catch (error) {
      notify.error('Not linked', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const shipment = found?.shipment
  const busy = shipment?.openEntry
  return (
    <>
      <DialogHeader>
        <DialogTitle>Link to BE / SB</DialogTitle>
        <DialogDescription>
          Manual entry #{entry.id} · in since {dmyHm(entry.inDateTime) || '-'}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FactsStrip
          className="tw:lg:grid-cols-4"
          facts={[
            ['Consignee / shipper (typed)', entry.consignee],
            ['Agent (typed)', entry.agent],
            ['No. of boxes', entry.boxes],
            ['Vehicle', entry.vehicleNo],
          ]}
        />
        <form onSubmit={search} className="tw:flex tw:flex-wrap tw:items-end tw:gap-2">
          <FormField label="BE / SB No" className="tw:w-40">
            <Input value={beNo} maxLength={100} onChange={(event) => setBeNo(event.target.value)} />
          </FormField>
          <FormField label="BE / SB date" className="tw:w-32">
            <DateInput value={beDate} onValueChange={setBeDate} />
          </FormField>
          <Button type="submit" variant="default" disabled={searching || saving}>
            {searching ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
          </Button>
        </form>
        {shipment ? (
          <>
            <FactsStrip
              className="tw:lg:grid-cols-4"
              facts={[
                ['Record type', shipment.recordType || 'Unknown port'],
                ['BE / SB', [shipment.beNo, dmyHm(shipment.beDate || found.beDate)].filter(Boolean).join(' · ')],
                ['Shipment Id', String(shipment.emailConfigId)],
                ['MAWB', shipment.mawb],
                ['HAWB', shipment.hawb],
                ['Consignee / shipper', shipment.consignee],
                ['Agent', shipment.agent],
              ]}
            />
            {busy ? (
              <Notice tone="warning">
                This shipment is already in the warehouse since {dmyHm(busy.inDateTime) || '-'}. It cannot be linked to
                a second entry.
              </Notice>
            ) : (
              <Notice>
                Linking puts this shipment's consignee, agent and BE / SB on the entry and moves its photos along.
              </Notice>
            )}
          </>
        ) : (
          <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">Search the real BE / SB of these goods.</p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="default" onClick={confirm} disabled={!shipment || Boolean(busy) || saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Link2 />} Link
        </Button>
      </DialogFooter>
    </>
  )
}

/** entry: a not-linked manual warehouse row; null = closed */
export default function LinkDialog({ entry, onClose, onLinked }) {
  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-2xl">
        {entry && <LinkForm key={entry.id} entry={entry} onClose={onClose} onLinked={onLinked} />}
      </DialogContent>
    </Dialog>
  )
}
