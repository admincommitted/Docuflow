# Docuflow (Node.js + React rewrite)

Docuflow is Committed Cargo's customs / freight document management system. The old version is .NET
(`D:\Commited\DocumentManagementSoftware`, read-only reference, never edit it). This folder is the rewrite, built in
the same format as EagleView (`D:\Commited\EDI_AUTOMATION\EagleView`).

## Ground rules
- **Database tables stay exactly the same.** No new columns, no renamed tables, no drizzle migrations / `push`
  against the database. Drizzle schema is *pulled* from the existing database (`npm run db:pull`) and only read.
- **Never connect to the office (live) database.** Work only on the duplicate copy (`DB_NAME` in `backend/.env`).
  `backend/.env` has a LOCAL block (on) and an OFFICE block (commented out, same keys). Never uncomment the
  OFFICE block here; the user switches it on themself on the office server.
- Stored procedures of the old system are reused as they are (`db.execute(sql\`EXEC proc @p = ${value}\`)`).
- Pages are migrated one at a time, only the ones the user names. Do not port extra old pages or features.
- Never call outside services (Gmail SMTP/IMAP, ULIP, WhatsApp webhook) from tests or while developing.

## Layout
```
docuflow/
  backend/     Node.js (ESM), Express 5, mssql, drizzle-orm (MSSQL dialect)      port 5100
  frontend/    React 19 + Vite, JavaScript (no TypeScript), Tailwind v4 + shadcn   port 5180
```

### backend/
```
src/
  server.js              starts HTTP server, checks DB connection
  app.js                 express app: security, json, routes, error handler
  routes.js              mounts every module router under /api
  config/env.js          reads backend/.env (one frozen `env` object)
  config/database.js     mssql pool + drizzle instance (`db`), `checkDatabase()`
  core/http/             ApiResponse, HttpError classes
  core/validation/       shared zod fields (id, text, requiredText, isoDate, jsonOf ...)
  middlewares/           errorHandler, auth (JWT), validate (zod -> req.valid)
  db/schema/             drizzle tables, one file per area (users, clients, shipments, dsr, expenses, quotations,
                         airwayBills, tracking, documents, notifications, warehouse, app = df_ tables);
                         index.js re-exports all: import { users } from '../../db/schema/index.js'
  modules/<area>/<feature>/
      <feature>.routes.js       express Router: middlewares + validate({ params, query, body }) + controller
      <feature>.validation.js   zod schemas for that feature's params / query / body
      <feature>.controller.js   reads req.valid, calls service, sends answer
      <feature>.service.js      the logic + drizzle queries
  utils/
```

### frontend/
```
src/
  main.jsx, App.jsx
  components/ui/         shared components (Button, Input, SelectBox, SearchSelect, DateInput, Segmented, FormField,
                         FileButton, Tabs, Dialog, DataTable ...). Use these, never raw <input>/<button>/<table>.
  layouts/MainLayout.jsx sidebar + top bar
  pages/<Module>/        one folder per page; its api calls in <module>Api.js next to it
  routes/                route list + guard
  store/                 zustand stores (authStore ...)
  hooks/                 useOptions(kind) for lookup dropdowns, session + appearance hooks
  services/              api calls shared by several pages (auth, lookups, settings)
  utils/axiosInstance.js the only HTTP client (baseURL /api, adds the JWT, 401 -> login)
  utils/dates.js         toYmd, toDate, today, daysAgo, oldDateToYmd (local time, never toISOString)
  utils/fileDownload.js  save / open blobs
  lib/utils.js           cn()
  styles/tailwind.css    theme tokens, field grid, compact form styles
```

## Frontend rules (same as EagleView)
- Tailwind classes use the `tw:` prefix (`tw:flex tw:gap-2`), as in EagleView, so the copied components work unchanged.
- HTTP only through `@/utils/axiosInstance`; never `fetch` or the global `axios`.
- `async/await` with `try/catch`, never `.then()/.catch()` chains.
- Named React imports (`import { useState } from 'react'`), never `React.useState`.
- Global state in zustand (`src/store`), local state in the component.
- Icons only from `lucide-react`.
- UI: clean, minimal, compact (small 26px boxes, 12-13px text), not crowded; every page works on phone (375px),
  tablet (768px) and desktop.
- Descriptive names, few comments.
- Own look, NOT EagleView: compact ERP style. No shadows anywhere (only light borders), small radius (6px buttons /
  inputs / tabs, 8px cards), 28px buttons and inputs, 12-13px text, tight padding and gaps. Sidebar: no section labels, a
  light line between menu items. Header: one line, page icon + name only. Dark mode is pure black, never dark blue.
- Tabs: shadcn Tabs (`components/ui/tabs.jsx`, pill style). Buttons: icon + text everywhere; icon-only buttons use
  `IconButton` (label shows as a shadcn tooltip). Extra info goes in a tooltip (`Hint`), not as text on screen.
- Do not put `Hint`/TooltipTrigger (asChild) on a Tabs trigger or a NavLink: it overwrites `data-state` / a function
  className. Put it on an inner span, or give a plain string className.
- Appearance (theme mode, 10 colour themes, 12 fonts, font size 11-18 via root zoom, sidebar collapsed) lives in
  `store/appearanceStore.js` + `theme/`, saved per user in `df_user_settings` (`hooks/useAppearanceAutosave.js`).

## Backend rules
- ESM (`import`), async/await, errors thrown as `HttpError` classes and answered by `errorHandler`.
- Express 5 passes errors of async handlers on by itself (no asyncHandler wrapper). Every `/api` route except
  `/api/auth/*` and `/api/health` needs a JWT.
- Every request input (params, query, body) is checked with zod through `validate()` on the route; controllers read
  `req.valid`, never `req.body` / `req.query` directly. Multipart JSON fields use `jsonOf(schema)`.
- Few comments: only why something differs from the old app, or what is not obvious from the code.
- Secrets only in `.env` (never in code).

## Speed
- Old SPs filter with `CONVERT(date, varchar_col, 105)` (cannot seek). Do not rewrite SPs; add indexes on join keys instead.
- Operation date / today / released lists: hand-written SELECTs (`operation.service.js`) with the same rows as the SPs,
  `BE_Or_SE_Date IN ('dd-mm-yyyy', ...)` as varchar literals (`core/sql/dmyDays.js`), no ExpenseDetails join / GROUP BY,
  no `currStatus`. Up to ~30 days 3-9x fewer reads; 93 days still a full scan (a first try with nvarchar parameters and
  the GROUP BY kept was no faster). Every stored BE / SB / gatepass date is exactly `dd-mm-yyyy` - the text match relies on it.
- Dashboard counts: in-memory cache in `dashboard.service.js` (3 min, stale-while-revalidate, warmed at start; `?refresh=1` forces).
- `compression` (gzip) on all API responses.
- Work Queue: tab counts (30 s) and Accounts / Bills "All" (45 s) cached in `approvals.cache.js`; any API write empties it. `/dsr/users` kept 10 min. DSR text search counts to 1000 ("1000+").
- Uploads: `DOCS_ROOT` (dev: `backend/storage`, git-ignored) + the old folder names (ShippingDocs, ExpenseDocs);
  the table keeps the old link form `../D Drive/<folder>/<file>` (`operation.files.js`).
- `/auth/me` returns a fresh token, so pages added after login work without signing in again.
- UI: `SectionStrip` (components/common) starts every page; toasts = `notify` (components/ui/notify.jsx, sonner). Frontend: `Skeleton` (components/ui) on cards and the list table.

## Commands
```
cd backend  && npm run dev        # http://localhost:5100/api/health
cd frontend && npm run dev        # http://localhost:5180 (proxies /api to 5100)
cd backend  && npm run db:check   # test the DB connection
cd backend  && npm run db:pull    # writes drizzle/schema.ts; copy changed tables into src/db/schema/<area>.js
cd backend  && npm run dev:test-users  # create/refresh the 2 local test logins (DEV_* in backend/.env, BPM_DB_DEV only)
cd backend  && npm run test:smoke      # API checks with those logins (backend must be running)
```

## Plan
1. [x] Project setup: folders, packages, env, DB connection code, UI components from EagleView.
2. [x] Copy of the office `BPM_DB` restored on this PC's SQL Server as `BPM_DB_DEV` (files in `D:\SQLData`,
   recovery SIMPLE). App login `docuflow_app`: read/write data + EXECUTE + VIEW DEFINITION, no DDL (cannot change tables).
   The copy was upgraded to SQL Server 2025 format: it can never be restored back onto the office SQL Server 2022.
   To refresh: new COPY_ONLY backup on the server -> `D:\DB_Backup\` -> restore over BPM_DB_DEV.
3. [x] `npm run db:pull` (69 tables, 1263 columns), split by area into `src/db/schema/*.js`. drizzle-kit writes
   `drizzle/schema.ts` (git-ignored); copy a changed table into its area file by hand.
4. [x] Login (same `users` table, email + password, JWT with the user's pages) + layout (sidebar collapses to icons).
   Page access: ADMIN / DIRECTOR all; others from old `subMenuHead` rows + designation (`modules/auth/permissions.js`).
   New table `df_user_settings` (`backend/db/sql/001_df_user_settings.sql`) is the only schema change.
   `backend/db/sql/002_performance_indexes.sql` adds only indexes (IX_df_*; no table/column change). Applied to BPM_DB_DEV;
   the office DB needs a DBA to run it. Lists 1.5 s -> 80-600 ms.
5. [~] Pages done: Dashboard (`countDashboard`), Import / Export Operation (read side: today, date range, gatepass,
   search, documents, zip, Excel/CSV), Profile (info, change password via `updateUser_PWD_By_Id`, appearance).
   Import (BOE Master) / Export (SB Master) row actions (`operation.actions.service.js`): details (`email_update_form`),
   daily status (`get_status_and_email_by_id` + `UpdateDSRStatus`), e-mail conversation, upload (`Save_ShippingDoc`),
   docket (`Save_DocketDoc`), delete (`deleteShipment`, ADMIN/DIRECTOR), barcode labels (pdfkit + bwip-js), Download
   BOEs (ticked rows), Release Pending / Released lists. Expense Filling page (`/expense-filling?type=&id=`,
   `modules/customs/expense`). Masters sub-menu like the old one (`/masters/cargo-type`, `/masters/charges`, `/masters/status`; `modules/masters`).
   Manual BOE/SB form (`/manual-entry?type=`, `operation.manual.service.js`): one shipment + PDF through
   `usp_Email_Configuration_Insert` (refuses an existing BE/SB no + date instead of the SP's overwrite; Job_Id is set
   after, the SP has no parameter for it), Excel bulk upload (exceljs, old column order, row by row with the same SP:
   the old `insertTblExcelToDb` writes to `eml_conf`, which no longer exists), Print Challan (Info icon,
   `templates/challanView.html` filled like the old API). The insert trigger `trg_MasterInsert` also adds the dsrForm row.
   NOT ported on purpose (outside services): status / approval e-mails, WhatsApp, ULIP LDB/ACMES/ICEGATE buttons.
   Still to do: expense print / additional info / "Shipment Out?"; Masters: Branch, Department, Agents (Client), Users
   (master, permission, report), E-mail notification, Quotation.
6. [ ] Document files: same folders / stored paths as the old app (`D:\DocsMng\` etc., path saved in the table).
7. [ ] Later: background jobs (mail reading, ULIP, daily reports) as a separate worker.

## Old system reference (what the .NET app does)
- `Docuflow Application` (MVC UI) -> calls `Docuflow API Local` (Web API, the newest API) -> SQL Server `BPM_DB`.
- Files are saved by the UI on the server's `D:\` (keys `save_*` in its Web.config, e.g. `D:\DocsMng\`), the table
  stores the relative path (`../D Drive/DocsMng/<yyyyMMddHHmmss name>`); "D Drive" is an IIS virtual folder on `D:\`.
- ~135 stored procedures, 67 EF tables; login = SP `Validate_User` (email, password, role).
- External: Gmail SMTP/IMAP, ULIP (`ulip.dpiit.gov.in`), WhatsApp webhook (192.168.1.212:3001).

## Office PC (PM2)

- `ecosystem.config.cjs` runs `docuflow-api` (backend, PORT 5100) and `docuflow-web` (`vite preview` of `frontend/dist`, port 5180, passes `/api` on). Logs go to `logs/`.
- First time: copy `backend/.env` (OFFICE block on), then run `deploy\setup-office.bat`. After a `git pull`: `deploy\update.bat`.
- Auto-start: `deploy\autostart.bat` puts `docuflow-pm2.vbs` in the user's Startup folder; it runs `pm2 resurrect` at login. Never run it on the dev PC.
