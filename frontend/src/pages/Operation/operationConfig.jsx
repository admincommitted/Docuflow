import {
  Boxes,
  CalendarRange,
  CircleArrowLeft,
  CircleArrowRight,
  Eye,
  EyeOff,
  FileCheck2,
  FileInput,
  FileText,
  ListChecks,
  Search,
  Ticket,
} from 'lucide-react'

export const SHIPMENT_TYPE_OPTIONS = [
  { value: 'both', label: 'Air + Sea' },
  { value: 'Air', label: 'Air' },
  { value: 'Sea', label: 'Sea' },
]

export const BOE_TYPE_OPTIONS = [
  { value: 'H', label: 'Home Consumption' },
  { value: 'W', label: 'Warehouse' },
  { value: 'X', label: 'Ex-Bond' },
]

export const PARAM_FIELD_OPTIONS = [
  { value: 'besb', label: 'BE / SB No' },
  { value: 'job', label: 'Job No' },
  { value: 'master', label: 'MAWB / MBL No' },
  { value: 'house', label: 'HAWB / HBL No' },
  { value: 'docket', label: 'Docket No' },
  { value: 'impExp', label: 'Importer / Exporter' },
  { value: 'agent', label: 'Agent' },
]

/** The documents a row can have (backend ROW_DOCUMENTS keys). */
export const DOCUMENT_KINDS = [
  { kind: 'custom-copy', label: 'Customs copy', icon: FileText },
  { kind: 'first-copy', label: 'First copy', icon: FileInput },
  { kind: 'final-copy', label: 'Final copy', icon: FileCheck2 },
  { kind: 'gatepass', label: 'Gatepass', icon: Ticket },
]

// listTitle = the old "Job Register - ..." heading of the list
const MODES = {
  today: {
    value: 'today',
    label: 'Today',
    icon: ListChecks,
    hint: 'Everything filed today',
    listTitle: 'Job Register - Today',
  },
  date: {
    value: 'date',
    label: 'Date range',
    icon: CalendarRange,
    hint: 'Filed between two dates',
    listTitle: 'Job Register - By date',
  },
  gatepass: {
    value: 'gatepass',
    label: 'Gatepass',
    icon: Ticket,
    hint: 'Gatepass issued, not handed over yet, by gatepass date',
    listTitle: 'Gatepass issued, not handed over yet, by gatepass date',
  },
  param: {
    value: 'param',
    label: 'Search',
    icon: Search,
    hint: 'Find by job, BE / SB, MAWB, HAWB, docket, party or agent',
    listTitle: 'Job Register - Search',
  },
  pending: {
    value: 'pending',
    label: 'Release pending',
    icon: Eye,
    hint: 'Still in customs: no gatepass yet (last 6 months)',
    listTitle: 'Release pending: no gatepass yet, last 6 months',
  },
  released: {
    value: 'released',
    label: 'Released',
    icon: EyeOff,
    hint: 'Handed over (DSR status Out) or DSR closed, by BE date',
    listTitle: 'Released: handed over, by BE date',
  },
  // the old Console (break bulk) pages; shown only with the import-console page
  console: {
    value: 'console',
    label: 'Console',
    icon: Boxes,
    hint: 'Break bulk consoles: register, expenses, documents and report',
    listTitle: 'Console Break Bulk (T.P)',
  },
}

/**
 * Where the job is now, by the same rule as the Release pending / Gatepass / Released lists. Not only the DSR's own
 * text: nobody updates it on exports, so it still says "Document Filled In Custom" after the gatepass. Not isClosed
 * either: that is the expense filling (the green rows), not the shipment.
 */
export function stageOf(row) {
  if (row.planningStatus === 'Out')
    return { label: /delivered/i.test(row.status || '') ? 'Delivered' : 'Handed over', tone: 'success' }
  if (row.dsrClosed) return { label: 'DSR closed', tone: 'success' }
  if (row.gatepassDate || row.documents?.includes('gatepass')) return { label: 'Gatepass issued', tone: 'info' }
  // still in customs: the DSR's text says more (query raised, duty awaited...) unless it is only the first step
  // without its details: "IGM Generated - No: 32... - Time: ...", "Flight awaited (Up. By ...)"
  const step = row.status?.replace(/\s*(-\s*(No|Time):|\(Up\. By).*$/is, '')
  if (step && !/^document filled in custom/i.test(step)) return { label: step, tone: 'warning' }
  if (row.leoDate) return { label: 'LEO given', tone: 'neutral' }
  return { label: 'In customs', tone: 'warning' }
}

/** What differs between the two pages. */
export const OPERATION_TYPES = {
  import: {
    recordType: 'import',
    title: 'BOE Master',
    subtitle: 'Import',
    icon: CircleArrowLeft,
    numberLabel: 'BE No',
    docLabel: 'BOE',
    fileName: 'import-operation',
    modes: [MODES.today, MODES.date, MODES.gatepass, MODES.param, MODES.pending, MODES.released, MODES.console],
    hasBoeType: true,
    // the old page's header buttons
    counters: [
      { key: 'count1lbl', label: 'Bill Of Entry', to: '/import-operation?view=today' },
      { key: 'count2lbl', label: 'Yestd. BOE', to: '/import-operation?view=yesterday' },
      { key: 'count6lbl', label: "Today's Gatepass", to: '/import-operation?view=gatepass' },
    ],
    // same order as the old BOE Master grid
    columns: [
      { key: 'jobId', header: 'Job Id' },
      { key: 'portCode', header: 'Port Code' },
      { key: 'partyName', header: 'Importer Name' },
      { key: 'packages', header: 'PKG', align: 'right' },
      { key: 'weight', header: 'WT', align: 'right' },
      { key: 'beNo', header: 'BE No.' },
      { key: 'beDate', header: 'BE Dt' },
      {
        key: 'gatepassDate',
        header: 'Gatepass Dt',
        cell: (row) => row.gatepassDate || <span className="tw:text-muted-foreground">N/A Now</span>,
      },
      { key: 'invoiceValue', header: 'Inv Value', align: 'right' },
      { key: 'assessableValue', header: 'Ass Value', align: 'right' },
      { key: 'description', header: 'Description' },
      { key: 'mawbNo', header: 'MAWB No' },
      { key: 'hawbNo', header: 'HAWB No' },
      { key: 'igmNo', header: 'IGM No' },
      { key: 'igmDate', header: 'IGM Date' },
      { key: 'dutyValue', header: 'Duty Value', align: 'right' },
      { key: 'clientName', header: 'Party Name' },
      { key: 'docketNo', header: 'Docket No' },
      {
        key: 'currentLocation',
        header: 'Current Location',
        cell: (row) => <span className="tw:text-red-600 tw:dark:text-red-400">{row.currentLocation}</span>,
      },
      { key: 'dsrUser', header: 'DSR User' },
    ],
  },
  export: {
    recordType: 'export',
    title: 'SB Master',
    subtitle: 'Export',
    icon: CircleArrowRight,
    numberLabel: 'SB No',
    docLabel: 'SB',
    counters: [
      { key: 'count3lbl', label: 'Shipping Bill', to: '/export-operation?view=today' },
      { key: 'count4lbl', label: 'Yestd. SB', to: '/export-operation?view=yesterday' },
      { key: 'count5lbl', label: 'Today LEO', to: '/export-operation?view=today' },
    ],
    fileName: 'export-operation',
    // no Released tab: nobody marks an export "Out", its last step is the gatepass
    modes: [MODES.today, MODES.date, MODES.gatepass, MODES.param, MODES.pending],
    hasBoeType: false,
    columns: [
      { key: 'jobId', header: 'Job No' },
      { key: 'beNo', header: 'SB No' },
      { key: 'beDate', header: 'SB Date' },
      { key: 'leoDate', header: 'LEO Date' },
      { key: 'partyName', header: 'Exporter' },
      { key: 'portCode', header: 'Port' },
      { key: 'destination', header: 'Destination' },
      { key: 'mawbNo', header: 'MAWB / MBL' },
      { key: 'hawbNo', header: 'HAWB / HBL' },
      { key: 'packages', header: 'Pkg', align: 'right' },
      { key: 'weight', header: 'Weight', align: 'right' },
      { key: 'fobValue', header: 'FOB Value', align: 'right' },
      { key: 'scheme', header: 'Scheme' },
      { key: 'docketNo', header: 'Docket' },
      { key: 'currentLocation', header: 'Location' },
    ],
  },
}

/** Text the quick filter looks in. */
export const QUICK_FILTER_FIELDS = [
  'jobId',
  'beNo',
  'partyName',
  'clientName',
  'mawbNo',
  'hawbNo',
  'docketNo',
  'igmNo',
  'containerNo',
  'invoiceNo',
]
