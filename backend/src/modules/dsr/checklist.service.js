import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { clients, dsrForm, dsrStatus, statusSegment } from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { CHECKLIST_KEYS, parseChecklistLines, pdfLines } from './checklistPdf.js';
import {
  appendHistory,
  daysOpen,
  dsrColumns,
  fieldErrors,
  formValues,
  historyEntry,
  istStamps,
  toIsoDate,
} from './dsrWrite.js';

// DSR > Checklist: read a BE checklist PDF, save a DSR (new, or into the one with the same BE), and the shared
// get / edit of one DSR (the Review tab opens the same form). Written here instead of the old SaveDSRForm /
// EditDSRForm procedures: those overwrote created / created_by, blanked every empty box, lost statusCounter and
// deleted a duplicate row on edit.

const LOOKUP_LIMIT = 5;
const STATUS_DESCRIPTION_MAX = 100;

const summaryColumns = {
  id: dsrForm.id,
  jobId: dsrForm.jobId,
  boeNo: dsrForm.boeNo,
  boeFilled: dsrForm.boeFilled,
  recordType: dsrForm.recordType,
  clientName: dsrForm.clientName,
  importer: dsrForm.importerExporterName,
  boeStatus: dsrForm.boeStatus,
  created: dsrForm.created,
  createdBy: dsrForm.createdBy,
  status: dsrForm.status,
};

const stamp = (value) => (value ? String(value).replace('T', ' ').slice(0, 16) : null);

const toSummary = ({ status, created, ...row }) => ({
  ...row,
  created: stamp(created),
  status: status === false ? 'closed' : 'open',
});

/** PDF buffer -> parsed fields; 400 when the PDF has no text layer (a scan) or no checklist labels. */
export async function readChecklist(buffer) {
  let lines;
  try {
    lines = await pdfLines(buffer);
  } catch {
    throw new BadRequestError('This PDF could not be read (damaged or password protected?)');
  }
  const result = parseChecklistLines(lines);
  const hasText = lines.join('').replace(/\s/g, '').length > 0;
  if (!hasText || !result.found.length) {
    throw new BadRequestError(
      hasText
        ? 'No checklist details found in this PDF (scanned image or not a BE checklist?)'
        : 'No text found in this PDF (scanned image?)',
    );
  }
  return { ...result, total: CHECKLIST_KEYS.length };
}

/** The old upsert key: BE No + BE date + record type (BE date may be stored as yyyy-mm-dd or dd-mm-yyyy). */
function beKeyCondition(boeNo, boeFilled, recordType) {
  const iso = toIsoDate(boeFilled);
  if (!boeNo || !iso || !recordType) return null;
  const [year, month, day] = iso.split('-');
  return and(
    eq(dsrForm.boeNo, boeNo),
    inArray(dsrForm.boeFilled, [iso, `${day}-${month}-${year}`, `${day}/${month}/${year}`]),
    eq(dsrForm.recordType, recordType),
  );
}

const findRows = (where) =>
  db.select(summaryColumns).top(LOOKUP_LIMIT).from(dsrForm).where(where).orderBy(desc(dsrForm.id));

/**
 * Existing DSRs for the given values: by the BE key (what a save updates), else by Job Id, else by BE No alone
 * (the Find box). matchedBy says which one matched.
 */
export async function lookup({ boeNo, boeFilled, recordType, jobId }) {
  const beKey = beKeyCondition(boeNo, boeFilled, recordType);
  if (beKey) {
    const rows = await findRows(beKey);
    if (rows.length) return { matchedBy: 'be', rows: rows.map(toSummary) };
  }
  if (jobId) {
    const rows = await findRows(eq(dsrForm.jobId, jobId));
    if (rows.length) return { matchedBy: 'job', rows: rows.map(toSummary) };
  }
  if (boeNo && !beKey) {
    const rows = await findRows(eq(dsrForm.boeNo, boeNo));
    if (rows.length) return { matchedBy: 'boeNo', rows: rows.map(toSummary) };
  }
  return { matchedBy: null, rows: [] };
}

async function statusText(recordType, step) {
  const [row] = await db
    .select({ text: statusSegment.statusDesc })
    .from(statusSegment)
    .where(and(eq(statusSegment.recordType, recordType), eq(statusSegment.statusStep, step)));
  if (!row?.text) throw fieldErrors({ status: 'Pick a status from the list' });
  return row.text.trim();
}

async function clientNameOf(clientId, run = db) {
  const [row] = await run.select({ name: clients.clientName }).from(clients).where(eq(clients.clientId, clientId));
  if (!row) throw fieldErrors({ clientId: 'Party not found' });
  return row.name?.trim() || null;
}

function requireFields(values, keys) {
  const errors = {};
  for (const key of keys) if (values[key] === undefined || values[key] === null) errors[key] = 'Required';
  if (values.recordType && !['Import', 'Export'].includes(values.recordType)) errors.recordType = 'Import or Export';
  if (Object.keys(errors).length) throw fieldErrors(errors);
}

const dayCount = (existing, releaseDt) => {
  const days = daysOpen(existing.created, releaseDt);
  return days === null ? existing.totalDay : String(days);
};

const rowById = async (id, run = db) => {
  const [row] = await run.select().from(dsrForm).where(eq(dsrForm.id, id));
  return row;
};

/**
 * Save from the Checklist tab: into targetId (the user confirmed it), else into the DSR with the same BE key, else a
 * new DSR. On an existing DSR only the boxes the user filled are written. Returns { id, created }.
 */
export async function saveChecklist({ fields, statusStep, targetId }, user) {
  const values = dsrColumns(fields, 'fill');
  requireFields(values, ['jobId', 'recordType', 'clientId']);
  const now = istStamps();
  const status = statusStep ? await statusText(values.recordType, statusStep) : null;
  values.clientName = await clientNameOf(values.clientId);

  return db.transaction(async (tx) => {
    let existing = null;
    if (targetId) {
      existing = await rowById(targetId, tx);
      if (!existing) throw new NotFoundError(`DSR #${targetId} not found`);
    } else {
      const beKey = beKeyCondition(values.boeNo, values.boeFilled, values.recordType);
      if (beKey) [existing] = await tx.select().top(1).from(dsrForm).where(beKey).orderBy(desc(dsrForm.id));
    }
    if (!existing && !status) throw fieldErrors({ status: 'Pick the current status' });

    const entry = status ? historyEntry(status, user.name, now.history) : null;
    const statusColumns = status
      ? { boeStatus: status, statusCounter: statusStep, currStatus: appendHistory(existing?.currStatus, entry) }
      : {};

    let id;
    if (existing) {
      id = existing.id;
      const merged = { ...existing, ...values };
      await tx
        .update(dsrForm)
        .set({
          ...values,
          ...statusColumns,
          totalDay: dayCount(existing, merged.releaseDt),
          ...(existing.dsrUserId ? {} : { dsrUserId: user.id }),
          updated: now.stamp,
          updatedBy: user.name,
        })
        .where(eq(dsrForm.id, id));
    } else {
      const [inserted] = await tx
        .insert(dsrForm)
        .output({ id: dsrForm.id })
        .values({
          ...values,
          ...statusColumns,
          totalDay: String(daysOpen(now.stamp, values.releaseDt) ?? 0),
          status: true,
          dsrUserId: user.id,
          created: now.stamp,
          createdBy: user.name,
        });
      id = inserted.id;
    }

    if (status) {
      await tx.insert(dsrStatus).values({
        jobId: values.jobId ?? existing?.jobId ?? null,
        description: `${status} (Up. By ${user.name})`.slice(0, STATUS_DESCRIPTION_MAX),
        type: 'Public',
        status: true,
        createdBy: user.name,
        created: now.stamp,
      });
    }
    return { id, created: !existing };
  });
}

/** One DSR for the form: every field as the form wants it, plus status, history and who / when. */
export async function getDsr(id) {
  const row = await rowById(id);
  if (!row) throw new NotFoundError(`DSR #${id} not found`);
  const fields = formValues(row);
  const totalDays = daysOpen(row.created, fields.releaseDt);
  if (totalDays !== null) fields.totalDay = String(totalDays);
  return {
    id: row.id,
    fields,
    status: row.status === false ? 'closed' : 'open',
    statusStep: row.statusCounter ?? null,
    boeStatus: row.boeStatus || '',
    history: row.currStatus || '',
    created: stamp(row.created),
    createdBy: row.createdBy || '',
    updated: stamp(row.updated),
    updatedBy: row.updatedBy || '',
    totalDays,
  };
}

/**
 * Edit one DSR (only the keys sent; an empty value clears the box). The status history is changed from the Review
 * tab, not here. Another DSR with the same BE key is refused (the old EditDSRForm merged it and deleted the other).
 */
export async function updateDsr(id, fields, user) {
  const existing = await rowById(id);
  if (!existing) throw new NotFoundError(`DSR #${id} not found`);
  const values = dsrColumns(fields, 'set');
  delete values.totalDay;
  const merged = { ...existing, ...values };
  requireFields(merged, ['jobId', 'recordType', 'clientId']);
  if (!Object.keys(values).length) return { id, changed: false };

  const beKey = beKeyCondition(merged.boeNo, merged.boeFilled, merged.recordType);
  if (beKey) {
    const [other] = await db
      .select(summaryColumns)
      .top(1)
      .from(dsrForm)
      .where(and(beKey, ne(dsrForm.id, id)))
      .orderBy(desc(dsrForm.id));
    if (other) {
      throw new ConflictError(
        `DSR #${other.id} (Job ${other.jobId || '-'}) already has BE ${merged.boeNo} of ${toIsoDate(merged.boeFilled)}. ` +
          'Open that DSR instead, or change the BE No / date.',
        { details: { otherId: other.id } },
      );
    }
  }
  if (values.clientId !== undefined) values.clientName = await clientNameOf(values.clientId);

  const now = istStamps();
  await db
    .update(dsrForm)
    .set({
      ...values,
      totalDay: dayCount(existing, merged.releaseDt),
      updated: now.stamp,
      updatedBy: user.name,
    })
    .where(eq(dsrForm.id, id));
  return { id, changed: true };
}
