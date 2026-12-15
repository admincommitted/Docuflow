// Local development only: calls the main API routes with the two dev test users (backend/.env DEV_*) and prints
// a short pass / fail line for each. Run with the backend started: npm run test:smoke
const BASE = `http://localhost:${process.env.PORT || 5100}/api`;

async function call(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
}

async function login(email, password) {
  const { json } = await call('/auth/login', { method: 'POST', body: { email, password } });
  return json.data?.token;
}

let failures = 0;
function check(name, condition, detail = '') {
  if (!condition) failures += 1;
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const wrong = await call('/auth/login', {
  method: 'POST',
  body: { email: process.env.DEV_ADMIN_EMAIL, password: 'wrong' },
});
check('wrong password -> 401', wrong.status === 401);
const admin = await login(process.env.DEV_ADMIN_EMAIL, process.env.DEV_ADMIN_PASSWORD);
const importer = await login(process.env.DEV_IMPORT_EMAIL, process.env.DEV_IMPORT_PASSWORD);
check('admin login', Boolean(admin));
check('import user login', Boolean(importer));

const adminMe = await call('/auth/me', { token: admin });
// admin sees every page: dashboard, import, export, masters, each master and report, profile
const allPages = Object.values((await import('../src/modules/auth/permissions.js')).PAGES);
check('admin pages', adminMe.json.data?.pages?.length === allPages.length, adminMe.json.data?.pages?.join(','));
check('no password in /me', !JSON.stringify(adminMe.json).toLowerCase().includes('password'));
const importMe = await call('/auth/me', { token: importer });
check(
  'import user pages',
  String(importMe.json.data?.pages) === 'import-operation,profile',
  importMe.json.data?.pages?.join(','),
);

const counts = await call('/dashboard/counts', { token: admin });
check(
  'dashboard counts (no dispatch counters)',
  counts.json.data?.counts?.length === 17 &&
    !counts.json.data.counts.some((card) => card.key === 'count7lbl' || card.key === 'count10lbl'),
  `${counts.json.data?.counts?.length} cards`,
);
check('dashboard blocked for import user', (await call('/dashboard/counts', { token: importer })).status === 403);
for (const master of ['branches', 'departments', 'agents', 'users', 'email-notifications', 'charges']) {
  const list = await call(`/masters/${master}`, { token: admin });
  check(
    `masters ${master} list`,
    list.status === 200 && Array.isArray(list.json.data),
    `${list.json.data?.length} rows`,
  );
}
check('masters blocked for import user', (await call('/masters/users', { token: importer })).status === 403);
const quotations = await call('/masters/quotations?status=all', { token: admin });
check(
  'quotations list',
  quotations.status === 200 && Array.isArray(quotations.json.data),
  `${quotations.json.data?.length} rows`,
);
const firstQuotation = quotations.json.data?.[0];
if (firstQuotation) {
  const quotation = await call(`/masters/quotations/${firstQuotation.id}`, { token: admin });
  check(
    'quotation lines',
    quotation.status === 200 && quotation.json.data?.lines?.every((line) => line.rule),
    `${quotation.json.data?.lines?.length} lines`,
  );
  const rateCard = await fetch(`${BASE}/masters/quotations/${firstQuotation.id}/print`, {
    headers: { Authorization: `Bearer ${admin}` },
  });
  check(
    'quotation rate card html',
    rateCard.status === 200 && rateCard.headers.get('content-type')?.startsWith('text/html'),
  );
}
const quotationOptions = await call('/masters/quotations/options', { token: admin });
check(
  'quotation form options',
  quotationOptions.json.data?.charges?.length > 0 && quotationOptions.json.data?.ports?.length > 0,
);
check('quotations blocked for import user', (await call('/masters/quotations', { token: importer })).status === 403);
const users = await call('/masters/users', { token: admin });
check('no password in user list', !/"(password|smtpPass)"/i.test(JSON.stringify(users.json)));
check('export blocked for import user', (await call('/operations/export', { token: importer })).status === 403);

const today = await call('/operations/import', { token: importer });
check('import today', today.status === 200, `${today.json.data?.total} rows`);
const range = await call('/operations/export?mode=date&from=2025-11-01&to=2025-11-02&shipmentType=Air', {
  token: admin,
});
check('export date range', range.status === 200, `${range.json.data?.total} rows`);
const searched = await call(
  '/operations/export?mode=date&from=2025-11-01&to=2025-11-02&shipmentType=both&search=zzzz-no-match',
  { token: admin },
);
check(
  'export search text filters (old bug fixed)',
  searched.json.data?.total === 0,
  `${searched.json.data?.total} rows`,
);
const gatepass = await call('/operations/import?mode=gatepass&from=2025-11-01&to=2025-11-03', { token: admin });
check('import gatepass range', gatepass.status === 200, `${gatepass.json.data?.total} rows`);
check(
  'bad date range -> 400',
  (await call('/operations/import?mode=date&from=2025-11-05&to=2025-11-01', { token: admin })).status === 400,
);
const param = await call('/operations/import?mode=param&search=2025&paramField=job', { token: admin });
check('parameter search', param.status === 200, `${param.json.data?.total} rows`);
check(
  'missing document -> 404',
  (await call('/operations/import/999999999/documents/final-copy', { token: admin })).status === 404,
);

const saved = await call('/settings/appearance', {
  token: admin,
  method: 'PUT',
  body: { themeMode: 'dark', colorTheme: 'teal', fontFamily: 'poppins', fontSize: 14, sidebarCollapsed: true },
});
check('save appearance', saved.json.data?.colorTheme === 'teal');
const readBack = await call('/settings/appearance', { token: admin });
check(
  'read appearance back',
  readBack.json.data?.fontFamily === 'poppins' && readBack.json.data?.sidebarCollapsed === true,
);
const invalid = await call('/settings/appearance', {
  token: admin,
  method: 'PUT',
  body: { ...readBack.json.data, fontSize: 40 },
});
check('font size 40 rejected', invalid.status === 400);

const profile = await call('/profile', { token: admin });
check('profile', profile.json.data?.email === process.env.DEV_ADMIN_EMAIL);
const badPassword = await call('/profile/password', {
  token: admin,
  method: 'PUT',
  body: { currentPassword: 'wrong', newPassword: 'abcdef1' },
});
check('password change needs current password', badPassword.status === 400);
check('no token -> 401', (await call('/profile')).status === 401);

const approvalCounts = await call('/approvals/counts', { token: admin });
check(
  'approval counts',
  Number.isInteger(approvalCounts.json.data?.expenses) && Number.isInteger(approvalCounts.json.data?.bills),
);
const pendingExpenses = await call('/approvals/expenses?status=pending', { token: admin });
check('expense approvals list', pendingExpenses.status === 200, `${pendingExpenses.json.data?.total} jobs`);
const approvedBills = await call('/approvals/bills?status=approved&pageSize=10', { token: admin });
check(
  'bill approvals list',
  approvedBills.status === 200 && approvedBills.json.data?.rows.length <= 10,
  `${approvedBills.json.data?.total} jobs`,
);
check('approvals blocked for import user', (await call('/approvals/expenses', { token: importer })).status === 403);
check(
  'approve blocked for import user',
  (await call('/approvals/expenses/import/1/approve', { token: importer, method: 'POST', body: {} })).status === 403,
);

check('accounts count', Number.isInteger(approvalCounts.json.data?.accounts));
const toPay = await call('/approvals/accounts?status=toPay&pageSize=10', { token: admin });
check(
  'accounts to-pay list',
  toPay.status === 200 && toPay.json.data?.rows.length <= 10,
  `${toPay.json.data?.total} jobs`,
);
const paidJobs = await call('/approvals/accounts?status=paid&pageSize=10', { token: admin });
check(
  'accounts paid list',
  paidJobs.status === 200 && paidJobs.json.data?.rows.every((row) => row.paidCount > 0),
  `${paidJobs.json.data?.total} jobs`,
);
check('accounts blocked for import user', (await call('/approvals/accounts', { token: importer })).status === 403);
check(
  'pay blocked for import user',
  (await call('/approvals/accounts/import/1/pay', { token: importer, method: 'POST', body: {} })).status === 403,
);

// Billing tab: read only
check('billing count', Number.isInteger(approvalCounts.json.data?.billing));
const unbilled = await call('/approvals/billing?status=unbilled&pageSize=10', { token: admin });
check(
  'billing unbilled list',
  unbilled.status === 200 &&
    unbilled.json.data?.rows.length <= 10 &&
    unbilled.json.data.rows.every((row) => row.chip === 'unbilled') &&
    Number.isInteger(unbilled.json.data.counts?.all),
  `${unbilled.json.data?.total} jobs`,
);
const billingCounts = await call('/approvals/billing/counts', { token: admin });
check(
  'billing chip counts',
  billingCounts.status === 200 && billingCounts.json.data?.all === unbilled.json.data?.counts?.all,
);
const billingOptions = await call('/approvals/billing/options', { token: admin });
check('billing filter lists', billingOptions.status === 200 && Array.isArray(billingOptions.json.data?.parties));
const billedJob = (await call('/approvals/billing?status=all&pageSize=10', { token: admin })).json.data?.rows[0];
if (billedJob) {
  const quotation = await call(`/approvals/billing/${billedJob.recordType}/${billedJob.shipmentId}/quotation`, {
    token: admin,
  });
  check(
    'job quotation',
    quotation.status === 200 && Array.isArray(quotation.json.data?.lines),
    quotation.json.data?.reason,
  );
}
check('billing blocked for import user', (await call('/approvals/billing', { token: importer })).status === 403);
check(
  'make bill blocked for import user',
  (await call('/approvals/billing/import/1/bill', { token: importer, method: 'POST', body: {} })).status === 403,
);
check(
  'close expense & send blocked for import user',
  (await call('/approvals/billing/import/1/close-and-send', { token: importer, method: 'POST' })).status === 403,
);

// Work Queue: accounts Charge / Date by filters and the Excel files (read only)
const charges = await call('/approvals/accounts/charges', { token: admin });
check('accounts charge list', charges.status === 200 && charges.json.data?.length > 0, `${charges.json.data?.length}`);
const charge = charges.json.data?.includes('IMPORT DUTY') ? 'IMPORT DUTY' : charges.json.data?.[0];
const byCharge = await call(`/approvals/accounts?status=toPay&pageSize=10&charge=${encodeURIComponent(charge)}`, {
  token: admin,
});
check(
  'accounts charge filter',
  byCharge.status === 200 && byCharge.json.data.total <= toPay.json.data?.total,
  `${charge}: ${byCharge.json.data?.total} of ${toPay.json.data?.total} jobs`,
);
for (const dateBy of ['be', 'sent', 'paid']) {
  const dated = await call(
    `/approvals/accounts?status=all&pageSize=10&dateBy=${dateBy}&from=2026-11-01&to=2026-11-30`,
    {
      token: admin,
    },
  );
  check(`accounts date by ${dateBy}`, dated.status === 200, `${dated.json.data?.total} jobs`);
}
check('accounts bad date by -> 400', (await call('/approvals/accounts?dateBy=week', { token: admin })).status === 400);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
for (const [kind, query] of [
  ['expenses', 'status=pending'],
  ['bills', 'status=pending'],
  ['console-bills', 'status=pending'],
  ['accounts', `status=toPay&charge=${encodeURIComponent(charge)}`],
  ['billing', 'status=unbilled'],
]) {
  const file = await fetch(`${BASE}/approvals/${kind}/export?${query}`, {
    headers: { Authorization: `Bearer ${admin}` },
  });
  const bytes = Buffer.from(await file.arrayBuffer());
  check(
    `${kind} Excel`,
    file.status === 200 &&
      file.headers.get('content-type')?.startsWith(XLSX) &&
      /work-queue-[a-z-]+-\d{4}-\d{2}-\d{2}\.xlsx/.test(file.headers.get('content-disposition') || '') &&
      bytes.subarray(0, 2).toString() === 'PK',
    `${bytes.length} bytes`,
  );
}
check('Excel blocked for import user', (await call('/approvals/billing/export', { token: importer })).status === 403);

// Console (break bulk) tab: read only
const openConsoles = await call('/consoles?status=open&pageSize=10', { token: admin });
check(
  'console open list',
  openConsoles.status === 200 && openConsoles.json.data?.rows.length <= 10,
  `${openConsoles.json.data?.total} consoles`,
);
const releasedConsoles = await call('/consoles?status=released&from=2020-01-01&to=2030-12-31', { token: admin });
check('console released list', releasedConsoles.status === 200, `${releasedConsoles.json.data?.total} consoles`);
check(
  'console bad dates -> 400',
  (await call('/consoles?from=2025-02-01&to=2025-01-01', { token: admin })).status === 400,
);
const newestConsole = openConsoles.json.data?.rows[0];
if (newestConsole) {
  const consoleFile = await call(`/expense/console/${newestConsole.id}`, { token: admin });
  check(
    'console expense file',
    consoleFile.json.data?.isConsole === true && Array.isArray(consoleFile.json.data?.expenses),
  );
  check(
    'console docs list',
    Array.isArray((await call(`/consoles/${newestConsole.id}/docs`, { token: admin })).json.data),
  );
}
const consoleReport = await fetch(`${BASE}/consoles/report?status=released`, {
  headers: { Authorization: `Bearer ${admin}` },
});
check(
  'console report xlsx',
  consoleReport.status === 200 && consoleReport.headers.get('content-type')?.includes('spreadsheet'),
);
check('console blocked for import user', (await call('/consoles', { token: importer })).status === 403);
check(
  'console expense blocked for import user',
  (await call('/expense/console/1', { token: importer })).status === 403,
);

// Manifest: read-only (no upload / hold change here)
const manifests = await call('/manifests?pageSize=5', { token: admin });
check(
  'manifest list',
  manifests.status === 200 && manifests.json.data?.rows.length <= 5,
  `${manifests.json.data?.total} MAWBs`,
);
check(
  'manifest bad dates -> 400',
  (await call('/manifests?from=2026-02-01&to=2026-01-01', { token: admin })).status === 400,
);
check('manifest on-hold view', (await call('/manifests?view=hold&from=2020-01-01', { token: admin })).status === 200);
const newestManifest = manifests.json.data?.rows?.[0];
if (newestManifest) {
  const mawbPath = `/manifests/${encodeURIComponent(newestManifest.mawbNo)}`;
  const houses = await call(`${mawbPath}/houses`, { token: admin });
  check(
    'manifest houses',
    houses.json.data?.houses?.length === newestManifest.houses,
    `${houses.json.data?.houses?.length} houses`,
  );
  const bill = await call(`${mawbPath}/bill`, { token: admin });
  const lineTotal = bill.json.data?.lines?.reduce((sum, line) => sum + line.amount, 0);
  check('manifest bill', bill.status === 200 && lineTotal === bill.json.data?.total, `total ${bill.json.data?.total}`);
  for (const [part, type] of [
    ['zip', 'zip'],
    ['tp-letter', 'html'],
    ['mawb', 'html'],
    ['tr6', 'html'],
    ['bill/print', 'html'],
  ]) {
    const file = await fetch(`${BASE}${mawbPath}/${part}`, { headers: { Authorization: `Bearer ${admin}` } });
    check(`manifest ${part}`, file.status === 200 && file.headers.get('content-type')?.includes(type));
  }
}
check('manifest missing MAWB -> 404', (await call('/manifests/NO-SUCH-MAWB/houses', { token: admin })).status === 404);
const manifestReport = await fetch(`${BASE}/manifests/report?from=2026-12-01`, {
  headers: { Authorization: `Bearer ${admin}` },
});
check(
  'manifest report xlsx',
  manifestReport.status === 200 && manifestReport.headers.get('content-type')?.includes('spreadsheet'),
);
check('manifest blocked for import user', (await call('/manifests', { token: importer })).status === 403);

// Company Documents (Masters) and Dashboard Analytics: read only
const companyDocs = await call('/masters/company-docs', { token: admin });
check(
  'company documents list',
  companyDocs.status === 200 && Array.isArray(companyDocs.json.data),
  `${companyDocs.json.data?.length} documents`,
);
check(
  'company documents blocked for import user',
  (await call('/masters/company-docs', { token: importer })).status === 403,
);
check(
  'company document missing file -> 404',
  (await call('/masters/company-docs/999999999/file', { token: admin })).status === 404,
);
const summary = await call('/dashboard/analytics/summary', { token: admin });
check(
  'analytics summary',
  summary.status === 200 &&
    summary.json.data?.perDay?.length === 30 &&
    Array.isArray(summary.json.data?.parties?.Import),
  `${summary.json.data?.from} to ${summary.json.data?.to}`,
);
check(
  'analytics bad range -> 400',
  (await call('/dashboard/analytics/summary?from=2026-02-01&to=2026-01-01', { token: admin })).status === 400,
);
check(
  'analytics range over a year -> 400',
  (await call('/dashboard/analytics/summary?from=2024-01-01&to=2026-01-01', { token: admin })).status === 400,
);
const yearly = await call('/dashboard/analytics/yearly?type=Import&via=Both', { token: admin });
check(
  'analytics yearly volume',
  yearly.status === 200 && yearly.json.data?.rows?.length > 0,
  `${yearly.json.data?.rows?.length} months`,
);
const pending = await call('/dashboard/analytics/pending', { token: admin });
check('analytics pending ageing', pending.status === 200 && pending.json.data?.igm?.buckets?.length === 5);
check(
  'analytics blocked for import user',
  (await call('/dashboard/analytics/summary', { token: importer })).status === 403,
);

// DSR Review planning (old Operation Status) and bulk expense open / close: reads and refused writes only
const plannedMine = await call('/dsr/open?planned=mine&pageSize=10', { token: admin });
check(
  'dsr review planned by me',
  plannedMine.status === 200 && plannedMine.json.data.rows.every((row) => row.plannedBy && 'inPlanWindow' in row),
  `${plannedMine.json.data?.total} rows`,
);
const notPlanned = await call('/dsr/open?planned=none&pageSize=10', { token: admin });
check(
  'dsr review not planned',
  notPlanned.status === 200 && notPlanned.json.data.rows.every((row) => !row.plannedBy),
  `${notPlanned.json.data?.total} rows`,
);
check(
  'dsr plan needs ticked rows',
  (await call('/dsr/plan', { token: admin, method: 'POST', body: { ids: [] } })).status === 400,
);
check(
  'dsr plan blocked for import user',
  (await call('/dsr/plan', { token: importer, method: 'POST', body: { ids: [1] } })).status === 403,
);
const returnMissing = await call('/dsr/return', { token: admin, method: 'POST', body: { ids: [2147483000] } });
check('dsr return refuses a row that is not planned', returnMissing.status === 400, returnMissing.json.message);
const farRange = 'from=2099-01-01&to=2099-12-31';
const bulkPreview = await call(`/operations/expense-close/import/preview?${farRange}&action=close`, { token: admin });
check(
  'expense close preview',
  bulkPreview.status === 200 && bulkPreview.json.data?.jobs === 0,
  bulkPreview.json.data?.jobs,
);
check(
  'expense close range at most a year',
  (await call('/operations/expense-close/export/preview?from=2024-01-01&to=2025-06-01&action=open', { token: admin }))
    .status === 400,
);
check(
  'expense close blocked for import user',
  (await call(`/operations/expense-close/import/preview?${farRange}&action=close`, { token: importer })).status === 403,
);
const staleCount = await call('/operations/expense-close/import', {
  token: admin,
  method: 'POST',
  body: { from: '2099-01-01', to: '2099-12-31', action: 'close', expected: 1 },
});
check('expense close refuses a changed count', staleCount.status === 400, staleCount.json.message);

// uploads: the type is checked by the first bytes before anything is saved, so an html page is refused
async function upload(path, fields, fileName, content) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('file', new Blob([content], { type: 'application/pdf' }), fileName);
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${admin}` },
    body: form,
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}
const htmlPage = '<html><script>alert(1)</script></html>';
const htmlReceipt = await upload(
  '/expense/import/1/lines',
  { line: JSON.stringify({ chargeId: 1, amount: '1', paymode: 'Receipted', date: '2099-01-01' }) },
  'receipt.pdf',
  htmlPage,
);
check(
  'expense receipt: html refused',
  htmlReceipt.status === 400 && htmlReceipt.json.error === 'Only PDF or image files.',
  htmlReceipt.json.error,
);
const htmlDocument = await upload(
  '/masters/company-docs',
  { document: JSON.stringify({ name: 'ZZ smoke test' }) },
  'licence.html',
  htmlPage,
);
check(
  'company document: html refused',
  htmlDocument.status === 400 && htmlDocument.json.error === 'Only PDF, image, Word or Excel files.',
  htmlDocument.json.error,
);
const zipNotOffice = await upload(
  '/masters/company-docs',
  { document: JSON.stringify({ name: 'ZZ smoke test' }) },
  'licence.zip',
  Buffer.from('504b030414000000', 'hex'),
);
check('company document: zip refused (only xlsx / docx)', zipNotOffice.status === 400, zipNotOffice.json.error);

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exitCode = failures ? 1 : 0;
