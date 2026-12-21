import { useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { Eye, EyeOff, X } from 'lucide-react-native'
import Text from '../components/Text'
import SelectField from '../components/SelectField'
import DateField from '../components/DateField'
import FilePicker from '../components/FilePicker'
import { Chip } from '../components/bits'
import { Field, Segmented } from '../components/ui'
import { useTheme } from '../theme/ThemeProvider'

/** A field's label (some depend on add / edit, e.g. "Password (blank = keep)"). */
export const labelOf = (field, editing) => (typeof field.label === 'function' ? field.label(editing) : field.label)

function Labelled({ label, children, note }) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-sm font-medium">{label}</Text>
      {children}
      {note ? <Text className="mt-1 text-xs text-amber-600">{note}</Text> : null}
    </View>
  )
}

function PasswordField({ label, value, onChange }) {
  const { colors } = useTheme()
  const [shown, setShown] = useState(false)
  return (
    <Field
      label={label}
      value={value}
      onChangeText={onChange}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="new-password"
      maxLength={200}
      right={
        <Pressable onPress={() => setShown((now) => !now)} hitSlop={8} accessibilityLabel={shown ? 'Hide' : 'Show'}>
          {shown ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
        </Pressable>
      }
    />
  )
}

/**
 * One field of a master's form, drawn from its description in catalogue.js. `onChange(value)` sets it;
 * `note` is a warning under it (the same name is already there).
 */
export default function MasterField({ field, value, onChange, options, label, note, onError }) {
  const { colors } = useTheme()
  const type = field.type ?? 'text'

  if (type === 'select') {
    return (
      <Labelled label={label} note={note}>
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <SelectField title={label.replace(' *', '')} value={value} options={options} onChange={onChange} />
          </View>
          {field.clearable && value ? (
            <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityLabel={`Clear ${label}`} className="p-1">
              <X size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </Labelled>
    )
  }
  if (type === 'segment') {
    return (
      <Labelled label={label} note={note}>
        <Segmented options={options} value={value} onChange={onChange} />
      </Labelled>
    )
  }
  if (type === 'switch') {
    return (
      <Pressable
        onPress={() => onChange(!value)}
        accessibilityRole="switch"
        accessibilityState={{ checked: Boolean(value) }}
        className="mb-3 flex-row items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5"
      >
        <View className="flex-1">
          <Text className="text-sm font-medium">{label}</Text>
          {field.note ? <Text className="text-xs text-muted">{field.note}</Text> : null}
        </View>
        <Switch value={Boolean(value)} onValueChange={onChange} trackColor={{ true: colors.primary }} />
      </Pressable>
    )
  }
  if (type === 'roles') {
    return (
      <Labelled label={label} note={note}>
        <View className="flex-row flex-wrap gap-2">
          {options.map((role) => (
            <Chip
              key={role}
              label={role}
              active={value.includes(role)}
              onPress={() => onChange(value.includes(role) ? value.filter((item) => item !== role) : [...value, role])}
            />
          ))}
        </View>
      </Labelled>
    )
  }
  if (type === 'date') return <DateField label={label} value={value} onChange={onChange} optional chips={false} />
  if (type === 'file') {
    return (
      <Labelled label={label} note={note}>
        <FilePicker files={value} onChange={onChange} onError={onError} />
      </Labelled>
    )
  }
  if (type === 'password') return <PasswordField label={label} value={value} onChange={onChange} />

  const clean = (typed) => {
    if (field.digits) return typed.replace(/\D/g, '').slice(0, field.digits)
    return field.upper ? typed.toUpperCase() : typed
  }
  return (
    <View>
      <Field
        label={label}
        value={value}
        onChangeText={(typed) => onChange(clean(typed))}
        maxLength={field.digits || field.max}
        keyboardType={field.digits ? 'number-pad' : (field.keyboard ?? 'default')}
        autoCapitalize={field.keyboard === 'email-address' ? 'none' : field.upper ? 'characters' : 'sentences'}
        autoCorrect={false}
      />
      {note ? <Text className="-mt-2 mb-3 text-xs text-amber-600">{note}</Text> : null}
    </View>
  )
}
