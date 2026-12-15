import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ClipboardList } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import ChecklistTab from './ChecklistTab'
import ClosedTab from './ClosedTab'
import ReportTab from './ReportTab'
import ReviewTab from './ReviewTab'

// DSR (old menu DSR > Checklist / Review / Close DSR / DSR Report): one page, one tab each; a tab shows only with its
// page key. The tab is in the address (/dsr/review) so a link or a reload opens the same tab.
const TABS = [
  { value: 'checklist', label: 'Checklist', page: PAGES.dsrChecklist, element: <ChecklistTab /> },
  { value: 'review', label: 'Review', page: [PAGES.dsrReview, PAGES.dsrPlan], element: <ReviewTab /> },
  { value: 'closed', label: 'Close DSR', page: PAGES.dsrClose, element: <ClosedTab /> },
  { value: 'report', label: 'DSR Report', page: PAGES.dsrReport, element: <ReportTab /> },
]

export default function DsrPage() {
  const { tab } = useParams()
  const navigate = useNavigate()
  const pages = useAuthStore((state) => state.pages)
  const allowed = TABS.filter((item) => [item.page].flat().some((page) => pages.includes(page)))
  const current = allowed.find((item) => item.value === tab)
  if (!current)
    return allowed.length ? <Navigate to={`/dsr/${allowed[0].value}`} replace /> : <Navigate to="/" replace />

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip
        icon={ClipboardList}
        title="DSR"
        info="Daily status report · checklist, review, closed DSR, agent reports"
      >
        <Tabs value={current.value} onValueChange={(value) => navigate(`/dsr/${value}`)}>
          <TabsList>
            {allowed.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </SectionStrip>
      <div key={current.value} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2">
        {current.element}
      </div>
    </div>
  )
}
