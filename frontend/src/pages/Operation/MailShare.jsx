import { useEffect, useRef, useState } from 'react'
import { FileText, LoaderCircle, Mail, MessageCircle, Paperclip, Send, X } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Textarea,
  Skeleton,
  inputClass,
} from '@/components/ui'
import { Link } from 'react-router-dom'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchWhatsappState, sendMailDocuments, sendWhatsappDocument } from './operationApi'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const MAX_ADDRESSES = 20
const MAX_MESSAGE = 5000
const sizeText = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`)
const numberLabelOf = (recordType) => (recordType === 'export' ? 'SB No' : 'BE No')

/** What the mail / WhatsApp text calls the files: "First copy and Gatepass of BE No 1234567". */
function aboutText({ files, beNo, recordType, kindLabel }) {
  const kinds = [...new Set(files.map((file) => kindLabel[file.kind] || 'document'))]
  const list = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : kinds[0]
  return beNo ? `${list} of ${numberLabelOf(recordType)} ${beNo}` : list
}

/** Addresses as chips: Enter, comma, space or leaving the box adds what was typed; Backspace on an empty box takes the last off. */
function EmailChips({ label, value, onChange, autoFocus, placeholder }) {
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState('')
  const box = useRef(null)

  const add = (text) => {
    const parts = text
      .split(/[,;\s]+/)
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean)
    if (!parts.length) return true
    const wrong = parts.find((part) => !EMAIL.test(part))
    if (wrong) {
      setProblem(`"${wrong}" is not an e-mail address`)
      return false
    }
    const next = [...new Set([...value, ...parts])]
    if (next.length > MAX_ADDRESSES) {
      setProblem(`At most ${MAX_ADDRESSES} addresses`)
      return false
    }
    onChange(next)
    setProblem('')
    return true
  }

  const commit = () => {
    if (add(draft)) setDraft('')
  }

  return (
    <FormField label={label}>
      <div
        className={cn(
          inputClass,
          'tw:flex tw:h-auto tw:min-h-8 tw:flex-wrap tw:items-center tw:gap-1 tw:py-1 tw:cursor-text',
        )}
        aria-invalid={problem ? 'true' : undefined}
        onClick={() => box.current?.focus()}
      >
        {value.map((address) => (
          <span
            key={address}
            className="tw:inline-flex tw:max-w-full tw:items-center tw:gap-1 tw:rounded-full tw:bg-secondary tw:py-0.5 tw:pr-1 tw:pl-2 tw:text-[12px] tw:text-foreground"
          >
            <span className="tw:truncate">{address}</span>
            <button
              type="button"
              aria-label={`Remove ${address}`}
              className="tw:grid tw:size-4 tw:cursor-pointer tw:place-items-center tw:rounded-full tw:text-muted-foreground tw:hover:bg-foreground/10 tw:hover:text-foreground"
              onClick={(event) => {
                event.stopPropagation()
                onChange(value.filter((one) => one !== address))
              }}
            >
              <X className="tw:size-3" />
            </button>
          </span>
        ))}
        <input
          ref={box}
          type="email"
          aria-label={label}
          autoFocus={autoFocus}
          value={draft}
          placeholder={value.length ? '' : placeholder}
          className="tw:min-w-40 tw:flex-1 tw:border-0 tw:bg-transparent tw:p-0 tw:text-entry tw:outline-none tw:placeholder:italic tw:placeholder:text-muted-foreground/60"
          onChange={(event) => {
            setProblem('')
            const text = event.target.value
            // a pasted list or a typed separator adds the address straight away
            if (/[,;\s]$/.test(text) || /[,;\s]\S/.test(text)) {
              if (add(text)) setDraft('')
            } else setDraft(text)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && draft) {
              event.preventDefault()
              commit()
            } else if (event.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
          }}
          onBlur={commit}
        />
      </div>
      {problem && <span className="tw:text-[11px] tw:text-destructive">{problem}</span>}
    </FormField>
  )
}

function Attachments({ files }) {
  const total = files.reduce((sum, file) => sum + (file.size || 0), 0)
  return (
    <div className="tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2.5 tw:py-2">
      <div className="tw:mb-1.5 tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:font-medium tw:text-muted-foreground">
        <Paperclip className="tw:size-3.5" /> {files.length} {files.length === 1 ? 'file' : 'files'} · {sizeText(total)}
      </div>
      <div className="tw:flex tw:flex-wrap tw:gap-1.5">
        {files.map((file) => (
          <span
            key={file.id}
            className="tw:inline-flex tw:max-w-full tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-border tw:bg-background tw:px-2 tw:py-1 tw:text-[12px]"
          >
            <FileText className="tw:size-3.5 tw:shrink-0 tw:text-destructive" />
            <span className="tw:truncate">{file.name}</span>
            <span className="tw:shrink-0 tw:text-muted-foreground">{sizeText(file.size)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function ComposeMail({ files, beNo, recordType, contacts, kindLabel, onClose }) {
  const userName = useAuthStore((state) => state.user?.name) || ''
  const about = aboutText({ files, beNo, recordType, kindLabel })
  const [to, setTo] = useState(() => (contacts.email ? [contacts.email.toLowerCase()] : []))
  const [cc, setCc] = useState([])
  const [bcc, setBcc] = useState([])
  const [showBcc, setShowBcc] = useState(false)
  const [subject, setSubject] = useState(() => about.charAt(0).toUpperCase() + about.slice(1))
  const [message, setMessage] = useState(() =>
    `Dear Sir / Madam,\n\nPlease find attached the ${about}.\n\nRegards,\n${userName}`.trim(),
  )
  const [sending, setSending] = useState(false)

  const noAddress = to.length + cc.length + bcc.length === 0
  const noSubject = !subject.trim()
  const hint = noAddress ? 'Add at least one e-mail address' : noSubject ? 'Write a subject' : 'Sending, please wait'

  const send = async (event) => {
    event.preventDefault()
    setSending(true)
    try {
      const result = await sendMailDocuments({
        files: files.map(({ folderNo, uid, part }) => ({ folderNo, uid, part })),
        to,
        cc,
        bcc,
        subject: subject.trim(),
        message: message.trim(),
      })
      notify.success('Mail sent', {
        description: `${result.files} ${result.files === 1 ? 'file' : 'files'} to ${result.accepted} ${result.accepted === 1 ? 'address' : 'addresses'}`,
      })
      onClose()
    } catch (error) {
      notify.error('Mail not sent', { description: errorMessage(error) })
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={send} className="tw:contents">
      <DialogBody>
        <EmailChips
          label={contacts.agentName ? `To · agent ${contacts.agentName}` : 'To'}
          value={to}
          onChange={setTo}
          autoFocus={!contacts.email}
          placeholder="Agent e-mail, press Enter to add"
        />
        <div className="tw:flex tw:flex-col tw:gap-1">
          <EmailChips label="CC" value={cc} onChange={setCc} placeholder="Copy to (optional)" />
          {!showBcc && (
            <button
              type="button"
              className="tw:self-start tw:cursor-pointer tw:text-[11px] tw:font-medium tw:text-primary tw:hover:underline"
              onClick={() => setShowBcc(true)}
            >
              + Add BCC
            </button>
          )}
        </div>
        {showBcc && <EmailChips label="BCC" value={bcc} onChange={setBcc} placeholder="Hidden copy" />}
        <FormField label="Subject">
          <Input value={subject} maxLength={200} onChange={(event) => setSubject(event.target.value)} required />
        </FormField>
        <FormField label="Message">
          <Textarea
            rows={7}
            value={message}
            maxLength={MAX_MESSAGE}
            onChange={(event) => setMessage(event.target.value)}
          />
        </FormField>
        <Attachments files={files} />
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          Sent from the company no-reply address. Replies come to your own e-mail.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={sending || noAddress || noSubject} disabledHint={hint}>
          {sending ? <LoaderCircle className="tw:animate-spin" /> : <Send />} Send mail
        </Button>
      </DialogFooter>
    </form>
  )
}

const mobileDigits = (text) => {
  let digits = String(text || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return digits
}
/** The company WhatsApp is not linked: an admin links it in Profile & Settings > WhatsApp, others ask the admin. */
function NotLinked({ state }) {
  const text = !state.enabled
    ? 'WhatsApp sending is off.'
    : state.canConnect
      ? 'The company WhatsApp is not linked yet.'
      : 'WhatsApp is not linked yet. Please ask the admin to link it.'
  const link = !state.enabled ? '/profile?section=switches' : '/profile?section=whatsapp'
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:p-2.5 tw:text-[12px]">
      <span className="tw:flex-1">
        {text}
        {!state.enabled && !state.canConnect && ' Please ask the admin to switch it on.'}
      </span>
      {state.canConnect && (
        <Button size="sm" variant="success" asChild>
          <Link to={link}>
            <MessageCircle /> {state.enabled ? 'Link in Settings' : 'Switch on in Settings'}
          </Link>
        </Button>
      )}
    </div>
  )
}

function WhatsAppShare({ files, beNo, recordType, contacts, kindLabel, onClose }) {
  const about = aboutText({ files, beNo, recordType, kindLabel })
  const [number, setNumber] = useState(contacts.mobile || '')
  const [caption, setCaption] = useState(() => `Dear Sir / Madam, please find the ${about}.`)
  const [state, setState] = useState(null) // the company WhatsApp on the server
  const [sending, setSending] = useState(false)

  // is the company number linked (Profile & Settings > WhatsApp)
  useEffect(() => {
    let live = true
    fetchWhatsappState()
      .then((fresh) => live && setState(fresh))
      .catch((error) => live && setState({ enabled: false, error: errorMessage(error) }))
    return () => {
      live = false
    }
  }, [])

  const digits = mobileDigits(number)
  const badNumber = digits.length < 10 || digits.length > 15
  const connected = state?.status === 'connected'
  const hint = !connected
    ? 'WhatsApp is not connected yet'
    : badNumber
      ? 'Type a 10-digit mobile no'
      : 'Sending, please wait'

  const send = async (event) => {
    event.preventDefault()
    setSending(true)
    try {
      const [file] = files
      await sendWhatsappDocument({
        file: { folderNo: file.folderNo, uid: file.uid, part: file.part },
        to: number,
        caption: caption.trim(),
      })
      notify.success('Sent on WhatsApp', { description: `${file.name} to ${number}` })
      onClose()
    } catch (error) {
      notify.error('Not sent', { description: errorMessage(error) })
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={send} className="tw:contents">
      <DialogBody>
        {!state ? (
          <Skeleton className="tw:h-8" />
        ) : connected ? (
          <p className="tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:text-muted-foreground">
            <span className="tw:size-2 tw:rounded-full tw:bg-[#25D366]" /> Sending from +{state.number}
          </p>
        ) : (
          <NotLinked state={state} />
        )}
        <FormField label={contacts.agentName ? `Mobile no · agent ${contacts.agentName}` : 'Mobile no'}>
          <Input
            inputMode="tel"
            value={number}
            maxLength={18}
            autoFocus={!contacts.mobile}
            placeholder="10-digit mobile no"
            aria-invalid={number && badNumber ? 'true' : undefined}
            onChange={(event) => setNumber(event.target.value)}
            required
          />
          {number && badNumber && <span className="tw:text-[11px] tw:text-destructive">Type a 10-digit mobile no</span>}
        </FormField>
        <FormField label="Message">
          <Textarea rows={3} value={caption} maxLength={1000} onChange={(event) => setCaption(event.target.value)} />
        </FormField>
        <Attachments files={files} />
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="success" disabled={!connected || badNumber || sending} disabledHint={hint}>
          {sending ? <LoaderCircle className="tw:animate-spin" /> : <Send />} Send on WhatsApp
        </Button>
      </DialogFooter>
    </form>
  )
}

/**
 * Sends mailbox documents on: request = null | { mode: 'mail' | 'whatsapp', files, beNo, recordType, contacts }.
 * contacts: { agentName, email, mobile } fill the CC / number; kindLabel names the document kinds.
 */
export default function MailShareDialog({ request, kindLabel, onClose }) {
  const isMail = request?.mode === 'mail'
  const Icon = isMail ? Mail : MessageCircle
  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={isMail ? 'tw:sm:max-w-2xl' : 'tw:sm:max-w-lg'}>
        <DialogHeader>
          <DialogTitle className="tw:flex tw:items-center tw:gap-1.5">
            <Icon className="tw:size-4" /> {isMail ? 'Send by e-mail' : 'Share on WhatsApp'}
          </DialogTitle>
          <DialogDescription>
            {request?.beNo ? `${numberLabelOf(request.recordType)} ${request.beNo}` : 'Mailbox documents'}
            {request?.contacts?.agentName ? ` · ${request.contacts.agentName}` : ''}
          </DialogDescription>
        </DialogHeader>
        {request &&
          (isMail ? (
            <ComposeMail {...request} kindLabel={kindLabel} onClose={onClose} />
          ) : (
            <WhatsAppShare {...request} kindLabel={kindLabel} onClose={onClose} />
          ))}
      </DialogContent>
    </Dialog>
  )
}
