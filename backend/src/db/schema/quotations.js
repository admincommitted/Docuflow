// Quotations and their charges.
import { mssqlTable, bigint, varchar, decimal, int, datetime, bit, float, primaryKey } from 'drizzle-orm/mssql-core';

export const manifestQuotation = mssqlTable(
  'manifestQuotation',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    clientId: bigint({ mode: 'number' }),
    clientName: varchar({ length: 500 }),
    chargeId: int(),
    chargeName: varchar({ length: 500 }),
    chargeAmt: decimal({ precision: 18, scale: 2 }),
    remark: varchar({ length: 'max' }),
    applicablePer: varchar({ length: 100 }),
    applicablePort: varchar({ length: 'max' }),
    isDependable: bit().default(false),
    dependUpon: varchar({ length: 'max' }),
    isActive: bit().default(true),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__manifest__3213E83FD03DFFEA' })],
);

export const quotationMaster = mssqlTable(
  'quotationMaster',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    clientId: int(),
    quotCreated: datetime({ mode: 'string' }),
    quotValidUpto: datetime({ mode: 'string' }),
    shipmentType: varchar({ length: 10 }),
    status: bit(),
    created: datetime({ mode: 'string' }),
    createdBy: varchar({ length: 50 }),
    updated: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 50 }),
    shipmentMode: varchar({ length: 100 }),
    cargoTypeId: int(),
    cargoTypeName: varchar({ length: 100 }),
    containerType: varchar({ length: 5 }),
    containerSize: varchar({ length: 5 }),
    shipmentPort: varchar({ length: 'max' }),
    subClientId: int(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__quotatio__3213E83F876D83AC' })],
);

export const quotationMasterCharge = mssqlTable(
  'quotationMasterCharge',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    quotationMasterId: int(),
    chargeId: int(),
    chargeName: varchar({ length: 500 }),
    chargeAmt: float({ precision: 53 }),
    isAnyMiniAmt: bit(),
    miniAmt: float({ precision: 53 }),
    isAnyMiniPer: bit(),
    miniPer: float({ precision: 53 }),
    atWhichValue: varchar({ length: 50 }),
    narration: varchar({ length: 500 }),
    status: bit(),
    created: datetime({ mode: 'string' }),
    createdBy: varchar({ length: 50 }),
    updated: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 50 }),
    miniPerValue: float({ precision: 53 }),
    isThisMandCharge: bit(),
    isThisActualCharge: bit(),
    isSlab: bit(),
    slabType: varchar({ length: 25 }),
    blockSlabDependUpon: varchar({ length: 25 }),
    blockSlabRateCalculation: varchar({ length: 25 }),
    blockSlabSize: int(),
    dynamicSlabDependUpon: varchar({ length: 25 }),
    dynamicSlabCalculation: varchar({ length: 25 }),
    isAnyMaxAmt: bit(),
    maxAmt: float({ precision: 53 }),
    taxPercentage: float({ precision: 53 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__quotatio__3213E83F75EB3634' })],
);

export const quotationMasterChargeSlab = mssqlTable(
  'quotationMasterChargeSlab',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    quotationMasterId: int(),
    quotationMasterChargeId: int(),
    unitFrom: float({ precision: 53 }),
    unitTo: float({ precision: 53 }),
    amount: float({ precision: 53 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__quotatio__3213E83F54DD8540' })],
);
