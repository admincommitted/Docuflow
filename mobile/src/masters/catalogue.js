import { Boxes, Building2, FileBadge, Handshake, ListChecks, Mail, Network, Receipt, UsersRound } from 'lucide-react-native'
import { dmy, todayIso } from '../lib/dates'

/**
 * Every master of the web Masters menu, described once: the phone's list (cards, search, filters, Excel) and the
 * add / edit form are drawn from this. Same API calls, same fields and rules as the web pages.
 *
 * field types: text, password, number, select, segment, switch, date, roles, file
 */

export const DESIGNATIONS = [
  'DIRECTOR',
  'ADMIN',
  'HR',
  'IMPORT',
  'EXPORT',
  'ACCOUNT',
  'BILLING',
  'WAREHOUSE',
  'COURIER',
  'COURIER DISPATCH',
  'OPERATION',
]
const AGENT_TYPES = ['Direct', 'Agent', 'Shipper', 'Consignee']
const RECORD_TYPES = ['Import', 'Export']
// the 4th letter of a PAN says what the business is (the old page filled Constitution from it)
const CONSTITUTION_BY_PAN = { P: 'PROPRIETORSHIP', C: 'COMPANY', F: 'FIRM' }
const EMAIL = /^[\w.+-]+@([\w-]+\.)+[a-zA-Z]{2,}$/
const EXPIRING_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const list = (values) => values.map((value) => ({ value, label: value }))
// the date only (the list cards have no room for the time)
const day = (value) => (value ? dmy(String(value).slice(0, 10)) : null)
const text = (value) => (value == null ? '' : String(value))
const blank = (value) => !text(value).trim()
const yesNo = (value) => (value ? 'Yes' : 'No')
const audit = [
  ['Created by', (row) => row.createdBy],
  ['Created', (row) => dmy(row.created)],
  ['Updated by', (row) => row.updatedBy],
  ['Updated', (row) => dmy(row.updated)],
]
const activeColumn = ['Status', (row) => (row.active ? 'Active' : 'Inactive')]
const activeBadge = (row) => (row.active ? null : { label: 'Inactive', tone: 'grey' })
const ACTIVE_FILTER = {
  key: 'active',
  title: 'Status',
  initial: 'all',
  options: [
    { value: 'all', label: 'All' },
    { value: 'on', label: 'Active' },
    { value: 'off', label: 'Inactive' },
  ],
  test: (row, value) => value === 'all' || (value === 'on' ? row.active : !row.active),
}
/** a filter whose options come from the rows themselves (branch, type …) */
const valueFilter = (key, title, valueOf) => ({
  key,
  title,
  initial: '',
  options: (rows) => [
    { value: '', label: 'All' },
    ...[...new Set(rows.map(valueOf).filter(Boolean))].sort().map((value) => ({ value, label: value })),
  ],
  test: (row, value) => !value || valueOf(row) === value,
})

/** company document: days left to the expiry and Valid / Expiring / Expired */
const daysLeftOf = (expiryDate) =>
  expiryDate ? Math.round((new Date(expiryDate) - new Date(todayIso())) / DAY_MS) : null
const docStatusOf = (row) => {
  const days = daysLeftOf(row.expiryDate)
  return days == null ? 'none' : days < 0 ? 'expired' : days <= EXPIRING_DAYS ? 'expiring' : 'valid'
}
const DOC_STATUS = {
  valid: { label: 'Valid', tone: 'green' },
  expiring: { label: 'Expiring', tone: 'amber' },
  expired: { label: 'Expired', tone: 'red' },
  none: { label: 'No expiry', tone: 'grey' },
}

export const MASTERS = [
  {
    key: 'branch',
    title: 'Branch',
    plural: 'branches',
    icon: Building2,
    note: 'Branches used by departments and users',
    url: '/masters/branches',
    editPage: 'master-branch',
    pages: ['master-branch', 'master-branch-report'],
    activeToggle: true,
    search: ['name', 'code'],
    filters: [ACTIVE_FILTER],
    card: (row) => ({
      title: row.name,
      subtitle: row.code ? `Code ${row.code}` : null,
      badges: [activeBadge(row)],
      facts: [
        ['Updated by', row.updatedBy || row.createdBy],
        ['On', day(row.updated || row.created)],
      ],
    }),
    csv: [['Branch name', (row) => row.name], ['Code', (row) => row.code], ...audit, activeColumn],
    empty: { name: '', code: '' },
    fields: [
      { name: 'name', label: 'Branch name *', upper: true, max: 100 },
      { name: 'code', label: 'Branch code', upper: true, max: 50 },
    ],
    check: (form) => (blank(form.name) ? 'Type the branch name' : null),
    twins: [{ field: 'name', label: 'branch name' }, { field: 'code', label: 'branch code' }],
  },
  {
    key: 'department',
    title: 'Department',
    plural: 'departments',
    icon: Network,
    note: 'Departments of each branch',
    url: '/masters/departments',
    editPage: 'master-department',
    pages: ['master-department', 'master-department-report'],
    activeToggle: true,
    needs: ['branches'],
    search: ['name', 'branchName'],
    filters: [valueFilter('branch', 'Branch', (row) => row.branchName), ACTIVE_FILTER],
    card: (row) => ({
      title: row.name,
      subtitle: row.branchName,
      badges: [activeBadge(row)],
      facts: [
        ['Updated by', row.updatedBy || row.createdBy],
        ['On', day(row.updated || row.created)],
      ],
    }),
    csv: [['Department', (row) => row.name], ['Branch', (row) => row.branchName], ...audit, activeColumn],
    empty: { name: '', branchName: '' },
    fields: [
      { name: 'name', label: 'Department name *', upper: true, max: 100 },
      {
        name: 'branchName',
        label: 'Branch *',
        type: 'select',
        options: (options, form) => {
          const names = (options.branches || []).filter((row) => row.active).map((row) => row.name)
          if (form.branchName && !names.includes(form.branchName)) names.push(form.branchName)
          return list(names)
        },
      },
    ],
    check: (form) => (blank(form.name) ? 'Type the department name' : !form.branchName ? 'Pick the branch' : null),
    twins: [{ field: 'name', label: 'department', sameAs: (row, form) => row.branchName === form.branchName }],
  },
  {
    key: 'agents',
    title: 'Agents',
    one: 'Agent',
    plural: 'agents',
    icon: Handshake,
    note: 'Agents, shippers and consignees, their addresses and KYC',
    url: '/masters/agents',
    editPage: 'master-agent',
    pages: ['master-agent', 'master-agent-report'],
    activeToggle: true,
    needs: ['agents'],
    search: ['name', 'legalName', 'gstNo', 'pan', 'mobile', 'email', 'portalId', 'parentName'],
    filters: [
      {
        key: 'type',
        title: 'Agent type',
        initial: '',
        options: () => [{ value: '', label: 'All' }, ...list(AGENT_TYPES)],
        test: (row, value) => !value || row.type === value,
      },
      {
        key: 'kyc',
        title: 'KYC',
        initial: 'all',
        options: () => [
          { value: 'all', label: 'All' },
          { value: 'yes', label: 'Uploaded' },
          { value: 'no', label: 'Not uploaded' },
        ],
        test: (row, value) => value === 'all' || (value === 'yes' ? row.kycCount > 0 : !row.kycCount),
      },
      ACTIVE_FILTER,
    ],
    card: (row) => ({
      title: row.name,
      subtitle: row.parentName && row.parentName !== 'Not Selected' ? `Under ${row.parentName}` : row.legalName !== row.name ? row.legalName : null,
      badges: [
        { label: row.type, tone: 'primary' },
        row.kycCount ? { label: `KYC ${row.kycCount}`, tone: 'green' } : { label: 'No KYC', tone: 'amber' },
        activeBadge(row),
      ],
      facts: [
        ['Mobile', row.mobile],
        ['GST', row.gstNo],
        ['PAN', row.pan],
        ['Addresses', row.addressCount || null],
        ['Portal ID', row.portalId],
      ],
    }),
    csv: [
      ['Trade name', (row) => row.name],
      ['Type', (row) => row.type],
      ['Parent', (row) => row.parentName],
      ['Legal name', (row) => row.legalName],
      ['Mobile', (row) => row.mobile],
      ['E-mail', (row) => row.email],
      ['PAN', (row) => row.pan],
      ['GST No', (row) => row.gstNo],
      ['Constitution', (row) => row.constitution],
      ['HSN No', (row) => row.hsnNo],
      ['Nature of business', (row) => row.natureOfBusiness],
      ['Marketing person', (row) => row.marketPerson],
      ['Portal ID', (row) => row.portalId],
      ['Addresses', (row) => row.addressCount],
      ['KYC', (row) => (row.kycCount ? 'Yes' : 'No')],
      ...audit,
      activeColumn,
    ],
    empty: {
      name: '',
      type: '',
      parentName: '',
      mobile: '',
      email: '',
      pan: '',
      constitution: '',
      legalName: '',
      hsnNo: '0',
      natureOfBusiness: '',
      gstNo: '',
      marketPerson: '',
      aliases: '',
    },
    fromRow: (row) => ({ aliases: (row.aliases || []).join(', ') }),
    fields: [
      { name: 'name', label: 'Trade name *', upper: true, max: 200 },
      { name: 'type', label: 'Agent type *', type: 'segment', options: () => list(AGENT_TYPES) },
      {
        name: 'parentName',
        label: 'Agent name (parent)',
        type: 'select',
        clearable: true,
        options: (options, form, editingId) =>
          list((options.agents || []).filter((row) => row.active && row.id !== editingId).map((row) => row.name)),
      },
      { name: 'mobile', label: 'Mobile', digits: 10 },
      { name: 'email', label: 'E-mail', keyboard: 'email-address', max: 200 },
      {
        name: 'pan',
        label: 'PAN',
        upper: true,
        max: 10,
        then: (form, pan) => (CONSTITUTION_BY_PAN[pan[3]] ? { constitution: CONSTITUTION_BY_PAN[pan[3]] } : {}),
      },
      { name: 'constitution', label: 'Constitution of business', upper: true, max: 100 },
      { name: 'legalName', label: 'Legal name of business', upper: true, max: 100 },
      { name: 'gstNo', label: 'GST No', upper: true, max: 100 },
      { name: 'hsnNo', label: 'HSN No', digits: 100 },
      { name: 'natureOfBusiness', label: 'Nature of business', upper: true, max: 100 },
      { name: 'marketPerson', label: 'Marketing person', upper: true, max: 200 },
      { name: 'aliases', label: 'Aliases (other names, comma between)', upper: true, max: 2000 },
    ],
    toBody: (form) => ({
      ...form,
      aliases: [...new Set(form.aliases.split(',').map((alias) => alias.trim()).filter(Boolean))],
    }),
    check: (form) =>
      blank(form.name)
        ? 'Type the trade name'
        : !form.type
          ? 'Pick the agent type'
          : form.mobile && form.mobile.length !== 10
            ? 'Mobile must be 10 digits'
            : form.email && !EMAIL.test(form.email.trim())
              ? 'E-mail is not valid'
              : null,
    twins: [{ field: 'name', label: 'agent' }],
  },
  {
    key: 'users',
    title: 'Users',
    one: 'User',
    plural: 'users',
    icon: UsersRound,
    note: 'Logins, designations and permissions',
    url: '/masters/users',
    editPage: 'master-user',
    pages: ['master-user', 'master-user-report', 'master-user-permission'],
    activeToggle: true,
    needs: ['userOptions'],
    search: ['name', 'email', 'mobile', 'designation', 'branch', 'department'],
    filters: [
      valueFilter('designation', 'Designation', (row) => row.designation),
      valueFilter('branch', 'Branch', (row) => row.branch),
      ACTIVE_FILTER,
    ],
    card: (row) => ({
      title: row.name,
      subtitle: row.email,
      badges: [{ label: row.designation, tone: 'primary' }, activeBadge(row)],
      facts: [
        ['Mobile', row.mobile],
        ['Branch', row.branch],
        ['Department', row.department],
        ['Reports to', row.reportPerson1, 'wide'],
      ],
    }),
    csv: [
      ['User name', (row) => row.name],
      ['E-mail', (row) => row.email],
      ['Contact no', (row) => row.mobile],
      ['Designation', (row) => row.designation],
      ['Sub-departments', (row) => (row.roles || []).join(', ')],
      ['Branch', (row) => row.branch],
      ['Department', (row) => row.department],
      ['Report person 1', (row) => row.reportPerson1],
      ['Report person 2', (row) => row.reportPerson2],
      ...audit,
      activeColumn,
    ],
    empty: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      smtpPass: '',
      mobile: '',
      designation: '',
      branch: '',
      department: '',
      reportPerson1: '',
      reportPerson2: '',
      roles: [],
    },
    // passwords are never sent to the phone: blank keeps them
    fromRow: () => ({ password: '', confirmPassword: '', smtpPass: '' }),
    fields: [
      { name: 'name', label: 'User name *', upper: true, max: 200 },
      { name: 'email', label: 'E-mail *', keyboard: 'email-address', max: 200 },
      { name: 'password', label: (editing) => (editing ? 'Password (blank = keep)' : 'Password *'), type: 'password' },
      { name: 'confirmPassword', label: (editing) => (editing ? 'Re-password' : 'Re-password *'), type: 'password' },
      {
        name: 'smtpPass',
        label: (editing) => `SMTP password${editing ? ` (${editing.hasSmtp ? 'saved, ' : ''}blank = keep)` : ''}`,
        type: 'password',
      },
      { name: 'mobile', label: 'Contact no *', digits: 10 },
      {
        name: 'designation',
        label: 'Designation *',
        type: 'select',
        options: () => list(DESIGNATIONS),
        then: (form, designation, editing) =>
          !editing && !form.roles.length && designation ? { roles: [designation] } : {},
      },
      {
        name: 'branch',
        label: 'Branch *',
        type: 'select',
        options: (options, form) => {
          const names = [...(options.userOptions?.branches || [])]
          if (form.branch && !names.includes(form.branch)) names.push(form.branch)
          return list(names)
        },
        then: () => ({ department: '' }),
      },
      {
        name: 'department',
        label: 'Department',
        type: 'select',
        clearable: true,
        options: (options, form) =>
          list(
            (options.userOptions?.departments || [])
              .filter((department) => !form.branch || department.branchName === form.branch)
              .map((department) => department.name),
          ),
      },
      {
        name: 'reportPerson1',
        label: 'Report person 1',
        type: 'select',
        clearable: true,
        options: (options, form) => list((options.userOptions?.users || []).filter((name) => name !== form.name)),
      },
      {
        name: 'reportPerson2',
        label: 'Report person 2',
        type: 'select',
        clearable: true,
        options: (options, form) => list((options.userOptions?.users || []).filter((name) => name !== form.name)),
      },
      { name: 'roles', label: 'Authorized sub-departments (none = designation)', type: 'roles', options: () => DESIGNATIONS },
    ],
    toBody: (form) => ({ ...form, roles: DESIGNATIONS.filter((role) => form.roles.includes(role)) }),
    check: (form, editing) =>
      blank(form.name)
        ? 'Type the user name'
        : !EMAIL.test(form.email.trim())
          ? 'Type a valid e-mail'
          : !editing && !form.password
            ? 'Type the password'
            : form.password !== form.confirmPassword
              ? 'Re-password must be the same as the password'
              : !/^[6-9]\d{9}$/.test(form.mobile)
                ? 'Contact no must be 10 digits starting with 6-9'
                : !form.designation
                  ? 'Pick the designation'
                  : !form.branch
                    ? 'Pick the branch'
                    : null,
    twins: [
      { field: 'name', label: 'user' },
      { field: 'email', label: 'user', what: 'e-mail' },
    ],
  },
  {
    key: 'email',
    title: 'E-mail notification',
    plural: 'notifications',
    icon: Mail,
    note: 'Who gets which status mail, per agent',
    url: '/masters/email-notifications',
    editPage: 'master-email',
    pages: ['master-email', 'master-email-report'],
    activeToggle: true,
    needs: ['emailTypes', 'clients'],
    search: ['clientName', 'typeName', 'sendTo', 'sendCC', 'recordType'],
    filters: [
      {
        key: 'recordType',
        title: 'Record type',
        initial: '',
        options: () => [{ value: '', label: 'All' }, ...list(RECORD_TYPES)],
        test: (row, value) => !value || row.recordType === value,
      },
      valueFilter('typeName', 'Notification type', (row) => row.typeName),
      ACTIVE_FILTER,
    ],
    card: (row) => ({
      title: row.clientName,
      subtitle: row.typeName,
      badges: [{ label: row.recordType, tone: 'primary' }, activeBadge(row)],
      facts: [
        ['To', row.sendTo, 'full'],
        ['CC', (row.ccList || []).join(', '), 'full'],
      ],
    }),
    csv: [
      ['Record type', (row) => row.recordType],
      ['Notification', (row) => row.typeName],
      ['Agent', (row) => row.clientName],
      ['Send To', (row) => row.sendTo],
      ['Send CC', (row) => (row.ccList || []).join(', ')],
      activeColumn,
    ],
    empty: { recordType: 'Import', typeId: '', clientId: '', sendTo: '', sendCC: '' },
    fromRow: (row) => ({ typeId: String(row.typeId), clientId: String(row.clientId), sendCC: (row.ccList || []).join(', ') }),
    fields: [
      { name: 'recordType', label: 'Record type *', type: 'segment', options: () => list(RECORD_TYPES), then: () => ({ typeId: '' }) },
      {
        name: 'typeId',
        label: 'Notification type *',
        type: 'select',
        options: (options, form) =>
          (options.emailTypes || [])
            .filter((type) => type.recordType === form.recordType)
            .map((type) => ({ value: String(type.id), label: type.name })),
      },
      {
        name: 'clientId',
        label: 'Agent *',
        type: 'select',
        options: (options, form, editingId, editing) => {
          const agents = (options.clients || []).map((client) => ({ value: String(client.id), label: client.name }))
          return editing && !agents.some((agent) => agent.value === String(editing.clientId))
            ? [{ value: String(editing.clientId), label: `${editing.clientName} (inactive)` }, ...agents]
            : agents
        },
      },
      { name: 'sendTo', label: 'Send To *', keyboard: 'email-address', max: 250 },
      { name: 'sendCC', label: 'Send CC (comma between)', keyboard: 'email-address', max: 2000 },
    ],
    toBody: (form) => ({
      ...form,
      typeId: Number(form.typeId),
      clientId: Number(form.clientId),
      sendCC: form.sendCC.split(/[,;]/).map((mail) => mail.trim()).filter(Boolean),
    }),
    check: (form) => {
      if (!form.typeId) return 'Pick the notification type'
      if (!form.clientId) return 'Pick the agent'
      if (!EMAIL.test(form.sendTo.trim())) return 'Send To is not a valid e-mail'
      const wrong = form.sendCC.split(/[,;]/).map((mail) => mail.trim()).filter(Boolean).find((mail) => !EMAIL.test(mail))
      return wrong ? `${wrong} is not a valid e-mail` : null
    },
    twins: [],
  },
  {
    key: 'cargo-type',
    title: 'Cargo type',
    plural: 'cargo types',
    icon: Boxes,
    note: 'Cargo types picked on Expense Filling',
    url: '/masters/cargo-types',
    editPage: 'master-cargo-type',
    pages: ['master-cargo-type'],
    search: ['name'],
    filters: [ACTIVE_FILTER],
    card: (row) => ({
      title: row.name,
      badges: [activeBadge(row)],
      facts: [
        ['Updated by', row.updatedBy || row.createdBy],
        ['On', day(row.updated || row.created)],
      ],
    }),
    csv: [['Cargo type', (row) => row.name], ...audit, activeColumn],
    empty: { name: '', active: true },
    fields: [
      { name: 'name', label: 'Cargo type *', upper: true, max: 100 },
      { name: 'active', label: 'Active', type: 'switch' },
    ],
    check: (form) => (blank(form.name) ? 'Type the cargo type' : null),
    twins: [{ field: 'name', label: 'cargo type' }],
  },
  {
    key: 'charges',
    title: 'Charges Master',
    one: 'Charge',
    plural: 'charges',
    icon: Receipt,
    note: 'Charges picked on Expense Filling',
    url: '/masters/charges',
    editPage: 'master-charges',
    pages: ['master-charges'],
    search: ['name', 'subName', 'subHead'],
    filters: [
      {
        key: 'flow',
        title: 'Show only',
        initial: 'all',
        options: () => [
          { value: 'all', label: 'All' },
          { value: 'director', label: 'Director approval' },
          { value: 'bill', label: 'Direct to bill' },
        ],
        test: (row, value) => value === 'all' || (value === 'director' ? row.approveByDirector : row.directToBill),
      },
      ACTIVE_FILTER,
    ],
    card: (row) => ({
      title: row.name,
      subtitle: [row.subName, row.subHead].filter(Boolean).join(' · ') || null,
      badges: [
        row.approveByDirector ? { label: 'Director approval', tone: 'amber' } : null,
        row.directToBill ? { label: 'Direct to bill', tone: 'green' } : null,
        activeBadge(row),
      ],
      facts: [
        ['Updated by', row.updatedBy || row.createdBy],
        ['On', day(row.updated || row.created)],
      ],
    }),
    csv: [
      ['Charge', (row) => row.name],
      ['Sub name', (row) => row.subName],
      ['Sub head', (row) => row.subHead],
      ['Director approval', (row) => yesNo(row.approveByDirector)],
      ['Direct to bill', (row) => yesNo(row.directToBill)],
      ...audit,
      activeColumn,
    ],
    empty: { name: '', subName: '', subHead: '', approveByDirector: false, directToBill: false, active: true },
    fields: [
      { name: 'name', label: 'Charge name *', upper: true, max: 100 },
      { name: 'subName', label: 'Sub charge name', upper: true, max: 100 },
      { name: 'subHead', label: 'Sub charge head', upper: true, max: 100 },
      { name: 'approveByDirector', label: 'Director approval', type: 'switch', note: 'Lines wait for the director' },
      { name: 'directToBill', label: 'Direct to bill', type: 'switch', note: 'Lines go straight to billing' },
      { name: 'active', label: 'Active', type: 'switch' },
    ],
    check: (form) => (blank(form.name) ? 'Type the charge name' : null),
    twins: [
      {
        field: 'name',
        label: 'charge',
        what: 'name, sub name and sub head',
        sameAs: (row, form) => sameText(row.subName, form.subName) && sameText(row.subHead, form.subHead),
      },
    ],
  },
  {
    key: 'status',
    title: 'Status Master',
    one: 'Status step',
    plural: 'status steps',
    icon: ListChecks,
    note: 'The steps of the DSR status, in order',
    url: '/masters/status-steps',
    editPage: 'master-status',
    pages: ['master-status'],
    // the list holds one record type; the server is asked for it
    params: (filters) => ({ recordType: filters.recordType || 'Import' }),
    search: ['description', 'section', 'step'],
    filters: [
      {
        key: 'recordType',
        title: 'Record type',
        initial: 'Import',
        server: true,
        options: () => list(RECORD_TYPES),
        test: () => true,
      },
      ACTIVE_FILTER,
    ],
    card: (row) => ({
      title: `${row.step}. ${row.description}`,
      subtitle: [row.sectionStep != null ? `Section ${row.sectionStep}` : null, row.section].filter(Boolean).join(' · ') || null,
      badges: [{ label: row.recordType, tone: 'primary' }, activeBadge(row)],
      facts: [],
    }),
    csv: [
      ['Record type', (row) => row.recordType],
      ['Step', (row) => row.step],
      ['Status text', (row) => row.description],
      ['Section no', (row) => row.sectionStep],
      ['Section name', (row) => row.section],
      ...audit,
      activeColumn,
    ],
    empty: { recordType: 'Import', step: '', description: '', sectionStep: '', section: '', active: true },
    newFrom: (filters) => ({ recordType: filters.recordType || 'Import' }),
    fromRow: (row) => ({ step: text(row.step), sectionStep: text(row.sectionStep), section: row.section || '' }),
    fields: [
      { name: 'recordType', label: 'Record type *', type: 'segment', options: () => list(RECORD_TYPES) },
      { name: 'step', label: 'Step no *', digits: 3 },
      { name: 'sectionStep', label: 'Section no', digits: 3 },
      { name: 'description', label: 'Status text * (no commas)', max: 500 },
      { name: 'section', label: 'Section name', max: 50 },
      { name: 'active', label: 'Active', type: 'switch' },
    ],
    toBody: (form) => ({
      ...form,
      step: Number(form.step),
      sectionStep: form.sectionStep === '' ? null : Number(form.sectionStep),
    }),
    check: (form) =>
      !Number(form.step)
        ? 'Type the step no'
        : blank(form.description)
          ? 'Type the status text'
          : form.description.includes(',')
            ? 'Status text cannot have a comma'
            : null,
    twins: [
      { field: 'step', label: 'status step', what: 'step no', sameAs: (row, form) => row.recordType === form.recordType },
      { field: 'description', label: 'status', what: 'text', sameAs: (row, form) => row.recordType === form.recordType },
    ],
  },
  {
    key: 'company-docs',
    title: 'Company Documents',
    one: 'Document',
    plural: 'documents',
    icon: FileBadge,
    note: 'Licences and certificates with their expiry',
    url: '/masters/company-docs',
    editPage: 'master-company-docs',
    pages: ['master-company-docs', 'master-company-docs-report'],
    canDelete: true,
    file: { url: (row) => `/masters/company-docs/${row.id}/file`, has: (row) => row.hasFile },
    search: ['name', 'number', 'refNo', 'issueTo', 'issueFrom', 'organization'],
    filters: [
      {
        key: 'status',
        title: 'Expiry',
        initial: 'all',
        options: () => [
          { value: 'all', label: 'All' },
          { value: 'valid', label: 'Valid' },
          { value: 'expiring', label: `Expiring (${EXPIRING_DAYS} days)` },
          { value: 'expired', label: 'Expired' },
        ],
        test: (row, value) => value === 'all' || docStatusOf(row) === value,
      },
    ],
    card: (row) => {
      const days = daysLeftOf(row.expiryDate)
      return {
        title: row.name,
        subtitle: row.organization,
        badges: [
          DOC_STATUS[docStatusOf(row)],
          row.hasFile ? null : { label: 'No file', tone: 'amber' },
        ],
        facts: [
          ['Doc no', row.number],
          ['Expiry', dmy(row.expiryDate)],
          ['Days left', days == null ? null : days < 0 ? `${-days} over` : days],
          ['Issued by', row.issueFrom, 'wide'],
          ['Issued', dmy(row.issueDate)],
        ],
      }
    },
    csv: [
      ['Document', (row) => row.name],
      ['Document no', (row) => row.number],
      ['Reference no', (row) => row.refNo],
      ['Issued to', (row) => row.issueTo],
      ['Issued by', (row) => row.issueFrom],
      ['Issue date', (row) => dmy(row.issueDate)],
      ['Expiry date', (row) => dmy(row.expiryDate)],
      ['Status', (row) => DOC_STATUS[docStatusOf(row)].label],
      ['Organization', (row) => row.organization],
      ...audit,
    ],
    empty: {
      name: '',
      number: '',
      refNo: '',
      issueTo: '',
      issueFrom: '',
      issueDate: '',
      expiryDate: '',
      organization: 'Committed Cargo Care Limited',
      file: [],
    },
    fromRow: (row) => ({ issueDate: row.issueDate || '', expiryDate: row.expiryDate || '', file: [] }),
    fields: [
      { name: 'name', label: 'Document name *', upper: true, max: 100 },
      { name: 'number', label: 'Document no', max: 100 },
      { name: 'refNo', label: 'Reference no', max: 100 },
      { name: 'issueTo', label: 'Issued to', max: 100 },
      { name: 'issueFrom', label: 'Issued by', max: 100 },
      { name: 'issueDate', label: 'Issue date', type: 'date' },
      { name: 'expiryDate', label: 'Expiry date', type: 'date' },
      { name: 'organization', label: 'Organization', max: 100 },
      { name: 'file', label: (editing) => (editing ? 'New file (blank = keep)' : 'File *'), type: 'file' },
    ],
    check: (form, editing) =>
      blank(form.name)
        ? 'Type the document name'
        : form.issueDate && form.expiryDate && form.expiryDate < form.issueDate
          ? 'Expiry date cannot be before the issue date'
          : !editing && !form.file.length
            ? 'Add the file'
            : null,
    twins: [{ field: 'name', label: 'document' }],
  },
]

const sameText = (one, two) => text(one).trim().toUpperCase() === text(two).trim().toUpperCase()

/** "There is already a branch named X" for the field being typed, like the web's duplicate note */
export function twinNote(master, rows, form, editingId) {
  for (const twin of master.twins || []) {
    const value = form[twin.field]
    if (blank(value)) continue
    const found = rows.find(
      (row) => row.id !== editingId && sameText(row[twin.field], value) && (!twin.sameAs || twin.sameAs(row, form)),
    )
    if (found) return { field: twin.field, text: `A ${twin.label} with this ${twin.what || 'name'} is already there.` }
  }
  return null
}

export const masterOf = (key) => MASTERS.find((master) => master.key === key)

/** the masters this user may open; canEdit when the user has the master's own page (not only its report) */
export const mastersFor = (pages) =>
  MASTERS.filter((master) => master.pages.some((page) => pages.includes(page))).map((master) => ({
    ...master,
    canEdit: pages.includes(master.editPage),
  }))
