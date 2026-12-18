import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import Text from './Text'
import DateField, { TimeField } from './DateField'
import SelectField from './SelectField'
import { Chip } from './bits'
import { Field, Segmented } from './ui'
import { nowIst, OWN_VEHICLE, SELF_TRANSPORTER, SUPPLY_MODES, TRANSPORTER, vehiclesQuery } from '../api/warehouse'

/** Sub type: Air / Sea, Import / Export, as chips (four do not fit one segmented row on a phone). */
export function SubTypeField({ value, onChange }) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-sm font-medium">Sub type *</Text>
      <View className="flex-row flex-wrap gap-2">
        {SUPPLY_MODES.map((mode) => (
          <Chip key={mode} label={mode} active={value === mode} onPress={() => onChange(mode)} />
        ))}
      </View>
    </View>
  )
}

/** Date and time of the stock in / out ('yyyy-MM-dd HH:mm'), each with its picker; starts at now. */
export function WhenField({ label, value, onChange }) {
  const [day, time] = [value.slice(0, 10), value.slice(11, 16)]
  const now = nowIst()
  return (
    <>
      <View className="flex-row gap-2">
        <View className="flex-[3]">
          <DateField label={`${label} date *`} value={day} onChange={(iso) => onChange(`${iso} ${time}`)} chips={false} />
        </View>
        <View className="flex-[2]">
          <TimeField label="Time *" value={time} onChange={(hhmm) => onChange(`${day} ${hhmm}`)} />
        </View>
      </View>
      <View className="-mt-1.5 mb-3 flex-row">
        <Chip label="Now" active={value === now} onPress={() => onChange(nowIst())} />
      </View>
    </>
  )
}

/**
 * Transport: Own Vehicle (pick a company vehicle, the driver fills itself) or Transporter (type it all),
 * then the number of boxes. Same rules as the web form.
 */
export function TransportFields({ values, onChange }) {
  const vehicles = useQuery(vehiclesQuery)
  const own = values.transportMode === OWN_VEHICLE
  const set = (key) => (value) => onChange({ [key]: value })
  const vehicleOptions = (vehicles.data ?? []).map((vehicle) => ({
    value: vehicle.vehicleNo,
    label: `${vehicle.vehicleNo} · ${vehicle.driverName}`,
  }))

  const changeMode = (mode) =>
    onChange({
      transportMode: mode,
      transporterName: mode === OWN_VEHICLE ? SELF_TRANSPORTER : '',
      vehicleNo: '',
      driverName: '',
      driverMob: '',
    })
  const pickVehicle = (vehicleNo) => {
    const vehicle = vehicles.data?.find((item) => item.vehicleNo === vehicleNo)
    onChange(vehicle ? { vehicleNo, driverName: vehicle.driverName, driverMob: String(vehicle.driverMob) } : { vehicleNo })
  }

  return (
    <>
      <View className="mb-3">
        <Segmented
          value={values.transportMode}
          onChange={changeMode}
          options={[
            { value: OWN_VEHICLE, label: 'Own vehicle' },
            { value: TRANSPORTER, label: 'Transporter' },
          ]}
        />
      </View>
      {own ? (
        <View className="mb-3">
          <Text className="mb-1 text-sm font-medium">Vehicle *</Text>
          <SelectField
            title="Company vehicle"
            value={values.vehicleNo}
            options={vehicleOptions}
            onChange={pickVehicle}
            placeholder={vehicles.isLoading ? 'Loading vehicles…' : 'Pick the vehicle'}
          />
        </View>
      ) : (
        <>
          <Field label="Transporter name *" value={values.transporterName} onChangeText={set('transporterName')} maxLength={100} />
          <Field
            label="Vehicle no *"
            value={values.vehicleNo}
            onChangeText={(text) => set('vehicleNo')(text.toUpperCase())}
            placeholder="DL01AB1234"
            autoCapitalize="characters"
            maxLength={100}
          />
        </>
      )}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Field label="Driver name *" value={values.driverName} onChangeText={set('driverName')} maxLength={100} />
        </View>
        <View className="flex-1">
          <Field
            label="Driver mobile *"
            value={values.driverMob}
            onChangeText={set('driverMob')}
            keyboardType="phone-pad"
            maxLength={15}
          />
        </View>
      </View>
      <Field label="No. of boxes *" value={values.boxes} onChangeText={set('boxes')} keyboardType="number-pad" maxLength={6} />
    </>
  )
}
