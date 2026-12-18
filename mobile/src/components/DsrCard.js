import { memo } from 'react'
import { Pressable, View } from 'react-native'
import { CalendarClock, CircleCheck, Flame, UserCheck } from 'lucide-react-native'
import Text from './Text'
import { Badge } from './bits'
import { dmy } from '../lib/dates'
import { useTheme } from '../theme/ThemeProvider'

/** One DSR: BE / SB and its day, party, the last update (who, when), then job and who planned it. Long-press ticks it. */
function DsrCard({ row, selected, selecting, onOpen, onPrefetch, onToggle }) {
  const { colors } = useTheme()
  const party = row.importer || row.clientName
  const last = row.lastUpdate
  const press = () => (selecting ? onToggle(row) : onOpen(row))
  return (
    <Pressable
      onPress={press}
      onPressIn={() => (selecting ? null : onPrefetch?.(row))}
      onLongPress={() => onToggle(row)}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`DSR ${row.boeNo || row.jobId}, ${party ?? ''}`}
      className={`mb-2 rounded-xl border px-3 py-2.5 active:opacity-70 ${selected ? 'border-primary bg-soft' : 'border-line bg-card'}`}
    >
      <View className="flex-row items-center gap-2">
        {selecting ? (
          <View
            className={`h-5 w-5 items-center justify-center rounded-full border-2 ${selected ? 'border-primary bg-primary' : 'border-line'}`}
          >
            {selected ? <CircleCheck size={12} color="#ffffff" /> : null}
          </View>
        ) : null}
        <Text className="text-[15px] font-bold">{row.boeNo || `Job ${row.jobId}`}</Text>
        <Text className="text-xs text-muted">{dmy(row.boeDate)}</Text>
        <Badge label={row.recordType || '—'} tone="primary" />
        <View className="flex-1" />
        {row.isPriority ? <Badge label="Priority" tone="red" icon={Flame} /> : null}
        {row.totalDays != null ? <Badge label={`${row.totalDays}d`} icon={CalendarClock} /> : null}
      </View>
      {party ? (
        <Text className="mt-1 text-sm font-medium" numberOfLines={1}>
          {party}
        </Text>
      ) : null}
      {last ? (
        <Text className="mt-0.5 text-xs" numberOfLines={2}>
          {last.text}
          <Text className="text-xs text-muted">{[last.by, last.at].filter(Boolean).length ? ` · ${[last.by, last.at].filter(Boolean).join(', ')}` : ''}</Text>
        </Text>
      ) : null}
      <View className="mt-1.5 flex-row items-center gap-2">
        <Text className="flex-1 text-[11px] text-muted" numberOfLines={1}>
          {[row.jobId && `Job ${row.jobId}`, row.mawb, row.hawb].filter(Boolean).join(' · ')}
        </Text>
        {row.plannedBy ? (
          <View className="flex-row items-center gap-1">
            <UserCheck size={12} color={colors.primary} />
            <Text className="text-[11px] text-primary">{row.plannedBy}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

export default memo(DsrCard)
