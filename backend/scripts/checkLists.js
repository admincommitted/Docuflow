import { sql } from 'drizzle-orm';
import { closeDatabase, databaseLabel, db, ensureDatabase } from '../src/config/database.js';
import { listShipments } from '../src/modules/customs/operation/operation.service.js';
import { getPending } from '../src/modules/dashboard/analytics.service.js';
import { countsSql } from '../src/modules/dashboard/dashboard.service.js';

// npm run check:lists - are the Import / Export Operation lists right? Reads only.
// It loads the jobs of the last year (and older ones with a new gatepass) with one plain SELECT, sorts and filters them here (not with the app's SQL), and
// compares job by job with what every tab gives, with each filter. Run it after a change to a list, a tab or a filter.

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ROWS = 5000;
const query = (statement) => db.execute(statement, 'objects');
const clean = (value) => String(value ?? '').trim();
const dayOf = (dmy) => {
  const [, day, month, year] = /^(\d\d)-(\d\d)-(\d{4})$/.exec(clean(dmy)) || [];
  return year ? `${year}-${month}-${day}` : '';
};
const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
const daysAgo = (days) => new Date(Date.parse(today) - days * DAY_MS).toISOString().slice(0, 10);
const monthsAgo = (months) => {
  const day = new Date(today);
  const date = day.getUTCDate();
  day.setUTCDate(1);
  day.setUTCMonth(day.getUTCMonth() - months);
  const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
  day.setUTCDate(Math.min(date, last));
  return day.toISOString().slice(0, 10);
};

let failed = 0;
let passed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log(`WRONG  ${name}: ${detail}`);
  }
}

async function loadJobs(recordType) {
  const rows = await query(sql`
    SELECT e.Email_Configuration_Id AS id, e.BE_Or_SE_No AS beNo, e.BE_Or_SE_Date AS beDate, e.eGatepass_Date AS gpDate,
      CASE WHEN ISNULL(e.gatepass_url, '') IN ('', '#') THEN 0 ELSE 1 END AS gpFile, e.Port_Code AS port,
      e.BE_Or_SE_Type AS beType, e.Job_Id AS jobId, e.MAWB_NO AS mawb, e.HAWB_No AS hawb, e.Docket_No AS docket,
      e.ImporterExporter_Name AS party, e.clientName AS agent, d.planingStatus AS planning, d.status AS dsrStatus
    FROM Email_Configuration e
    LEFT JOIN dsrForm d ON d.boeNo = e.BE_Or_SE_No
      AND TRY_CONVERT(date, d.boeFilled) = TRY_CONVERT(date, e.BE_Or_SE_Date, 105)
    WHERE e.Record_Type = CAST(${recordType} AS varchar(100))
      AND (TRY_CONVERT(date, e.BE_Or_SE_Date, 105) >= CAST(${daysAgo(365)} AS date)
        OR TRY_CONVERT(date, e.eGatepass_Date, 105) >= CAST(${daysAgo(100)} AS date))`);
  const jobs = new Map();
  for (const row of rows) {
    const job = jobs.get(row.id) || {
      ...row,
      be: dayOf(row.beDate),
      gp: dayOf(row.gpDate),
      hasGatepass: Boolean(clean(row.gpDate)) || row.gpFile === 1,
      // 4 = airport, any other last digit = seaport or inland depot
      via: clean(row.port) ? (clean(row.port).endsWith('4') ? 'Air' : 'Sea') : null,
      text: [row.jobId, row.beNo, row.mawb, row.hawb, row.docket, row.party, row.agent].map((v) =>
        String(v ?? '').toLowerCase(),
      ),
      out: false,
    };
    if (clean(row.planning) === 'Out' || row.dsrStatus === false || row.dsrStatus === 0) job.out = true;
    jobs.set(row.id, job);
  }
  return [...jobs.values()];
}

/** the same jobs, each once, with the right total */
function compare(name, list, expected) {
  const got = list.shipments.map((row) => row.id);
  const unique = new Set(got);
  check(`${name} (a job twice)`, unique.size === got.length, `${got.length - unique.size} repeated`);
  check(`${name} (count)`, list.total === expected.length, `list ${list.total}, database ${expected.length}`);
  if (expected.length > MAX_ROWS) return;
  const wanted = new Set(expected.map((job) => job.id));
  const missing = [...wanted].filter((id) => !unique.has(id));
  const extra = [...unique].filter((id) => !wanted.has(id));
  check(
    `${name} (jobs)`,
    !missing.length && !extra.length,
    `missing ${missing.slice(0, 5)} | extra ${extra.slice(0, 5)}`,
  );
}

async function checkType(key, recordType) {
  const jobs = await loadJobs(recordType);
  const base = { shipmentType: 'both', boeType: null, search: null };
  const from = daysAgo(45);
  const inRange = (day, start = from) => day >= start && day <= today;
  const released = (job) => job.out || (key === 'export' && job.hasGatepass);
  const TABS = {
    today: { params: {}, has: (job) => job.be === today },
    date: { params: { from, to: today }, has: (job) => inRange(job.be) },
    gatepass: { params: { from, to: today }, has: (job) => inRange(job.gp) && !job.out },
    pending: { params: {}, has: (job) => job.be >= monthsAgo(6) && !job.hasGatepass && !job.out },
    released: { params: { from, to: today }, has: (job) => inRange(job.be) && released(job) },
  };

  // a party that is in the lists, for the search box
  const recent = jobs.filter((job) => job.be >= from && clean(job.party));
  const word = clean(recent[Math.floor(recent.length / 2)]?.party)
    .slice(0, 8)
    .toLowerCase();
  const FILTERS = [
    { name: 'no filter', params: {}, has: () => true },
    { name: 'Air', params: { shipmentType: 'Air' }, has: (job) => job.via === 'Air' },
    { name: 'Sea', params: { shipmentType: 'Sea' }, has: (job) => job.via === 'Sea' },
    ...(word
      ? [{ name: `search "${word}"`, params: { search: word }, has: (job) => job.text.some((t) => t.includes(word)) }]
      : []),
    ...(key === 'import'
      ? ['H', 'W', 'X'].map((type) => ({
          name: `BOE type ${type}`,
          params: { boeType: type },
          has: (job) => clean(job.beType) === type,
        }))
      : []),
  ];
  FILTERS.push({
    name: 'all filters together',
    params: Object.assign({}, FILTERS[1].params, FILTERS[3]?.params, key === 'import' && { boeType: 'H' }),
    has: (job) =>
      FILTERS[1].has(job) && (FILTERS[3]?.has(job) ?? true) && (key !== 'import' || clean(job.beType) === 'H'),
  });

  const lists = {};
  for (const [mode, tab] of Object.entries(TABS)) {
    const expected = jobs.filter(tab.has);
    const answers = await Promise.all(
      FILTERS.map((filter) => listShipments(key, { mode, ...base, ...tab.params, ...filter.params })),
    );
    FILTERS.forEach((filter, index) =>
      compare(`${recordType} > ${mode} > ${filter.name}`, answers[index], expected.filter(filter.has)),
    );
    lists[mode] = answers[0];
    console.log(`${recordType} > ${mode}: ${answers[0].total} jobs, ${FILTERS.length} filters checked`);
  }

  check(
    `${recordType} > gatepass (handed over note)`,
    lists.gatepass.handedOver === jobs.filter((job) => inRange(job.gp) && job.out).length,
    `list says ${lists.gatepass.handedOver}`,
  );

  // each job in one tab only (an Export "Released" is the gatepass, so only Release pending is compared there)
  const pendingIds = new Set(lists.pending.shipments.map((row) => row.id));
  const others = [lists.released, ...(key === 'import' ? [lists.gatepass] : [])].flatMap((list) => list.shipments);
  check(
    `${recordType} > in two tabs`,
    !others.some((row) => pendingIds.has(row.id)),
    'pending and gatepass / released',
  );
  if (key === 'import') {
    const releasedIds = new Set(lists.released.shipments.map((row) => row.id));
    check(
      `${recordType} > in two tabs`,
      !lists.gatepass.shipments.some((row) => releasedIds.has(row.id)),
      'gatepass and released',
    );
    // the alerts of a handed-over job are about its expense only
    const wrong = lists.released.shipments.filter((row) => row.delay && row.delay.code !== 'close');
    check(`${recordType} > delay of a handed-over job`, !wrong.length, `${wrong.length} jobs`);
  }

  // the longest range (93 days): its total must be right also when only the first 5,000 rows are shown
  const long = daysAgo(93);
  for (const mode of ['date', 'gatepass', 'released']) {
    const expected = jobs.filter(
      {
        date: (j) => inRange(j.be, long),
        gatepass: (j) => inRange(j.gp, long) && !j.out,
        released: (j) => inRange(j.be, long) && released(j),
      }[mode],
    );
    compare(
      `${recordType} > ${mode} > 93 days`,
      await listShipments(key, { mode, ...base, from: long, to: today }),
      expected,
    );
  }

  // Search tab: each field, a value of a real job, over all years
  const COLUMNS = {
    besb: ['BE_Or_SE_No', 'beNo'],
    job: ['Job_Id', 'jobId'],
    master: ['MAWB_NO', 'mawb'],
    house: ['HAWB_No', 'hawb'],
    docket: ['Docket_No', 'docket'],
    impExp: ['ImporterExporter_Name', 'party'],
    agent: ['clientName', 'agent'],
  };
  for (const [field, [column, property]] of Object.entries(COLUMNS)) {
    const search = clean(jobs.findLast((job) => clean(job[property]).length >= 3)?.[property]);
    if (!search) continue;
    const [{ n }] = await query(sql`SELECT COUNT(*) AS n FROM Email_Configuration
      WHERE Record_Type = CAST(${recordType} AS varchar(100))
        AND CHARINDEX(CAST(${search} AS varchar(500)), ${sql.raw(column)}) > 0`);
    const list = await listShipments(key, { mode: 'param', ...base, paramField: field, search });
    check(`${recordType} > search > ${field}`, list.total === n, `list ${list.total}, database ${n}`);
  }
  console.log(`${recordType} > 93 days and the search fields checked`);
  return { jobs, lists };
}

async function checkDashboard(imports, exports) {
  const counts = Object.fromEntries((await query(countsSql())).map((row) => [row.reference, Number(row.value)]));
  const on = ({ jobs }, field, day) => jobs.filter((job) => job[field] === day).length;
  const expected = {
    count1lbl: ['Bill Of Entry', on(imports, 'be', today)],
    count2lbl: ['Yesterday BOE', on(imports, 'be', daysAgo(1))],
    count3lbl: ['Shipping Bill', on(exports, 'be', today)],
    count4lbl: ['Yesterday SB', on(exports, 'be', daysAgo(1))],
    count6lbl: ["Today's Gatepass", on(imports, 'gp', today)],
    count18lbl: ['Release pending Import', imports.lists.pending.total],
    count19lbl: ['Release pending Export', exports.lists.pending.total],
  };
  for (const [key, [label, value]] of Object.entries(expected))
    check(`Dashboard > ${label}`, counts[key] === value, `card ${counts[key]}, list ${value}`);
  const { release } = await getPending({ force: true });
  check('Analytics > Release pending', release.total === imports.lists.pending.total, `chart ${release.total}`);
  console.log('Dashboard cards and the Analytics chart checked');
}

try {
  await ensureDatabase();
  console.log(`Checking the lists on ${databaseLabel()} (reads only)`);
  const imports = await checkType('import', 'Import');
  const exports = await checkType('export', 'Export');
  await checkDashboard(imports, exports);
  console.log(failed ? `\n${failed} WRONG, ${passed} right` : `\nAll ${passed} checks are right`);
  process.exitCode = failed ? 1 : 0;
} catch (error) {
  console.error(`Check stopped: ${error.cause?.message || error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
