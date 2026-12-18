import { useEffect, useState } from 'react'
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, useWindowDimensions } from 'react-native'
import { useTheme } from '../theme/ThemeProvider'

const native = Platform.OS !== 'web'

/**
 * A sheet from the bottom: the page behind darkens where it is (fades), only the sheet slides up. Stays on
 * screen while it slides away, then closes. `style` / `className` are the sheet's own.
 */
export default function BottomSheet({ open, onClose, className = '', style, children }) {
  const { height } = useWindowDimensions()
  const { cssVars } = useTheme()
  const [shown, setShown] = useState(open)
  const [progress] = useState(() => new Animated.Value(0))
  // opening shows it at once; closing keeps it until the slide is done
  if (open && !shown) setShown(true)

  useEffect(() => {
    if (!shown) return
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? 240 : 180,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: native,
    }).start(({ finished }) => {
      if (finished && !open) setShown(false)
    })
  }, [open, shown, progress])

  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, cssVars, { backgroundColor: 'rgba(0, 0, 0, 0.45)', opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        pointerEvents="box-none"
        style={[
          StyleSheet.absoluteFill,
          cssVars,
          { justifyContent: 'flex-end' },
          { transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] },
        ]}
      >
        <Animated.View className={className} style={style}>
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  )
}
