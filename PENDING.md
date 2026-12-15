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

## Users
- KARAN has two active logins: 21 (real, per user 2026-12-15; created 2023-10) and 77 (created 2026-07-03, 6 menus). Manifest uploads began 2026-08, so 77 may be the one in use. Not deactivated; do it in Masters → Users once confirmed.

## Manifest (on hold, user 2026-12-15)
- Built as /manifest (upload, houses/hold, ZIP, TP letter, MAWB, TR-6, bill, Excel). User: skip further Manifest work for now — many changes are coming; revisit later before going live.

## Done 2026-12-15 (removed from the lists above)
- Work Queue: Excel on all tabs, Accounts Charge + "Date by" filters, Close expense & send, bulk auto-tick.
- DSR Review Plan / Return (old Operation Status, key dsr-plan); bulk expense open/close (key expense-bulk-close); dashboard dispatch counters removed.
