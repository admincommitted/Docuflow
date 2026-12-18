import { useEffect, useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, SearchX, X } from 'lucide-react-native'
import Text from '../components/Text'
import StackScreen from '../components/StackScreen'
import { Badge, Empty, ErrorBox, Loading } from '../components/bits'
import { jobsApi, summaryQuery } from '../api/jobs'
import { useTheme } from '../theme/ThemeProvider'
import { dmy } from '../lib/dates'

const WAIT_MS = 300

/** One box for every job: BE / SB, job no, MAWB, HAWB, docket, container or party, Import and Export together. */
export default function SearchScreen() {
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), WAIT_MS)
    return () => clearTimeout(timer)
  }, [text])

  const results = useQuery({
    queryKey: ['search', q],
    queryFn: () => jobsApi.search(q),
    enabled: q.length >= 3,
    staleTime: 60_000,
  })

  return (
    <StackScreen title="Search jobs" subtitle="BE / SB, job, MAWB, HAWB, docket, container or party">
      <View className="h-12 flex-row items-center gap-2 rounded-xl border border-primary bg-card px-3">
        <TextInput
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder="Type at least 3 letters"
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
          returnKeyType="search"
          className="h-full flex-1 text-base text-ink"
          style={{ outlineStyle: 'none' }}
        />
        {text ? (
          <Pressable onPress={() => setText('')} hitSlop={8} accessibilityLabel="Clear">
            <X size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View className="mt-3">
        {q.length < 3 ? (
          <Text className="text-sm text-muted">Results show while you type. The newest 20 matches are listed.</Text>
        ) : results.isLoading ? (
          <Loading label="Searching…" />
        ) : results.error ? (
          <ErrorBox message={results.error.message} onRetry={() => results.refetch()} />
        ) : !results.data?.length ? (
          <Empty icon={SearchX} title="No job found" hint="Check the number, or type a few more letters." />
        ) : (
          results.data.map((job) => (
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
                  <Badge label={job.recordType === 'export' ? 'Export' : 'Import'} tone="primary" />
                  {job.mode ? <Badge label={job.mode} /> : null}
                </View>
                <Text className="mt-0.5 text-sm" numberOfLines={1}>
                  {job.partyName}
                </Text>
                <Text className="text-[11px] text-muted">
                  {[job.jobId && `Job ${job.jobId}`, job.portCode, job.matched && `matched ${job.matched}`]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          ))
        )}
      </View>
    </StackScreen>
  )
}
