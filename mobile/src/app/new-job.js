import { useState } from 'react'
import { View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, Plus } from 'lucide-react-native'
import Text from '../components/Text'
import StackScreen from '../components/StackScreen'
import SelectField from '../components/SelectField'
import DateField from '../components/DateField'
import FilePicker from '../components/FilePicker'
import { Button, Card, Field, Segmented, SectionTitle } from '../components/ui'
import { BOE_TYPES, addressesQuery, createApi, partiesQuery } from '../api/create'
import { canOpen, useSessionStore } from '../store/sessionStore'
import { todayIso } from '../lib/dates'

// the same fields as the web Manual form (frontend/src/pages/Manual/ManualEntry.jsx), in the same groups
const TYPES = {
  import: { doc: 'BOE', no: 'BE', party: 'Importer', page: 'import-operation', label: 'Import' },
  export: { doc: 'SB', no: 'SB', party: 'Exporter', page: 'export-operation', label: 'Export' },
}

const EMPTY = {
  portCode: '',
  beNo: '',
  beDate: todayIso(),
  beType: '',
  jobId: '',
  leoDate: '',
  clientId: '',
  addressId: '',
  iec: '',
  br: '',
  gstin: '',
  cbCode: '',
  mawbNo: '',
  hawbNo: '',
  packages: '',
  weight: '',
  origin: '',
  destination: '',
  portOfLoading: '',
  igmNo: '',
  igmDate: '',
  description: '',
  invoiceNo: '',
  fobValue: '',
  assessableValue: '',
  dutyValue: '',
  scheme: '',
  reward: '',
}

/** two fields side by side */
const Pair = ({ children }) => (
  <View className="flex-row gap-2">
    {children.map((child, index) => (
      <View key={index} className="flex-1">
        {child}
      </View>
    ))}
  </View>
)

/** A BOE (Import) or SB (Export) added by hand with its document: the web's Manual form, field for field. */
export default function NewBoeScreen() {
  const params = useLocalSearchParams()
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const allowed = Object.entries(TYPES)
    .filter(([, item]) => canOpen(pages, item.page))
    .map(([value, item]) => ({ value, label: item.label }))
  const [recordType, setRecordType] = useState(
    allowed.some((item) => item.value === params.type) ? params.type : (allowed[0]?.value ?? 'import'),
  )
  const type = TYPES[recordType]
  const [form, setForm] = useState(EMPTY)
  const [documents, setDocuments] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [added, setAdded] = useState(null)
  const set = (name) => (value) => setForm((current) => ({ ...current, [name]: value }))
  const text = (name, label, props = {}) => (
    <Field label={label} value={form[name]} onChangeText={set(name)} maxLength={100} {...props} />
  )

  const parties = useQuery(partiesQuery)
  const addresses = useQuery(addressesQuery(form.clientId))
  const addressList = addresses.data ?? []
  // a party's first saved address counts as picked until another is chosen, as on the web
  const addressId = form.addressId || addressList[0]?.value || ''

  const missing = [
    [form.portCode.trim().length !== 6, 'Port code (6 characters)'],
    [!/^\d{1,7}$/.test(form.beNo.trim()), `${type.no} no (up to 7 digits)`],
    [!form.beDate, `${type.no} date`],
    [!form.jobId.trim(), 'Job no'],
    [!form.clientId, 'Party'],
    [!addressId, 'Party address'],
    [!form.mawbNo.trim(), 'MAWB no'],
    [!documents.length, `${type.doc} document`],
  ].filter(([wrong]) => wrong)
  const hint = !allowed.length
    ? 'You cannot add a BOE or SB'
    : missing.length
      ? `Still needed: ${missing.map(([, what]) => what).join(', ')}`
      : null

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const { clientId, addressId: chosenAddress, ...fields } = form
      const partyName = parties.data?.find((party) => party.value === clientId)?.label
      await createApi.addJob(
        recordType,
        {
          ...fields,
          portCode: fields.portCode.trim().toUpperCase(),
          partyName,
          partyAddress: addressList.find((address) => address.value === addressId)?.label,
        },
        documents,
      )
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      setAdded(`${type.no} ${fields.beNo} · ${partyName}`)
      setForm(EMPTY)
      setDocuments([])
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  const title = `Add ${type.doc}`
  const subtitle = 'Same form as the web Manual form'

  if (added) {
    return (
      <StackScreen title={title} subtitle={subtitle}>
        <Card className="mt-3 items-center py-6">
          <CircleCheck size={36} color="#16a34a" />
          <Text className="mt-2 text-base font-bold">{type.doc} added</Text>
          <Text className="mt-1 text-center text-sm text-muted">{added}</Text>
          <Text className="mt-1 text-center text-xs text-muted">It shows in the Jobs list of its date.</Text>
        </Card>
        <View className="mt-4 flex-row gap-2">
          <Button className="flex-1" variant="outline" title={`Add another ${type.doc}`} icon={Plus} onPress={() => setAdded(null)} />
          <Button className="flex-1" title="Back to Jobs" onPress={() => router.back()} />
        </View>
      </StackScreen>
    )
  }

  return (
    <StackScreen title={title} subtitle={subtitle}>
      {allowed.length > 1 ? (
        <View className="mt-1">
          <Segmented
            value={recordType}
            onChange={(value) => {
              setRecordType(value)
              setForm((current) => ({ ...current, beType: '' }))
            }}
            options={allowed}
          />
        </View>
      ) : null}

      <SectionTitle>Shipment</SectionTitle>
      <Card>
        <Pair>
          {text('portCode', 'Port code *', {
            placeholder: 'INDEL4',
            maxLength: 6,
            autoCapitalize: 'characters',
            onChangeText: (value) => set('portCode')(value.toUpperCase()),
          })}
          {text('beNo', `${type.no} no *`, {
            maxLength: 7,
            keyboardType: 'number-pad',
            onChangeText: (value) => set('beNo')(value.replace(/\D/g, '')),
          })}
        </Pair>
        <DateField label={`${type.no} date *`} value={form.beDate} onChange={set('beDate')} />
        {recordType === 'import' ? (
          <View className="mb-3">
            <Text className="mb-1 text-sm font-medium">{type.no} type</Text>
            <SelectField title={`${type.no} type`} placeholder="H / W / X" value={form.beType} options={BOE_TYPES} onChange={set('beType')} />
          </View>
        ) : (
          text('beType', `${type.no} type`, { maxLength: 10 })
        )}
        {text('jobId', 'Job no *')}
        <DateField
          label={recordType === 'import' ? 'BOE date' : 'LEO date'}
          value={form.leoDate}
          onChange={set('leoDate')}
          optional
        />
      </Card>

      <SectionTitle>{type.party}</SectionTitle>
      <Card>
        <View className="mb-3">
          <Text className="mb-1 text-sm font-medium">Party *</Text>
          <SelectField
            title="Party"
            placeholder={parties.isLoading ? 'Loading parties…' : 'Pick the party'}
            value={form.clientId}
            options={parties.data ?? []}
            onChange={(value) => setForm((current) => ({ ...current, clientId: value, addressId: '' }))}
          />
          {parties.isError ? <Text className="mt-1 text-xs text-red-600">Party list not loaded. Pull back and open again.</Text> : null}
        </View>
        <View className="mb-3">
          <Text className="mb-1 text-sm font-medium">Party address *</Text>
          <SelectField
            title="Party address"
            placeholder={
              !form.clientId
                ? 'Pick the party first'
                : addresses.isLoading
                  ? 'Loading addresses…'
                  : addressList.length
                    ? 'Pick the address'
                    : 'No address saved for this party'
            }
            value={addressId}
            options={addressList}
            onChange={set('addressId')}
          />
          {form.clientId && addresses.data && !addressList.length ? (
            <Text className="mt-1 text-xs text-red-600">Add an address for this party in the client master first.</Text>
          ) : null}
        </View>
        <Pair>
          {text('iec', 'IEC no', { autoCapitalize: 'characters' })}
          {text('br', 'Br no')}
        </Pair>
        <Pair>
          {text('gstin', 'GSTIN no', { autoCapitalize: 'characters' })}
          {text('cbCode', 'CB code', { autoCapitalize: 'characters' })}
        </Pair>
      </Card>

      <SectionTitle>Cargo</SectionTitle>
      <Card>
        <Pair>
          {text('mawbNo', 'MAWB no *', { autoCapitalize: 'characters' })}
          {text('hawbNo', 'HAWB no', { autoCapitalize: 'characters' })}
        </Pair>
        <Pair>
          {text('packages', 'Package', { keyboardType: 'number-pad' })}
          {text('weight', 'Weight (kgs)', { keyboardType: 'decimal-pad' })}
        </Pair>
        <Pair>
          {text('origin', 'Origin')}
          {text('destination', 'Destination')}
        </Pair>
        {text('portOfLoading', 'Port of loading')}
        {text('igmNo', 'IGM no')}
        <DateField label="IGM date" value={form.igmDate} onChange={set('igmDate')} optional />
        {text('description', 'Description')}
      </Card>

      <SectionTitle>Values</SectionTitle>
      <Card>
        <Pair>
          {text('invoiceNo', 'Invoice no')}
          {text('fobValue', 'FOB value', { keyboardType: 'decimal-pad' })}
        </Pair>
        <Pair>
          {text('assessableValue', 'Total ass. val.', { keyboardType: 'decimal-pad' })}
          {text('dutyValue', 'Total duty val.', { keyboardType: 'decimal-pad' })}
        </Pair>
        <Pair>
          {text('scheme', 'Scheme desc.')}
          {text('reward', 'Reward benefit')}
        </Pair>
      </Card>

      <SectionTitle>{type.doc} document *</SectionTitle>
      <Card>
        <FilePicker label="PDF, or photos page by page" files={documents} onChange={setDocuments} onError={setError} />
      </Card>

      {error ? (
        <View className="mt-3 flex-row items-center gap-2 rounded-xl border border-red-600/30 bg-red-600/10 px-3 py-2">
          <CircleAlert size={16} color="#dc2626" />
          <Text className="flex-1 text-sm text-red-600">{error}</Text>
        </View>
      ) : null}
      <Button
        className="mt-4"
        title={title}
        icon={Plus}
        loading={saving}
        disabled={Boolean(hint) || saving}
        disabledHint={hint}
        onPress={save}
      />
    </StackScreen>
  )
}
