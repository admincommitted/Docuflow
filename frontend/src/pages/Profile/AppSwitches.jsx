import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { DateInput, NumberInput, Skeleton, Switch } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchAppSettings, saveAppSettings } from './profileApi'

const SOURCE_TEXT = { env: 'from the server .env', default: 'default' }

/** One switch / number / date: saved as soon as it is changed (a number or date when the box is left). */
function SettingLine({ setting, busy, locked, onSave }) {
  const [draft, setDraft] = useState(String(setting.value ?? ''))
  const commit = () => {
    if (draft === String(setting.value ?? '')) return
    onSave(setting.name, setting.type === 'number' ? Number(draft) : draft)
  }

  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:border-b tw:border-border tw:py-2 tw:last:border-b-0 tw:md:flex-row tw:md:items-center">
      <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
        <span className="tw:text-xs tw:font-semibold">
          {setting.label}
          {setting.source !== 'settings' && (
            <span className="tw:ml-1.5 tw:font-normal tw:text-muted-foreground">· {SOURCE_TEXT[setting.source]}</span>
          )}
        </span>
        <span className="tw:text-[11px] tw:text-muted-foreground">{setting.hint}</span>
        {setting.status && <span className="tw:text-[11px] tw:font-medium">{setting.status}</span>}
      </div>
      <div className="tw:flex tw:w-44 tw:shrink-0 tw:items-center tw:gap-2">
        {setting.type === 'switch' ? (
          <Switch
            checked={Boolean(setting.value)}
            disabled={busy || locked}
            aria-label={setting.label}
            onCheckedChange={(on) => onSave(setting.name, on)}
          />
        ) : setting.type === 'number' ? (
          <NumberInput
            className="tw:w-20"
            decimals={0}
            value={draft}
            disabled={busy || locked}
            aria-label={setting.label}
            onValueChange={setDraft}
            onBlur={commit}
            onKeyDown={(event) => event.key === 'Enter' && commit()}
          />
        ) : (
          <DateInput
            value={draft}
            disabled={busy || locked}
            onValueChange={(ymd) => {
              setDraft(ymd || '')
              if ((ymd || '') !== String(setting.value || '')) onSave(setting.name, ymd || '')
            }}
          />
        )}
        {busy && <LoaderCircle className="tw:size-4 tw:animate-spin tw:text-muted-foreground" />}
      </div>
    </div>
  )
}

/** Settings > Switches (admin): the company-wide on / off switches that used to be in backend/.env. */
export default function AppSwitches() {
  const [data, setData] = useState(null)
  const [saving, setSaving] = useState('')

  useEffect(() => {
    let live = true
    fetchAppSettings()
      .then((fresh) => live && setData(fresh))
      .catch((error) => live && setData({ ready: false, settings: [], error: errorMessage(error) }))
    return () => {
      live = false
    }
  }, [])

  const save = async (name, value) => {
    setSaving(name)
    try {
      setData(await saveAppSettings({ [name]: value }))
      notify.success('Saved', { description: 'It works from now on, no restart needed.' })
    } catch (error) {
      notify.error('Not saved', { description: errorMessage(error) })
    } finally {
      setSaving('')
    }
  }

  if (!data) return <Skeleton className="tw:h-32" />
  const groups = [...new Set(data.settings.map((setting) => setting.group))]

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      {data.error && <p className="tw:m-0 tw:text-[12px] tw:text-destructive">{data.error}</p>}
      {!data.ready && !data.error && (
        <p className="tw:m-0 tw:rounded-md tw:bg-muted/50 tw:p-2 tw:text-[12px]">
          The settings table is not set up on this server yet, so these show the .env values and cannot be changed here.
        </p>
      )}
      {groups.map((group) => (
        <div key={group}>
          <h4 className="tw:m-0 tw:mb-0.5 tw:text-[12px] tw:font-semibold tw:text-primary">{group}</h4>
          {data.settings
            .filter((setting) => setting.group === group)
            .map((setting) => (
              <SettingLine
                key={`${setting.name}:${setting.value}`}
                setting={setting}
                busy={saving === setting.name}
                locked={!data.ready}
                onSave={save}
              />
            ))}
        </div>
      ))}
    </div>
  )
}
