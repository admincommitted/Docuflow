import { useEffect, useState } from 'react'
import { Animated, Easing, Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native'

const MARK = require('../../assets/logo-full-mark.png') // 300 x 295
const TEXT = require('../../assets/logo-full-text.png') // 900 x 295
const native = Platform.OS !== 'web'

/**
 * The opening of the app, over everything once per start: the mark zooms in, "UBIQ 360" slides in beside it,
 * then the whole logo zooms towards the user and fades away. About 1.7 s; `onDone` removes it.
 */
export default function AnimatedSplash({ start, onDone }) {
  const { width } = useWindowDimensions()
  const logoWidth = Math.min(320, width * 0.78)
  const height = (logoWidth * 295) / 1200
  // made once, kept for the component's life
  const [{ mark, text, out }] = useState(() => ({ mark: new Animated.Value(0), text: new Animated.Value(0), out: new Animated.Value(0) }))

  useEffect(() => {
    if (!start) return
    Animated.sequence([
      Animated.spring(mark, { toValue: 1, friction: 6, tension: 70, useNativeDriver: native }),
      Animated.timing(text, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
      Animated.delay(450),
      Animated.timing(out, { toValue: 1, duration: 420, easing: Easing.in(Easing.cubic), useNativeDriver: native }),
    ]).start(() => onDone())
  }, [start, mark, text, out, onDone])

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.page, { opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
    >
      <Animated.View
        style={[styles.row, { transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }]}
      >
        <Animated.Image
          source={MARK}
          resizeMode="contain"
          style={{
            width: logoWidth * 0.25,
            height,
            opacity: mark.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
          }}
        />
        <View style={{ width: logoWidth * 0.75, height, overflow: 'hidden' }}>
          <Animated.View
            style={{
              opacity: text,
              transform: [{ translateX: text.interpolate({ inputRange: [0, 1], outputRange: [-logoWidth * 0.3, 0] }) }],
            }}
          >
            <Image source={TEXT} resizeMode="contain" style={{ width: logoWidth * 0.75, height }} />
          </Animated.View>
        </View>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  row: { flexDirection: 'row', alignItems: 'center' },
})
