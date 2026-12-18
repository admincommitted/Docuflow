import { useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { CalendarDays, FileText } from 'lucide-react-native'
import Text from './Text'
import { Badge } from './bits'
import { receiptPath } from '../api/work'
import { openDocument } from '../api/docs'
import { useTheme } from '../theme/ThemeProvider'
import { dmy, todayIso } from '../lib/dates'

const DAY_MS = 24 * 60 * 60 * 1000
// whole days from an ISO date to today (India time); null when the date is not ISO
const daysSince = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso || '')) return null
  return Math.max(0, Math.round((Date.parse(todayIso()) - Date.parse(iso.slice(0, 10))) / DAY_MS))
}

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export const STAGE = {
  saved: ['Saved', 'grey'],
  withDirector: ['With director', 'amber'],
  inAccount: ['In accounts', 'primary'],
  billPending: ['Paid', 'green'],
  billed: ['Billed', 'green'],
  rejected: ['Rejected', 'red'],
  deleted: ['Deleted', 'red'],
}

/** One expense line; `left` (tick box) and `actions` (approve / reject) are optional. */
export default function ExpenseLine({ line, type, id, left, actions, onError }) {
  const { colors } = useTheme()
  const [opening, setOpening] = useState(false)
  const [label, tone] = STAGE[line.stage] || ['—', 'grey']
  // a line still waiting shows its date in amber with how long it has waited
  const waiting = line.stage === 'withDirector' || line.stage === 'saved'
  const age = waiting ? daysSince(line.date) : null
  const open = async () => {
    setOpening(true)
    try {
      await openDocument(receiptPath(type, id, line.id), `${line.charge || 'receipt'} ${line.id}`)
    } catch (error) {
      onError(error.message)
    } finally {
      setOpening(false)
    }
  }
  return (
    <View className={`flex-row gap-2 border-b border-line py-2.5 ${line.stage === 'deleted' ? 'opacity-50' : ''}`}>
      {left}
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-sm font-semibold" numberOfLines={1}>
            {line.charge}
          </Text>
          <Text className="text-sm font-bold">{money(line.amount)}</Text>
        </View>
        <View className="mt-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
          {line.date ? (
            <View
              className="flex-row items-center gap-1 rounded-md px-1.5 py-0.5"
              style={{ backgroundColor: waiting ? '#fef3c7' : colors.soft }}
            >
              <CalendarDays size={12} color={waiting ? '#b45309' : colors.primary} />
              <Text className="text-xs font-bold" style={{ color: waiting ? '#b45309' : colors.primary }}>
                {dmy(line.date)}
                {waiting && age != null ? ` · ${age === 0 ? 'today' : age === 1 ? '1 day' : `${age} days`}` : ''}
              </Text>
            </View>
          ) : null}
          <Text className="flex-shrink text-[11px] text-muted" numberOfLines={2}>
            {[line.narration && line.narration !== 'N/A' ? line.narration : null, line.paymode, line.operationPerson]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        {line.directorRemark ? (
          <Text className={`text-[11px] ${line.stage === 'rejected' ? 'text-red-600' : 'text-muted'}`} numberOfLines={2}>
            Director: {line.directorRemark}
          </Text>
        ) : null}
        <View className="mt-1.5 flex-row items-center gap-2">
          <Badge label={label} tone={tone} />
          {line.hasFile ? (
            <Pressable onPress={open} disabled={opening} hitSlop={6} className="flex-row items-center gap-1">
              {opening ? <ActivityIndicator size="small" color={colors.primary} /> : <FileText size={13} color={colors.primary} />}
              <Text className="text-xs font-semibold text-primary">Receipt</Text>
            </Pressable>
          ) : null}
          <View className="flex-1" />
          {actions}
        </View>
      </View>
    </View>
  )
}

