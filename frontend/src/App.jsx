import { BrowserRouter } from 'react-router-dom'
import { NotifyHost } from '@/components/ui/notify'
import PageLoader from '@/components/common/PageLoader'
import { useSessionBootstrap } from '@/hooks/useSessionBootstrap'
import RenderRoutes from '@/routes/RenderRoutes'

export default function App() {
  const sessionReady = useSessionBootstrap()
  return (
    <BrowserRouter>
      {sessionReady ? <RenderRoutes /> : <PageLoader />}
      <NotifyHost />
    </BrowserRouter>
  )
}
