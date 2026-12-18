/*
  Docuflow (new app) - which customs mails the mail importer has handled.
  New table only: no existing table of the old system is changed. Safe to run again.
  One row per mail: message_key is the mail's own id, so the same mail is never imported twice.
*/
IF OBJECT_ID(N'dbo.df_mail_import', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_mail_import (
    id          BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_df_mail_import PRIMARY KEY,
    message_key VARCHAR(250)   NOT NULL CONSTRAINT UQ_df_mail_import_message_key UNIQUE,
    kind        VARCHAR(20)    NOT NULL, -- query, acknowledgement, custom-copy, first-copy, final-copy, gatepass
    subject     NVARCHAR(300)  NULL,
    received_at DATETIME2(0)   NOT NULL, -- Indian time, like the old tables
    status      VARCHAR(10)    NOT NULL, -- working, done, skipped, failed
    tries       INT            NOT NULL CONSTRAINT DF_df_mail_import_tries DEFAULT (1),
    be_no       VARCHAR(100)   NULL,
    be_date     VARCHAR(100)   NULL,
    reason      NVARCHAR(500)  NULL,     -- why it was skipped or failed
    created_at  DATETIME2(0)   NOT NULL,
    updated_at  DATETIME2(0)   NOT NULL,
    CONSTRAINT CK_df_mail_import_status CHECK (status IN ('working', 'done', 'skipped', 'failed'))
  );
  CREATE INDEX IX_df_mail_import_received ON dbo.df_mail_import (received_at DESC) INCLUDE (status, tries);
END;
