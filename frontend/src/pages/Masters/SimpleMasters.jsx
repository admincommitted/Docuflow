import { useCallback, useEffect, useState } from 'react'
import { Boxes, ListOrdered, LoaderCircle, Pencil, Plus, Receipt, Save } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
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
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { AUDIT_COMPACT_COLUMNS, DuplicateNote, duplicateText, MasterTable, sameText } from './shared'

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
    ],
    // the server refuses the same name + sub name + sub head
    twins: (form) => [
      {
        under: 'name',
        value: form.name,
        label: 'charge',
        field: 'name, sub name and sub head',
        sameAs: (row) => sameText(row.subName, form.subName) && sameText(row.subHead, form.subHead),
      },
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
    columns: [{ key: 'name', header: 'Cargo type' }],
    twins: (form) => [{ under: 'name', value: form.name, label: 'cargo type' }],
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
    ],
    // the list holds one record type (Import / Export), the same scope the server checks
    twins: (form) => [
      { under: 'step', key: 'step', value: form.step, label: 'status step', field: 'step no' },
      { under: 'description', key: 'description', value: form.description, label: 'status', field: 'text' },
    ],
  },
}

function MasterForm({ master, rows, editing, recordType, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({ ...master.empty, ...(editing || {}) }))
  const [saving, setSaving] = useState(false)
  const notes = Object.fromEntries(
    master
      .twins(form)
      .map(({ under, value, ...options }) => [
        under,
        duplicateText(rows, value, { ...options, exceptId: editing?.id }),
      ]),
  )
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
              <DuplicateNote text={notes[field.name]} />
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

function SimpleMasterTable({ masterKey }) {
  const master = MASTERS[masterKey]
  const [recordType, setRecordType] = useState('Import')
  const [rows, setRows] = useState(null)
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

  const columns = [
    ...master.columns,
    ...AUDIT_COMPACT_COLUMNS,
    { key: 'active', header: 'Status', cell: activeBadge },
    {
      key: 'edit',
      header: 'Action',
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
    <>
      <MasterTable
        rows={rows}
        columns={columns}
        searchKeys={master.searchIn}
        placeholder={`Search ${master.label.toLowerCase()}`}
        tools={
          <>
            {master.byRecordType && (
              <Tabs value={recordType} onValueChange={setRecordType}>
                <TabsList>
                  <TabsTrigger value="Import">Import</TabsTrigger>
                  <TabsTrigger value="Export">Export</TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            <Button variant="default" onClick={() => setDialog({ editing: null })}>
              <Plus /> Add
            </Button>
          </>
        }
      />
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
              rows={rows}
              editing={dialog.editing}
              recordType={recordType}
              onClose={() => setDialog(null)}
              onSaved={load}
            />
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}

/** Cargo type / Charges Master / Status Master: one table with an add / edit popup. */
export default function SimpleMasterPage({ masterKey }) {
  const { label, icon, hint } = MASTERS[masterKey]
  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip icon={icon} title={label} info={`Masters · ${hint}`} />
      <SimpleMasterTable key={masterKey} masterKey={masterKey} />
    </div>
  )
}
