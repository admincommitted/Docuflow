// Tracking data from customs / airport (IGM, EGM, gatepass, ULIP).
import {
  mssqlTable,
  bigint,
  varchar,
  nvarchar,
  decimal,
  int,
  datetime,
  bit,
  primaryKey,
  uniqueIndex,
} from 'drizzle-orm/mssql-core';

export const cthMaster = mssqlTable(
  'cthMaster',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    importerExporterName: varchar('importer_Exporter_Name', { length: 100 }),
    supplierName: varchar('supplier_name', { length: 100 }),
    beOrSeNo: varchar('be_or_se_no', { length: 100 }),
    beOrSeDate: varchar('be_or_se_date', { length: 100 }),
    invoiceNo: varchar('invoice_no', { length: 100 }),
    invoiceDate: varchar('invoice_date', { length: 100 }),
    itemNo: varchar('item_no', { length: 100 }),
    itemQty: varchar('item_qty', { length: 100 }),
    itemUnitPrice: varchar('item_unit_price', { length: 100 }),
    itemDescription: varchar('item_description', { length: 'max' }),
    cthItem: varchar('cth_item', { length: 100 }),
    bcdRate: varchar('bcd_rate', { length: 100 }),
    gstRate: varchar('gst_rate', { length: 100 }),
    createdBy: varchar({ length: 100 }),
    created: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 100 }),
    updated: datetime({ mode: 'string' }),
    status: bit(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__cthMaste__3213E83F5B4DC766' })],
);

export const doDETAILS = mssqlTable(
  'DO_DETAILS',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    doIssuedBy: varchar('DOIssuedBy', { length: 100 }),
    doDate: varchar('DODate', { length: 50 }),
    hawbNo: varchar('HawbNo', { length: 50 }),
    doIssuedTo: varchar('DOIssuedTo', { length: 100 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__DO_DETAI__3214EC0736FB06E5' })],
);

export const egmDetails = mssqlTable(
  'EGMDetails',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    egmNo: varchar('EGMNo', { length: 50 }),
    egmYear: varchar('EGMYear', { length: 50 }),
    flightNo: varchar('FlightNo', { length: 50 }),
    flightDate: varchar('FlightDate', { length: 50 }),
    atd: varchar('ATD', { length: 50 }),
    commodity: varchar('Commodity', { length: 50 }),
    packages: varchar('Packages', { length: 50 }),
    grossWeight: varchar('GrossWeight', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__EGMDetai__3214EC07BE7AAAD8' })],
);

export const exportTrackingData = mssqlTable(
  'ExportTrackingData',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    destination: varchar('Destination', { length: 50 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    packages: varchar('Packages', { length: 50 }),
    grossWeight: varchar('GrossWeight', { length: 50 }),
    chargeableWeight: varchar('ChargeableWeight', { length: 50 }),
    tdgDateTime: varchar('TDGDateTime', { length: 50 }),
    bagDateTime: varchar('BAGDateTime', { length: 50 }),
    gatePassDateTime: varchar('GatePassDateTime', { length: 50 }),
    handOverDateTime: varchar('HandOverDateTime', { length: 50 }),
    leoDate: varchar('LeoDate', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__ExportTr__3214EC0720B282EC' })],
);

export const gpDETAILS = mssqlTable(
  'GP_DETAILS',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    gatePassNo: varchar('GatePassNo', { length: 50 }),
    deliveryPackages: varchar('DeliveryPackages', { length: 50 }),
    generatedOn: varchar('GeneratedOn', { length: 50 }),
    docStatus: varchar('DocStatus', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__GP_DETAI__3214EC079E898C39' })],
);

export const igmDETAILS = mssqlTable(
  'IGM_DETAILS',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    igmNo: varchar('IgmNo', { length: 50 }),
    igmYear: varchar('IgmYear', { length: 50 }),
    flightNo: varchar('FlightNo', { length: 50 }),
    flightDate: varchar('FlightDate', { length: 50 }),
    segregationDate: varchar('SegregationDate', { length: 50 }),
    segregationStatus: varchar('SegregationStatus', { length: 50 }),
    ata: varchar('ATA', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__IGM_DETA__3214EC073F47E618' })],
);

export const importTrackingData = mssqlTable(
  'ImportTrackingData',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    igmNo: varchar('IgmNo', { length: 50 }),
    igmYear: varchar('IgmYear', { length: 50 }),
    awbNo: varchar('AwbNo', { length: 50 }),
    hawbNo: varchar('HawbNo', { length: 50 }),
    arrivedPackages: varchar('ArrivedPackages', { length: 50 }),
    arrivedWeight: varchar('ArrivedWeight', { length: 50 }),
    chargeableWeight: varchar('ChargeableWeight', { length: 50 }),
    damagedPackages: varchar('DamagedPackages', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__ImportTr__3214EC078C9F7A3F' })],
);

export const manifestArchiveDB = mssqlTable(
  'ManifestArchiveDB',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    archiveTime: datetime('ArchiveTime', { mode: 'string' }),
    status: bit('Status').default(false).notNull(),
    mawbNo: nvarchar('MawbNo', { length: 100 }),
    hawbNo: nvarchar('HawbNo', { length: 100 }),
    dest: nvarchar('Dest', { length: 50 }),
    pkgs: int('Pkgs'),
    actWt: decimal('ActWt', { precision: 10, scale: 2 }),
    chrgWt: decimal('ChrgWt', { precision: 10, scale: 2 }),
    origin: nvarchar('Origin', { length: 50 }),
    shipperName: nvarchar('ShipperName', { length: 255 }),
    consigneeName: nvarchar('ConsigneeName', { length: 255 }),
    shipmentDate: nvarchar('ShipmentDate', { length: 50 }),
    createdBy: nvarchar('CreatedBy', { length: 100 }),
    shipperAddress1: nvarchar('ShipperAddress1', { length: 255 }),
    shipperAddress2: nvarchar('ShipperAddress2', { length: 255 }),
    shipperCity: nvarchar('ShipperCity', { length: 100 }),
    shipperPostalCode: nvarchar('ShipperPostalCode', { length: 20 }),
    shipperCountry: nvarchar('ShipperCountry', { length: 10 }),
    consigneeAddress1: nvarchar('ConsigneeAddress1', { length: 255 }),
    consigneeAddress2: nvarchar('ConsigneeAddress2', { length: 255 }),
    consigneeCity: nvarchar('ConsigneeCity', { length: 100 }),
    consigneePostalCode: nvarchar('ConsigneePostalCode', { length: 20 }),
    consigneeCountry: nvarchar('ConsigneeCountry', { length: 10 }),
    flightNo: nvarchar('FlightNo', { length: 255 }),
    flightDate: nvarchar('FlightDate', { length: 255 }),
    trackingNo: nvarchar('TrackingNo', { length: 100 }),
    contents: nvarchar('Contents', { length: 'max' }),
    currency: nvarchar('Currency', { length: 100 }),
    value: decimal('Value', { precision: 18, scale: 4 }),
    valueINR: decimal('ValueINR', { precision: 18, scale: 4 }),
    type: nvarchar('Type', { length: 100 }),
    billing: nvarchar('Billing', { length: 100 }),
    isMasterAmend: bit().default(false).notNull(),
    isHouseAmend: bit().default(false).notNull(),
    isWeightAmend: bit().default(false).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.id], name: 'PK_ManifestArchiveDB' }),
    uniqueIndex('IX_ManifestArchiveDB_MawbNo_HawbNo').on(table.mawbNo, table.hawbNo),
  ],
);

export const uldDetails = mssqlTable(
  'ULDDetails',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    uldNo: varchar('ULDNo', { length: 50 }),
    uldType: varchar('ULDType', { length: 50 }),
    status: varchar('Status', { length: 50 }),
    flightNo: varchar('FlightNo', { length: 50 }),
    flightDate: varchar('FlightDate', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__ULDDetai__3214EC074FD9F653' })],
);

export const ulipLdbTrackLog = mssqlTable(
  'UlipLdbTrackLog',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSeNo: nvarchar('be_or_se_no', { length: 50 }),
    beOrSeDate: nvarchar('be_or_se_date', { length: 50 }),
    serialno: nvarchar({ length: 50 }),
    eventname: nvarchar({ length: 100 }),
    currentlocation: nvarchar({ length: 255 }),
    division: nvarchar({ length: 100 }),
    timestamptimezone: nvarchar({ length: 50 }),
    timezoneabvr: nvarchar({ length: 20 }),
    latitude: nvarchar({ length: 50 }),
    longitude: nvarchar({ length: 50 }),
    containernumber: nvarchar({ length: 50 }),
    timeinms: nvarchar({ length: 50 }),
    transportmode: nvarchar({ length: 50 }),
    type: nvarchar({ length: 50 }),
    isempty: nvarchar({ length: 10 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__UlipLdbT__3213E83F6CB84C86' })],
);

export const xRayDetails = mssqlTable(
  'XRayDetails',
  {
    id: bigint('Id', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 50 }),
    beOrSEDate: varchar('BE_Or_SE_Date', { length: 50 }),
    xRayDate: varchar('XRayDate', { length: 50 }),
    xRayMachine: varchar('XRayMachine', { length: 50 }),
    xRayBy: varchar('XRayBy', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__XRayDeta__3214EC07D5D66170' })],
);
