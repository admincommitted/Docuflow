import { useMemo, useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, IndianRupee, Lock, Package, Plus, Send, StickyNote, Ticket } from 'lucide-react-native'
import Text from '../../../components/Text'
import StackScreen from '../../../components/StackScreen'
import SelectField from '../../../components/SelectField'
import DateField from '../../../components/DateField'
import FilePicker from '../../../components/FilePicker'
import ExpenseLine from '../../../components/ExpenseLine'
import { ErrorBox, Facts, Loading } from '../../../components/bits'
import { Button, Card, ConfirmDialog, Field, HeaderButton, Segmented, SectionTitle } from '../../../components/ui'
import { workFileQuery } from '../../../api/work'
import { summaryQuery } from '../../../api/jobs'
import { createApi } from '../../../api/create'
import { dmy, todayIso } from '../../../lib/dates'
import { shortMoney } from '../../../lib/format'
import { useTheme } from '../../../theme/ThemeProvider'

const AMOUNT = /^\d+(\.\d{1,2})?$/
const emptyLine = () => ({ chargeId: '', amount: '', paymode: 'Receipted', date: todayIso(), narration: '', directorApproval: false })
const sum = (lines) => lines.reduce((total, line) => total + (Number(line.amount) || 0), 0)

/**
 * Expenses of one job on the phone: add a line (charge, amount, date, receipt photo) and send the saved
 * lines for approval. Same rules as the web Expense Filling; editing / deleting a line stays on the web.
 */
export default function ExpenseScreen() {
  const { type, id } = useLocalSearchParams()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const query = useQuery(workFileQuery(type, id))
  const data = query.data
  const job = data?.shipment
  const [line, setLine] = useState(emptyLine)
  const [docketNo, setDocketNo] = useState(null) // null: the job's own docket
  const [receipts, setReceipts] = useState([])
  const [busy, setBusy] = useState(null)
  const [notice, setNotice] = useState(null)
  const [asking, setAsking] = useState(false)

  const chargeOptions = useMemo(
    () => (data?.charges ?? []).map((charge) => ({ value: String(charge.id), label: charge.label })),
    [data],
  )
  const charge = data?.charges.find((item) => String(item.id) === line.chargeId)
  const lines = (data?.expenses ?? []).filter((item) => item.stage !== 'deleted')
  const saved = lines.filter((item) => item.stage === 'saved')
  const docket = docketNo ?? job?.docketNo ?? ''
  const set = (name) => (value) => setLine((current) => ({ ...current, [name]: value }))

  const lock = !data
    ? null
    : !data.canEdit
      ? 'Only the operation team can add expenses'
      : job.isClosed
        ? 'The expense filling is closed. Open it again on the web first.'
        : null
  const addHint = lock
    ? lock
    : !line.chargeId
      ? 'Pick the charge'
      : !AMOUNT.test(line.amount)
        ? 'Enter the amount (a number, up to 2 decimals)'
        : !line.date
          ? 'Pick the date'
          : line.paymode === 'Receipted' && !receipts.length
            ? 'Attach the receipt (or pick Non-Receipted)'
            : null
  const sendHint = lock ? lock : !saved.length ? 'No saved line to send' : !docket.trim() ? 'Fill the docket no' : null

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['work'] })
    queryClient.invalidateQueries({ queryKey: summaryQuery(type, id).queryKey })
  }

  const add = async (keepGoing) => {
    setBusy(keepGoing ? 'next' : 'add')
    setNotice(null)
    try {
      await createApi.addExpense(
        type,
        id,
        job,
        {
          chargeId: Number(line.chargeId),
          amount: line.amount,
          paymode: line.paymode,
          date: line.date,
          narration: line.narration.trim() || 'N/A',
          directorApproval: line.directorApproval,
          docketNo: docket.trim() || null,
        },
        line.paymode === 'Receipted' ? receipts : [],
      )
      const where = charge?.directToBill ? 'goes straight to billing' : charge?.needsDirector || line.directorApproval ? 'goes to the director' : 'is saved'
      setNotice({ ok: true, text: `${charge?.label} · ₹${line.amount} added, it ${where}.` })
      setLine((current) => (keepGoing ? { ...emptyLine(), date: current.date, paymode: current.paymode } : emptyLine()))
      setReceipts([])
      refresh()
      await query.refetch()
    } catch (error) {
      setNotice({ ok: false, text: error.message })
    } finally {
      setBusy(null)
    }
  }

  const send = async () => {
    setBusy('send')
    setNotice(null)
    try {
      await createApi.sendForApproval(type, id, docket.trim())
      setNotice({ ok: true, text: `${saved.length} line(s) sent for approval.` })
      refresh()
      await query.refetch()
    } catch (error) {
      setNotice({ ok: false, text: error.message })
    } finally {
      setBusy(null)
      setAsking(false)
    }
  }

  const label = type === 'export' ? 'SB' : 'BE'
  return (
    <StackScreen
      title="Expense Filling"
      subtitle={job ? [`${label} ${job.beNo}`, job.partyName].filter(Boolean).join(' · ') : ''}
      right={<HeaderButton icon={Package} label="Open the job" onPress={() => router.push(`/job/${type}/${id}`)} />}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
    >
      {notice ? (
        <Pressable
          onPress={() => setNotice(null)}
          className={`mt-1 flex-row items-center gap-2 rounded-xl border px-3 py-2 ${notice.ok ? 'border-green-600/30 bg-green-600/10' : 'border-red-600/30 bg-red-600/10'}`}
        >
          {notice.ok ? <CircleCheck size={16} color="#16a34a" /> : <CircleAlert size={16} color="#dc2626" />}
          <Text className={`flex-1 text-sm ${notice.ok ? 'text-green-700' : 'text-red-600'}`}>{notice.text}</Text>
        </Pressable>
      ) : null}

      {query.isLoading ? (
        <Loading kind="detail" label="Loading the expenses…" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          <Card className="mt-2">
            <Facts
              items={[
                ['Job', job.jobId],
                ['Date', dmy(job.beDate)],
                ['Lines', String(lines.length)],
                ['Docket', job.docketNo, 'wide'],
                ['Total', shortMoney(sum(lines)) ?? '₹0'],
                ['Client', job.clientId ? job.clientName : null, 'full'],
              ]}
            />
          </Card>

          {lock ? (
            <View className="mt-3 flex-row items-center gap-2 rounded-xl bg-soft px-3 py-2.5">
              <Lock size={15} color={colors.primary} />
              <Text className="flex-1 text-sm">{lock}</Text>
            </View>
          ) : (
            <>
              <SectionTitle>Add an expense</SectionTitle>
              <Card>
                <Text className="mb-1 text-sm font-medium">Charge</Text>
                <SelectField
                  title="Charge"
                  placeholder="Pick the charge"
                  value={line.chargeId}
                  options={chargeOptions}
                  onChange={set('chargeId')}
                />
                {charge?.directToBill ? (
                  <Text className="mt-1 text-xs text-muted">This charge goes straight to billing.</Text>
                ) : charge?.needsDirector ? (
                  <Text className="mt-1 text-xs text-amber-600">This charge needs the director&apos;s approval.</Text>
                ) : null}
                <View className="h-3" />
                <Field
                  label="Amount"
                  icon={IndianRupee}
                  value={line.amount}
                  onChangeText={(value) => set('amount')(value.replace(/[^\d.]/g, ''))}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  maxLength={12}
                  error={line.amount && !AMOUNT.test(line.amount) ? 'A number, up to 2 decimals' : null}
                />
                <DateField label="Date" value={line.date} onChange={set('date')} />
                <Text className="mb-1 text-sm font-medium">Pay mode</Text>
                <Segmented
                  small
                  value={line.paymode}
                  onChange={set('paymode')}
                  options={[
                    { value: 'Receipted', label: 'Receipted' },
                    { value: 'Non-Receipted', label: 'Non-Receipted' },
                  ]}
                />
                <View className="h-3" />
                {line.paymode === 'Receipted' ? (
                  <FilePicker
                    label="Receipt"
                    files={receipts}
                    onChange={setReceipts}
                    onError={(text) => setNotice({ ok: false, text })}
                  />
                ) : null}
                <Field
                  label="Narration"
                  icon={StickyNote}
                  value={line.narration}
                  onChangeText={set('narration')}
                  placeholder="Optional, e.g. paid by hand"
                  maxLength={1000}
                />
                {!job.docketNo ? (
                  <Field
                    label="Docket no"
                    icon={Ticket}
                    value={docket}
                    onChangeText={setDocketNo}
                    placeholder="Needed to send for approval"
                    maxLength={100}
                    autoCapitalize="characters"
                  />
                ) : null}
                {charge && !charge.needsDirector && !charge.directToBill ? (
                  <View className="mb-3 flex-row items-center gap-3">
                    <Text className="flex-1 text-sm font-medium">Needs director approval</Text>
                    <Switch
                      value={line.directorApproval}
                      onValueChange={set('directorApproval')}
                      trackColor={{ true: colors.primary }}
                    />
                  </View>
                ) : null}
                <View className="flex-row gap-2">
                  <Button
                    className="flex-1"
                    variant="outline"
                    title="Add & next"
                    icon={Plus}
                    loading={busy === 'next'}
                    disabled={Boolean(addHint) || Boolean(busy)}
                    onPress={() => add(true)}
                  />
                  <Button
                    className="flex-1"
                    title="Add"
                    icon={Plus}
                    loading={busy === 'add'}
                    disabled={Boolean(addHint) || Boolean(busy)}
                    onPress={() => add(false)}
                  />
                </View>
                {addHint ? <Text className="mt-1.5 text-center text-xs text-muted">{addHint}</Text> : null}
              </Card>
            </>
          )}

          <SectionTitle>{`Expense lines (${lines.length})`}</SectionTitle>
          <Card className="py-0">
            {lines.length ? (
              lines.map((item) => (
                <ExpenseLine
                  key={item.id}
                  line={item}
                  type={type}
                  id={id}
                  onError={(text) => setNotice({ ok: false, text })}
                />
              ))
            ) : (
              <Text className="py-3 text-sm text-muted">No expense on this job yet.</Text>
            )}
          </Card>
          {saved.length || !lock ? (
            <Button
              className="mt-3"
              title={saved.length ? `Send ${saved.length} for approval · ${shortMoney(sum(saved))}` : 'Send for approval'}
              icon={Send}
              loading={busy === 'send'}
              disabled={Boolean(sendHint) || Boolean(busy)}
              disabledHint={sendHint}
              onPress={() => setAsking(true)}
            />
          ) : null}
          <Text className="mt-2 text-center text-xs text-muted">To change or delete a line, use the web app.</Text>
        </>
      )}

      <ConfirmDialog
        open={asking}
        title={`Send ${saved.length} line(s) for approval?`}
        message={`${shortMoney(sum(saved)) ?? '₹0'} goes to accounts with docket ${docket.trim()}.`}
        confirmLabel="Send"
        loading={busy === 'send'}
        onCancel={() => setAsking(false)}
        onConfirm={send}
      />
    </StackScreen>
  )
}
