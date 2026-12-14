import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Boxes, ListOrdered, LoaderCircle, Pencil, Plus, Receipt, Save, Search } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconButton,
  Input,
  Label,
  Skeleton,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'

// Masters used by Expense Filling (charges, cargo types) and the Daily Status popup (status steps).
// One table + one add / edit popup per master, described by MASTERS below.

const yesNo = (value, yes = 'Yes') =>
  value ? <Badge variant="success">{yes}</Badge> : <span className="tw:text-muted-foreground">—</span>
const activeBadge = (row) =>
  row.active ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge>

const MASTERS = {
  charges: {
    label: 'Charges Master',
    icon: Receipt,
    hint: 'Charges picked on the Expense Filling page',
    url: '/masters/charges',
    searchIn: ['name', 'subName', 'subHead'],
    empty: { name: '', subName: '', subHead: '', approveByDirector: false, directToBill: false, active: true },
    fields: [
      { name: 'name', label: 'Charge name *', type: 'text', span: 2 },
      { name: 'subName', label: 'Sub charge name', type: 'text' },
      { name: 'subHead', label: 'Sub charge head', type: 'text' },
      { name: 'approveByDirector', label: 'Director approval', type: 'switch', note: 'Lines wait for the director' },
      { name: 'directToBill', label: 'Direct to bill', type: 'switch', note: 'Lines go straight to billing' },
      { name: 'active', label: 'Active', type: 'switch' },
    ],
    columns: [
      { key: 'name', header: 'Charge' },
      { key: 'subName', header: 'Sub name' },
      { key: 'subHead', header: 'Sub head' },
      { key: 'approveByDirector', header: 'Director approval', cell: (row) => yesNo(row.approveByDirector) },
      { key: 'directToBill', header: 'Direct to bill', cell: (row) => yesNo(row.directToBill) },
      { key: 'active', header: 'Status', cell: activeBadge },
    ],
  },
  cargoTypes: {
    label: 'Cargo type',
    icon: Boxes,
    hint: 'Cargo types picked on the Expense Filling page',
    url: '/masters/cargo-types',
    searchIn: ['name'],
    empty: { name: '', active: true },
    fields: [
      { name: 'name', label: 'Cargo type *', type: 'text', span: 2 },
      { name: 'active', label: 'Active', type: 'switch' },
    ],
    columns: [
      { key: 'name', header: 'Cargo type' },
      { key: 'updatedBy', header: 'Last changed by' },
      { key: 'active', header: 'Status', cell: activeBadge },
    ],
  },
  statusSteps: {
    label: 'Status Master',
    icon: ListOrdered,
    hint: 'The steps of the Daily Status (DSR) popup, in order',
    url: '/masters/status-steps',
    byRecordType: true,
    searchIn: ['description', 'section'],
    empty: { step: '', description: '', sectionStep: '', section: '', active: true },
    fields: [
      { name: 'step', label: 'Step no *', type: 'number' },
      { name: 'sectionStep', label: 'Section no', type: 'number' },
      { name: 'description', label: 'Status text * (no commas)', type: 'text', span: 2 },
      { name: 'section', label: 'Section name', type: 'text', span: 2 },
      { name: 'active', label: 'Active', type: 'switch' },
    ],
    columns: [
      { key: 'step', header: 'Step', align: 'right' },
      { key: 'description', header: 'Status text' },
      { key: 'sectionStep', header: 'Section', align: 'right' },
      { key: 'section', header: 'Section name' },
      { key: 'active', header: 'Status', cell: activeBadge },
    ],
  },
}

function MasterForm({ master, editing, recordType, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({ ...master.empty, ...(editing || {}) }))
  const [saving, setSaving] = useState(false)
  const set = (name) => (value) =>
    setForm((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const body = { ...form, ...(master.byRecordType && { recordType }) }
      if (editing) await axiosInstance.put(`${master.url}/${editing.id}`, body)
      else await axiosInstance.post(master.url, body)
      notify.success(editing ? 'Saved' : 'Added', { description: form.name || form.description })
      onSaved()
      onClose()
    } catch (error) {
      notify.error('Not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="tw:contents">
      <DialogBody>
        <div className="tw:grid tw:grid-cols-2 tw:gap-2">
          {master.fields.map((field) => (
            <div key={field.name} className={cn('tw:flex tw:flex-col tw:gap-1', field.span === 2 && 'tw:col-span-2')}>
              <Label className="tw:text-[11px] tw:font-medium tw:text-muted-foreground">{field.label}</Label>
              {field.type === 'switch' ? (
                <label className="tw:flex tw:h-7 tw:items-center tw:gap-2 tw:text-[12px]">
                  <Switch checked={Boolean(form[field.name])} onCheckedChange={set(field.name)} />
                  {field.note && <span className="tw:text-muted-foreground">{field.note}</span>}
                </label>
              ) : (
                <Input
                  type={field.type}
                  value={form[field.name] ?? ''}
                  onChange={set(field.name)}
                  maxLength={field.type === 'text' ? 500 : undefined}
                />
              )}
            </div>
          ))}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="default" disabled={saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />} {editing ? 'Save' : 'Add'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function MasterTable({ masterKey }) {
  const master = MASTERS[masterKey]
  const [recordType, setRecordType] = useState('Import')
  const [rows, setRows] = useState(null)
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState(null) // { editing } | null

  const load = useCallback(async () => {
    try {
      const { data } = await axiosInstance.get(master.url, { params: master.byRecordType ? { recordType } : undefined })
      setRows(data.data)
    } catch (error) {
      notify.error(`${master.label} not loaded`, { description: errorMessage(error) })
      setRows([])
    }
  }, [master, recordType])

  useEffect(() => {
    setRows(null)
    load()
  }, [load])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle || !rows) return rows || []
    return rows.filter((row) =>
      master.searchIn.some((key) =>
        String(row[key] ?? '')
          .toLowerCase()
          .includes(needle),
      ),
    )
  }, [rows, query, master])

  const columns = [
    { key: 'sn', header: 'SN.', align: 'right', cell: (row, index) => index + 1 },
    ...master.columns,
    {
      key: 'edit',
      header: '',
      cell: (row) => (
        <IconButton
          icon={Pencil}
          label="Edit"
          size="icon-sm"
          className="tw:text-primary"
          onClick={() => setDialog({ editing: row })}
        />
      ),
    },
  ]

  return (
    <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <div className="tw:w-56 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder={`Search ${master.label.toLowerCase()}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {master.byRecordType && (
          <Tabs value={recordType} onValueChange={setRecordType}>
            <TabsList>
              <TabsTrigger value="Import">Import</TabsTrigger>
              <TabsTrigger value="Export">Export</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <Badge variant="info">{rows ? `${shown.length} of ${rows.length}` : '...'}</Badge>
        <Button variant="default" className="tw:ml-auto" onClick={() => setDialog({ editing: null })}>
          <Plus /> Add
        </Button>
      </div>
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-auto">
        {!rows ? (
          <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="tw:h-6" />
            ))}
          </div>
        ) : (
          <DataTable columns={columns} rows={shown} emptyText="Nothing here yet" className="tw:whitespace-nowrap" />
        )}
      </div>
      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        {dialog && (
          <DialogContent className="tw:sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {dialog.editing ? 'Edit' : 'Add'} {master.label.replace(/s$/, '').toLowerCase()}
              </DialogTitle>
              <DialogDescription>{master.hint}</DialogDescription>
            </DialogHeader>
            <MasterForm
              master={master}
              editing={dialog.editing}
              recordType={recordType}
              onClose={() => setDialog(null)}
              onSaved={load}
            />
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

// the URL part of each master (sidebar: Masters > Cargo type / Charges Master / Status Master, as in the old menu)
export const MASTER_SLUGS = { 'cargo-type': 'cargoTypes', charges: 'charges', status: 'statusSteps' }

/** /masters/:kind - one master per page, opened from the Masters sub-menu. */
export default function Masters() {
  const { kind } = useParams()
  const masterKey = MASTER_SLUGS[kind]
  if (!masterKey) return <Navigate to="/masters/cargo-type" replace />
  const { label, icon, hint } = MASTERS[masterKey]
  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip icon={icon} title={label} info={`Masters · ${hint}`} />
      <MasterTable key={masterKey} masterKey={masterKey} />
    </div>
  )
}
