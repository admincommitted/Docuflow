import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native'
import Text from './Text'
import { Button } from './ui'
import { useTheme } from '../theme/ThemeProvider'

/** A popup that needs a written reason (reject a line, send a bill back). Confirm stays off until something is written. */
export default function ReasonDialog({ open, title, message, placeholder, confirmLabel, loading, onConfirm, onCancel }) {
  const { cssVars, colors } = useTheme()
  const [text, setText] = useState('')
  const close = () => {
    setText('')
    onCancel()
  }
  const empty = !text.trim()
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <Pressable
          className="flex-1 items-center justify-center px-6"
          style={[cssVars, { backgroundColor: 'rgba(0, 0, 0, 0.5)' }]}
          onPress={close}
        >
          <Pressable className="w-full max-w-sm rounded-2xl bg-card p-5" onPress={() => {}}>
            <Text className="text-lg font-bold">{title}</Text>
            {message ? <Text className="mt-1 text-sm text-muted">{message}</Text> : null}
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={placeholder}
              placeholderTextColor={colors.muted}
              multiline
              maxLength={500}
              autoFocus
              className="mt-3 min-h-[90px] rounded-xl border border-line px-3 py-2 text-base text-ink"
              style={{ textAlignVertical: 'top', outlineStyle: 'none' }}
            />
            <Text className="mt-1 text-right text-[11px] text-muted">{text.length}/500</Text>
            <View className="mt-3 flex-row gap-3">
              <Button title="Cancel" variant="outline" onPress={close} className="flex-1" />
              <Button
                title={confirmLabel}
                variant="danger"
                loading={loading}
                disabled={empty}
                onPress={async () => {
                  await onConfirm(text.trim())
                  setText('')
                }}
                className="flex-1"
              />
            </View>
            {empty ? <Text className="mt-1 text-center text-xs text-muted">Write the reason first</Text> : null}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  )
}
