import { useEffect, useState } from 'react'
import { LoaderCircle, MessageCircle, Unlink } from 'lucide-react'
import { Button, Skeleton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchWhatsappLink, linkWhatsapp, unlinkWhatsapp } from './profileApi'

const WAIT_STATES = ['starting', 'qr', 'connecting']
const STATE_TEXT = {
  starting: 'Opening WhatsApp Web…',
  connecting: 'Linking, please wait…',
}

const Note = ({ children }) => <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">{children}</p>

/** Settings > WhatsApp (admin only): link the company number by QR; Import / Export then send files to agents. */
export default function WhatsappSettings() {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(false)

  // while it is linking the QR changes and then turns "connected": read again every 2 s
  useEffect(() => {
    let live = true
    let timer = null
    const read = async () => {
      try {
        const fresh = await fetchWhatsappLink()
        if (!live) return
        setState(fresh)
        if (WAIT_STATES.includes(fresh.status)) timer = setTimeout(read, 2000)
      } catch (error) {
        if (live) setState({ enabled: false, error: errorMessage(error) })
      }
    }
    read()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [busy])

  const run = async (action, failTitle) => {
    setBusy(true)
    try {
      setState(await action())
    } catch (error) {
      notify.error(failTitle, { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }
  const connect = (force = false) => run(() => linkWhatsapp(force), 'WhatsApp not linked')
  const unlink = () => run(unlinkWhatsapp, 'WhatsApp not unlinked')

  if (!state) return <Skeleton className="tw:h-40 tw:max-w-md" />

  return (
    <div className="tw:flex tw:max-w-xl tw:flex-col tw:gap-3">
      <div>
        <h3 className="tw:m-0 tw:text-sm tw:font-semibold">Company WhatsApp</h3>
        <Note>
          Link the company number once. Then the WhatsApp button in Import / Export mail documents sends the file
          straight to the agent.
        </Note>
      </div>

      {!state.enabled ? (
        <div className="tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:p-3">
          <Note>WhatsApp sending is off. Switch on "WhatsApp sending" in Switches below.</Note>
          {state.error && <p className="tw:m-0 tw:text-[11px] tw:text-destructive">{state.error}</p>}
        </div>
      ) : state.status === 'connected' ? (
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:rounded-md tw:border tw:border-border tw:p-3">
          <span className="tw:size-2.5 tw:rounded-full tw:bg-[#25D366]" />
          <div className="tw:flex tw:flex-1 tw:flex-col">
            <span className="tw:text-[13px] tw:font-semibold">Linked: +{state.number}</span>
            <Note>Files to agents go from this number.</Note>
          </div>
          <Button variant="outline" size="sm" disabled={busy} disabledHint="Please wait" onClick={unlink}>
            <Unlink /> Unlink
          </Button>
        </div>
      ) : state.status === 'qr' && state.qr ? (
        <div className="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-border tw:p-3 tw:text-center">
          <img src={state.qr} alt="WhatsApp QR code" className="tw:size-56 tw:rounded-md tw:bg-white tw:p-1" />
          <Note>On the company phone: WhatsApp → Settings → Linked devices → Link a device, then scan.</Note>
        </div>
      ) : WAIT_STATES.includes(state.status) ? (
        <div className="tw:flex tw:flex-col tw:items-start tw:gap-2 tw:rounded-md tw:border tw:border-border tw:p-3">
          <p className="tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:text-[12px]">
            <LoaderCircle className="tw:size-4 tw:animate-spin" /> {STATE_TEXT[state.status]}
          </p>
          {state.status === 'starting' && (
            <button
              type="button"
              className="tw:cursor-pointer tw:text-[11px] tw:text-primary tw:hover:underline"
              onClick={() => connect(true)}
            >
              Taking long? Start again
            </button>
          )}
        </div>
      ) : (
        <div className="tw:flex tw:flex-col tw:items-start tw:gap-2 tw:rounded-md tw:border tw:border-border tw:p-3">
          <Note>Not linked.</Note>
          {state.error && <p className="tw:m-0 tw:text-[11px] tw:text-destructive">{state.error}</p>}
          <Button variant="success" size="sm" disabled={busy} disabledHint="Please wait" onClick={() => connect()}>
            <MessageCircle /> Link WhatsApp
          </Button>
        </div>
      )}
    </div>
  )
}
