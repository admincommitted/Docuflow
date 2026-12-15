import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { selectIsLoggedIn, useAuthStore } from '@/store'
import { homePathFor } from './pages'

/** Pages behind login: no token -> /login (and back here after login). */
export function RequireLogin() {
  const isLoggedIn = useAuthStore(selectIsLoggedIn)
  const location = useLocation()
  if (!isLoggedIn) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** One page (or a list: any one of them): a user without it goes to their own first page. */
export function RequirePage({ page, children }) {
  const pages = useAuthStore((state) => state.pages)
  if (![page].flat().some((needed) => pages.includes(needed))) return <Navigate to={homePathFor(pages)} replace />
  return children
}

/** /login for someone already signed in goes to their first page. */
export function GuestOnly({ children }) {
  const isLoggedIn = useAuthStore(selectIsLoggedIn)
  const pages = useAuthStore((state) => state.pages)
  if (isLoggedIn) return <Navigate to={homePathFor(pages)} replace />
  return children
}
