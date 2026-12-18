import { memo } from 'react'
import { Pressable, View } from 'react-native'
import { CircleAlert, CircleCheck, Clock, FileWarning, Lock } from 'lucide-react-native'
import Text from './Text'
import { Badge, Facts } from './bits'
import { cardLift } from './ui'
import { shortMoney, shortNumber } from '../lib/format'
import { useTheme } from '../theme/ThemeProvider'
import { dmy } from '../lib/dates'

/**
 * One job in a list. Shows what people open a job for most: where it stands (or why it is late), then six
 * quick facts (packages, weight, value, duty / FOB, IGM or LEO, MAWB …) so most questions are answered
 * without opening it. Empty facts are left out. The tracker starts loading when the finger touches the card.
 */
function JobCard({ job, type, onOpen, onPrefetch }) {
  const { dark } = useTheme()
  const isImport = type === 'import'
  const docsMissing = job.missingDocs?.length ?? 0
  const weight = shortNumber(job.weight)
  const facts = isImport
    ? [
        ['Job', job.jobId],
        ['Pkgs / Wt', [shortNumber(job.packages), weight && `${weight} kg`].filter(Boolean).join(' · ') || null],
        ['Duty', shortMoney(job.dutyValue)],
        ['Assessable', shortMoney(job.assessableValue)],
        ['IGM', job.igmNo ? `${job.igmNo}${job.igmDate ? ` · ${dmy(job.igmDate)}` : ''}` : null],
        ['Gatepass', dmy(job.gatepassDate) || job.gatepassNo],
        ['MAWB / MBL', job.mawbNo],
        ['HAWB / HBL', job.hawbNo],
        ['Port', job.portCode],
      ]
    : [
        ['Job', job.jobId],
        ['Pkgs / Wt', [shortNumber(job.packages), weight && `${weight} kg`].filter(Boolean).join(' · ') || null],
        ['FOB', shortMoney(job.fobValue)],
        ['Invoice', shortMoney(job.invoiceValue)],
        ['LEO', dmy(job.leoDate)],
        ['Destination', job.destination],
        ['MAWB / MBL', job.mawbNo],
        ['HAWB / HBL', job.hawbNo],
        ['Port', job.portCode],
      ]
  // at most six cells so a card stays one glance tall
  const shownFacts = facts.filter(([, value]) => value).slice(0, 6)

  return (
    <Pressable
      onPress={() => onOpen(job)}
      onPressIn={() => onPrefetch?.(job)}
      accessibilityRole="button"
      accessibilityLabel={`${isImport ? 'BE' : 'SB'} ${job.beNo}, ${job.partyName ?? ''}`}
      className="mb-3 rounded-2xl border border-line bg-card px-4 py-3.5 active:opacity-70"
      style={cardLift(dark)}
    >
      <View className="flex-row items-center gap-2">
        <Text className="text-base font-bold">{job.beNo || '—'}</Text>
        <Text className="text-xs font-medium text-muted">{dmy(job.beDate)}</Text>
        <View className="flex-1" />
        {job.isClosed ? <Badge label="Closed" icon={Lock} /> : null}
        {job.delay ? <Badge label={`${job.delay.days}d late`} tone="red" icon={Clock} /> : null}
      </View>

      {job.partyName ? (
        <Text className="mt-1.5 text-sm font-bold" numberOfLines={1}>
          {job.partyName}
        </Text>
      ) : null}

      {job.delay ? (
        <View className="mt-1.5 flex-row items-center gap-1.5 rounded-lg bg-red-500/10 px-2 py-1">
          <CircleAlert size={13} color="#dc2626" />
          <Text className="flex-1 text-xs font-medium text-red-600" numberOfLines={1}>
            {job.delay.text.replace(/\s*\(.*\)\s*$/, '')}
          </Text>
        </View>
      ) : null}
      {job.status ? (
        <Text className="mt-1.5 text-xs text-muted" numberOfLines={1}>
          {job.status}
        </Text>
      ) : null}

      <Facts items={shownFacts} className="mt-3 border-t border-line pt-2.5" />

      {job.description || docsMissing || job.missingDocs ? (
        <View className="mt-2.5 flex-row items-center gap-2">
          <Text className="flex-1 text-xs text-muted" numberOfLines={1}>
            {job.description || (job.dsrUser ? `DSR by ${job.dsrUser}` : '')}
          </Text>
          {docsMissing ? (
            <Badge label={`${docsMissing} docs missing`} tone="amber" icon={FileWarning} />
          ) : job.missingDocs ? (
            <Badge label="Docs ok" tone="green" icon={CircleCheck} />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  )
}

export default memo(JobCard)
