import { Pressable, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Clock, FileWarning } from 'lucide-react-native'
import Text from '../components/Text'
import StackScreen from '../components/StackScreen'
import { Badge, ErrorBox, Loading } from '../components/bits'
import { Card, SectionTitle } from '../components/ui'
import { jobsApi, summaryQuery } from '../api/jobs'
import { useTheme } from '../theme/ThemeProvider'
import { dmy } from '../lib/dates'

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

function Count({ label, value, tone }) {
  return (
    <View className="w-1/3 py-2">
      <Text className={`text-xl font-bold ${tone ?? ''}`}>{(value ?? 0).toLocaleString('en-IN')}</Text>
      <Text className="text-[11px] text-muted">{label}</Text>
    </View>
  )
}

/** A party's last 90 days: jobs, open, delayed, docs missing, money (for allowed users) and the last jobs. */
export default function PartyScreen() {
  const { name } = useLocalSearchParams()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['party', name], queryFn: () => jobsApi.party(name), enabled: Boolean(name) })
  const data = query.data

  return (
    <StackScreen title="Party Summary" subtitle={data ? `${name}\nLast ${data.days} days, since ${data.from}` : name} subtitleLines={4}>
      {query.isLoading ? (
        <Loading kind="detail" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          {Object.entries(data.counts)
            .filter(([, counts]) => counts.jobs)
            .map(([type, counts]) => (
              <View key={type}>
                <SectionTitle>{type === 'export' ? 'Export' : 'Import'}</SectionTitle>
                <Card className="flex-row flex-wrap py-1">
                  <Count label="Jobs" value={counts.jobs} />
                  <Count label="Open" value={counts.open} />
                  <Count label="Closed" value={counts.closed} />
                  <Count label="Delayed" value={counts.delayed} tone={counts.delayed ? 'text-red-600' : ''} />
                  <Count label="Docs missing" value={counts.docsMissing} tone={counts.docsMissing ? 'text-amber-600' : ''} />
                  {data.money?.[type] ? (
                    <Text className="w-full pb-2 text-xs text-muted">
                      Expense {money(data.money[type].expense)} · Billed {money(data.money[type].billed)}
                      {data.money[type].noBill ? ` · ${data.money[type].noBill} without a bill` : ''}
                      {data.money.limitedTo ? ` (last ${data.money.limitedTo} jobs)` : ''}
                    </Text>
                  ) : null}
                </Card>
              </View>
            ))}

          <SectionTitle>Last jobs</SectionTitle>
          {data.lastJobs.map((job) => (
            <Pressable
              key={`${job.recordType}-${job.id}`}
              onPressIn={() => queryClient.prefetchQuery(summaryQuery(job.recordType, job.id))}
              onPress={() => router.push(`/job/${job.recordType}/${job.id}`)}
              className="mb-2 flex-row items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5 active:opacity-70"
            >
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Text className="text-[15px] font-bold">{job.beNo}</Text>
                  <Text className="text-xs text-muted">{dmy(job.beDate)}</Text>
                  {job.isClosed ? <Badge label="Closed" /> : null}
                </View>
                <View className="mt-1 flex-row flex-wrap gap-1.5">
                  {job.delay ? <Badge label={`${job.delay.days}d late`} tone="red" icon={Clock} /> : null}
                  {job.missingDocs?.length ? (
                    <Badge label={`${job.missingDocs.length} docs missing`} tone="amber" icon={FileWarning} />
                  ) : null}
                  {job.jobId ? <Badge label={`Job ${job.jobId}`} /> : null}
                </View>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          ))}
        </>
      )}
    </StackScreen>
  )
}
