/** Import = Bill of Entry (old BEOmaster), Export = Shipping Bill / LEO (old LEOmaster). */
export const RECORD_TYPES = Object.freeze({
  import: { recordType: 'Import', listProcedure: 'AllBEO', paramProcedure: 'BEObyPara' },
  export: { recordType: 'Export', listProcedure: 'AllLEO', paramProcedure: 'LEObyPara' },
});

export const SHIPMENT_TYPES = ['both', 'Air', 'Sea'];

// the old "BOE Type" select (Import only)
export const BOE_TYPES = { H: 'Home Consumption', W: 'Warehouse', X: 'Ex-Bond' };

// the old parameter search select: value -> what it searches
export const PARAM_SEARCH_FIELDS = ['besb', 'job', 'master', 'house', 'docket', 'impExp', 'agent'];

// the document links of a row: the Email_Configuration column that holds the stored path
export const ROW_DOCUMENTS = Object.freeze({
  'custom-copy': 'customCopyPath',
  'first-copy': 'emailFirstCopy_Pdf',
  'final-copy': 'Email_Configuration_Pdf_Url',
  gatepass: 'gatepass_url',
});

export const MAX_DATE_RANGE_DAYS = 93;
