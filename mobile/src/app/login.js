import { useEffect, useRef, useState } from 'react'
import { Image, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Eye, EyeOff, Lock, Mail, Plane, Ship, Truck } from 'lucide-react-native'
import Text from '../components/Text'
import { Button, Field } from '../components/ui'
import { authApi, settingsApi } from '../api/client'
import { useSessionStore } from '../store/sessionStore'
import { useAppearanceStore } from '../store/appearanceStore'
import { useTheme } from '../theme/ThemeProvider'

const LOGO = require('../../assets/logo-full.png') // 1200 x 295

const MODES = [
  { icon: Plane, label: 'Air' },
  { icon: Ship, label: 'Sea' },
  { icon: Truck, label: 'Road' },
]

export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // the keyboard covers the lower half: when it opens, the form moves up so the fields and Sign in stay in view
  const scroll = useRef(null)
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollToEnd({ animated: true }))
    return () => shown.remove()
  }, [])

  const ready = email.trim() && password
  const signIn = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const session = await authApi.login(email.trim(), password)
      useSessionStore.getState().setSession(session)
      settingsApi
        .appearance()
        .then((saved) => saved && useAppearanceStore.getState().setAppearance(saved))
        .catch(() => {})
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView className="flex-1 bg-page" behavior="padding">
      <ScrollView
        ref={scroll}
        keyboardDismissMode="interactive"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: insets.top + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mb-8 items-center">
          <Image source={LOGO} resizeMode="contain" accessibilityLabel="Ubiq 360" style={{ width: 236, height: 58 }} />
          <Text className="mt-2 text-sm text-muted">Committed Cargo Care Limited</Text>
          <View className="mt-4 flex-row gap-2">
            {MODES.map(({ icon: Icon, label }) => (
              <View key={label} className="flex-row items-center gap-1 rounded-full bg-soft px-3 py-1">
                <Icon size={14} color={colors.primary} />
                <Text className="text-xs font-semibold text-primary">{label}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text className="text-xl font-bold">Welcome back</Text>
        <Text className="mb-5 mt-0.5 text-sm text-muted">Sign in to follow your shipments</Text>

        <Field
          label="Email"
          icon={Mail}
          value={email}
          onChangeText={setEmail}
          placeholder="you@company.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          returnKeyType="next"
        />
        <Field
          label="Password"
          icon={Lock}
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry={!showPassword}
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={signIn}
          right={
            <Pressable
              onPress={() => setShowPassword((shown) => !shown)}
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              hitSlop={10}
            >
              {showPassword ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
            </Pressable>
          }
        />
        {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
        <Button
          title="Sign in"
          onPress={signIn}
          loading={busy}
          disabled={!ready}
          disabledHint="Enter your email and password"
          className="mt-2"
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
