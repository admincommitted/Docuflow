import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

const number = (value) => (Number(value) || 0).toLocaleString('en-IN')

/**
 * Columns over time, one series in the theme colour. Tap a column to read its value; the newest is read by default.
 * data: [{ key, label, short, value }] — `short` goes under the axis on a few columns only.
 */
export function ColumnChart({ data, height = 120, unit = 'jobs' }) {
  const { colors } = useTheme()
  const [picked, setPicked] = useState(null)
  if (!data.length) return <Text className="py-6 text-center text-sm text-muted">No data</Text>
  const max = Math.max(...data.map((item) => item.value), 1)
  // by default the newest column that has a value (today is often still empty)
  const newest = [...data].reverse().find((item) => item.value) ?? data[data.length - 1]
  const shown = data.find((item) => item.key === picked) ?? newest
  const tickEvery = Math.ceil(data.length / 4)
  return (
    <View>
      <Text className="text-xs text-muted">
        {shown.label}: <Text className="text-sm font-bold">{number(shown.value)}</Text> {unit}
      </Text>
      <View className="mt-2 flex-row items-end" style={{ height, gap: 2 }}>
        {data.map((item) => {
          const active = item.key === shown.key
          return (
            <Pressable
              key={item.key}
              onPress={() => setPicked(item.key)}
              accessibilityRole="button"
              accessibilityLabel={`${item.label}: ${number(item.value)}`}
              className="h-full flex-1 justify-end"
              hitSlop={{ top: 8, bottom: 8 }}
            >
              <View
                style={{
                  height: Math.max((item.value / max) * height, item.value ? 2 : 0),
                  backgroundColor: colors.primary,
                  opacity: active ? 1 : 0.55,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </Pressable>
          )
        })}
      </View>
      <View className="h-px bg-line" />
      {/* a few dates under the axis, placed by position so they are not squeezed into one column */}
      <View className="mt-1 h-4">
        {data.map((item, index) =>
          index % tickEvery === 0 ? (
            <Text
              key={item.key}
              className="absolute text-[10px] text-muted"
              numberOfLines={1}
              style={{ left: `${(index / data.length) * 100}%`, width: 48 }}
            >
              {item.short}
            </Text>
          ) : null,
        )}
      </View>
    </View>
  )
}

/** Ranked bars, one series: name above, bar below with its value at the end. data: [{ label, value }] */
export function BarList({ data, unit }) {
  const { colors } = useTheme()
  if (!data.length) return <Text className="py-4 text-center text-sm text-muted">No data</Text>
  const max = Math.max(...data.map((item) => item.value), 1)
  return (
    <View style={{ gap: 8 }}>
      {data.map((item) => (
        <View key={item.label}>
          <View className="flex-row items-baseline gap-2">
            <Text className="flex-1 text-xs" numberOfLines={1}>
              {item.label}
            </Text>
            <Text className="text-xs font-semibold">
              {number(item.value)}
              {unit ? <Text className="text-[11px] text-muted"> {unit}</Text> : null}
            </Text>
          </View>
          <View className="mt-1 h-2 rounded-full bg-line">
            <View
              className="h-2 rounded-full"
              style={{ width: `${Math.max((item.value / max) * 100, item.value ? 2 : 0)}%`, backgroundColor: colors.primary }}
            />
          </View>
        </View>
      ))}
    </View>
  )
}
