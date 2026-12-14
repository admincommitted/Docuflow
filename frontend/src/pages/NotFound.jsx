import { Link } from 'react-router-dom'
import { Button } from '@/components/ui'

export default function NotFound() {
  return (
    <div className="tw:flex tw:flex-col tw:items-center tw:gap-3 tw:py-16 tw:text-center">
      <h2 className="tw:text-base tw:font-semibold">Page not found</h2>
      <Button asChild variant="default">
        <Link to="/">Go to dashboard</Link>
      </Button>
    </div>
  )
}
