import { useState } from 'react'
import { Building2, Eraser, LoaderCircle, Pencil, Plus, Save } from 'lucide-react'
import { Button, FormField, IconButton, Input } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { PAGES } from '@/routes/pages'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import {
  ActiveToggle,
  AUDIT_COLUMNS,
  AUDIT_COMPACT_COLUMNS,
  DuplicateNote,
  MasterShell,
  MasterTable,
  STATUS_COLUMN,
  useDuplicateHint,
  useMasterList,
} from './shared'

// Branch (old /Branch/BranchMaster + BranchReport): two fields, so the form sits above the table (no popup).

const URL = '/masters/branches'
const EMPTY = { name: '', code: '' }

function BranchForm({ editing, rows, onDone }) {
  const [form, setForm] = useState(() => (editing ? { name: editing.name, code: editing.code || '' } : EMPTY))
  const [saving, setSaving] = useState(false)
  const nameTwin = useDuplicateHint(rows, form.name, { exceptId: editing?.id, label: 'branch' })
  const codeTwin = useDuplicateHint(rows, form.code, {
    key: 'code',
    exceptId: editing?.id,
    label: 'branch',
    field: 'code',
  })
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value.toUpperCase() }))

  const save = async (event) => {
    event.preventDefault()
    if (!form.name.trim()) return notify.warning('Type the branch name')
    setSaving(true)
    try {
      if (editing) await axiosInstance.put(`${URL}/${editing.id}`, form)
      else await axiosInstance.post(URL, form)
      notify.success(editing ? 'Branch saved' : 'Branch added', { description: form.name })
      onDone(true)
    } catch (error) {
      notify.error('Not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={save}
      className="tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-2"
    >
      <FormField label="Branch name *" className="tw:w-64 tw:max-w-full">
        <Input value={form.name} onChange={set('name')} maxLength={100} autoFocus={Boolean(editing)} />
      </FormField>
      <FormField label="Branch code" className="tw:w-36">
        <Input value={form.code} onChange={set('code')} maxLength={50} />
      </FormField>
      <Button type="submit" variant="default" disabled={saving}>
        {saving ? <LoaderCircle className="tw:animate-spin" /> : editing ? <Save /> : <Plus />}
        {editing ? 'Update' : 'Add'}
      </Button>
      <Button type="button" variant="outline" onClick={() => onDone(false)}>
        <Eraser /> Clear
      </Button>
      {editing && <span className="tw:text-[12px] tw:text-muted-foreground">Editing {editing.name}</span>}
      <DuplicateNote text={nameTwin || codeTwin} className="tw:basis-full" />
    </form>
  )
}

function BranchMasterTab() {
  const [rows, reload] = useMasterList(URL, 'Branches')
  const [editing, setEditing] = useState(null)
  const [formKey, setFormKey] = useState(0)
  const done = (saved) => {
    setEditing(null)
    setFormKey((key) => key + 1)
    if (saved) reload()
  }

  const columns = [
    { key: 'name', header: 'Branch name' },
    { key: 'code', header: 'Code' },
    ...AUDIT_COMPACT_COLUMNS,
    STATUS_COLUMN,
    {
      key: 'actions',
      header: 'Action',
      export: false,
      cell: (row) => (
        <div className="tw:flex tw:items-center tw:gap-0.5">
          <IconButton
            icon={Pencil}
            label="Edit"
            size="icon-sm"
            className="tw:text-primary"
            onClick={() => {
              setEditing(row)
              setFormKey((key) => key + 1)
            }}
          />
          <ActiveToggle row={row} url={URL} label="Branch" onChanged={reload} />
        </div>
      ),
    },
  ]

  return (
    <>
      <BranchForm key={formKey} editing={editing} rows={rows} onDone={done} />
      <MasterTable
        rows={rows}
        columns={columns}
        searchKeys={['name', 'code']}
        placeholder="Search branch"
        bulkActive={{ url: URL, label: 'branches', onChanged: reload }}
      />
    </>
  )
}

function BranchReportTab() {
  const [rows, reload] = useMasterList(URL, 'Branches')
  const columns = [
    { key: 'name', header: 'Branch name' },
    { key: 'code', header: 'Code' },
    ...AUDIT_COLUMNS,
    STATUS_COLUMN,
  ]
  return (
    <MasterTable
      rows={rows}
      columns={columns}
      searchKeys={['name', 'code', 'createdBy', 'updatedBy']}
      placeholder="Search branch"
      fileName="branch-report"
      tools={
        <Button variant="outline" onClick={reload}>
          Refresh
        </Button>
      }
    />
  )
}

export default function BranchMaster() {
  return (
    <MasterShell
      icon={Building2}
      title="Branch"
      info="Masters · Branches used by departments and users"
      tabs={[
        { value: 'master', label: 'Branch Master', page: PAGES.masterBranch, render: () => <BranchMasterTab /> },
        { value: 'report', label: 'Branch Report', page: PAGES.masterBranchReport, render: () => <BranchReportTab /> },
      ]}
    />
  )
}
