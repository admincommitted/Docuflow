import { useEffect, useState } from 'react'
import { ChevronDown, CircleCheck, CircleAlert, LoaderCircle, Mail, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Badge, Button, FormField, Input, PasswordInput, Skeleton, Switch } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { agoText } from '@/pages/Operation/agoText'
import { addMailbox, fetchMailboxes, removeMailbox, syncMailboxes, testMailbox, updateMailbox } from './profileApi'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const Note = ({ children, className }) => (
  <p className={cn('tw:m-0 tw:text-[11px] tw:text-muted-foreground', className)}>{children}</p>
)

/** One accordion row: a header that opens / closes the body below it. */
function Fold({ title, side, open, onToggle, children }) {
  return (
    <div className="tw:rounded-md tw:border tw:border-border">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="tw:flex tw:w-full tw:cursor-pointer tw:items-center tw:gap-2 tw:px-3 tw:py-2 tw:text-left tw:hover:bg-muted/50"
      >
        <span className="tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-2">{title}</span>
        {side}
        <ChevronDown className={cn('tw:size-4 tw:shrink-0 tw:transition-transform', open && 'tw:rotate-180')} />
      </button>
      {open && <div className="tw:flex tw:flex-col tw:gap-2 tw:border-t tw:border-border tw:p-3">{children}</div>}
    </div>
  )
}

const statusOf = (box) =>
  !box.active ? (
    <Badge variant="outline">Off</Badge>
  ) : box.lastError ? (
    <CircleAlert className="tw:size-4 tw:text-destructive" aria-label="Not working" />
  ) : (
    <CircleCheck className="tw:size-4 tw:text-[#25D366]" aria-label="Working" />
  )

function AddMailbox({ onSaved }) {
  const [form, setForm] = useState({ email: '', label: '', password: '' })
  const [saving, setSaving] = useState(false)
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const badEmail = !EMAIL.test(form.email.trim())
  const shortPassword = form.password.replace(/\s/g, '').length < 8

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      onSaved(await addMailbox(form))
      setForm({ email: '', label: '', password: '' })
      notify.success('Mailbox added', { description: 'Login checked and the password saved (encrypted).' })
    } catch (error) {
      notify.error('Not added', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:grid tw:gap-2 tw:md:grid-cols-2">
        <FormField label="E-mail">
          <Input type="email" value={form.email} onChange={set('email')} placeholder="import@company.com" required />
        </FormField>
        <FormField label="Name (optional)">
          <Input value={form.label} onChange={set('label')} maxLength={100} placeholder="Import desk" />
        </FormField>
      </div>
      <FormField label="App password">
        <PasswordInput
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
          placeholder="16 letters from Google"
          required
        />
      </FormField>
      <Note>
        Gmail: Google Account → Security → 2-Step Verification on → App passwords → make one for "Mail" and paste it
        here. The login is checked before it is saved; the mailbox is only read, never changed.
      </Note>
      <div>
        <Button
          type="submit"
          size="sm"
          disabled={saving || badEmail || shortPassword}
          disabledHint={saving ? 'Checking the login' : badEmail ? 'Type a valid e-mail' : 'Type the app password'}
        >
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Plus />} {saving ? 'Checking login' : 'Add mailbox'}
        </Button>
      </div>
    </form>
  )
}

function MailboxRow({ box, syncedAt, open, onToggle, onSaved }) {
  const [label, setLabel] = useState(box.label || '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState('')

  const run = async (name, action, done) => {
    setBusy(name)
    try {
      onSaved(await action())
      if (done) notify.success(done)
      setPassword('')
    } catch (error) {
      notify.error('Not done', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }
  const save = () => run('save', () => updateMailbox(box.id, { label, ...(password ? { password } : {}) }), 'Saved')
  const changed = label !== (box.label || '') || password.replace(/\s/g, '').length >= 8

  return (
    <Fold
      open={open}
      onToggle={onToggle}
      title={
        <>
          <Mail className="tw:size-4 tw:shrink-0 tw:text-muted-foreground" />
          <span className="tw:truncate tw:text-[13px] tw:font-medium">{box.email}</span>
          {box.label && <span className="tw:truncate tw:text-[11px] tw:text-muted-foreground">· {box.label}</span>}
        </>
      }
      side={statusOf(box)}
    >
      {box.lastError && <p className="tw:m-0 tw:text-[12px] tw:text-destructive">{box.lastError}</p>}
      <Note>
        Mails read {agoText(syncedAt)}
        {box.lastOkAt ? ` · login last worked ${box.lastOkAt}` : ''}
      </Note>
      <div className="tw:grid tw:gap-2 tw:md:grid-cols-2">
        <FormField label="Name">
          <Input value={label} maxLength={100} onChange={(event) => setLabel(event.target.value)} />
        </FormField>
        <FormField label="New app password (only to change it)">
          <PasswordInput
            value={password}
            autoComplete="new-password"
            placeholder="Saved · type to replace"
            onChange={(event) => setPassword(event.target.value)}
          />
        </FormField>
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <label className="tw:mr-auto tw:flex tw:items-center tw:gap-2 tw:text-[12px]">
          <Switch
            checked={box.active}
            disabled={Boolean(busy)}
            onCheckedChange={(active) => run('active', () => updateMailbox(box.id, { active }))}
          />
          Search this mailbox
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={Boolean(busy)}
          disabledHint="Please wait"
          onClick={() => run('test', () => testMailbox(box.id), 'Login works')}
        >
          {busy === 'test' && <LoaderCircle className="tw:animate-spin" />} Test login
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="tw:text-destructive"
          disabled={Boolean(busy)}
          disabledHint="Please wait"
          onClick={() => {
            if (window.confirm(`Remove ${box.email}? Its saved app password is deleted too.`))
              run('remove', () => removeMailbox(box.id), 'Mailbox removed')
          }}
        >
          <Trash2 /> Remove
        </Button>
        <Button
          size="sm"
          disabled={!changed || Boolean(busy)}
          disabledHint={busy ? 'Please wait' : 'Change the name or type a new app password first'}
          onClick={save}
        >
          {busy === 'save' && <LoaderCircle className="tw:animate-spin" />} Save
        </Button>
      </div>
    </Fold>
  )
}

/** Settings > E-mail (admin): the company mailboxes searched for a shipment's e-mail conversation. */
export default function MailboxSettings() {
  const [data, setData] = useState(null)
  const [open, setOpen] = useState('add')

  useEffect(() => {
    let live = true
    fetchMailboxes()
      .then((fresh) => live && setData(fresh))
      .catch((error) => live && setData({ cha: null, mailboxes: [], error: errorMessage(error) }))
    return () => {
      live = false
    }
  }, [])

  if (!data) return <Skeleton className="tw:h-32" />
  const sync = data.sync || { mailboxes: [] }
  const syncedOf = (email) => sync.mailboxes.find((box) => box.email === email)?.syncedAt
  const syncNow = async () => {
    try {
      setData(await syncMailboxes())
      notify.info('Reading the mailboxes', { description: 'New mails show on the shipments in a minute or two.' })
    } catch (error) {
      notify.error('Not started', { description: errorMessage(error) })
    }
  }
  const toggle = (key) => () => setOpen((current) => (current === key ? '' : key))

  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <Note>
        A shipment's "E-mail conversation" searches these mailboxes for mails with its BE / SB no sent to or from the
        agent, and shows them as one timeline. The office server reads the new mails every few minutes.
      </Note>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-md tw:bg-muted/50 tw:px-3 tw:py-1.5 tw:text-[12px]">
        <span className={cn('tw:size-2 tw:rounded-full', sync.isOn ? 'tw:bg-[#25D366]' : 'tw:bg-muted-foreground')} />
        <span className="tw:flex-1">
          {sync.isOn
            ? `Reading every ${sync.minutes} min${sync.lastRun ? ` · last run ${agoText(sync.lastRun.at)}` : ''}`
            : 'Mail reading is off. Switch on "Read mailboxes for conversations" in Switches below.'}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={sync.running}
          disabledHint="Reading now, please wait"
          onClick={syncNow}
        >
          <RefreshCw className={cn(sync.running && 'tw:animate-spin')} /> {sync.running ? 'Reading…' : 'Read now'}
        </Button>
      </div>
      {data.error && <p className="tw:m-0 tw:text-[12px] tw:text-destructive">{data.error}</p>}
      {data.cha && (
        <div className="tw:flex tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-dashed tw:border-border tw:px-3 tw:py-2">
          <Mail className="tw:size-4 tw:text-muted-foreground" />
          <span className="tw:flex-1 tw:truncate tw:text-[13px]">{data.cha.email}</span>
          <span className="tw:text-[11px] tw:text-muted-foreground">read {agoText(syncedOf(data.cha.email))}</span>
          <Badge variant="outline">CHA · always read</Badge>
        </div>
      )}
      {data.mailboxes.map((box) => (
        <MailboxRow key={box.id} box={box} open={open === box.id} onToggle={toggle(box.id)} onSaved={setData} />
      ))}
      <Fold
        open={open === 'add'}
        onToggle={toggle('add')}
        title={
          <span className="tw:flex tw:items-center tw:gap-1.5 tw:text-[13px] tw:font-medium tw:text-primary">
            <Plus className="tw:size-4" /> Add a mailbox
          </span>
        }
      >
        <AddMailbox
          onSaved={(fresh) => {
            setData(fresh)
            setOpen('')
          }}
        />
      </Fold>
    </div>
  )
}
