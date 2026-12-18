import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, Platform, View } from 'react-native'
import { ImageOff } from 'lucide-react-native'
import { api } from '../api/client'
import { useSessionStore } from '../store/sessionStore'
import { useTheme } from '../theme/ThemeProvider'

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '')

// web: one object URL per photo for the whole visit, so the strip and the viewer do not load it twice
const webCache = new Map()
function webUrlOf(path) {
  if (!webCache.has(path)) {
    const loading = api.get(path, { responseType: 'blob' }).then((blob) => URL.createObjectURL(blob))
    loading.catch(() => webCache.delete(path))
    webCache.set(path, loading)
  }
  return webCache.get(path)
}

/**
 * A photo behind the login (path = after /api). The phone sends the token with the image request; the web preview
 * cannot, so it fetches the file with the token and shows it from memory.
 */
export default function AuthImage({ path, style, resizeMode = 'cover' }) {
  const { colors } = useTheme()
  const token = useSessionStore((state) => state.token)
  const [webUri, setWebUri] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined
    let live = true
    webUrlOf(path)
      .then((url) => live && setWebUri(url))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [path])

  if (failed) {
    return (
      <View style={style} className="items-center justify-center">
        <ImageOff size={20} color={colors.muted} />
      </View>
    )
  }
  if (Platform.OS === 'web' && !webUri) {
    return (
      <View style={style} className="items-center justify-center">
        <ActivityIndicator color={colors.primary} />
      </View>
    )
  }
  const source =
    Platform.OS === 'web'
      ? { uri: webUri }
      : { uri: `${API_URL}/api${path}`, headers: token ? { Authorization: `Bearer ${token}` } : {} }
  return <Image source={source} style={style} resizeMode={resizeMode} onError={() => setFailed(true)} />
}
