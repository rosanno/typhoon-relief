import { pool } from "./db.js";
import { hashPassword } from "./auth.js";

/**
 * Create a user, or reset an existing one (password, role, re-activate).
 * Use this to make the first admin, and to recover if every admin is locked out.
 *
 *   npm run user:create -- <username> <password> [admin|staff] [full name...]
 */
async function main() {
  const [rawUser, password, rawRole = "admin", ...nameParts] =
    process.argv.slice(2);
  if (!rawUser || !password) {
    console.error(
      "Usage: npm run user:create -- <username> <password> [admin|staff] [full name]",
    );
    process.exit(1);
  }
  const username = rawUser.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username))
    throw new Error("Username: 3–30 letters, numbers, . _ -");
  if (password.length < 8)
    throw new Error("Password must be at least 8 characters");
  if (rawRole !== "admin" && rawRole !== "staff")
    throw new Error("Role must be admin or staff");
  const fullName = nameParts.join(" ").trim() || username;

  const { rows } = await pool.query(
    `INSERT INTO users (username, full_name, role, password_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, active = true
     RETURNING id, (xmax = 0) AS created`,
    [username, fullName, rawRole, await hashPassword(password)],
  );
  await pool.query(`DELETE FROM sessions WHERE user_id = $1`, [rows[0].id]);
  console.log(
    `${rows[0].created ? "Created" : "Updated"} ${rawRole} account "${username}".`,
  );
  await pool.end();
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
