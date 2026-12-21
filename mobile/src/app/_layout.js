import '../../global.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { Stack } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as SplashScreen from 'expo-splash-screen'
import { authApi, settingsApi } from '../api/client'
import { ThemeProvider } from '../theme/ThemeProvider'
import { useSessionStore } from '../store/sessionStore'
import { tokenExpired } from '../store/token'
import { useAppearanceStore } from '../store/appearanceStore'
import { useAlerts } from '../alerts/useAlerts'
import AnimatedSplash from '../components/AnimatedSplash'

SplashScreen.preventAutoHideAsync().catch(() => {})

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
})

/** after opening the app: a fresh token and rights, and the appearance saved on the server (chosen on the web too) */
function useSessionRefresh() {
  const hydrated = useSessionStore((state) => state.hydrated)
  const token = useSessionStore((state) => state.token)

  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync().catch(() => {})
  }, [hydrated])

  useEffect(() => {
    if (!hydrated || !token) return
    authApi
      .me()
      .then((session) => useSessionStore.getState().setSession(session))
      .catch(() => {})
    settingsApi
      .appearance()
      .then((saved) => saved && useAppearanceStore.getState().setAppearance(saved))
      .catch(() => {})
    // only once per sign-in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, Boolean(token)])

  // back to the app from the background (it was not closed): renew the month from now, at most once an hour;
  // a session that ran out meanwhile goes to the login page at once
  const lastRenew = useRef(0)
  useEffect(() => {
    const watch = AppState.addEventListener('change', (next) => {
      const current = useSessionStore.getState().token
      if (next !== 'active' || !current) return
      if (tokenExpired(current)) return useSessionStore.getState().clearSession()
      if (lastRenew.current && Date.now() - lastRenew.current < 60 * 60 * 1000) return
      lastRenew.current = Date.now()
      authApi
        .me()
        .then((session) => useSessionStore.getState().setSession(session))
        .catch(() => {})
    })
    return () => watch.remove()
  }, [])
}

function RootNavigator() {
  useSessionRefresh()
  useAlerts()
  const hydrated = useSessionStore((state) => state.hydrated)
  const signedIn = useSessionStore((state) => Boolean(state.token))
  if (!hydrated) return null
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="job/[type]/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="docs/[type]/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="work/[kind]/[type]/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="expense/[type]/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="new-job" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="dsr/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="party" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="search" options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="alerts" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="warehouse/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="masters/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="masters/[kind]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="masters/[kind]/form" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="masters/permissions/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quotations/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quotations/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quotations/form" options={{ animation: 'slide_from_bottom' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  )
}

export default function RootLayout() {
  const hydrated = useSessionStore((state) => state.hydrated)
  const [opening, setOpening] = useState(true)
  const finishOpening = useCallback(() => setOpening(false), [])
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RootNavigator />
          {opening ? <AnimatedSplash start={hydrated} onDone={finishOpening} /> : null}
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}
