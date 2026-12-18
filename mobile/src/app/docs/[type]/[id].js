import { useState } from 'react'
import { ActivityIndicator, Platform, Pressable, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { compressPhotos, pickFiles } from '../../../lib/files'
import { Camera, CircleAlert, CircleCheck, FileText, FolderOpen, Image as ImageIcon, Share2 } from 'lucide-react-native'
import Text from '../../../components/Text'
import StackScreen from '../../../components/StackScreen'
import SelectField from '../../../components/SelectField'
import { Badge, ErrorBox, Loading } from '../../../components/bits'
import { Button, Card, SectionTitle } from '../../../components/ui'
import { summaryQuery } from '../../../api/jobs'
import {
  MAIN_DOCS,
  UPLOAD_TYPES,
  docsQuery,
  mainDocPath,
  openDocument,
  supportingDocPath,
  uploadDocuments,
} from '../../../api/docs'
import { canOpen, useSessionStore } from '../../../store/sessionStore'
import { useTheme } from '../../../theme/ThemeProvider'
import { dmy } from '../../../lib/dates'

/** One file row: tap to open / share it; a spinner while it downloads. */
function DocRow({ title, detail, badge, busy, disabled, disabledText, onPress }) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={`Open ${title}`}
      className={`flex-row items-center gap-3 py-2.5 ${disabled ? 'opacity-50' : 'active:opacity-60'}`}
    >
      <FileText size={18} color={disabled ? colors.muted : colors.primary} />
      <View className="flex-1">
        <Text className="text-sm font-medium" numberOfLines={1}>
          {title}
        </Text>
        {detail || disabled ? (
          <Text className="text-[11px] text-muted" numberOfLines={1}>
            {disabled ? disabledText : detail}
          </Text>
        ) : null}
      </View>
      {badge ? <Badge label={badge} /> : null}
      {disabled ? null : busy ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Share2 size={16} color={colors.muted} />
      )}
    </Pressable>
  )
}

const PICK_ERROR = 'The file could not be picked. Please try again.'

export default function JobDocuments() {
  const { type, id } = useLocalSearchParams()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const pages = useSessionStore((state) => state.pages)
  const canUpload = canOpen(pages, type === 'export' ? 'export-operation' : 'import-operation')
  const summary = useQuery(summaryQuery(type, id))
  const files = useQuery(docsQuery(type, id))
  const [opening, setOpening] = useState(null)
  const [uploadType, setUploadType] = useState('Invoice')
  const [uploading, setUploading] = useState(null)
  const [notice, setNotice] = useState(null)

  const job = summary.data?.job
  const links = summary.data?.documents?.links ?? []
  const missing = summary.data?.documents?.missing ?? []
  const label = type === 'export' ? 'SB' : 'BE'

  const open = async (key, path, name) => {
    setOpening(key)
    setNotice(null)
    try {
      await openDocument(path, name)
    } catch (error) {
      setNotice({ ok: false, text: error.message })
    } finally {
      setOpening(null)
    }
  }

  // source: camera | photos | files
  const pickAndUpload = async (source) => {
    setNotice(null)
    let assets = []
    try {
      assets = await pickFiles(source)
    } catch (error) {
      setNotice({ ok: false, text: error.message || PICK_ERROR })
      return
    }
    if (!assets.length) return
    setUploading(source)
    try {
      // photos go smaller first (1600 px, JPEG 60 %), each as its own file
      await uploadDocuments(type, id, uploadType, await compressPhotos(assets))
      const typeLabel = UPLOAD_TYPES.find((item) => item.value === uploadType)?.label
      setNotice({ ok: true, text: `${assets.length} file(s) uploaded as ${typeLabel}.` })
      queryClient.invalidateQueries({ queryKey: docsQuery(type, id).queryKey })
      queryClient.invalidateQueries({ queryKey: summaryQuery(type, id).queryKey })
    } catch (error) {
      setNotice({ ok: false, text: error.message })
    } finally {
      setUploading(null)
    }
  }

  const refreshing = summary.isRefetching || files.isRefetching
  const refresh = () => {
    summary.refetch()
    files.refetch()
  }
  const busy = Boolean(uploading)
  const uploadHint = busy ? 'Uploading…' : null

  return (
    <StackScreen
      title="Documents"
      subtitle={job ? `${label} ${job.beNo} · ${job.partyName || ''}` : ''}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {notice ? (
        <View
          className={`mt-1 flex-row items-center gap-2 rounded-xl border px-3 py-2 ${notice.ok ? 'border-green-600/30 bg-green-600/10' : 'border-red-600/30 bg-red-600/10'}`}
        >
          {notice.ok ? <CircleCheck size={16} color="#16a34a" /> : <CircleAlert size={16} color="#dc2626" />}
          <Text className={`flex-1 text-sm ${notice.ok ? 'text-green-700' : 'text-red-600'}`}>{notice.text}</Text>
        </View>
      ) : null}

      {canUpload ? (
        <>
          <SectionTitle>Add a document</SectionTitle>
          <Card>
            <Text className="mb-1.5 text-xs text-muted">What is it?</Text>
            <SelectField title="Document type" value={uploadType} options={UPLOAD_TYPES} onChange={setUploadType} />
            <View className="mt-3 flex-row gap-2">
              {Platform.OS === 'web' ? null : (
                <Button
                  className="flex-1"
                  title="Camera"
                  icon={Camera}
                  loading={uploading === 'camera'}
                  disabled={busy}
                  onPress={() => pickAndUpload('camera')}
                />
              )}
              <Button
                className="flex-1"
                variant="outline"
                title="Photos"
                icon={ImageIcon}
                loading={uploading === 'photos'}
                disabled={busy}
                onPress={() => pickAndUpload('photos')}
              />
              <Button
                className="flex-1"
                variant="outline"
                title="Files"
                icon={FolderOpen}
                loading={uploading === 'files'}
                disabled={busy}
                onPress={() => pickAndUpload('files')}
              />
            </View>
            {uploadHint ? <Text className="mt-2 text-center text-xs text-muted">{uploadHint}</Text> : null}
            {missing.length ? (
              <Text className="mt-2 text-xs text-amber-600">Missing: {missing.join(', ')}</Text>
            ) : null}
          </Card>
        </>
      ) : null}

      <SectionTitle>Job documents</SectionTitle>
      {summary.isLoading ? (
        <Loading kind="rows" />
      ) : summary.error ? (
        <ErrorBox message={summary.error.message} onRetry={() => summary.refetch()} />
      ) : (
        <Card className="py-1">
          {MAIN_DOCS.map((doc) => (
            <DocRow
              key={doc.kind}
              title={doc.label}
              disabled={!links.includes(doc.kind)}
              disabledText="Not uploaded yet"
              busy={opening === doc.kind}
              onPress={() => open(doc.kind, mainDocPath(type, id, doc.kind), `${label} ${job?.beNo} ${doc.label}.pdf`)}
            />
          ))}
        </Card>
      )}

      <SectionTitle>{`Supporting documents${files.data ? ` (${files.data.length})` : ''}`}</SectionTitle>
      {files.isLoading ? (
        <Loading kind="rows" />
      ) : files.error ? (
        <ErrorBox message={files.error.message} onRetry={() => files.refetch()} />
      ) : files.data.length ? (
        <Card className="py-1">
          {files.data.map((file) => (
            <DocRow
              key={file.id}
              title={file.name}
              detail={dmy(file.uploadedAt)}
              badge={file.type}
              busy={opening === file.id}
              onPress={() => open(file.id, supportingDocPath(type, id, file.id), file.name)}
            />
          ))}
        </Card>
      ) : (
        <Card>
          <Text className="text-sm text-muted">
            {canUpload ? 'No supporting document yet. Add one above.' : 'No supporting document yet.'}
          </Text>
        </Card>
      )}
      <Text className="mt-3 text-center text-[11px]" style={{ color: colors.muted }}>
        Tap a file to open it or send it (WhatsApp, mail).
      </Text>
    </StackScreen>
  )
}
