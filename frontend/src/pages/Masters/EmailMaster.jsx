import { useEffect, useMemo, useState } from 'react'
import { LoaderCircle, MailPlus, Mails, Pencil, Plus, RefreshCw, Save, X } from 'lucide-react'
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
  FormField,
  Hint,
  IconButton,
  Input,
  SearchSelect,
  Segmented,
  SelectBox,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useOptions } from '@/hooks/useOptions'
import { PAGES } from '@/routes/pages'
import axiosInstance, { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { ActiveToggle, MasterShell, MasterTable, STATUS_COLUMN, useMasterList } from './shared'

// E-mail notification (old /EmailNotification): who gets which automatic e-mail for an agent.
// The old page could only add; here rows can also be edited and switched off.

const URL = '/masters/email-notifications'
const RECORD_TYPES = ['Import', 'Export']
const RECORD_FILTERS = ['All', ...RECORD_TYPES]
const EMAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
const SEARCH_KEYS = ['clientName', 'typeName', 'sendTo', 'sendCC', 'recordType']

const isEmail = (value) => EMAIL_PATTERN.test(value)

function useNotifications() {
  const [rows, reload] = useMasterList(URL, 'E-mail notifications')
  const named = useMemo(() => rows?.map((row) => ({ ...row, name: `${row.clientName} · ${row.typeName}` })), [rows])
  return [named, reload]
}

function useNotificationTypes() {
  const [types, setTypes] = useState([])
  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await axiosInstance.get(`${URL}/types`)
        setTypes(data.data)
      } catch (error) {
        notify.error('Notification types not loaded', { description: errorMessage(error) })
      }
    }
    load()
  }, [])
  return types
}

const byRecordType = (rows, recordType) =>
  rows && recordType !== 'All' ? rows.filter((row) => row.recordType === recordType) : rows

function CcCell({ row }) {
  if (!row.ccList.length) return <span className="tw:text-muted-foreground">-</span>
  const [first, ...rest] = row.ccList
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1">
      <span>{first}</span>
      {rest.length > 0 && (
        <Hint text={rest.join(', ')}>
          <span>
            <Badge variant="neutral">+{rest.length}</Badge>
          </span>
        </Hint>
      )}
    </span>
  )
}

const columns = [
  { key: 'recordType', header: 'Type' },
  { key: 'typeName', header: 'Notification' },
  { key: 'clientName', header: 'Agent' },
  { key: 'sendTo', header: 'Send To' },
  { key: 'sendCC', header: 'Send CC', cell: (row) => <CcCell row={row} /> },
]

function CcInput({ value, onChange }) {
  const [draft, setDraft] = useState('')

  const add = (text) => {
    const parts = text
      .split(/[,;\s]+/)
      .map((mail) => mail.trim().toLowerCase())
      .filter(Boolean)
    if (!parts.length) return true
    const wrong = parts.filter((mail) => !isEmail(mail))
    if (wrong.length) {
      notify.warning('Not a valid e-mail', { description: wrong.join(', ') })
      return false
    }
    onChange([...new Set([...value, ...parts])])
    setDraft('')
    return true
  }

  const keyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === ';') {
      event.preventDefault()
      add(draft)
    } else if (event.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="tw:flex tw:flex-col tw:gap-1">
      <Input
        type="email"
        value={draft}
        placeholder="Type an e-mail, Enter to add"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={keyDown}
        onBlur={() => add(draft)}
        onPaste={(event) => {
          const text = event.clipboardData.getData('text')
          if (/[,;\s]/.test(text.trim())) {
            event.preventDefault()
            add(text)
          }
        }}
      />
      {value.length > 0 && (
        <div className="tw:flex tw:flex-wrap tw:gap-1">
          {value.map((mail) => (
            <span
              key={mail}
              className="tw:inline-flex tw:h-6 tw:items-center tw:gap-1 tw:rounded-md tw:border tw:border-border tw:bg-muted tw:pr-0.5 tw:pl-2 tw:text-[12px]"
            >
              {mail}
              <IconButton
                icon={X}
                label={`Remove ${mail}`}
                size="icon-sm"
                className="tw:size-5 tw:hover:text-destructive"
                onClick={() => onChange(value.filter((item) => item !== mail))}
              />
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function NotificationForm({ editing, types, onClose, onSaved }) {
  const agents = useOptions('clients')
  const [form, setForm] = useState(() => ({
    recordType: editing?.recordType || 'Import',
    typeId: editing ? String(editing.typeId) : '',
    clientId: editing ? String(editing.clientId) : '',
    sendTo: editing?.sendTo || '',
    sendCC: editing?.ccList || [],
  }))
  const [saving, setSaving] = useState(false)
  const set = (name) => (value) => setForm((current) => ({ ...current, [name]: value }))

  const typeOptions = types
    .filter((type) => type.recordType === form.recordType)
    .map((type) => ({ value: String(type.id), label: type.name }))
  const agentOptions =
    editing && !agents.some((agent) => agent.value === String(editing.clientId))
      ? [{ value: String(editing.clientId), label: editing.clientName, hint: 'inactive' }, ...agents]
      : agents

  const save = async () => {
    if (!form.typeId) return notify.warning('Pick the notification type')
    if (!form.clientId) return notify.warning('Pick the agent')
    const sendTo = form.sendTo.trim().toLowerCase()
    if (!isEmail(sendTo)) return notify.warning('Type a valid Send To e-mail')
    const body = { ...form, typeId: Number(form.typeId), clientId: Number(form.clientId), sendTo }
    setSaving(true)
    try {
      if (editing) await axiosInstance.put(`${URL}/${editing.id}`, body)
      else await axiosInstance.post(URL, body)
      notify.success(editing ? 'E-mail notification saved' : 'E-mail notification added')
      onSaved()
    } catch (error) {
      notify.error('Not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogBody>
        <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:md:grid-cols-3">
          <FormField label="Record type *">
            <Segmented
              options={RECORD_TYPES}
              value={form.recordType}
              onValueChange={(recordType) => setForm((current) => ({ ...current, recordType, typeId: '' }))}
              aria-label="Record type"
            />
          </FormField>
          <FormField label="Notification type *">
            <SelectBox
              options={typeOptions}
              value={form.typeId}
              onValueChange={set('typeId')}
              placeholder={typeOptions.length ? 'Select...' : `No ${form.recordType} types`}
              disabled={!typeOptions.length}
              required
            />
          </FormField>
          <FormField label="Agent *">
            <SearchSelect
              options={agentOptions}
              value={form.clientId}
              onValueChange={set('clientId')}
              placeholder="Search agent"
              required
            />
          </FormField>
          <FormField label="Send To *">
            <Input
              type="email"
              value={form.sendTo}
              onChange={(event) => set('sendTo')(event.target.value)}
              maxLength={250}
              placeholder="name@company.com"
              required
            />
          </FormField>
          <FormField label="Send CC" className="tw:sm:col-span-1 tw:md:col-span-2">
            <CcInput value={form.sendCC} onChange={set('sendCC')} />
          </FormField>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="default" onClick={save} disabled={saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : editing ? <Save /> : <Plus />}
          {editing ? 'Save' : 'Add'}
        </Button>
      </DialogFooter>
    </>
  )
}

function EmailMasterTab() {
  const [rows, reload] = useNotifications()
  const types = useNotificationTypes()
  const [recordType, setRecordType] = useState('All')
  const [dialog, setDialog] = useState(null)

  const tableColumns = [
    ...columns,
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
            onClick={() => setDialog({ editing: row })}
          />
          <ActiveToggle row={row} url={URL} label="Notification" onChanged={reload} />
        </div>
      ),
    },
  ]

  return (
    <>
      <MasterTable
        phone={{ title: 'clientName', main: ['typeName', 'recordType', 'sendTo'] }}
        rows={byRecordType(rows, recordType)}
        columns={tableColumns}
        searchKeys={SEARCH_KEYS}
        placeholder="Search agent, type, e-mail"
        bulkActive={{ url: URL, label: 'notifications', onChanged: reload }}
        tools={
          <>
            <Segmented
              options={RECORD_FILTERS}
              value={recordType}
              onValueChange={setRecordType}
              className="tw:w-auto tw:min-w-44"
              aria-label="Record type"
            />
            <Button variant="default" onClick={() => setDialog({ editing: null })}>
              <MailPlus /> Add notification
            </Button>
          </>
        }
      />
      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="tw:sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{dialog?.editing ? 'Edit e-mail notification' : 'Add e-mail notification'}</DialogTitle>
            <DialogDescription>
              {dialog?.editing ? dialog.editing.name : 'Who gets an automatic e-mail for an agent'}
            </DialogDescription>
          </DialogHeader>
          {dialog && (
            <NotificationForm
              editing={dialog.editing}
              types={types}
              onClose={() => setDialog(null)}
              onSaved={() => {
                setDialog(null)
                reload()
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function EmailReportTab() {
  const [rows, reload] = useNotifications()
  const types = useNotificationTypes()
  const [recordType, setRecordType] = useState('All')
  const [typeId, setTypeId] = useState('')

  const typeOptions = types
    .filter((type) => recordType === 'All' || type.recordType === recordType)
    .map((type) => ({ value: String(type.id), label: type.name }))
  const shown = useMemo(() => {
    const byType = byRecordType(rows, recordType)
    return byType && typeId ? byType.filter((row) => String(row.typeId) === typeId) : byType
  }, [rows, recordType, typeId])

  return (
    <MasterTable
      phone={{ title: 'clientName', main: ['typeName', 'recordType', 'sendTo'] }}
      rows={shown}
      columns={[...columns, STATUS_COLUMN]}
      searchKeys={SEARCH_KEYS}
      placeholder="Search agent, type, e-mail"
      fileName="email-notification-report"
      tools={
        <>
          <Segmented
            options={RECORD_FILTERS}
            value={recordType}
            onValueChange={(next) => {
              setRecordType(next)
              setTypeId('')
            }}
            className="tw:w-auto tw:min-w-44"
            aria-label="Record type"
          />
          <SelectBox
            options={typeOptions}
            value={typeId}
            onValueChange={setTypeId}
            placeholder="All notifications"
            clearable
            clearLabel="All notifications"
            className="tw:w-56 tw:max-w-full"
          />
          <IconButton
            icon={RefreshCw}
            label="Refresh"
            variant="outline"
            onClick={() => {
              clearApiCache()
              reload()
            }}
          />
        </>
      }
    />
  )
}

export default function EmailMaster() {
  return (
    <MasterShell
      icon={Mails}
      title="E-mail Notification"
      info="Masters · Automatic e-mails sent to each agent"
      tabs={[
        { value: 'master', label: 'E-mail Master', page: PAGES.masterEmail, render: () => <EmailMasterTab /> },
        { value: 'report', label: 'E-mail Report', page: PAGES.masterEmailReport, render: () => <EmailReportTab /> },
      ]}
    />
  )
}
