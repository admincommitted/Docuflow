import { useState } from 'react'
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, MapPin, Pencil, Plus, Trash2, Upload, X } from 'lucide-react-native'
import Text from '../components/Text'
import BottomSheet from '../components/BottomSheet'
import FilePicker from '../components/FilePicker'
import { ErrorBox, Facts, Loading, Problem } from '../components/bits'
import { Button, Card, ConfirmDialog, Field, SectionTitle } from '../components/ui'
import { agentQuery, mastersApi } from '../api/masters'
import { openDocument } from '../api/docs'
import { compressPhotos } from '../lib/files'
import { dmy } from '../lib/dates'
import { useSessionStore } from '../store/sessionStore'
import { useTheme } from '../theme/ThemeProvider'

const EMPTY_ADDRESS = {
  contactPerson: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  country: 'INDIA',
  pincode: '',
  mobile1: '',
  mobile2: '',
  gstNo: '',
}
const ADDRESS_FIELDS = [
  ['contactPerson', 'Contact person', { upper: true, max: 200 }],
  ['line1', 'Address 1 *', { upper: true, max: 500 }],
  ['line2', 'Address 2 *', { upper: true, max: 500 }],
  ['city', 'City *', { upper: true, max: 100 }],
  ['state', 'State *', { upper: true, max: 50 }],
  ['country', 'Country *', { upper: true, max: 50 }],
  ['pincode', 'Pin *', { digits: 10 }],
  ['mobile1', 'Mobile 1', { digits: 10 }],
  ['mobile2', 'Mobile 2', { digits: 10 }],
  ['gstNo', 'GST No', { upper: true, max: 100 }],
]
// only an admin or director may remove a KYC file (the server checks the same)
const ADMIN_ROLES = ['ADMIN', 'DIRECTOR']

function addressProblem(form) {
  const missing = ADDRESS_FIELDS.filter(([key, label]) => label.endsWith('*') && !String(form[key]).trim())
  if (missing.length) return `Still needed: ${missing.map(([, label]) => label.replace(' *', '')).join(', ')}`
  if ([form.mobile1, form.mobile2].some((mobile) => mobile && mobile.length !== 10)) return 'Mobile must be 10 digits'
  return null
}

/** add / edit one address, from the bottom of the screen */
function AddressSheet({ agentId, address, onClose, onSaved }) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const { colors } = useTheme()
  const [form, setForm] = useState(() =>
    address ? Object.fromEntries(Object.keys(EMPTY_ADDRESS).map((key) => [key, address[key] ?? ''])) : EMPTY_ADDRESS,
  )
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState(null)
  const missing = addressProblem(form)

  const save = async () => {
    setSaving(true)
    setProblem(null)
    try {
      await mastersApi.saveAddress(agentId, address?.id, form)
      onSaved(address ? 'Address saved' : 'Address added')
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <BottomSheet
      open
      onClose={onClose}
      className="rounded-t-3xl bg-page"
      style={{ maxHeight: height * 0.9, paddingBottom: insets.bottom + 12 }}
    >
      <View className="flex-row items-center border-b border-line px-4 py-3">
        <Text className="flex-1 text-base font-bold">{address ? 'Edit address' : 'Add address'}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
          <X size={20} color={colors.ink} />
        </Pressable>
      </View>
      <ScrollView className="px-4 pt-3" keyboardShouldPersistTaps="handled">
        {ADDRESS_FIELDS.map(([key, label, rule]) => (
          <Field
            key={key}
            label={label}
            value={form[key]}
            maxLength={rule.digits || rule.max}
            keyboardType={rule.digits ? 'number-pad' : 'default'}
            autoCapitalize={rule.upper ? 'characters' : 'sentences'}
            onChangeText={(typed) =>
              setForm((current) => ({
                ...current,
                [key]: rule.digits ? typed.replace(/\D/g, '').slice(0, rule.digits) : rule.upper ? typed.toUpperCase() : typed,
              }))
            }
          />
        ))}
        {problem ? <Problem text={problem} /> : null}
      </ScrollView>
      <View className="px-4 pt-2">
        <Button
          title={address ? 'Save address' : 'Add address'}
          loading={saving}
          disabled={Boolean(missing)}
          disabledHint={missing}
          onPress={save}
        />
      </View>
    </BottomSheet>
  )
}

/** An agent's addresses and KYC files, under its form (the web's Addresses and KYC documents popups). */
export default function AgentExtras({ agentId, canEdit, onNotice }) {
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const roles = useSessionStore((state) => state.user?.roles ?? [])
  const canRemoveKyc = canEdit && roles.some((role) => ADMIN_ROLES.includes(role))
  const query = useQuery(agentQuery(agentId))
  const [editing, setEditing] = useState(null) // an address, or 'new'
  const [ask, setAsk] = useState(null) // { kind: 'address' | 'kyc', row }
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)

  const reload = (message) => {
    query.refetch()
    queryClient.invalidateQueries({ queryKey: ['masters', 'agents'] })
    if (message) onNotice(message)
  }

  const upload = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await mastersApi.addKyc(agentId, await compressPhotos(files))
      setFiles([])
      reload(files.length > 1 ? `${files.length} KYC files uploaded` : 'KYC file uploaded')
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const removeAsked = async () => {
    setBusy(true)
    setProblem(null)
    try {
      if (ask.kind === 'address') await mastersApi.removeAddress(agentId, ask.row.id)
      else await mastersApi.removeKyc(agentId, ask.row.id)
      reload(ask.kind === 'address' ? 'Address deleted' : 'KYC file removed')
    } catch (failure) {
      setProblem(failure.message)
    } finally {
      setBusy(false)
      setAsk(null)
    }
  }

  const openKyc = async (row) => {
    setProblem(null)
    try {
      await openDocument(`/masters/agents/${agentId}/kyc/${row.id}/file`, row.name || `KYC ${row.id}`)
    } catch (failure) {
      setProblem(failure.message)
    }
  }

  if (query.isLoading) return <Loading kind="rows" count={2} />
  if (query.error) return <ErrorBox message={query.error.message} onRetry={() => query.refetch()} />
  const agent = query.data
  const addresses = agent?.addresses ?? []
  const kycFiles = agent?.kycFiles ?? []

  return (
    <View>
      <SectionTitle>{`Addresses (${addresses.length})`}</SectionTitle>
      {addresses.map((address) => (
        <Card key={address.id} className="mb-2">
          <View className="flex-row items-start gap-2">
            <MapPin size={16} color={colors.primary} />
            <Text className="flex-1 text-sm" numberOfLines={3}>
              {[address.line1, address.line2, address.city, address.state, address.pincode, address.country].filter(Boolean).join(', ')}
            </Text>
            {canEdit ? (
              <View className="flex-row gap-3">
                <Pressable onPress={() => setEditing(address)} hitSlop={8} accessibilityLabel="Edit this address">
                  <Pencil size={17} color={colors.primary} />
                </Pressable>
                <Pressable onPress={() => setAsk({ kind: 'address', row: address })} hitSlop={8} accessibilityLabel="Delete this address">
                  <Trash2 size={17} color="#dc2626" />
                </Pressable>
              </View>
            ) : null}
          </View>
          <Facts
            className="mt-2"
            items={[
              ['Contact', address.contactPerson],
              ['Mobile', [address.mobile1, address.mobile2].filter(Boolean).join(', ')],
              ['GST', address.gstNo],
            ]}
          />
        </Card>
      ))}
      {!addresses.length ? <Text className="mb-2 text-sm text-muted">No address yet.</Text> : null}
      {canEdit ? <Button variant="outline" icon={Plus} title="Add address" onPress={() => setEditing('new')} /> : null}

      <SectionTitle>{`KYC files (${kycFiles.length})`}</SectionTitle>
      {kycFiles.map((file) => (
        <Pressable
          key={file.id}
          onPress={() => openKyc(file)}
          accessibilityRole="button"
          className="mb-2 flex-row items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5 active:opacity-70"
        >
          <FileText size={18} color={colors.primary} />
          <View className="flex-1">
            <Text className="text-sm font-medium" numberOfLines={1}>
              {file.name || `KYC ${file.id}`}
            </Text>
            {file.uploaded || file.created ? (
              <Text className="text-xs text-muted">{dmy(file.uploaded || file.created)}</Text>
            ) : null}
          </View>
          {canRemoveKyc ? (
            <Pressable onPress={() => setAsk({ kind: 'kyc', row: file })} hitSlop={8} accessibilityLabel="Remove this file">
              <Trash2 size={17} color="#dc2626" />
            </Pressable>
          ) : null}
        </Pressable>
      ))}
      {!kycFiles.length ? <Text className="mb-2 text-sm text-muted">No KYC file yet.</Text> : null}
      {canEdit ? (
        <View className="mt-1">
          <FilePicker files={files} onChange={setFiles} onError={setProblem} joined={false} />
          <Button
            className="mt-2"
            icon={Upload}
            title={files.length ? `Upload ${files.length} file${files.length > 1 ? 's' : ''}` : 'Upload KYC'}
            loading={busy && !ask}
            disabled={!files.length}
            disabledHint="Pick the KYC files first (camera, photos or PDF)"
            onPress={upload}
          />
        </View>
      ) : null}
      {problem ? <Problem text={problem} /> : null}

      {editing ? (
        <AddressSheet
          agentId={agentId}
          address={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null)
            reload(message)
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(ask)}
        title={ask?.kind === 'address' ? 'Delete this address?' : 'Remove this KYC file?'}
        message="This cannot be undone."
        confirmLabel={ask?.kind === 'address' ? 'Delete' : 'Remove'}
        danger
        loading={busy}
        onConfirm={removeAsked}
        onCancel={() => setAsk(null)}
      />
    </View>
  )
}
