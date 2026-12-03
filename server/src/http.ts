import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { userFromToken, type AuthUser } from "./auth.js";

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export function bearerToken(req: Request): string | null {
  const m = /^Bearer (.+)$/.exec(req.header("authorization") ?? "");
  return m ? m[1] : null;
}

/** Requires a valid, unexpired session for an active account. */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const token = bearerToken(req);
    const user = token ? await userFromToken(token) : null;
    if (!user)
      return res
        .status(401)
        .json({ error: "Not signed in, or your session expired" });
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

/** Use after requireAuth. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Administrator access required" });
  }
  next();
}

/** Lets the listed HTTP methods through for any staff member; everything else needs an admin. */
export const adminUnless =
  (safeMethods: string[]) =>
  (req: Request, res: Response, next: NextFunction) =>
    safeMethods.includes(req.method) ? next() : requireAdmin(req, res, next);

/** Wrap async handlers so thrown errors reach the error middleware. */
export const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ZodError) {
    return res
      .status(400)
      .json({ error: "Validation failed", details: err.flatten() });
  }
  if (err?.status)
    return res.status(err.status).json({ error: err.message, ...err.extra });
  console.error(err);
  res.status(500).json({ error: "Server error" });
}

export function httpError(
  status: number,
  message: string,
  extra: Record<string, unknown> = {},
) {
  return Object.assign(new Error(message), { status, extra });
}
