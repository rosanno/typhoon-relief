import { Router } from 'express';
import { z } from 'zod';
import { q } from '../db.js';
import { wrap, httpError } from '../http.js';

export const distributions = Router();

const body = z.object({
  client_id: z.string().uuid().optional(),
  household_code: z.string().min(1),
  center_id: z.number().int().optional().nullable(),
  item: z.string().min(1),
  quantity: z.number().int().min(1).default(1),
  round: z.string().min(1),
});

distributions.post('/', wrap(async (req, res) => {
  const b = body.parse(req.body);

  if (b.client_id) {
    const [dup] = await q(`SELECT * FROM distributions WHERE client_id=$1`, [b.client_id]);
    if (dup) return res.status(200).json(dup);
  }

  const [h] = await q(`SELECT id, head_name, code FROM households WHERE code=$1`, [b.household_code.trim().toUpperCase()]);
  if (!h) throw httpError(404, `No household with code ${b.household_code}`);

  const item = b.item.trim();
  const round = b.round.trim();

  // The UNIQUE (household_id, item, round) constraint is the real guard; this gives a friendly error.
  const [prior] = await q(
    `SELECT d.distributed_at, c.name AS center_name FROM distributions d
     LEFT JOIN centers c ON c.id = d.center_id
     WHERE d.household_id=$1 AND lower(d.item)=lower($2) AND d.round=$3`,
    [h.id, item, round],
  );
  if (prior) {
    throw httpError(409, `${h.head_name} household already claimed "${item}" for ${round}`, {
      code: 'DUPLICATE', claimed_at: prior.distributed_at, center: prior.center_name,
    });
  }

  try {
    const [row] = await q(
      `INSERT INTO distributions (client_id, household_id, center_id, item, quantity, round)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [b.client_id ?? null, h.id, b.center_id ?? null, item, b.quantity, round],
    );
    res.status(201).json({ ...row, household: h });
  } catch (e: any) {
    if (e.code === '23505') throw httpError(409, 'Duplicate claim', { code: 'DUPLICATE' });
    throw e;
  }
}));

distributions.get('/', wrap(async (req, res) => {
  const round = req.query.round ? String(req.query.round) : null;
  res.json(await q(
    `SELECT d.id, d.item, d.quantity, d.round, d.distributed_at, h.code AS household_code,
            h.head_name, h.barangay, c.name AS center_name
     FROM distributions d
     JOIN households h ON h.id = d.household_id
     LEFT JOIN centers c ON c.id = d.center_id
     WHERE ($1::text IS NULL OR d.round = $1)
     ORDER BY d.distributed_at DESC LIMIT 300`,
    [round],
  ));
}));
