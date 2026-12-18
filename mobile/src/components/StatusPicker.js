import { useMemo, useState } from 'react'
import { FlatList, Modal, Pressable, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, Search, X } from 'lucide-react-native'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

/** Full-height list of the status steps with a filter box; the current step is marked. "Other" (first) = a status
 * written by hand: onPick({ other: true }). */
export const OTHER = { other: true, step: null, text: 'Other' }

export default function StatusPicker({ open, statuses, current, value, onPick, onClose }) {
  const { colors, cssVars } = useTheme()
  const insets = useSafeAreaInsets()
  const [text, setText] = useState('')
  const shown = useMemo(() => {
    const query = text.trim().toLowerCase()
    return query
      ? statuses.filter((status) => status.text.toLowerCase().includes(query) || String(status.step) === query)
      : statuses
  }, [statuses, text])

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-page" style={[cssVars, { paddingTop: insets.top }]}>
        <View className="flex-row items-center gap-2 border-b border-line px-4 py-3">
          <Text className="flex-1 text-lg font-bold">Pick a status</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
            <X size={22} color={colors.ink} />
          </Pressable>
        </View>
        <View className="mx-4 mt-3 h-11 flex-row items-center gap-2 rounded-xl border border-line bg-card px-3">
          <Search size={16} color={colors.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Filter statuses"
            placeholderTextColor={colors.muted}
            className="h-full flex-1 text-sm text-ink"
            style={{ outlineStyle: 'none' }}
          />
        </View>
        <FlatList
          data={text.trim() ? shown : [OTHER, ...shown]}
          keyExtractor={(status) => (status.other ? 'other' : String(status.step))}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
          renderItem={({ item }) => {
            if (item.other) {
              const chosen = value === 'other'
              return (
                <Pressable
                  onPress={() => onPick(OTHER)}
                  className={`mb-3 flex-row items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 ${chosen ? 'border-primary bg-soft' : 'border-line bg-card'}`}
                >
                  <Text className="w-7 text-xs font-semibold text-muted">+</Text>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold">Other</Text>
                    <Text className="text-[11px] text-muted">Not in the list: write the status yourself</Text>
                  </View>
                  {chosen ? <Check size={16} color={colors.primary} /> : null}
                </Pressable>
              )
            }
            const chosen = item.step === value
            const back = current != null && item.step < current
            return (
              <Pressable
                onPress={() => {
                  onPick(item)
                  setText('')
                }}
                className={`mb-1.5 flex-row items-center gap-3 rounded-xl border px-3 py-2.5 ${chosen ? 'border-primary bg-soft' : 'border-line bg-card'}`}
              >
                <Text className="w-7 text-xs font-semibold text-muted">{item.step}</Text>
                <View className="flex-1">
                  <Text className={`text-sm ${back ? 'text-muted' : ''}`}>{item.text}</Text>
                  {item.step === current ? <Text className="text-[11px] text-primary">Current step</Text> : null}
                </View>
                {chosen ? <Check size={16} color={colors.primary} /> : null}
              </Pressable>
            )
          }}
        />
      </View>
    </Modal>
  )
}
