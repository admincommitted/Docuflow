import { useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FileText, Share2, X } from 'lucide-react-native'
import Text from './Text'
import AuthImage from './AuthImage'
import { openDocument } from '../api/docs'

const IMAGE = /\.(jpe?g|png|gif|webp|bmp)$/i

/**
 * Photos full screen on black: swipe left / right, "2 / 5" on top, Share / Open sends the file to another app
 * (WhatsApp, Drive, a PDF viewer). photos: [{ path (after /api), name }]; start: the one tapped.
 */
export default function PhotoViewer({ photos, start, onClose }) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const [index, setIndex] = useState(start ?? 0)
  const [sharing, setSharing] = useState(false)
  const [problem, setProblem] = useState(null)
  const open = start != null
  const current = photos[index]

  const share = async () => {
    setSharing(true)
    setProblem(null)
    try {
      await openDocument(current.path, current.name)
    } catch (error) {
      setProblem(error.message)
    } finally {
      setSharing(false)
    }
  }

  return (
    <Modal visible={open} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 bg-black">
        {open ? (
          <FlatList
            data={photos}
            horizontal
            pagingEnabled
            initialScrollIndex={start}
            getItemLayout={(_, at) => ({ length: width, offset: width * at, index: at })}
            keyExtractor={(photo) => photo.path}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => (
              <View style={{ width, height }} className="items-center justify-center">
                {IMAGE.test(item.path) ? (
                  <AuthImage path={item.path} style={{ width, height: height * 0.8 }} resizeMode="contain" />
                ) : (
                  <View className="items-center gap-2">
                    <FileText size={48} color="#ffffff" />
                    <Text className="text-sm text-white">{item.name}</Text>
                    <Text className="text-xs text-white/70">Tap Open to see this file.</Text>
                  </View>
                )}
              </View>
            )}
          />
        ) : null}
        <View
          className="absolute left-0 right-0 flex-row items-center gap-3 px-4"
          style={{ top: insets.top + 8 }}
          pointerEvents="box-none"
        >
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" className="h-10 w-10 items-center justify-center rounded-full bg-white/15">
            <X size={20} color="#ffffff" />
          </Pressable>
          <Text className="flex-1 text-center text-sm font-semibold text-white">
            {photos.length ? `${index + 1} / ${photos.length}` : ''}
          </Text>
          <Pressable
            onPress={share}
            disabled={sharing}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={current && IMAGE.test(current.path) ? 'Share' : 'Open'}
            className="h-10 w-10 items-center justify-center rounded-full bg-white/15"
          >
            {sharing ? <ActivityIndicator color="#ffffff" /> : <Share2 size={18} color="#ffffff" />}
          </Pressable>
        </View>
        {problem ? (
          <View className="absolute left-4 right-4 rounded-xl bg-red-600 px-3 py-2" style={{ bottom: insets.bottom + 16 }}>
            <Text className="text-sm text-white">{problem}</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  )
}
