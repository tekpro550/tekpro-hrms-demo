// SQLite store for the server, using Node's built in node:sqlite (Node 22.13 or newer).
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA, INDEXES } from '@hrms/core/src/schema.js';
import { uid, nowIso } from '@hrms/core/src/util.js';

const SQLTYPE = { text: 'TEXT', int: 'INTEGER', real: 'REAL', bool: 'INTEGER', json: 'TEXT' };

export function createSqliteStore(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000;');
  for (const [table, cols] of Object.entries(SCHEMA)) {
    db.exec(`CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, created_at TEXT, updated_at TEXT)`);
    const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
    for (const [c, t] of Object.entries(cols)) if (!have.has(c)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${c} ${SQLTYPE[t]}`);
    for (const c of INDEXES[table] || []) db.exec(`CREATE INDEX IF NOT EXISTS ix_${table}_${c} ON ${table}(${c})`);
  }
  const enc = (table, row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      const t = SCHEMA[table][k];
      if (k === 'id' || k === 'created_at' || k === 'updated_at') out[k] = v;
      else if (!t) continue;
      else if (v === undefined || v === null) out[k] = null;
      else if (t === 'json') out[k] = JSON.stringify(v);
      else if (t === 'bool') out[k] = v ? 1 : 0;
      else out[k] = v;
    }
    return out;
  };
  const dec = (table, row) => {
    if (!row) return null;
    const out = { ...row };
    for (const [k, t] of Object.entries(SCHEMA[table])) {
      if (out[k] === undefined) out[k] = null;
      else if (out[k] === null) continue;
      else if (t === 'json') { try { out[k] = JSON.parse(out[k]); } catch { out[k] = null; } }
      else if (t === 'bool') out[k] = !!out[k];
    }
    return out;
  };
  const whereSql = (table, where) => {
    const parts = [], vals = [];
    for (const [k, v] of Object.entries(where)) {
      if (k !== 'id' && !SCHEMA[table][k]) throw new Error(`Unknown column ${table}.${k}`);
      if (Array.isArray(v)) { if (!v.length) { parts.push('0'); continue; } parts.push(`${k} IN (${v.map(() => '?').join(',')})`); vals.push(...v.map((x) => (typeof x === 'boolean' ? (x ? 1 : 0) : x))); }
      else if (v === null) parts.push(`${k} IS NULL`);
      else { parts.push(`${k} = ?`); vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : v); }
    }
    return { sql: parts.length ? ' WHERE ' + parts.join(' AND ') : '', vals };
  };
  let depth = 0;
  const store = {
    kind: 'sqlite',
    insert(table, row) {
      const r = enc(table, { ...row, id: row.id || uid(), created_at: row.created_at || nowIso(), updated_at: nowIso() });
      const keys = Object.keys(r);
      db.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => r[k]));
      return store.get(table, r.id);
    },
    update(table, id, patch) {
      const r = enc(table, { ...patch, updated_at: nowIso() }); delete r.id;
      const keys = Object.keys(r);
      db.prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => r[k]), id);
      return store.get(table, id);
    },
    get(table, id) { return dec(table, db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id)); },
    find(table, where) { const w = whereSql(table, where); return dec(table, db.prepare(`SELECT * FROM ${table}${w.sql} LIMIT 1`).get(...w.vals)); },
    list(table, where = {}, opts = {}) {
      const w = whereSql(table, where);
      let sql = `SELECT * FROM ${table}${w.sql}`;
      if (opts.orderBy) { if (opts.orderBy !== 'id' && opts.orderBy !== 'created_at' && !SCHEMA[table][opts.orderBy]) throw new Error('Bad order'); sql += ` ORDER BY ${opts.orderBy} ${opts.desc ? 'DESC' : 'ASC'}`; }
      if (opts.limit) sql += ` LIMIT ${Number(opts.limit) | 0}`;
      return db.prepare(sql).all(...w.vals).map((r) => dec(table, r));
    },
    remove(table, id) { db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id); },
    removeWhere(table, where) { const w = whereSql(table, where); db.prepare(`DELETE FROM ${table}${w.sql}`).run(...w.vals); },
    count(table, where = {}) { const w = whereSql(table, where); return db.prepare(`SELECT COUNT(*) AS n FROM ${table}${w.sql}`).get(...w.vals).n; },
    tx(fn) {
      if (depth > 0) return fn();
      depth++; db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
    },
    close() { db.close(); },
  };
  return store;
}
