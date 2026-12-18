import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, LoaderCircle, Lock, LogIn, Mail, Moon, Plane, Ship, Sun, Truck } from 'lucide-react'
import BrandMark from '@/components/common/BrandMark'
import { Button, IconButton, Input, Label, PasswordInput } from '@/components/ui'
import { loginRequest } from '@/services/authApi'
import { fetchAppearance } from '@/services/settingsApi'
import { useAppearanceStore, useAuthStore } from '@/store'
import { homePathFor } from '@/routes/pages'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import ShipmentScene from './ShipmentScene'
import './loginForm.css'

// large fields for this page only (the shared Input is the compact 28px box)
const LOGIN_INPUT =
  'tw:h-[46px] tw:rounded-[11px] tw:border-[1.5px] tw:pl-[42px] tw:pr-3 tw:text-[14px] tw:hover:border-primary/60 tw:focus-visible:border-primary tw:focus-visible:ring-4 tw:focus-visible:ring-primary/15 tw:data-[required=true]:border-input'
const MODES = [
  { icon: Plane, label: 'Air' },
  { icon: Ship, label: 'Sea' },
  { icon: Truck, label: 'Road' },
]

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const themeMode = useAppearanceStore((state) => state.themeMode)
  const setAppearance = useAppearanceStore((state) => state.setAppearance)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const toggleTheme = () => setAppearance({ themeMode: themeMode === 'dark' ? 'light' : 'dark' })

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const session = await loginRequest({ email, password })
      useAuthStore.getState().setSession(session)
      setAppearance(await fetchAppearance())
      const wanted = location.state?.from
      navigate(wanted && wanted !== '/' ? wanted : homePathFor(session.pages), { replace: true })
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page tw:flex tw:min-h-full tw:flex-col tw:bg-background tw:lg:flex-row">
      <ShipmentScene className="tw:h-52 tw:shrink-0 tw:md:h-72 tw:lg:h-auto tw:lg:w-3/5" />
      <main className="login-side tw:relative tw:flex tw:flex-1 tw:flex-col tw:items-center tw:justify-center tw:gap-5 tw:px-5 tw:py-10">
        <div className="tw:absolute tw:top-3 tw:right-3">
          <IconButton
            icon={themeMode === 'dark' ? Sun : Moon}
            label={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
            onClick={toggleTheme}
            side="left"
          />
        </div>

        <form onSubmit={submit} className="login-card tw:flex tw:w-full tw:max-w-md tw:flex-col tw:gap-5">
          <div className="tw:flex tw:flex-col tw:gap-4">
            <div className="tw:flex tw:items-center tw:gap-3">
              <BrandMark className="tw:size-11" iconClassName="tw:size-6" />
              <div className="tw:leading-tight">
                <p className="tw:text-[16px] tw:font-bold tw:text-foreground">
                  <span style={{ color: '#0b7d80' }}>UBIQ</span> <span style={{ color: '#f7941d' }}>360</span>
                </p>
                <p className="tw:text-[12px] tw:text-muted-foreground">Committed Cargo Care Limited</p>
              </div>
            </div>
            <div>
              <h1 className="tw:text-[26px] tw:leading-tight tw:font-bold tw:text-foreground">Welcome back</h1>
              <p className="tw:mt-1 tw:text-[14px] tw:text-muted-foreground">Sign in to follow your shipments</p>
            </div>
            <div className="tw:flex tw:flex-wrap tw:gap-2">
              {MODES.map(({ icon: Icon, label }) => (
                <span key={label} className="login-chip">
                  <Icon /> {label}
                </span>
              ))}
            </div>
          </div>

          <div className="login-field">
            <Label htmlFor="login-email">Email</Label>
            <div className="login-control">
              <Mail className="login-icon" />
              <Input
                id="login-email"
                type="email"
                autoComplete="username"
                placeholder="you@company.com"
                className={LOGIN_INPUT}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoFocus
              />
            </div>
          </div>
          <div className="login-field">
            <Label htmlFor="login-password">Password</Label>
            <div className="login-control">
              <Lock className="login-icon" />
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                placeholder="Your password"
                className={cn(LOGIN_INPUT, 'tw:pr-11')}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="login-error">
              {error}
            </p>
          )}

          <Button
            type="submit"
            variant="default"
            className="login-submit tw:h-12 tw:w-full tw:gap-2 tw:rounded-[11px] tw:border-0 tw:text-[15px] tw:[&_svg:not([class*=size-])]:size-[17px]"
            disabled={submitting}
          >
            {submitting ? <LoaderCircle className="tw:animate-spin" /> : <LogIn />}
            {submitting ? 'Signing in…' : 'Sign in'}
            {!submitting && <ArrowRight className="login-arrow" />}
          </Button>
        </form>
        <p className="tw:text-[12px] tw:text-muted-foreground">© Committed Cargo Care Limited</p>
      </main>
    </div>
  )
}
