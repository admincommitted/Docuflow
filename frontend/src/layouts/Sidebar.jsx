import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useMatch } from 'react-router-dom'
import { ChevronRight, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import BrandMark from '@/components/common/BrandMark'
import { JobSearchButton } from '@/components/common/GlobalSearch'
import { Hint, IconButton, Popover, PopoverContent, PopoverTrigger } from '@/components/ui'
import { cn } from '@/lib/utils'
import { PAGES, PAGE_LIST, canOpenPage } from '@/routes/pages'
import { useAppearanceStore, useAuthStore } from '@/store'
import { useUiStore } from '@/store/uiStore'
import { ThemeToggle, UserMenu } from './TopBar'

const COMPANY = 'Committed Cargo Care'

const linkClass = (isActive, collapsed) =>
  cn(
    'tw:flex tw:h-8 tw:items-center tw:gap-2.5 tw:rounded-md tw:px-2.5 tw:text-[13px] tw:font-medium tw:text-(--sidebar-text) tw:transition-colors tw:hover:bg-muted',
    isActive && 'tw:bg-primary tw:font-semibold tw:text-white tw:hover:bg-primary',
    collapsed && 'tw:lg:size-8 tw:lg:justify-center tw:lg:px-0',
  )

// className is a plain string (not NavLink's function form) because the tooltip trigger merges it with its own
function MenuLink({ path, label, icon: Icon, collapsed, onNavigate, small }) {
  const isActive = Boolean(useMatch({ path, end: false }))
  return (
    <Hint text={collapsed ? label : null} side="right">
      <Link
        to={path}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
        className={cn(linkClass(isActive, collapsed), small && 'tw:h-7 tw:text-[12.5px]')}
      >
        <Icon className={cn('tw:shrink-0', small ? 'tw:size-3.5' : 'tw:size-4')} />
        <span className={cn('tw:truncate', collapsed && 'tw:lg:hidden')}>{label}</span>
      </Link>
    </Hint>
  )
}

const FLYOUT_CLOSE_DELAY_MS = 150 // time to move the mouse from the icon into the flyout

// folded sidebar: hovering (or clicking) the group icon shows its sub pages in a flyout to the right
function GroupFlyout({ label, icon: Icon, children, inside, onNavigate }) {
  const [open, setOpen] = useState(false)
  const closeTimer = useRef(null)
  const show = () => {
    clearTimeout(closeTimer.current)
    setOpen(true)
  }
  const hideSoon = () => {
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => setOpen(false), FLYOUT_CLOSE_DELAY_MS)
  }
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onMouseEnter={show}
          onMouseLeave={hideSoon}
          className={cn(linkClass(inside, true), 'tw:cursor-pointer tw:border-0', !inside && 'tw:bg-transparent')}
        >
          <Icon className="tw:size-4 tw:shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={6}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="tw:flex tw:w-52 tw:flex-col tw:gap-0.5 tw:p-1.5"
      >
        <div className="tw:px-2.5 tw:pb-1 tw:text-[11px] tw:font-semibold tw:tracking-wide tw:text-muted-foreground tw:uppercase">
          {label}
        </div>
        {children.map((child) => (
          <MenuLink
            key={child.path}
            {...child}
            collapsed={false}
            onNavigate={() => {
              setOpen(false)
              onNavigate()
            }}
            small
          />
        ))}
      </PopoverContent>
    </Popover>
  )
}

// a menu item with sub pages (Masters): opens / closes like the old sidebar; it is open while one of its pages is on
// screen. With the sidebar folded to icons its sub pages show in a flyout on hover.
function MenuGroup({ label, icon: Icon, children, collapsed, onNavigate }) {
  const { pathname } = useLocation()
  const inside = children.some((child) => pathname.startsWith(child.path))
  const [open, setOpen] = useState(inside)
  const expanded = open || inside

  if (collapsed) {
    return (
      <>
        <div className="tw:hidden tw:lg:block">
          <GroupFlyout label={label} icon={Icon} inside={inside} onNavigate={onNavigate}>
            {children}
          </GroupFlyout>
        </div>
        <div className="tw:lg:hidden">
          <MenuGroup label={label} icon={Icon} collapsed={false} onNavigate={onNavigate}>
            {children}
          </MenuGroup>
        </div>
      </>
    )
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpen(!expanded)}
        className={cn(
          linkClass(false, false),
          'tw:w-full tw:cursor-pointer tw:border-0 tw:bg-transparent',
          inside && 'tw:text-primary',
        )}
      >
        <Icon className="tw:size-4 tw:shrink-0" />
        <span className="tw:flex-1 tw:truncate tw:text-left">{label}</span>
        <ChevronRight
          className={cn('tw:size-3.5 tw:shrink-0 tw:transition-transform tw:duration-200', expanded && 'tw:rotate-90')}
        />
      </button>
      {expanded && (
        <div className="tw:mt-0.5 tw:mb-1 tw:ml-4 tw:flex tw:flex-col tw:gap-0.5 tw:border-l tw:border-(--sidebar-border) tw:pl-1.5">
          {children.map((child) => (
            <MenuLink key={child.path} {...child} collapsed={false} onNavigate={onNavigate} small />
          ))}
        </div>
      )}
    </div>
  )
}

export default function Sidebar() {
  const collapsed = useAppearanceStore((state) => state.sidebarCollapsed)
  const setAppearance = useAppearanceStore((state) => state.setAppearance)
  const pages = useAuthStore((state) => state.pages)
  const canSearchJobs = pages.includes(PAGES.importOperation) || pages.includes(PAGES.exportOperation)
  const mobileMenuOpen = useUiStore((state) => state.mobileMenuOpen)
  const setMobileMenuOpen = useUiStore((state) => state.setMobileMenuOpen)
  const closeMobileMenu = () => setMobileMenuOpen(false)
  // a sub-menu entry shows when the user may open one of its pages (a master or its report)
  const menu = PAGE_LIST.filter((page) => canOpenPage(page, pages))
    .map((page) =>
      page.children
        ? { ...page, children: page.children.filter((child) => child.pages.some((key) => pages.includes(key))) }
        : page,
    )
    .filter((page) => !page.children || page.children.length) // e.g. Masters for a user who only had Quotation

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="tw:fixed tw:inset-0 tw:z-30 tw:bg-black/40 tw:lg:hidden"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          'tw:fixed tw:inset-y-0 tw:left-0 tw:z-40 tw:flex tw:w-52 tw:flex-col tw:border-r tw:border-(--sidebar-border) tw:bg-(--sidebar-bg) tw:transition-[transform,width] tw:duration-200 tw:lg:static tw:lg:translate-x-0',
          mobileMenuOpen ? 'tw:translate-x-0' : 'tw:-translate-x-full',
          collapsed && 'tw:lg:w-12',
        )}
      >
        <div
          className={cn(
            'tw:flex tw:h-11 tw:shrink-0 tw:items-center tw:gap-2 tw:border-b tw:border-(--sidebar-border) tw:px-2.5',
            collapsed && 'tw:lg:justify-center tw:lg:px-0',
          )}
        >
          {collapsed ? (
            // collapsed: the logo is the open button - on hover it turns into the open icon
            <Hint text="Expand menu" side="right">
              <button
                type="button"
                aria-label="Expand menu"
                onClick={() => setAppearance({ sidebarCollapsed: false })}
                className="tw:group tw:hidden tw:cursor-pointer tw:rounded-md tw:border-0 tw:bg-transparent tw:p-0 tw:lg:block"
              >
                <BrandMark className="tw:size-7 tw:group-hover:hidden" iconClassName="tw:size-3.5" />
                <BrandMark
                  icon={PanelLeftOpen}
                  className="tw:hidden tw:size-7 tw:group-hover:flex"
                  iconClassName="tw:size-3.5"
                />
              </button>
            </Hint>
          ) : null}
          <BrandMark className={cn('tw:size-7', collapsed && 'tw:lg:hidden')} iconClassName="tw:size-3.5" />
          <div className={cn('tw:flex tw:min-w-0 tw:flex-1 tw:flex-col', collapsed && 'tw:lg:hidden')}>
            <span className="tw:text-[14px] tw:leading-tight tw:font-bold tw:text-foreground">
              <span style={{ color: '#0b7d80' }}>UBIQ</span> <span style={{ color: '#f7941d' }}>360</span>
            </span>
            <span className="tw:truncate tw:text-[10px] tw:leading-tight tw:text-muted-foreground">{COMPANY}</span>
          </div>
          <IconButton
            icon={PanelLeftClose}
            label="Collapse menu"
            size="icon-sm"
            className={cn('tw:hidden tw:text-muted-foreground tw:lg:inline-flex', collapsed && 'tw:lg:hidden')}
            onClick={() => setAppearance({ sidebarCollapsed: true })}
          />
          <IconButton
            icon={X}
            label="Close menu"
            size="icon-sm"
            className="tw:text-muted-foreground tw:lg:hidden"
            onClick={closeMobileMenu}
          />
        </div>

        {canSearchJobs && (
          <div className={cn('tw:shrink-0 tw:p-1.5 tw:pb-0', collapsed && 'tw:lg:flex tw:lg:justify-center')}>
            <JobSearchButton collapsed={collapsed} />
          </div>
        )}

        <nav
          className={cn('tw:flex tw:flex-1 tw:flex-col tw:overflow-y-auto tw:p-1.5', collapsed && 'tw:lg:items-center')}
        >
          {menu.map(({ key, children, ...page }) => (
            <div
              key={key}
              className={cn(
                'tw:border-b tw:border-(--sidebar-border)/70 tw:py-0.5',
                collapsed && 'tw:lg:flex tw:lg:w-full tw:lg:justify-center',
              )}
            >
              {children ? (
                <MenuGroup {...page} collapsed={collapsed} onNavigate={closeMobileMenu}>
                  {children}
                </MenuGroup>
              ) : (
                <MenuLink {...page} collapsed={collapsed} onNavigate={closeMobileMenu} />
              )}
            </div>
          ))}
        </nav>

        {/* account and theme (there is no top bar on a computer) */}
        <div
          className={cn(
            'tw:flex tw:shrink-0 tw:items-center tw:gap-1 tw:border-t tw:border-(--sidebar-border) tw:p-1.5',
            collapsed && 'tw:lg:flex-col-reverse tw:lg:gap-1.5',
          )}
        >
          <UserMenu collapsed={collapsed} />
          <ThemeToggle />
        </div>
      </aside>
    </>
  )
}
