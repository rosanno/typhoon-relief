import { Router } from 'express';
import { z } from 'zod';
import { q, CENTERS_SQL } from '../db.js';
import { wrap, httpError } from '../http.js';
import { broadcastCenters } from '../realtime.js';

export const centers = Router();

const body = z.object({
  name: z.string().min(1),
  barangay: z.string().min(1),
  address: z.string().optional().nullable(),
  contact: z.string().optional().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  capacity: z.number().int().min(0),
  status: z.enum(['open', 'closed']).default('open'),
});

centers.get('/', wrap(async (_req, res) => {
  res.json(await q(`${CENTERS_SQL} ORDER BY c.name`));
}));

centers.post('/', wrap(async (req, res) => {
  const b = body.parse(req.body);
  const [row] = await q(
    `INSERT INTO centers (name, barangay, address, contact, lat, lng, capacity, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [b.name, b.barangay, b.address ?? null, b.contact ?? null, b.lat, b.lng, b.capacity, b.status],
  );
  broadcastCenters();
  res.status(201).json({ ...row, occupancy: 0 });
}));

centers.put('/:id', wrap(async (req, res) => {
  const b = body.parse(req.body);
  const rows = await q(
    `UPDATE centers SET name=$2, barangay=$3, address=$4, contact=$5, lat=$6, lng=$7,
       capacity=$8, status=$9, updated_at=now() WHERE id=$1 RETURNING *`,
    [req.params.id, b.name, b.barangay, b.address ?? null, b.contact ?? null, b.lat, b.lng, b.capacity, b.status],
  );
  if (!rows[0]) throw httpError(404, 'Center not found');
  broadcastCenters();
  res.json(rows[0]);
}));

centers.delete('/:id', wrap(async (req, res) => {
  const [{ n }] = await q<{ n: number }>(
    `SELECT count(*)::int AS n FROM checkins WHERE center_id=$1`, [req.params.id]);
  if (n > 0) throw httpError(409, 'Center has check-in history; close it instead of deleting.');
  await q(`DELETE FROM centers WHERE id=$1`, [req.params.id]);
  broadcastCenters();
  res.status(204).end();
}));
