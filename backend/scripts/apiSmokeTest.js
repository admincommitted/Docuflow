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
check('dashboard counts', counts.json.data?.counts?.length === 19, `${counts.json.data?.counts?.length} cards`);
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

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exitCode = failures ? 1 : 0;
