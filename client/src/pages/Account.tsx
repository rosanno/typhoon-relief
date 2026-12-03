import { useState, type FormEvent } from "react";
import { getUser, request, setSession } from "../lib/api";
import { useCached } from "../lib/hooks";

interface Row {
  id: number;
  username: string;
  full_name: string;
  role: "admin" | "staff";
  active: boolean;
}

type Form = {
  id?: number;
  username: string;
  full_name: string;
  role: "admin" | "staff";
  password: string;
};
const blank: Form = {
  username: "",
  full_name: "",
  role: "staff",
  password: "",
};

function ChangePassword() {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== again)
      return setMsg({ ok: false, text: "New passwords do not match." });
    try {
      const r = await request<{ token: string }>("POST", "/api/auth/password", {
        current: cur,
        next,
      });
      setSession(r.token); // other devices are signed out; this one stays signed in
      setCur("");
      setNext("");
      setAgain("");
      setMsg({
        ok: true,
        text: "Password changed. Other devices were signed out.",
      });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} className="card max-w-md space-y-3">
      <h2 className="font-semibold">Change my password</h2>
      <div>
        <label className="label">Current password</label>
        <input
          type="password"
          className="input"
          autoComplete="current-password"
          value={cur}
          onChange={(e) => setCur(e.target.value)}
          required
        />
      </div>
      <div>
        <label className="label">New password (8+ characters)</label>
        <input
          type="password"
          className="input"
          autoComplete="new-password"
          minLength={8}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
      </div>
      <div>
        <label className="label">Repeat new password</label>
        <input
          type="password"
          className="input"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          required
        />
      </div>
      {msg && (
        <p
          className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}
        >
          {msg.text}
        </p>
      )}
      <button className="btn">Change password</button>
    </form>
  );
}

function ManageUsers({ meId }: { meId: number }) {
  const { data, reload } = useCached<Row[]>("/api/users");
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setErr(null);
    try {
      if (form.id) {
        await request("PUT", `/api/users/${form.id}`, {
          full_name: form.full_name,
          role: form.role,
          ...(form.password ? { password: form.password } : {}),
        });
      } else {
        await request("POST", "/api/users", {
          username: form.username,
          full_name: form.full_name,
          role: form.role,
          password: form.password,
        });
      }
      setForm(null);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function toggle(u: Row) {
    setErr(null);
    try {
      await request("PUT", `/api/users/${u.id}`, { active: !u.active });
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Staff accounts</h2>
        <button className="btn" onClick={() => setForm(blank)}>
          Add account
        </button>
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}

      {form && (
        <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Username</label>
            <input
              className="input"
              required
              disabled={!!form.id}
              autoCapitalize="none"
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
            />
          </div>
          <div>
            <label className="label">Full name</label>
            <input
              className="input"
              required
              value={form.full_name}
              onChange={(e) => set("full_name", e.target.value)}
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select
              className="input"
              value={form.role}
              onChange={(e) => set("role", e.target.value as Form["role"])}
            >
              <option value="staff">Staff (check-in, relief, registry)</option>
              <option value="admin">Administrator (everything)</option>
            </select>
          </div>
          <div>
            <label className="label">
              {form.id
                ? "Reset password (leave empty to keep)"
                : "Temporary password (8+ characters)"}
            </label>
            <input
              type="password"
              className="input"
              autoComplete="new-password"
              minLength={8}
              required={!form.id}
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
            />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn">
              {form.id ? "Save changes" : "Create account"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setForm(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Username</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {data?.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-3 py-2 font-medium">
                  {u.full_name}
                  {u.id === meId && (
                    <span className="ml-1 text-xs text-slate-500">(you)</span>
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{u.username}</td>
                <td className="px-3 py-2">
                  {u.role === "admin" ? "Administrator" : "Staff"}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`badge ${u.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}
                  >
                    {u.active ? "Active" : "Disabled"}
                  </span>
                </td>
                <td className="space-x-3 px-3 py-2 text-right">
                  <button
                    className="underline"
                    onClick={() =>
                      setForm({
                        id: u.id,
                        username: u.username,
                        full_name: u.full_name,
                        role: u.role,
                        password: "",
                      })
                    }
                  >
                    Edit
                  </button>
                  {u.id !== meId && (
                    <button
                      className={`underline ${u.active ? "text-red-700" : ""}`}
                      onClick={() => toggle(u)}
                    >
                      {u.active ? "Disable" : "Enable"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Account() {
  const me = getUser();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Account</h1>
        {me && (
          <p className="text-sm text-slate-600">
            Signed in as {me.full_name} ({me.username}) ·{" "}
            {me.role === "admin" ? "Administrator" : "Staff"}
          </p>
        )}
      </div>
      <ChangePassword />
      {me?.role === "admin" && <ManageUsers meId={me.id} />}
    </div>
  );
}
