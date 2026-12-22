<#
  npm run db:install  -  run once after "git pull", before starting the server (PM2 / npm start).

  Runs every backend/db/sql/*.sql file in name order (001_, 002_, ...) on the database in backend/.env, with an admin
  login (the app login cannot create tables), then lets the app login read / write the new df_ tables.
  Every script only ADDS what is missing (new df_ tables, columns, indexes) and never changes an old table, so it is
  safe to run again and again: a second run changes nothing.

  Login: Windows login by default (the PC's admin user on the SQL Server); or a SQL admin with -SqlUser
  (the password is asked, or DB_ADMIN_USER / DB_ADMIN_PASSWORD in backend/.env are used).

  Examples:
    npm run db:install
    powershell -ExecutionPolicy Bypass -File scripts\db-install.ps1 -SqlUser sa
    powershell -ExecutionPolicy Bypass -File scripts\db-install.ps1 -Yes        (no question on the live BPM_DB)
#>
param(
  [string]$SqlUser = '',
  [switch]$Yes
)

$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$sqlDir = Join-Path $backend 'db\sql'

function Fail($text) {
  Write-Host "`n[DB install] $text" -ForegroundColor Red
  exit 1
}

# ---- backend/.env: the first value of a key wins, like the API (dotenv); comment lines are skipped ----
$envFile = Join-Path $backend '.env'
if (-not (Test-Path $envFile)) { Fail "backend\.env not found. Make it from .env.example first." }
$settings = @{}
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$' -and -not $settings.ContainsKey($Matches[1])) {
    $settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
  }
}
$dbName = $settings['DB_NAME']
$dbHost = if ($settings['DB_HOST']) { $settings['DB_HOST'] } else { 'localhost' }
$appUser = $settings['DB_USER']
if (-not $dbName) { Fail 'DB_NAME is empty in backend\.env.' }
$server = if ($settings['DB_INSTANCE_NAME']) { "$dbHost\$($settings['DB_INSTANCE_NAME'])" }
          elseif ($settings['DB_PORT'] -and $settings['DB_PORT'] -ne '1433') { "$dbHost,$($settings['DB_PORT'])" }
          else { $dbHost }

if (-not (Get-Command sqlcmd -ErrorAction SilentlyContinue)) {
  Fail 'sqlcmd is not installed. Install "sqlcmd" (Microsoft) or run the files in db\sql with SSMS.'
}

# ---- admin login: Windows by default; SQL login from -SqlUser or DB_ADMIN_USER ----
if (-not $SqlUser -and $settings['DB_ADMIN_USER']) { $SqlUser = $settings['DB_ADMIN_USER'] }
$login = @('-E')
if ($SqlUser) {
  $password = $settings['DB_ADMIN_PASSWORD']
  if (-not $password -or $SqlUser -ne $settings['DB_ADMIN_USER']) {
    $secure = Read-Host "Password of SQL login $SqlUser" -AsSecureString
    $password = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  }
  # sqlcmd reads the password from SQLCMDPASSWORD, so it is never on the command line
  $env:SQLCMDPASSWORD = $password
  $login = @('-U', $SqlUser)
}
$base = @('-S', $server, '-d', $dbName, '-C', '-b', '-I') + $login

Write-Host "[DB install] Server: $server   Database: $dbName   Login: $(if ($SqlUser) { $SqlUser } else { 'Windows' })"

# ---- the live database: only after a clear yes ----
if ($dbName -ieq 'BPM_DB' -and -not $Yes) {
  Write-Host 'This is the LIVE office database. Only new df_ tables / columns / indexes are added; no old table changes.' -ForegroundColor Yellow
  $answer = Read-Host "Type the database name ($dbName) to go on"
  if ($answer -cne $dbName) { Fail 'Stopped: nothing was changed.' }
}

# ---- 1. the scripts, in name order ----
$files = Get-ChildItem $sqlDir -Filter '*.sql' | Sort-Object Name
if (-not $files) { Fail "No .sql files in $sqlDir" }
foreach ($file in $files) {
  Write-Host "[DB install] $($file.Name) ..." -NoNewline
  $output = & sqlcmd @base -i $file.FullName 2>&1
  if ($LASTEXITCODE -ne 0) {
    Write-Host ' failed' -ForegroundColor Red
    $output | ForEach-Object { Write-Host "    $_" }
    Fail "Stopped at $($file.Name). The files before it are done; fix the problem and run again."
  }
  Write-Host ' ok' -ForegroundColor Green
  $output | Where-Object { "$_".Trim() } | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
}

# ---- 2. the app login may read / write every df_ table (only the df_ tables of the new app) ----
if ($appUser) {
  $grant = @"
SET NOCOUNT ON;
DECLARE @user sysname = N'$($appUser.Replace("'", "''"))';
IF DATABASE_PRINCIPAL_ID(@user) IS NULL
  PRINT 'App login ' + @user + ' is not a user of this database: no rights given.';
ELSE
BEGIN
  DECLARE @sql nvarchar(max) = N'';
  SELECT @sql += N'GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.' + QUOTENAME(name) + N' TO ' + QUOTENAME(@user) + N';'
  FROM sys.tables WHERE name LIKE N'df[_]%' AND SCHEMA_NAME(schema_id) = N'dbo';
  EXEC sys.sp_executesql @sql;
  PRINT 'App login ' + @user + ' may read / write the df_ tables.';
END;
"@
  $output = & sqlcmd @base -Q $grant 2>&1
  if ($LASTEXITCODE -ne 0) { $output | ForEach-Object { Write-Host "    $_" }; Fail 'Could not give the app login its rights.' }
  $output | Where-Object { "$_".Trim() } | ForEach-Object { Write-Host "[DB install] $_" }
}

# ---- 3. what is there now ----
$check = "SET NOCOUNT ON; SELECT name FROM sys.tables WHERE name LIKE N'df[_]%' ORDER BY name;"
$tables = & sqlcmd @base -h -1 -W -Q $check 2>&1 | Where-Object { "$_".Trim() }
Write-Host "[DB install] Docuflow tables in $($dbName): $($tables -join ', ')"
Write-Host "[DB install] Done. Start the server now (pm2 restart / npm start)." -ForegroundColor Green
$env:SQLCMDPASSWORD = $null
