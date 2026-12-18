import { Pressable, Share, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, Clock, FileCheck2, FileWarning, Share2, Receipt } from 'lucide-react-native'
import Text from '../../../components/Text'
import StackScreen from '../../../components/StackScreen'
import { Badge, ErrorBox, Loading } from '../../../components/bits'
import { Card, HeaderButton, SectionTitle } from '../../../components/ui'
import { summaryQuery } from '../../../api/jobs'
import { historyQuery } from '../../../api/dsr'
import { docsQuery } from '../../../api/docs'
import { workFileQuery } from '../../../api/work'
import { canOpen, useSessionStore } from '../../../store/sessionStore'
import { useTheme } from '../../../theme/ThemeProvider'
import { dmy } from '../../../lib/dates'

const money = (value) => (value == null ? '—' : `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`)

function Fact({ label, value }) {
  if (value == null || value === '') return null
  return (
    <View className="w-1/2 py-1.5 pr-2">
      <Text className="text-[11px] text-muted">{label}</Text>
      <Text className="text-sm font-medium" numberOfLines={2}>
        {value}
      </Text>
    </View>
  )
}

/** the milestones down the left, each with its date and the days since the one before */
function Timeline({ steps }) {
  const { colors } = useTheme()
  return (
    <Card className="py-3">
      {steps.map((step, index) => {
        const last = index === steps.length - 1
        return (
          <View key={step.key} className="flex-row gap-3">
            <View className="items-center">
              <View
                className={`h-5 w-5 items-center justify-center rounded-full ${step.done ? 'bg-primary' : 'border-2 border-line bg-card'}`}
              >
                {step.done ? <Check size={12} color="#ffffff" strokeWidth={3} /> : null}
              </View>
              {last ? null : (
                <View className="w-0.5 flex-1" style={{ backgroundColor: step.done ? colors.primary : colors.line }} />
              )}
            </View>
            <View className={`flex-1 flex-row items-start justify-between ${last ? '' : 'pb-4'}`}>
              <Text className={`text-sm ${step.done ? 'font-semibold' : 'text-muted'}`}>{step.label}</Text>
              <View className="items-end">
                <Text className="text-xs">{step.date ? dmy(step.date) : step.done ? 'Done' : '—'}</Text>
                {step.gapDays != null ? <Text className="text-[11px] text-muted">+{step.gapDays} days</Text> : null}
              </View>
            </View>
          </View>
        )
      })}
    </Card>
  )
}

export default function JobTracker() {
  const { type, id } = useLocalSearchParams()
  const { colors } = useTheme()
  const query = useQuery(summaryQuery(type, id))
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const canDsr = canOpen(pages, 'dsr-review', 'dsr-close', 'dsr-plan')
  const data = query.data
  const job = data?.job
  const label = type === 'export' ? 'SB' : 'BE'
  const gatepassDone = Boolean(data?.timeline?.find((step) => step.key === 'gatepass')?.done)

  const share = () => {
    if (!job) return
    const lines = [
      `${label} ${job.beNo} · ${dmy(job.beDate)}`,
      job.partyName,
      job.jobId && `Job ${job.jobId}`,
      job.mawbNo && `MAWB ${job.mawbNo}${job.hawbNo ? ` / HAWB ${job.hawbNo}` : ''}`,
      data.dsr?.status && `Status: ${data.dsr.status}`,
      data.delay?.text,
    ].filter(Boolean)
    Share.share({ message: lines.join('\n') }).catch(() => {})
  }

  return (
    <StackScreen
      title={job ? `${label} ${job.beNo}` : `${label} job`}
      subtitle={job ? [dmy(job.beDate), job.mode, type === 'export' ? 'Export' : 'Import'].filter(Boolean).join(' · ') : ''}
      right={job ? <HeaderButton icon={Share2} label="Share" onPress={share} /> : null}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
    >
      {query.isLoading ? (
        <Loading label="Loading the job…" kind="detail" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          <Card>
            {job.partyName ? (
              <Pressable
                onPress={() => router.push({ pathname: '/party', params: { name: job.partyName } })}
                accessibilityRole="button"
                className="flex-row items-center"
              >
                <Text className="flex-1 text-base font-semibold text-primary" numberOfLines={2}>
                  {job.partyName}
                </Text>
                <ChevronRight size={18} color={colors.primary} />
              </Pressable>
            ) : null}
            <View className="mt-2 flex-row flex-wrap gap-1.5">
              {job.isClosed ? <Badge label="Closed" /> : <Badge label="Open" tone="primary" />}
              {data.delay ? <Badge label={`${data.delay.days}d late`} tone="red" icon={Clock} /> : null}
              {data.documents?.missing?.length ? (
                <Badge label={`${data.documents.missing.length} docs missing`} tone="amber" icon={FileWarning} />
              ) : (
                <Badge label="Docs ok" tone="green" icon={FileCheck2} />
              )}
            </View>
            {data.delay ? <Text className="mt-2 text-sm text-red-600">{data.delay.text}</Text> : null}
          </Card>

          <SectionTitle>Milestones</SectionTitle>
          <Timeline steps={data.timeline ?? []} />

          {data.dsr ? (
            <>
              <SectionTitle>Daily status (DSR)</SectionTitle>
              <Card>
                <Text className="text-sm">{data.dsr.status || 'No status yet'}</Text>
                <View className="mt-2 flex-row flex-wrap gap-1.5">
                  {data.dsr.planningStatus ? <Badge label={`Planning: ${data.dsr.planningStatus}`} tone="primary" /> : null}
                  {data.dsr.by ? <Badge label={`By ${data.dsr.by}`} /> : null}
                </View>
                {data.dsr.lastUpdate ? <Text className="mt-2 text-xs text-muted">{data.dsr.lastUpdate}</Text> : null}
                {data.dsr.id && canDsr ? (
                  <Pressable
                    onPressIn={() => queryClient.prefetchQuery(historyQuery(data.dsr.id))}
                    onPress={() => router.push(`/dsr/${data.dsr.id}`)}
                    accessibilityRole="button"
                    className="mt-3 flex-row items-center justify-between border-t border-line pt-3"
                  >
                    <Text className="text-sm font-semibold text-primary">
                      {canOpen(pages, 'dsr-review') ? 'Update status · full history' : 'Full history'}
                    </Text>
                    <ChevronRight size={18} color={colors.primary} />
                  </Pressable>
                ) : null}
              </Card>
            </>
          ) : null}

          {data.documents ? (
            <>
              <SectionTitle>Documents</SectionTitle>
              <Card>
                {data.documents.required.map((name) => {
                  const missing = data.documents.missing.includes(name)
                  // the gatepass copy is asked for only once the gatepass is done
                  const notDue = !missing && /gatepass/i.test(name) && !gatepassDone
                  return (
                    <View key={name} className="flex-row items-center gap-2 py-1">
                      {missing ? (
                        <FileWarning size={16} color="#d97706" />
                      ) : notDue ? (
                        <Clock size={16} color={colors.muted} />
                      ) : (
                        <Check size={16} color="#16a34a" />
                      )}
                      <Text className={`flex-1 text-sm ${missing ? 'text-amber-600' : notDue ? 'text-muted' : ''}`}>{name}</Text>
                      <Text className="text-xs text-muted">{missing ? 'Missing' : notDue ? 'Not due yet' : 'Done'}</Text>
                    </View>
                  )
                })}
                <Text className="mt-2 text-xs text-muted">
                  {data.documents.uploadedTotal} file(s) uploaded
                  {data.documents.uploaded
                    .filter((item) => item.count)
                    .map((item) => ` · ${item.label} ${item.count}`)
                    .join('')}
                </Text>
                <Pressable
                  onPressIn={() => queryClient.prefetchQuery(docsQuery(type, id))}
                  onPress={() => router.push(`/docs/${type}/${id}`)}
                  accessibilityRole="button"
                  className="mt-3 flex-row items-center justify-between border-t border-line pt-3"
                >
                  <Text className="text-sm font-semibold text-primary">Open, share or add documents</Text>
                  <ChevronRight size={18} color={colors.primary} />
                </Pressable>
              </Card>
            </>
          ) : null}

          {canOpen(pages, type === 'export' ? 'export-operation' : 'import-operation') ? (
            <Pressable
              onPressIn={() => queryClient.prefetchQuery(workFileQuery(type, id))}
              onPress={() => router.push(`/expense/${type}/${id}`)}
              accessibilityRole="button"
              className="mt-3 flex-row items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 active:opacity-70"
            >
              <Receipt size={18} color={colors.primary} />
              <Text className="flex-1 text-sm font-semibold text-primary">Add an expense · send for approval</Text>
              <ChevronRight size={18} color={colors.primary} />
            </Pressable>
          ) : null}

          {data.money ? (
            <>
              <SectionTitle>Expense and bill</SectionTitle>
              <Card className="flex-row">
                <Fact label={`Expenses (${data.money.lines} lines)`} value={money(data.money.expense)} />
                <Fact label="Billed" value={data.money.billed == null ? '—' : money(data.money.billed)} />
                {data.money.noBill ? (
                  <View className="absolute right-3 top-3">
                    <Badge label="No bill yet" tone="amber" />
                  </View>
                ) : null}
              </Card>
            </>
          ) : null}

          <SectionTitle>Shipment</SectionTitle>
          <Card className="flex-row flex-wrap">
            <Fact label="Job" value={job.jobId} />
            <Fact label="Port" value={job.portCode} />
            <Fact label="Docket" value={job.docketNo} />
            <Fact label="MAWB / MBL" value={job.mawbNo} />
            <Fact label="HAWB / HBL" value={job.hawbNo} />
            <Fact label="Airline" value={job.airline} />
            <Fact label="Packages / weight" value={job.packages || job.weight ? `${job.packages ?? '—'} / ${job.weight ?? '—'}` : null} />
            <Fact label="IGM" value={job.igmNo ? `${job.igmNo} · ${job.igmDate ?? ''}` : null} />
            <Fact label="Gatepass" value={dmy(job.gatepassDate)} />
            <Fact label="Container" value={job.containerNo} />
            <Fact label="Client" value={job.clientName} />
            <Fact label="Description" value={job.description} />
            <Fact label="Location" value={job.currentLocation} />
            <Fact label="DSR user" value={job.dsrUser} />
          </Card>
        </>
      )}
    </StackScreen>
  )
}
