// Generic validated CRUD factory used by most admin modules. Every statement is parameterized;
// only column names from the whitelisted `fields` config ever reach SQL.
const { pool } = require('../config/database');
const { httpError, pageParams, isDate } = require('./helpers');
const { logActivity } = require('./activityLog');
const { publicPath, removeFile } = require('../middleware/uploadMiddleware');

function coerce(f, raw) {
  const label = f.label || f.name;
  switch (f.type) {
    case 'int': { const n = Number(raw); if (!Number.isInteger(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) throw httpError(400, `${label} must be a whole number${f.min !== undefined ? ' ≥ ' + f.min : ''}${f.max !== undefined ? ' ≤ ' + f.max : ''}.`); return n; }
    case 'dec': { const n = Number(raw); if (!isFinite(n) || n < (f.min ?? 0) || n > 99999999) throw httpError(400, `${label} must be a valid amount.`); return Math.round(n * 100) / 100; }
    case 'enum': if (!f.values.includes(raw)) throw httpError(400, `${label} must be one of: ${f.values.join(', ')}.`); return raw;
    case 'date': if (!isDate(raw)) throw httpError(400, `${label} must be a valid date (YYYY-MM-DD).`); return raw;
    case 'email': { const s = String(raw).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) || s.length > 150) throw httpError(400, `${label} must be a valid email.`); return s; }
    case 'bool': return ['1', 'true', 'on', 1, true].includes(raw) ? 1 : 0;
    default: { const s = String(raw).trim(); if (f.max && s.length > f.max) throw httpError(400, `${label} must be at most ${f.max} characters.`); return s; }
  }
}

function parse(fields, body, isUpdate) {
  const out = {};
  for (const f of fields) {
    const v = body[f.name];
    const empty = v === undefined || v === null || v === '';
    if (empty) {
      if (f.type === 'bool') { if (v === undefined && isUpdate) continue; out[f.name] = 0; continue; }
      if (v === undefined && isUpdate) continue;
      if (f.required) throw httpError(400, `${f.label || f.name} is required.`);
      out[f.name] = f.default !== undefined ? f.default : null;
      continue;
    }
    out[f.name] = coerce(f, v);
  }
  return out;
}

function makeCrud(cfg) {
  const { table, pk, module: mod, fields, searchCols = [], filters = [], orderBy = `${pk} DESC`, upload, transform, afterSave, beforeDelete, label = table, select, from } = cfg;
  const baseFrom = from || table;
  const baseSelect = select || `${table}.*`;

  const list = async (req, res) => {
    const { page, limit, offset } = pageParams(req.query);
    const where = []; const params = [];
    if (req.query.search && searchCols.length) {
      where.push('(' + searchCols.map((c) => `${c} LIKE ?`).join(' OR ') + ')');
      searchCols.forEach(() => params.push(`%${req.query.search}%`));
    }
    for (const f of filters) if (req.query[f]) { where.push(`${table}.${f} = ?`); params.push(req.query[f]); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM ${baseFrom} ${w}`, params);
    const [rows] = await pool.query(`SELECT ${baseSelect} FROM ${baseFrom} ${w} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  };
  const get = async (req, res) => {
    const [[row]] = await pool.query(`SELECT ${baseSelect} FROM ${baseFrom} WHERE ${table}.${pk} = ?`, [req.params.id]);
    if (!row) throw httpError(404, `${label} not found.`);
    res.json({ success: true, data: row });
  };
  const create = async (req, res) => {
    let data = parse(fields, req.body, false);
    if (upload && req.file) data[upload.column] = publicPath(upload.dir, req.file);
    if (transform) data = await transform(data, req, false);
    const cols = Object.keys(data);
    try {
      const [r] = await pool.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((c) => data[c]));
      if (afterSave) await afterSave(r.insertId, req, false);
      await logActivity(req, 'Create', mod, `Created ${label} #${r.insertId}`);
      res.status(201).json({ success: true, id: r.insertId, message: `${label} created.` });
    } catch (e) { if (req.file) removeFile(publicPath(upload.dir, req.file)); throw e; }
  };
  const update = async (req, res) => {
    const [[old]] = await pool.query(`SELECT * FROM ${table} WHERE ${pk} = ?`, [req.params.id]);
    if (!old) { if (req.file) removeFile(publicPath(upload.dir, req.file)); throw httpError(404, `${label} not found.`); }
    let data = parse(fields, req.body, true);
    if (upload && req.file) data[upload.column] = publicPath(upload.dir, req.file);
    if (transform) data = await transform(data, req, true, old);
    const cols = Object.keys(data);
    if (cols.length) {
      try { await pool.query(`UPDATE ${table} SET ${cols.map((c) => `${c}=?`).join(',')} WHERE ${pk} = ?`, [...cols.map((c) => data[c]), req.params.id]); }
      catch (e) { if (req.file) removeFile(publicPath(upload.dir, req.file)); throw e; }
    }
    if (upload && req.file) removeFile(old[upload.column]);
    if (afterSave) await afterSave(Number(req.params.id), req, true);
    await logActivity(req, 'Update', mod, `Updated ${label} #${req.params.id}`);
    res.json({ success: true, message: `${label} updated.` });
  };
  const remove = async (req, res) => {
    const [[old]] = await pool.query(`SELECT * FROM ${table} WHERE ${pk} = ?`, [req.params.id]);
    if (!old) throw httpError(404, `${label} not found.`);
    if (beforeDelete) await beforeDelete(Number(req.params.id), old);
    await pool.query(`DELETE FROM ${table} WHERE ${pk} = ?`, [req.params.id]);
    if (upload) removeFile(old[upload.column]);
    await logActivity(req, 'Delete', mod, `Deleted ${label} #${req.params.id}`);
    res.json({ success: true, message: `${label} deleted.` });
  };
  return { list, get, create, update, remove };
}
module.exports = { makeCrud, parse };
