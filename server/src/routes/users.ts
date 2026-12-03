import { Router } from "express";
import { z } from "zod";
import { q } from "../db.js";
import { destroyUserSessions, hashPassword } from "../auth.js";
import { httpError, wrap } from "../http.js";

/** Admin-only account management (mounted behind requireAdmin). */
export const users = Router();

const COLS = `id, username, full_name, role, active, created_at`;

users.get(
  "/",
  wrap(async (_req, res) => {
    res.json(
      await q(
        `SELECT ${COLS} FROM users ORDER BY active DESC, role, full_name`,
      ),
    );
  }),
);

const createBody = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "Username: 3–30 letters, numbers, . _ -"),
  full_name: z.string().trim().min(1),
  role: z.enum(["admin", "staff"]),
  password: z.string().min(8, "Use at least 8 characters"),
});

users.post(
  "/",
  wrap(async (req, res) => {
    const b = createBody.parse(req.body);
    try {
      const [row] = await q(
        `INSERT INTO users (username, full_name, role, password_hash) VALUES ($1,$2,$3,$4) RETURNING ${COLS}`,
        [b.username, b.full_name, b.role, await hashPassword(b.password)],
      );
      res.status(201).json(row);
    } catch (e: any) {
      if (e.code === "23505")
        throw httpError(409, `Username "${b.username}" is already taken`);
      throw e;
    }
  }),
);

const updateBody = z.object({
  full_name: z.string().trim().min(1).optional(),
  role: z.enum(["admin", "staff"]).optional(),
  active: z.boolean().optional(),
  password: z.string().min(8, "Use at least 8 characters").optional(), // admin password reset
});

users.put(
  "/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = updateBody.parse(req.body);

    // An admin cannot demote or deactivate themselves, so there is always at least one admin.
    if (id === req.user!.id && (b.role === "staff" || b.active === false)) {
      throw httpError(400, "You cannot demote or deactivate your own account.");
    }

    const [row] = await q(
      `UPDATE users SET
       full_name = COALESCE($2, full_name),
       role      = COALESCE($3, role),
       active    = COALESCE($4, active),
       password_hash = COALESCE($5, password_hash)
     WHERE id = $1 RETURNING ${COLS}`,
      [
        id,
        b.full_name ?? null,
        b.role ?? null,
        b.active ?? null,
        b.password ? await hashPassword(b.password) : null,
      ],
    );
    if (!row) throw httpError(404, "User not found");

    // Force sign-out on deactivation, password reset or role change.
    if (b.active === false || b.password || b.role)
      await destroyUserSessions(id);
    res.json(row);
  }),
);
