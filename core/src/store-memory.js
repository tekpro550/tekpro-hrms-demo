// In memory store with optional persistence hook. Used by the demo mode in the browser and in the mobile apps.
import { SCHEMA } from './schema.js';
import { uid, nowIso } from './util.js';

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const matches = (row, where) => Object.entries(where).every(([k, v]) => (Array.isArray(v) ? v.includes(row[k]) : row[k] === v));

export function createMemoryStore({ data, onChange } = {}) {
  const t = {};
  for (const name of Object.keys(SCHEMA)) t[name] = (data && data[name]) ? data[name] : [];
  let depth = 0;
  const changed = () => { if (depth === 0 && onChange) onChange(t); };
  const tbl = (n) => { if (!t[n]) throw new Error('Unknown table ' + n); return t[n]; };
  return {
    kind: 'memory',
    insert(table, row) {
      const r = { ...row, id: row.id || uid(), created_at: row.created_at || nowIso(), updated_at: nowIso() };
      for (const c of Object.keys(SCHEMA[table])) if (!(c in r)) r[c] = null;
      tbl(table).push(clone(r)); changed(); return clone(r);
    },
    update(table, id, patch) {
      const r = tbl(table).find((x) => x.id === id); if (!r) return null;
      Object.assign(r, clone(patch), { updated_at: nowIso() }); changed(); return clone(r);
    },
    get(table, id) { return clone(tbl(table).find((x) => x.id === id) || null); },
    find(table, where) { return clone(tbl(table).find((x) => matches(x, where)) || null); },
    list(table, where = {}, opts = {}) {
      let rows = tbl(table).filter((x) => matches(x, where));
      if (opts.orderBy) { const k = opts.orderBy, d = opts.desc ? -1 : 1; rows = [...rows].sort((a, b) => (a[k] > b[k] ? d : a[k] < b[k] ? -d : 0)); }
      if (opts.limit) rows = rows.slice(0, opts.limit);
      return clone(rows);
    },
    remove(table, id) { const i = tbl(table).findIndex((x) => x.id === id); if (i >= 0) { tbl(table).splice(i, 1); changed(); } },
    removeWhere(table, where) { t[table] = tbl(table).filter((x) => !matches(x, where)); changed(); },
    count(table, where = {}) { return tbl(table).filter((x) => matches(x, where)).length; },
    tx(fn) { depth++; try { return fn(); } finally { depth--; changed(); } },
    dump() { return clone(t); },
  };
}
