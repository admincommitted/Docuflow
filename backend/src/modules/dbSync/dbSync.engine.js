import mssql from 'mssql';
import {
  TABLES_SQL,
  applySql,
  bucketsSql,
  columnChanges,
  createTableSql,
  quote,
  readRowsSql,
  sharedColumns,
  stageSql,
  stageType,
  tablesOf,
} from './dbSync.sql.js';

// Makes every old table of the target (this app's database) equal to the source (the old software's database).
// The source is only ever read. Rows are compared in blocks of 1,000 ids by a hash made on each server, and only the
// blocks that differ travel, so an hourly run moves little.

const BUCKET = 1000;
const BLOCKS_PER_COPY = 5;
const RECENT_IDS = 50_000; // the newest rows get the strong (slower) hash on every run
const BIG_TABLE = 2_000_000; // from this many rows on, an hourly run looks at the newest ids only
const BIG_TABLE_RECENT = 300_000;
const SHRUNK = 0.5; // a source table with less than half of our rows is not trusted (wrong or half restored database)
const SHRUNK_FROM_ROWS = 1000;

const block = (id) => Math.floor(id / BUCKET) * BUCKET;

/** The blocks of ids that are not the same on both sides. */
async function differingBuckets(source, target, names, id, columns, options) {
  const ask = (pool, name) =>
    pool
      .request()
      .query(bucketsSql(name, id, columns, { size: BUCKET, ...options }))
      .then((r) => r.recordset);
  const [theirs, ours] = await Promise.all([ask(source, names.source), ask(target, names.target)]);
  const textOf = (row) => `${row.n}|${row.quick}|${row.strong}`;
  const mine = new Map(ours.map((row) => [Number(row.bucket), textOf(row)]));
  const differs = new Set();
  for (const row of theirs) {
    const bucket = Number(row.bucket);
    if (mine.get(bucket) !== textOf(row)) differs.add(bucket);
    mine.delete(bucket);
  }
  for (const bucket of mine.keys()) differs.add(bucket);
  return differs;
}

/** [3, 4, 5, 9] -> [{ from: 3000, to: 6000 }, { from: 9000, to: 10000 }] */
export function rangesOf(buckets) {
  const ranges = [];
  for (const bucket of [...buckets].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    const from = bucket * BUCKET;
    if (last && last.to === from && from - last.from < BLOCKS_PER_COPY * BUCKET) last.to = from + BUCKET;
    else ranges.push({ from, to: from + BUCKET });
  }
  return ranges;
}

const BULK_TYPES = {
  text: () => mssql.NVarChar(mssql.MAX),
  short: () => mssql.VarChar(50),
  int: () => mssql.Int,
  smallint: () => mssql.SmallInt,
  tinyint: () => mssql.TinyInt,
  bit: () => mssql.Bit,
  float: () => mssql.Float,
  real: () => mssql.Float,
};

/** Copies one range of ids in one transaction. The target's own triggers stay off meanwhile: the source's ran already. */
async function copyRange(source, target, names, table, columns, range, { runId, triggers, log }) {
  const rows = (await source.request().query(readRowsSql(names.source, table.id.name, columns, range.from, range.to)))
    .recordset;
  const transaction = new mssql.Transaction(target);
  await transaction.begin();
  try {
    await transaction.request().batch(`SET XACT_ABORT ON; SET LOCK_TIMEOUT 30000; ${stageSql(columns)}`);
    if (rows.length) {
      const stage = new mssql.Table('#stage');
      for (const column of columns)
        stage.columns.add(column.name, BULK_TYPES[stageType(column).kind](), { nullable: true });
      for (const row of rows) stage.rows.add(...columns.map((column) => row[column.name]));
      await transaction.request().bulk(stage);
    }
    const each = (word) => triggers.map((name) => `${word} TRIGGER ${quote(name)} ON ${names.target};`).join(' ');
    if (triggers.length) await transaction.request().batch(each('DISABLE'));
    const { recordset } = await transaction.request().batch(
      applySql(names.target, table.name, table.id.name, columns, {
        ...range,
        runId,
        hasIdentity: table.id.isIdentity,
        ...(log ? { log } : {}),
      }),
    );
    if (triggers.length) await transaction.request().batch(each('ENABLE'));
    await transaction.commit();
    return recordset[0];
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

/**
 * One table. full: every row by the strong hash. names: { source, target } as written in SQL (tests use temp tables).
 * Returns { added, changed, removed }.
 */
export async function syncTable({
  source,
  target,
  names,
  sourceTable,
  table,
  columns,
  full,
  runId,
  triggers = [],
  log,
  stopped,
}) {
  const total = { added: 0, changed: 0, removed: 0 };
  const id = table.id.name;
  const top = async (pool, name) =>
    Number((await pool.request().query(`SELECT MAX(${quote(id)}) AS top_id FROM ${name}`)).recordset[0].top_id) || 0;
  const last = Math.max(...(await Promise.all([top(source, names.source), top(target, names.target)])));
  const find = (options) => differingBuckets(source, target, names, id, columns, options);
  const hashAll = !source.isOldServer;
  const big = sourceTable.rows >= BIG_TABLE;

  const buckets = new Set();
  const add = (found) => found.forEach((bucket) => buckets.add(bucket));
  if (full && !big) add(await find({ strong: true, hashAll }));
  else {
    add(await find({ strong: false, from: big && !full ? block(last - BIG_TABLE_RECENT) : undefined }));
    add(await find({ strong: true, hashAll, from: block(last - RECENT_IDS) }));
  }

  for (const range of rangesOf(buckets)) {
    if (stopped?.()) break;
    const done = await copyRange(source, target, names, table, columns, range, { runId, triggers, log });
    for (const key of Object.keys(total)) total[key] += done[key];
  }
  return total;
}

const readTables = async (pool) => tablesOf((await pool.request().query(TABLES_SQL)).recordset);

/** New tables and columns of the source are made in the target; nothing is ever dropped. */
async function syncStructure(source, target, notes) {
  const theirs = await readTables(source);
  let ours = await readTables(target);
  let changed = false;
  for (const [key, table] of theirs) {
    const mine = ours.get(key);
    const { changes, differs } = mine
      ? columnChanges(table, mine)
      : { changes: [{ column: 'new table', sql: createTableSql(table) }], differs: [] };
    if (differs.length) notes.push(`${table.name}: the type of ${differs.join(', ')} is not the same`);
    for (const change of changes) {
      try {
        await target.request().batch(change.sql);
        changed = true;
        console.log(`[DB sync] ${table.name}: added ${change.column}`);
      } catch (error) {
        notes.push(`${table.name} (${change.column}): ${error.message}`);
      }
    }
  }
  if (changed) ours = await readTables(target);
  return { theirs, ours };
}

/** Every table. Returns { added, changed, removed, notes }; one table that fails does not stop the others. */
export async function syncDatabases({ source, target, full, runId, stopped }) {
  const notes = [];
  const total = { added: 0, changed: 0, removed: 0 };
  const { theirs, ours } = await syncStructure(source, target, notes);
  if (!theirs.size) throw new Error('The old database shows no tables to this login.');

  const rowsOf = async (text) => (await target.request().query(text)).recordset;
  const triggers = await rowsOf(`SELECT OBJECT_NAME(parent_id) AS tableName, name FROM sys.triggers
    WHERE parent_class = 1 AND is_disabled = 0`);
  // foreign keys are not checked while tables are copied one after the other; all of them are on again at the end, also
  // those an interrupted earlier run left off
  const keys = await rowsOf('SELECT OBJECT_NAME(parent_object_id) AS tableName, name FROM sys.foreign_keys');
  const eachKey = (word) =>
    keys.map((key) => `ALTER TABLE dbo.${quote(key.tableName)} ${word} CONSTRAINT ${quote(key.name)};`).join(' ');

  if (keys.length) await target.request().batch(eachKey('NOCHECK'));
  try {
    for (const [key, sourceTable] of theirs) {
      if (stopped?.()) {
        notes.push('Stopped before the end');
        break;
      }
      const table = ours.get(key);
      if (!table) continue; // could not be made: already in the notes
      const columns = sharedColumns(sourceTable, table);
      const odd = columns.filter((column) => !stageType(column));
      try {
        if (!table.id || !sourceTable.id || table.id.name.toLowerCase() !== sourceTable.id.name.toLowerCase()) {
          if (sourceTable.rows) notes.push(`${table.name}: no number id, not copied`);
          continue;
        }
        if (odd.length) throw new Error(`columns of an unknown type: ${odd.map((column) => column.name).join(', ')}`);
        if (table.rows >= SHRUNK_FROM_ROWS && sourceTable.rows < table.rows * SHRUNK)
          throw new Error(`the old database has only ${sourceTable.rows} rows, here ${table.rows}: not copied`);
        const name = `dbo.${quote(table.name)}`;
        const done = await syncTable({
          source,
          target,
          names: { source: `dbo.${quote(sourceTable.name)}`, target: name },
          sourceTable,
          table,
          columns: columns.map((column) => ({ ...column, ...targetTypeOf(column, table) })),
          full,
          runId,
          triggers: triggers.filter((trigger) => trigger.tableName === table.name).map((trigger) => trigger.name),
          stopped,
        });
        for (const field of Object.keys(total)) total[field] += done[field];
        if (done.added || done.changed || done.removed)
          console.log(`[DB sync] ${table.name}: ${done.added} added, ${done.changed} changed, ${done.removed} removed`);
      } catch (error) {
        notes.push(`${table.name}: ${error.message}`);
        console.error(`[DB sync] ${table.name}: ${error.message}`);
      }
    }
  } finally {
    if (keys.length) await target.request().batch(eachKey('CHECK'));
  }
  return { ...total, notes };
}

/** The value is written with the target's own type. */
function targetTypeOf(column, table) {
  const mine = table.columns.find((item) => item.name.toLowerCase() === column.name.toLowerCase());
  return { type: mine.type, maxLength: mine.maxLength, precision: mine.precision, scale: mine.scale };
}
