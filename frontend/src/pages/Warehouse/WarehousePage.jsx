import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Warehouse } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import BeSbTab from './BeSbTab'
import ItemsTab from './ItemsTab'
import ManualTab from './ManualTab'
import ReportTab from './ReportTab'

// Warehouse (old menu Warehouse > Warehouse BE/SB / Warehouse BE/SB Without / W. Curr. List / Warehouse Report):
// one page, one tab each; a tab shows only with its page key. The tab is in the address (/warehouse/items).
const TABS = [
  { value: 'be-sb', label: 'Warehouse BE/SB', page: PAGES.warehouseBe, element: <BeSbTab /> },
  { value: 'manual', label: 'Manual (no BE/SB)', page: PAGES.warehouseManual, element: <ManualTab /> },
  { value: 'items', label: 'Warehouse Items', page: PAGES.warehouseItems, element: <ItemsTab /> },
  { value: 'report', label: 'Warehouse Report', page: PAGES.warehouseReport, element: <ReportTab /> },
]

export default function WarehousePage() {
  const { tab } = useParams()
  const navigate = useNavigate()
  const pages = useAuthStore((state) => state.pages)
  const allowed = TABS.filter((item) => pages.includes(item.page))
  const current = allowed.find((item) => item.value === tab)
  if (!current)
    return allowed.length ? <Navigate to={`/warehouse/${allowed[0].value}`} replace /> : <Navigate to="/" replace />

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip
        icon={Warehouse}
        title="Warehouse"
        info="Goods in and out of the warehouse · against BE / SB or manual"
      >
        <Tabs value={current.value} onValueChange={(value) => navigate(`/warehouse/${value}`)}>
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
