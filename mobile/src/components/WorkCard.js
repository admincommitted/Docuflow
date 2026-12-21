import { memo } from 'react'
import { Pressable, View } from 'react-native'
import { CircleAlert, Square, SquareCheck, UserRound } from 'lucide-react-native'
import Text from './Text'
import { Badge, Facts } from './bits'
import { kindOf, stateOf } from '../api/work'
import { cardLift } from './ui'
import { useTheme } from '../theme/ThemeProvider'
import { dmy } from '../lib/dates'

/**
 * One job of a Work list: BE / SB and state, party, what waits (in the theme colour), then quick facts
 * (waiting / approved / rejected, job, docket, agent …) and who sent it. Press-in starts loading the job.
 * ticked: null on a list without ticks, else whether the job is ticked; onTick(row): long-press (or a press while
 * jobs are ticked) ticks / unticks it.
 */
function WorkCard({ kind, row, onOpen, onPrefetch, ticked = null, ticking = false, onTick }) {
  const { colors, dark } = useTheme()
  const config = kindOf(kind)
  const [state, tone] = stateOf(kind, row)
  const label = row.recordType === 'export' ? 'SB' : 'BE'
  const by = config.by(row)
  return (
    <Pressable
      onPressIn={() => !ticking && onPrefetch(row)}
      onPress={() => (ticking ? onTick(row) : onOpen(row))}
      onLongPress={onTick ? () => onTick(row) : undefined}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityState={ticked == null ? undefined : { checked: ticked }}
      className="mb-3 rounded-2xl border bg-card px-4 py-3.5 active:opacity-70"
      style={[cardLift(dark), { borderColor: ticked ? colors.primary : colors.line, borderWidth: ticked ? 2 : 1 }]}
    >
      <View className="flex-row items-center gap-2">
        {ticking ? ticked ? <SquareCheck size={18} color={colors.primary} /> : <Square size={18} color={colors.muted} /> : null}
        <Text className="text-xs font-bold text-muted">{label}</Text>
        <Text className="text-base font-bold">{row.beNo || '—'}</Text>
        <Text className="text-xs font-medium text-muted">{dmy(row.beDate)}</Text>
        <View className="flex-1" />
        <Badge label={state} tone={tone} />
      </View>

      <Text className="mt-1.5 text-sm font-bold" numberOfLines={1}>
        {row.party || '—'}
      </Text>

      <Text className="mt-1.5 text-[15px] font-bold text-primary" numberOfLines={1}>
        {config.line(row)}
      </Text>

      {row.instruction ? (
        <View className="mt-1.5 flex-row items-start gap-1.5 rounded-lg bg-red-500/10 px-2 py-1.5">
          <CircleAlert size={13} color="#dc2626" style={{ marginTop: 1 }} />
          <Text className="flex-1 text-xs font-medium text-red-600" numberOfLines={2}>
            Sent back: {row.instruction}
          </Text>
        </View>
      ) : null}

      <Facts items={config.facts(row)} className="mt-3 border-t border-line pt-2.5" />

      {by ? (
        <View className="mt-2.5 flex-row items-center gap-1.5">
          <UserRound size={12} color={colors.muted} />
          <Text className="flex-1 text-xs text-muted" numberOfLines={1}>
            {by}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}

export default memo(WorkCard)
