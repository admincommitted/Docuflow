import ExcelJS from 'exceljs';
import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { showDateTime } from './warehouse.service.js';

// Old Warehouse_By_Date: finished cycles (status 0), filtered on the IN date for all three types. Here the date
// filter can seek (no CAST on the column), MAWB / HAWB come from a LEFT JOIN, and it is paged.

const execObjects = (query) => db.execute(query, 'objects');
export const EXPORT_LIMIT = 20000;

const likeText = (value) => `%${value.replace(/[[%_]/g, '[$&]')}%`;

function reportWhere({ from, to, type, search }) {
  const parts = [
    sql`w.status = 0`,
    sql`w.in_DateTime >= CAST(${from} AS date)`,
    sql`w.in_DateTime < DATEADD(DAY, 1, CAST(${to} AS date))`,
  ];
  if (type !== 'All') parts.push(sql`w.supply_Type = CAST(${type} AS varchar(10))`);
  if (search) {
    const pattern = sql`CAST(${likeText(search)} AS varchar(110))`;
    const columns = [
      sql`w.BE_Or_SE_No`,
      sql`w.consignee_shipper`,
      sql`w.agent_Name`,
      sql`w.transporter_Name`,
      sql`w.vehicle_No`,
      sql`ec.MAWB_NO`,
      sql`ec.HAWB_No`,
    ];
    parts.push(
      sql`(${sql.join(
        columns.map((column) => sql`${column} LIKE ${pattern}`),
        sql` OR `,
      )})`,
    );
  }
  return sql.join(parts, sql` AND `);
}

const FROM = sql`FROM Warehouse w
  LEFT JOIN Email_Configuration ec ON ec.Email_Configuration_Id = w.email_config_id AND ec.BE_Or_SE_No = w.BE_Or_SE_No`;

const COLUMNS = sql`
  w.id, w.email_config_id AS shipmentId, w.BE_Or_SE_No AS beNo, ec.MAWB_NO AS mawbNo, LEFT(ec.HAWB_No, 200) AS hawbNo,
  w.supply_Type AS supplyType, w.supply_Mode AS supplyMode, w.consignee_shipper AS consigneeShipper,
  w.agent_Name AS agentName, CONVERT(varchar(16), w.in_DateTime, 120) AS inDateTime,
  CONVERT(varchar(16), w.out_DateTime, 120) AS outDateTime, w.mode_Transport AS modeTransport,
  w.transporter_Name AS transporterName, w.vehicle_No AS vehicleNo, w.driver_Name AS driverName,
  w.driver_Mob AS driverMob, w.nosBox`;

const shapeRow = (row) => ({
  ...row,
  id: Number(row.id),
  shipmentId: row.shipmentId == null ? null : Number(row.shipmentId),
});

export async function report(filters) {
  const { page, pageSize } = filters;
  const where = reportWhere(filters);
  const [rows, [totals]] = await Promise.all([
    execObjects(sql`
      SELECT ${COLUMNS} ${FROM}
      WHERE ${where}
      ORDER BY w.id DESC
      OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`),
    execObjects(sql`SELECT COUNT(*) AS total, SUM(TRY_CAST(w.nosBox AS int)) AS totalBoxes ${FROM} WHERE ${where}`),
  ]);
  return { rows: rows.map(shapeRow), total: totals.total, totalBoxes: totals.totalBoxes ?? 0, page, pageSize };
}

const EXCEL_COLUMNS = [
  ['BE or SB', 'beNo', 12],
  ['MAWB No', 'mawbNo', 16],
  ['HAWB No', 'hawbNo', 16],
  ['Supply Type', 'supplyType', 11],
  ['Supply Mode', 'supplyMode', 12],
  ['Consignee or Shipper', 'consigneeShipper', 32],
  ['Agent Name', 'agentName', 32],
  ['In Date', (row) => showDateTime(row.inDateTime), 17],
  ['Out Date', (row) => showDateTime(row.outDateTime), 17],
  ['Trans. Mode', 'modeTransport', 13],
  ['Trans. Name', 'transporterName', 24],
  ['Vehicle No.', 'vehicleNo', 14],
  ['Driver Name', 'driverName', 20],
  ['Driver Mobile', 'driverMob', 14],
  ['No. of Box', (row) => (/^\d+$/.test(row.nosBox || '') ? Number(row.nosBox) : row.nosBox), 10],
];

/** Every row of the filter (up to EXPORT_LIMIT), as an .xlsx buffer. */
export async function exportReport(filters) {
  const rows = await execObjects(sql`
    SELECT TOP (${EXPORT_LIMIT + 1}) ${COLUMNS} ${FROM}
    WHERE ${reportWhere(filters)}
    ORDER BY w.id DESC`);
  const capped = rows.length > EXPORT_LIMIT;
  const shown = rows.slice(0, EXPORT_LIMIT);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Warehouse Report');
  sheet.columns = EXCEL_COLUMNS.map(([header, , width]) => ({ header, width }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of shown) {
    sheet.addRow(EXCEL_COLUMNS.map(([, value]) => (typeof value === 'function' ? value(row) : row[value]) ?? ''));
  }
  if (capped) {
    sheet.addRow([]);
    sheet.addRow([
      `Only the first ${EXPORT_LIMIT.toLocaleString('en-IN')} rows are in this file. Narrow the filters.`,
    ]).font = { bold: true, color: { argb: 'FFC00000' } };
  }
  return { buffer: await workbook.xlsx.writeBuffer(), count: shown.length, capped };
}
