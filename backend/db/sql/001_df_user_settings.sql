/*
  Docuflow (new app) - per-user appearance settings.
  New table only: no existing table of the old system is changed.
  "df_" prefix = a table that belongs to the new Docuflow app.
  Run once per database as a SQL admin (the app login docuflow_app cannot create tables):
    sqlcmd -S localhost -E -C -d BPM_DB_DEV -i db\sql\001_df_user_settings.sql
*/
IF OBJECT_ID(N'dbo.df_user_settings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.df_user_settings (
    user_id           INT          NOT NULL,
    theme_mode        VARCHAR(10)  NOT NULL CONSTRAINT DF_df_user_settings_theme_mode DEFAULT ('light'),
    color_theme       VARCHAR(30)  NOT NULL CONSTRAINT DF_df_user_settings_color_theme DEFAULT ('ocean'),
    font_family       VARCHAR(40)  NOT NULL CONSTRAINT DF_df_user_settings_font_family DEFAULT ('inter'),
    font_size         TINYINT      NOT NULL CONSTRAINT DF_df_user_settings_font_size DEFAULT (13),
    sidebar_collapsed BIT          NOT NULL CONSTRAINT DF_df_user_settings_sidebar DEFAULT (0),
    updated_at        DATETIME2(0) NOT NULL CONSTRAINT DF_df_user_settings_updated_at DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_df_user_settings PRIMARY KEY (user_id),
    CONSTRAINT FK_df_user_settings_users FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE,
    CONSTRAINT CK_df_user_settings_theme_mode CHECK (theme_mode IN ('light', 'dark')),
    CONSTRAINT CK_df_user_settings_font_size CHECK (font_size BETWEEN 11 AND 18)
  );
END;
