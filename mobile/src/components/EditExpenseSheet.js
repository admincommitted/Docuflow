import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { IndianRupee } from 'lucide-react-native'
import Text from './Text'
import FilterSheet from './FilterSheet'
import SelectField from './SelectField'
import DateField from './DateField'
import FilePicker from './FilePicker'
import { Field, Segmented } from './ui'
import { createApi } from '../api/create'

const AMOUNT = /^\d+(\.\d{1,2})?$/
const PAY_MODES = [
  { value: 'Receipted', label: 'Receipted' },
  { value: 'Non-Receipted', label: 'Non-Receipted' },
]
const formOf = (line) => ({
  chargeId: line.chargeId ? String(line.chargeId) : '',
  amount: line.amount || '',
  date: (line.date || '').slice(0, 10),
  paymode: line.paymode === 'Non-Receipted' ? 'Non-Receipted' : 'Receipted',
  narration: line.narration && line.narration !== 'N/A' ? line.narration : '',
})

/**
 * Change a saved expense line, as the web Edit: amount, date, pay mode, receipt, narration; the charge only while
 * the line is not sent. The server says no when the line was paid / billed meanwhile.
 * line: the line to change (null: closed); charges: the job's charges; onDone(text, changedLine) after saving.
 */
export default function EditExpenseSheet({ line, charges, type, id, onClose, onDone }) {
  const [form, setForm] = useState(() => (line ? formOf(line) : null))
  const [receipts, setReceipts] = useState([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [lineId, setLineId] = useState(line?.id ?? null)
  // a new line opened: start again from its values
  if ((line?.id ?? null) !== lineId) {
    setLineId(line?.id ?? null)
    if (line) {
      setForm(formOf(line))
      setReceipts([])
      setProblem(null)
    }
  }
  // a charge that needs its own line (director / straight to billing) cannot be picked here, as on the web
  const chargeOptions = useMemo(
    () =>
      (charges ?? [])
        .filter((charge) => !charge.directToBill && !charge.needsDirector)
        .map((charge) => ({ value: String(charge.id), label: charge.label })),
    [charges],
  )
  if (!line || !form) return null

  const canChangeCharge = line.stage === 'saved'
  const set = (name) => (value) => setForm((now) => ({ ...now, [name]: value }))
  const goesBack = line.stage === 'rejected' || (line.directorActed && Number(form.amount) !== Number(line.amount))
  const hint = !AMOUNT.test(form.amount)
    ? 'Enter the amount (a number, up to 2 decimals)'
    : !form.date
      ? 'Pick the date'
      : form.paymode === 'Receipted' && !receipts.length && !line.hasFile
        ? 'Attach the receipt (or pick Non-Receipted)'
        : null

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const answer = await createApi.editExpense(
        type,
        id,
        line.id,
        {
          chargeId: canChangeCharge && form.chargeId ? Number(form.chargeId) : null,
          amount: form.amount,
          paymode: form.paymode,
          date: form.date,
          narration: form.narration.trim() || 'N/A',
        },
        form.paymode === 'Receipted' ? receipts : [],
      )
      const newCharge = canChangeCharge && form.chargeId ? charges.find((item) => String(item.id) === form.chargeId) : null
      // the line as it is now, so the list shows it at once (the page reloads it from the server too)
      const changed = {
        ...line,
        amount: form.amount,
        paymode: form.paymode,
        date: form.date,
        narration: form.narration.trim() || 'N/A',
        ...(newCharge ? { chargeId: newCharge.id, charge: newCharge.label } : {}),
        ...(answer?.data?.backToDirector ? { stage: 'withDirector', directorActed: false, directorRemark: '' } : {}),
      }
      onDone(`${answer?.message || 'Expense line changed'}: ${changed.charge} · ₹${form.amount}`, changed)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <FilterSheet
      open
      title="Edit expense line"
      onClose={busy ? () => {} : onClose}
      onApply={save}
      applyLabel="Save changes"
      applyLoading={busy}
      applyHint={hint}
    >
      <Text className="mb-1 text-sm font-medium">Charge</Text>
      {canChangeCharge ? (
        <SelectField title="Charge" placeholder="Pick the charge" value={form.chargeId} options={chargeOptions} onChange={set('chargeId')} />
      ) : (
        <>
          <View className="h-11 justify-center rounded-xl border border-line bg-soft px-3">
            <Text className="text-sm" numberOfLines={1}>
              {line.charge}
            </Text>
          </View>
          <Text className="mt-1 text-xs text-muted">A sent line keeps its charge. For another charge, delete it and add a new line.</Text>
        </>
      )}
      <View className="h-3" />
      <Field
        label="Amount"
        icon={IndianRupee}
        value={form.amount}
        onChangeText={(value) => set('amount')(value.replace(/[^\d.]/g, ''))}
        placeholder="0.00"
        keyboardType="decimal-pad"
        maxLength={12}
        error={form.amount && !AMOUNT.test(form.amount) ? 'A number, up to 2 decimals' : null}
      />
      {type !== 'console' ? <DateField label="Date" value={form.date} onChange={set('date')} /> : null}
      <Text className="mb-1 text-sm font-medium">Pay mode</Text>
      <Segmented small value={form.paymode} onChange={set('paymode')} options={PAY_MODES} />
      <View className="h-3" />
      {form.paymode === 'Receipted' ? (
        <>
          <FilePicker label="Receipt" files={receipts} onChange={setReceipts} onError={setProblem} />
          {line.hasFile && !receipts.length ? (
            <Text className="-mt-1 mb-3 text-xs text-muted">The current receipt stays. Pick a file only to replace it.</Text>
          ) : null}
        </>
      ) : line.hasFile ? (
        <Text className="mb-3 text-xs text-amber-600">The current receipt will be removed.</Text>
      ) : null}
      <Field label="Narration" value={form.narration} onChangeText={set('narration')} placeholder="N/A" maxLength={1000} />
      {goesBack ? (
        <Text className="mb-2 rounded-lg p-2 text-xs text-amber-700" style={{ backgroundColor: '#fef3c7' }}>
          This line goes back to the director for approval after saving.
        </Text>
      ) : null}
      {problem ? <Text className="mb-2 text-sm text-red-600">{problem}</Text> : null}
    </FilterSheet>
  )
}
