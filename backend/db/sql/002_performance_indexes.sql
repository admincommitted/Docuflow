-- Docuflow: indexes that make the old list / dashboard procedures fast. Only NEW indexes: no table, column or
-- procedure is changed, so the old .NET app keeps working exactly as before (and also gets faster).
-- Safe to run again (each index is created only if missing). Run as an admin login, not docuflow_app.
--
-- Why: the procedures join dsrForm (613k rows) on boeNo and UlipLdbTrackLog on be_or_se_no / be_or_se_date, and
-- neither had an index there, so every call scanned the whole table (dsrForm alone: ~68,000 page reads per call).

SET NOCOUNT ON;

-- AllBEO / AllLEO / Shipping_BY_Date / BEO_BY_GATEPASS_DATE / *byPara: LEFT JOIN dsrForm df ON df.boeno = e.BE_or_SE_No
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_dsrForm_boeNo' AND object_id = OBJECT_ID('dbo.dsrForm'))
    CREATE NONCLUSTERED INDEX IX_df_dsrForm_boeNo
        ON dbo.dsrForm (boeNo)
        INCLUDE (boeFilled, planingStatus, boeStatus, currStatus, updated_by, created_by, status, created);

-- countDashboard: "Total DSR Open" and the release / handover pending counts (WHERE status = 1)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_dsrForm_status' AND object_id = OBJECT_ID('dbo.dsrForm'))
    CREATE NONCLUSTERED INDEX IX_df_dsrForm_status
        ON dbo.dsrForm (status)
        INCLUDE (boeNo, boeFilled, planingStatus, created);

-- list procedures: OUTER APPLY (SELECT TOP 1 currentlocation ... WHERE be_or_se_no = .. AND be_or_se_date = .. ORDER BY id DESC)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_UlipLdbTrackLog_be' AND object_id = OBJECT_ID('dbo.UlipLdbTrackLog'))
    CREATE NONCLUSTERED INDEX IX_df_UlipLdbTrackLog_be
        ON dbo.UlipLdbTrackLog (be_or_se_no, be_or_se_date, id DESC)
        INCLUDE (currentlocation);

-- Work Queue (Accounts / Bills / Billing tabs): lines by status, isValid, isPayed, isBilled
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_ExpenseDetails_status' AND object_id = OBJECT_ID('dbo.ExpenseDetails'))
    CREATE NONCLUSTERED INDEX IX_df_ExpenseDetails_status
        ON dbo.ExpenseDetails (status, isValid, isPayed, isBilled)
        INCLUDE (BE_or_SE_No, BE_or_SE_Date, isBillFinal, isApprove, Amount, Charges, accountPerson, transID,
                 operationPerson, isValidDesc, Docket_No, sendToAccountDt, sendToBillDt);

-- trg_MasterInsert (runs each time a job is saved): "is this BE already in dsrForm" read all 68,000 pages, 4-5 s per save
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_dsrForm_recordType_boeNo' AND object_id = OBJECT_ID('dbo.dsrForm'))
    CREATE NONCLUSTERED INDEX IX_df_dsrForm_recordType_boeNo
        ON dbo.dsrForm (recordType, boeNo)
        INCLUDE (boeFilled);

-- earlier tries of this script that the procedures do not use (their CONVERT(date, ...) filters cannot seek)
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_EmailConfig_RecordType_Dates' AND object_id = OBJECT_ID('dbo.Email_Configuration'))
    DROP INDEX IX_df_EmailConfig_RecordType_Dates ON dbo.Email_Configuration;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_EmailConfig_BEDate' AND object_id = OBJECT_ID('dbo.Email_Configuration'))
    DROP INDEX IX_df_EmailConfig_BEDate ON dbo.Email_Configuration;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_df_EmailConfig_GatepassDate' AND object_id = OBJECT_ID('dbo.Email_Configuration'))
    DROP INDEX IX_df_EmailConfig_GatepassDate ON dbo.Email_Configuration;

PRINT 'Docuflow performance indexes are in place.';
