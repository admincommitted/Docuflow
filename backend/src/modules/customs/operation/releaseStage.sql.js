import { sql } from 'drizzle-orm';

// Where a job is, for the lists, the dashboard and Analytics (one rule, so a count always equals its list).
// Every job of the last 6 months is in exactly one of these (npm run check:lists proves it):
//   Release pending: no gatepass yet, by BE / SB date, also when no DSR was made for the job.
//   Gatepass: gatepass issued, not handed over, by gatepass date.
//   Released: handed over (DSR planning status "Out") or its DSR was closed by hand. An ex-bond BE has no gatepass and
//   goes straight here. Nobody plans Export jobs, so for them the gatepass is the last step.
// The old software looked only at the planning status: a job with its gatepass stayed in Release Pending until someone
// planned it, a 'Pending' one was in both lists, and every Export of 6 months counted as "Handover pending".
// `e` = Email_Configuration, `df` = the job's DSR (JOB_DSR).

/** The one DSR of a job (BE / SB no + day); of two, the handed-over one, else the newest. */
export const JOB_DSR = sql`
  OUTER APPLY (SELECT TOP 1 d.id, d.status, d.planingStatus, d.boeStatus, d.updated_by, d.created_by
    FROM dsrForm d WITH (NOLOCK)
    WHERE d.boeNo = e.BE_Or_SE_No AND TRY_CAST(d.boeFilled AS date) = TRY_CONVERT(date, e.BE_Or_SE_Date, 105)
    ORDER BY CASE WHEN LTRIM(RTRIM(d.planingStatus)) = 'Out' THEN 0 ELSE 1 END, d.id DESC) df`;

export const HAS_GATEPASS = sql`(ISNULL(LTRIM(RTRIM(e.eGatepass_Date)), '') <> '' OR ISNULL(e.gatepass_url, '') NOT IN ('', '#'))`;
export const IS_OUT = sql`(ISNULL(LTRIM(RTRIM(df.planingStatus)), '') = 'Out' OR ISNULL(df.status, 1) = 0)`;

const PENDING_MONTHS = 6;
/** Older jobs without a gatepass were never finished in the system. */
export const RELEASE_PENDING = sql`TRY_CONVERT(date, e.BE_Or_SE_Date, 105) >= DATEADD(MONTH, -${sql.raw(String(PENDING_MONTHS))}, CAST(DATEADD(MINUTE, 330, GETUTCDATE()) AS date))
  AND NOT ${HAS_GATEPASS} AND NOT ${IS_OUT}`;

/** Leo_date holds 'NO.' (and a few other texts) while there is no LEO, so "not empty" does not mean LEO given. */
export const HAS_LEO = sql`ISNULL(e.Leo_date, '') LIKE '[0-3][0-9]-%'`;
