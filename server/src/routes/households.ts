import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db.js';
import { wrap, httpError } from '../http.js';

export const households = Router();

const member = z.object({
  full_name: z.string().min(1),
  birthdate: z.string().optional().nullable(),
  sex: z.enum(['F', 'M']).optional().nullable(),
  is_pwd: z.boolean().default(false),
  is_pregnant: z.boolean().default(false),
  notes: z.string().optional().nullable(),
});

const body = z.object({
  client_id: z.string().uuid().optional(),
  head_name: z.string().min(1),
  barangay: z.string().min(1),
  address: z.string().optional().nullable(),
  contact: z.string().optional().nullable(),
  members: z.array(member).min(1),
});

const HOUSEHOLD_SQL = `
  SELECT h.*,
    count(r.id)::int AS size,
    count(r.id) FILTER (WHERE r.is_vulnerable)::int AS vulnerable_count,
    COALESCE(json_agg(json_build_object(
      'id', r.id, 'code', r.code, 'full_name', r.full_name, 'birthdate', r.birthdate,
      'sex', r.sex, 'is_pwd', r.is_pwd, 'is_pregnant', r.is_pregnant, 'notes', r.notes,
      'is_senior', r.is_senior, 'is_infant', r.is_infant, 'is_vulnerable', r.is_vulnerable
    ) ORDER BY r.id) FILTER (WHERE r.id IS NOT NULL), '[]') AS members
  FROM households h
  LEFT JOIN residents_view r ON r.household_id = h.id
`;

households.get('/', wrap(async (req, res) => {
  const term = `%${String(req.query.q ?? '').trim()}%`;
  res.json(await q(
    `${HOUSEHOLD_SQL}
     WHERE h.head_name ILIKE $1 OR h.code ILIKE $1 OR h.barangay ILIKE $1
        OR EXISTS (SELECT 1 FROM residents x WHERE x.household_id = h.id AND (x.full_name ILIKE $1 OR x.code ILIKE $1))
     GROUP BY h.id ORDER BY h.created_at DESC LIMIT 200`,
    [term],
  ));
}));

households.get('/:id', wrap(async (req, res) => {
  const rows = await q(`${HOUSEHOLD_SQL} WHERE h.id=$1 OR h.code=$2 GROUP BY h.id`,
    [Number(req.params.id) || 0, req.params.id]);
  if (!rows[0]) throw httpError(404, 'Household not found');
  res.json(rows[0]);
}));

households.post('/', wrap(async (req, res) => {
  const b = body.parse(req.body);

  // Idempotent: an offline retry with the same client_id returns the original record.
  if (b.client_id) {
    const dup = await q(`${HOUSEHOLD_SQL} WHERE h.client_id=$1 GROUP BY h.id`, [b.client_id]);
    if (dup[0]) return res.status(200).json(dup[0]);
  }

  const id = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO households (client_id, head_name, barangay, address, contact)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [b.client_id ?? null, b.head_name, b.barangay, b.address ?? null, b.contact ?? null],
    );
    for (const m of b.members) {
      await c.query(
        `INSERT INTO residents (household_id, full_name, birthdate, sex, is_pwd, is_pregnant, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [rows[0].id, m.full_name, m.birthdate || null, m.sex ?? null, m.is_pwd, m.is_pregnant, m.notes ?? null],
      );
    }
    return rows[0].id as number;
  });

  const [created] = await q(`${HOUSEHOLD_SQL} WHERE h.id=$1 GROUP BY h.id`, [id]);
  res.status(201).json(created);
}));

households.delete('/:id', wrap(async (req, res) => {
  await q(`DELETE FROM households WHERE id=$1`, [req.params.id]);
  res.status(204).end();
}));

/** Vulnerable-resident list, with where they currently are (if checked in). */
export const residents = Router();

residents.get('/', wrap(async (req, res) => {
  const term = `%${String(req.query.q ?? '').trim()}%`;
  const onlyVulnerable = req.query.vulnerable === '1';
  res.json(await q(
    `SELECT r.id, r.code, r.full_name, r.birthdate, r.sex, r.is_pwd, r.is_pregnant, r.is_senior,
            r.is_infant, r.is_vulnerable, r.notes, h.head_name, h.barangay, h.code AS household_code,
            c.name AS center_name
     FROM residents_view r
     JOIN households h ON h.id = r.household_id
     LEFT JOIN checkins k ON k.resident_id = r.id AND k.checked_out_at IS NULL
     LEFT JOIN centers c ON c.id = k.center_id
     WHERE ($2::boolean = false OR r.is_vulnerable)
       AND (r.full_name ILIKE $1 OR r.code ILIKE $1 OR h.head_name ILIKE $1)
     ORDER BY r.is_vulnerable DESC, r.full_name LIMIT 300`,
    [term, onlyVulnerable],
  ));
}));
