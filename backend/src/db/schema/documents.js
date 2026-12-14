// Account, courier, HR and dispatch documents.
import { mssqlTable, bigint, varchar, int, datetime, bit, date, primaryKey } from 'drizzle-orm/mssql-core';

export const accountDocument = mssqlTable(
  'account_Document',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    clientName: varchar('client_Name', { length: 100 }),
    vendorName: varchar('vendor_Name', { length: 100 }),
    docketNo: varchar('docket_No', { length: 100 }),
    jvNo: varchar('jv_No', { length: 100 }),
    fileName: varchar({ length: 'max' }),
    fileUrl: varchar({ length: 'max' }),
    createdBy: varchar('created_by', { length: 100 }),
    created: datetime({ mode: 'string' }),
    updatedBy: varchar('updated_by', { length: 100 }),
    updated: datetime({ mode: 'string' }),
    status: bit(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__account___3213E83F07D8F599' })],
);

export const courierDocument = mssqlTable(
  'courier_Document',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    clientName: varchar('client_Name', { length: 100 }),
    docketNo: varchar('docket_No', { length: 100 }),
    awbNo: varchar('awb_No', { length: 100 }),
    fileName: varchar({ length: 'max' }),
    fileUrl: varchar({ length: 'max' }),
    createdBy: varchar('created_by', { length: 100 }),
    created: datetime({ mode: 'string' }),
    updatedBy: varchar('updated_by', { length: 100 }),
    updated: datetime({ mode: 'string' }),
    status: bit(),
    trackNo: varchar({ length: 100 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__courier___3213E83F1606066E' })],
);

export const dispatchDetail = mssqlTable(
  'dispatch_Detail',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    dispatchMode: varchar({ length: 100 }),
    dispatchNo: varchar({ length: 100 }),
    dispatchDate: datetime({ mode: 'string' }),
    beOrSENo: varchar('BE_or_SE_No', { length: 100 }),
    beOrSEDate: varchar('BE_or_SE_Date', { length: 100 }),
    docketNo: varchar('docket_No', { length: 100 }),
    clientType: varchar('client_Type', { length: 100 }),
    clientName: varchar('client_Name', { length: 100 }),
    clientAddress: varchar('client_Address', { length: 'max' }),
    handTOName: varchar('handTO_Name', { length: 100 }),
    handToDate: datetime('handTo_Date', { mode: 'string' }),
    handToRemark: varchar('handTo_Remark', { length: 'max' }),
    courierTOName: varchar('courierTO_Name', { length: 100 }),
    courierTONo: varchar('courierTO_No', { length: 100 }),
    courierToDate: datetime('courierTo_date', { mode: 'string' }),
    courierTORemark: varchar('courierTO_Remark', { length: 'max' }),
    emailToId: varchar('emailTo_Id', { length: 100 }),
    emailToDate: datetime('emailTo_Date', { mode: 'string' }),
    emailToRemark: varchar('emailTo_Remark', { length: 'max' }),
    status: bit(),
    createdBy: varchar({ length: 100 }),
    created: datetime({ mode: 'string' }),
    updated: varchar({ length: 100 }),
    updatedBy: varchar({ length: 100 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__dispatch__3213E83F63A6269F' })],
);

export const dispatchDetailsDocs = mssqlTable(
  'dispatch_Details_Docs',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    dispatchDetailsID: bigint({ mode: 'number' }),
    docuName: varchar({ length: 100 }),
    docuNo: varchar({ length: 100 }),
    docuDate: date({ mode: 'string' }),
    docuRemark: varchar({ length: 200 }),
    docuType: varchar({ length: 100 }),
    status: bit(),
    createdBy: varchar({ length: 100 }),
    created: datetime({ mode: 'string' }),
    updated: varchar({ length: 100 }),
    updatedBy: varchar({ length: 100 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__dispatch__3213E83F719CBFF9' })],
);

export const docsManagement = mssqlTable(
  'DocsManagement',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    docsName: varchar({ length: 100 }),
    docsNo: varchar({ length: 100 }),
    docsRefNo: varchar({ length: 100 }),
    issueTo: varchar({ length: 100 }),
    issueFrom: varchar({ length: 100 }),
    issueDate: datetime({ mode: 'string' }),
    expiryDate: datetime({ mode: 'string' }),
    organization: varchar({ length: 100 }),
    filePath: varchar({ length: 'max' }),
    status: bit(),
    created: datetime({ mode: 'string' }),
    createdBy: varchar({ length: 100 }),
    updated: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 100 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__DocsMana__3213E83F9B90963C' })],
);

export const hrDocument = mssqlTable(
  'hr_Document',
  {
    id: bigint({ mode: 'number' }).identity({ seed: 1, increment: 1 }),
    empId: varchar('emp_Id', { length: 100 }),
    empName: varchar('emp_Name', { length: 100 }),
    fileName: varchar({ length: 'max' }),
    fileUrl: varchar({ length: 'max' }),
    createdBy: varchar('created_by', { length: 100 }),
    created: datetime({ mode: 'string' }),
    updatedBy: varchar('updated_by', { length: 100 }),
    updated: datetime({ mode: 'string' }),
    status: bit(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__hr_Docum__3213E83F074D4591' })],
);
