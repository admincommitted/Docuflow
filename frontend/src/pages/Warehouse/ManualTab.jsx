import { useState } from 'react'
import { PackagePlus } from 'lucide-react'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import WarehouseForm, { emptyStockIn, useWarehouseForm, validateStockIn } from './WarehouseForm'
import { manualStockIn } from './warehouseApi'
import { Notice, SaveBar, firstError } from './warehouseShared'

// Manual (old Warehouse > Warehouse BE/SB Without): goods that arrive before their BE / SB is known. The entry is
// saved without a shipment and linked to its BE / SB later from Warehouse Items.

export default function ManualTab() {
  const [saving, setSaving] = useState(false)
  const form = useWarehouseForm(emptyStockIn)

  const save = async () => {
    const problems = validateStockIn(form.values)
    if (Object.keys(problems).length) {
      form.setErrors(problems)
      notify.error('Fill the required boxes', { description: firstError(problems) })
      return
    }
    setSaving(true)
    try {
      await manualStockIn(form.values, form.files)
      notify.success('Manual stock in saved', {
        description: 'Link it to its BE / SB from Warehouse Items before Stock Out',
      })
      form.reset()
    } catch (error) {
      notify.error('Stock in not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
      <Notice>
        For goods that came in before their BE / SB is in Ubiq 360. The entry must be linked to its BE / SB later
        (Warehouse Items, Link BE / SB) before it can be stocked out.
      </Notice>
      <WarehouseForm
        mode="manual"
        values={form.values}
        onChange={form.change}
        errors={form.errors}
        files={form.files}
        onFilesChange={form.setFiles}
        disabled={saving}
      />
      <SaveBar
        note="Consignee, agent, transport, boxes and in date-time are required"
        onClear={() => form.reset()}
        onSave={save}
        saving={saving}
        saveIcon={PackagePlus}
        saveLabel="Stock In"
      />
    </div>
  )
}
