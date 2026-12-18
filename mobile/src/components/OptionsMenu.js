import { useRef, useState } from 'react'
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { Check, EllipsisVertical } from 'lucide-react-native'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

/**
 * The ⋮ button of a list header and its dropdown. `groups` = [{ title, items: [{ key, label, active, count, onPress,
 * disabled, hint }] }]. A dot on the button shows that a filter other than the default is on.
 */
export default function OptionsMenu({ groups, changed }) {
  const { colors, cssVars } = useTheme()
  const { height } = useWindowDimensions()
  const button = useRef(null)
  const [at, setAt] = useState(null) // where the dropdown starts: { top, right }

  const open = () =>
    button.current?.measureInWindow((x, y, width, buttonHeight) => {
      setAt({ top: y + buttonHeight + 6, right: 12 })
    })
  const close = () => setAt(null)

  return (
    <>
      <Pressable
        ref={button}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel="List options"
        hitSlop={6}
        className="h-9 w-9 items-center justify-center rounded-full border border-line bg-card active:opacity-70"
      >
        <EllipsisVertical size={18} color={colors.ink} />
        {changed ? <View className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" /> : null}
      </Pressable>
      <Modal visible={Boolean(at)} transparent animationType="fade" onRequestClose={close}>
        <Pressable className="flex-1" style={cssVars} onPress={close}>
          {at ? (
            <Pressable
              onPress={() => {}}
              className="absolute w-60 rounded-xl border border-line bg-card py-1"
              style={{
                top: at.top,
                right: at.right,
                maxHeight: height - at.top - 24,
                shadowColor: '#000',
                shadowOpacity: 0.25,
                shadowRadius: 14,
                shadowOffset: { width: 0, height: 6 },
                elevation: 12,
              }}
            >
              <ScrollView bounces={false}>
                {groups
                  .filter((group) => group.items.length)
                  .map((group, index) => (
                    <View key={group.title} className={index ? 'mt-1 border-t border-line pt-1' : ''}>
                      <Text className="px-3 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase text-muted">{group.title}</Text>
                      {group.items.map((item) => (
                        <Pressable
                          key={item.key}
                          disabled={item.disabled}
                          onPress={() => {
                            item.onPress()
                            close()
                          }}
                          accessibilityRole="menuitem"
                          accessibilityState={{ selected: item.active, disabled: item.disabled }}
                          className={`flex-row items-center gap-2 px-3 py-1.5 active:bg-soft ${item.disabled ? 'opacity-40' : ''}`}
                        >
                          <View className="w-4">{item.active ? <Check size={15} color={colors.primary} /> : null}</View>
                          <View className="flex-1">
                            <Text className={`text-sm ${item.active ? 'font-semibold text-primary' : ''}`}>{item.label}</Text>
                            {item.disabled && item.hint ? <Text className="text-[11px] text-muted">{item.hint}</Text> : null}
                          </View>
                          {item.count != null ? (
                            <Text className="text-xs text-muted">{item.count.toLocaleString('en-IN')}</Text>
                          ) : null}
                        </Pressable>
                      ))}
                    </View>
                  ))}
              </ScrollView>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </>
  )
}
