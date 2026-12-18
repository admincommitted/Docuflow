import { View } from 'react-native'
import Text from './Text'
import { Card } from './ui'
import { useTheme } from '../theme/ThemeProvider'

/** What a tab will hold, until it is built (the next steps of the app). */
export default function ComingNext({ icon: Icon, title, items }) {
  const { colors } = useTheme()
  return (
    <Card className="mt-2">
      <View className="mb-3 h-11 w-11 items-center justify-center rounded-xl bg-soft">
        <Icon size={22} color={colors.primary} />
      </View>
      <Text className="text-base font-semibold">{title}</Text>
      {items.map((item) => (
        <View key={item} className="mt-2 flex-row gap-2">
          <Text className="text-sm text-primary">•</Text>
          <Text className="flex-1 text-sm text-muted">{item}</Text>
        </View>
      ))}
    </Card>
  )
}
