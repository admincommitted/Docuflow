import { LoaderCircle } from 'lucide-react'

export default function PageLoader() {
  return (
    <div className="tw:flex tw:h-full tw:min-h-40 tw:items-center tw:justify-center">
      <LoaderCircle className="tw:size-5 tw:animate-spin tw:text-primary" aria-label="Loading" />
    </div>
  )
}
