import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ApiError,
  NetworkError,
  request,
  setSession,
  type User,
} from "../lib/api";

export default function Login() {
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const r = await request<{ token: string; user: User }>(
        "POST",
        "/api/auth/login",
        { username, password },
      );
      setSession(r.token, r.user);
      nav("/staff");
    } catch (err) {
      if (err instanceof NetworkError) {
        setMsg(
          "Cannot reach the server. You need a connection to sign in; once signed in, the app keeps working offline.",
        );
      } else if (err instanceof ApiError) {
        setMsg(err.message);
      } else {
        setMsg((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto mt-16 max-w-sm p-4">
      <form onSubmit={submit} className="card space-y-3">
        <h1 className="text-lg font-bold">Staff sign in</h1>
        <div>
          <label className="label" htmlFor="username">
            Username
          </label>
          <input
            id="username"
            className="input"
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            className="input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {msg && <p className="text-sm text-red-700">{msg}</p>}
        <button
          className="btn w-full"
          disabled={!username || !password || busy}
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="text-center text-xs text-slate-500">
          Accounts are created by your administrator.{" "}
          <Link to="/" className="underline">
            Public page
          </Link>
        </p>
      </form>
    </div>
  );
}
