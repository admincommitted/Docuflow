import { Pressable, Share, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Boxes,
  Check,
  ChevronRight,
  Clock,
  FileCheck2,
  FileWarning,
  Hash,
  Plane,
  Receipt,
  Share2,
  Ship,
  UsersRound,
} from 'lucide-react-native'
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

/** one fact of the Shipment card: a small tinted tile; wide ones take the whole row */
function Tile({ label, value, wide }) {
  if (value == null || value === '') return null
  return (
    <View className={`${wide ? 'w-full' : 'w-1/2'} p-1`}>
      <View className="rounded-xl bg-soft px-3 py-2">
        <Text className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</Text>
        <Text className="mt-0.5 text-sm font-semibold" numberOfLines={wide ? 3 : 2}>
          {value}
        </Text>
      </View>
    </View>
  )
}

/** a titled group of tiles; left out when none of its facts is known */
function TileGroup({ icon: Icon, title, facts }) {
  const { colors } = useTheme()
  if (!facts.some(([, value]) => value != null && value !== '')) return null
  return (
    <View className="mt-3">
      <View className="mb-1 flex-row items-center gap-1.5 px-1">
        <Icon size={13} color={colors.primary} />
        <Text className="text-[11px] font-bold uppercase tracking-wide text-primary">{title}</Text>
      </View>
      <View className="flex-row flex-wrap">
        {facts.map(([label, value, wide]) => (
          <Tile key={label} label={label} value={value} wide={wide} />
        ))}
      </View>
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
      title="Job Details"
      subtitle={job ? [`${label} ${job.beNo}`, dmy(job.beDate), job.mode, type === 'export' ? 'Export' : 'Import'].filter(Boolean).join(' · ') : ''}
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
          <View className="overflow-hidden rounded-2xl border bg-card" style={{ borderColor: `${colors.primary}66` }}>
            <View className="flex-row items-center gap-2.5 px-4 py-3" style={{ backgroundColor: `${colors.primary}1A` }}>
              <View className="h-9 w-9 items-center justify-center rounded-full bg-primary">
                {job.mawbNo && !job.containerNo ? <Plane size={17} color="#ffffff" /> : <Ship size={17} color="#ffffff" />}
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-bold">Shipment details</Text>
                <Text className="text-xs text-muted" numberOfLines={1}>
                  {[job.jobId ? `Job ${job.jobId}` : null, job.portCode, job.docketNo ? `Docket ${job.docketNo}` : null].filter(Boolean).join(' · ') || 'Job facts'}
                </Text>
              </View>
            </View>
            <View className="px-2 pb-3">
              <TileGroup
                icon={Hash}
                title="Reference"
                facts={[
                  ['Job', job.jobId],
                  ['Port', job.portCode],
                  ['Docket', job.docketNo],
                  ['Gatepass', dmy(job.gatepassDate)],
                ]}
              />
              <TileGroup
                icon={Plane}
                title="Transport"
                facts={[
                  ['MAWB / MBL', job.mawbNo],
                  ['HAWB / HBL', job.hawbNo],
                  ['Airline', job.airline],
                  ['IGM', job.igmNo ? `${job.igmNo} · ${job.igmDate ?? ''}` : null],
                  ['Container', job.containerNo, true],
                ]}
              />
              <TileGroup
                icon={Boxes}
                title="Cargo"
                facts={[
                  ['Packages', job.packages],
                  ['Weight', job.weight],
                  ['Description', job.description, true],
                ]}
              />
              <TileGroup
                icon={UsersRound}
                title="People and place"
                facts={[
                  ['Client', job.clientName, true],
                  ['Location', job.currentLocation],
                  ['DSR user', job.dsrUser],
                ]}
              />
            </View>
          </View>
        </>
      )}
    </StackScreen>
  )
}
