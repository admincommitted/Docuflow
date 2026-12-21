import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CheckCheck, Layers, Send, SquareMinus, SquarePlus, X } from 'lucide-react-native'
import Text from './Text'
import MakeBillSheet from './MakeBillSheet'
import { ConfirmDialog, cardLift } from './ui'
import { canMakeBill, canSendBill, itemOf, workApi } from '../api/work'
import { useTheme } from '../theme/ThemeProvider'

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
// closing an expense filling needs the record type's operation page (as the filling's own close button)
const CLOSE_PAGE = { import: 'import-operation', export: 'export-operation' }

function BarButton({ icon: Icon, label, tone = 'primary', disabled, onPress }) {
  const { colors } = useTheme()
  const color = disabled ? colors.muted : tone === 'red' ? '#dc2626' : tone === 'green' ? '#16a34a' : colors.primary
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`h-9 flex-row items-center gap-1.5 rounded-lg border px-3 ${disabled ? 'opacity-50' : 'active:opacity-60'}`}
      style={{ borderColor: `${color}66` }}
    >
      <Icon size={15} color={color} />
      <Text className="text-xs font-semibold" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  )
}

/**
 * The bar at the bottom of a Work list while jobs are ticked (long-press a job): Bills → approve the ticked bills;
 * Billing → mark for bulk / take out / one bulk bill / send the made bills. Each button says what it would do,
 * and when it cannot, the line under the buttons says why. Same calls and checks as the web.
 */
export default function WorkTickBar({ kind, ticked, pages, dates, onClear, onDone, onProblem }) {
  const insets = useSafeAreaInsets()
  const { dark } = useTheme()
  const [asking, setAsking] = useState(null) // 'approve' | 'mark' | 'unmark' | 'send'
  const [bulkBill, setBulkBill] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!ticked.length) return null

  const pendingBills = kind === 'bills' ? ticked.filter((row) => row.state === 'pending') : []
  const markable = ticked.filter((row) => row.chip === 'unbilled')
  const unmarkable = ticked.filter((row) => row.chip === 'bulk')
  const sendable = ticked.filter(canSendBill)
  const parties = [...new Set(ticked.map((row) => row.agent || ''))]
  const bulkHint = ticked.some((row) => row.chip !== 'bulk')
    ? 'Bulk bill: tick only jobs marked for bulk'
    : parties.length > 1
      ? 'Bulk bill: tick jobs of one party'
      : ticked.some((row) => !canMakeBill(row))
        ? 'Bulk bill: some ticked jobs still have lines not paid'
        : ticked.length < 2
          ? 'Bulk bill: tick two jobs or more'
          : null

  const hint =
    kind === 'bills'
      ? pendingBills.length
        ? `${pendingBills.length} bill(s) wait for approval · ${money(pendingBills.reduce((total, row) => total + (Number(row.billAmount) || 0), 0))}`
        : 'Only bills that wait for approval can be approved'
      : [
          !markable.length && !unmarkable.length && !sendable.length ? 'Tick unbilled jobs to mark for bulk, or billed jobs with the filling closed to send' : null,
          bulkHint && unmarkable.length ? bulkHint : null,
        ]
          .filter(Boolean)
          .join(' · ')

  const run = async () => {
    setBusy(true)
    try {
      if (asking === 'approve') {
        const answer = await workApi.approveBills(pendingBills.map(itemOf))
        const failed = answer.data?.failed ?? []
        if (failed.length) onProblem(`${failed.length} not approved: ${failed.map((item) => `${item.beNo}: ${item.message}`).join(' · ')}`)
        onDone(`${answer.data?.approved?.length ?? 0} bill(s) approved`)
      } else if (asking === 'send') {
        const answer = await workApi.sendBills(sendable.map(itemOf))
        const failed = answer.data?.failed ?? []
        if (failed.length) onProblem(`${failed.length} not sent: ${failed.map((item) => `${item.beNo}: ${item.message}`).join(' · ')}`)
        onDone(`${answer.data?.sent?.length ?? 0} bill(s) sent for approval`)
      } else {
        const marked = asking === 'mark'
        const answer = await workApi.setBulkMark((marked ? markable : unmarkable).map(itemOf), marked)
        onDone(`${answer.data?.jobs ?? 0} job(s) ${marked ? 'marked for bulk bill' : 'taken out of bulk'}`)
      }
      setAsking(null)
    } catch (failure) {
      onProblem(failure.message)
      setAsking(null)
    } finally {
      setBusy(false)
    }
  }

  const confirm = {
    approve: [`Approve ${pendingBills.length} bill(s)?`, `Total ${money(pendingBills.reduce((total, row) => total + (Number(row.billAmount) || 0), 0))} · the bills go for dispatch.`, 'Approve'],
    mark: [`Mark ${markable.length} job(s) for bulk bill?`, 'They wait in the Bulk list for one bill of their party.', 'Mark'],
    unmark: [`Take ${unmarkable.length} job(s) out of bulk?`, 'They go back to the Not billed list.', 'Take out'],
    send: [`Send ${sendable.length} bill(s) for approval?`, 'The director sees them at once.', 'Send'],
  }[asking ?? 'send']

  return (
    <>
      <View
        className="absolute left-3 right-3 rounded-2xl border border-line bg-card px-3 py-2.5"
        style={[{ bottom: insets.bottom + 76 }, cardLift(dark)]}
      >
        <View className="mb-2 flex-row items-center gap-2">
          <Text className="flex-1 text-sm font-bold">{ticked.length} ticked</Text>
          <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear the ticks" className="flex-row items-center gap-1 active:opacity-60">
            <X size={14} color="#dc2626" />
            <Text className="text-xs font-semibold text-red-600">Clear</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {kind === 'bills' ? (
            <BarButton icon={CheckCheck} label={`Approve ${pendingBills.length || ''}`.trim()} tone="green" disabled={!pendingBills.length || busy} onPress={() => setAsking('approve')} />
          ) : (
            <>
              <BarButton icon={SquarePlus} label={`Mark bulk ${markable.length || ''}`.trim()} disabled={!markable.length || busy} onPress={() => setAsking('mark')} />
              <BarButton icon={SquareMinus} label={`Take out ${unmarkable.length || ''}`.trim()} tone="red" disabled={!unmarkable.length || busy} onPress={() => setAsking('unmark')} />
              <BarButton icon={Layers} label="Bulk bill" tone="green" disabled={Boolean(bulkHint) || busy} onPress={() => setBulkBill(true)} />
              <BarButton icon={Send} label={`Send ${sendable.length || ''}`.trim()} tone="green" disabled={!sendable.length || busy} onPress={() => setAsking('send')} />
            </>
          )}
        </ScrollView>
        {hint ? (
          <Text className="mt-1.5 text-[11px] text-muted" numberOfLines={2}>
            {hint}
          </Text>
        ) : null}
      </View>
      <ConfirmDialog
        open={Boolean(asking)}
        title={confirm[0]}
        message={confirm[1]}
        confirmLabel={confirm[2]}
        loading={busy}
        onCancel={() => setAsking(null)}
        onConfirm={run}
      />
      <MakeBillSheet
        open={bulkBill}
        bulk={{ items: ticked.map(itemOf), from: dates.from, to: dates.to }}
        subtitle={`${parties[0] || ''} · ${ticked.map((row) => row.beNo).join(', ')}`}
        canSend={ticked.every((row) => row.isClosed)}
        canClose={ticked.every((row) => row.isClosed || pages.includes(CLOSE_PAGE[row.recordType]))}
        onClose={() => setBulkBill(false)}
        onDone={(text) => {
          setBulkBill(false)
          onDone(text)
        }}
      />
    </>
  )
}
