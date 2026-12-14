import {
  BadgeCheck,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  FileClock,
  FileText,
  FolderOpen,
  PackageCheck,
  PackageOpen,
  Receipt,
  Ship,
  Ticket,
  Truck,
  Wallet,
  Warehouse,
} from 'lucide-react'
import { PAGES } from '@/routes/pages'

const importLink = (view) => ({ page: PAGES.importOperation, to: `/import-operation?view=${view}` })
const exportLink = (view) => ({ page: PAGES.exportOperation, to: `/export-operation?view=${view}` })

/**
 * The counters of the old dashboard (keys from countDashboard), in groups. `links` open the migrated lists; the
 * other counters belong to pages that are not migrated yet, so they only show the number.
 */
export const CARD_GROUPS = [
  {
    title: 'Import',
    cards: [
      { key: 'count1lbl', icon: FileText, hint: 'Bills of entry filed today', links: [importLink('today')] },
      {
        key: 'count2lbl',
        icon: CalendarDays,
        hint: 'Bills of entry filed yesterday',
        links: [importLink('yesterday')],
      },
      { key: 'count6lbl', icon: Ticket, hint: 'Import gatepasses issued today', links: [importLink('gatepass')] },
      { key: 'count18lbl', icon: PackageOpen, hint: 'Import shipments waiting to be released' },
    ],
  },
  {
    title: 'Export',
    cards: [
      { key: 'count3lbl', icon: Ship, hint: 'Shipping bills filed today', links: [exportLink('today')] },
      {
        key: 'count4lbl',
        icon: CalendarDays,
        hint: 'Shipping bills filed yesterday',
        links: [exportLink('yesterday')],
      },
      { key: 'count5lbl', icon: BadgeCheck, hint: 'Let export orders given today', links: [exportLink('today')] },
      { key: 'count19lbl', icon: PackageCheck, hint: 'Export shipments waiting to be handed over' },
      { key: 'count15lbl', icon: ClipboardList, hint: 'Export console transport entries pending today' },
    ],
  },
  {
    title: 'Pending today',
    cards: [
      { key: 'count9lbl', icon: Receipt, hint: 'Bills still to be made today' },
      { key: 'count10lbl', icon: Truck, hint: 'Dispatches still pending today' },
      { key: 'count11lbl', icon: FileClock, hint: 'Bills waiting for approval' },
      { key: 'count12lbl', icon: Wallet, hint: 'Expenses waiting for approval' },
      { key: 'count14lbl', icon: FileCheck2, hint: 'Account entries pending today' },
    ],
  },
  {
    title: 'Activity',
    cards: [
      {
        key: 'count8lbl',
        icon: CalendarClock,
        hint: 'Expenses booked today',
        links: [
          { ...importLink('today'), label: 'Import' },
          { ...exportLink('today'), label: 'Export' },
        ],
      },
      { key: 'count7lbl', icon: Truck, hint: 'Shipments dispatched today' },
      { key: 'count13lbl', icon: FolderOpen, hint: 'DSR forms still open (all dates)' },
      { key: 'count16lbl', icon: Warehouse, hint: 'Warehouse inward entries today' },
      { key: 'count17lbl', icon: Warehouse, hint: 'Warehouse outward entries today' },
    ],
  },
]
