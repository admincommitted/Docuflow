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
const Profile = lazy(() => import('@/pages/Profile/Profile'))
const Masters = lazy(() => import('@/pages/Masters/Masters'))
const ManualEntry = lazy(() => import('@/pages/Manual/ManualEntry'))
const ExpenseFilling = lazy(() => import('@/pages/Expense/ExpenseFilling'))

const PROTECTED = [
  { path: '/dashboard', page: PAGES.dashboard, element: <Dashboard /> },
  { path: '/masters/:kind?', page: PAGES.masters, element: <Masters /> },
  { path: '/import-operation', page: PAGES.importOperation, element: <ImportOperation /> },
  { path: '/export-operation', page: PAGES.exportOperation, element: <ExportOperation /> },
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
            {/* opened from a shipment's "Filling" link; the page checks Import / Export access itself */}
            <Route path="/expense-filling" element={<ExpenseFilling />} />
            <Route path="/manual-entry" element={<ManualEntry />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
