// Warehouse.
import { mssqlTable, bigint, varchar, datetime, bit, primaryKey } from 'drizzle-orm/mssql-core';

export const warehouse = mssqlTable(
  'Warehouse',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    emailConfigId: bigint('email_config_id', { mode: 'number' }),
    beOrSENo: varchar('BE_Or_SE_No', { length: 100 }),
    supplyType: varchar('supply_Type', { length: 100 }),
    supplyMode: varchar('supply_Mode', { length: 100 }),
    consigneeShipper: varchar('consignee_shipper', { length: 100 }),
    agentName: varchar('agent_Name', { length: 100 }),
    modeTransport: varchar('mode_Transport', { length: 100 }),
    transporterName: varchar('transporter_Name', { length: 100 }),
    vehicleNo: varchar('vehicle_No', { length: 100 }),
    driverName: varchar('driver_Name', { length: 100 }),
    driverMob: varchar('driver_Mob', { length: 100 }),
    nosBox: varchar({ length: 100 }),
    inDateTime: datetime('in_DateTime', { mode: 'string' }),
    outDateTime: datetime('out_DateTime', { mode: 'string' }),
    createdBy: varchar('created_By', { length: 100 }),
    created: datetime({ mode: 'string' }),
    status: bit(),
    shipType: varchar({ length: 100 }),
    description: varchar({ length: 'max' }),
    remark: varchar({ length: 'max' }),
    isUpdated: bit(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__Warehous__3213E83FC4793CF2' })],
);
