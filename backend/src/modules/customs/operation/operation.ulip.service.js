import { env } from '../../../config/env.js';
import { ApiError, BadRequestError } from '../../../core/http/index.js';
import { shipmentKeys } from './operation.actions.service.js';

// The tracking buttons of the old "Update Email Info" window: LDB, ACMES, ICEGATE 02 and ICEGATE 09 on ULIP.
// They only ask ULIP and show the answer; nothing is saved. Export has ACMES only, like the old app.

const TIMEOUT_MS = 40000;
const TOKEN_MS = 23 * 60 * 60 * 1000; // ULIP gives a login for 24 hours
const UNREACHABLE = 'The tracking service is not answering. Please try again in a minute.';

let login = null; // { until, token: Promise }

async function post(path, body, token) {
  try {
    return await fetch(new URL(path, env.ulip.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`[ULIP] ${path}: ${error.cause?.code || error.name}`);
    throw new ApiError(502, UNREACHABLE);
  }
}

async function signIn() {
  const response = await post('user/login', { username: env.ulip.username, password: env.ulip.password });
  const token = response.ok ? (await response.json().catch(() => null))?.response?.id : null;
  if (token) return token;
  console.error(`[ULIP] login refused (${response.status})`);
  throw new ApiError(502, 'The tracking service refused the login. Please tell the admin.');
}

function tokenOf() {
  if (login && login.until > Date.now()) return login.token;
  const fresh = { until: Date.now() + TOKEN_MS, token: signIn() };
  login = fresh;
  fresh.token.catch(() => {
    if (login === fresh) login = null;
  });
  return fresh.token;
}

/** The data part of a ULIP answer. ULIP answers 200 with its own error text when it finds nothing. */
async function ask(path, body) {
  if (!env.ulip.username || !env.ulip.password) throw new ApiError(503, 'Tracking is not set up yet.');
  let response = await post(path, body, await tokenOf());
  if (response.status === 401 || response.status === 403) {
    login = null; // the login ended early: once more with a new one
    response = await post(path, body, await tokenOf());
  }
  if (!response.ok) {
    console.error(`[ULIP] ${path}: HTTP ${response.status}`);
    throw new ApiError(502, UNREACHABLE);
  }
  const answer = (await response.json().catch(() => null))?.response?.[0];
  if (answer?.responseStatus === 'SUCCESS' && answer.response) return { data: answer.response };
  const message = answer?.response?.errMsg || answer?.message;
  return { data: null, message: typeof message === 'string' && message ? message.slice(0, 300) : 'No data found' };
}

const listOf = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const cell = (value) => (value === null || value === undefined || typeof value === 'object' ? '' : String(value));
const dayOf = (text) => cell(text).replace(/^(\d{2})(\d{2})(\d{4})$/, '$1-$2-$3');

/** columns: [[heading, field or (row) => value]] -> { title, columns, rows } for a plain table on the screen */
const section = (title, columns, rows) => ({
  title,
  columns: columns.map(([heading]) => heading),
  rows: listOf(rows).map((row) =>
    columns.map(([, field]) => (typeof field === 'function' ? field(row) : cell(row[field]))),
  ),
});

const SECTIONS = {
  ldb: (data) => [
    section(
      'Tracking',
      [
        ['Serial no', 'serialno'],
        ['Event', 'eventname'],
        ['Location', 'currentlocation'],
        ['Date time (IST)', 'timestamptimezone'],
        ['Transport mode', 'transportmode'],
        ['Type', 'type'],
        ['Empty?', 'isempty'],
      ],
      listOf(data.eximContainerTrail?.trackLog).toReversed(), // the latest place first
    ),
  ],
  'acmes-import': ({ ImportTrackingData: data = {} }) => [
    section(
      'AWB',
      [
        ['AWB no', 'AwbNo'],
        ['HAWB no', 'HawbNo'],
        ['Arrived pkg', 'ArrivedPackages'],
        ['Arrived wt', 'ArrivedWeight'],
        ['Chargeable wt', 'ChargeableWeight'],
        ['Damaged pkg', 'DamagedPackages'],
      ],
      listOf(data?.AWB_DETAILS).filter((row) => row.AwbNo),
    ),
    section(
      'IGM',
      [
        ['IGM no', 'IgmNo'],
        ['IGM year', 'IgmYear'],
        ['Flight no', 'FlightNo'],
        ['Flight date', 'FlightDate'],
        ['Segregation date', 'SegregationDate'],
        ['Segregation status', 'SegregationStatus'],
        ['ATA', 'ATA'],
      ],
      data?.IGM_DETAILS,
    ),
    section(
      'Delivery order',
      [
        ['Issued by', 'DOIssuedBy'],
        ['DO date', 'DODate'],
        ['HAWB no', 'HawbNo'],
        ['Issued to', 'DOIssuedTo'],
      ],
      data?.DO_DETAILS,
    ),
    section(
      'Gatepass',
      [
        ['Gatepass no', 'GatePassNo'],
        ['Delivery pkg', 'DeliveryPackages'],
        ['Generated on', 'GeneratedOn'],
        ['Status', 'DocStatus'],
      ],
      data?.GP_DETAILS,
    ),
    section(
      'Location',
      [
        ['Location', 'Location'],
        ['Date', 'Date'],
        ['Status', 'Status'],
      ],
      data?.LOC_DETAILS,
    ),
  ],
  'acmes-export': ({ ExportTrackingData: data = {} }) => [
    section(
      'AWB',
      [
        ['Destination', 'Destination'],
        ['Packages', 'Packages'],
        ['Gross wt', 'GrossWeight'],
        ['Chargeable wt', 'ChargeableWeight'],
        ['TDG', 'TDGDateTime'],
        ['BAG', 'BAGDateTime'],
        ['Gatepass', 'GatePassDateTime'],
        ['Handover', 'HandOverDateTime'],
      ],
      data?.AWB,
    ),
    section(
      'X-ray',
      [
        ['Date', 'XRayDate'],
        ['Machine', 'XRayMachine'],
        ['By', 'XRayBy'],
      ],
      data?.XRAY_DETAILS,
    ),
    section(
      'ULD',
      [
        ['ULD no', 'ULDNo'],
        ['Type', 'ULDType'],
        ['Status', 'Status'],
        ['Flight no', 'FlightNo'],
        ['Flight date', 'FlightDate'],
      ],
      data?.ULD_DETAILS,
    ),
    section(
      'EGM',
      [
        ['EGM no', 'EGMNo'],
        ['EGM year', 'EGMYear'],
        ['Flight no', 'FlightNo'],
        ['Flight date', 'FlightDate'],
        ['ATD', 'ATD'],
        ['Commodity', 'Commodity'],
        ['Packages', 'Packages'],
        ['Gross wt', 'GrossWeight'],
      ],
      data?.EGM_DETAILS,
    ),
  ],
  icegate02: (data) => [
    section(
      'BOE details',
      [
        ['IMO code', 'imoCode'],
        ['Containers', 'containerNo'],
        ['Unit of qty', 'unitOfQt'],
        ['IGM date', (row) => dayOf(row.igmDt)],
        ['Nature of cargo', 'natureOfCargo'],
        ['Origin', 'countryOrig'],
        ['Gross wt', 'grossWt'],
        ['Packages', 'totNoPkg'],
      ],
      data.boeDetails,
    ),
  ],
  icegate09: (data) => [
    section(
      'IGM details',
      [
        ['MAWB', 'mawbNumber'],
        ['IGM rtn', 'igmRtn'],
        ['IGM date', 'igmDate'],
        ['Flight no', 'flightNumber'],
        ['Flight date', 'flightDate'],
        ['Packages', 'totalPackage'],
        ['Gross wt', 'grossWeight'],
        ['Location', 'custSite'],
        ['Date of integration', 'dateOfIntegration'],
        ['Status', 'status'],
        ['Remark', 'remarks'],
      ],
      data,
    ),
  ],
};

const digitsOf = (mawb) => (mawb || '').replace(/[\s-]/g, '');

function needMawb(mawb, pattern, message) {
  const digits = digitsOf(mawb);
  if (!pattern.test(digits)) throw new BadRequestError(message);
  return digits;
}

/** ULIP path and question of one button; the numbers come from the window, so unsaved changes count (as before). */
const QUESTIONS = {
  ldb: ({ containerNo }) => {
    if (!/^[a-z0-9]{8,11}$/i.test(containerNo || ''))
      throw new BadRequestError('Enter a container no of 8 to 11 letters and digits.');
    return ['LDB/01', { containerNumber: containerNo.toUpperCase() }];
  },
  acmes: ({ mawbNo, hawbNo }, recordType) => {
    const awbnumber = needMawb(mawbNo, /^\d{11}$/, 'The MAWB no must have 11 digits.');
    if (recordType === 'export') return ['ACMES/01', { awbnumber }];
    if (hawbNo && !/^[a-z0-9]{1,20}$/i.test(hawbNo))
      throw new BadRequestError('The HAWB no can have only letters and digits, 20 at most.');
    return ['ACMES/02', { awbnumber, hawb: hawbNo || '' }];
  },
  icegate02: (_, __, { beNo, beDate }) => ['ICEGATE/02', { beNo, beDt: String(beDate || '').replaceAll('-', '') }],
  icegate09: ({ mawbNo, portCode }) => {
    const mawbNumber = needMawb(mawbNo, /^\d{1,20}$/, 'The MAWB no must have only digits.');
    if (portCode && !/^[a-z0-9]{6}$/i.test(portCode))
      throw new BadRequestError('The port code must have 6 letters and digits.');
    return ['ICEGATE/09', { mawbNumber, custSite: portCode || '' }];
  },
};

export const TRACK_SOURCES = Object.keys(QUESTIONS);

/** { sections: [{ title, columns, rows }], message } - message says why when there is nothing to show. */
export async function trackShipment(recordType, id, source, numbers) {
  if (recordType === 'export' && source !== 'acmes') throw new BadRequestError('Only ACMES works for Export.');
  const keys = await shipmentKeys(recordType, id);
  const { data, message } = await ask(...QUESTIONS[source](numbers, recordType, keys));
  if (!data) return { sections: [], message };
  const sections = SECTIONS[source === 'acmes' ? `acmes-${recordType}` : source](data).filter(
    ({ rows }) => rows.length,
  );
  return { sections, message: sections.length ? null : 'No data found' };
}
