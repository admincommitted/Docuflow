import { useMemo, useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Search, ShieldCheck } from 'lucide-react-native'
import StackScreen from '../../../components/StackScreen'
import Text from '../../../components/Text'
import { ErrorBox, Loading, Problem } from '../../../components/bits'
import { Button, Card } from '../../../components/ui'
import { mastersApi } from '../../../api/masters'
import { useTheme } from '../../../theme/ThemeProvider'

function Tick({ on, partly }) {
  const { colors } = useTheme()
  return (
    <View
      className={`h-5 w-5 items-center justify-center rounded-md border-2 ${on || partly ? 'border-primary bg-primary' : 'bg-card'}`}
      style={on || partly ? null : { borderColor: colors.muted }}
    >
      {on ? <Check size={13} color="#ffffff" strokeWidth={3} /> : partly ? <View className="h-0.5 w-2.5 bg-white" /> : null}
    </View>
  )
}

/** User Permission: the old menu ticks of one user, heading by heading (same list and save as the web). */
export default function PermissionsScreen() {
  const { id } = useLocalSearchParams()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['masters', 'permissions', String(id)], queryFn: () => mastersApi.permissions(id) })
  const data = query.data
  const [picked, setPicked] = useState(null)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState(null)
  if (data && !picked) setPicked(new Set(data.selected))
  const chosen = picked ?? new Set()

  const groups = useMemo(() => {
    if (!data) return []
    const needle = search.trim().toLowerCase()
    return data.groups
      .map((group) => ({
        ...group,
        allItems: group.items,
        items:
          !needle || group.menu.toLowerCase().includes(needle)
            ? group.items
            : group.items.filter((item) => item.label.toLowerCase().includes(needle)),
      }))
      .filter((group) => group.items.length)
  }, [data, search])
  const total = data ? data.groups.reduce((sum, group) => sum + group.items.length, 0) : 0

  const change = (values, on) =>
    setPicked((current) => {
      const next = new Set(current)
      values.forEach((value) => (on ? next.add(value) : next.delete(value)))
      return next
    })

  const save = async () => {
    setSaving(true)
    setProblem(null)
    try {
      await mastersApi.savePermissions(id, [...chosen])
      queryClient.invalidateQueries({ queryKey: ['masters', 'permissions', String(id)] })
      router.back()
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <StackScreen title="Permissions" subtitle={data ? `${data.user.name} · ${data.user.designation}` : ''}>
      {query.isLoading ? (
        <Loading kind="detail" />
      ) : query.error ? (
        <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          {data.user.fullAccess ? (
            <View className="mb-2 mt-1 flex-row items-center gap-2 rounded-xl bg-soft px-3 py-2">
              <ShieldCheck size={16} color={colors.primary} />
              <Text className="flex-1 text-xs">Admin / Director open every page: these ticks matter only if the role changes.</Text>
            </View>
          ) : null}
          <View className="mt-1 h-10 flex-row items-center gap-2 rounded-xl border border-line bg-card px-3">
            <Search size={16} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search permission"
              placeholderTextColor={colors.muted}
              className="h-full flex-1 text-sm text-ink"
              style={{ outlineStyle: 'none' }}
            />
          </View>
          <View className="mt-2 flex-row items-center gap-2">
            <Text className="flex-1 text-xs font-semibold">
              {chosen.size} of {total} selected
            </Text>
            <Pressable onPress={() => change(data.groups.flatMap((group) => group.items.map((item) => item.value)), true)} hitSlop={6}>
              <Text className="text-xs font-semibold text-primary">Select all</Text>
            </Pressable>
            <Text className="text-xs text-muted">·</Text>
            <Pressable onPress={() => setPicked(new Set())} hitSlop={6}>
              <Text className="text-xs font-semibold text-primary">Clear all</Text>
            </Pressable>
          </View>

          {groups.map((group) => {
            const count = group.allItems.filter((item) => chosen.has(item.value)).length
            const all = count === group.allItems.length
            return (
              <Card key={group.menu} className="mt-3 py-2">
                <Pressable
                  onPress={() => change(group.allItems.map((item) => item.value), !all)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: all ? true : count ? 'mixed' : false }}
                  className="flex-row items-center gap-3 py-1.5"
                >
                  <Tick on={all} partly={count > 0 && !all} />
                  <Text className="flex-1 text-sm font-bold">{group.menu}</Text>
                  <Text className="text-xs text-muted">
                    {count}/{group.allItems.length}
                  </Text>
                </Pressable>
                {group.items.map((item) => (
                  <Pressable
                    key={item.value}
                    onPress={() => change([item.value], !chosen.has(item.value))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: chosen.has(item.value) }}
                    className="ml-2 flex-row items-center gap-3 border-t border-line py-2"
                  >
                    <Tick on={chosen.has(item.value)} />
                    <Text className="flex-1 text-sm">{item.label}</Text>
                  </Pressable>
                ))}
              </Card>
            )
          })}
          {!groups.length ? <Text className="mt-4 text-center text-sm text-muted">Nothing matches {`"${search}"`}.</Text> : null}
          {problem ? <Problem text={problem} /> : null}
          <Button className="mt-4" title={`Save permissions (${chosen.size})`} loading={saving} onPress={save} />
        </>
      )}
    </StackScreen>
  )
}
