import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

// the login is kept in the phone's secure store; the web preview (for testing only) has none, so it uses localStorage
const onWeb = Platform.OS === 'web'

export const secureStorage = {
  getItem: (key) => (onWeb ? globalThis.localStorage?.getItem(key) ?? null : SecureStore.getItemAsync(key)),
  setItem: (key, value) => (onWeb ? globalThis.localStorage?.setItem(key, value) : SecureStore.setItemAsync(key, value)),
  removeItem: (key) => (onWeb ? globalThis.localStorage?.removeItem(key) : SecureStore.deleteItemAsync(key)),
}
