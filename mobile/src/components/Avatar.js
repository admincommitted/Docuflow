import { View } from 'react-native'
import { UserRound } from 'lucide-react-native'
import Text from './Text'
import AuthImage from './AuthImage'

const initialsOf = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

/** The user's picture when there is one (photoVersion from /profile), else their initials on the theme colour. */
export default function Avatar({ name, photoVersion, size = 48 }) {
  const box = { width: size, height: size, borderRadius: size / 2 }
  if (photoVersion) {
    return (
      <View style={box} className="overflow-hidden bg-soft">
        <AuthImage path={`/profile/photo?v=${photoVersion}`} style={box} />
      </View>
    )
  }
  return (
    <View style={box} className="items-center justify-center bg-primary">
      {name ? (
        <Text className="font-bold" style={{ color: '#ffffff', fontSize: size * 0.34 }}>
          {initialsOf(name)}
        </Text>
      ) : (
        <UserRound size={size * 0.42} color="#ffffff" />
      )}
    </View>
  )
}
