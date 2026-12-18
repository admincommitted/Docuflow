import { useState } from 'react'
import { Image, Platform, Pressable, ScrollView, View } from 'react-native'
import { Camera, FileText, FolderOpen, Image as ImageIcon, X } from 'lucide-react-native'
import Text from './Text'
import { Button } from './ui'
import { isPdf, MAX_PAGES, pickFiles } from '../lib/files'
import { useTheme } from '../theme/ThemeProvider'

// the web preview cannot join photos into a PDF, so it keeps one file
const MANY = Platform.OS !== 'web'

/**
 * Attach a document: Camera (one page a tap, tap again for the next page), Photos (several at once) or File.
 * Several photos are sent as one PDF (a scan); a PDF from File goes alone. `files` is a list; onChange gets the new list.
 */
export default function FilePicker({ label, files = [], onChange, onError, max = MAX_PAGES, joined = true }) {
  const { colors } = useTheme()
  const [busy, setBusy] = useState(false)
  const pdf = files.length === 1 && isPdf(files[0])
  const full = files.length >= max

  const pick = async (source) => {
    setBusy(true)
    try {
      const picked = await pickFiles(source, { many: MANY })
      if (!picked.length) return
      const pdfPicked = picked.find(isPdf)
      if (pdfPicked) {
        // a PDF cannot be joined with photos: it replaces what was there
        if (picked.length > 1 || files.length) onError?.('A PDF is sent on its own, so it replaced the other pages.')
        onChange([pdfPicked])
        return
      }
      const kept = pdf || !MANY ? [] : files
      const next = [...kept, ...picked].slice(0, max)
      if (kept.length + picked.length > max) onError?.(`Up to ${max} ${joined ? 'pages' : 'photos'}. The rest were left out.`)
      onChange(next)
    } catch (error) {
      onError?.(error.message)
    } finally {
      setBusy(false)
    }
  }
  const remove = (index) => onChange(files.filter((_, at) => at !== index))

  // why Camera / Photos are off: shown once under the row (busy only lasts while the picker is open)
  const sources = (
    <View className="flex-row gap-2">
      {Platform.OS === 'web' ? null : (
        <Button
          className="flex-1"
          variant="outline"
          title={files.length && !pdf ? (joined ? 'Add page' : 'Add photo') : 'Camera'}
          icon={Camera}
          disabled={busy || full}
          onPress={() => pick('camera')}
        />
      )}
      <Button
        className="flex-1"
        variant="outline"
        title="Photos"
        icon={ImageIcon}
        disabled={busy || full}
        onPress={() => pick('photos')}
      />
      <Button
        className="flex-1"
        variant="outline"
        title="File"
        icon={FolderOpen}
        disabled={busy}
        onPress={() => pick('files')}
      />
    </View>
  )

  return (
    <View className="mb-3">
      {label ? <Text className="mb-1 text-sm font-medium">{label}</Text> : null}
      {pdf ? (
        <View className="mb-2 flex-row items-center gap-2 rounded-xl bg-soft px-3 py-2.5">
          <FileText size={16} color={colors.primary} />
          <Text className="flex-1 text-sm" numberOfLines={1}>
            {files[0].name || 'Document.pdf'}
          </Text>
          <Pressable onPress={() => onChange([])} hitSlop={8} accessibilityLabel="Remove the file">
            <X size={16} color={colors.muted} />
          </Pressable>
        </View>
      ) : files.length ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} className="mb-1.5">
            {files.map((file, index) => (
              <View key={`${file.uri}-${index}`} className="overflow-hidden rounded-lg border border-line bg-card">
                <Image source={{ uri: file.uri }} style={{ width: 64, height: 84 }} resizeMode="cover" />
                <Text className="absolute bottom-0 left-0 rounded-tr-md bg-black/60 px-1.5 text-[10px] font-bold text-white">
                  {index + 1}
                </Text>
                <Pressable
                  onPress={() => remove(index)}
                  hitSlop={6}
                  accessibilityLabel={`Remove page ${index + 1}`}
                  className="absolute right-0.5 top-0.5 h-5 w-5 items-center justify-center rounded-full bg-black/60"
                >
                  <X size={12} color="#ffffff" />
                </Pressable>
              </View>
            ))}
          </ScrollView>
          <Text className="mb-2 text-xs text-muted">
            {files.length === 1
              ? '1 photo.'
              : joined
                ? `${files.length} pages, sent as one PDF.`
                : `${files.length} photos.`}{' '}
            Tap {joined ? 'Add page' : 'Add photo'} for {joined ? 'the next page' : 'another'}.
          </Text>
        </>
      ) : null}
      {sources}
      {full ? <Text className="mt-1 text-center text-xs text-muted">{`Up to ${max} ${joined ? 'pages' : 'photos'}. Remove one to add another.`}</Text> : null}
    </View>
  )
}
