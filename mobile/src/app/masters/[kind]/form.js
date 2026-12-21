import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, KeyRound, Power, Save, Trash2 } from 'lucide-react-native'
import StackScreen from '../../../components/StackScreen'
import Text from '../../../components/Text'
import { ErrorBox, Facts, Loading, Problem } from '../../../components/bits'
import { Button, Card, ConfirmDialog, SectionTitle } from '../../../components/ui'
import { agentQuery, masterListQuery, mastersApi, optionQueries } from '../../../api/masters'
import { mastersFor, twinNote } from '../../../masters/catalogue'
import MasterField, { labelOf } from '../../../masters/MasterFields'
import AgentExtras from '../../../masters/AgentExtras'
import { oneFileOf } from '../../../lib/files'
import { dmy } from '../../../lib/dates'
import { canOpen, useSessionStore } from '../../../store/sessionStore'

/** the row being edited: from the lists already on the phone, else the master's list is loaded */
function useEditingRow(master, id) {
  const queryClient = useQueryClient()
  const cached = useMemo(() => {
    if (!master || !id) return null
    for (const [, rows] of queryClient.getQueriesData({ queryKey: ['masters', master.key] })) {
      const found = Array.isArray(rows) && rows.find((row) => String(row.id) === String(id))
      if (found) return found
    }
    return null
  }, [master, id, queryClient])
  const fallback = useQuery({
    ...masterListQuery(master ?? { key: '' }, master?.params?.({})),
    enabled: Boolean(master && id && !cached),
  })
  const row = cached ?? fallback.data?.find((item) => String(item.id) === String(id)) ?? null
  return { row, loading: Boolean(id && !cached && fallback.isLoading), error: fallback.error }
}

const formOf = (master, row, newFrom) =>
  row
    ? {
        ...master.empty,
        ...Object.fromEntries(Object.keys(master.empty).map((key) => [key, row[key] ?? master.empty[key]])),
        ...(master.fromRow?.(row) ?? {}),
      }
    : { ...master.empty, ...newFrom }

function MasterForm({ master, row, newFrom }) {
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const me = useSessionStore((state) => state.user)
  const editing = row
  const [form, setForm] = useState(() => formOf(master, row, newFrom))
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState(null)
  const { added } = useLocalSearchParams()
  const [notice, setNotice] = useState(added ? 'Agent added. Now add its addresses and KYC files below.' : null)
  const [ask, setAsk] = useState(null) // 'active' | 'delete'
  const [busy, setBusy] = useState(false)

  const needs = master.needs ?? []
  const optionResults = useQueries({ queries: needs.map((name) => optionQueries[name]) })
  const options = Object.fromEntries(needs.map((name, index) => [name, optionResults[index].data]))
  const rows = queryClient.getQueryData(masterListQuery(master, master.params?.(form)).queryKey) ?? []
  const twin = twinNote(master, rows, form, editing?.id)

  const set = (field) => (value) =>
    setForm((current) => {
      const next = { ...current, [field.name]: value }
      return { ...next, ...(field.then?.(next, value, editing) ?? {}) }
    })

  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ['masters'] })
    queryClient.invalidateQueries({ queryKey: ['lookups'] })
  }

  const save = async () => {
    const wrong = master.check(form, editing)
    if (wrong) return setProblem(wrong)
    setSaving(true)
    setProblem(null)
    try {
      if (master.key === 'company-docs') {
        const { file, ...document } = form
        await mastersApi.saveCompanyDoc(editing?.id, document, await oneFileOf(file))
      } else {
        const body = master.toBody ? master.toBody(form) : form
        const answer = editing ? await mastersApi.update(master.url, editing.id, body) : await mastersApi.create(master.url, body)
        // a new agent stays open, so its addresses and KYC can be added
        if (master.key === 'agents' && !editing && answer?.id) {
          refreshLists()
          router.replace({ pathname: '/masters/agents/form', params: { id: String(answer.id), added: '1' } })
          return
        }
      }
      refreshLists()
      router.back()
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async () => {
    setBusy(true)
    try {
      await mastersApi.setActive(master.url, editing.id, !editing.active)
      refreshLists()
      router.back()
    } catch (failure) {
      setProblem(failure.message)
      setAsk(null)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await mastersApi.remove(master.url, editing.id)
      refreshLists()
      router.back()
    } catch (failure) {
      setProblem(failure.message)
      setAsk(null)
    } finally {
      setBusy(false)
    }
  }

  const name = editing ? master.card(editing).title : null
  const isMe = master.key === 'users' && editing && me && editing.id === me.id
  const canPermit = master.key === 'users' && editing && canOpen(pages, 'master-user-permission')

  return (
    <StackScreen
      title={editing ? `Edit ${master.one ?? master.title}` : `Add ${master.one ?? master.title}`}
      subtitle={name ?? (master.key === 'users' ? 'A new login for Ubiq 360' : master.note)}
    >
      {notice ? (
        <View className="mb-2 mt-1 flex-row items-center gap-2 rounded-xl border border-green-600/30 bg-green-600/10 px-3 py-2">
          <CircleCheck size={16} color="#16a34a" />
          <Text className="flex-1 text-sm">{notice}</Text>
        </View>
      ) : null}

      {master.canEdit ? (
        <View className="mt-1">
          {master.fields.map((field) => {
            const label = labelOf(field, editing)
            const fieldOptions = field.options?.(options, form, editing?.id, editing) ?? []
            return (
              <MasterField
                key={field.name}
                field={field}
                label={label}
                value={form[field.name]}
                onChange={set(field)}
                options={fieldOptions}
                note={twin?.field === field.name ? twin.text : null}
                onError={setProblem}
              />
            )
          })}
          {problem ? <Problem text={problem} /> : null}
          <Button
            className="mt-2"
            title={editing ? `Save ${(master.one ?? master.title).toLowerCase()}` : `Add ${(master.one ?? master.title).toLowerCase()}`}
            icon={Save}
            loading={saving}
            onPress={save}
          />
          {editing && master.key === 'users' ? (
            <Text className="mt-1 text-center text-xs text-muted">Leave the passwords blank to keep them.</Text>
          ) : null}
        </View>
      ) : (
        <Card className="mt-1">
          <Facts
            items={master.fields
              .filter((field) => !['password', 'file'].includes(field.type))
              .map((field) => {
                const value = form[field.name]
                const shown =
                  field.type === 'switch'
                    ? value
                      ? 'Yes'
                      : 'No'
                    : field.type === 'date'
                      ? dmy(value)
                      : field.type === 'select'
                        ? (field.options?.(options, form, editing?.id, editing) ?? []).find((option) => option.value === value)?.label ?? value
                        : Array.isArray(value)
                          ? value.join(', ')
                          : value
                return [labelOf(field, editing).replace(' *', ''), shown, 'full']
              })}
          />
          <Text className="mt-3 text-xs text-muted">View only: ask the admin for the {master.title} page to change it.</Text>
          {problem ? <Problem text={problem} /> : null}
        </Card>
      )}

      {canPermit ? (
        <Button
          className="mt-3"
          variant="outline"
          icon={KeyRound}
          title="Permissions"
          onPress={() => router.push(`/masters/permissions/${editing.id}`)}
        />
      ) : null}

      {master.key === 'agents' && editing ? (
        <AgentExtras agentId={editing.id} canEdit={master.canEdit} onNotice={setNotice} />
      ) : null}

      {editing && master.canEdit && (master.activeToggle || master.canDelete) ? (
        <>
          <SectionTitle>More</SectionTitle>
          {master.activeToggle ? (
            <Button
              variant={editing.active ? 'danger' : 'outline'}
              icon={Power}
              title={editing.active ? `Disable this ${(master.one ?? master.title).toLowerCase()}` : `Enable this ${(master.one ?? master.title).toLowerCase()}`}
              disabled={isMe}
              disabledHint={isMe ? 'You cannot disable your own login' : null}
              onPress={() => setAsk('active')}
            />
          ) : null}
          {master.canDelete ? (
            <Button className="mt-2" variant="danger" icon={Trash2} title="Delete this document" onPress={() => setAsk('delete')} />
          ) : null}
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(ask)}
        title={
          ask === 'delete'
            ? 'Delete this document?'
            : editing?.active
              ? `Disable ${name}?`
              : `Enable ${name}?`
        }
        message={
          ask === 'delete'
            ? 'The document and its file are removed from the list.'
            : editing?.active
              ? 'It stays in the list as Inactive and is no longer offered in other pages.'
              : 'It is offered in other pages again.'
        }
        confirmLabel={ask === 'delete' ? 'Delete' : editing?.active ? 'Disable' : 'Enable'}
        danger={ask === 'delete' || editing?.active}
        loading={busy}
        onConfirm={ask === 'delete' ? remove : toggleActive}
        onCancel={() => setAsk(null)}
      />
    </StackScreen>
  )
}

/** Add / edit one row of a master (?id= edits); view only without the master's own page. */
export default function MasterFormScreen() {
  const { kind, id, recordType } = useLocalSearchParams()
  const pages = useSessionStore((state) => state.pages)
  const master = mastersFor(pages).find((item) => item.key === kind)
  const listed = useEditingRow(master, id)
  // an agent's aliases come only with its own detail, so its form waits for that (else a save would drop them)
  const detail = useQuery({ ...agentQuery(id), enabled: Boolean(master?.key === 'agents' && id) })
  const isAgent = master?.key === 'agents'
  const row = isAgent ? (detail.data ? { ...listed.row, ...detail.data } : null) : listed.row
  const loading = isAgent ? detail.isLoading : listed.loading
  const error = isAgent ? detail.error : listed.error
  // a new Status step starts with the record type of the list it came from
  const newFrom = master?.newFrom?.({ recordType }) ?? {}

  if (!master) {
    return (
      <StackScreen title="Masters">
        <ErrorBox message="This master is not open for you." />
      </StackScreen>
    )
  }
  if (id && !row) {
    return (
      <StackScreen title={`Edit ${master.title}`}>
        {loading ? <Loading kind="detail" /> : <ErrorBox message={error?.message || 'Not found. It may have been removed.'} onRetry={() => router.back()} />}
      </StackScreen>
    )
  }
  return <MasterForm key={id ?? 'new'} master={master} row={row} newFrom={newFrom} />
}
