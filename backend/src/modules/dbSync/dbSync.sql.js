// SQL text of the database sync. Names come from sys.tables / sys.columns, never from a user, and are always quoted.

export const quote = (name) => `[${String(name).replace(/]/g, ']]')}]`;

export const TABLES_SQL = `
  SELECT t.name AS tableName, c.name, ty.name AS type, c.max_length AS maxLength, c.precision, c.scale,
    c.is_nullable AS nullable, c.is_identity AS isIdentity, c.is_computed AS computed,
    CAST(CASE WHEN EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i
      ON i.object_id = ic.object_id AND i.index_id = ic.index_id AND i.is_primary_key = 1
      WHERE ic.object_id = c.object_id AND ic.column_id = c.column_id) THEN 1 ELSE 0 END AS BIT) AS inKey,
    (SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = t.object_id AND p.index_id IN (0, 1)) AS tableRows
  FROM sys.tables t
  JOIN sys.columns c ON c.object_id = t.object_id
  JOIN sys.types ty ON ty.user_type_id = c.user_type_id
  WHERE t.is_ms_shipped = 0 AND SCHEMA_NAME(t.schema_id) = 'dbo'
    AND t.name NOT LIKE 'df[_]%' AND t.name <> 'sysdiagrams'
  ORDER BY t.name, c.column_id`;

/** rows of TABLES_SQL -> Map(table name in lower case -> { name, rows, columns, id }); id = the number column of a row */
export function tablesOf(rows) {
  const tables = new Map();
  for (const row of rows) {
    const key = row.tableName.toLowerCase();
    if (!tables.has(key)) tables.set(key, { name: row.tableName, rows: Number(row.tableRows) || 0, columns: [] });
    tables.get(key).columns.push(row);
  }
  for (const table of tables.values()) {
    const keys = table.columns.filter((column) => column.inKey);
    const id = table.columns.find((column) => column.isIdentity) || (keys.length === 1 ? keys[0] : null);
    table.id = id && ['int', 'bigint', 'smallint', 'tinyint'].includes(id.type) ? id : null;
  }
  return tables;
}

const isText = (column) => column.type.endsWith('char');
const isWide = (column) => /^n(var)?char$/.test(column.type);

/** varchar(50), decimal(18,2) ... as written in CREATE TABLE */
export function typeOf(column) {
  const { type, maxLength, precision, scale } = column;
  if (isText(column) || type.endsWith('binary')) {
    const size = maxLength === -1 ? 'MAX' : isWide(column) ? maxLength / 2 : maxLength;
    return `${type}(${size})`;
  }
  if (type === 'decimal' || type === 'numeric') return `${type}(${precision},${scale})`;
  if (['datetime2', 'time', 'datetimeoffset'].includes(type)) return `${type}(${scale})`;
  return type;
}

export const createTableSql = (table) => {
  const keys = table.columns.filter((column) => column.inKey).map((column) => quote(column.name));
  const lines = table.columns.map(
    (column) =>
      `${quote(column.name)} ${typeOf(column)}${column.isIdentity ? ' IDENTITY(1,1)' : ''} ${column.nullable ? 'NULL' : 'NOT NULL'}`,
  );
  if (keys.length) lines.push(`PRIMARY KEY (${keys.join(', ')})`);
  return `CREATE TABLE dbo.${quote(table.name)} (${lines.join(', ')})`;
};

/** What the target table lacks: new columns, and text columns that became longer. */
export function columnChanges(source, target) {
  const have = new Map(target.columns.map((column) => [column.name.toLowerCase(), column]));
  const size = (column) => (column.maxLength === -1 ? Infinity : column.maxLength);
  const changes = [];
  const differs = [];
  for (const column of source.columns) {
    if (column.computed) continue;
    const mine = have.get(column.name.toLowerCase());
    const at = `ALTER TABLE dbo.${quote(target.name)}`;
    if (!mine) changes.push({ column: column.name, sql: `${at} ADD ${quote(column.name)} ${typeOf(column)} NULL` });
    else if (mine.type === column.type && isText(column) && size(column) > size(mine))
      changes.push({
        column: column.name,
        sql: `${at} ALTER COLUMN ${quote(mine.name)} ${typeOf(column)} ${mine.nullable ? 'NULL' : 'NOT NULL'}`,
      });
    else if (mine.type !== column.type) differs.push(column.name);
  }
  return { changes, differs };
}

/** The columns both sides have, in one fixed order: the same hash text runs on both servers. */
export function sharedColumns(source, target) {
  const mine = new Map(target.columns.map((column) => [column.name.toLowerCase(), column]));
  return source.columns
    .filter((column) => !column.computed && column.type !== 'timestamp' && mine.has(column.name.toLowerCase()))
    .filter((column) => !mine.get(column.name.toLowerCase()).computed)
    .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}

const list = (columns, prefix = '') => columns.map((column) => `${prefix}${quote(column.name)}`).join(', ');

const quickHash = (columns, prefix = '') => `BINARY_CHECKSUM(${list(columns, prefix)})`;

/**
 * MD5 of the text columns. BINARY_CHECKSUM alone is blind to some changes of digits 8 places apart, which is what a
 * replaced file "<yyyyMMddHHmmssfff>_name.pdf" can look like. Below SQL Server 2016 HASHBYTES takes 8000 bytes only.
 */
const textHash = (columns, prefix, hashAll) => {
  const parts = columns.filter(isText).map((column) => `${prefix}${quote(column.name)}`);
  if (!parts.length) return 'CAST(0 AS BIGINT)';
  const text = parts.reduce((sum, part) => `${sum}, '|', ${part}`, `N''`);
  const whole = `CONCAT(${text})`;
  return `CONVERT(BIGINT, SUBSTRING(HASHBYTES('MD5', ${hashAll ? whole : `LEFT(${whole}, 4000)`}), 1, 6))`;
};

/** One line per 1,000 ids: how many rows and their hash. from: only ids from there on. */
export function bucketsSql(name, id, columns, { size, from, strong, hashAll }) {
  const bucket = `${quote(id)} / ${size}`;
  return `SELECT ${bucket} AS bucket, COUNT_BIG(*) AS n, SUM(CONVERT(BIGINT, ${quickHash(columns)})) AS quick,
      ${strong ? `SUM(${textHash(columns, '', hashAll)})` : '0'} AS strong
    FROM ${name} WITH (NOLOCK) ${from === undefined ? '' : `WHERE ${quote(id)} >= ${from}`}
    GROUP BY ${bucket}`;
}

// dates and decimals travel as text: a JS number / Date would lose their last digits
const TRAVEL = {
  decimal: (name) => `CONVERT(VARCHAR(50), ${name})`,
  numeric: (name) => `CONVERT(VARCHAR(50), ${name})`,
  money: (name) => `CONVERT(VARCHAR(50), ${name}, 2)`,
  smallmoney: (name) => `CONVERT(VARCHAR(50), ${name}, 2)`,
  bigint: (name) => `CONVERT(VARCHAR(50), ${name})`,
};
const DATE_TYPES = ['date', 'datetime', 'datetime2', 'smalldatetime', 'time', 'datetimeoffset'];
const NATIVE = ['int', 'smallint', 'tinyint', 'bit', 'float', 'real'];

/** how a column is kept in #stage: { sql: its type there, kind: for the bulk load } */
export function stageType(column) {
  if (isText(column)) return { sql: 'NVARCHAR(MAX)', kind: 'text' };
  if (NATIVE.includes(column.type)) return { sql: column.type === 'real' ? 'FLOAT' : column.type, kind: column.type };
  if (TRAVEL[column.type] || DATE_TYPES.includes(column.type)) return { sql: 'VARCHAR(50)', kind: 'short' };
  return null; // xml, image, varbinary ...: not used by these databases
}

const readColumn = (column) => {
  const name = quote(column.name);
  if (DATE_TYPES.includes(column.type)) return `CONVERT(VARCHAR(50), ${name}, 121) AS ${name}`;
  return TRAVEL[column.type] ? `${TRAVEL[column.type](name)} AS ${name}` : name;
};
const writeColumn = (column) => {
  const name = quote(column.name);
  return DATE_TYPES.includes(column.type)
    ? `CONVERT(${typeOf(column)}, ${name}, 121)`
    : `CONVERT(${typeOf(column)}, ${name})`;
};

export const readRowsSql = (name, id, columns, from, to) =>
  `SELECT ${columns.map(readColumn).join(', ')} FROM ${name}
   WHERE ${quote(id)} >= ${from} AND ${quote(id)} < ${to}`;

export const stageSql = (columns) =>
  `IF OBJECT_ID('tempdb..#stage') IS NOT NULL DROP TABLE #stage;
   CREATE TABLE #stage (${columns.map((column) => `${quote(column.name)} ${stageType(column).sql} NULL`).join(', ')});`;

/**
 * Makes the ids from..to of the target equal to #stage: keeps the old row in df_db_sync_replaced, removes, changes and
 * adds. targetColumns: the same columns with the target's own types. Returns { added, changed, removed }.
 */
export function applySql(
  name,
  tableName,
  id,
  columns,
  { from, to, runId, hasIdentity, log = 'dbo.df_db_sync_replaced' },
) {
  const key = quote(id);
  const values = columns.filter((column) => column.name.toLowerCase() !== id.toLowerCase());
  const range = `t.${key} >= ${from} AND t.${key} < ${to}`;
  const differs = `(${quickHash(columns, 't.')} <> ${quickHash(columns, 's.')}
      OR ${textHash(columns, 't.', true)} <> ${textHash(columns, 's.', true)})`;
  const literal = `N'${tableName.replace(/'/g, "''")}'`;
  const keep = (action, where) => `
    INSERT INTO ${log} (run_id, table_name, row_id, action, row_json)
    SELECT ${runId}, ${literal}, t.${key}, '${action}', (SELECT t.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)
    FROM ${name} t ${where}`;
  const gone = `WHERE ${range} AND NOT EXISTS (SELECT 1 FROM #rows s WHERE s.${key} = t.${key})`;
  return `
    SET NOCOUNT ON;
    DECLARE @added INT = 0, @changed INT = 0, @removed INT = 0;
    IF OBJECT_ID('tempdb..#rows') IS NOT NULL DROP TABLE #rows;
    -- the target's own types and collations; UNION ALL drops the IDENTITY of the copied column
    SELECT ${list(columns)} INTO #rows FROM ${name} WHERE 1 = 0
      UNION ALL SELECT ${list(columns)} FROM ${name} WHERE 1 = 0;
    INSERT INTO #rows (${list(columns)}) SELECT ${columns.map(writeColumn).join(', ')} FROM #stage;
    CREATE UNIQUE CLUSTERED INDEX ix ON #rows (${key});
    ${keep('removed', gone)};
    DELETE t FROM ${name} t ${gone};
    SET @removed = @@ROWCOUNT;
    ${
      values.length
        ? `${keep('changed', `JOIN #rows s ON s.${key} = t.${key} WHERE ${range} AND ${differs}`)};
    UPDATE t SET ${values.map((column) => `t.${quote(column.name)} = s.${quote(column.name)}`).join(', ')}
      FROM ${name} t JOIN #rows s ON s.${key} = t.${key} WHERE ${range} AND ${differs};
    SET @changed = @@ROWCOUNT;`
        : ''
    }
    ${hasIdentity ? `SET IDENTITY_INSERT ${name} ON;` : ''}
    INSERT INTO ${name} (${list(columns)})
      SELECT ${list(columns, 's.')} FROM #rows s
      WHERE NOT EXISTS (SELECT 1 FROM ${name} t WHERE t.${key} = s.${key});
    SET @added = @@ROWCOUNT;
    ${hasIdentity ? `SET IDENTITY_INSERT ${name} OFF;` : ''}
    DROP TABLE #rows;
    SELECT @added AS added, @changed AS changed, @removed AS removed;`;
}
