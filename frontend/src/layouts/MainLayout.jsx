import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import PageLoader from '@/components/common/PageLoader'
import { useAppearanceAutosave } from '@/hooks/useAppearanceAutosave'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

export default function MainLayout() {
  useAppearanceAutosave()
  return (
    <div className="tw:flex tw:h-full tw:overflow-hidden tw:bg-(--bg-main)">
      <Sidebar />
      <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
        <TopBar />
        <main className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:overflow-y-auto tw:p-2.5 tw:md:p-3">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
