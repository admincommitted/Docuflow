import { useMemo, useState } from 'react'
import { Eraser, LoaderCircle, Network, Pencil, Plus, Save } from 'lucide-react'
import { Button, FormField, IconButton, Input, SearchSelect } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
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

// Department (old /Department/DepartmentMaster + DepartmentReport): name + branch, the form sits above the table.

const URL = '/masters/departments'
const sameBranch = (left, right) => (left || '').trim().toUpperCase() === (right || '').trim().toUpperCase()

function DepartmentForm({ editing, rows, branches, onDone }) {
  const [form, setForm] = useState(() =>
    editing ? { name: editing.name, branchName: editing.branchName || '' } : { name: '', branchName: '' },
  )
  const [saving, setSaving] = useState(false)
  const twin = useDuplicateHint(rows, form.name, {
    exceptId: editing?.id,
    label: 'department',
    field: 'name in this branch',
    sameAs: (row) => sameBranch(row.branchName, form.branchName),
  })

  const save = async (event) => {
    event.preventDefault()
    if (!form.name.trim()) return notify.warning('Type the department name')
    if (!form.branchName) return notify.warning('Pick the branch')
    setSaving(true)
    try {
      if (editing) await axiosInstance.put(`${URL}/${editing.id}`, form)
      else await axiosInstance.post(URL, form)
      notify.success(editing ? 'Department saved' : 'Department added', { description: form.name })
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
      <FormField label="Department name *" className="tw:w-64 tw:max-w-full">
        <Input
          value={form.name}
          onChange={(event) => setForm((current) => ({ ...current, name: event.target.value.toUpperCase() }))}
          maxLength={100}
          autoFocus={Boolean(editing)}
        />
      </FormField>
      <FormField label="Branch *" className="tw:w-56 tw:max-w-full">
        <SearchSelect
          options={branches}
          value={form.branchName}
          onValueChange={(value) => setForm((current) => ({ ...current, branchName: value || '' }))}
          placeholder="Pick branch"
        />
      </FormField>
      <Button type="submit" variant="default" disabled={saving}>
        {saving ? <LoaderCircle className="tw:animate-spin" /> : editing ? <Save /> : <Plus />}
        {editing ? 'Update' : 'Add'}
      </Button>
      <Button type="button" variant="outline" onClick={() => onDone(false)}>
        <Eraser /> Clear
      </Button>
      {editing && <span className="tw:text-[12px] tw:text-muted-foreground">Editing {editing.name}</span>}
      <DuplicateNote text={twin} className="tw:basis-full" />
    </form>
  )
}

// the branch list comes from the Branch master; a user without it still gets the names used by departments
function useBranchOptions(rows) {
  const pages = useAuthStore((state) => state.pages)
  const canReadBranches = pages.includes(PAGES.masterBranch) || pages.includes(PAGES.masterBranchReport)
  const [branchRows] = useMasterList(canReadBranches ? '/masters/branches' : null, 'Branches')
  return useMemo(() => {
    const names = branchRows
      ? branchRows.filter((branch) => branch.active).map((branch) => branch.name)
      : (rows || []).map((row) => row.branchName)
    return [...new Set(names.filter(Boolean))].sort().map((name) => ({ value: name, label: name }))
  }, [branchRows, rows])
}

function DepartmentMasterTab() {
  const [rows, reload] = useMasterList(URL, 'Departments')
  const branches = useBranchOptions(rows)
  const [editing, setEditing] = useState(null)
  const [formKey, setFormKey] = useState(0)
  const done = (saved) => {
    setEditing(null)
    setFormKey((key) => key + 1)
    if (saved) reload()
  }

  const columns = [
    { key: 'name', header: 'Department' },
    { key: 'branchName', header: 'Branch' },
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
          <ActiveToggle row={row} url={URL} label="Department" onChanged={reload} />
        </div>
      ),
    },
  ]

  return (
    <>
      <DepartmentForm key={formKey} editing={editing} rows={rows} branches={branches} onDone={done} />
      <MasterTable
        rows={rows}
        columns={columns}
        searchKeys={['name', 'branchName']}
        placeholder="Search department"
        bulkActive={{ url: URL, label: 'departments', onChanged: reload }}
      />
    </>
  )
}

function DepartmentReportTab() {
  const [rows] = useMasterList(URL, 'Departments')
  const columns = [
    { key: 'name', header: 'Department' },
    { key: 'branchName', header: 'Branch' },
    ...AUDIT_COLUMNS,
    STATUS_COLUMN,
  ]
  return (
    <MasterTable
      rows={rows}
      columns={columns}
      searchKeys={['name', 'branchName', 'createdBy', 'updatedBy']}
      placeholder="Search department"
      fileName="department-report"
    />
  )
}

export default function DepartmentMaster() {
  return (
    <MasterShell
      icon={Network}
      title="Department"
      info="Masters · Departments of each branch"
      tabs={[
        {
          value: 'master',
          label: 'Department Master',
          page: PAGES.masterDepartment,
          render: () => <DepartmentMasterTab />,
        },
        {
          value: 'report',
          label: 'Department Report',
          page: PAGES.masterDepartmentReport,
          render: () => <DepartmentReportTab />,
        },
      ]}
    />
  )
}
