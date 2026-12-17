// first: array methods an old browser (Chrome 109, Windows 7) lacks
import './theme/legacyPolyfills'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TooltipProvider } from '@/components/ui/tooltip'
import App from './App'
import './styles/tailwind.css'
import { startLegacyColors } from './theme/legacyColors'

// Chrome / Edge before 111 (Windows 7 PCs) do not know color-mix / oklch: give them plain colours
startLegacyColors()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TooltipProvider delayDuration={250}>
      <App />
    </TooltipProvider>
  </StrictMode>,
)
