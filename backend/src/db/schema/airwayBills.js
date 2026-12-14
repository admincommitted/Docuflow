// Airway bills (AWB) and their parts.
import {
  mssqlTable,
  bigint,
  varchar,
  nvarchar,
  decimal,
  int,
  datetime,
  bit,
  date,
  primaryKey,
  foreignKey,
  index,
} from 'drizzle-orm/mssql-core';
import { sql } from 'drizzle-orm';

export const airwayBill = mssqlTable(
  'AirwayBill',
  {
    awbId: bigint('AwbId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbNo: varchar('AwbNo', { length: 20 }).notNull(),
    hawbNo: varchar('HawbNo', { length: 20 }),
    airwayBillType: varchar('AirwayBillType', { length: 20 }),
    handlingInfo: nvarchar('HandlingInfo', { length: 500 }),
    natureAndQuantity: nvarchar('NatureAndQuantity', { length: 500 }),
    remark: nvarchar('Remark', { length: 500 }),
    dimensionFor: varchar('DimensionFor', { length: 20 }),
    airwayBillDate: date('AirwayBillDate', { mode: 'string' }),
    csrDate: date('CsrDate', { mode: 'string' }),
    clearanceDate: date('ClearanceDate', { mode: 'string' }),
    executedDate: date('ExecutedDate', { mode: 'string' }),
    createdBy: varchar('CreatedBy', { length: 100 }),
    created: datetime('Created', { mode: 'string' }).default(sql`dateadd(minute,(330),getutcdate())`),
    updatedBy: varchar('UpdatedBy', { length: 100 }),
    updated: datetime('Updated', { mode: 'string' }),
    status: bit('Status'),
    airwayBillStockId: bigint('AirwayBillStockId', { mode: 'number' }),
  },
  (table) => [
    primaryKey({ columns: [table.awbId], name: 'PK__AirwayBi__02FC0D39BD8F1463' }),
    foreignKey({
      columns: [table.airwayBillStockId],
      foreignColumns: [airwayBillStock.id],
      name: 'FK_AirwayBill_AirwayBillStock',
    }),
    index('IX_AirwayBill_AwbNo').on(table.awbNo),
  ],
);

export const airwayBillChargeDeclaration = mssqlTable(
  'AirwayBillChargeDeclaration',
  {
    chargeDeclId: bigint('ChargeDeclId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    currency: varchar('Currency', { length: 10 }),
    chgsCode: varchar('ChgsCode', { length: 10 }),
    wtValPc: varchar('WtValPc', { length: 10 }),
    otherPc: varchar('OtherPc', { length: 10 }),
    declaredValueForCarriage: varchar('DeclaredValueForCarriage', { length: 10 }),
    declaredValueForCustoms: varchar('DeclaredValueForCustoms', { length: 10 }),
    insuranceAmount: varchar('InsuranceAmount', { length: 10 }),
  },
  (table) => [
    primaryKey({ columns: [table.chargeDeclId], name: 'PK__AirwayBi__41DE9AA541AFE132' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBChargeDecl',
    }).onDelete('cascade'),
  ],
);

export const airwayBillCommodity = mssqlTable(
  'AirwayBillCommodity',
  {
    commodityId: bigint('CommodityId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    commodityCode: varchar('CommodityCode', { length: 20 }),
    commodityName: nvarchar('CommodityName', { length: 200 }),
    pkgs: int('Pkgs'),
    grossWt: decimal('GrossWt', { precision: 18, scale: 3 }),
    chargeableWt: decimal('ChargeableWt', { precision: 18, scale: 3 }),
  },
  (table) => [
    primaryKey({ columns: [table.commodityId], name: 'PK__AirwayBi__5C5A913AFB76D26B' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBCommodity',
    }).onDelete('cascade'),
  ],
);

export const airwayBillDimension = mssqlTable(
  'AirwayBillDimension',
  {
    dimensionId: bigint('DimensionId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    length: decimal('Length', { precision: 18, scale: 2 }),
    width: decimal('Width', { precision: 18, scale: 2 }),
    height: decimal('Height', { precision: 18, scale: 2 }),
    pkgs: int('Pkgs'),
    unit: varchar('Unit', { length: 10 }),
  },
  (table) => [
    primaryKey({ columns: [table.dimensionId], name: 'PK__AirwayBi__1F7D4F1125A0A36F' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBDimension',
    }).onDelete('cascade'),
  ],
);

export const airwayBillDueAgentCharges = mssqlTable(
  'AirwayBillDueAgentCharges',
  {
    agentChargeId: bigint('AgentChargeId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    chargeId: nvarchar('ChargeId', { length: 200 }),
    chargeName: nvarchar('ChargeName', { length: 200 }),
    selfAmt: decimal('SelfAmt', { precision: 18, scale: 2 }),
    subAgtAmt: decimal('SubAgtAmt', { precision: 18, scale: 2 }),
    tieUpAmt: decimal('TieUpAmt', { precision: 18, scale: 2 }),
    iataAmt: decimal('IataAmt', { precision: 18, scale: 2 }),
    sTax: decimal('STax', { precision: 18, scale: 2 }),
    eCess: decimal('ECess', { precision: 18, scale: 2 }),
    hCess: decimal('HCess', { precision: 18, scale: 2 }),
    sbCess: decimal('SBCess', { precision: 18, scale: 2 }),
    kkc: decimal('KKC', { precision: 18, scale: 2 }),
    rate: decimal('Rate', { precision: 18, scale: 2 }),
    amount: decimal('Amount', { precision: 18, scale: 2 }),
    billAmt: decimal('BillAmt', { precision: 18, scale: 2 }),
    pc: varchar('Pc', { length: 5 }),
  },
  (table) => [
    primaryKey({ columns: [table.agentChargeId], name: 'PK__AirwayBi__634F1E217A6AB8D4' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBAgentCharge',
    }).onDelete('cascade'),
  ],
);

export const airwayBillDueCarrierCharges = mssqlTable(
  'AirwayBillDueCarrierCharges',
  {
    carrierChargeId: bigint('CarrierChargeId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    code: varchar('Code', { length: 200 }),
    description: nvarchar('Description', { length: 200 }),
    rate: decimal('Rate', { precision: 18, scale: 2 }),
    amount: decimal('Amount', { precision: 18, scale: 2 }),
    csrAmount: decimal('CsrAmount', { precision: 18, scale: 2 }),
    pc: varchar('Pc', { length: 5 }),
  },
  (table) => [
    primaryKey({ columns: [table.carrierChargeId], name: 'PK__AirwayBi__3C30CCEF77622F29' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBCarrierCharge',
    }).onDelete('cascade'),
  ],
);

export const airwayBillHandlingCode = mssqlTable(
  'AirwayBillHandlingCode',
  {
    handlingId: bigint('HandlingId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    code: varchar('Code', { length: 20 }),
    description: nvarchar('Description', { length: 200 }),
  },
  (table) => [
    primaryKey({ columns: [table.handlingId], name: 'PK__AirwayBi__EE9CB77DB3D4688C' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBHandling',
    }).onDelete('cascade'),
  ],
);

export const airwayBillHsCode = mssqlTable(
  'AirwayBillHsCode',
  {
    hsId: bigint('HsId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    hsCode: varchar('HsCode', { length: 20 }),
  },
  (table) => [
    primaryKey({ columns: [table.hsId], name: 'PK__AirwayBi__6633CE4584302C27' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBHsCode',
    }).onDelete('cascade'),
  ],
);

export const airwayBillParty = mssqlTable(
  'AirwayBillParty',
  {
    partyId: bigint('PartyId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    partyType: varchar('PartyType', { length: 20 }).notNull(),
    name: nvarchar('Name', { length: 200 }),
    address: nvarchar('Address', { length: 500 }),
    city: nvarchar('City', { length: 100 }),
    zip: nvarchar('Zip', { length: 20 }),
    country: nvarchar('Country', { length: 100 }),
    isSelf: bit('IsSelf').default(false),
    sameAsConsignee: bit('SameAsConsignee').default(false),
    agentCode: varchar('AgentCode', { length: 50 }),
    agentPlace: varchar('AgentPlace', { length: 100 }),
    accountInfo: varchar('AccountInfo', { length: 200 }),
    documents: varchar('Documents', { length: 100 }),
    eoriNo: varchar('EoriNo', { length: 50 }),
  },
  (table) => [
    primaryKey({ columns: [table.partyId], name: 'PK__AirwayBi__1640CD3314A7E822' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBParty',
    }).onDelete('cascade'),
    index('IX_AWBParty_AwbId').on(table.awbId),
  ],
);

export const airwayBillPrepaidCollect = mssqlTable(
  'AirwayBillPrepaidCollect',
  {
    pcId: bigint('PcId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    chargeType: varchar('ChargeType', { length: 10 }),
    weightCharge: decimal('WeightCharge', { precision: 18, scale: 2 }),
    valuationCharge: decimal('ValuationCharge', { precision: 18, scale: 2 }),
    tax: decimal('Tax', { precision: 18, scale: 2 }),
    totalDueAgent: decimal('TotalDueAgent', { precision: 18, scale: 2 }),
    totalDueCarrier: decimal('TotalDueCarrier', { precision: 18, scale: 2 }),
    total: decimal('Total', { precision: 18, scale: 2 }),
  },
  (table) => [
    primaryKey({ columns: [table.pcId], name: 'PK__AirwayBi__A042CC7528B3B0B8' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBPC',
    }).onDelete('cascade'),
  ],
);

export const airwayBillPrintSetting = mssqlTable(
  'AirwayBillPrintSetting',
  {
    printSettingId: bigint('PrintSettingId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    issuingCarrierAgentName: nvarchar('IssuingCarrierAgentName', { length: 200 }),
    issuingCarrierAgentCity: nvarchar('IssuingCarrierAgentCity', { length: 100 }),
    agentIATACode: varchar('AgentIATACode', { length: 50 }),
    portOfLoadingCode: varchar('PortOfLoadingCode', { length: 10 }),
    carrierAgentOption: varchar('CarrierAgentOption', { length: 20 }),
    printDestinationCodeWithName: bit('PrintDestinationCodeWithName').default(false),
    destinationPortType: varchar('DestinationPortType', { length: 20 }),
    destinationAirport: varchar('DestinationAirport', { length: 100 }),
    shipperAgentNameOption: varchar('ShipperAgentNameOption', { length: 20 }),
    shipperAgentCustomName: nvarchar('ShipperAgentCustomName', { length: 200 }),
    agentAccountOption: varchar('AgentAccountOption', { length: 20 }),
    agentAccountNumber: varchar('AgentAccountNumber', { length: 100 }),
    printSaidToContain: bit('PrintSaidToContain').default(false),
    shipperPrintPhone: bit('ShipperPrintPhone').default(false),
    shipperPrintFax: bit('ShipperPrintFax').default(false),
    shipperPrintEmail: bit('ShipperPrintEmail').default(false),
    consigneePrintPhone: bit('ConsigneePrintPhone').default(false),
    consigneePrintFax: bit('ConsigneePrintFax').default(false),
    consigneePrintEmail: bit('ConsigneePrintEmail').default(false),
    notifyPrintPhone: bit('NotifyPrintPhone').default(false),
    notifyPrintFax: bit('NotifyPrintFax').default(false),
    notifyPrintEmail: bit('NotifyPrintEmail').default(false),
    editShipperEnabled: bit('EditShipperEnabled').default(false),
    editShipperName: nvarchar('EditShipperName', { length: 200 }),
    editShipperAddressEnabled: bit('EditShipperAddressEnabled').default(false),
    editShipperAddress: nvarchar('EditShipperAddress', { length: 500 }),
    editConsigneeEnabled: bit('EditConsigneeEnabled').default(false),
    editConsigneeName: nvarchar('EditConsigneeName', { length: 200 }),
    editConsigneeAddressEnabled: bit('EditConsigneeAddressEnabled').default(false),
    editConsigneeAddress: nvarchar('EditConsigneeAddress', { length: 500 }),
    editNotify1Enabled: bit('EditNotify1Enabled').default(false),
    editNotify1Name: nvarchar('EditNotify1Name', { length: 200 }),
    editNotify1AddressEnabled: bit('EditNotify1AddressEnabled').default(false),
    editNotify1Address: nvarchar('EditNotify1Address', { length: 500 }),
    editNotify2Enabled: bit('EditNotify2Enabled').default(false),
    editNotify2Name: nvarchar('EditNotify2Name', { length: 200 }),
    editNotify2AddressEnabled: bit('EditNotify2AddressEnabled').default(false),
    editNotify2Address: nvarchar('EditNotify2Address', { length: 500 }),
    chargesCodeOption: varchar('ChargesCodeOption', { length: 50 }),
    otherChargesOption: varchar('OtherChargesOption', { length: 50 }),
    notifyOption: varchar('NotifyOption', { length: 50 }),
    printRemarksBelowRating: bit('PrintRemarksBelowRating').default(false),
    printVolumeWeightWithDimension: bit('PrintVolumeWeightWithDimension').default(false),
    asAgreedOption: varchar('AsAgreedOption', { length: 50 }),
    includeExecutedAt: bit('IncludeExecutedAt').default(false),
    printAWBNumber: bit('PrintAWBNumber').default(false),
    printThisHandlingInfo: bit('PrintThisHandlingInfo').default(false),
    customHandlingInfo: nvarchar('CustomHandlingInfo', { length: 500 }),
    printEAP: bit('PrintEAP').default(false),
    printEAW: bit('PrintEAW').default(false),
    dimensionOption: varchar('DimensionOption', { length: 50 }),
    originPortType: varchar('OriginPortType', { length: 20 }),
    originAirport: varchar('OriginAirport', { length: 100 }),
    hawbIssuedParty: nvarchar('HAWBIssuedParty', { length: 200 }),
    hawbIssuedCity: nvarchar('HAWBIssuedCity', { length: 100 }),
    createdBy: varchar('CreatedBy', { length: 100 }),
    created: datetime('Created', { mode: 'string' }).default(sql`dateadd(minute,(330),getutcdate())`),
    updatedBy: varchar('UpdatedBy', { length: 100 }),
    updated: datetime('Updated', { mode: 'string' }),
  },
  (table) => [
    primaryKey({ columns: [table.printSettingId], name: 'PK__AirwayBi__0DB8B8C8CF32A219' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBPrintSetting',
    }).onDelete('cascade'),
    index('IX_AWBPrintSetting_AwbId').on(table.awbId),
  ],
);

export const airwayBillRateDescription = mssqlTable(
  'AirwayBillRateDescription',
  {
    rateId: bigint('RateId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    noOfPkg: int('NoOfPkg'),
    grossWt: decimal('GrossWt', { precision: 18, scale: 3 }),
    kgLbs: varchar('KgLbs', { length: 5 }),
    rateClass: varchar('RateClass', { length: 10 }),
    commItemNo: varchar('CommItemNo', { length: 20 }),
    chargeableWt: decimal('ChargeableWt', { precision: 18, scale: 3 }),
    rateCharge: decimal('RateCharge', { precision: 18, scale: 2 }),
    totalFreight: decimal('TotalFreight', { precision: 18, scale: 2 }),
  },
  (table) => [
    primaryKey({ columns: [table.rateId], name: 'PK__AirwayBi__58A7CF5CF87CD3ED' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBRate',
    }).onDelete('cascade'),
    index('IX_AWBRate_AwbId').on(table.awbId),
  ],
);

export const airwayBillRouting = mssqlTable(
  'AirwayBillRouting',
  {
    routingId: bigint('RoutingId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    airportOfDeparture: varchar('AirportOfDeparture', { length: 250 }),
    airportOfDestination: varchar('AirportOfDestination', { length: 250 }),
    to1: varchar('To1', { length: 250 }),
    by1: varchar('By1', { length: 250 }),
    to2: varchar('To2', { length: 250 }),
    by2: varchar('By2', { length: 250 }),
    to3: varchar('To3', { length: 250 }),
    by3: varchar('By3', { length: 250 }),
    flightNo1: varchar('FlightNo1', { length: 20 }),
    flightDt1: date('FlightDt1', { mode: 'string' }),
    flightNo2: varchar('FlightNo2', { length: 20 }),
    flightDt2: date('FlightDt2', { mode: 'string' }),
    cto: varchar('Cto', { length: 250 }),
  },
  (table) => [
    primaryKey({ columns: [table.routingId], name: 'PK__AirwayBi__A763F8885522F043' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBRouting',
    }).onDelete('cascade'),
  ],
);

export const airwayBillShippingBill = mssqlTable(
  'AirwayBillShippingBill',
  {
    shippingBillId: bigint('ShippingBillId', { mode: 'number' }).identity({ seed: 1, increment: 1 }),
    awbId: bigint('AwbId', { mode: 'number' }).notNull(),
    sbNo: varchar('SbNo', { length: 50 }),
    hawbNo: varchar('HawbNo', { length: 50 }),
    pkgs: int('Pkgs'),
    grossWt: decimal('GrossWt', { precision: 18, scale: 3 }),
    chargeableWt: decimal('ChargeableWt', { precision: 18, scale: 3 }),
  },
  (table) => [
    primaryKey({ columns: [table.shippingBillId], name: 'PK__AirwayBi__659A6B328766D57B' }),
    foreignKey({
      columns: [table.awbId],
      foreignColumns: [airwayBill.awbId],
      name: 'FK_AWBShippingBill',
    }).onDelete('cascade'),
  ],
);

export const airwayBillStock = mssqlTable(
  'AirwayBillStock',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    stockDt: datetime({ mode: 'string' }),
    airlineName: varchar({ length: 250 }),
    airlineCode: varchar({ length: 10 }),
    airlineAirwayBillNo: varchar({ length: 8 }),
    airwayBillNo: varchar({ length: 50 }),
    airwayBillHouseNo: varchar({ length: 50 }),
    airwayBillSequenceNo: int(),
    airwayBillStatus: varchar({ length: 10 }),
    status: bit(),
    createdBy: varchar({ length: 100 }),
    created: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 100 }),
    updated: datetime({ mode: 'string' }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__AirwayBi__3213E83FFCD8E7D9' })],
);
