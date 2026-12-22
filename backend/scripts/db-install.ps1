<#
  npm run db:install  -  run once after "git pull", before starting the server (PM2 / npm start).

  Runs every backend/db/sql/*.sql file in name order (001_, 002_, ...) on the database in backend/.env, with an admin
  login (the app login cannot create tables), then lets the app login read / write the new df_ tables.
  Every script only ADDS what is missing (new df_ tables, columns, indexes) and never changes an old table, so it is
  safe to run again and again: a second run changes nothing.

  Login (nothing to type): DB_ADMIN_USER / DB_ADMIN_PASSWORD from backend/.env when set, else the app's own
  DB_USER / DB_PASSWORD, else the Windows login. -SqlUser <name> picks another SQL login (its password is asked).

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

# runs sqlcmd; its error lines come back as plain text (Windows PowerShell would stop on them otherwise)
function Invoke-Sqlcmd2 {
  $ErrorActionPreference = 'Continue'
  $lines = & sqlcmd @args 2>&1 | ForEach-Object { "$_" }
  return @{ ok = ($LASTEXITCODE -eq 0); lines = @($lines) }
}

# a plain next step for the usual login problems
function Show-LoginHint($lines) {
  $text = $lines -join ' '
  if ($text -match 'untrusted domain|Integrated authentication') {
    Write-Host '    The SQL Server is on another PC and does not accept this Windows login.' -ForegroundColor Yellow
    Write-Host '    Run it with a SQL admin login:  powershell -ExecutionPolicy Bypass -File scripts\db-install.ps1 -SqlUser sa' -ForegroundColor Yellow
    Write-Host '    (or put DB_ADMIN_USER / DB_ADMIN_PASSWORD in backend\.env and run npm run db:install again)' -ForegroundColor Yellow
  } elseif ($text -match 'Login failed') {
    Write-Host '    The login or password is wrong, or that login has no access to this database.' -ForegroundColor Yellow
  } elseif ($text -match 'CREATE TABLE permission denied|permission denied') {
    Write-Host "    The login $SqlUser may not create tables or indexes. Either give it the right once in SSMS" -ForegroundColor Yellow
    Write-Host "    (e.g. ALTER ROLE db_ddladmin ADD MEMBER [$SqlUser]; on this database), or put a SQL admin in" -ForegroundColor Yellow
    Write-Host '    backend\.env as DB_ADMIN_USER / DB_ADMIN_PASSWORD. Then run npm run db:install again.' -ForegroundColor Yellow
  } elseif ($text -match 'certificate|SSL Provider|network-related|server was not found') {
    Write-Host '    The SQL Server could not be reached. Check DB_HOST / DB_INSTANCE_NAME / DB_PORT in backend\.env and the network.' -ForegroundColor Yellow
  }
}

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

# ---- login, with no typing: -SqlUser (asks the password), else DB_ADMIN_USER, else the app's own DB_USER /
# DB_PASSWORD from backend/.env, else the Windows login ----
$password = ''
$usesAppLogin = $false
if ($SqlUser) {
  if ($SqlUser -eq $settings['DB_ADMIN_USER'] -and $settings['DB_ADMIN_PASSWORD']) { $password = $settings['DB_ADMIN_PASSWORD'] }
  elseif ($SqlUser -eq $appUser -and $settings['DB_PASSWORD']) { $password = $settings['DB_PASSWORD'] }
  else {
    $secure = Read-Host "Password of SQL login $SqlUser" -AsSecureString
    $password = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  }
} elseif ($settings['DB_ADMIN_USER']) {
  $SqlUser = $settings['DB_ADMIN_USER']
  $password = $settings['DB_ADMIN_PASSWORD']
} elseif ($appUser) {
  $SqlUser = $appUser
  $password = $settings['DB_PASSWORD']
}
$usesAppLogin = $SqlUser -and $SqlUser -eq $appUser
$login = @('-E')
if ($SqlUser) {
  # sqlcmd reads the password from SQLCMDPASSWORD, so it is never on the command line or on screen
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
  $result = Invoke-Sqlcmd2 @base -i $file.FullName
  if (-not $result.ok) {
    Write-Host ' failed' -ForegroundColor Red
    $result.lines | Where-Object { $_.Trim() } | ForEach-Object { Write-Host "    $_" }
    Show-LoginHint $result.lines
    Fail "Stopped at $($file.Name). The files before it are done; fix the problem and run again."
  }
  Write-Host ' ok' -ForegroundColor Green
  $result.lines | Where-Object { $_.Trim() } | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
}

# ---- 2. the app login may read / write every df_ table (only the df_ tables of the new app) ----
if ($appUser -and -not $usesAppLogin) {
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
  $result = Invoke-Sqlcmd2 @base -Q $grant
  if (-not $result.ok) {
    $result.lines | ForEach-Object { Write-Host "    $_" }
    Fail 'Could not give the app login its rights.'
  }
  $result.lines | Where-Object { $_.Trim() } | ForEach-Object { Write-Host "[DB install] $_" }
}

# ---- 3. what is there now ----
$check = "SET NOCOUNT ON; SELECT name FROM sys.tables WHERE name LIKE N'df[_]%' ORDER BY name;"
$tables = (Invoke-Sqlcmd2 @base -h -1 -W -Q $check).lines | Where-Object { $_.Trim() }
Write-Host "[DB install] Docuflow tables in $($dbName): $($tables -join ', ')"
Write-Host "[DB install] Done. Start the server now (pm2 restart / npm start)." -ForegroundColor Green
$env:SQLCMDPASSWORD = $null
