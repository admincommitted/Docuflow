import { useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Banknote,
  Check,
  CheckCheck,
  CircleAlert,
  CircleCheck,
  FileText,
  Hash,
  Package,
  ReceiptText,
  Send,
  Square,
  SquareCheck,
  Undo2,
  X,
} from 'lucide-react-native'
import Text from '../../../../components/Text'
import StackScreen from '../../../../components/StackScreen'
import ReasonDialog from '../../../../components/ReasonDialog'
import { Badge, ErrorBox, Loading } from '../../../../components/bits'
import { Button, Card, ConfirmDialog, Field, HeaderButton, SectionTitle } from '../../../../components/ui'
import { receiptPath, workApi, workFileQuery } from '../../../../api/work'
import { openDocument } from '../../../../api/docs'
import { summaryQuery } from '../../../../api/jobs'
import ExpenseLine from '../../../../components/ExpenseLine'
import FilePicker from '../../../../components/FilePicker'
import MakeBillSheet from '../../../../components/MakeBillSheet'
import { useTheme } from '../../../../theme/ThemeProvider'
import { dmy } from '../../../../lib/dates'

const PAGE_TITLES = { expenses: 'Expense Approval', bills: 'Bill Approval', accounts: 'Expense Payment', billing: 'Billing' }

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
// the bill's own receipt line (single or bulk) is not an expense
const RECEIPT = /^(BILL|BULK) RECEIPT$/
const sum = (lines) => lines.reduce((total, line) => total + (Number(line.amount) || 0), 0)

function SmallButton({ icon: Icon, label, tone = 'green', onPress, disabled }) {
  const color = tone === 'green' ? '#16a34a' : '#dc2626'
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`h-8 flex-row items-center gap-1 rounded-lg border px-2.5 ${disabled ? 'opacity-40' : 'active:opacity-60'}`}
      style={{ borderColor: `${color}66` }}
    >
      <Icon size={14} color={color} />
      <Text className="text-xs font-semibold" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  )
}

export default function WorkJob() {
  const { kind, type, id } = useLocalSearchParams()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const query = useQuery(workFileQuery(type, id))
  const data = query.data
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(null)
  const [rejecting, setRejecting] = useState(null) // a line
  const [revising, setRevising] = useState(false)
  const [asking, setAsking] = useState(null) // 'approveAll' | 'approveBill' | 'pay' | 'sendBill'
  const [making, setMaking] = useState(false) // the Make bill sheet
  const [picked, setPicked] = useState([])
  const [transactionNo, setTransactionNo] = useState('')
  const [receipts, setReceipts] = useState([])

  const label = type === 'export' ? 'SB' : 'BE'
  const shipment = data?.shipment
  const lines = useMemo(() => data?.expenses ?? [], [data])
  const waiting = lines.filter((line) => line.stage === 'withDirector')
  const payable = lines.filter((line) => line.payable)
  const pickedLines = payable.filter((line) => picked.includes(line.id))

  const done = (text) => {
    setNotice({ ok: true, text })
    queryClient.invalidateQueries({ queryKey: ['work'] })
    queryClient.invalidateQueries({ queryKey: summaryQuery(type, id).queryKey })
  }
  const failed = (error) => setNotice({ ok: false, text: error.message || String(error) })

  const run = async (key, action) => {
    setBusy(key)
    setNotice(null)
    try {
      const answer = await action()
      done(answer?.message || 'Done')
      return true
    } catch (error) {
      failed(error)
      query.refetch()
      return false
    } finally {
      setBusy(null)
      setAsking(null)
    }
  }

  const payHint = !pickedLines.length
    ? 'Tick the lines to pay'
    : !transactionNo.trim()
      ? 'Enter the transaction no'
      : !receipts.length
        ? 'Attach the payment receipt'
        : null

  const bill = data?.bill
  const billPending = bill?.state === 'pending'
  const billHint = !data?.canApproveBill
    ? 'Only a bill approver can do this'
    : !bill
      ? 'No bill yet'
      : !billPending
        ? `The bill is ${bill.state === 'approved' ? 'already approved' : bill.state === 'revised' ? 'sent back to billing' : 'not sent for approval yet'}`
        : null

  // Billing: a bill is made once every line is through (none saved, with the director or unpaid) and some are paid
  const billState = bill?.state ?? null
  const openParts = [
    [lines.filter((line) => line.stage === 'saved').length, 'not sent'],
    [lines.filter((line) => line.stage === 'withDirector').length, 'with director'],
    [lines.filter((line) => line.stage === 'inAccount').length, 'not paid'],
  ]
    .filter(([n]) => n)
    .map(([n, text]) => `${n} ${text}`)
  const paidToBill = lines.filter((line) => line.stage === 'billPending')
  const BILL_NOW = { pending: 'waits for approval', approved: 'is approved', billed: 'is made, not sent yet' }
  const makeHint = !data?.canBill
    ? 'Only the billing team can make bills'
    : billState && billState !== 'revised'
      ? `The bill ${BILL_NOW[billState] ?? 'is made'}`
      : openParts.length
        ? `Not ready: ${openParts.join(', ')}`
        : !paidToBill.length
          ? 'No paid expense line to bill yet'
          : null
  // a made bill goes for approval once the filling is closed; the operation team may close it in the same step
  const closesToSend = billState === 'billed' && !shipment?.isClosed && Boolean(data?.canEdit)
  const sendHint = !data?.canBill
    ? 'Only the billing team can send bills'
    : billState !== 'billed'
      ? null
      : !shipment?.isClosed && !data?.canEdit
        ? 'The expense filling is not closed yet. The operation team closes it.'
        : null

  const shownIds = new Set(
    kind === 'expenses' ? waiting.map((line) => line.id) : kind === 'accounts' ? payable.map((line) => line.id) : [],
  )
  const otherLines = lines.filter((line) => !shownIds.has(line.id))

  return (
    <StackScreen
      title={PAGE_TITLES[kind] ?? 'Work'}
      subtitle={shipment ? [`${label} ${shipment.beNo}`, shipment.partyName].filter(Boolean).join(' · ') : ''}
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
        <Loading label="Loading the job…" kind="detail" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          <Card className="mt-2">
            <Text className="text-sm font-semibold" numberOfLines={2}>
              {shipment.partyName}
            </Text>
            <Text className="mt-0.5 text-xs text-muted">
              {[dmy(shipment.beDate), shipment.jobId && `Job ${shipment.jobId}`, shipment.docketNo, shipment.clientName]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {shipment.isClosed ? (
              <View className="mt-1.5 flex-row">
                <Badge label="Expenses closed" tone="green" />
              </View>
            ) : null}
          </Card>

          {kind === 'expenses' ? (
            <>
              <SectionTitle>{`Waiting for approval (${waiting.length})`}</SectionTitle>
              <Card className="py-0">
                {waiting.length ? (
                  waiting.map((line) => (
                    <ExpenseLine
                      key={line.id}
                      line={line}
                      type={type}
                      id={id}
                      onError={(text) => failed(new Error(text))}
                      actions={
                        data.canApproveExpense ? (
                          <View className="flex-row gap-1.5">
                            <SmallButton icon={X} label="Reject" tone="red" disabled={Boolean(busy)} onPress={() => setRejecting(line)} />
                            <SmallButton
                              icon={busy === line.id ? CheckCheck : Check}
                              label={busy === line.id ? 'Approving' : 'Approve'}
                              disabled={Boolean(busy)}
                              onPress={() => run(line.id, () => workApi.approveLines(type, id, [line.id]))}
                            />
                          </View>
                        ) : null
                      }
                    />
                  ))
                ) : (
                  <Text className="py-3 text-sm text-muted">Nothing waits for approval on this job.</Text>
                )}
              </Card>
              {waiting.length > 1 && data.canApproveExpense ? (
                <Button
                  className="mt-3"
                  title={`Approve all ${waiting.length} · ${money(sum(waiting))}`}
                  icon={CheckCheck}
                  loading={busy === 'all'}
                  disabled={Boolean(busy)}
                  onPress={() => setAsking('approveAll')}
                />
              ) : null}
              {!data.canApproveExpense ? (
                <Text className="mt-2 text-center text-xs text-muted">Only a director can approve expenses.</Text>
              ) : null}
            </>
          ) : null}

          {kind === 'bills' || kind === 'billing' ? (
            <>
              <SectionTitle>Bill</SectionTitle>
              <Card>
                {bill ? (
                  <>
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-base font-bold">Bill {bill.billNo || '—'}</Text>
                      <Text className="text-base font-bold">{money(bill.amount)}</Text>
                    </View>
                    <Text className="mt-0.5 text-xs text-muted">
                      {[bill.kind === 'bulk' ? 'Bulk bill' : null, bill.billedBy && `By ${bill.billedBy}`, bill.billedAt]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {bill.approvedBy ? (
                      <Text className="mt-0.5 text-xs text-green-600">
                        Approved by {bill.approvedBy}
                        {bill.approvedAt ? ` · ${dmy(bill.approvedAt)}` : ''}
                      </Text>
                    ) : null}
                    {bill.instruction ? <Text className="mt-1 text-xs text-red-600">Sent back: {bill.instruction}</Text> : null}
                    {bill.receiptId && bill.hasFile ? (
                      <Pressable
                        onPress={async () => {
                          setBusy('billFile')
                          try {
                            await openDocument(receiptPath(type, id, bill.receiptId), `Bill ${bill.billNo || ''}`)
                          } catch (error) {
                            failed(error)
                          } finally {
                            setBusy(null)
                          }
                        }}
                        className="mt-2 flex-row items-center gap-1.5"
                      >
                        {busy === 'billFile' ? (
                          <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                          <FileText size={15} color={colors.primary} />
                        )}
                        <Text className="text-sm font-semibold text-primary">Open the bill</Text>
                      </Pressable>
                    ) : null}
                    <Text className="mt-2 text-xs text-muted">
                      Paid expenses: {money(sum(lines.filter((line) => ['billPending', 'billed'].includes(line.stage) && !RECEIPT.test(line.charge || ''))))}
                    </Text>
                  </>
                ) : (
                  <Text className="text-sm text-muted">No bill made yet.</Text>
                )}
              </Card>
              {kind === 'bills' ? (
                <>
                  <View className="mt-3 flex-row gap-2">
                    <Button
                      className="flex-1"
                      variant="outline"
                      title="Send back"
                      icon={Undo2}
                      disabled={Boolean(billHint) || Boolean(busy)}
                      onPress={() => setRevising(true)}
                    />
                    <Button
                      className="flex-1"
                      title="Approve bill"
                      icon={Check}
                      loading={busy === 'bill'}
                      disabled={Boolean(billHint) || Boolean(busy)}
                      onPress={() => setAsking('approveBill')}
                    />
                  </View>
                  {billHint ? <Text className="mt-1 text-center text-xs text-muted">{billHint}</Text> : null}
                </>
              ) : billState === 'billed' ? (
                <>
                  <Button
                    className="mt-3"
                    title={closesToSend ? 'Close expense and send for approval' : 'Send for approval'}
                    icon={Send}
                    loading={busy === 'sendBill'}
                    disabled={Boolean(sendHint) || Boolean(busy)}
                    disabledHint={sendHint}
                    onPress={() => setAsking('sendBill')}
                  />
                  {sendHint ? <Text className="mt-1 text-center text-xs text-muted">{sendHint}</Text> : null}
                </>
              ) : billState === 'pending' || billState === 'approved' ? null : (
                <>
                  <Button
                    className="mt-3"
                    title={paidToBill.length ? `Make bill · paid ${money(sum(paidToBill))}` : 'Make bill'}
                    icon={ReceiptText}
                    disabled={Boolean(makeHint) || Boolean(busy)}
                    disabledHint={makeHint}
                    onPress={() => setMaking(true)}
                  />
                  {makeHint ? <Text className="mt-1 text-center text-xs text-muted">{makeHint}</Text> : null}
                </>
              )}
            </>
          ) : null}

          {kind === 'accounts' ? (
            <>
              <SectionTitle>{`To pay (${payable.length})`}</SectionTitle>
              <Card className="py-0">
                {payable.length ? (
                  payable.map((line) => {
                    const on = picked.includes(line.id)
                    return (
                      <Pressable
                        key={line.id}
                        onPress={() =>
                          setPicked((current) => (on ? current.filter((item) => item !== line.id) : [...current, line.id]))
                        }
                        disabled={!data.canPay}
                      >
                        <ExpenseLine
                          line={line}
                          type={type}
                          id={id}
                          onError={(text) => failed(new Error(text))}
                          left={
                            data.canPay ? (
                              <View className="pt-0.5">
                                {on ? <SquareCheck size={20} color={colors.primary} /> : <Square size={20} color={colors.muted} />}
                              </View>
                            ) : null
                          }
                        />
                      </Pressable>
                    )
                  })
                ) : (
                  <Text className="py-3 text-sm text-muted">No line waits for payment on this job.</Text>
                )}
              </Card>
              {payable.length > 1 && data.canPay ? (
                <Pressable
                  onPress={() => setPicked(pickedLines.length === payable.length ? [] : payable.map((line) => line.id))}
                  className="mt-2 self-start"
                >
                  <Text className="text-sm font-semibold text-primary">
                    {pickedLines.length === payable.length ? 'Untick all' : 'Tick all'}
                  </Text>
                </Pressable>
              ) : null}
              {payable.length && data.canPay ? (
                <Card className="mt-3">
                  <Field
                    label="Transaction no"
                    icon={Hash}
                    value={transactionNo}
                    onChangeText={setTransactionNo}
                    placeholder="UTR / cheque / transaction no"
                    maxLength={100}
                    autoCapitalize="characters"
                  />
                  <FilePicker label="Payment receipt" files={receipts} onChange={setReceipts} onError={(text) => failed(new Error(text))} />
                  <Button
                    title={pickedLines.length ? `Pay ${pickedLines.length} · ${money(sum(pickedLines))}` : 'Pay'}
                    icon={Banknote}
                    loading={busy === 'pay'}
                    disabled={Boolean(payHint) || Boolean(busy)}
                    disabledHint={payHint}
                    onPress={() => setAsking('pay')}
                  />
                </Card>
              ) : null}
              {!data.canPay ? <Text className="mt-2 text-center text-xs text-muted">Only accounts can pay.</Text> : null}
            </>
          ) : null}

          {otherLines.length ? (
            <>
              <SectionTitle>{kind === 'bills' || kind === 'billing' ? `Expense lines (${otherLines.length})` : `Other lines (${otherLines.length})`}</SectionTitle>
              <Card className="py-0">
                {otherLines.map((line) => (
                  <ExpenseLine key={line.id} line={line} type={type} id={id} onError={(text) => failed(new Error(text))} />
                ))}
              </Card>
            </>
          ) : null}
        </>
      )}

      <ReasonDialog
        open={Boolean(rejecting)}
        title="Reject expense line"
        message={rejecting ? `${rejecting.charge} · ${money(rejecting.amount)}` : ''}
        placeholder="Why is this expense not approved?"
        confirmLabel="Reject"
        loading={busy === 'reject'}
        onCancel={() => setRejecting(null)}
        onConfirm={async (reason) => {
          const ok = await run('reject', () => workApi.rejectLines(type, id, [rejecting.id], reason))
          if (ok) setRejecting(null)
        }}
      />
      <ReasonDialog
        open={revising}
        title="Send the bill back"
        message="Billing sees your instruction and makes the bill again."
        placeholder="What should billing change?"
        confirmLabel="Send back"
        loading={busy === 'revise'}
        onCancel={() => setRevising(false)}
        onConfirm={async (instruction) => {
          const ok = await run('revise', () => workApi.reviseBill(type, id, instruction))
          if (ok) setRevising(false)
        }}
      />
      <ConfirmDialog
        open={Boolean(asking)}
        title={
          asking === 'approveAll'
            ? `Approve ${waiting.length} lines?`
            : asking === 'approveBill'
              ? `Approve bill ${bill?.billNo || ''}?`
              : asking === 'sendBill'
                ? `Send bill ${bill?.billNo || ''} for approval?`
                : `Pay ${pickedLines.length} line(s)?`
        }
        message={
          asking === 'approveAll'
            ? `${money(sum(waiting))} goes to accounts for payment.`
            : asking === 'approveBill'
              ? `${money(bill?.amount)} · the bill goes for dispatch.`
              : asking === 'sendBill'
                ? `${money(bill?.amount)} goes to the director.${closesToSend ? ' The expense filling is closed first.' : ''}`
                : `${money(sum(pickedLines))} with transaction no ${transactionNo.trim()}.`
        }
        confirmLabel={asking === 'pay' ? 'Pay' : asking === 'sendBill' ? 'Send' : 'Approve'}
        loading={Boolean(busy)}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking === 'approveAll') run('all', () => workApi.approveLines(type, id))
          else if (asking === 'approveBill') run('bill', () => workApi.approveBill(type, id))
          else if (asking === 'sendBill')
            run('sendBill', () => (closesToSend ? workApi.closeAndSendBill(type, id) : workApi.sendBill(type, id))).then(() => query.refetch())
          else
            run('pay', () =>
              workApi.pay(type, id, { ids: pickedLines.map((line) => line.id), transactionNo: transactionNo.trim(), files: receipts }),
            ).then((ok) => {
              if (!ok) return
              setPicked([])
              setTransactionNo('')
              setReceipts([])
            })
        }}
      />
      <MakeBillSheet
        open={making}
        job={{ type, id }}
        subtitle={shipment ? `${label} ${shipment.beNo} · ${dmy(shipment.beDate)} · paid ${money(sum(paidToBill))}` : ''}
        canSend={Boolean(shipment?.isClosed)}
        canClose={!shipment?.isClosed && Boolean(data?.canEdit)}
        onClose={() => setMaking(false)}
        onDone={(text) => {
          setMaking(false)
          done(text)
          query.refetch()
        }}
      />
    </StackScreen>
  )
}
