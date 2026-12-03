import 'dotenv/config';
import pg from 'pg';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://relief:relief@localhost:5432/relief',
});

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(text, params);
  return res.rows as T[];
}

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

/** Centers with live occupancy (people currently checked in). */
export const CENTERS_SQL = `
  SELECT c.*, COALESCE(o.n, 0)::int AS occupancy
  FROM centers c
  LEFT JOIN (
    SELECT center_id, count(*) AS n FROM checkins WHERE checked_out_at IS NULL GROUP BY center_id
  ) o ON o.center_id = c.id
`;
