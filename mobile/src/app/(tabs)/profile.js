import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Camera, Check, ImageIcon, LogOut, Mail, Minus, Phone, Plus, RotateCcw, Trash2, Users } from 'lucide-react-native'
import Text from '../../components/Text'
import SelectField from '../../components/SelectField'
import Avatar from '../../components/Avatar'
import { pickProfilePhoto, profilePhotoApi } from '../../api/profilePhoto'
import { Button, Card, ConfirmDialog, Screen, SectionTitle, Segmented } from '../../components/ui'
import { profileApi, settingsApi } from '../../api/client'
import { useSessionStore } from '../../store/sessionStore'
import { useAlertsStore } from '../../alerts/alertsStore'
import { appearanceOf, useAppearanceStore } from '../../store/appearanceStore'
import { useTheme } from '../../theme/ThemeProvider'
import { COLOR_THEMES, DEFAULT_APPEARANCE, FONT_FAMILIES, FONT_SIZE } from '../../theme/options'

const SAVE_DELAY_MS = 600


/** each change is saved on the server after a short pause, so the web app shows the same look */
function useSaveAppearance() {
  const timer = useRef(null)
  const [saveError, setSaveError] = useState('')
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    saveError,
    change: (changes) => {
      useAppearanceStore.getState().setAppearance(changes)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        settingsApi
          .saveAppearance(appearanceOf(useAppearanceStore.getState()))
          .then(() => setSaveError(''))
          .catch((failure) => setSaveError(`Not saved: ${failure.message}`))
      }, SAVE_DELAY_MS)
    },
  }
}

function InfoRow({ icon: Icon, label, value }) {
  const { colors } = useTheme()
  if (!value) return null
  return (
    <View className="flex-row items-center gap-3 py-2">
      <Icon size={16} color={colors.muted} />
      <Text className="w-24 text-sm text-muted">{label}</Text>
      <Text className="flex-1 text-sm font-medium" numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

export default function ProfileScreen() {
  const { colors } = useTheme()
  const sessionUser = useSessionStore((state) => state.user)
  const queryClient = useQueryClient()
  const { data: profile } = useQuery({ queryKey: ['profile'], queryFn: profileApi.get })
  const user = profile || sessionUser || {}
  const appearance = useAppearanceStore()
  const { change, saveError } = useSaveAppearance()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [photoError, setPhotoError] = useState(null)
  // uri = the new picture; null = remove it. The answer's photoVersion goes straight into the profile.
  const photo = useMutation({
    mutationFn: (uri) => (uri ? profilePhotoApi.save(uri) : profilePhotoApi.remove()),
    onSuccess: (answer) => {
      queryClient.setQueryData(['profile'], (current) => (current ? { ...current, photoVersion: answer.photoVersion } : current))
      setPhotoOpen(false)
    },
    onError: (failure) => setPhotoError(failure.message),
  })
  const changePhoto = async (source) => {
    setPhotoError(null)
    try {
      const uri = await pickProfilePhoto(source)
      if (uri) photo.mutate(uri)
    } catch (failure) {
      setPhotoError(failure.message)
    }
  }

  const logout = () => {
    setConfirmLogout(false)
    queryClient.clear()
    useAlertsStore.getState().reset()
    useSessionStore.getState().clearSession()
  }

  const size = Number(appearance.fontSize) || FONT_SIZE.default
  const role = user.designation || user.roles?.join(', ')

  return (
    <Screen title="Profile" onBack={() => router.navigate('/menu')}>
      <Card>
        <View className="flex-row items-center gap-4">
          <Pressable
            onPress={() => setPhotoOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel="Change profile picture"
            disabled={photo.isPending}
          >
            <Avatar name={user.name} photoVersion={user.photoVersion} size={64} />
            <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-primary">
              {photo.isPending ? <ActivityIndicator size="small" color="#ffffff" /> : <Camera size={12} color="#ffffff" />}
            </View>
          </Pressable>
          <View className="flex-1">
            <Text className="text-lg font-bold" numberOfLines={1}>
              {user.name}
            </Text>
            {role ? <Text className="text-sm text-muted">{role}</Text> : null}
          </View>
        </View>
        {photoOpen ? (
          <View className="mt-3 flex-row gap-2 border-t border-line pt-3">
            <Button title="Camera" icon={Camera} variant="outline" className="flex-1" onPress={() => changePhoto('camera')} />
            <Button title="Photos" icon={ImageIcon} variant="outline" className="flex-1" onPress={() => changePhoto('photos')} />
            {user.photoVersion ? (
              <Button title="Remove" icon={Trash2} variant="outline" className="flex-1" onPress={() => photo.mutate(null)} />
            ) : null}
          </View>
        ) : null}
        {photoError ? <Text className="mt-2 text-xs text-red-600">{photoError}</Text> : null}
      </Card>

      <Card className="mt-3 py-2">
        <InfoRow icon={Mail} label="Email" value={user.email} />
        <InfoRow icon={Phone} label="Mobile" value={user.mobile} />
        <InfoRow icon={Building2} label="Branch" value={user.branch} />
        <InfoRow icon={Users} label="Department" value={user.department} />
      </Card>

      <SectionTitle>Appearance</SectionTitle>
      <Card>
        <Text className="mb-1.5 text-sm font-semibold">Mode</Text>
        <Segmented
          value={appearance.themeMode}
          onChange={(themeMode) => change({ themeMode })}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />

        <Text className="mb-1.5 mt-4 text-sm font-semibold">Colour</Text>
        <View className="flex-row flex-wrap gap-3">
          {COLOR_THEMES.map((theme) => {
            const active = theme.id === appearance.colorTheme
            return (
              <Pressable
                key={theme.id}
                onPress={() => change({ colorTheme: theme.id })}
                accessibilityRole="button"
                accessibilityLabel={theme.label}
                accessibilityState={{ selected: active }}
                className="h-9 w-9 items-center justify-center rounded-full"
                style={{
                  backgroundColor: theme.primary,
                  borderWidth: active ? 3 : 0,
                  borderColor: colors.card,
                  outlineColor: theme.primary,
                }}
              >
                {active ? <Check size={18} color="#ffffff" strokeWidth={3} /> : null}
              </Pressable>
            )
          })}
        </View>
        <Text className="mt-2 text-xs text-muted">
          {COLOR_THEMES.find((theme) => theme.id === appearance.colorTheme)?.label}
        </Text>

        <Text className="mb-1.5 mt-4 text-sm font-semibold">Font</Text>
        <SelectField
          title="Font"
          value={appearance.fontFamily}
          options={FONT_FAMILIES.map((font) => ({ value: font.id, label: font.label }))}
          onChange={(fontFamily) => change({ fontFamily })}
        />

        <Text className="mb-1.5 mt-4 text-sm font-semibold">Text size</Text>
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => change({ fontSize: Math.max(FONT_SIZE.min, size - 1) })}
            disabled={size <= FONT_SIZE.min}
            accessibilityLabel="Smaller text"
            className={`h-10 w-10 items-center justify-center rounded-xl border border-line ${size <= FONT_SIZE.min ? 'opacity-40' : ''}`}
          >
            <Minus size={18} color={colors.ink} />
          </Pressable>
          <View className="flex-1 items-center">
            <Text className="text-base font-semibold">{size}</Text>
            <Text className="text-xs text-muted">{size === FONT_SIZE.default ? 'Default' : `${FONT_SIZE.min} – ${FONT_SIZE.max}`}</Text>
          </View>
          <Pressable
            onPress={() => change({ fontSize: Math.min(FONT_SIZE.max, size + 1) })}
            disabled={size >= FONT_SIZE.max}
            accessibilityLabel="Bigger text"
            className={`h-10 w-10 items-center justify-center rounded-xl border border-line ${size >= FONT_SIZE.max ? 'opacity-40' : ''}`}
          >
            <Plus size={18} color={colors.ink} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => change({ ...DEFAULT_APPEARANCE, sidebarCollapsed: appearance.sidebarCollapsed })}
          className="mt-4 flex-row items-center justify-center gap-2 py-1"
          accessibilityRole="button"
        >
          <RotateCcw size={14} color={colors.muted} />
          <Text className="text-sm text-muted">Reset to default</Text>
        </Pressable>
        {saveError ? <Text className="mt-2 text-center text-xs text-red-600">{saveError}</Text> : null}
      </Card>
      <Text className="mt-2 text-xs text-muted">The same look is used when you open Ubiq 360 on the computer.</Text>

      <Button title="Log out" variant="outline" icon={LogOut} onPress={() => setConfirmLogout(true)} className="mt-5" />
      <Text className="mt-4 text-center text-xs text-muted">Ubiq 360 · Committed Cargo Care Limited</Text>

      <ConfirmDialog
        open={confirmLogout}
        title="Log out?"
        message="You will need your email and password to sign in again."
        confirmLabel="Log out"
        danger
        onConfirm={logout}
        onCancel={() => setConfirmLogout(false)}
      />
    </Screen>
  )
}
