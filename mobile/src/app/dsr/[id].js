import { useState } from 'react'
import { Pressable, Switch, TextInput, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Flame, Lock, LockOpen, Send } from 'lucide-react-native'
import Text from '../../components/Text'
import StackScreen from '../../components/StackScreen'
import StatusPicker from '../../components/StatusPicker'
import { Badge, ErrorBox, Loading } from '../../components/bits'
import { Button, Card, ConfirmDialog, SectionTitle } from '../../components/ui'
import { dsrApi, historyQuery, statusesQuery } from '../../api/dsr'
import { dmy } from '../../lib/dates'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

const MAX_TEXT = 350

function Toggle({ label, hint, value, onChange }) {
  const { colors } = useTheme()
  return (
    <View className="mt-3 flex-row items-center gap-3">
      <View className="flex-1">
        <Text className="text-sm">{label}</Text>
        {hint ? <Text className="text-[11px] text-muted">{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.line }}
        thumbColor="#ffffff"
        activeThumbColor="#ffffff"
      />
    </View>
  )
}

/** One DSR: today's update (status step + text), priority, close / reopen, and the whole history, newest first. */
export default function DsrDetail() {
  const { id } = useLocalSearchParams()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const canUpdate = canOpen(pages, 'dsr-review')
  const canReopen = canOpen(pages, 'dsr-close')

  const query = useQuery(historyQuery(id))
  const dsr = query.data
  const statuses = useQuery(statusesQuery(dsr?.recordType))

  const [picking, setPicking] = useState(false)
  const [step, setStep] = useState(null) // the picked status { step, text }
  const [text, setText] = useState('')
  const [otherStatus, setOtherStatus] = useState('') // the status written by hand when "Other" is picked
  const [priority, setPriority] = useState(null) // null = keep the DSR's own
  const [allowBack, setAllowBack] = useState(false)
  const [notice, setNotice] = useState(null)
  const [ask, setAsk] = useState(null) // { kind: 'close' | 'force' | 'reopen', message }

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['dsr-history', String(id)] })
    queryClient.invalidateQueries({ queryKey: ['dsr'] })
    queryClient.invalidateQueries({ queryKey: ['job'] })
  }

  const update = useMutation({
    mutationFn: () =>
      dsrApi.updateStatus(id, {
        statusStep: step.other ? null : step.step,
        otherStatus: step.other ? otherStatus.trim() : null,
        text: text.trim(),
        isPriority: priority ?? dsr.isPriority,
        allowBack,
      }),
    onSuccess: (answer) => {
      setNotice({ tone: 'ok', text: answer.message || 'Status updated' })
      setStep(null)
      setText('')
      setOtherStatus('')
      setPriority(null)
      setAllowBack(false)
      refresh()
    },
    onError: (error) => setNotice({ tone: 'error', text: error.message }),
  })

  const closing = useMutation({
    mutationFn: (kind) => (kind === 'reopen' ? dsrApi.reopen(id) : dsrApi.close(id, kind === 'force')),
    onSuccess: (answer, kind) => {
      // the server asks first when the release date is empty
      if (answer.data?.closed === false) {
        setAsk({ kind: 'force', message: answer.data.warning })
        return
      }
      setAsk(null)
      setNotice({ tone: 'ok', text: answer.message || (kind === 'reopen' ? 'DSR reopened' : 'DSR closed') })
      refresh()
    },
    onError: (error) => {
      setAsk(null)
      setNotice({ tone: 'error', text: error.message })
    },
  })

  const goesBack = step && !step.other && dsr?.statusStep != null && step.step < dsr.statusStep
  const missing = !step
    ? 'Pick a status'
    : step.other && !otherStatus.trim()
      ? 'Write the status'
      : !text.trim() ? "Write today's update" : goesBack && !allowBack ? 'Turn on "Go back a step"' : null
  const label = dsr?.recordType === 'Export' ? 'SB' : 'BE'
  const entries = dsr ? [...dsr.entries].reverse() : []

  return (
    <StackScreen
      title="DSR Status & History"
      subtitle={dsr ? [`${label} ${dsr.boeNo || dsr.jobId}`, dmy(dsr.boeDate), dsr.importer].filter(Boolean).join(' · ') : ''}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
    >
      {query.isLoading ? (
        <Loading label="Loading the DSR…" kind="detail" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          <Card>
            <View className="flex-row flex-wrap gap-1.5">
              {dsr.isOpen ? <Badge label="Open" tone="primary" /> : <Badge label="Closed" icon={Lock} />}
              <Badge label={dsr.recordType || '—'} />
              {dsr.isPriority ? <Badge label="Priority" tone="red" icon={Flame} /> : null}
              {dsr.jobId ? <Badge label={`Job ${dsr.jobId}`} /> : null}
            </View>
            <Text className="mt-2 text-sm font-semibold">{dsr.boeStatus || entries[0]?.text || 'No status yet'}</Text>
            {dsr.statusStep != null ? <Text className="text-xs text-muted">Step {dsr.statusStep}</Text> : null}
            {dsr.durationText ? <Text className="mt-1 text-xs text-primary">{dsr.durationText}</Text> : null}
          </Card>

          {notice ? (
            <Pressable onPress={() => setNotice(null)} className="mt-3 rounded-xl bg-soft px-3 py-2">
              <Text className={`text-sm ${notice.tone === 'error' ? 'text-red-600' : 'text-primary'}`}>{notice.text}</Text>
            </Pressable>
          ) : null}

          {dsr.isOpen && canUpdate ? (
            <>
              <SectionTitle>{"Today's update"}</SectionTitle>
              <Card>
                <Pressable
                  onPress={() => setPicking(true)}
                  disabled={!statuses.data}
                  className="min-h-11 flex-row items-center gap-2 rounded-xl border border-line px-3 py-2"
                >
                  <Text className={`flex-1 text-sm ${step ? '' : 'text-muted'}`} numberOfLines={2}>
                    {step ? (step.other ? 'Other (write it below)' : `${step.step}. ${step.text}`) : statuses.isLoading ? 'Loading statuses…' : 'Pick a status'}
                  </Text>
                  <ChevronDown size={18} color={colors.muted} />
                </Pressable>
                {step?.other ? (
                  <TextInput
                    value={otherStatus}
                    onChangeText={(value) => setOtherStatus(value.slice(0, 100))}
                    placeholder="Status (e.g. Waiting for importer's papers)"
                    placeholderTextColor={colors.muted}
                    autoFocus
                    className="mt-2 h-11 rounded-xl border border-primary px-3 text-sm text-ink"
                    style={{ outlineStyle: 'none' }}
                  />
                ) : null}
                <TextInput
                  value={text}
                  onChangeText={(value) => setText(value.slice(0, MAX_TEXT))}
                  placeholder="What happened today"
                  placeholderTextColor={colors.muted}
                  multiline
                  className="mt-2 min-h-20 rounded-xl border border-line px-3 py-2 text-sm text-ink"
                  style={{ textAlignVertical: 'top', outlineStyle: 'none' }}
                />
                <Text className="mt-1 text-right text-[11px] text-muted">
                  {text.length}/{MAX_TEXT}
                </Text>
                <Toggle
                  label="Priority"
                  hint="Shows first in everyone's plan"
                  value={priority ?? dsr.isPriority}
                  onChange={setPriority}
                />
                {goesBack ? (
                  <Toggle
                    label="Go back a step"
                    hint={`The DSR is at step ${dsr.statusStep}; this sets an earlier one`}
                    value={allowBack}
                    onChange={setAllowBack}
                  />
                ) : null}
                <Button
                  title="Save update"
                  icon={Send}
                  className="mt-4"
                  loading={update.isPending}
                  disabled={Boolean(missing)}
                  disabledHint={missing}
                  onPress={() => update.mutate()}
                />
              </Card>
            </>
          ) : null}

          <SectionTitle>History ({entries.length})</SectionTitle>
          <Card className="py-2">
            {entries.length ? (
              entries.map((entry, index) => (
                <View key={`${entry.at}-${index}`} className={`py-2 ${index ? 'border-t border-line' : ''}`}>
                  <Text className="text-sm">{entry.text}</Text>
                  <Text className="text-[11px] text-muted">{[entry.by, entry.at].filter(Boolean).join(' · ')}</Text>
                </View>
              ))
            ) : (
              <Text className="py-2 text-sm text-muted">No updates yet</Text>
            )}
          </Card>

          {dsr.isOpen && canUpdate ? (
            <Button
              title="Close DSR"
              variant="outline"
              icon={Lock}
              className="mt-5"
              onPress={() => setAsk({ kind: 'close', message: 'It leaves the open list. It can be reopened later.' })}
            />
          ) : null}
          {!dsr.isOpen ? (
            <Button
              title="Reopen DSR"
              variant="outline"
              icon={LockOpen}
              className="mt-5"
              disabled={!canReopen}
              disabledHint={canReopen ? null : 'Only users with Close DSR rights can reopen'}
              onPress={() => setAsk({ kind: 'reopen', message: 'It comes back to the open list.' })}
            />
          ) : null}
        </>
      )}

      <StatusPicker
        open={picking}
        statuses={statuses.data ?? []}
        current={dsr?.statusStep}
        value={step?.other ? 'other' : step?.step}
        onPick={(picked) => {
          setStep(picked)
          // the status text is the usual update: start from it, the user can add to it
          if (!picked.other && !text.trim()) setText(picked.text.slice(0, MAX_TEXT))
          setPicking(false)
        }}
        onClose={() => setPicking(false)}
      />
      <ConfirmDialog
        open={Boolean(ask)}
        title={ask?.kind === 'reopen' ? 'Reopen this DSR?' : 'Close this DSR?'}
        message={ask?.message}
        confirmLabel={ask?.kind === 'reopen' ? 'Reopen' : ask?.kind === 'force' ? 'Close anyway' : 'Close'}
        danger={ask?.kind !== 'reopen'}
        loading={closing.isPending}
        onConfirm={() => closing.mutate(ask.kind)}
        onCancel={() => setAsk(null)}
      />
    </StackScreen>
  )
}
