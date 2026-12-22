/*
  Docuflow (new app) - the company mailboxes searched for a shipment's e-mail conversation (Settings > E-mail).
  New table only: no existing table of the old system is changed. Safe to run again.
  The app password is stored encrypted (AES-256-GCM, key from MAILBOX_SECRET_KEY / JWT_SECRET), never in plain text,
  and is never sent back to the browser. The mailboxes are only ever read.
*/
IF OBJECT_ID(N'dbo.df_conversation_mailbox', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_conversation_mailbox (
    id            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_df_conversation_mailbox PRIMARY KEY,
    email         VARCHAR(200)   NOT NULL CONSTRAINT UQ_df_conversation_mailbox_email UNIQUE,
    label         NVARCHAR(100)  NULL,     -- e.g. "Import desk"
    imap_host     VARCHAR(200)   NOT NULL CONSTRAINT DF_df_conversation_mailbox_host DEFAULT ('imap.gmail.com'),
    password_enc  VARCHAR(500)   NOT NULL, -- iv.tag.cipher, base64
    is_active     BIT            NOT NULL CONSTRAINT DF_df_conversation_mailbox_active DEFAULT (1),
    last_ok_at    DATETIME2(0)   NULL,
    last_error    NVARCHAR(300)  NULL,     -- plain reason of the last failed login / search
    created_by    INT            NULL,
    created_at    DATETIME2(0)   NOT NULL,
    updated_at    DATETIME2(0)   NOT NULL
  );
END;
GO

/* Where the background sync stopped in each mailbox (the CHA one too): only newer mails are read the next time. */
IF OBJECT_ID(N'dbo.df_conversation_sync', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_conversation_sync (
    mailbox_email VARCHAR(200)  NOT NULL,
    folder        VARCHAR(200)  NOT NULL,
    uid_validity  BIGINT        NOT NULL,
    last_uid      BIGINT        NOT NULL,
    synced_at     DATETIME2(0)  NULL,     -- UTC
    last_error    NVARCHAR(300) NULL,
    CONSTRAINT PK_df_conversation_sync PRIMARY KEY (mailbox_email, folder)
  );
END;
GO

/*
  The mails found by the sync, one row per mail per BE / SB no it names (a real no from Email_Configuration).
  A shipment's "E-mail conversation" reads only this table, so it opens at once. Read-only copies: the mailboxes
  themselves are never changed.
*/
IF OBJECT_ID(N'dbo.df_conversation_mail', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_conversation_mail (
    id           BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_df_conversation_mail PRIMARY KEY,
    be_no        VARCHAR(30)    NOT NULL,
    message_key  VARCHAR(300)   NOT NULL, -- the mail's Message-ID
    subject      NVARCHAR(500)  NULL,
    from_email   VARCHAR(200)   NULL,
    from_name    NVARCHAR(200)  NULL,
    to_list      NVARCHAR(2000) NULL,     -- JSON [{ name, address }]
    cc_list      NVARCHAR(2000) NULL,     -- JSON
    people       NVARCHAR(2000) NULL,     -- ;from;to;cc; addresses, lower case, for the agent filter
    files        NVARCHAR(2000) NULL,     -- JSON [name]
    body_text    NVARCHAR(MAX)  NULL,     -- only the new part of the mail, at most 5000 characters
    mailboxes    NVARCHAR(1000) NOT NULL, -- the company mailboxes it was found in, "a@x;b@y"
    sent_at      DATETIME2(0)   NOT NULL, -- UTC
    created_at   DATETIME2(0)   NOT NULL,
    CONSTRAINT UQ_df_conversation_mail UNIQUE (message_key, be_no)
  );
  CREATE INDEX IX_df_conversation_mail_be ON dbo.df_conversation_mail (be_no, sent_at DESC);
END;
GO

/*
  Company-wide on / off switches and numbers changed in Profile & Settings > Settings (admin), instead of backend/.env:
  WhatsApp, the mailbox reading, the customs mail import ... One row per setting; a setting with no row uses .env.
*/
IF OBJECT_ID(N'dbo.df_app_settings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_app_settings (
    setting_key VARCHAR(60)    NOT NULL CONSTRAINT PK_df_app_settings PRIMARY KEY,
    value       NVARCHAR(200)  NOT NULL, -- '0' / '1' for a switch, else the number or date as text
    updated_by  INT            NULL,
    updated_at  DATETIME2(0)   NOT NULL
  );
END;
