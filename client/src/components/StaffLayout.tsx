import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { getUser, signOut } from "../lib/api";
import { useSync } from "../lib/hooks";

const links = [
  ["/staff", "Dashboard"],
  ["/staff/centers", "Centers"],
  ["/staff/households", "Households"],
  ["/staff/vulnerable", "Vulnerable"],
  ["/staff/checkin", "Check-in"],
  ["/staff/relief", "Relief"],
  ["/staff/account", "Account"],
] as const;

export default function StaffLayout() {
  const nav = useNavigate();
  const user = getUser();
  const { pending, issues, online, dismissIssues, syncNow } = useSync();

  async function logout() {
    if (
      pending > 0 &&
      !confirm(
        `${pending} action(s) are still waiting to sync. They stay on this device and sync after the next sign-in. Sign out now?`,
      )
    ) {
      return;
    }
    await signOut();
    nav("/staff/login");
  }

  return (
    <div className="min-h-screen">
      <header className="no-print bg-teal-800 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="font-bold">Relief Tracker · Staff</div>
          <div className="flex items-center gap-3 text-sm">
            {user && <span className="hidden sm:inline">{user.full_name}</span>}
            <NavLink to="/" className="underline-offset-2 hover:underline">
              Public page
            </NavLink>
            <button
              className="rounded bg-teal-900 px-2 py-1 hover:bg-teal-950"
              onClick={logout}
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/staff"}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${
                  isActive
                    ? "bg-white text-teal-900"
                    : "text-teal-50 hover:bg-teal-700"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      {(!online || pending > 0) && (
        <div className="no-print border-b border-amber-300 bg-amber-100 px-4 py-2 text-sm text-amber-900">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span>
              {!online ? "Offline — " : ""}
              {pending > 0
                ? `${pending} action${pending > 1 ? "s" : ""} saved on this device, waiting to sync.`
                : "Changes will be saved on this device and synced automatically."}
            </span>
            {online && pending > 0 && (
              <button
                className="font-semibold underline"
                onClick={() => syncNow()}
              >
                Sync now
              </button>
            )}
          </div>
        </div>
      )}

      {issues.length > 0 && (
        <div className="no-print border-b border-red-300 bg-red-50 px-4 py-2 text-sm text-red-900">
          <div className="mx-auto max-w-6xl">
            <div className="flex items-center justify-between">
              <strong>
                {issues.length} offline action(s) were rejected when syncing:
              </strong>
              <button className="underline" onClick={() => dismissIssues()}>
                Dismiss
              </button>
            </div>
            <ul className="mt-1 list-disc pl-5">
              {issues.slice(0, 5).map((i) => (
                <li key={i.id}>
                  {i.label} — {i.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
