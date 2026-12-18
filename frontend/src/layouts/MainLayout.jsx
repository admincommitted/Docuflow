import { Suspense, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import PageLoader from '@/components/common/PageLoader'
import GlobalSearch from '@/components/common/GlobalSearch'
import { useJobSearchShortcut } from '@/components/common/jobSearch'
import { useAppearanceAutosave } from '@/hooks/useAppearanceAutosave'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

// a new page fades and rises in a little; short so the app still feels instant
const PAGE_IN = [
  { opacity: 0, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'translateY(0)' },
]
// Windows "Animation effects" off (prefers-reduced-motion): only the fade, no movement
const PAGE_IN_FADE_ONLY = [{ opacity: 0 }, { opacity: 1 }]
const PAGE_IN_TIMING = { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }

/**
 * Plays the page-in animation when the path changes. The page itself is not rebuilt (no key), so its data and
 * filters stay; nothing is left behind after the animation, so position: fixed inside still follows the window.
 */
function usePageTransition() {
  const ref = useRef(null)
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    const element = ref.current
    // a page that sends you on at once (/warehouse -> /warehouse/be-sb) keeps the running fade, no flicker
    if (!element?.animate || element.getAnimations().length) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.animate(reduced ? PAGE_IN_FADE_ONLY : PAGE_IN, PAGE_IN_TIMING)
  }, [pathname])
  return ref
}

export default function MainLayout() {
  useAppearanceAutosave()
  const pageRef = usePageTransition()
  const canSearchJobs = useJobSearchShortcut()
  return (
    <div className="tw:flex tw:h-full tw:overflow-hidden tw:bg-(--bg-main)">
      <Sidebar />
      <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
        <TopBar />
        <main className="app-page tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:overflow-y-auto tw:p-2.5 tw:md:p-3">
          <div ref={pageRef} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      {canSearchJobs && <GlobalSearch />}
    </div>
  )
}
