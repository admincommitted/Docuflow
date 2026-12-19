import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronDown, ChevronUp, CircleCheck, FileText, PackageMinus } from 'lucide-react-native'
import Text from '../../components/Text'
import StackScreen from '../../components/StackScreen'
import FilePicker from '../../components/FilePicker'
import AuthImage from '../../components/AuthImage'
import PhotoViewer from '../../components/PhotoViewer'
import { SubTypeField, TransportFields, WhenField } from '../../components/WarehouseFields'
import { Badge, ErrorBox, Facts, Loading, Problem } from '../../components/bits'
import { Button, Card, SectionTitle } from '../../components/ui'
import { itemQuery, MAX_PHOTOS, nowIst, OWN_VEHICLE, SELF_TRANSPORTER, SUPPLY_MODES, transportMissing, warehouseApi, warehouseFilePath } from '../../api/warehouse'
import { canOpen, useSessionStore } from '../../store/sessionStore'
import { dmy } from '../../lib/dates'
import { useTheme } from '../../theme/ThemeProvider'

const IMAGE = /\.(jpe?g|png|gif|webp|bmp)$/i

/** the Stock Out form starts with what came in (same as the web), out time = now */
const outValuesOf = (item) => ({
  supplyMode: SUPPLY_MODES.includes(item.supplyMode) ? item.supplyMode : '',
  transportMode: item.modeTransport || OWN_VEHICLE,
  transporterName: item.transporterName || (item.modeTransport === OWN_VEHICLE ? SELF_TRANSPORTER : ''),
  vehicleNo: item.vehicleNo || '',
  driverName: item.driverName || '',
  driverMob: item.driverMob ? String(item.driverMob) : '',
  boxes: /^\d+$/.test(String(item.nosBox ?? '')) ? String(item.nosBox) : '',
  description: item.description || '',
  remark: item.remark || '',
  dateTime: item.inDateTime && nowIst() < item.inDateTime ? item.inDateTime : nowIst(),
})

/** IN / OUT photos as small pictures; a tap opens them full screen (swipe through, share) */
function Photos({ photos, onOpen }) {
  const { colors } = useTheme()
  if (!photos.length) return <Text className="text-sm text-muted">No photos.</Text>
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {photos.map((photo, index) => (
        <Pressable
          key={photo.path}
          onPress={() => onOpen(photos, index)}
          accessibilityRole="button"
          accessibilityLabel={`Open photo ${index + 1}`}
          className="h-24 w-20 items-center justify-center overflow-hidden rounded-lg border border-line bg-soft active:opacity-70"
        >
          {IMAGE.test(photo.path) ? (
            <AuthImage path={photo.path} style={{ width: 80, height: 96 }} />
          ) : (
            <FileText size={22} color={colors.primary} />
          )}
        </Pressable>
      ))}
    </ScrollView>
  )
}

/** One warehouse entry: what came in, its condition photos, and Stock Out (with the camera). */
export default function WarehouseItemScreen() {
  const { id } = useLocalSearchParams()
  const queryClient = useQueryClient()
  const { colors } = useTheme()
  const pages = useSessionStore((state) => state.pages)
  const item = useQuery(itemQuery(id))
  const [values, setValues] = useState(null)
  const [photos, setPhotos] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)
  const data = item.data
  const [viewer, setViewer] = useState({ photos: [], start: null })
  const [more, setMore] = useState(false)
  // stored paths become the file links the viewer and the strip load
  const asFiles = (list) => list.map((photo) => ({ ...photo, path: warehouseFilePath(photo.path) }))
  const photosIn = asFiles((data?.photos ?? []).filter((photo) => photo.kind !== 'OUT'))
  const photosOut = asFiles((data?.photos ?? []).filter((photo) => photo.kind === 'OUT'))
  const showPhotos = (photos, start) => setViewer({ photos, start })
  // the form fills itself from the entry the first time it is opened
  const form = values ?? (data ? outValuesOf(data) : null)
  const change = (patch) => setValues((current) => ({ ...(current ?? outValuesOf(data)), ...patch }))

  const title = 'Warehouse Entry'
  const entryNo = data ? (data.isLinked ? `BE / SB ${data.beNo}` : `Manual #${data.id}`) : null
  const days = data?.daysIn ?? 0
  const missing = form ? transportMissing(form) : []
  const outTooEarly = form && data?.inDateTime && form.dateTime < data.inDateTime
  const hint = !canOpen(pages, 'warehouse-items')
    ? 'You cannot stock out'
    : outTooEarly
      ? `Out time cannot be before the in time ${dmy(data.inDateTime)}`
      : missing.length
        ? `Still needed: ${missing.join(', ')}`
        : null

  const stockOut = async () => {
    setSaving(true)
    setError(null)
    try {
      await warehouseApi.stockOut(data.id, form, photos)
      queryClient.invalidateQueries({ queryKey: ['warehouse', 'items'] })
      queryClient.removeQueries({ queryKey: itemQuery(id).queryKey })
      setDone(true)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  if (done) {
    return (
      <StackScreen title={title} subtitle={entryNo}>
        <Card className="mt-3 items-center py-6">
          <CircleCheck size={36} color="#16a34a" />
          <Text className="mt-2 text-base font-bold">Stock out saved</Text>
          <Text className="mt-1 text-center text-sm text-muted">
            {form.boxes} boxes · {dmy(form.dateTime)}
          </Text>
        </Card>
        <Button className="mt-4" title="Back to Inside" onPress={() => router.back()} />
      </StackScreen>
    )
  }

  return (
    <StackScreen
      title={title}
      subtitle={data ? [entryNo, data.isLinked ? dmy(data.beDate) : null, data.consigneeShipper].filter(Boolean).join(' · ') : ''}
      refreshing={item.isRefetching}
      onRefresh={() => item.refetch()}
    >
      {item.isLoading ? (
        <Loading kind="detail" />
      ) : item.error ? (
        <ErrorBox message={item.error.message} onRetry={() => item.refetch()} />
      ) : (
        <>
          <Card className="mt-2">
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="flex-row items-center gap-1 rounded-md bg-soft px-1.5 py-0.5">
                <CalendarDays size={12} color={colors.primary} />
                <Text className="text-xs font-bold text-primary">
                  In {dmy(data.inDateTime)} · {days === 0 ? 'today' : days === 1 ? '1 day' : `${days} days`}
                </Text>
              </View>
              {data.isInside ? <Badge label="Inside" tone="green" /> : <Badge label="Out" />}
              {!data.isLinked ? <Badge label="Not linked" tone="amber" /> : null}
            </View>
            <Facts
              className="mt-3"
              items={[
                ['Boxes', data.nosBox],
                ['Sub type', data.supplyMode],
                ['Vehicle', data.vehicleNo],
                ['Agent', data.agentName, 'full'],
              ]}
            />
            {more ? (
              <Facts
                className="mt-2 border-t border-line pt-2"
                items={[
                  ['MAWB', data.mawbNo],
                  ['HAWB', data.hawbNo, 'wide'],
                  ['Driver', data.driverName],
                  ['Mobile', data.driverMob],
                  ['By', data.createdBy],
                  ['Transporter', data.transporterName, 'full'],
                  ['Description', data.description, 'full'],
                  ['Remark', data.remark, 'full'],
                ]}
              />
            ) : null}
            <Pressable
              onPress={() => setMore((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: more }}
              hitSlop={6}
              className="mt-2 flex-row items-center justify-center gap-1 active:opacity-60"
            >
              <Text className="text-xs font-semibold text-primary">{more ? 'Less' : 'More details'}</Text>
              {more ? <ChevronUp size={14} color={colors.primary} /> : <ChevronDown size={14} color={colors.primary} />}
            </Pressable>
          </Card>

          <SectionTitle>{`Photos in (${photosIn.length})`}</SectionTitle>
          <Photos photos={photosIn} onOpen={showPhotos} />
          {photosOut.length ? (
            <>
              <SectionTitle>{`Photos out (${photosOut.length})`}</SectionTitle>
              <Photos photos={photosOut} onOpen={showPhotos} />
            </>
          ) : null}
          <PhotoViewer photos={viewer.photos} start={viewer.start} onClose={() => setViewer({ photos: [], start: null })} />

          {data.isInside && form ? (
            <>
              <SectionTitle>Stock out</SectionTitle>
              <Card>
                <FilePicker label="Condition photos" files={photos} onChange={setPhotos} onError={setError} max={MAX_PHOTOS} joined={false} />
                <SubTypeField value={form.supplyMode} onChange={(value) => change({ supplyMode: value })} />
                <TransportFields values={form} onChange={change} />
                <WhenField label="Out" value={form.dateTime} onChange={(value) => change({ dateTime: value })} />
              </Card>
              {error ? <Problem text={error} /> : null}
              <Button
                className="mt-4"
                title={photos.length ? `Stock Out · ${photos.length} photo${photos.length > 1 ? 's' : ''}` : 'Stock Out'}
                icon={PackageMinus}
                loading={saving}
                disabled={Boolean(hint) || saving}
                disabledHint={hint}
                onPress={stockOut}
              />
            </>
          ) : error ? (
            <Problem text={error} />
          ) : null}
        </>
      )}
    </StackScreen>
  )
}
