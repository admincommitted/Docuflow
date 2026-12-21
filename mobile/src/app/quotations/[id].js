import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Calculator, Check, CircleCheck, Copy, Pencil, Power, RefreshCw, Share2 } from 'lucide-react-native'
import StackScreen from '../../components/StackScreen'
import Text from '../../components/Text'
import DateField from '../../components/DateField'
import FilterSheet, { FilterGroup } from '../../components/FilterSheet'
import { Badge, ErrorBox, Facts, Loading, Problem } from '../../components/bits'
import { Button, Card, ConfirmDialog, Field, SectionTitle } from '../../components/ui'
import {
  canEditQuotations,
  daysUntil,
  ESTIMATE_INPUTS,
  expiryBadge,
  quotationOptionsQuery,
  quotationQuery,
  quotationsApi,
  RENEW_WITHIN_DAYS,
  rupees,
  sharePage,
  shiftDate,
} from '../../api/quotations'
import { dmy, todayIso } from '../../lib/dates'
import { useSessionStore } from '../../store/sessionStore'
import { useTheme } from '../../theme/ThemeProvider'

const figure = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 4 })

/** A tick box (estimate lines) */
function Tick({ on, disabled, onPress, label }) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      className="h-6 w-6 items-center justify-center rounded-md border"
      style={{
        borderColor: on ? colors.primary : colors.muted,
        backgroundColor: on ? colors.primary : 'transparent',
        opacity: disabled ? 0.55 : 1,
      }}
    >
      {on ? <Check size={14} color="#fff" /> : null}
    </Pressable>
  )
}

/** One charge line: name, its rule in words, GST, and the slab rows under a slab line */
function ChargeLine({ line, last }) {
  return (
    <View className={`py-2.5 ${last ? '' : 'border-b border-line'}`}>
      <View className="flex-row items-start gap-2">
        <View className="flex-1">
          <Text className="text-sm font-semibold">{line.chargeName}</Text>
          {line.subHead ? <Text className="text-[11px] text-muted">{line.subHead}</Text> : null}
        </View>
        {line.mandatory ? <Badge label="Always" tone="primary" /> : null}
      </View>
      <Text className="mt-1 text-sm">{line.rule}</Text>
      <Text className="mt-0.5 text-xs text-muted">
        GST {figure(line.gst)}%{line.narration && line.narration !== line.rule ? ` · ${line.narration}` : ''}
      </Text>
      {line.basis === 'slab' && line.slab?.rows?.length ? (
        <View className="mt-2 rounded-lg bg-soft px-3 py-1.5">
          {line.slab.rows.map((slab, index) => (
            <View key={index} className="flex-row justify-between py-0.5">
              <Text className="text-xs">{slab.to == null ? `${figure(slab.from)} and above` : `${figure(slab.from)} to ${figure(slab.to)}`}</Text>
              <Text className="text-xs font-semibold">{rupees(slab.amount)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** Estimate for typed-in shipment values, priced on the server exactly as billing prices a job; shared as a PDF. */
function EstimateSheet({ open, card, onClose }) {
  const [values, setValues] = useState({})
  const [all, setAll] = useState(false)
  const [include, setInclude] = useState([])
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [problem, setProblem] = useState(null)
  const lastCall = useRef(0)
  const body = useMemo(() => ({ values, mode: all ? 'all' : 'mandatory', include }), [values, all, include])

  useEffect(() => {
    if (!open) return undefined
    const call = ++lastCall.current
    const timer = setTimeout(async () => {
      setBusy(true)
      try {
        const answer = await quotationsApi.estimate(card.id, body)
        if (call === lastCall.current) {
          setResult(answer)
          setProblem(null)
        }
      } catch (failure) {
        if (call === lastCall.current) setProblem(failure.message)
      } finally {
        if (call === lastCall.current) setBusy(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [open, card.id, body])

  // only the values this card's lines use are asked for
  const inputs = result?.inputs?.length ? result.inputs : []
  const share = async () => {
    setSharing(true)
    setProblem(null)
    try {
      const html = await quotationsApi.estimateHtml(card.id, body)
      await sharePage(html, `Estimate ${card.clientName}`)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setSharing(false)
    }
  }

  return (
    <FilterSheet
      open={open}
      title="Estimate"
      onClose={onClose}
      onApply={share}
      applyLabel="Share as PDF"
      applyLoading={sharing}
      applyHint={!result ? 'Wait for the figures' : null}
      onReset={() => {
        setValues({})
        setAll(false)
        setInclude([])
      }}
    >
      {inputs.length ? (
        <FilterGroup title="Shipment">
          {inputs.map((key) => (
            <Field
              key={key}
              label={ESTIMATE_INPUTS[key] ?? key}
              value={values[key] ?? ''}
              onChangeText={(value) => setValues((now) => ({ ...now, [key]: value.replace(/[^\d.]/g, '') }))}
              keyboardType="decimal-pad"
              placeholder="0"
              maxLength={14}
            />
          ))}
        </FilterGroup>
      ) : result ? (
        <Text className="mb-3 text-xs text-muted">This card&apos;s charges do not depend on weight, packages or value.</Text>
      ) : null}
      <View className="mb-3 flex-row items-center gap-3">
        <Text className="flex-1 text-sm font-medium">All charges (not only the ones always charged)</Text>
        <Switch value={all} onValueChange={setAll} />
      </View>
      {problem ? <Problem text={problem} /> : null}
      {!result ? (
        <Loading kind="detail" label="Working it out…" />
      ) : (
        <View className={busy ? 'opacity-60' : ''}>
          {result.lines.map((line) => (
            <View key={line.id} className="flex-row items-start gap-2.5 border-b border-line py-2">
              <Tick
                on={line.included}
                disabled={line.mandatory || all}
                label={`Count ${line.chargeName}`}
                onPress={() =>
                  setInclude((now) => (now.includes(line.id) ? now.filter((item) => item !== line.id) : [...now, line.id]))
                }
              />
              <View className="flex-1">
                <Text className="text-sm font-semibold">{line.chargeName}</Text>
                <Text className="text-[11px] text-muted">{line.calc}</Text>
                {line.note ? <Text className="text-[11px] text-amber-600">{line.note}</Text> : null}
              </View>
              <View className="items-end">
                <Text className={`text-sm font-semibold ${line.included ? '' : 'text-muted'}`}>{rupees(line.total)}</Text>
                <Text className="text-[10px] text-muted">GST {figure(line.gstPct)}%</Text>
              </View>
            </View>
          ))}
          <View className="mt-2 gap-1 pb-2">
            <View className="flex-row justify-between">
              <Text className="text-sm text-muted">Sub total</Text>
              <Text className="text-sm">{rupees(result.totals.subTotal)}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-sm text-muted">GST</Text>
              <Text className="text-sm">{rupees(result.totals.gst)}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-base font-bold">Total</Text>
              <Text className="text-base font-bold">{rupees(result.totals.grandTotal)}</Text>
            </View>
          </View>
        </View>
      )}
    </FilterSheet>
  )
}

/** Renew: the same card again for new dates (a renewal ending soon or ended); the old one can be switched off. */
function RenewSheet({ open, card, onClose, onDone }) {
  const today = todayIso()
  const defaults = () => {
    const ended = daysUntil(card.validTo, today) < 0
    const validFrom = ended ? today : shiftDate(card.validTo, { days: 1 })
    const length = daysUntil(card.validTo, card.validFrom)
    return { validFrom, validTo: shiftDate(validFrom, { days: length }), disableOld: true }
  }
  const [form, setForm] = useState(defaults)
  const [wasOpen, setWasOpen] = useState(open)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setForm(defaults())
      setProblem(null)
    }
  }
  const hint = !form.validFrom || !form.validTo ? 'Pick both dates' : form.validFrom > form.validTo ? 'The end is before the start' : null
  const renew = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const answer = await quotationsApi.renew(card.id, form)
      onDone(answer)
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <FilterSheet open={open} title="Renew quotation" onClose={onClose} onApply={renew} applyLabel="Renew" applyLoading={busy} applyHint={hint}>
      <Text className="mb-3 text-xs text-muted">
        Now valid {dmy(card.validFrom)} to {dmy(card.validTo)}. The new card gets the same charges.
      </Text>
      <DateField label="Valid from" value={form.validFrom} onChange={(validFrom) => setForm((now) => ({ ...now, validFrom }))} chips={false} />
      <View className="h-3" />
      <DateField label="Valid to" value={form.validTo} onChange={(validTo) => setForm((now) => ({ ...now, validTo }))} chips={false} />
      <View className="mb-2 mt-3 flex-row items-center gap-3">
        <Text className="flex-1 text-sm font-medium">Switch off the old card</Text>
        <Switch value={form.disableOld} onValueChange={(disableOld) => setForm((now) => ({ ...now, disableOld }))} />
      </View>
      {problem ? <Problem text={problem} /> : null}
    </FilterSheet>
  )
}

/** One quotation: its terms, its charge lines, an estimate and the rate card as a PDF; edit / copy / renew / on-off. */
export default function QuotationView() {
  const { id, notice: firstNotice } = useLocalSearchParams()
  const pages = useSessionStore((state) => state.pages)
  const canEdit = canEditQuotations(pages)
  const queryClient = useQueryClient()
  const query = useQuery(quotationQuery(id))
  const card = query.data
  const today = todayIso()
  const [sheet, setSheet] = useState(null) // 'estimate' | 'renew' | 'active'
  const [busy, setBusy] = useState(null)
  const [notice, setNotice] = useState(firstNotice ? { ok: true, text: firstNotice } : null)

  const refreshLists = () => queryClient.invalidateQueries({ queryKey: ['quotations'] })

  const shareCard = async () => {
    setBusy('share')
    setNotice(null)
    try {
      await sharePage(await quotationsApi.rateCardHtml(card.id), `Quotation ${card.id} ${card.clientName}`)
    } catch (failure) {
      setNotice({ ok: false, text: failure.message })
    } finally {
      setBusy(null)
    }
  }

  const switchActive = async () => {
    setBusy('active')
    try {
      await quotationsApi.setActive(card.id, !card.active)
      await refreshLists()
      setNotice({ ok: true, text: card.active ? 'Quotation made inactive. Billing stops using its rates.' : 'Quotation made active.' })
    } catch (failure) {
      setNotice({ ok: false, text: failure.message })
    } finally {
      setBusy(null)
      setSheet(null)
    }
  }

  const left = card ? daysUntil(card.validTo, today) : null
  const renewHint = left != null && left > RENEW_WITHIN_DAYS ? `Renew opens ${RENEW_WITHIN_DAYS} days before it ends (in ${left} days)` : null
  const expiry = card ? expiryBadge(card, today) : null
  const prefetchForm = () => queryClient.prefetchQuery(quotationOptionsQuery)

  return (
    <StackScreen
      title="Quotation"
      subtitle={card ? `#${card.id} · ${card.clientName}` : ''}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
    >
      {notice ? (
        <Pressable
          onPress={() => setNotice(null)}
          className={`mt-1 flex-row items-center gap-2 rounded-xl border px-3 py-2 ${notice.ok ? 'border-green-600/30 bg-green-600/10' : 'border-red-600/30 bg-red-600/10'}`}
        >
          <CircleCheck size={16} color={notice.ok ? '#16a34a' : '#dc2626'} />
          <Text className={`flex-1 text-sm ${notice.ok ? 'text-green-700' : 'text-red-600'}`}>{notice.text}</Text>
        </Pressable>
      ) : null}

      {query.isLoading ? (
        <Loading kind="detail" label="Loading the quotation…" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          <Card className="mt-2">
            <View className="mb-2 flex-row flex-wrap gap-1.5">
              <Badge label={card.type} tone="primary" />
              <Badge label={card.mode} tone="grey" />
              <Badge label={card.active ? 'Active' : 'Inactive'} tone={card.active ? 'green' : 'grey'} />
              {expiry ? <Badge label={expiry.label} tone={expiry.tone} /> : null}
            </View>
            <Facts
              items={[
                ['Client', card.clientName, 'full'],
                ['Sub client', card.subClientName, 'full'],
                ['Cargo type', card.cargoTypeName, 'wide'],
                ['Container', [card.containerType, card.containerSize && `${card.containerSize} ft`].filter(Boolean).join(' · ') || 'Any'],
                ['Ports', card.ports?.length ? card.ports.join(', ') : 'Any port', 'full'],
                ['Valid from', dmy(card.validFrom)],
                ['Valid to', dmy(card.validTo)],
                ['Lines', String(card.lines.length)],
                ['Made by', [card.createdBy, dmy(card.created)].filter(Boolean).join(' · '), 'wide'],
                ['Changed by', card.updatedBy ? [card.updatedBy, dmy(card.updated)].filter(Boolean).join(' · ') : null, 'wide'],
              ]}
            />
          </Card>

          <View className="mt-3 flex-row gap-2">
            <Button className="flex-1" variant="outline" icon={Calculator} title="Estimate" onPress={() => setSheet('estimate')} />
            <Button className="flex-1" variant="outline" icon={Share2} title="Rate card" loading={busy === 'share'} onPress={shareCard} />
          </View>

          {card.client && (card.client.legalName || card.client.address?.length || card.client.gstNo) ? (
            <>
              <SectionTitle>Client on the card</SectionTitle>
              <Card>
                <Facts
                  items={[
                    ['Legal name', card.client.legalName, 'full'],
                    ['Address', card.client.address?.join(', '), 'full'],
                    ['GSTIN', card.client.gstNo, 'wide'],
                    ['Contact', card.client.contactPerson, 'wide'],
                    ['Phone', card.client.phone, 'wide'],
                    ['E-mail', card.client.email, 'full'],
                  ]}
                />
              </Card>
            </>
          ) : null}

          <SectionTitle>Charges ({card.lines.length})</SectionTitle>
          <Card>
            {card.lines.map((line, index) => (
              <ChargeLine key={line.id ?? index} line={line} last={index === card.lines.length - 1} />
            ))}
          </Card>

          {canEdit ? (
            <>
              <SectionTitle>Change</SectionTitle>
              <View className="flex-row gap-2">
                <Button
                  className="flex-1"
                  icon={Pencil}
                  title="Edit"
                  onPressIn={prefetchForm}
                  onPress={() => router.push({ pathname: '/quotations/form', params: { id: String(card.id) } })}
                />
                <Button
                  className="flex-1"
                  variant="outline"
                  icon={Copy}
                  title="Copy"
                  onPressIn={prefetchForm}
                  onPress={() => router.push({ pathname: '/quotations/form', params: { id: String(card.id), copy: '1' } })}
                />
              </View>
              <View className="mt-2 flex-row gap-2">
                <Button
                  className="flex-1"
                  variant="outline"
                  icon={RefreshCw}
                  title="Renew"
                  disabled={Boolean(renewHint)}
                  disabledHint={renewHint}
                  onPress={() => setSheet('renew')}
                />
                <Button
                  className="flex-1"
                  variant={card.active ? 'danger' : 'outline'}
                  icon={Power}
                  title={card.active ? 'Make inactive' : 'Make active'}
                  loading={busy === 'active'}
                  onPress={() => setSheet('active')}
                />
              </View>
            </>
          ) : (
            <Text className="mt-3 text-center text-xs text-muted">View only. Changing a quotation needs the Quotation page.</Text>
          )}

          <EstimateSheet open={sheet === 'estimate'} card={card} onClose={() => setSheet(null)} />
          {canEdit ? (
            <>
              <RenewSheet
                open={sheet === 'renew'}
                card={card}
                onClose={() => setSheet(null)}
                onDone={async (answer) => {
                  setSheet(null)
                  await refreshLists()
                  router.replace({
                    pathname: `/quotations/${answer.data.id}`,
                    params: { notice: answer.message || 'Quotation renewed' },
                  })
                }}
              />
              <ConfirmDialog
                open={sheet === 'active'}
                title={card.active ? 'Make this quotation inactive?' : 'Make this quotation active?'}
                message={
                  card.active
                    ? 'Billing will stop using its rates. You can make it active again later.'
                    : 'Billing will use its rates again for its dates.'
                }
                confirmLabel={card.active ? 'Make inactive' : 'Make active'}
                danger={card.active}
                loading={busy === 'active'}
                onConfirm={switchActive}
                onCancel={() => setSheet(null)}
              />
            </>
          ) : null}
        </>
      )}
    </StackScreen>
  )
}
