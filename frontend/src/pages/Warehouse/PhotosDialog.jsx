import { useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, FileText, ImageOff, LoaderCircle } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import { fetchFile, fetchPhotos } from './warehouseApi'

// Shipment condition photos of a warehouse row: IN and OUT groups. Files are behind login, so each one is loaded as a
// blob and shown from an object URL. An image opens full size inside the dialog; a PDF opens in a new tab.

function ImageThumb({ photo, onOpen }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    let objectUrl = ''
    const load = async () => {
      try {
        const blob = await fetchFile(photo.path)
        objectUrl = URL.createObjectURL(blob)
        if (live) setUrl(objectUrl)
        else URL.revokeObjectURL(objectUrl)
      } catch {
        if (live) setFailed(true)
      }
    }
    load()
    return () => {
      live = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photo.path])

  return (
    <button
      type="button"
      title={photo.name}
      disabled={!url}
      onClick={() => onOpen({ url, name: photo.name })}
      className="tw:flex tw:w-24 tw:cursor-pointer tw:flex-col tw:gap-0.5 tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:disabled:cursor-default"
    >
      <span className="tw:flex tw:size-24 tw:items-center tw:justify-center tw:overflow-hidden tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:hover:border-primary">
        {url ? (
          <img src={url} alt={photo.name} className="tw:size-full tw:object-cover" />
        ) : failed ? (
          <ImageOff className="tw:size-6 tw:text-muted-foreground" />
        ) : (
          <Skeleton className="tw:size-full" />
        )}
      </span>
      <span className="tw:truncate tw:text-[11px]">{photo.name}</span>
    </button>
  )
}

function FileLink({ photo }) {
  const open = async () => {
    try {
      await openBlobInNewTab(() => fetchFile(photo.path))
    } catch (error) {
      notify.error('File not opened', { description: await blobErrorMessage(error) })
    }
  }
  return (
    <Button variant="link" onClick={open} className="tw:h-6 tw:max-w-full tw:justify-start">
      {photo.isPdf ? <FileText /> : <ExternalLink />}
      <span className="tw:truncate">{photo.name}</span>
    </Button>
  )
}

function PhotoGroup({ title, photos, onOpen }) {
  const images = photos.filter((photo) => photo.isImage)
  const others = photos.filter((photo) => !photo.isImage)
  return (
    <section className="tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5">
      <h3 className="tw:m-0 tw:text-[12px] tw:font-semibold tw:text-head">
        {title} <span className="tw:font-normal tw:text-muted-foreground">({photos.length})</span>
      </h3>
      {!photos.length && <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">No files</p>}
      {images.length > 0 && (
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          {images.map((photo) => (
            <ImageThumb key={photo.path} photo={photo} onOpen={onOpen} />
          ))}
        </div>
      )}
      {others.map((photo) => (
        <FileLink key={photo.path} photo={photo} />
      ))}
    </section>
  )
}

/** entry: a warehouse row ({ id, beNo, consignee }); null = closed */
export default function PhotosDialog({ entry, onClose }) {
  const [photos, setPhotos] = useState(null)
  const [preview, setPreview] = useState(null)

  useEffect(() => {
    if (!entry) return undefined
    let live = true
    const load = async () => {
      setPhotos(null)
      setPreview(null)
      try {
        const answer = await fetchPhotos(entry.id)
        if (live) setPhotos(answer)
      } catch (error) {
        notify.error('Photos not loaded', { description: errorMessage(error) })
        if (live) setPhotos({ in: [], out: [] })
      }
    }
    load()
    return () => {
      live = false
    }
  }, [entry])

  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Shipment condition{entry?.beNo ? ` · BE / SB ${entry.beNo}` : ''}</DialogTitle>
          <DialogDescription>{entry?.consignee || 'Photos taken at gate in and gate out'}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {!photos ? (
            <div className="tw:flex tw:items-center tw:gap-2 tw:text-[12px] tw:text-muted-foreground">
              <LoaderCircle className="tw:size-4 tw:animate-spin" /> Loading...
            </div>
          ) : (
            <>
              {preview && (
                <div className="tw:flex tw:min-h-0 tw:flex-col tw:gap-2">
                  <div className="tw:flex tw:items-center tw:gap-2">
                    <Button size="sm" onClick={() => setPreview(null)}>
                      <ArrowLeft /> Back
                    </Button>
                    <span className="tw:truncate tw:text-[12px]">{preview.name}</span>
                  </div>
                  <img
                    src={preview.url}
                    alt={preview.name}
                    className="tw:max-h-[65vh] tw:w-full tw:rounded-md tw:border tw:border-border tw:object-contain"
                  />
                </div>
              )}
              {/* kept mounted under the preview, so the thumbnails' object URLs stay alive */}
              <div className={preview ? 'tw:hidden' : 'tw:grid tw:gap-4 tw:md:grid-cols-2'}>
                <PhotoGroup title="In condition" photos={photos.in} onOpen={setPreview} />
                <PhotoGroup title="Out condition" photos={photos.out} onOpen={setPreview} />
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
