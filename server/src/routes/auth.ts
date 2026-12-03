import { Router } from "express";
import { z } from "zod";
import { q } from "../db.js";
import {
  createSession,
  destroySession,
  destroyUserSessions,
  hashPassword,
  verifyPassword,
} from "../auth.js";
import { bearerToken, httpError, requireAuth, wrap } from "../http.js";

export const auth = Router();

// Slow down password guessing: 5 failures per IP+username locks that pair for 15 minutes.
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const fails = new Map<string, { n: number; until: number }>();

// Compared against when the username does not exist, so timing doesn't reveal valid usernames.
const DUMMY_HASH = hashPassword("not-a-real-password");

const loginBody = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

auth.post(
  "/login",
  wrap(async (req, res) => {
    const { username, password } = loginBody.parse(req.body);
    const name = username.trim().toLowerCase();
    const key = `${req.ip}|${name}`;

    const f = fails.get(key);
    if (f && f.until > Date.now()) {
      throw httpError(
        429,
        "Too many failed attempts. Try again in a few minutes.",
      );
    }

    const [u] = await q<any>(
      `SELECT id, username, full_name, role, password_hash, active FROM users WHERE username = $1`,
      [name],
    );
    const ok = await verifyPassword(
      password,
      u ? u.password_hash : await DUMMY_HASH,
    );
    if (!u || !u.active || !ok) {
      const n = (f && f.until <= Date.now() ? 0 : (f?.n ?? 0)) + 1;
      fails.set(key, { n, until: n >= MAX_FAILS ? Date.now() + LOCK_MS : 0 });
      throw httpError(401, "Wrong username or password");
    }

    fails.delete(key);
    const token = await createSession(u.id);
    res.json({
      token,
      user: {
        id: u.id,
        username: u.username,
        full_name: u.full_name,
        role: u.role,
      },
    });
  }),
);

auth.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

auth.post(
  "/logout",
  requireAuth,
  wrap(async (req, res) => {
    const token = bearerToken(req);
    if (token) await destroySession(token);
    res.status(204).end();
  }),
);

const pwBody = z.object({
  current: z.string().min(1),
  next: z.string().min(8, "Use at least 8 characters"),
});

/** Change your own password. Signs out every other device and returns a fresh token for this one. */
auth.post(
  "/password",
  requireAuth,
  wrap(async (req, res) => {
    const { current, next } = pwBody.parse(req.body);
    const [u] = await q<any>(`SELECT password_hash FROM users WHERE id = $1`, [
      req.user!.id,
    ]);
    if (!u || !(await verifyPassword(current, u.password_hash))) {
      throw httpError(400, "Current password is incorrect");
    }
    await q(`UPDATE users SET password_hash = $2 WHERE id = $1`, [
      req.user!.id,
      await hashPassword(next),
    ]);
    await destroyUserSessions(req.user!.id);
    res.json({ token: await createSession(req.user!.id) });
  }),
);
