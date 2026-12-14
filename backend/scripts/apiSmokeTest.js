// Local development only: calls the main API routes with the two dev test users (backend/.env DEV_*) and prints
// a short pass / fail line for each. Run with the backend started: npm run test:smoke
const BASE = `http://localhost:${process.env.PORT || 5100}/api`;

async function call(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'content-type': 'application/json' }) },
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

const wrong = await call('/auth/login', { method: 'POST', body: { email: process.env.DEV_ADMIN_EMAIL, password: 'wrong' } });
check('wrong password -> 401', wrong.status === 401);
const admin = await login(process.env.DEV_ADMIN_EMAIL, process.env.DEV_ADMIN_PASSWORD);
const importer = await login(process.env.DEV_IMPORT_EMAIL, process.env.DEV_IMPORT_PASSWORD);
check('admin login', Boolean(admin));
check('import user login', Boolean(importer));

const adminMe = await call('/auth/me', { token: admin });
// dashboard, import, export, masters, profile
check('admin pages', adminMe.json.data?.pages?.length === 5, adminMe.json.data?.pages?.join(','));
check('no password in /me', !JSON.stringify(adminMe.json).toLowerCase().includes('password'));
const importMe = await call('/auth/me', { token: importer });
check('import user pages', String(importMe.json.data?.pages) === 'import-operation,profile', importMe.json.data?.pages?.join(','));

const counts = await call('/dashboard/counts', { token: admin });
check('dashboard counts', counts.json.data?.counts?.length === 19, `${counts.json.data?.counts?.length} cards`);
check('dashboard blocked for import user', (await call('/dashboard/counts', { token: importer })).status === 403);
check('export blocked for import user', (await call('/operations/export', { token: importer })).status === 403);

const today = await call('/operations/import', { token: importer });
check('import today', today.status === 200, `${today.json.data?.total} rows`);
const range = await call('/operations/export?mode=date&from=2025-11-01&to=2025-11-02&shipmentType=Air', { token: admin });
check('export date range', range.status === 200, `${range.json.data?.total} rows`);
const searched = await call('/operations/export?mode=date&from=2025-11-01&to=2025-11-02&shipmentType=both&search=zzzz-no-match', { token: admin });
check('export search text filters (old bug fixed)', searched.json.data?.total === 0, `${searched.json.data?.total} rows`);
const gatepass = await call('/operations/import?mode=gatepass&from=2025-11-01&to=2025-11-03', { token: admin });
check('import gatepass range', gatepass.status === 200, `${gatepass.json.data?.total} rows`);
check('bad date range -> 400', (await call('/operations/import?mode=date&from=2025-11-05&to=2025-11-01', { token: admin })).status === 400);
const param = await call('/operations/import?mode=param&search=2025&paramField=job', { token: admin });
check('parameter search', param.status === 200, `${param.json.data?.total} rows`);
check('missing document -> 404', (await call('/operations/import/999999999/documents/final-copy', { token: admin })).status === 404);

const saved = await call('/settings/appearance', {
  token: admin,
  method: 'PUT',
  body: { themeMode: 'dark', colorTheme: 'teal', fontFamily: 'poppins', fontSize: 14, sidebarCollapsed: true },
});
check('save appearance', saved.json.data?.colorTheme === 'teal');
const readBack = await call('/settings/appearance', { token: admin });
check('read appearance back', readBack.json.data?.fontFamily === 'poppins' && readBack.json.data?.sidebarCollapsed === true);
const invalid = await call('/settings/appearance', { token: admin, method: 'PUT', body: { ...readBack.json.data, fontSize: 40 } });
check('font size 40 rejected', invalid.status === 400);

const profile = await call('/profile', { token: admin });
check('profile', profile.json.data?.email === process.env.DEV_ADMIN_EMAIL);
const badPassword = await call('/profile/password', { token: admin, method: 'PUT', body: { currentPassword: 'wrong', newPassword: 'abcdef1' } });
check('password change needs current password', badPassword.status === 400);
check('no token -> 401', (await call('/profile')).status === 401);

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exitCode = failures ? 1 : 0;
