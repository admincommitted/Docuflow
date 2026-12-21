import { useState } from 'react'
import { Switch, View } from 'react-native'
import { IndianRupee, ReceiptText } from 'lucide-react-native'
import Text from './Text'
import FilterSheet from './FilterSheet'
import FilePicker from './FilePicker'
import { Field } from './ui'
import { workApi } from '../api/work'

const AMOUNT = /^\d{1,10}(\.\d{1,2})?$/
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/**
 * Make bill (the web's Make bill dialog): bill no, amount and the bill as a PDF (or photos of it, made one PDF).
 * job: { type, id } for one job; bulk: { items, from, to } for one receipt over jobs of one party.
 * canSend: the expense filling is closed (every job's, for bulk), so the bill may go for approval at once;
 * canClose: it is open but the user may close it, which the switch then does first. onDone(text) after the bill.
 */
export default function MakeBillSheet({ open, job, bulk, subtitle, canSend, canClose, onClose, onDone }) {
  return open ? (
    <BillForm job={job} bulk={bulk} subtitle={subtitle} canSend={canSend} canClose={canClose} onClose={onClose} onDone={onDone} />
  ) : null
}

function BillForm({ job, bulk, subtitle, canSend, canClose, onClose, onDone }) {
  const [billNo, setBillNo] = useState('')
  const [amount, setAmount] = useState('')
  const [files, setFiles] = useState([])
  const [sendNow, setSendNow] = useState(Boolean(canSend))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  // an open filling: the switch closes it first; never on by itself
  const closesFirst = !canSend && Boolean(canClose)
  const canSwitch = Boolean(canSend) || closesFirst
  const sending = sendNow && canSwitch
  const hint = !billNo.trim()
    ? `Fill the ${bulk ? 'receipt' : 'bill'} no`
    : !AMOUNT.test(amount) || !(Number(amount) > 0)
      ? 'Enter the amount (more than 0, up to 2 decimals)'
      : !files.length
        ? 'Attach the bill (PDF, or photos of it)'
        : null

  const make = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const values = { billNo: billNo.trim(), amount, sendNow: sending, closeExpense: sending && closesFirst, files }
      const answer = bulk ? await workApi.makeBulkBill(bulk.items, { ...values, from: bulk.from, to: bulk.to }) : await workApi.makeBill(job.type, job.id, values)
      onDone(`${answer?.message || 'Bill made'} · ${values.billNo} · ${money(amount)}`)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const switchNote = canSend
    ? 'The director sees the bill at once.'
    : closesFirst
      ? `Closes the ${bulk ? 'open expense fillings' : 'expense filling'} first, then the director sees the bill.`
      : bulk
        ? 'Some jobs still have their expense filling open, so the bill is only made.'
        : 'The expense filling is not closed yet, so the bill is only made.'

  return (
    <FilterSheet
      open
      title={bulk ? `Bulk bill · ${bulk.items.length} jobs` : 'Make bill'}
      onClose={busy ? () => {} : onClose}
      onApply={make}
      applyLabel={sending ? (closesFirst ? 'Make bill, close and send' : 'Make bill and send') : 'Make bill'}
      applyLoading={busy}
      applyHint={hint}
    >
      {subtitle ? (
        <Text className="mb-3 text-xs text-muted" numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
      <Field
        label={bulk ? 'Receipt no' : 'Bill no'}
        icon={ReceiptText}
        value={billNo}
        onChangeText={setBillNo}
        autoCapitalize="characters"
        maxLength={100}
      />
      <Field
        label={bulk ? 'Amount per job' : 'Amount'}
        icon={IndianRupee}
        value={amount}
        onChangeText={(value) => setAmount(value.replace(/[^\d.]/g, ''))}
        placeholder="0.00"
        keyboardType="decimal-pad"
        maxLength={13}
        error={amount && !AMOUNT.test(amount) ? 'A number, up to 2 decimals' : null}
      />
      <FilePicker label="Bill (PDF or photos)" files={files} onChange={setFiles} onError={setProblem} />
      <View className="mb-1 mt-1 flex-row items-center gap-3">
        <Text className="flex-1 text-sm font-medium">{closesFirst ? 'Close expense and send for approval' : 'Send for approval at once'}</Text>
        <Switch value={sending} onValueChange={setSendNow} disabled={!canSwitch} />
      </View>
      <Text className="mb-2 text-xs text-muted">{switchNote}</Text>
      {bulk ? <Text className="mb-2 text-xs text-muted">The same receipt no, amount and bill go on every ticked job.</Text> : null}
      {problem ? <Text className="mb-2 text-sm text-red-600">{problem}</Text> : null}
    </FilterSheet>
  )
}
