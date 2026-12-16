import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Eraser,
  KeyRound,
  ListChecks,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  IconButton,
  Input,
  PasswordInput,
  SearchSelect,
  SelectBox,
  Skeleton,
} from '@/components/ui'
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

// User (old /User/UserMaster, UserReport, UserPermission): add / edit in a popup, menu rights in a popup.

const URL = '/masters/users'
const DESIGNATIONS = [
  'DIRECTOR',
  'ADMIN',
  'HR',
  'IMPORT',
  'EXPORT',
  'ACCOUNT',
  'BILLING',
  'WAREHOUSE',
  'COURIER',
  'COURIER DISPATCH',
  'OPERATION',
]
const FULL_ACCESS = ['ADMIN', 'DIRECTOR']
const MOBILE = /^[6-9]\d{9}$/
const EMAIL = /^[\w.+-]+@([\w-]+\.)+[a-zA-Z]{2,}$/
const SEARCH_KEYS = ['name', 'email', 'mobile', 'designation', 'branch', 'department']
const toOptions = (names) => names.map((name) => ({ value: name, label: name }))

function useUserOptions(enabled) {
  const [options, setOptions] = useState({ branches: [], departments: [], users: [] })
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const load = async () => {
      try {
        const { data } = await axiosInstance.get(`${URL}/options`)
        if (alive) setOptions(data.data)
      } catch (error) {
        notify.error('Lists not loaded', { description: errorMessage(error) })
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [enabled])
  return options
}

const formOf = (user) => ({
  name: user?.name || '',
  email: user?.email || '',
  password: '',
  confirmPassword: '',
  smtpPass: '',
  mobile: user?.mobile || '',
  branch: user?.branch || '',
  department: user?.department || '',
  designation: user?.designation?.trim().toUpperCase() || '',
  roles: user ? user.roles.filter((role) => DESIGNATIONS.includes(role)) : [],
  reportPerson1: user?.reportPerson1 || '',
  reportPerson2: user?.reportPerson2 || '',
})

function problemOf(form, editing) {
  if (!form.name.trim()) return 'Type the user name'
  if (!form.email.trim()) return 'Type the e-mail'
  if (!EMAIL.test(form.email.trim())) return 'The e-mail is not valid'
  if (!editing && !form.password) return 'Type the password'
  if (form.password !== form.confirmPassword) return 'Re-password must be the same as the password'
  if (!form.designation) return 'Pick the designation'
  if (!form.branch) return 'Pick the branch'
  if (!MOBILE.test(form.mobile.trim())) return 'Contact no must be 10 digits starting with 6-9'
  return null
}

function UserForm({ editing, users, options, onClose, onSaved }) {
  const [form, setForm] = useState(() => formOf(editing))
  const [saving, setSaving] = useState(false)
  const emailTwin = useDuplicateHint(users, form.email, {
    key: 'email',
    exceptId: editing?.id,
    label: 'user',
    field: 'e-mail',
  })
  const nameTwin = useDuplicateHint(users, form.name, { exceptId: editing?.id, label: 'user' })
  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }))
  const setText = (name, transform) => (event) =>
    set(name, transform ? transform(event.target.value) : event.target.value)

  const departments = useMemo(
    () =>
      toOptions([
        ...new Set(
          options.departments.filter((row) => !form.branch || row.branchName === form.branch).map((row) => row.name),
        ),
      ]),
    [options.departments, form.branch],
  )
  const people = useMemo(
    () => toOptions(options.users.filter((name) => name !== editing?.name)),
    [options.users, editing],
  )
  const branches = useMemo(() => {
    const names = [...options.branches]
    if (form.branch && !names.includes(form.branch)) names.push(form.branch)
    return toOptions(names)
  }, [options.branches, form.branch])

  const pickDesignation = (designation) =>
    setForm((current) => ({
      ...current,
      designation,
      roles: !editing && !current.roles.length && designation ? [designation] : current.roles,
    }))
  const toggleRole = (role, checked) =>
    setForm((current) => ({
      ...current,
      roles: checked ? [...current.roles, role] : current.roles.filter((item) => item !== role),
    }))

  const save = async (event) => {
    event.preventDefault()
    const problem = problemOf(form, editing)
    if (problem) return notify.warning(problem)
    setSaving(true)
    try {
      const body = { ...form, roles: DESIGNATIONS.filter((role) => form.roles.includes(role)) }
      if (editing) await axiosInstance.put(`${URL}/${editing.id}`, body)
      else await axiosInstance.post(URL, body)
      notify.success(editing ? 'User saved' : 'User added', { description: form.name.toUpperCase() })
      onSaved()
    } catch (error) {
      notify.error('Not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const keepHint = editing ? 'blank = keep' : ''
  return (
    <form onSubmit={save} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogBody>
        <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
          <FormField label="User name *" className="tw:sm:col-span-2">
            <Input value={form.name} onChange={setText('name', (value) => value.toUpperCase())} maxLength={200} />
            <DuplicateNote text={nameTwin} />
          </FormField>
          <FormField label="E-mail *" className="tw:sm:col-span-2">
            <Input type="email" value={form.email} onChange={setText('email')} maxLength={200} />
            <DuplicateNote text={emailTwin} />
          </FormField>
          <FormField label={`Password ${editing ? `(${keepHint})` : '*'}`}>
            <PasswordInput
              value={form.password}
              onChange={setText('password')}
              maxLength={200}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label={`Re-password ${editing ? '' : '*'}`}>
            <PasswordInput
              value={form.confirmPassword}
              onChange={setText('confirmPassword')}
              maxLength={200}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label={`SMTP password${editing ? ` (${editing.hasSmtp ? 'saved, ' : ''}${keepHint})` : ''}`}>
            <PasswordInput value={form.smtpPass} onChange={setText('smtpPass')} maxLength={200} autoComplete="off" />
          </FormField>
          <FormField label="Contact no *">
            <Input
              value={form.mobile}
              onChange={setText('mobile', (value) => value.replace(/\D/g, '').slice(0, 10))}
              inputMode="numeric"
              maxLength={10}
            />
          </FormField>
          <FormField label="Designation *">
            <SelectBox
              options={DESIGNATIONS}
              value={form.designation}
              onValueChange={pickDesignation}
              placeholder="Pick designation"
            />
          </FormField>
          <FormField label="Branch *">
            <SearchSelect
              options={branches}
              value={form.branch}
              onValueChange={(value) => setForm((current) => ({ ...current, branch: value || '', department: '' }))}
              placeholder="Pick branch"
            />
          </FormField>
          <FormField label="Department">
            <SearchSelect
              options={departments}
              value={form.department}
              onValueChange={(value) => set('department', value || '')}
              placeholder={form.branch ? 'Pick department' : 'Pick branch first'}
            />
          </FormField>
          <FormField label="Report person 1">
            <SearchSelect
              options={people}
              value={form.reportPerson1}
              onValueChange={(value) => set('reportPerson1', value || '')}
              placeholder="Pick user"
            />
          </FormField>
          <FormField label="Report person 2">
            <SearchSelect
              options={people}
              value={form.reportPerson2}
              onValueChange={(value) => set('reportPerson2', value || '')}
              placeholder="Pick user"
            />
          </FormField>
        </div>
        <div className="tw:flex tw:flex-col tw:gap-1.5 tw:rounded-md tw:border tw:border-border tw:p-2">
          <p className="tw:m-0 tw:text-[11px] tw:font-medium tw:text-muted-foreground">
            Authorized sub-departments (empty = designation)
          </p>
          <div className="tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1.5 tw:sm:grid-cols-3 tw:lg:grid-cols-6">
            {DESIGNATIONS.map((role) => (
              <label key={role} className="tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px]">
                <Checkbox
                  checked={form.roles.includes(role)}
                  onCheckedChange={(checked) => toggleRole(role, checked === true)}
                />
                {role}
              </label>
            ))}
          </div>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {!editing && (
          <Button variant="outline" onClick={() => setForm(formOf(null))}>
            <Eraser /> Clear
          </Button>
        )}
        <Button type="submit" variant="default" disabled={saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : editing ? <Save /> : <Plus />}
          {editing ? 'Save user' : 'Add user'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function UserDialog({ open, editing, users, options, onClose, onSaved }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="tw:sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit user · ${editing.name}` : 'Add user'}</DialogTitle>
          <DialogDescription>
            {editing ? 'Leave the passwords blank to keep them' : 'A new login for Docuflow'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <UserForm
            key={editing?.id ?? 'new'}
            editing={editing}
            users={users}
            options={options}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PermissionGroup({ group, picked, onToggle, onToggleGroup }) {
  const allCount = group.allItems.length
  const allPicked = group.allItems.filter((item) => picked.has(item.value)).length
  const state = allPicked === 0 ? false : allPicked === allCount ? true : 'indeterminate'
  return (
    <div className="tw:flex tw:flex-col tw:gap-1 tw:rounded-md tw:border tw:border-border tw:p-2">
      <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px] tw:font-semibold">
        <Checkbox
          checked={state}
          className="tw:data-[state=indeterminate]:border-primary tw:data-[state=indeterminate]:bg-primary/45 tw:data-[state=indeterminate]:text-primary-foreground"
          onCheckedChange={() => onToggleGroup(group, state !== true)}
        />
        <span className="tw:truncate">{group.menu}</span>
        <span className="tw:ml-auto tw:text-[11px] tw:font-normal tw:text-muted-foreground">
          {allPicked}/{allCount}
        </span>
      </label>
      <div className="tw:flex tw:flex-col tw:gap-1 tw:border-t tw:border-border tw:pt-1 tw:pl-1">
        {group.items.map((item) => (
          <label key={item.value} className="tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px]">
            <Checkbox
              checked={picked.has(item.value)}
              onCheckedChange={(checked) => onToggle(item.value, checked === true)}
            />
            <span className="tw:truncate">{item.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

function PermissionForm({ user, onClose }) {
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState(() => new Set())
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const { data: answer } = await axiosInstance.get(`${URL}/${user.id}/permissions`)
        if (!alive) return
        setData(answer.data)
        setPicked(new Set(answer.data.selected))
      } catch (error) {
        notify.error('Permissions not loaded', { description: errorMessage(error) })
        onClose()
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [user.id, onClose])

  const groups = useMemo(() => {
    if (!data) return []
    const needle = query.trim().toLowerCase()
    return data.groups
      .map((group) => ({
        ...group,
        allItems: group.items,
        items:
          !needle || group.menu.toLowerCase().includes(needle)
            ? group.items
            : group.items.filter((item) => item.label.toLowerCase().includes(needle)),
      }))
      .filter((group) => group.items.length)
  }, [data, query])
  const total = data ? data.groups.reduce((sum, group) => sum + group.items.length, 0) : 0

  const toggle = (value, checked) =>
    setPicked((current) => {
      const next = new Set(current)
      if (checked) next.add(value)
      else next.delete(value)
      return next
    })
  const toggleGroup = (group, checked) =>
    setPicked((current) => {
      const next = new Set(current)
      for (const item of group.allItems) {
        if (checked) next.add(item.value)
        else next.delete(item.value)
      }
      return next
    })
  const selectAll = () => setPicked(new Set(data.groups.flatMap((group) => group.items.map((item) => item.value))))

  const save = async () => {
    setSaving(true)
    try {
      await axiosInstance.put(`${URL}/${user.id}/permissions`, { values: [...picked] })
      notify.success('Permissions saved', { description: `${user.name} · ${picked.size} item(s)` })
      onClose()
    } catch (error) {
      notify.error('Permissions not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogBody>
        {!data ? (
          <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="tw:h-24" />
            ))}
          </div>
        ) : (
          <>
            {data.user.fullAccess && (
              <div className="tw:flex tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-primary/25 tw:bg-primary/10 tw:px-2 tw:py-1.5 tw:text-[12px]">
                <ShieldCheck className="tw:size-4 tw:shrink-0 tw:text-primary" />
                Admin / Director open every page: the ticks below matter only if the role changes.
              </div>
            )}
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
              <div className="tw:w-60 tw:max-w-full">
                <Input
                  leftIcon={Search}
                  placeholder="Search permission"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <Badge variant="info">
                {picked.size} of {total} selected
              </Badge>
              <div className="tw:ml-auto tw:flex tw:gap-1.5">
                <Button variant="outline" onClick={selectAll}>
                  <ListChecks /> Select all
                </Button>
                <Button variant="outline" onClick={() => setPicked(new Set())}>
                  <Eraser /> Clear all
                </Button>
              </div>
            </div>
            {groups.length ? (
              <div className="tw:grid tw:grid-cols-1 tw:items-start tw:gap-2 tw:sm:grid-cols-2 tw:lg:grid-cols-3 tw:xl:grid-cols-4">
                {groups.map((group) => (
                  <PermissionGroup
                    key={group.menu}
                    group={group}
                    picked={picked}
                    onToggle={toggle}
                    onToggleGroup={toggleGroup}
                  />
                ))}
              </div>
            ) : (
              <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">No permission matches the search</p>
            )}
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="default" disabled={!data || saving} onClick={save}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />} Save permissions
        </Button>
      </DialogFooter>
    </>
  )
}

function PermissionDialog({ user, onClose }) {
  return (
    <Dialog open={Boolean(user)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="tw:sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Permissions · {user?.name}</DialogTitle>
          <DialogDescription>
            {user ? `${user.email} · ${user.roles.join(', ') || user.designation}` : ''}
          </DialogDescription>
        </DialogHeader>
        {user && <PermissionForm key={user.id} user={user} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

const rolesCell = (row) => (
  <div className="tw:flex tw:flex-wrap tw:gap-0.5">
    {row.roles.map((role) => (
      <Badge key={role} variant={FULL_ACCESS.includes(role) ? 'info' : 'neutral'} className="tw:px-1 tw:text-[10px]">
        {role}
      </Badge>
    ))}
  </div>
)

function UsersTab({ permissionOnly = false }) {
  const pages = useAuthStore((state) => state.pages)
  const myId = useAuthStore((state) => state.user?.id)
  const canPermit = pages.includes(PAGES.masterUserPermission)
  const [rows, reload] = useMasterList(URL, 'Users')
  const options = useUserOptions(!permissionOnly)
  const [dialog, setDialog] = useState(null)
  const [permitting, setPermitting] = useState(null)
  const closePermissions = useCallback(() => setPermitting(null), [])

  const columns = [
    { key: 'name', header: 'User name' },
    { key: 'email', header: 'E-mail' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'designation', header: 'Designation' },
    { key: 'roles', header: 'Roles', cell: rolesCell, exportValue: (row) => row.roles.join(', ') },
    { key: 'branch', header: 'Branch' },
    { key: 'department', header: 'Department' },
    ...AUDIT_COMPACT_COLUMNS,
    STATUS_COLUMN,
    {
      key: 'actions',
      header: 'Action',
      export: false,
      cell: (row) => (
        <div className="tw:flex tw:items-center tw:gap-0.5">
          {!permissionOnly && (
            <IconButton
              icon={Pencil}
              label="Edit user"
              size="icon-sm"
              className="tw:text-primary"
              onClick={() => setDialog({ editing: row })}
            />
          )}
          {canPermit && (
            <IconButton
              icon={KeyRound}
              label="Give / edit permissions"
              size="icon-sm"
              className="tw:text-amber-600"
              onClick={() => setPermitting(row)}
            />
          )}
          {!permissionOnly && row.id !== myId && <ActiveToggle row={row} url={URL} label="User" onChanged={reload} />}
        </div>
      ),
    },
  ]

  return (
    <>
      <MasterTable
        rows={rows}
        columns={columns}
        searchKeys={SEARCH_KEYS}
        placeholder="Search name, e-mail, mobile ..."
        bulkActive={
          !permissionOnly && { url: URL, label: 'users', onChanged: reload, canTick: (row) => row.id !== myId }
        }
        tools={
          !permissionOnly && (
            <Button variant="default" onClick={() => setDialog({ editing: null })}>
              <Plus /> Add user
            </Button>
          )
        }
      />
      {!permissionOnly && (
        <UserDialog
          open={Boolean(dialog)}
          editing={dialog?.editing}
          users={rows}
          options={options}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            reload()
          }}
        />
      )}
      <PermissionDialog user={permitting} onClose={closePermissions} />
    </>
  )
}

function UserReportTab() {
  const [rows, reload] = useMasterList(URL, 'Users')
  const columns = [
    { key: 'name', header: 'User name' },
    { key: 'designation', header: 'Designation' },
    { key: 'department', header: 'Department' },
    { key: 'branch', header: 'Branch' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'email', header: 'E-mail' },
    ...AUDIT_COLUMNS,
    STATUS_COLUMN,
  ]
  return (
    <MasterTable
      rows={rows}
      columns={columns}
      searchKeys={[...SEARCH_KEYS, 'createdBy', 'updatedBy']}
      placeholder="Search user"
      fileName="user-report"
      tools={
        <Button variant="outline" onClick={reload}>
          Refresh
        </Button>
      }
    />
  )
}

export default function UserMaster() {
  const pages = useAuthStore((state) => state.pages)
  const tabs = [
    { value: 'master', label: 'User Master', page: PAGES.masterUser, render: () => <UsersTab /> },
    // a user with only the permission right gets the same list, without add / edit / on-off
    ...(pages.includes(PAGES.masterUser)
      ? []
      : [
          {
            value: 'permission',
            label: 'User Permission',
            page: PAGES.masterUserPermission,
            render: () => <UsersTab permissionOnly />,
          },
        ]),
    { value: 'report', label: 'User Report', page: PAGES.masterUserReport, render: () => <UserReportTab /> },
  ]
  return <MasterShell icon={Users} title="User" info="Masters · Logins, their roles and menu permissions" tabs={tabs} />
}
