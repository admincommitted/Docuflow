import { useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react-native'
import Text from './Text'
import { Chip } from './bits'
import { useTheme } from '../theme/ThemeProvider'
import { daysAgoIso, dmy, todayIso } from '../lib/dates'

const pad = (number) => String(number).padStart(2, '0')
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const HOURS = Array.from({ length: 24 }, (_, hour) => pad(hour))
const MINUTES = Array.from({ length: 12 }, (_, step) => pad(step * 5))

/** The small box the user taps; the same look as the other fields, a bit shorter. */
function PickerBox({ label, text, placeholder, icon: Icon, onPress, onClear }) {
  const { colors } = useTheme()
  return (
    <View className="mb-3">
      {label ? <Text className="mb-1 text-sm font-medium">{label}</Text> : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        className="h-12 flex-row items-center gap-2 rounded-xl border border-line bg-card px-3 active:opacity-70"
      >
        <Icon size={15} color={colors.primary} />
        <Text className={`flex-1 text-base ${text ? '' : 'text-muted'}`} numberOfLines={1}>
          {text || placeholder}
        </Text>
        {onClear && text ? (
          <Pressable onPress={onClear} hitSlop={8} accessibilityLabel={`Clear ${label || 'the date'}`}>
            <X size={14} color={colors.muted} />
          </Pressable>
        ) : null}
      </Pressable>
    </View>
  )
}

/** A small card in the middle of the screen (calendar / clock). */
function PopCard({ open, onClose, children }) {
  const { cssVars } = useTheme()
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 items-center justify-center bg-black/40 px-6" style={cssVars} onPress={onClose}>
        <Pressable onPress={() => {}} className="w-full max-w-sm rounded-2xl border border-line bg-card p-3">
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

/** Month grid: ‹ December 2026 ›, Monday first; today ringed, the picked day filled. */
function Calendar({ value, onPick, onClose }) {
  const { colors } = useTheme()
  const start = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : todayIso()
  const [month, setMonth] = useState({ year: +start.slice(0, 4), month: +start.slice(5, 7) - 1 })
  const today = todayIso()
  const first = new Date(month.year, month.month, 1)
  const lead = (first.getDay() + 6) % 7 // Monday = 0
  const days = new Date(month.year, month.month + 1, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, day) => day + 1)]
  const isoOf = (day) => `${month.year}-${pad(month.month + 1)}-${pad(day)}`
  const move = (step) =>
    setMonth((current) => {
      const next = new Date(current.year, current.month + step, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })

  return (
    <>
      <View className="mb-2 flex-row items-center">
        <Pressable onPress={() => move(-1)} hitSlop={8} accessibilityLabel="Previous month" className="h-8 w-8 items-center justify-center rounded-full active:bg-soft">
          <ChevronLeft size={18} color={colors.ink} />
        </Pressable>
        <Text className="flex-1 text-center text-sm font-bold">
          {MONTHS[month.month]} {month.year}
        </Text>
        <Pressable onPress={() => move(1)} hitSlop={8} accessibilityLabel="Next month" className="h-8 w-8 items-center justify-center rounded-full active:bg-soft">
          <ChevronRight size={18} color={colors.ink} />
        </Pressable>
      </View>
      <View className="flex-row">
        {WEEK.map((day) => (
          <Text key={day} className="w-[14.28%] text-center text-[10px] font-semibold text-muted">
            {day}
          </Text>
        ))}
      </View>
      <View className="mt-1 flex-row flex-wrap">
        {cells.map((day, index) => {
          if (!day) return <View key={`blank-${index}`} className="h-9 w-[14.28%]" />
          const iso = isoOf(day)
          const picked = iso === value
          const isToday = iso === today
          return (
            <View key={iso} className="h-9 w-[14.28%] items-center justify-center">
              <Pressable
                onPress={() => onPick(iso)}
                accessibilityRole="button"
                accessibilityLabel={dmy(iso)}
                className={`h-8 w-8 items-center justify-center rounded-full ${picked ? 'bg-primary' : isToday ? 'border border-primary' : 'active:bg-soft'}`}
              >
                <Text className={`text-xs ${picked ? 'font-bold' : isToday ? 'font-bold text-primary' : ''}`} style={picked ? { color: '#ffffff' } : undefined}>
                  {day}
                </Text>
              </Pressable>
            </View>
          )
        })}
      </View>
      <View className="mt-2 flex-row items-center justify-between border-t border-line pt-2">
        <Pressable onPress={() => onPick(today)} hitSlop={6}>
          <Text className="text-sm font-semibold text-primary">Today</Text>
        </Pressable>
        <Pressable onPress={onClose} hitSlop={6}>
          <Text className="text-sm font-semibold text-muted">Close</Text>
        </Pressable>
      </View>
    </>
  )
}

/**
 * Pick a date from the app's own calendar (same on the phone and the web). Shown dd-mm-yyyy; `value` / `onChange`
 * use YYYY-MM-DD ('' = none). Today / Yesterday chips unless `chips={false}`.
 */
export default function DateField({ label, value, onChange, optional, chips = true, placeholder = 'dd-mm-yyyy' }) {
  const [open, setOpen] = useState(false)
  return (
    <View>
      <PickerBox
        label={label}
        icon={CalendarDays}
        text={dmy(value)}
        placeholder={placeholder}
        onPress={() => setOpen(true)}
        onClear={optional ? () => onChange('') : null}
      />
      <PopCard open={open} onClose={() => setOpen(false)}>
        {open ? (
          <Calendar
            value={value}
            onClose={() => setOpen(false)}
            onPick={(iso) => {
              onChange(iso)
              setOpen(false)
            }}
          />
        ) : null}
      </PopCard>
      {chips ? (
        <View className="-mt-1.5 mb-3 flex-row items-center gap-1.5">
          <Chip label="Today" active={value === todayIso()} onPress={() => onChange(todayIso())} />
          <Chip label="Yesterday" active={value === daysAgoIso(1)} onPress={() => onChange(daysAgoIso(1))} />
          {optional ? <Text className="ml-1 text-[11px] text-muted">Optional</Text> : null}
        </View>
      ) : null}
    </View>
  )
}

/** Pick a time (24 hour clock) from hour and minute chips; `value` / `onChange` use 'HH:mm'. */
export function TimeField({ label, value, onChange }) {
  const [open, setOpen] = useState(false)
  const [hour, minute] = /^\d{2}:\d{2}$/.test(value || '') ? value.split(':') : ['', '']
  const cell = (text, active, onPress) => (
    <View key={text} className="w-1/6 p-0.5">
      <Pressable
        onPress={onPress}
        className={`h-8 items-center justify-center rounded-lg ${active ? 'bg-primary' : 'bg-soft active:opacity-70'}`}
      >
        <Text className="text-xs font-semibold" style={active ? { color: '#ffffff' } : undefined}>
          {text}
        </Text>
      </Pressable>
    </View>
  )
  return (
    <View>
      <PickerBox label={label} icon={Clock} text={value} placeholder="HH:mm" onPress={() => setOpen(true)} />
      <PopCard open={open} onClose={() => setOpen(false)}>
        <Text className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Hour</Text>
        <View className="flex-row flex-wrap">{HOURS.map((item) => cell(item, item === hour, () => onChange(`${item}:${minute || '00'}`)))}</View>
        <Text className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Minute</Text>
        <View className="flex-row flex-wrap">
          {MINUTES.map((item) => cell(item, item === minute, () => onChange(`${hour || '00'}:${item}`)))}
        </View>
        {minute && !MINUTES.includes(minute) ? <Text className="mt-1 text-[11px] text-muted">Now set to {value}.</Text> : null}
        <View className="mt-2 flex-row justify-end border-t border-line pt-2">
          <Pressable onPress={() => setOpen(false)} hitSlop={6}>
            <Text className="text-sm font-semibold text-primary">Done</Text>
          </Pressable>
        </View>
      </PopCard>
    </View>
  )
}
