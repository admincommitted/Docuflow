# Pending / skipped features

Old-app features left out of the new Docuflow on purpose. Build later only if needed.
Detailed research for each is in the notes listed with it.

## Billing (built 2026-12-15 as Work Queue → Billing tab + bill card on Expense Filling)
- Built: Unbilled Docket (make bill: bill no, amount, PDF; send for approval), Bulk Unbilled Docket (mark / unmark,
  one receipt for many jobs of one party, amount copied to every job), Close Work list, quotation popup with
  Proforma Invoice and Excel ("From quotation" on the bill card).
- Not built yet:
  - Bill Upload Indiv. (read BE no / amount / bill no from one PDF and split it per job): later.
- Dropped / skipped (decided): billing "Add charge", Console Billing, dispatch, bill e-mails, reverse of a bill.
- Differences from the old app (on purpose):
  - The date filter uses the date the lines reached billing (sendToBillDt), last 60 days by default.
  - A bill re-made after "Revise" does not jump straight to "waiting approval" (old SaveBill left isBillFinal = 1).
  - An earlier (revised) bill keeps its own bill no and file; old SaveBill overwrote them.
  - Bulk bill makes the bills; "Send for approval at once" is a choice (the old bulk save always sent them).

## Accounts
- Add Document (account_Document register, not linked to jobs, 0 rows): dropped.
- Bulk account receipt by file name: dropped.
- Pay remark: not built (old app had no column for it; would need a decision on where to store it).

## Console (break bulk)
- Console Account (pay console lines; last used May 2024): skipped.
- Console Billing (never used): skipped.
- Console bill approval is built (Approvals > Bills > Source: Break bulk). It stays empty while Console Billing is skipped.
- Console "Send for approval": dropped (it led only to Console Account). Console lines are saved, then the console is released.
- Export Console "Export Master" (bulk charge on many SBs of one MAWB): never used (0 rows), skipped.

## Dispatch
- Dispatch Pending / Dispatched (courier dispatch after the bill is approved; last used Aug 2024): skipped.

## Other
- Data issue: party name stored cut at 50 characters in some rows (seen on the delivery challan).
- DB index CREATED on BPM_DB_DEV only (user approved 2026-12-15). Run once on the live DB when going live:
  ```sql
  CREATE NONCLUSTERED INDEX IX_df_ExpenseDetails_status ON ExpenseDetails (status, isValid, isPayed, isBilled)
  INCLUDE (BE_or_SE_No, BE_or_SE_Date, isBillFinal, isApprove, Amount, Charges, accountPerson, transID,
    operationPerson, isValidDesc, Docket_No, sendToAccountDt, sendToBillDt);
  ```
- Suggested DB indexes, not created (need permission):
  - ShippingDocs(Email_Configuration_Id), Warehouse(status, id), Warehouse(email_config_id)
  - dsrForm(clientName, status, id), dsrForm(clientId, status, id)

## Expense line edit / delete (built 2026-12-17)
- Edit (amount, date, pay mode, receipt file, narration; charge only on a line not sent) and Delete on Expense Filling.
- Delete = ExpenseDetails.status '3' (user's choice, no new table). Queues / totals of this app skip it.
  **The old .NET app** may still count status '3' lines in reports that read every line: check once it is retired.
- Not done: undo a delete; edit / soft delete for console lines (consoleExpenseDetail keeps the old hard delete).

## Old browsers (Windows 7 office PCs, Chrome 109)
- Built for chrome109; src/theme/legacyColors.js re-writes color-mix / oklch / lab colours in rgb only in such a browser,
  src/theme/legacyPolyfills.js adds toSorted etc. Not tried on a real Chrome 109 yet (tested by forcing it:
  localStorage 'df-legacy-colors' = '1').

## Quotation (built 2026-12-15 as Masters → Quotations)
- Not built (decided): e-mail quotation, old "Check" step, KYC card fields, forced upper case, manifestQuotation, "per unit on value" (use Percent of assessable value).
- Quotation popup + Proforma Invoice: built in Billing (calculation in Node, quotation.calc.js; the SPs are not used).
- Bugs in the old calculation SPs (left untouched in the database; fixed in the Node calculation):
  - getQuotationByBE_SB_No_And_Date: mandatory lines missing when no unbilled expense; below-min returns max; some rate/percent lines fall back to flat; "actual" ignored in mandatory block; no-sub-client shipments match sub-client cards (double billing).
  - calculateApplicableAmountFromQuotationSlab: client-only join with TOP 1; decimal values between slabs give 0; tiered off by one.
  - getChargesFromQuotationInExpense: returns every charge, ignores validity/inactive charges.

## Untouched old modules (analysed 2026-12-15; proposal, waiting for user's OK)
- BUILD next: Manifest (UPS import console manifests, in daily use) as one Import page; Company Documents (licences/certificates register) as a Masters tab.
- PENDING (later, if asked):
  - Airway Bill (AWB stock + AWB form) → only test data so far; needs business go-ahead.
- DROP (dead/unused): Dispatch (3 real rows, last 2024-08), Courier (0 rows), HR documents (3 rows, 2024), Expense Upload from PDF (0 rows), broken BEO/LEO report links, standalone Barcode page (label already on Operation row).

## Company Documents (built 2026-12-15 as Masters → Company Documents)
- Not built: expiry e-mail reminders (outside service). Delete is soft (status 0, file kept); the old app hard-deleted row + file.
- Type is read from the document name (no type column in DocsManagement).

## Dashboard Analytics (built 2026-12-15 as Dashboard → Analytics tab, opens first)
- Not built: old per-chart detail lists (click a bar → BE list), "shipments per day by IGM / gatepass date" for one party (get_Statistic_By_IGM_Gatepass_With_Dtls), location chart filters (party, origin, year), Client Volume "one client over N years" graph (ClientWiseYearlyVolumeList).
- Pending IGM uses its own count query: the old SP get_IGM_Pending_Graph_With_Dtls takes ~9 s for detail joins.
- Speed: every figure is a full scan of Email_Configuration (text dates). Kept in server memory 5 min (stale-while-revalidate 1 h), default 30 days + yearly + pending warmed at start. Cold ranges: 7 days ~0.7 s, 90 days ~7 s, 1 year ~8 s on dev. Faster needs a date index/computed column (not allowed now).
- Agent / importer / money (added 2026-12-21, web + phone): first box "Agent" = clientName agents + importers that are not agents; an agent lists its importers (one alone is picked; none = the same name), an importer of its own is picked in both boxes. Year picker = 1 Jan to today's date of that year; 366-day limit kept. Money = newest bill receipt per job, live expense lines (status 0, not receipts), profit / loss = bills − expenses of billed jobs, with the same days last year. One scan reads both years. A filtered year read cold takes ~15 s on dev (phone waits up to 90 s); an index on Email_Configuration(BE_Or_SE_Date) INCLUDE (Record_Type, BE_Or_SE_No, ImporterExporter_Name, Port_Code, Country_Of_Origin, clientName) would make it ~1 s — asked, waiting for the go-ahead.
- Profit / loss is only as good as the bills: in 2025 only 810 of 15,161 import jobs have a bill receipt, so "loss" mostly means "not billed yet", not a real loss.

## Users
- KARAN has two active logins: 21 (real, per user 2026-12-15; created 2023-10) and 77 (created 2026-07-03, 6 menus). Manifest uploads began 2026-08, so 77 may be the one in use. Not deactivated; do it in Masters → Users once confirmed.

## Manifest (on hold, user 2026-12-15)
- Built as /manifest (upload, houses/hold, ZIP, TP letter, MAWB, TR-6, bill, Excel). User: skip further Manifest work for now — many changes are coming; revisit later before going live.

## Done 2026-12-15 (removed from the lists above)
- Work Queue: Excel on all tabs, Accounts Charge + "Date by" filters, Close expense & send, bulk auto-tick.
- DSR Review Plan / Return (old Operation Status, key dsr-plan); bulk expense open/close (key expense-bulk-close); dashboard dispatch counters removed.

## Mobile app (docuflow/mobile, Expo)
- Done: Step 1 (login, floating tabs, profile + appearance), Step 2 (Home counts, Jobs lists with filters, job tracker, party summary, global search), Step 3 (DSR tab: My plan / Not planned / All open / Closed, search, Plan / Return by long-press, DSR screen with status update, priority, close / reopen, history; tracker links to it).
- Step 4 done (Documents screen from the tracker: open / share the 4 job documents and each supporting file, upload from camera / photos / files with a type; new read-only APIs supporting-docs/list and supporting-docs/:docId/file).
- Step 5 done (Work tab: Expenses / Bills / Pay / Billing lists with counts, ⋮ status + type, search; job screen to approve / reject lines, approve / send back a bill, pay lines with transaction no + receipt from camera / photo / file; Billing is view only).
- Look (done): skeleton loading on every screen (also on filter change); slim tab bar with solid icon on the open tab; "Analytics" tab on Home; Job and Work cards show 4-6 quick facts (Job, pkgs / weight, duty / FOB, IGM / LEO, MAWB, docket, agent, approved / paid …); second-level text is black shades (light) / white shades (dark), not grey. Not yet seen on a real phone.
- Step 6 done: job tracker → "Add an expense · send for approval" (charge with search, amount, date, Receipted / Non-Receipted, receipt from camera / photo / file, narration, director switch, Add & next, send saved lines); Jobs → "+" New job (short manual form + BOE / SB file from camera / photo / file).
- Phone create forms, not yet: edit / delete an expense line, console expenses, close / reopen the filling, the job's file fields (client, cargo type, container …) and the full manual form stay on the web. Receipt / BOE photo upload from a real phone not tried yet (the browser test sent the same request with a PDF).
- Alerts (Step 7, done): in-app only, no new table. The app checks the expense / bill / pay counts and "my DSR plan" every 3 min while open, on resume, and about every 15 min in the background (Android decides the exact time); each rise becomes an item in Alerts (bell on Home, red badge) and a phone notification if switched on. Tap opens that Work tab. Not covered: nothing arrives when the app is force-closed (that would need real push + a df_push_tokens table, ask first). Home "Expenses / Bills / To pay today" tiles count only today's lines; the Work tabs count everything waiting.
- APK (Step 7, rebuilt 18-12-2026): mobile\dist\docuflow.apk (~21 MB, arm64 only, compressed native libs, 3 font weights). R8 keep rules for WorkManager are in app.json (without them the app closed at launch). Rebuild: run mobile\build-apk.ps1 (optional -ApiUrl). It mirrors the app to D:\dfb and builds there with JDK 17 + Android SDK in D:\Android (CMake 3.31.6). The API address is baked in at build time (default in build-apk.ps1: the public http://125.63.69.36:5002; -ApiUrl http://192.168.1.211:5002 for office Wi-Fi only). Signed with the debug key: fine for installing directly, not for the Play Store. Windows path limit is handled by plugins/withShortObjectPaths.js (CMAKE_OBJECT_PATH_MAX=240); the Windows long-path setting is not needed.
- Tabs (18-12-2026): Home, Jobs, Work, Warehouse, Menu. Menu holds Profile, DSR, Add BOE / SB, Alerts; new modules go there. Jobs has a floating + (Add BOE / SB, all web Manual fields).
- Scan (18-12-2026): every upload (BOE / SB document, expense receipt) takes Camera page by page, several photos, or a PDF. Each photo is compressed on the phone (1600 px wide, JPEG 60 %), several photos are joined into one A4 PDF. Not done: server-side compression for web uploads (would need sharp on the server, ask first).
- Text size +/- now works on the phone (metro inlineRem: false).
- Warehouse tab (18-12-2026): Stock in (find BE / SB, or No BE / SB yet = manual), condition photos straight from the camera (up to 10, each compressed), Inside list (days in, search) and an entry page with IN / OUT photos and Stock Out. Same /api/warehouse calls and rules as the web. Not on the phone yet: Link a manual entry to its BE / SB, Warehouse Report / Excel (web only).
- Lists on the phone (18-12-2026): Jobs, DSR, Work, Warehouse Inside / Report have a filter icon (bottom sheet, prefilled, From–To date pickers) and an Excel icon (Jobs: CSV of the rows on screen like the web; DSR / Work / Warehouse report: the server's own Excel). A search never uses the dates. Backend: /api/warehouse/items takes optional from / to (in date, ignored with a search) - restart the backend to get it. Date and time boxes use the phone's picker (@react-native-community/datetimepicker, needs the new APK).
- Phone 18-12-2026 (2): own calendar / time picker (no native package), Jobs date range in one line, Home "Waiting for you" (Today / All waiting, opens Work list filtered), alerts = one count call on open (no 15 min background task, no phone notifications; expo-notifications, expo-background-task, expo-task-manager removed), profile picture (backend /api/profile/photo, file in backend/uploads/avatars/<userId>.jpg, no table change; set AVATARS_DIR on the office server if wanted). Restart the backend for the photo routes.
- Brand 18-12-2026: name Ubiq 360 (app, web, login, sidebar), icons / favicon / splash from the UBIQ 360 logo (mobile/assets, frontend/public), animated opening (src/components/AnimatedSplash.js). Android package is now com.committedcargo.ubiq360 (the old Docuflow app on a phone stays a separate app: uninstall it). Play Store: upload key not made yet (user runs keytool), then .\build-apk.ps1 -Bundle -> dist\ubiq360.aab; store icon + feature graphic in mobile/assets/store. Still needed for Play: privacy policy URL, Data safety form, screenshots. Internal localStorage keys still say docuflow- on purpose (renaming them signs everyone out).
- Dates: every date on the phone shows as dd-mm-yyyy (lib/dates dmy); expense lines show the date as a chip, waiting lines in amber with days waited.
- All uploads (BOE / SB, expense receipt, payment receipt, supporting docs, warehouse) use one picker with camera + several files, and photos are compressed on the phone.
- Not yet checked on a real phone: install, camera, share sheet, receipt / BOE photo upload, notifications, background check.
- Work tab: bills are made / sent only on the web; break bulk (console) bills not on the phone; bulk approve of bills not on the phone. Pay with a receipt photo not tried from the phone UI (web picker cannot be driven in tests; the same API was tried).
- Documents: camera and phone share sheet not tried on a real phone yet (Expo web has no camera); office files are not on the laptop, so opening was tried only with a test upload.
- Jobs tab shows only the newest rows when the server cuts a long list ("truncated"); no paging on the phone yet.
- Home counts take ~5 s on the first open of the day (same dashboard query as the web).
- DSR text search takes 1.7–2.5 s (LIKE over all columns of ~600k DSRs, same as the web). Saving a status / Plan / Return / Close from the phone was not tried on real rows during testing (it writes history); try once with a test DSR.

## Import / Export list, mail documents, tracking (18-12-2026)
- BOE letters use the old colours (H yellow, c blue / yellow on Export, f and b/L green, g red). A tab change resets the filters only.
- Mail documents (envelope button above the list + one per row): read-only view / download from the CHA_EMAIL mailbox (backend modules/customs/mailDocuments). Folders are opened with EXAMINE, so mails are never moved, marked read or deleted. Tried only on a fake mail server; first real use still to be checked.
- Update shipment details: LDB, ACMES, ICEGATE 02, ICEGATE 09 (Export: ACMES) through ULIP, and Print challan (saves a changed client first). Nothing from ULIP is saved. Tried only on a fake ULIP; first real use still to be checked. Not built: the old 15-minute ULIP jobs that fill IGM date, gatepass and tracking.
- Today / date list "Failed query": on the dev PC it was the 120 s time limit with the PC out of memory (Expo web's NativeWind process held 4.6 GB, SQL Server had 0.3 GB). Restart "expo start" when the PC gets slow.

### Web app on a phone (18-12-2026)
- Below 768 px every list shows cards (components/ui/phone-cards.jsx): title, status and 3-4 values; "More" shows the other columns, so nothing is missing. Filters fold behind "Filters" (components/common/FilterForm.jsx). The computer layout is unchanged.
- Checked at 375 px in a browser with made-up data (32 pages, no sideways scroll). Not yet seen on a real phone or with real rows.

### Mail import (18-12-2026)
- backend modules/customs/mailImport: imports the customs mails of CHA_EMAIL by itself like the old ExecuteTaskServiceCallJob (first copy, final copy, gatepass, customs copy + items, acknowledgement, query), through the same old procedures. New mails come in within seconds (IMAP IDLE); a full check runs every 10 minutes. The mailbox is only read. Off unless MAIL_IMPORT=1 in backend/.env.
- New table `df_mail_import` (`backend/db/sql/003_df_mail_import.sql`): one row per mail with status done / skipped / failed and the reason. It is not created on BPM_DB, so the importer does not start on the live database. Before the new app moves to BPM_DB, switch off the old mail job first.
- `npm run mail:check [100]`: read-only; compares what the new reader finds in the PDFs on disk with what the old app stored. Run it at the office before MAIL_IMPORT=1: the reader matched iTextSharp on the sample PDFs, but no real BE / SB PDF is on this PC.
- Tried only with a fake mail server and made-up PDFs. Not built: the old checklist mail -> DSR job and the ULIP jobs.
- Saving a job took 4-5 s in the old trigger trg_MasterInsert (it read all of dsrForm). New index IX_df_dsrForm_recordType_boeNo (in 002_performance_indexes.sql, user's OK 18-12-2026) brings it under 1 s. Applied to BPM_DB_DEV on the dev PC; at the office it is made at the next server start.
- Like the old app, a mail is trusted by its subject, not its sender. An allowed-sender list would be safer.
- Manual Add BOE / SB stored its created time 5:30 hours early; fixed for new entries.

### Phone app on the public address (18-12-2026)
- Every phone page now has its own name in the header (Job Details, DSR Status & History, Expense Filling, Expense / Bill Approval, Expense Payment, Billing, Party Summary, Warehouse Entry); BE / SB no and party are in the line below. Needs a new APK.
- http://125.63.69.36:5002 works from a phone on mobile data (checked 18-12-2026); it does not answer from the dev PC inside the office network, so office Wi-Fi still has to be checked.
- The public address is plain http: passwords travel unencrypted. Needs a domain + HTTPS; iPhone blocks plain http by default, so it is needed before an iPhone build.
- iPhone: mobile/eas.json is ready (profiles: production = TestFlight / Play .aab, apk = Android file). .easignore in the repository root sends only mobile/ to Expo. The API address for cloud builds is in eas.json, not build-apk.ps1. No cloud build made yet; the app was never run on an iPhone.
- app.json allows plain http on iPhone (NSAllowsArbitraryLoads) only because the API has no HTTPS yet: remove it after HTTPS, before the App Store.

### Still open after 18-12-2026
- Web on a phone: look at it once on a real phone with real data; tell which fields should show before "More".
- Phone app: the Jobs list has no coloured c / f / b / g letters (the documents are under Jobs, job, Documents).
- Office server: run `npm install` in backend (new library imapflow), build the web app, restart PM2. The phone app needs this backend too (search by BE no without a date, DSR status "Other", profile photo).
- Office server: check that c / f / b / g open. The PDFs are only on its D:\ drive, so backend/.env there needs DOCS_ROOT=D:\ (this PC has only the links, so "not found" is normal here).
- First real use of the mailbox and of ULIP (LDB, ACMES, ICEGATE) still to be checked.
- Office: put the mail importer into use (steps above). After the old app stops: the ULIP jobs (every 15 minutes) for IGM date, gatepass and tracking.
- Release pending takes about 8 s: it runs the old procedure ViewReleasePendingAtOperation. Can be rewritten like the today / date lists.
- Web: "Other" status in the DSR status window (the phone has it).
- Phone: Mail documents and the LDB / ACMES / ICEGATE / Print challan buttons are web only.
- Play Store: upload key (user runs keytool), privacy policy page, Data safety form, screenshots.
- Nothing of this work is committed to git yet.

## Phone app: Masters (21-12-2026)
- Menu > Masters: one card per master the user may open (Branch, Department, Agents, Users, E-mail notification, Cargo type, Charges, Status, Company Documents).
- Each master: title on top, search, filters, Excel (CSV of the rows shown), cards, floating + to add; tap a card to edit, enable / disable from the form.
- Agents: addresses (add / edit / delete) and KYC files (upload, open, remove for Admin / Director) under the form. Users: Permissions page.
- Without the master's own page (only its report) the form is view only and there is no + button.
- Same APIs as the web; nothing new on the server. Needs a new EAS build to reach the phones.
- Not on the phone yet: the web's duplicate-name check runs only on the rows already loaded (the server still refuses a real duplicate).

## Expense, job page, analytics filter (21-12-2026)
- Phone Expense Filling: web's Shipment fields (cargo type, agent, sub-agent, file by, chargeable WT, container type / size / qty / no's, clearance type), Expense By (fills narration), all job facts, Expense close / Open again.
- Phone Job Details: Shipment section is a highlighted card with groups (Reference, Transport, Cargo, People).
- Analytics (web + phone): Client / port filter from a bottom sheet. Port alone = each client at that port and how many times; client alone = ports used. Yearly and Pending cards hide while filtered (they are office-wide).
- Phone Import / Export switch text was hidden (buttons 0 wide): fixed in Segmented.
- Needs a backend restart (new summary filters) and a new EAS build for the phone.
- Session (done 21-12-2026): web 1 day (JWT_EXPIRES_IN=1d), phone 30 days (JWT_MOBILE_EXPIRES_IN=30d, login sends app: mobile). Every app open / page reload renews it from that moment. An expired session opens the login page with no API call; a page left open logs out by itself. Office .env needs the two lines. Not possible without a new table: logging out one device from the server (tokens cannot be cancelled one by one).

## Phone app: Quotation (21-12-2026)
- Menu > Quotation (users with the Quotation or Quotation View page). List with search, filters (status, validity, Import/Export, Air/Sea, client), Excel; a card opens the quotation: terms, client block, every charge line with slab rows, Estimate (live, server-priced like billing, share as PDF), Rate card as PDF (share sheet).
- Quotation page only: + new, Edit, Copy, Renew (opens 30 days before the end), Make active / inactive; form with ports, container, and charge lines (flat, per unit, percent, slab with rows, at actual). Quotation View only: view, estimate, share. Same APIs and server checks as the web.
- Server: quotation form options read the port codes of every shipment (~35 s on the big table). Now read once at start-up (after the job index) and refreshed in the background every 10 min, so the form opens at once on web and phone. Needs a backend restart.
- Not tried on a real phone: PDF share of the rate card / estimate (Expo web opens the print window instead).

## Phone app: expense line edit / delete (21-12-2026)
- Expense Filling on the phone: each line the operation team may still change has Edit and Delete (same API and rules as the web). Edit sheet: charge (only while the line is not sent; not a director / straight-to-billing charge), amount, date, Receipted / Non-Receipted, new receipt (photos or file; the old one stays unless replaced or Non-Receipted), narration; warns when the line goes back to the director. Delete asks first; the line leaves the totals (the web keeps it in red).
- No buttons on a paid / billed line, or when the filling is closed or the bill is with approval / approved (one line says why). Console lines: delete only (the server does not edit them).
- The list shows a change or delete at once; the page reloads from the server behind it.

## Phone app: billing (21-12-2026)
- Work > Billing, a job: "Make bill" (bill no, amount, bill as PDF or photos made one PDF; switch "Send for approval at once", or "Close expense and send" when the filling is open and the user has the Operation page). Disabled with the reason when lines are not through (not sent / with director / not paid) or a bill exists. A made bill: "Send for approval" / "Close expense and send for approval".
- Work > Billing list: long-press jobs to tick → Mark bulk, Take out, Bulk bill (one party, 2+ bulk jobs; one receipt), Send the made bills. Ticking a bulk job in the Bulk list ticks that party's bulk jobs.
- Work > Bills list (director): long-press bills to tick → Approve all ticked, with the total.
- Fixed: "Paid expenses" on the bill card counted the bill's own receipt line.
- Still web only: break bulk (console) bills, the billing filters by branch / division / party, the quotation estimate on a job (proforma).
