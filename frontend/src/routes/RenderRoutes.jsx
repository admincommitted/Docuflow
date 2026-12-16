import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from '@/layouts/MainLayout'
import Login from '@/pages/Login/Login'
import NotFound from '@/pages/NotFound'
import PageLoader from '@/components/common/PageLoader'
import { useAuthStore } from '@/store'
import { GuestOnly, RequireLogin, RequirePage } from './guards'
import { PAGES, homePathFor } from './pages'

const Dashboard = lazy(() => import('@/pages/Dashboard/Dashboard'))
const ImportOperation = lazy(() => import('@/pages/Operation/ImportOperation'))
const ExportOperation = lazy(() => import('@/pages/Operation/ExportOperation'))
const ManifestPage = lazy(() => import('@/pages/Manifest/ManifestPage'))
const Profile = lazy(() => import('@/pages/Profile/Profile'))
const Masters = lazy(() => import('@/pages/Masters/Masters'))
const QuotationMaster = lazy(() => import('@/pages/Masters/QuotationMaster'))
const Dsr = lazy(() => import('@/pages/Dsr/DsrPage'))
const WarehousePage = lazy(() => import('@/pages/Warehouse/WarehousePage'))
const ManualEntry = lazy(() => import('@/pages/Manual/ManualEntry'))
const ApprovalsPage = lazy(() => import('@/pages/Approvals/ApprovalsPage'))
const ExpenseFilling = lazy(() => import('@/pages/Expense/ExpenseFilling'))

const PROTECTED = [
  { path: '/dashboard', page: PAGES.dashboard, element: <Dashboard /> },
  { path: '/masters/:kind?', page: PAGES.masters, element: <Masters /> },
  { path: '/warehouse/:tab?', page: PAGES.warehouse, element: <WarehousePage /> },
  { path: '/dsr/:tab?', page: PAGES.dsr, element: <Dsr /> },
  {
    path: '/import-operation',
    page: [PAGES.importOperation, PAGES.importConsole],
    element: <ImportOperation />,
  },
  { path: '/manifest', page: PAGES.manifest, element: <ManifestPage /> },
  { path: '/export-operation', page: PAGES.exportOperation, element: <ExportOperation /> },
  {
    path: '/quotations',
    page: [PAGES.masterQuotation, PAGES.masterQuotationReport],
    element: <QuotationMaster />,
  },
  { path: '/approvals/:tab?', page: PAGES.approvals, element: <ApprovalsPage /> },
  { path: '/profile', page: PAGES.profile, element: <Profile /> },
]

function HomeRedirect() {
  const pages = useAuthStore((state) => state.pages)
  return <Navigate to={homePathFor(pages)} replace />
}

export default function RenderRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestOnly>
              <Login />
            </GuestOnly>
          }
        />
        <Route element={<RequireLogin />}>
          <Route element={<MainLayout />}>
            <Route index element={<HomeRedirect />} />
            {PROTECTED.map(({ path, page, element }) => (
              <Route key={path} path={path} element={<RequirePage page={page}>{element}</RequirePage>} />
            ))}
            {/* opened from a shipment's "Filling" link or the Approvals page; the page checks access itself */}
            <Route path="/expense-filling" element={<ExpenseFilling />} />
            <Route path="/manual-entry" element={<ManualEntry />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
