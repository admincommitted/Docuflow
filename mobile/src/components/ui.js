import { useState } from 'react'
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft } from 'lucide-react-native'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

/** A light lift for list cards: a soft shadow under the card so it stands off the page (slight 3D, still flat). */
export const cardLift = (dark) => ({
  shadowColor: '#000',
  shadowOpacity: dark ? 0.35 : 0.07,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
})

// room under the content for the floating tab bar
export const TAB_BAR_SPACE = 80

/** A tab page: compact title row on top, scrolling content that clears the floating tab bar. */
export function Screen({ title, subtitle, onBack, right, children, scroll = true, refreshing, onRefresh }) {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const Body = scroll ? ScrollView : View
  return (
    <View className="flex-1 bg-page" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center justify-between gap-2 px-3 pb-1.5 pt-2">
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} className="-ml-1 active:opacity-60">
            <ChevronLeft size={22} color={colors.ink} />
          </Pressable>
        ) : null}
        <View className="flex-1">
          <Text className="text-lg font-bold">{title}</Text>
          {subtitle ? <Text className="mt-0.5 text-xs text-muted">{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      <Body
        className="flex-1"
        contentContainerStyle={scroll ? { paddingHorizontal: 12, paddingBottom: TAB_BAR_SPACE + insets.bottom } : undefined}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          scroll && onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
          ) : undefined
        }
      >
        {children}
      </Body>
    </View>
  )
}

export function Card({ className = '', children, ...props }) {
  return (
    <View className={`rounded-xl border border-line bg-card p-3 ${className}`} {...props}>
      {children}
    </View>
  )
}

export function SectionTitle({ children }) {
  return <Text className="mb-1.5 mt-4 text-xs font-semibold uppercase text-muted">{children}</Text>
}

/** round icon button in the title row (search, refresh …) */
export function HeaderButton({ icon: Icon, label, onPress, onPressIn }) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      className="h-9 w-9 items-center justify-center rounded-full border border-line bg-card active:opacity-70"
    >
      <Icon size={18} color={colors.ink} />
    </Pressable>
  )
}

/** Button; when disabled, `disabledHint` says why under it (same rule as the web app). */
export function Button({ title, onPress, onPressIn, variant = 'primary', loading, disabled, disabledHint, icon: Icon, className = '' }) {
  const { colors } = useTheme()
  const off = disabled || loading
  const solid = variant === 'primary' || variant === 'danger'
  const box =
    variant === 'primary'
      ? 'bg-primary'
      : variant === 'danger'
        ? 'bg-red-600'
        : 'border border-line bg-card'
  const color = solid ? '#ffffff' : colors.ink
  return (
    <View className={className}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        disabled={off}
        accessibilityRole="button"
        accessibilityState={{ disabled: off }}
        className={`h-12 flex-row items-center justify-center gap-2 rounded-xl px-4 ${box} ${off ? 'opacity-50' : 'active:opacity-80'}`}
      >
        {loading ? <ActivityIndicator color={color} /> : Icon ? <Icon size={18} color={color} /> : null}
        <Text className="text-base font-semibold" style={{ color }}>
          {title}
        </Text>
      </Pressable>
      {disabled && disabledHint ? <Text className="mt-1 text-center text-xs text-muted">{disabledHint}</Text> : null}
    </View>
  )
}

export function Field({ label, icon: Icon, right, error, ...props }) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  return (
    <View className="mb-3">
      {label ? <Text className="mb-1 text-sm font-medium">{label}</Text> : null}
      <View
        className={`h-12 flex-row items-center gap-2 rounded-xl border bg-card px-3 ${focused ? 'border-primary' : 'border-line'}`}
      >
        {Icon ? <Icon size={18} color={colors.muted} /> : null}
        <TextInput
          placeholderTextColor={colors.muted}
          className="h-full flex-1 text-base text-ink"
          style={{ outlineStyle: 'none' }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
        />
        {right}
      </View>
      {error ? <Text className="mt-1 text-xs text-red-600">{error}</Text> : null}
    </View>
  )
}

/** Choice between a few options in one row (Light / Dark …). */
/** A row of choices; each button is as wide as its words at least, and they share any room left. */
export function Segmented({ options, value, onChange, small }) {
  return (
    <View className={`flex-row border border-line bg-card ${small ? 'rounded-lg p-0.5' : 'rounded-xl p-1'}`}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            className={`grow basis-auto items-center justify-center ${small ? 'h-7 rounded-md px-3' : 'h-9 rounded-lg px-2'} ${active ? 'bg-primary' : ''}`}
          >
            <Text className={`font-semibold ${small ? 'text-xs' : 'text-sm'}`} style={active ? { color: '#ffffff' } : undefined}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** "Are you sure?" popup, the same on Android, iPhone and web. */
export function ConfirmDialog({ open, title, message, confirmLabel, danger, loading, onConfirm, onCancel }) {
  // a popup opens outside the app's root view, so it gets the theme colours again
  const { cssVars } = useTheme()
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        className="flex-1 items-center justify-center px-8"
        style={[cssVars, { backgroundColor: 'rgba(0, 0, 0, 0.5)' }]}
        onPress={onCancel}
      >
        <Pressable className="w-full max-w-sm rounded-2xl bg-card p-5" onPress={() => {}}>
          <Text className="text-lg font-bold">{title}</Text>
          {message ? <Text className="mt-1 text-sm text-muted">{message}</Text> : null}
          <View className="mt-5 flex-row gap-3">
            <Button title="Cancel" variant="outline" onPress={onCancel} className="flex-1" />
            <Button
              title={confirmLabel}
              variant={danger ? 'danger' : 'primary'}
              loading={loading}
              onPress={onConfirm}
              className="flex-1"
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
