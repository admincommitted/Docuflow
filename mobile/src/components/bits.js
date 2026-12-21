import { useEffect, useState } from 'react'
import { Animated, Platform, Pressable, View } from 'react-native'
import { CircleAlert, RefreshCw } from 'lucide-react-native'
import { cssInterop } from 'nativewind'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

const TONES = {
  red: { box: 'bg-red-500/15', text: 'text-red-600' },
  amber: { box: 'bg-amber-500/15', text: 'text-amber-600' },
  green: { box: 'bg-green-500/15', text: 'text-green-600' },
  primary: { box: 'bg-soft', text: 'text-primary' },
  grey: { box: 'bg-line', text: 'text-muted' },
}

export function Badge({ label, tone = 'grey', icon: Icon }) {
  const { colors } = useTheme()
  const style = TONES[tone]
  const iconColor = { red: '#dc2626', amber: '#d97706', green: '#16a34a', primary: colors.primary, grey: colors.muted }[tone]
  return (
    <View className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${style.box}`}>
      {Icon ? <Icon size={11} color={iconColor} /> : null}
      <Text className={`text-[11px] font-semibold ${style.text}`}>{label}</Text>
    </View>
  )
}

/** a filter chip; `count` shows how many rows it keeps */
export function Chip({ label, active, count, onPress, disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      className={`h-8 flex-row items-center rounded-full border px-3 ${active ? 'border-primary bg-primary' : 'border-line bg-card'} ${disabled ? 'opacity-40' : ''}`}
    >
      <Text className="text-xs font-semibold" style={active ? { color: '#ffffff' } : undefined}>
        {label}
        {count != null ? ` (${count})` : ''}
      </Text>
    </Pressable>
  )
}

// Animated.View does not read className by itself
cssInterop(Animated.View, { className: 'style' })

/** A grey block that gently pulses while data loads. */
export function Skeleton({ className = '', style }) {
  const [pulse] = useState(() => new Animated.Value(0.45))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0.45, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse])
  return <Animated.View className={`rounded-md bg-line ${className}`} style={[{ opacity: pulse }, style]} />
}

/** A list card shape: number + badge, party, status, refs. */
function CardSkeleton() {
  return (
    <View className="mb-3 rounded-2xl border border-line bg-card px-4 py-3.5">
      <View className="flex-row items-center gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-16" />
        <View className="flex-1" />
        <Skeleton className="h-4 w-14 rounded-full" />
      </View>
      <Skeleton className="mt-3 h-3.5 w-4/5" />
      <Skeleton className="mt-2 h-3 w-1/2" />
      <View className="mt-3 flex-row items-center gap-2">
        <Skeleton className="h-3 w-2/5" />
        <View className="flex-1" />
        <Skeleton className="h-4 w-20 rounded-full" />
      </View>
    </View>
  )
}

function Bars({ height = 110 }) {
  return (
    <View className="flex-row items-end gap-2" style={{ height }}>
      {[55, 80, 40, 95, 65, 75, 45, 85].map((value, index) => (
        <Skeleton key={index} className="flex-1 rounded-b-none rounded-t-md" style={{ height: `${value}%` }} />
      ))}
    </View>
  )
}

const SKELETONS = {
  cards: ({ count }) => Array.from({ length: count ?? 5 }, (_, index) => <CardSkeleton key={index} />),
  detail: () => (
    <>
      <View className="mt-2 rounded-2xl border border-line bg-card p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-2 h-3 w-1/2" />
        <Skeleton className="mt-3 h-4 w-24 rounded-full" />
      </View>
      <Skeleton className="mb-2 mt-5 h-3 w-32" />
      <View className="rounded-2xl border border-line bg-card px-4">
        {[0, 1, 2, 3].map((index) => (
          <View key={index} className="border-b border-line py-3">
            <View className="flex-row justify-between">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3.5 w-16" />
            </View>
            <Skeleton className="mt-2 h-3 w-3/5" />
          </View>
        ))}
      </View>
    </>
  ),
  rows: ({ count }) => (
    <View className="rounded-2xl border border-line bg-card px-4">
      {Array.from({ length: count ?? 3 }, (_, index) => (
        <View key={index} className="flex-row items-center gap-3 border-b border-line py-3">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <View className="flex-1">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="mt-2 h-3 w-2/5" />
          </View>
        </View>
      ))}
    </View>
  ),
  tiles: ({ count }) => (
    <>
      <Skeleton className="mb-2 mt-4 h-3 w-20" />
      <View className="flex-row flex-wrap justify-between gap-y-2">
        {Array.from({ length: count ?? 6 }, (_, index) => (
          <View key={index} className="w-[49%] rounded-xl border border-line bg-card px-3 py-3">
            <Skeleton className="h-5 w-12" />
            <Skeleton className="mt-2 h-3 w-3/4" />
          </View>
        ))}
      </View>
    </>
  ),
  bars: ({ height }) => <Bars height={height} />,
  chart: ({ count, height }) =>
    Array.from({ length: count ?? 1 }, (_, index) => (
      <View key={index} className="mb-3 rounded-2xl border border-line bg-card p-4">
        <Skeleton className="h-3.5 w-1/3" />
        <Skeleton className="mt-2 h-3 w-1/2" />
        <View className="mt-4">
          <Bars height={height} />
        </View>
      </View>
    )),
}

/** Loading placeholder: a skeleton shaped like what is coming (cards, detail, rows, tiles, chart). */
/** Small label / value cells in rows of three; empty values are left out. A third item 'wide' / 'full' gives long values 2/3 or the whole row. */
/** label / value pairs in a grid; auto = each as wide as its text, packed in rows (only 'full' takes a whole row) */
export function Facts({ items, className = '', auto = false }) {
  const shown = items.filter(([, value]) => value != null && value !== '')
  if (!shown.length) return null
  const width = (size) =>
    size === 'full' ? 'w-full' : auto ? 'max-w-full' : size === 'wide' ? 'w-2/3 pr-2' : 'w-1/3 pr-2'
  return (
    <View className={`flex-row flex-wrap ${auto ? 'gap-y-1.5' : 'gap-y-2'} ${className}`}>
      {shown.map(([label, value, size]) => (
        <View key={label} className={width(size)} style={auto && size !== 'full' ? { marginRight: 18 } : undefined}>
          <Text className="text-[10px] font-medium uppercase tracking-wide text-muted" numberOfLines={1}>
            {label}
          </Text>
          <Text className="mt-0.5 text-[13px] font-semibold" numberOfLines={1}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  )
}

export function Loading({ label = 'Loading…', kind = 'cards', count, height }) {
  const Shape = SKELETONS[kind] ?? SKELETONS.cards
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label}>
      <Shape count={count} height={height} />
    </View>
  )
}

export function ErrorBox({ message, onRetry }) {
  const { colors } = useTheme()
  return (
    <View className="items-center rounded-2xl border border-line bg-card p-5">
      <CircleAlert size={22} color="#dc2626" />
      <Text className="mt-2 text-center text-sm">{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} className="mt-3 flex-row items-center gap-1.5 rounded-full bg-soft px-4 py-2">
          <RefreshCw size={14} color={colors.primary} />
          <Text className="text-sm font-semibold text-primary">Try again</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

export function Empty({ icon: Icon, title, hint }) {
  const { colors } = useTheme()
  return (
    <View className="items-center px-6 py-12">
      {Icon ? <Icon size={28} color={colors.muted} /> : null}
      <Text className="mt-2 text-base font-semibold">{title}</Text>
      {hint ? <Text className="mt-1 text-center text-sm text-muted">{hint}</Text> : null}
    </View>
  )
}

/** A red line with what went wrong, in plain words. */
export function Problem({ text }) {
  return (
    <View className="mt-3 flex-row items-center gap-2 rounded-xl border border-red-600/30 bg-red-600/10 px-3 py-2">
      <CircleAlert size={16} color="#dc2626" />
      <Text className="flex-1 text-sm text-red-600">{text}</Text>
    </View>
  )
}
