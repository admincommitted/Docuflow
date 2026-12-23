/*
  Docuflow (new app) - the hourly copy of the old software's database into this one (src/modules/dbSync).
  New tables only: no existing table of the old system is changed. Safe to run again.
  df_db_sync_run: one row per run. df_db_sync_replaced: what a run changed or removed here, as it was before
  (kept 30 days), so an entry made only in the new app can still be found.
*/
IF OBJECT_ID(N'dbo.df_db_sync_run', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_db_sync_run (
    id           BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_df_db_sync_run PRIMARY KEY,
    started_at   DATETIME2(0)   NOT NULL, -- UTC
    finished_at  DATETIME2(0)   NULL,
    full_check   BIT            NOT NULL,
    ok           BIT            NULL,     -- null = still running, or the server stopped during the run
    rows_added   INT            NOT NULL DEFAULT (0),
    rows_changed INT            NOT NULL DEFAULT (0),
    rows_removed INT            NOT NULL DEFAULT (0),
    message      NVARCHAR(2000) NULL
  );
END;

IF OBJECT_ID(N'dbo.df_db_sync_replaced', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_db_sync_replaced (
    id         BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_df_db_sync_replaced PRIMARY KEY,
    run_id     BIGINT        NOT NULL,
    table_name SYSNAME       NOT NULL,
    row_id     BIGINT        NOT NULL,
    action     VARCHAR(10)   NOT NULL, -- changed, removed
    row_json   NVARCHAR(MAX) NULL,     -- the row before the run
    created_at DATETIME2(0)  NOT NULL CONSTRAINT DF_df_db_sync_replaced_created_at DEFAULT (SYSUTCDATETIME())
  );
  CREATE INDEX IX_df_db_sync_replaced_row ON dbo.df_db_sync_replaced (table_name, row_id);
  CREATE INDEX IX_df_db_sync_replaced_created ON dbo.df_db_sync_replaced (created_at);
END;
GO
