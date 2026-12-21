import { useMemo, useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CircleAlert,
  CircleCheck,
  Container,
  IndianRupee,
  Lock,
  LockOpen,
  Package,
  Pencil,
  Plus,
  Scale,
  Send,
  StickyNote,
  Ticket,
  Trash2,
} from 'lucide-react-native'
import Text from '../../../components/Text'
import StackScreen from '../../../components/StackScreen'
import SelectField from '../../../components/SelectField'
import DateField from '../../../components/DateField'
import FilePicker from '../../../components/FilePicker'
import ExpenseLine from '../../../components/ExpenseLine'
import EditExpenseSheet from '../../../components/EditExpenseSheet'
import { ErrorBox, Facts, Loading } from '../../../components/bits'
import { Button, Card, ConfirmDialog, Field, HeaderButton, Segmented, SectionTitle } from '../../../components/ui'
import { workFileQuery } from '../../../api/work'
import { summaryQuery } from '../../../api/jobs'
import { createApi, lookupQuery } from '../../../api/create'
import { dmy, todayIso } from '../../../lib/dates'
import { shortMoney } from '../../../lib/format'
import { useTheme } from '../../../theme/ThemeProvider'

const AMOUNT = /^\d+(\.\d{1,2})?$/
const emptyLine = () => ({
  chargeId: '',
  amount: '',
  paymode: 'Receipted',
  date: todayIso(),
  narration: 'N/A',
  directorApproval: false,
  expenseById: '',
})
const CLEARANCE_TYPES = ['Custom Clearence', 'Freight', 'Both'].map((value) => ({ value, label: value === 'Custom Clearence' ? 'Custom' : value }))
const CONTAINER_TYPES = ['LCL', 'FCL'].map((value) => ({ value, label: value }))
const CONTAINER_SIZES = ['20', '40'].map((value) => ({ value, label: `${value} ft` }))

// the job's own file fields (the web "Shipment" part of Add expense); saved on the job with each line
const fileValuesOf = (job) => ({
  docketNo: job.docketNo || '',
  cargoTypeId: job.cargoTypeId ? String(job.cargoTypeId) : '',
  clientId: job.clientId ? String(job.clientId) : '',
  subClientId: job.subClientId ? String(job.subClientId) : '',
  chargableWT: job.chargableWT ? String(job.chargableWT) : '',
  containerType: job.containerType || '',
  containerSize: job.containerSize ? String(job.containerSize) : '',
  nosOfContainer: job.nosOfContainer ? String(job.nosOfContainer) : '',
  containerNo: job.containerNo || '',
  clearanceType: job.clearanceType || 'Custom Clearence',
  fileById: job.fileById ? String(job.fileById) : '',
})
const nameOf = (options, value) => (value ? (options.find((option) => option.value === value)?.label ?? null) : null)

function Labelled({ label, children }) {
  return (
    <View className="mb-2.5">
      <Text className="mb-1 text-xs font-medium text-muted">{label}</Text>
      {children}
    </View>
  )
}
const sum = (lines) => lines.reduce((total, line) => total + (Number(line.amount) || 0), 0)

/**
 * Expenses of one job on the phone: add a line (charge, amount, date, receipt photo) and send the saved
 * lines for approval; change or delete a line not yet paid or billed. Same rules as the web Expense Filling.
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
  const [closing, setClosing] = useState(false)
  const [editing, setEditing] = useState(null) // the line in the edit sheet
  const [deleting, setDeleting] = useState(null) // the line asked about
  const [file, setFile] = useState(null) // the job's file fields once loaded (null: as on the job)
  const clients = useQuery(lookupQuery('clients')).data ?? []
  const users = useQuery(lookupQuery('users')).data ?? []
  const cargoTypes = useQuery(lookupQuery('cargo-types')).data ?? []

  const chargeOptions = useMemo(
    () => (data?.charges ?? []).map((charge) => ({ value: String(charge.id), label: charge.label })),
    [data],
  )
  const charge = data?.charges.find((item) => String(item.id) === line.chargeId)
  const lines = (data?.expenses ?? []).filter((item) => item.stage !== 'deleted')
  const saved = lines.filter((item) => item.stage === 'saved')
  const fileForm = file ?? (job ? fileValuesOf(job) : null)
  const docket = docketNo ?? job?.docketNo ?? fileForm?.docketNo ?? ''
  const set = (name) => (value) => setLine((current) => ({ ...current, [name]: value }))
  const setF = (name) => (value) => setFile((current) => ({ ...(current ?? fileValuesOf(job)), [name]: value }))
  // as the web: picking who paid writes their name in the narration, clearing it says BY HAND
  const pickExpenseBy = (value) =>
    setLine((current) => ({ ...current, expenseById: value, narration: value ? nameOf(users, value) || 'N/A' : 'BY HAND' }))

  const lock = !data
    ? null
    : !data.canEdit
      ? 'Only the operation team can add expenses'
      : job.isClosed
        ? 'The expense filling is closed. Use “Open again” below first.'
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

  // why no line can change now (as the web): the filling is closed or the job's bill is with approval / approved
  const changeLock = !data?.canEdit
    ? null
    : job.isClosed
      ? 'The expense filling is closed. Open it again to change a line.'
      : data.bill?.state === 'pending'
        ? 'The bill of this job waits for approval, so its lines cannot change now.'
        : data.bill?.state === 'approved'
          ? 'The bill of this job is approved, so its lines cannot change now.'
          : null
  // Edit / Delete on a line the operation team may still change (a paid or billed line shows only its badge)
  const lineActions = (item) =>
    !data.canEdit || changeLock || item.lock ? null : (
      <View className="flex-row items-center gap-1">
        {type !== 'console' ? (
          <Pressable
            onPress={() => setEditing(item)}
            disabled={Boolean(busy)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Edit this line"
            className="flex-row items-center gap-1 rounded-md px-2 py-1 active:opacity-60"
            style={{ backgroundColor: colors.soft }}
          >
            <Pencil size={13} color={colors.primary} />
            <Text className="text-xs font-semibold text-primary">Edit</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => setDeleting(item)}
          disabled={Boolean(busy)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Delete this line"
          className="flex-row items-center gap-1 rounded-md px-2 py-1 active:opacity-60"
          style={{ backgroundColor: '#fee2e2' }}
        >
          <Trash2 size={13} color="#dc2626" />
          <Text className="text-xs font-semibold text-red-600">Delete</Text>
        </Pressable>
      </View>
    )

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
          expenseById: line.expenseById || null,
          docketNo: docket.trim() || null,
        },
        line.paymode === 'Receipted' ? receipts : [],
        {
          ...fileForm,
          cargoTypeId: fileForm.cargoTypeId || null,
          clientId: fileForm.clientId || null,
          clientName: nameOf(clients, fileForm.clientId),
          subClientId: fileForm.subClientId || null,
          subClientName: nameOf(clients, fileForm.subClientId),
          fileById: fileForm.fileById || null,
          fileByName: nameOf(users, fileForm.fileById),
        },
      )
      const where = charge?.directToBill ? 'goes straight to billing' : charge?.needsDirector || line.directorApproval ? 'goes to the director' : 'is saved'
      setNotice({ ok: true, text: `${charge?.label} · ₹${line.amount} added, it ${where}.` })
      setLine((current) => (keepGoing ? { ...emptyLine(), date: current.date, paymode: current.paymode } : emptyLine()))
      setReceipts([])
      setFile(null)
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

  const removeLine = async () => {
    const item = deleting
    setBusy('delete')
    setNotice(null)
    try {
      await createApi.deleteExpense(type, id, item.id)
      setNotice({ ok: true, text: `${item.charge} · ₹${item.amount} deleted.` })
      patchLine(item.id, null)
      refresh()
    } catch (error) {
      setNotice({ ok: false, text: error.message })
    } finally {
      setBusy(null)
      setDeleting(null)
    }
  }

  // the page's data with one line replaced (changed) or taken out (null): the list changes at once, the server reload follows
  const patchLine = (lineId, changed) =>
    queryClient.setQueryData(workFileQuery(type, id).queryKey, (now) =>
      now
        ? {
            ...now,
            expenses: changed
              ? now.expenses.map((item) => (item.id === lineId ? changed : item))
              : now.expenses.filter((item) => item.id !== lineId),
          }
        : now,
    )

  const lineSaved = (text, changed) => {
    setEditing(null)
    setNotice({ ok: true, text })
    patchLine(changed.id, changed)
    refresh()
  }

  const toggleClosed = async () => {
    setBusy('close')
    setNotice(null)
    try {
      await createApi.setClosed(type, id, !job.isClosed)
      setNotice({ ok: true, text: job.isClosed ? 'Expense filling opened again.' : 'Expense filling closed.' })
      refresh()
      await query.refetch()
    } catch (error) {
      setNotice({ ok: false, text: error.message })
    } finally {
      setBusy(null)
      setClosing(false)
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
            {/* each value as wide as its text, short labels: the whole job in a few lines */}
            <Facts
              auto
              items={[
                ['Job', job.jobId],
                ['Date', dmy(job.beDate)],
                ['Port', job.portCode],
                ['Lines', String(lines.length)],
                ['Total', shortMoney(sum(lines)) ?? '₹0'],
                ['Party', job.partyName, 'full'],
                ['Docket', job.docketNo],
                ['MAWB', job.mawbNo],
                ['HAWB', job.hawbNo],
                ['Ch. WT', job.chargableWT],
                ['Ass. val', job.assessableValue],
                ['Duty', job.dutyValue],
                ['Agent', job.clientId ? job.clientName : null],
                ['Sub-agent', job.subClientId ? job.subClientName : null],
                ['File by', job.fileById ? job.fileByName : null],
              ]}
            />
            {job.additionalInfo?.length ? (
              <View className="mt-2 flex-row flex-wrap gap-1.5">
                {job.additionalInfo.map((info) => (
                  <Text key={info} className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-700">
                    {info}
                  </Text>
                ))}
              </View>
            ) : null}
          </Card>

          {lock ? (
            <View className="mt-3 flex-row items-center gap-2 rounded-xl bg-soft px-3 py-2.5">
              <Lock size={15} color={colors.primary} />
              <Text className="flex-1 text-sm">{lock}</Text>
            </View>
          ) : (
            <>
              <SectionTitle>Shipment</SectionTitle>
              <Card>
                {/* always open: every field of the web form is in view, nothing to find behind a tap */}
                <View>
                    {/* two short fields a row: the form fits in about half the height */}
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <Labelled label="Cargo type">
                          <SelectField title="Cargo type" placeholder="Pick" value={fileForm.cargoTypeId} options={cargoTypes} onChange={setF('cargoTypeId')} />
                        </Labelled>
                      </View>
                      <View className="flex-1">
                        <Labelled label="File by">
                          <SelectField title="File by" placeholder="Pick" value={fileForm.fileById} options={users} onChange={setF('fileById')} />
                        </Labelled>
                      </View>
                    </View>
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <Labelled label="Agent">
                          <SelectField title="Agent" placeholder="Agent / client" value={fileForm.clientId} options={clients} onChange={setF('clientId')} />
                        </Labelled>
                      </View>
                      <View className="flex-1">
                        <Labelled label="Sub-agent">
                          <SelectField title="Sub-agent" placeholder="Optional" value={fileForm.subClientId} options={clients} onChange={setF('subClientId')} />
                        </Labelled>
                      </View>
                    </View>
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <Field
                          label="Ch. WT"
                          icon={Scale}
                          value={fileForm.chargableWT}
                          onChangeText={(value) => setF('chargableWT')(value.replace(/[^\d.]/g, ''))}
                          keyboardType="decimal-pad"
                          maxLength={20}
                        />
                      </View>
                      <View className="flex-1">
                        <Field
                          label="Containers"
                          icon={Container}
                          value={fileForm.nosOfContainer}
                          onChangeText={(value) => setF('nosOfContainer')(value.replace(/\D/g, ''))}
                          keyboardType="number-pad"
                          maxLength={20}
                        />
                      </View>
                    </View>
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <Labelled label="Container type">
                          <Segmented small options={CONTAINER_TYPES} value={fileForm.containerType} onChange={setF('containerType')} />
                        </Labelled>
                      </View>
                      <View className="flex-1">
                        <Labelled label="Container size">
                          <Segmented small options={CONTAINER_SIZES} value={fileForm.containerSize} onChange={setF('containerSize')} />
                        </Labelled>
                      </View>
                    </View>
                    <Field
                      label="Container no's"
                      value={fileForm.containerNo}
                      onChangeText={(value) => setF('containerNo')(value.toUpperCase())}
                      placeholder="Comma between"
                      autoCapitalize="characters"
                      maxLength={1000}
                    />
                    <Labelled label="Clearance type">
                      <Segmented small options={CLEARANCE_TYPES} value={fileForm.clearanceType} onChange={setF('clearanceType')} />
                    </Labelled>
                    <Text className="text-xs text-muted">Saved on the job with the next expense line.</Text>
                </View>
              </Card>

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
                <Labelled label="Expense by">
                  <SelectField title="Expense by" placeholder="Who paid" value={line.expenseById} options={users} onChange={pickExpenseBy} />
                </Labelled>
                <Field
                  label="Narration"
                  icon={StickyNote}
                  value={line.narration}
                  onChangeText={set('narration')}
                  placeholder="e.g. paid by hand"
                  maxLength={1000}
                />
                {/* as on the web: the docket is always shown, typed only while the job has none */}
                <Field
                  label="Docket no"
                  icon={Ticket}
                  value={job.docketNo || docket}
                  onChangeText={setDocketNo}
                  editable={!job.docketNo}
                  placeholder="Needed to send for approval"
                  maxLength={100}
                  autoCapitalize="characters"
                />
                {/* always in view; a charge that decides it by itself shows its answer, locked, with the reason */}
                <View className="mb-3">
                  <View className="flex-row items-center gap-3">
                    <Text className="flex-1 text-sm font-medium">Director approval?</Text>
                    <Text className="text-xs text-muted">
                      {(charge?.needsDirector ? true : charge?.directToBill ? false : line.directorApproval) ? 'Yes' : 'No'}
                    </Text>
                    <Switch
                      value={charge?.needsDirector ? true : charge?.directToBill ? false : line.directorApproval}
                      onValueChange={set('directorApproval')}
                      disabled={Boolean(charge?.needsDirector || charge?.directToBill)}
                      trackColor={{ true: colors.primary }}
                    />
                  </View>
                  {charge?.needsDirector || charge?.directToBill ? (
                    <Text className="mt-0.5 text-xs text-muted">
                      {charge.needsDirector ? 'This charge always goes to the director.' : 'This charge goes straight to billing, no approval.'}
                    </Text>
                  ) : null}
                </View>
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
                  actions={lineActions(item)}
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
          {data.canEdit ? (
            <Button
              className="mt-2"
              variant="outline"
              icon={job.isClosed ? LockOpen : Lock}
              title={job.isClosed ? 'Open again' : 'Expense close'}
              loading={busy === 'close'}
              disabled={Boolean(busy)}
              onPress={() => setClosing(true)}
            />
          ) : null}
          {changeLock ? <Text className="mt-2 text-center text-xs text-muted">{changeLock}</Text> : null}
        </>
      )}

      <EditExpenseSheet line={editing} charges={data?.charges} type={type} id={id} onClose={() => setEditing(null)} onDone={lineSaved} />
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this expense line?"
        message={deleting ? `${deleting.charge} · ₹${deleting.amount}. It leaves the totals and approvals; the web keeps it in red with its receipt.` : ''}
        confirmLabel="Delete"
        danger
        loading={busy === 'delete'}
        onCancel={() => setDeleting(null)}
        onConfirm={removeLine}
      />
      <ConfirmDialog
        open={asking}
        title={`Send ${saved.length} line(s) for approval?`}
        message={`${shortMoney(sum(saved)) ?? '₹0'} goes to accounts with docket ${docket.trim()}.`}
        confirmLabel="Send"
        loading={busy === 'send'}
        onCancel={() => setAsking(false)}
        onConfirm={send}
      />
      <ConfirmDialog
        open={closing}
        title={job?.isClosed ? 'Open the expense filling again?' : 'Close the expense filling?'}
        message={job?.isClosed ? 'Expenses can be added to this job again.' : 'No more expenses can be added until it is opened again.'}
        confirmLabel={job?.isClosed ? 'Open again' : 'Close'}
        loading={busy === 'close'}
        onCancel={() => setClosing(false)}
        onConfirm={toggleClosed}
      />
    </StackScreen>
  )
}
