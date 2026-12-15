import { useState } from 'react'
import { FileSpreadsheet, LoaderCircle, Upload, X } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FileButton,
  FormField,
  IconButton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { blobErrorMessage, saveBlob } from '@/utils/fileDownload'
import { uploadManifest } from './manifestApi'

const ACCEPT = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function FilePick({ label, hint, file, onFile, disabled }) {
  return (
    <FormField label={label}>
      <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-1.5">
        <FileButton accept={ACCEPT} onFiles={(files) => onFile(files[0] || null)} disabled={disabled}>
          <FileSpreadsheet /> {file ? 'Change' : 'Choose file'}
        </FileButton>
        <span className="tw:min-w-0 tw:flex-1 tw:truncate tw:text-[12px]" title={file?.name || hint}>
          {file ? file.name : <span className="tw:text-muted-foreground">{hint}</span>}
        </span>
        {file && (
          <IconButton icon={X} label="Remove file" size="icon-sm" onClick={() => onFile(null)} disabled={disabled} />
        )}
      </div>
    </FormField>
  )
}

function summaryText(summary) {
  const parts = [`${summary.houses} house(s)`]
  if (summary.inserted) parts.push(`${summary.inserted} new`)
  if (summary.updated) parts.push(`${summary.updated} updated`)
  if (summary.holdsKept) parts.push(`${summary.holdsKept} kept on hold`)
  return `${summary.mawbNo}: ${parts.join(', ')}`
}

/** Old Manifest page: the UPS file + the Data file -> houses saved, ZIP downloaded. */
export default function UploadDialog({ onClose, onUploaded }) {
  const [upsFile, setUpsFile] = useState(null)
  const [dataFile, setDataFile] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!upsFile || !dataFile)
      return notify.warning('Choose both files', { description: 'The UPS file and the Data file' })
    setBusy(true)
    try {
      const { blob, fileName, summary } = await uploadManifest(upsFile, dataFile)
      saveBlob(blob, fileName)
      if (summary) {
        notify.success('Manifest saved', { description: summaryText(summary) })
        if (summary.warnings?.length) notify.warning('Please check', { description: summary.warnings.join(' ') })
      }
      onUploaded(summary)
    } catch (error) {
      notify.error('Manifest not saved', { description: await blobErrorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="tw:sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload manifest</DialogTitle>
          <DialogDescription>
            UPS Excel files (.xlsx): houses are saved and the manifest ZIP downloads
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FilePick
            label="UPS file (Excel 1)"
            hint="HAWB, AWB no, pkgs, weights, dest, value, type"
            file={upsFile}
            onFile={setUpsFile}
            disabled={busy}
          />
          <FilePick
            label="Data file (Excel 2)"
            hint="Shipper / consignee names and addresses, shipment date"
            file={dataFile}
            onFile={setDataFile}
            disabled={busy}
          />
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
            Uploading a MAWB again updates its houses; houses on hold stay on hold.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="default" onClick={submit} disabled={busy || !upsFile || !dataFile}>
            {busy ? <LoaderCircle className="tw:animate-spin" /> : <Upload />} Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
