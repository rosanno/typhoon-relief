import { Router } from 'express';
import { q, CENTERS_SQL } from '../db.js';
import { wrap, httpError } from '../http.js';

export const reports = Router();

reports.get('/summary', wrap(async (_req, res) => {
  const [totals] = await q(`
    SELECT
      (SELECT count(*)::int FROM households) AS households,
      (SELECT count(*)::int FROM residents) AS residents,
      (SELECT count(*)::int FROM residents_view WHERE is_vulnerable) AS vulnerable,
      (SELECT count(*)::int FROM residents_view WHERE is_senior) AS seniors,
      (SELECT count(*)::int FROM residents_view WHERE is_pwd) AS pwd,
      (SELECT count(*)::int FROM residents_view WHERE is_pregnant) AS pregnant,
      (SELECT count(*)::int FROM residents_view WHERE is_infant) AS infants,
      (SELECT count(*)::int FROM checkins WHERE checked_out_at IS NULL) AS evacuees_now,
      (SELECT count(DISTINCT household_id)::int FROM distributions) AS households_served,
      (SELECT COALESCE(sum(quantity),0)::int FROM distributions) AS items_distributed
  `);
  const centers = await q(`${CENTERS_SQL} ORDER BY c.name`);
  const byItem = await q(
    `SELECT item, sum(quantity)::int AS quantity, count(DISTINCT household_id)::int AS households
     FROM distributions GROUP BY item ORDER BY quantity DESC`);
  res.json({ totals, centers, by_item: byItem });
}));

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = v instanceof Date ? v.toISOString() : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvEscape(r[c])).join(','))].join('\n');
}

const EXPORTS: Record<string, string> = {
  centers: `SELECT name, barangay, address, capacity, occupancy, status FROM (${CENTERS_SQL}) x ORDER BY name`,
  households: `SELECT h.code, h.head_name, h.barangay, h.address, h.contact, count(r.id) AS members,
                 count(r.id) FILTER (WHERE r.is_vulnerable) AS vulnerable_members
               FROM households h LEFT JOIN residents_view r ON r.household_id = h.id
               GROUP BY h.id ORDER BY h.barangay, h.head_name`,
  vulnerable: `SELECT r.code, r.full_name, r.birthdate, r.is_senior, r.is_infant, r.is_pwd, r.is_pregnant,
                 r.notes, h.head_name, h.barangay, c.name AS current_center
               FROM residents_view r JOIN households h ON h.id = r.household_id
               LEFT JOIN checkins k ON k.resident_id = r.id AND k.checked_out_at IS NULL
               LEFT JOIN centers c ON c.id = k.center_id
               WHERE r.is_vulnerable ORDER BY h.barangay, r.full_name`,
  distributions: `SELECT d.distributed_at, d.round, d.item, d.quantity, h.code AS household_code, h.head_name,
                    h.barangay, c.name AS center
                  FROM distributions d JOIN households h ON h.id = d.household_id
                  LEFT JOIN centers c ON c.id = d.center_id ORDER BY d.distributed_at`,
};

reports.get('/export/:kind', wrap(async (req, res) => {
  const sql = EXPORTS[req.params.kind];
  if (!sql) throw httpError(404, `Unknown export. Choose: ${Object.keys(EXPORTS).join(', ')}`);
  const rows = await q(sql);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + toCsv(rows)); // BOM so Excel opens UTF-8 correctly
}));
