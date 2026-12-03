import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db.js';
import { wrap, httpError } from '../http.js';
import { broadcastCenters } from '../realtime.js';

export const checkins = Router();

const inBody = z.object({
  client_id: z.string().uuid().optional(),
  resident_code: z.string().min(1),    // scanned QR value or typed code
  center_id: z.number().int(),
  override_capacity: z.boolean().default(false),
});

async function findResident(code: string) {
  const [r] = await q(
    `SELECT r.id, r.code, r.full_name, r.is_vulnerable, h.head_name
     FROM residents_view r JOIN households h ON h.id = r.household_id WHERE r.code = $1`,
    [code.trim().toUpperCase()],
  );
  if (!r) throw httpError(404, `No resident with code ${code}`);
  return r;
}

checkins.post('/', wrap(async (req, res) => {
  const b = inBody.parse(req.body);

  if (b.client_id) {
    const [dup] = await q(`SELECT * FROM checkins WHERE client_id=$1`, [b.client_id]);
    if (dup) return res.status(200).json(dup);
  }

  const resident = await findResident(b.resident_code);

  const row = await tx(async (c) => {
    // Lock the center row so concurrent check-ins cannot overfill it.
    const { rows: cs } = await c.query(`SELECT * FROM centers WHERE id=$1 FOR UPDATE`, [b.center_id]);
    const center = cs[0];
    if (!center) throw httpError(404, 'Center not found');
    if (center.status !== 'open') throw httpError(409, `${center.name} is closed`);

    const { rows: occ } = await c.query(
      `SELECT count(*)::int AS n FROM checkins WHERE center_id=$1 AND checked_out_at IS NULL`, [b.center_id]);
    if (occ[0].n >= center.capacity && !b.override_capacity) {
      throw httpError(409, `${center.name} is at capacity (${center.capacity})`, { code: 'FULL' });
    }

    try {
      const { rows } = await c.query(
        `INSERT INTO checkins (client_id, resident_id, center_id) VALUES ($1,$2,$3) RETURNING *`,
        [b.client_id ?? null, resident.id, b.center_id],
      );
      return rows[0];
    } catch (e: any) {
      if (e.code === '23505') {
        throw httpError(409, `${resident.full_name} is already checked in at a center`, { code: 'ALREADY_IN' });
      }
      throw e;
    }
  });

  broadcastCenters();
  res.status(201).json({ ...row, resident });
}));

checkins.post('/checkout', wrap(async (req, res) => {
  const { resident_code } = z.object({ resident_code: z.string().min(1) }).parse(req.body);
  const resident = await findResident(resident_code);
  const rows = await q(
    `UPDATE checkins SET checked_out_at = now()
     WHERE resident_id=$1 AND checked_out_at IS NULL RETURNING *`,
    [resident.id],
  );
  // Already checked out (e.g. an offline replay) is treated as success.
  broadcastCenters();
  res.json({ checked_out: rows.length > 0, resident });
}));

/** Who is currently inside a center. */
checkins.get('/center/:id', wrap(async (req, res) => {
  res.json(await q(
    `SELECT k.id, k.checked_in_at, r.code, r.full_name, r.is_vulnerable, r.is_senior, r.is_infant,
            r.is_pwd, r.is_pregnant, h.head_name
     FROM checkins k
     JOIN residents_view r ON r.id = k.resident_id
     JOIN households h ON h.id = r.household_id
     WHERE k.center_id=$1 AND k.checked_out_at IS NULL
     ORDER BY k.checked_in_at DESC`,
    [req.params.id],
  ));
}));
