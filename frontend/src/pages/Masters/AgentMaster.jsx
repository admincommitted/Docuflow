import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Eraser,
  FileText,
  Handshake,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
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
  FileButton,
  FormField,
  IconButton,
  Input,
  SearchSelect,
  Segmented,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import axiosInstance, { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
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

// Agent (old /Client/ClientMaster + ClientReport): the agent, its aliases, addresses and KYC files, each in a popup.

const URL = '/masters/agents'
const AGENT_TYPES = ['Direct', 'Agent', 'Shipper', 'Consignee']
const ADMIN_ROLES = ['ADMIN', 'DIRECTOR']
// the 4th letter of a PAN says what the business is (the old page filled Constitution from it)
const CONSTITUTION_BY_PAN = { P: 'PROPRIETORSHIP', C: 'COMPANY', F: 'FIRM' }
const GRID = 'tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:lg:grid-cols-4'

const EMPTY_AGENT = {
  name: '',
  type: '',
  parentName: '',
  mobile: '',
  email: '',
  pan: '',
  constitution: '',
  legalName: '',
  hsnNo: '0',
  natureOfBusiness: '',
  gstNo: '',
  marketPerson: '',
  aliases: [],
}
const EMPTY_ADDRESS = {
  contactPerson: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  country: 'INDIA',
  pincode: '',
  mobile1: '',
  mobile2: '',
  gstNo: '',
}
const REQUIRED_ADDRESS = [
  ['line1', 'Address 1'],
  ['line2', 'Address 2'],
  ['city', 'City'],
  ['state', 'State'],
  ['country', 'Country'],
  ['pincode', 'Pin'],
]

const digits = (value, max) => value.replace(/\D/g, '').slice(0, max)
const fromRow = (empty, row) => Object.fromEntries(Object.keys(empty).map((key) => [key, row[key] ?? empty[key]]))

async function loadDetails(agentId) {
  const { data } = await axiosInstance.get(`${URL}/${agentId}`)
  return data.data
}

function useDetails(agentId) {
  const [details, setDetails] = useState(null)
  const reload = useCallback(async () => {
    try {
      setDetails(await loadDetails(agentId))
    } catch (error) {
      notify.error('Agent not loaded', { description: errorMessage(error) })
    }
  }, [agentId])
  useEffect(() => {
    reload()
  }, [reload])
  return [details, reload]
}

function ListSkeleton() {
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
      <Skeleton className="tw:h-6" />
      <Skeleton className="tw:h-6" />
    </div>
  )
}

function AliasInput({ value, onChange }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const alias = draft.trim().toUpperCase()
    if (alias && !value.includes(alias)) onChange([...value, alias])
    setDraft('')
  }
  const keyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add()
    } else if (event.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
  }
  return (
    <div className="tw:flex tw:min-h-7 tw:flex-wrap tw:items-center tw:gap-1 tw:rounded-md tw:border tw:border-input tw:bg-background tw:px-1 tw:py-0.5 tw:focus-within:border-ring">
      {value.map((alias) => (
        <Badge key={alias} variant="info" className="tw:gap-0.5 tw:pr-1">
          {alias}
          <button
            type="button"
            aria-label={`Remove ${alias}`}
            className="tw:inline-flex tw:cursor-pointer tw:border-0 tw:bg-transparent tw:p-0 tw:text-current tw:hover:text-destructive"
            onClick={() => onChange(value.filter((item) => item !== alias))}
          >
            <X className="tw:size-3" />
          </button>
        </Badge>
      ))}
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={keyDown}
        onBlur={add}
        maxLength={255}
        placeholder={value.length ? '' : 'Type a name, press Enter'}
        className="tw:h-6 tw:min-w-24 tw:flex-1 tw:border-0 tw:bg-transparent tw:px-1 tw:text-entry tw:text-foreground tw:outline-none tw:placeholder:text-muted-foreground/60"
      />
    </div>
  )
}

function AgentForm({ agent, agents, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_AGENT)
  const [loading, setLoading] = useState(Boolean(agent))
  const [saving, setSaving] = useState('')
  const nameTwin = useDuplicateHint(agents, form.name, { exceptId: agent?.id, label: 'agent' })

  useEffect(() => {
    if (!agent) return
    const load = async () => {
      try {
        const values = fromRow(EMPTY_AGENT, await loadDetails(agent.id))
        setForm({
          ...values,
          // old rows can say "Not Selected" / "Indirect": the user picks a type again on save
          type: AGENT_TYPES.includes(values.type) ? values.type : '',
          parentName: values.parentName === 'Not Selected' ? '' : values.parentName,
          hsnNo: values.hsnNo || '0',
        })
      } catch (error) {
        notify.error('Agent not loaded', { description: errorMessage(error) })
        onClose()
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [agent, onClose])

  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }))
  const setUpper = (name) => (event) => setValue(name, event.target.value.toUpperCase())
  const setPan = (event) => {
    const pan = event.target.value.toUpperCase().slice(0, 10)
    const constitution = CONSTITUTION_BY_PAN[pan[3]]
    setForm((current) => ({ ...current, pan, ...(constitution && { constitution }) }))
  }

  const parentOptions = useMemo(
    () =>
      (agents || [])
        .filter((row) => row.active && row.id !== agent?.id)
        .map((row) => ({ value: row.name, label: row.name, hint: row.type })),
    [agents, agent],
  )

  const save = async (next) => {
    if (!form.name.trim()) return notify.warning('Type the trade name')
    if (!form.type) return notify.warning('Pick the agent type')
    if (form.mobile && form.mobile.length !== 10) return notify.warning('Mobile must be 10 digits')
    setSaving(next)
    try {
      const body = { ...form, hsnNo: form.hsnNo || '0' }
      let agentId = agent?.id
      if (agent) {
        await axiosInstance.put(`${URL}/${agent.id}`, body)
      } else {
        const { data } = await axiosInstance.post(URL, body)
        agentId = data.data.id
      }
      notify.success(agent ? 'Agent saved' : 'Agent added', { description: form.name })
      onSaved({ id: agentId, name: form.name.trim().toUpperCase() }, next)
    } catch (error) {
      notify.error('Agent not saved', { description: errorMessage(error) })
    } finally {
      setSaving('')
    }
  }

  if (loading) {
    return (
      <DialogBody>
        <div className={GRID}>
          {Array.from({ length: 12 }, (_, index) => (
            <Skeleton key={index} className="tw:h-11" />
          ))}
        </div>
      </DialogBody>
    )
  }

  return (
    <form
      className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        save('close')
      }}
    >
      <DialogBody>
        <div className={GRID}>
          <FormField label="Trade name *" className="tw:sm:col-span-2">
            <Input value={form.name} onChange={setUpper('name')} maxLength={200} required autoFocus />
            <DuplicateNote text={nameTwin} />
          </FormField>
          <FormField label="Agent type *" className="tw:sm:col-span-2">
            <Segmented options={AGENT_TYPES} value={form.type} onValueChange={(value) => setValue('type', value)} />
          </FormField>
          <FormField label="Agent name (parent)" className="tw:sm:col-span-2">
            <SearchSelect
              options={parentOptions}
              value={form.parentName}
              onValueChange={(value) => setValue('parentName', value)}
              placeholder="Parent agent (optional)"
            />
          </FormField>
          <FormField label="Mobile">
            <Input
              value={form.mobile}
              onChange={(event) => setValue('mobile', digits(event.target.value, 10))}
              inputMode="numeric"
              placeholder="10 digits"
            />
          </FormField>
          <FormField label="E-mail">
            <Input value={form.email} onChange={setUpper('email')} maxLength={200} type="email" />
          </FormField>
          <FormField label="PAN">
            <Input value={form.pan} onChange={setPan} maxLength={10} />
          </FormField>
          <FormField label="Constitution of business">
            <Input value={form.constitution} onChange={setUpper('constitution')} maxLength={100} />
          </FormField>
          <FormField label="Legal name of business" className="tw:sm:col-span-2">
            <Input value={form.legalName} onChange={setUpper('legalName')} maxLength={100} />
          </FormField>
          <FormField label="GST No">
            <Input value={form.gstNo} onChange={setUpper('gstNo')} maxLength={100} />
          </FormField>
          <FormField label="HSN No">
            <Input
              value={form.hsnNo}
              onChange={(event) => setValue('hsnNo', digits(event.target.value, 100))}
              inputMode="numeric"
            />
          </FormField>
          <FormField label="Nature of business">
            <Input value={form.natureOfBusiness} onChange={setUpper('natureOfBusiness')} maxLength={100} />
          </FormField>
          <FormField label="Marketing person">
            <Input value={form.marketPerson} onChange={setUpper('marketPerson')} maxLength={200} />
          </FormField>
          <FormField label="Aliases (other names)" className="tw:sm:col-span-2">
            <AliasInput value={form.aliases} onChange={(aliases) => setValue('aliases', aliases)} />
          </FormField>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {!agent && (
          <Button variant="outline" disabled={Boolean(saving)} onClick={() => save('address')}>
            {saving === 'address' ? <LoaderCircle className="tw:animate-spin" /> : <MapPin />} Save & add address
          </Button>
        )}
        <Button type="submit" variant="default" disabled={Boolean(saving)}>
          {saving === 'close' ? <LoaderCircle className="tw:animate-spin" /> : <Save />}
          {agent ? 'Update agent' : 'Save agent'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function AddressPanel({ agent, onChanged }) {
  const [details, reload] = useDetails(agent.id)
  const [form, setForm] = useState(EMPTY_ADDRESS)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [armedId, setArmedId] = useState(null)

  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }))
  const setUpper = (name) => (event) => setValue(name, event.target.value.toUpperCase())
  const setMobile = (name) => (event) => setValue(name, digits(event.target.value, 10))
  const clear = () => {
    setForm(EMPTY_ADDRESS)
    setEditingId(null)
  }

  const save = async (event) => {
    event.preventDefault()
    const missing = REQUIRED_ADDRESS.find(([key]) => !form[key].trim())
    if (missing) return notify.warning(`Type the ${missing[1]}`)
    if ([form.mobile1, form.mobile2].some((mobile) => mobile && mobile.length !== 10)) {
      return notify.warning('Mobile must be 10 digits')
    }
    setSaving(true)
    try {
      if (editingId) await axiosInstance.put(`${URL}/${agent.id}/addresses/${editingId}`, form)
      else await axiosInstance.post(`${URL}/${agent.id}/addresses`, form)
      notify.success(editingId ? 'Address saved' : 'Address added', { description: form.city })
      clear()
      reload()
      onChanged()
    } catch (error) {
      notify.error('Address not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const remove = async (row) => {
    if (armedId !== row.id) return setArmedId(row.id)
    setArmedId(null)
    setBusyId(row.id)
    try {
      await axiosInstance.delete(`${URL}/${agent.id}/addresses/${row.id}`)
      notify.success('Address deleted', { description: row.city })
      if (editingId === row.id) clear()
      reload()
      onChanged()
    } catch (error) {
      notify.error('Address not deleted', { description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  const columns = [
    { key: 'contactPerson', header: 'Contact' },
    {
      key: 'line1',
      header: 'Address',
      maxWidth: 280,
      cell: (row) => [row.line1, row.line2].filter(Boolean).join(', '),
    },
    { key: 'city', header: 'City' },
    { key: 'state', header: 'State' },
    { key: 'pincode', header: 'Pin' },
    { key: 'mobile1', header: 'Mobile', cell: (row) => [row.mobile1, row.mobile2].filter(Boolean).join(' / ') },
    { key: 'gstNo', header: 'GST No' },
    {
      key: 'actions',
      header: 'Action',
      cell: (row) => {
        const armed = armedId === row.id
        return (
          <div className="tw:flex tw:items-center tw:gap-0.5">
            <IconButton
              icon={Pencil}
              label="Edit this address"
              size="icon-sm"
              className="tw:text-primary"
              onClick={() => {
                setEditingId(row.id)
                setArmedId(null)
                setForm(fromRow(EMPTY_ADDRESS, row))
              }}
            />
            <IconButton
              icon={busyId === row.id ? LoaderCircle : armed ? Check : Trash2}
              iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
              label={armed ? 'Click again to delete' : 'Delete this address'}
              size="icon-sm"
              variant={armed ? 'danger' : 'ghost'}
              className={armed ? '' : 'tw:text-red-600 tw:hover:bg-red-500/10'}
              disabled={busyId === row.id}
              onClick={() => remove(row)}
            />
          </div>
        )
      },
    },
  ]

  return (
    <DialogBody>
      <form onSubmit={save} className="tw:flex tw:flex-col tw:gap-2 tw:rounded-lg tw:border tw:border-border tw:p-2">
        <p className="tw:m-0 tw:text-[12px] tw:font-semibold tw:text-strip-title">
          {editingId ? 'Edit address' : 'New address'}
        </p>
        <div className={GRID}>
          <FormField label="Contact person">
            <Input value={form.contactPerson} onChange={setUpper('contactPerson')} maxLength={200} />
          </FormField>
          <FormField label="Address 1 *" className="tw:lg:col-span-3">
            <Input value={form.line1} onChange={setUpper('line1')} maxLength={500} required />
          </FormField>
          <FormField label="Address 2 *" className="tw:sm:col-span-2 tw:lg:col-span-4">
            <Input value={form.line2} onChange={setUpper('line2')} maxLength={500} required />
          </FormField>
          <FormField label="City *">
            <Input value={form.city} onChange={setUpper('city')} maxLength={100} required />
          </FormField>
          <FormField label="State *">
            <Input value={form.state} onChange={setUpper('state')} maxLength={50} required />
          </FormField>
          <FormField label="Country *">
            <Input value={form.country} onChange={setUpper('country')} maxLength={50} required />
          </FormField>
          <FormField label="Pin *">
            <Input value={form.pincode} onChange={setUpper('pincode')} maxLength={10} required />
          </FormField>
          <FormField label="Mobile 1">
            <Input value={form.mobile1} onChange={setMobile('mobile1')} inputMode="numeric" placeholder="10 digits" />
          </FormField>
          <FormField label="Mobile 2">
            <Input value={form.mobile2} onChange={setMobile('mobile2')} inputMode="numeric" placeholder="10 digits" />
          </FormField>
          <FormField label="GST No">
            <Input value={form.gstNo} onChange={setUpper('gstNo')} maxLength={100} />
          </FormField>
          <div className="tw:flex tw:items-end tw:gap-1.5">
            <Button type="submit" variant="default" disabled={saving}>
              {saving ? <LoaderCircle className="tw:animate-spin" /> : editingId ? <Save /> : <Plus />}
              {editingId ? 'Update' : 'Add'}
            </Button>
            <Button variant="outline" onClick={clear}>
              <Eraser /> Clear
            </Button>
          </div>
        </div>
      </form>
      <div className="tw:overflow-auto tw:rounded-lg tw:border tw:border-border">
        {details ? (
          <DataTable
            columns={columns}
            rows={details.addresses}
            emptyText="No address yet"
            rowClassName={(row) => (row.id === editingId ? 'tw:bg-primary/5' : undefined)}
            className="tw:whitespace-nowrap"
          />
        ) : (
          <ListSkeleton />
        )}
      </div>
    </DialogBody>
  )
}

function KycPanel({ agent, onChanged }) {
  const [details, reload] = useDetails(agent.id)
  const [uploading, setUploading] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const canRemove = useAuthStore((state) => (state.user?.roles || []).some((role) => ADMIN_ROLES.includes(role)))
  const canUpload = useAuthStore((state) => state.pages.includes(PAGES.masterAgent))

  const upload = async (files) => {
    if (!files.length) return
    const form = new FormData()
    for (const file of files) form.append('files', file)
    setUploading(true)
    try {
      await axiosInstance.post(`${URL}/${agent.id}/kyc`, form)
      notify.success(files.length > 1 ? `${files.length} files uploaded` : 'File uploaded', { description: agent.name })
      reload()
      onChanged()
    } catch (error) {
      notify.error('Not uploaded', { description: errorMessage(error) })
    } finally {
      setUploading(false)
    }
  }

  const open = async (row) => {
    try {
      await openBlobInNewTab(async () => {
        const { data } = await axiosInstance.get(`${URL}/${agent.id}/kyc/${row.id}/file`, { responseType: 'blob' })
        return data
      }, row.name || 'kyc')
    } catch (error) {
      notify.error('File not opened', { description: await blobErrorMessage(error) })
    }
  }

  const remove = async (row) => {
    setBusyId(row.id)
    try {
      await axiosInstance.delete(`${URL}/${agent.id}/kyc/${row.id}`)
      notify.success('KYC file removed', { description: row.name })
      reload()
      onChanged()
    } catch (error) {
      notify.error('Not removed', { description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  const columns = [
    { key: 'sn', header: 'SN.', cell: (row, index) => index + 1 },
    { key: 'name', header: 'File', maxWidth: 360 },
    {
      key: 'actions',
      header: 'Action',
      cell: (row) => (
        <div className="tw:flex tw:items-center tw:gap-0.5">
          <IconButton
            icon={FileText}
            label="Open the file"
            size="icon-sm"
            className="tw:text-primary"
            onClick={() => open(row)}
          />
          {canRemove && (
            <IconButton
              icon={busyId === row.id ? LoaderCircle : Trash2}
              iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
              label="Remove this file"
              size="icon-sm"
              className="tw:text-red-600 tw:hover:bg-red-500/10"
              disabled={busyId === row.id}
              onClick={() => remove(row)}
            />
          )}
        </div>
      ),
    },
  ]

  return (
    <DialogBody>
      {canUpload && (
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
          <FileButton variant="default" multiple onFiles={upload} disabled={uploading}>
            {uploading ? <LoaderCircle className="tw:animate-spin" /> : <Upload />} Upload files
          </FileButton>
          <span className="tw:text-[11px] tw:text-muted-foreground">Several files at once, up to 25 MB each</span>
        </div>
      )}
      <div className="tw:overflow-auto tw:rounded-lg tw:border tw:border-border">
        {details ? (
          <DataTable columns={columns} rows={details.kycFiles} emptyText="No KYC file yet" mobileCards={false} />
        ) : (
          <ListSkeleton />
        )}
      </div>
    </DialogBody>
  )
}

const POPUPS = {
  agent: { width: 'tw:sm:max-w-4xl' },
  addresses: { width: 'tw:sm:max-w-4xl', title: 'Addresses', text: 'Add, edit or delete the addresses' },
  kyc: { width: 'tw:sm:max-w-xl', title: 'KYC documents', text: 'Upload, open or remove the KYC files' },
}

function AgentPopup({ popup, agents, onClose, onOpen, onChanged }) {
  const { kind, agent } = popup
  const config = POPUPS[kind]
  const title = kind === 'agent' ? (agent ? 'Edit agent' : 'Add agent') : `${config.title} · ${agent.name}`
  const description = kind === 'agent' ? (agent ? agent.name : 'Saved in capitals; * is required') : config.text

  const saved = (savedAgent, next) => {
    onChanged()
    if (next === 'address') onOpen({ kind: 'addresses', agent: savedAgent })
    else onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={config.width} onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {kind === 'agent' && <AgentForm agent={agent} agents={agents} onClose={onClose} onSaved={saved} />}
        {kind === 'addresses' && <AddressPanel agent={agent} onChanged={onChanged} />}
        {kind === 'kyc' && <KycPanel agent={agent} onChanged={onChanged} />}
        {kind !== 'agent' && <DialogFooter showCloseButton />}
      </DialogContent>
    </Dialog>
  )
}

const kycCell = (row) =>
  row.kycCount ? (
    <Check className="tw:size-4 tw:text-emerald-600" aria-label="KYC uploaded" />
  ) : (
    <X className="tw:size-4 tw:text-red-600" aria-label="No KYC" />
  )

function AgentMasterTab({ rows, reload }) {
  const [popup, setPopup] = useState(null)
  const close = useCallback(() => setPopup(null), [])

  const columns = [
    { key: 'name', header: 'Agent name', maxWidth: 280 },
    { key: 'type', header: 'Type' },
    { key: 'parentName', header: 'Parent agent', maxWidth: 220 },
    { key: 'mobile', header: 'Mobile' },
    { key: 'gstNo', header: 'GST No' },
    {
      key: 'kycCount',
      header: 'KYC',
      cell: (row) => <Badge variant={row.kycCount ? 'success' : 'neutral'}>{row.kycCount}</Badge>,
    },
    {
      key: 'addressCount',
      header: 'Addresses',
      cell: (row) => <Badge variant={row.addressCount ? 'info' : 'neutral'}>{row.addressCount}</Badge>,
    },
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
            label="Edit agent"
            size="icon-sm"
            className="tw:text-primary"
            onClick={() => setPopup({ kind: 'agent', agent: row })}
          />
          <IconButton
            icon={MapPin}
            label="Addresses"
            size="icon-sm"
            className="tw:text-primary"
            onClick={() => setPopup({ kind: 'addresses', agent: row })}
          />
          <IconButton
            icon={ShieldCheck}
            label="KYC documents"
            size="icon-sm"
            className="tw:text-primary"
            onClick={() => setPopup({ kind: 'kyc', agent: row })}
          />
          <ActiveToggle row={row} url={URL} label="Agent" onChanged={reload} />
        </div>
      ),
    },
  ]

  return (
    <>
      <MasterTable
        rows={rows}
        columns={columns}
        searchKeys={['name', 'type', 'mobile', 'pan', 'gstNo', 'parentName']}
        placeholder="Search name, mobile, PAN, GST"
        bulkActive={{ url: URL, label: 'agents', onChanged: reload }}
        tools={
          <Button variant="default" onClick={() => setPopup({ kind: 'agent', agent: null })}>
            <Plus /> Add agent
          </Button>
        }
      />
      {popup && (
        <AgentPopup
          key={`${popup.kind}-${popup.agent?.id ?? 'new'}`}
          popup={popup}
          agents={rows}
          onClose={close}
          onOpen={setPopup}
          onChanged={reload}
        />
      )}
    </>
  )
}

function AgentReportTab({ rows, reload }) {
  const canToggle = useAuthStore((state) => state.pages.includes(PAGES.masterAgent))
  const columns = [
    { key: 'kycCount', header: 'KYC', cell: kycCell, exportValue: (row) => (row.kycCount ? 'Yes' : 'No') },
    { key: 'name', header: 'Agent name', maxWidth: 280 },
    { key: 'mobile', header: 'Mobile' },
    { key: 'pan', header: 'PAN' },
    { key: 'gstNo', header: 'GST No' },
    ...AUDIT_COLUMNS,
    STATUS_COLUMN,
    ...(canToggle
      ? [
          {
            key: 'actions',
            header: 'Action',
            export: false,
            cell: (row) => <ActiveToggle row={row} url={URL} label="Agent" onChanged={reload} />,
          },
        ]
      : []),
  ]
  return (
    <MasterTable
      rows={rows}
      columns={columns}
      searchKeys={['name', 'mobile', 'pan', 'gstNo', 'createdBy', 'updatedBy']}
      placeholder="Search name, mobile, PAN, GST"
      fileName="agent-report"
      tools={
        <IconButton
          icon={RefreshCw}
          label="Refresh"
          variant="outline"
          onClick={() => {
            clearApiCache()
            reload()
          }}
        />
      }
    />
  )
}

export default function AgentMaster() {
  const [rows, reload] = useMasterList(URL, 'Agents')
  return (
    <MasterShell
      icon={Handshake}
      title="Agents"
      info="Masters · Agents (clients), their addresses and KYC documents"
      tabs={[
        {
          value: 'master',
          label: 'Agent Master',
          page: PAGES.masterAgent,
          render: () => <AgentMasterTab rows={rows} reload={reload} />,
        },
        {
          value: 'report',
          label: 'Agent Report',
          page: PAGES.masterAgentReport,
          render: () => <AgentReportTab rows={rows} reload={reload} />,
        },
      ]}
    />
  )
}
