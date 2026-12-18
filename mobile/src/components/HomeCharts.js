import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import Text from './Text'
import { BarList, ColumnChart } from './Charts'
import { ErrorBox, Loading } from './bits'
import { Card, SectionTitle, Segmented } from './ui'
import { analyticsApi } from '../api/analytics'

const TYPES = [
  { value: 'Import', label: 'Import' },
  { value: 'Export', label: 'Export' },
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TOP = 5

const dayLabel = (iso) => {
  const [, month, day] = iso.split('-')
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`
}
const top = (rows) => (rows ?? []).slice(0, TOP).map((row) => ({ label: row.name, value: row.count }))

export const chartQueries = {
  summary: { queryKey: ['analytics', 'summary'], queryFn: () => analyticsApi.summary(false), staleTime: 5 * 60_000 },
  pending: { queryKey: ['analytics', 'pending'], queryFn: () => analyticsApi.pending(false), staleTime: 5 * 60_000 },
  yearly: (type) => ({
    queryKey: ['analytics', 'yearly', type],
    queryFn: () => analyticsApi.yearly(type, false),
    staleTime: 30 * 60_000,
  }),
}

function ChartCard({ title, note, children }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        {children}
        {note ? <Text className="mt-2 text-[11px] text-muted">{note}</Text> : null}
      </Card>
    </>
  )
}

/** Home → Charts: the main web Analytics figures, one series at a time (Import or Export). */
export default function HomeCharts() {
  const [type, setType] = useState('Import')
  const summary = useQuery(chartQueries.summary)
  const pending = useQuery({ ...chartQueries.pending, enabled: type === 'Import' })
  const yearly = useQuery(chartQueries.yearly(type))

  const perDay = useMemo(
    () =>
      (summary.data?.perDay ?? []).map((day) => ({
        key: day.date,
        label: dayLabel(day.date),
        short: dayLabel(day.date),
        value: day[type] ?? 0,
      })),
    [summary.data, type],
  )
  const months = useMemo(
    () =>
      (yearly.data?.rows ?? []).slice(-12).map((row) => ({
        key: `${row.year}-${row.month}`,
        label: `${MONTHS[row.month - 1]} ${row.year}`,
        short: MONTHS[row.month - 1],
        value: row.count,
      })),
    [yearly.data],
  )
  const dayTotal = perDay.reduce((sum, day) => sum + day.value, 0)

  return (
    <View>
      <View className="mt-2 self-start">
        <Segmented small options={TYPES} value={type} onChange={setType} />
      </View>

      {summary.isLoading ? (
        <View className="mt-3">
          <Loading label="Loading charts…" kind="chart" count={3} />
        </View>
      ) : summary.error ? (
        <View className="mt-3">
          <ErrorBox message={summary.error.message} onRetry={() => summary.refetch()} />
        </View>
      ) : (
        <>
          <ChartCard
            title={`${type} jobs per day`}
            note={`${dayTotal.toLocaleString('en-IN')} in the last ${perDay.length} days · tap a bar to read it`}
          >
            <ColumnChart data={perDay} />
          </ChartCard>

          {type === 'Import' ? (
            <ChartCard title="Waiting for release (days)" note="Import jobs filed but not released yet, by how long they wait">
              {pending.isLoading ? (
                <Loading kind="bars" height={90} />
              ) : pending.data ? (
                <BarList data={pending.data.release.buckets.map((bucket) => ({ label: bucket.label, value: bucket.count }))} />
              ) : null}
            </ChartCard>
          ) : null}

          <ChartCard title={`Top ${type.toLowerCase()} parties`} note={`Last ${perDay.length} days`}>
            <BarList data={top(summary.data.parties?.[type])} unit="jobs" />
          </ChartCard>

          <ChartCard title="Top ports">
            <BarList data={top(summary.data.ports?.[type])} unit="jobs" />
          </ChartCard>

          {type === 'Import' ? (
            <ChartCard title="Top countries of origin">
              <BarList data={top(summary.data.origins?.Import)} unit="jobs" />
            </ChartCard>
          ) : null}

          <ChartCard title={`${type} jobs per month`} note="Last 12 months · tap a bar to read it">
            {yearly.isLoading ? <Loading kind="bars" height={100} /> : <ColumnChart data={months} height={100} />}
          </ChartCard>
        </>
      )}
    </View>
  )
}
