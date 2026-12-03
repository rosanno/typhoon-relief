import {
  createHash,
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from "node:crypto";
import { q } from "./db.js";

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  role: "admin" | "staff";
}

const SESSION_DAYS = 14;

const scrypt = (pw: string, salt: Buffer, len: number) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(pw, salt, len, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** Format: scrypt$<salt hex>$<hash hex>. Built-in Node crypto, no extra dependency. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const key = await scrypt(
    password,
    Buffer.from(saltHex, "hex"),
    expected.length,
  );
  return timingSafeEqual(key, expected);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await q(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + ($3 || ' days')::interval)`,
    [sha256(token), userId, String(SESSION_DAYS)],
  );
  // Tidy up expired sessions now and then.
  q(`DELETE FROM sessions WHERE expires_at < now()`).catch(() => {});
  return token;
}

export async function userFromToken(token: string): Promise<AuthUser | null> {
  const [u] = await q<AuthUser>(
    `SELECT u.id, u.username, u.full_name, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`,
    [sha256(token)],
  );
  return u ?? null;
}

export const destroySession = (token: string) =>
  q(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)]);

export const destroyUserSessions = (userId: number) =>
  q(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
