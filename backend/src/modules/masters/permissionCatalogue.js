// The old permission screen (Views/User/_ViewUserForPermission.cshtml), heading by heading in its order.
// value = the old checkbox value "Controller_Action"; name = the old checkbox id, saved as subMenuName;
// label = the text shown. The old menu is built from these rows, so names / controller / action must stay exact.

const item = (value, name, label = name) => {
  const cut = value.startsWith('Leo_Beo_') ? 'Leo_Beo'.length : value.indexOf('_');
  return { value, name, label, controller: value.slice(0, cut), action: value.slice(cut + 1) };
};

export const PERMISSION_GROUPS = [
  {
    menu: 'Branch',
    items: [item('Branch_BranchMaster', 'Branch Master'), item('Branch_BranchReport', 'Branch Report')],
  },
  {
    menu: 'Department',
    items: [
      item('Department_DepartmentMaster', 'Department Master'),
      item('Department_DepartmentReport', 'Department Report'),
    ],
  },
  {
    menu: 'Agent',
    items: [
      item('Client_ClientMaster', 'Client Master', 'Agent Master'),
      item('Client_ClientReport', 'Client Report', 'Agent Report'),
    ],
  },
  {
    menu: 'User',
    items: [
      item('User_UserMaster', 'User Master'),
      item('User_UserReport', 'User Report'),
      item('User_UserPermission', 'User Permission'),
    ],
  },
  {
    menu: 'Charge',
    items: [item('Charges_ChargesMaster', 'Charge Master'), item('Charges_ChargeReport', 'Charge Report')],
  },
  // a heading without sub items in the old screen: saved with menuName = subMenuName = 'Status Master'
  { menu: 'Status Master', items: [item('StatusSegment_StatusSegmentMaster', 'Status Master')] },
  {
    menu: 'Warehouse',
    items: [
      item('Warehouse_WarehouseMaster', 'Warehouse BE/SB'),
      item('Warehouse_Warehouse_Manual', 'Warehouse BE/SB Without'),
      item('Warehouse_WarehouseReport', 'W. Curr. List'),
      item('Warehouse_WarehouseReport2', 'Warehouse Report'),
    ],
  },
  {
    menu: 'DSR',
    items: [
      item('DSR_readChecklist', 'Checklist'),
      item('DSR_reviewChecklist', 'Review'),
      item('DSR_reportDSR', 'Close DSR'),
      item('DSR_DsrReportNew', 'DSR Report'),
    ],
  },
  {
    menu: 'Quotation',
    items: [item('Quotation_QuotationMaster', 'Quotation Master'), item('Quotation_QuotationView', 'Quotation View')],
  },
  {
    menu: 'Operation',
    items: [item('Leo_Beo_BEOmaster', 'Import Operation'), item('Leo_Beo_LEOmaster', 'Export Operation')],
  },
  {
    menu: 'Expense Approval',
    items: [
      item('ExpenseFile_expenseApprovalList', 'Exp Pending', 'Pending'),
      item('ExpenseFile_expenseApprovedList', 'Exp Approved', 'Approved'),
      item('ExpenseFile_expenseRejectedList', 'Exp Rejected', 'Rejected'),
    ],
  },
  {
    menu: 'Bill Approval',
    items: [
      item('Billing_billApproveList', 'Bill Pending', 'Pending'),
      item('Billing_billApprovedList', 'Bill Approved', 'Approved'),
      item('Billing_billRejectedList', 'Bill Rejected', 'Rejected'),
      item('Billing_billApprovePanel', 'Bulk App. Pending'),
      item('consoleShipment_currentConsoleBillApproveList', 'Break Bulk Approval'),
    ],
  },
  {
    menu: 'Account',
    items: [
      item('Account_ExpenseShipments', 'Expense Shipment'),
      item('Account_ExpenseHistory', 'Expense History'),
      item('Account_AccountMaster', 'Add Document'),
    ],
  },
  {
    menu: 'Billing',
    items: [
      item('Billing_OpenWork', 'Unbilled Docket'),
      item('Billing_bulkBillFilter', 'Bulk Unbilled Docket'),
      item('Billing_CloseWork', 'Billed Docket'),
      item('Billing_billUploadPanel', 'Bill Upload Indiv.'),
    ],
  },
  {
    menu: 'Dispatch',
    items: [
      item('CourierDispatch_CourierDispatchPending', 'Dispatch Pending'),
      item('CourierDispatch_CourierDispatchedReport', 'Dispatched'),
    ],
  },
  { menu: 'Courier', items: [item('Courier_CourierMaster', 'courierAdd Docs', 'Add Document')] },
  { menu: 'HR', items: [item('HR_HRMaster', 'hrAdd Docs', 'Add Document')] },
  { menu: 'Reports', items: [item('ChartReport_Index', 'Charts')] },
  {
    menu: 'Import Console',
    items: [
      item('consoleShipment_consoleBEOForm', 'Console Registration'),
      item('consoleShipment_currentConsoleShipment', 'Console List'),
      item('consoleShipment_currentConsoleAccountList', 'Console Account'),
      item('consoleShipment_currentConsoleBillList', 'Console Billing'),
      item('consoleShipment_consoleBreakBulkReport', 'Console Report'),
    ],
  },
  { menu: 'Export Console', items: [item('consoleExportShipment_consoleExportMaster', 'Export Master')] },
  {
    menu: 'Operation Status',
    items: [
      item('Operation_shipmentDSR|recordType=Import', 'Shipment Import'),
      item('Operation_shipmentDSR|recordType=Export', 'Shipment Export'),
      item('Operation_viewPlaningShipmentDSR|recordType=Import', 'Import Planned'),
      item('Operation_viewPlaningShipmentDSR|recordType=Export', 'Export Planned'),
    ],
  },
  { menu: 'Documents', items: [item('DocsManagement_Index', 'Upload')] },
  {
    menu: 'Miscellaneous',
    items: [item('ExpenseMng_Index', 'Expense Open-Close'), item('ExpenseUpload_Index', 'Expense Upload')],
  },
  { menu: 'Barcode', items: [item('AirportLabelGenerator_Index', 'Airport Label')] },
  {
    menu: 'Airway Bill',
    items: [
      item('AirwayBillStock_Index', 'Stock'),
      item('AirwayBillGeneration_Index', 'Generation'),
      item('AirwayBillQuery_Index', 'Query'),
    ],
  },
  {
    menu: 'Manifest',
    items: [
      item('Manifest_Index', 'Manifest'),
      item('Manifest_Report', 'Manifest Report'),
      item('ManifestAmendment_Master', 'Master Amendment'),
      item('ManifestAmendment_House', 'House Amendment'),
    ],
  },
];

const key = (controller, action) => `${String(controller ?? '').trim()}/${String(action ?? '').trim()}`.toLowerCase();

/** value -> { menu, item } */
export const PERMISSION_ITEMS = new Map(
  PERMISSION_GROUPS.flatMap((group) => group.items.map((entry) => [entry.value, { menu: group.menu, item: entry }])),
);

const VALUE_BY_ROUTE = new Map(
  PERMISSION_GROUPS.flatMap((group) => group.items.map((entry) => [key(entry.controller, entry.action), entry.value])),
);

/** a saved subMenuHead row -> its catalogue value (or null for an entry no longer on the screen) */
export const valueOfRow = (row) => VALUE_BY_ROUTE.get(key(row.subMenuControllerName, row.subMenuActionName)) ?? null;
