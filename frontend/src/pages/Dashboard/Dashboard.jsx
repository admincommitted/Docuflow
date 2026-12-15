import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Button, Hint, Skeleton, Tabs, TabsList, TabsTrigger } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { CARD_TONES } from './cardTones'
import { fetchDashboardCounts } from './dashboardApi'
import { CARD_GROUPS } from './dashboardCards'

// each card keeps its own colour, counted across all groups
const TONE_START = CARD_GROUPS.map((_, index) =>
  CARD_GROUPS.slice(0, index).reduce((sum, group) => sum + group.cards.length, 0),
)

// recharts loads only with the Analytics tab
const Analytics = lazy(() => import('./Analytics'))

const numberFormat = new Intl.NumberFormat('en-IN')
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
})

// the last numbers, kept while the app is open: coming back to the dashboard shows them at once
let lastResult = null

const greeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

// soft dots, so the cards are not plain
const PATTERN =
  'tw:bg-linear-to-br tw:before:pointer-events-none tw:before:absolute tw:before:inset-0 tw:before:bg-[radial-gradient(currentColor_1px,transparent_1px)] tw:before:[background-size:12px_12px] tw:before:opacity-[0.06] tw:before:content-[""]'

function CountCard({ card, count, loading, pages, tone }) {
  const { icon: Icon, hint } = card
  const links = (card.links || []).filter((link) => pages.includes(link.page))
  const mainLink = links.length === 1 ? links[0] : null
  const tip = count?.label ? `${count.label} · ${hint}` : hint

  const body = (
    <>
      <div className="tw:relative tw:flex tw:items-start tw:justify-between tw:gap-2">
        {count?.label ? (
          <span className={cn('tw:truncate tw:text-[11px] tw:font-semibold tw:uppercase', tone.label)}>
            {count.label}
          </span>
        ) : (
          <Skeleton className="tw:h-3 tw:w-24" />
        )}
        <span
          className={cn('tw:flex tw:size-6 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-md', tone.icon)}
        >
          <Icon className="tw:size-3.5" />
        </span>
      </div>
      <div className="tw:relative tw:font-mono tw:text-[22px] tw:leading-none tw:font-bold tw:text-foreground tw:tabular-nums">
        {loading ? <Skeleton className="tw:h-[22px] tw:w-16" /> : numberFormat.format(count?.value ?? 0)}
      </div>
      <div className="tw:relative tw:flex tw:min-w-0 tw:items-center tw:gap-3 tw:text-[11px] tw:font-medium">
        {mainLink && (
          <span className={cn('tw:inline-flex tw:items-center tw:gap-1', tone.label)}>
            <ArrowUpRight className="tw:size-3" /> Open list
          </span>
        )}
        {links.length > 1 &&
          links.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className={cn('tw:inline-flex tw:items-center tw:gap-1 tw:hover:underline', tone.label)}
            >
              <ArrowUpRight className="tw:size-3" /> {link.label}
            </Link>
          ))}
        {!links.length && <span className="tw:truncate tw:text-muted-foreground">{hint}</span>}
      </div>
    </>
  )

  const cardClass = cn(
    'tw:relative tw:flex tw:flex-col tw:gap-1.5 tw:overflow-hidden tw:rounded-lg tw:border tw:px-3 tw:py-2.5 tw:transition-colors',
    PATTERN,
    tone.card,
    mainLink && 'tw:cursor-pointer tw:hover:brightness-[0.98]',
  )

  return (
    <Hint text={tip}>
      {mainLink ? (
        <Link to={mainLink.to} className={cardClass}>
          {body}
        </Link>
      ) : (
        <div className={cardClass}>{body}</div>
      )}
    </Hint>
  )
}

function Overview() {
  const pages = useAuthStore((state) => state.pages)
  const userName = useAuthStore((state) => state.user?.name || '')
  const [result, setResult] = useState(lastResult)
  const [loading, setLoading] = useState(!lastResult)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    try {
      const fresh = await fetchDashboardCounts({ refresh })
      lastResult = fresh
      setResult(fresh)
      if (refresh)
        notify.success('Dashboard refreshed', { description: `${fresh.counts.length} counters read just now` })
    } catch (error) {
      notify.error('Dashboard numbers not loaded', { description: errorMessage(error) })
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const countByKey = useMemo(
    () => Object.fromEntries((result?.counts || []).map((count) => [count.key, count])),
    [result],
  )
  const filedToday = (countByKey.count1lbl?.value ?? 0) + (countByKey.count3lbl?.value ?? 0)
  const firstName = userName.split(/\s+/)[0]

  return (
    <div className="tw:flex tw:w-full tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2">
        <div className="tw:flex tw:flex-col tw:gap-0.5">
          <h2 className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-1.5 tw:gap-y-1 tw:text-[18px] tw:font-semibold tw:text-foreground">
            <span>
              {greeting()}
              {firstName && `, ${firstName.charAt(0)}${firstName.slice(1).toLowerCase()}`}
            </span>
            {loading ? (
              <Skeleton className="tw:h-6 tw:w-20" />
            ) : (
              <span className="tw:rounded tw:bg-primary tw:px-1.5 tw:font-mono tw:text-[15px] tw:text-white">
                {numberFormat.format(filedToday)} filed
              </span>
            )}
            <span>today</span>
          </h2>
          <p className="tw:text-[13px] tw:text-muted-foreground">
            {dateFormat.format(new Date())} · Bills of entry and shipping bills, all branches
          </p>
        </div>
        <Hint text={result?.loadedAt ? `Numbers read at ${timeFormat.format(new Date(result.loadedAt))}` : null}>
          <Button
            variant="outline"
            onClick={() => {
              clearApiCache()
              load(true)
            }}
            disabled={loading || refreshing}
          >
            <RefreshCw className={refreshing ? 'tw:animate-spin' : ''} /> Refresh
          </Button>
        </Hint>
      </div>

      {CARD_GROUPS.map((group, groupIndex) => (
        <section key={group.title} className="tw:flex tw:flex-col tw:gap-1.5">
          <h3 className="tw:text-[11px] tw:font-semibold tw:text-muted-foreground tw:uppercase">{group.title}</h3>
          <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-3 tw:lg:grid-cols-4 tw:xl:grid-cols-5">
            {group.cards.map((card, cardIndex) => (
              <CountCard
                key={card.key}
                card={card}
                count={countByKey[card.key]}
                loading={loading}
                pages={pages}
                tone={CARD_TONES[(TONE_START[groupIndex] + cardIndex) % CARD_TONES.length]}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

// Analytics opens first for those who have it; ?tab=overview keeps the cards (the choice lives only in the address)
export default function Dashboard() {
  const canAnalytics = useAuthStore((state) => state.pages.includes(PAGES.dashboardAnalytics))
  const [params, setParams] = useSearchParams()
  if (!canAnalytics) return <Overview />
  const tab = params.get('tab') === 'overview' ? 'overview' : 'analytics'
  return (
    <div className="tw:flex tw:w-full tw:flex-col tw:gap-2">
      <Tabs
        value={tab}
        onValueChange={(value) => setParams(value === 'overview' ? { tab: 'overview' } : {}, { replace: true })}
      >
        <TabsList>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="overview">Overview</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === 'analytics' ? (
        <Suspense fallback={<Skeleton className="tw:h-40" />}>
          <Analytics />
        </Suspense>
      ) : (
        <Overview />
      )}
    </div>
  )
}
