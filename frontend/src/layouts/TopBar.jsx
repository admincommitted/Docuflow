import { useNavigate } from 'react-router-dom'
import { Building2, LogOut, Menu, Moon, Search, Settings, ShieldCheck, Sun } from 'lucide-react'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { useAppearanceStore, useAuthStore } from '@/store'
import { useUiStore } from '@/store/uiStore'
import { PAGES } from '@/routes/pages'

const THEME_MODES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

const initialsOf = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'U'

function InfoChip({ icon: Icon, children }) {
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-border tw:px-2 tw:py-1.5 tw:text-[12px] tw:font-medium tw:text-foreground">
      <Icon className="tw:size-3.5 tw:shrink-0 tw:text-primary" />
      <span className="tw:truncate">{children}</span>
    </div>
  )
}

/** The account button at the bottom of the sidebar: initials, plus name and e-mail when the sidebar is open. */
export function UserMenu({ collapsed }) {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const themeMode = useAppearanceStore((state) => state.themeMode)
  const setAppearance = useAppearanceStore((state) => state.setAppearance)

  const signOut = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className={cn(
            'tw:flex tw:min-w-0 tw:flex-1 tw:cursor-pointer tw:items-center tw:gap-2 tw:rounded-md tw:border-0 tw:bg-transparent tw:p-0.5 tw:text-left tw:transition-colors tw:hover:bg-muted',
            collapsed && 'tw:lg:flex-none',
          )}
        >
          <span className="tw:flex tw:size-7 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-md tw:bg-primary tw:text-[11px] tw:font-bold tw:text-white">
            {initialsOf(user?.name)}
          </span>
          <span className={cn('tw:flex tw:min-w-0 tw:flex-col', collapsed && 'tw:lg:hidden')}>
            <span className="tw:truncate tw:text-[12px] tw:leading-tight tw:font-semibold tw:text-foreground">
              {user?.name}
            </span>
            <span className="tw:truncate tw:text-[10.5px] tw:leading-tight tw:text-muted-foreground">
              {user?.email}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={8} className="tw:w-64 tw:p-2">
        <div className="tw:px-1 tw:pb-2">
          <div className="tw:truncate tw:text-[13px] tw:font-bold tw:text-foreground">{user?.name}</div>
          <div className="tw:truncate tw:text-[12px] tw:text-muted-foreground">{user?.email}</div>
        </div>

        <div className="tw:flex tw:gap-1.5 tw:pb-2">
          <InfoChip icon={Building2}>{user?.branch || '—'}</InfoChip>
          <InfoChip icon={ShieldCheck}>{user?.designation || user?.roles?.[0] || '—'}</InfoChip>
        </div>

        <DropdownMenuItem onSelect={() => navigate('/profile')} className="tw:font-medium">
          <Settings className="tw:text-primary!" />
          <span className="tw:flex-1">Profile & Preferences</span>
          <span className="tw:text-[11px] tw:font-bold tw:text-primary">EDIT</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator className="tw:my-2" />
        <div className="tw:px-1 tw:pb-1.5 tw:text-[10px] tw:font-bold tw:tracking-[0.08em] tw:text-muted-foreground tw:uppercase">
          Theme mode
        </div>
        <div className="tw:grid tw:grid-cols-2 tw:gap-1.5">
          {THEME_MODES.map(({ value, label, icon: Icon }) => (
            <Button
              key={value}
              variant={themeMode === value ? 'default' : 'ghost'}
              className={cn('tw:w-full', themeMode !== value && 'tw:border-border')}
              onClick={() => setAppearance({ themeMode: value })}
            >
              <Icon /> {label}
            </Button>
          ))}
        </div>

        <DropdownMenuSeparator className="tw:my-2" />
        <DropdownMenuItem variant="destructive" onSelect={signOut} className="tw:font-medium">
          <LogOut /> Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Light / dark switch (sidebar bottom). */
export function ThemeToggle({ side = 'right' }) {
  const themeMode = useAppearanceStore((state) => state.themeMode)
  const setAppearance = useAppearanceStore((state) => state.setAppearance)
  const isDark = themeMode === 'dark'
  return (
    <IconButton
      icon={isDark ? Sun : Moon}
      label={isDark ? 'Light mode' : 'Dark mode'}
      onClick={() => setAppearance({ themeMode: isDark ? 'light' : 'dark' })}
      side={side}
      size="icon-sm"
      className="tw:shrink-0 tw:text-muted-foreground"
    />
  )
}

/**
 * Phones only: a thin bar with the menu button (the sidebar is hidden there). On a computer there is no top bar -
 * the account menu and the theme switch sit at the bottom of the sidebar, each page starts with its SectionStrip.
 */
export default function TopBar() {
  const setMobileMenuOpen = useUiStore((state) => state.setMobileMenuOpen)
  const setJobSearchOpen = useUiStore((state) => state.setJobSearchOpen)
  const canSearchJobs = useAuthStore((state) =>
    state.pages.some((page) => page === PAGES.importOperation || page === PAGES.exportOperation),
  )
  return (
    <header className="tw:flex tw:h-10 tw:shrink-0 tw:items-center tw:gap-2 tw:border-b tw:border-border tw:bg-card tw:px-2 tw:lg:hidden">
      <IconButton icon={Menu} label="Open menu" onClick={() => setMobileMenuOpen(true)} />
      <span className="tw:text-[14px] tw:font-bold tw:text-foreground">
        <span style={{ color: '#0b7d80' }}>UBIQ</span> <span style={{ color: '#f7941d' }}>360</span>
      </span>
      {canSearchJobs && (
        <IconButton icon={Search} label="Search jobs" className="tw:ml-auto" onClick={() => setJobSearchOpen(true)} />
      )}
    </header>
  )
}
