import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CircleAlert, Mail, Paperclip } from 'lucide-react'
import { Badge, Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { agoText } from './agoText'

const FIRST_SHOWN = 4

const dayOf = (iso) =>
  new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
const nameOf = (person) => person?.name || person?.address || '—'
const listOf = (people) => people.map((person) => person.name || person.address).join(', ')

/** One mail on the timeline: who → whom, subject, the new text (folded when long), files, where it was found. */
function TimelineMail({ mail, fromAgent }) {
  const [full, setFull] = useState(false)
  const long = mail.text.length > 420 || mail.text.split('\n').length > 7
  const Icon = fromAgent ? ArrowDownLeft : ArrowUpRight

  return (
    <li className="tw:relative tw:pb-3 tw:pl-6">
      <span
        className={cn(
          'tw:absolute tw:top-1 tw:left-0 tw:flex tw:size-[18px] tw:items-center tw:justify-center tw:rounded-full tw:text-white',
          fromAgent ? 'tw:bg-sky-600' : 'tw:bg-emerald-600',
        )}
      >
        <Icon className="tw:size-3" />
      </span>
      <div className="tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-0.5">
          <span className="tw:text-[13px] tw:font-semibold">{nameOf(mail.from)}</span>
          <Badge variant="outline" className="tw:text-[10px]">
            {fromAgent ? 'Agent' : 'Our side'}
          </Badge>
          <span className="tw:ml-auto tw:text-[11px] tw:text-muted-foreground">{timeOf(mail.date)}</span>
        </div>
        <div className="tw:text-[11px] tw:text-muted-foreground">
          {mail.from?.address && <span>{mail.from.address}</span>}
          {mail.to.length > 0 && <span> → {listOf(mail.to)}</span>}
          {mail.cc.length > 0 && <span> · CC {listOf(mail.cc)}</span>}
        </div>
        <p className="tw:m-0 tw:mt-1 tw:text-[12px] tw:font-medium">{mail.subject}</p>
        {mail.text && (
          <div
            className={cn(
              'tw:mt-1 tw:text-[12px] tw:leading-relaxed tw:whitespace-pre-wrap tw:text-foreground/90',
              long && !full && 'tw:line-clamp-6',
            )}
          >
            {mail.text}
          </div>
        )}
        {long && (
          <button
            type="button"
            className="tw:cursor-pointer tw:text-[11px] tw:text-primary tw:hover:underline"
            onClick={() => setFull((value) => !value)}
          >
            {full ? 'Show less' : 'Read more'}
          </button>
        )}
        {(mail.files.length > 0 || mail.mailboxes.length > 0) && (
          <div className="tw:mt-1.5 tw:flex tw:flex-wrap tw:items-center tw:gap-1">
            {mail.files.map((name) => (
              <span
                key={name}
                className="tw:flex tw:max-w-56 tw:items-center tw:gap-1 tw:rounded tw:bg-muted tw:px-1.5 tw:py-0.5 tw:text-[10px]"
              >
                <Paperclip className="tw:size-3 tw:shrink-0" /> <span className="tw:truncate">{name}</span>
              </span>
            ))}
            <span className="tw:ml-auto tw:flex tw:items-center tw:gap-1 tw:text-[10px] tw:text-muted-foreground">
              <Mail className="tw:size-3" /> {mail.mailboxes.join(', ')}
            </span>
          </div>
        )}
      </div>
    </li>
  )
}

/** The shipment's mails as one timeline, newest first, grouped by day; the first 4, then "show more". */
export default function ConversationTimeline({ data }) {
  const [showAll, setShowAll] = useState(false)
  const agentEmail = data.agent?.email?.toLowerCase() || ''
  const shown = showAll ? data.messages : data.messages.slice(0, FIRST_SHOWN)
  const sync = data.sync || { mailboxes: [] }
  const failed = sync.mailboxes.filter((box) => box.error)
  const syncedAt = sync.mailboxes
    .map((box) => box.syncedAt)
    .filter(Boolean)
    .sort()[0]

  // day headings: a new one when the date changes
  const groups = []
  for (const mail of shown) {
    const day = dayOf(mail.date)
    if (groups.at(-1)?.day !== day) groups.push({ day, mails: [] })
    groups.at(-1).mails.push(mail)
  }

  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-3 tw:gap-y-1 tw:rounded-md tw:bg-muted/50 tw:px-2.5 tw:py-1.5 tw:text-[12px]">
        <span>
          <b>BE / SB</b> {data.beNo}
        </span>
        <span>
          <b>Agent</b> {data.agent?.name || '—'}
          {agentEmail && <span className="tw:text-muted-foreground"> ({agentEmail})</span>}
        </span>
        <span className="tw:ml-auto tw:text-muted-foreground">
          {data.messages.length} mail{data.messages.length === 1 ? '' : 's'} · mailboxes read {agoText(syncedAt)}
        </span>
      </div>
      {!agentEmail && (
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          The agent has no e-mail saved, so every mail with this BE / SB no is shown.
        </p>
      )}
      {failed.map((box) => (
        <p key={box.email} className="tw:m-0 tw:flex tw:items-center tw:gap-1 tw:text-[11px] tw:text-destructive">
          <CircleAlert className="tw:size-3.5" /> {box.email}: {box.error}
        </p>
      ))}

      {data.messages.length === 0 ? (
        <div className="tw:rounded-md tw:border tw:border-dashed tw:border-border tw:p-4 tw:text-center tw:text-[12px] tw:text-muted-foreground">
          {!data.ready
            ? 'The e-mail conversation is not set up on this server yet.'
            : !sync.isOn
              ? 'Mailboxes are not being read on this server (the office server reads them every few minutes).'
              : `No mails found for this BE / SB no${agentEmail ? ' with this agent' : ''} yet. Mailboxes are read every ${sync.minutes} min.`}
        </div>
      ) : (
        <div className="tw:max-h-[58vh] tw:overflow-y-auto tw:pr-1">
          {groups.map((group) => (
            <section key={group.day}>
              <h4 className="tw:sticky tw:top-0 tw:z-10 tw:m-0 tw:bg-background tw:py-1 tw:text-[11px] tw:font-semibold tw:text-muted-foreground">
                {group.day}
              </h4>
              <ol className="tw:m-0 tw:list-none tw:border-l-2 tw:border-border tw:pl-0 tw:[margin-left:8px]">
                {group.mails.map((mail) => (
                  <TimelineMail
                    key={mail.id}
                    mail={mail}
                    fromAgent={Boolean(agentEmail) && mail.from?.address === agentEmail}
                  />
                ))}
              </ol>
            </section>
          ))}
          {data.messages.length > FIRST_SHOWN && (
            <Button size="sm" variant="outline" className="tw:w-full" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Show the last 4 only' : `Show ${data.messages.length - FIRST_SHOWN} older mails`}
            </Button>
          )}
        </div>
      )}

      {data.saved && (
        <details className="tw:rounded-md tw:border tw:border-border tw:px-2.5 tw:py-1.5 tw:text-[12px]">
          <summary className="tw:cursor-pointer tw:text-muted-foreground">
            Mail saved by the old app: {data.saved.subject}
          </summary>
          <div className="tw:mt-1 tw:max-h-60 tw:overflow-y-auto tw:whitespace-pre-wrap">{data.saved.body}</div>
        </details>
      )}
    </div>
  )
}
