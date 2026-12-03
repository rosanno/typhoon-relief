import { useState } from 'react';
import OccupancyBar, { StatusBadge } from '../components/OccupancyBar';
import { downloadCsv } from '../lib/api';
import { useCached } from '../lib/hooks';
import type { Summary } from '../lib/types';

const EXPORTS = [
  ['centers', 'Centers & occupancy'],
  ['households', 'Households'],
  ['vulnerable', 'Vulnerable residents'],
  ['distributions', 'Relief distribution log'],
] as const;

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="card">
      <div className="text-2xl font-bold">{value.toLocaleString()}</div>
      <div className="text-sm text-slate-600">{label}</div>
      {hint && <div className="text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { data, stale, loading, error } = useCached<Summary>('/api/reports/summary');
  const [err, setErr] = useState<string | null>(null);

  if (loading && !data) return <p>Loading…</p>;
  if (!data) return <p className="text-red-700">{error ?? 'No data available.'}</p>;
  const t = data.totals;

  return (
    <div className="space-y-6">
      {stale && <p className="text-sm text-amber-800">Offline — showing the last saved report.</p>}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="People in centers now" value={t.evacuees_now} />
        <Stat label="Registered households" value={t.households} hint={`${t.residents} residents`} />
        <Stat label="Vulnerable residents" value={t.vulnerable} />
        <Stat label="Households served" value={t.households_served} hint={`${t.items_distributed} items given`} />
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Seniors (60+)" value={t.seniors} />
        <Stat label="PWDs" value={t.pwd} />
        <Stat label="Pregnant" value={t.pregnant} />
        <Stat label="Infants (under 2)" value={t.infants} />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Evacuation centers</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {data.centers.map((c) => (
            <div key={c.id} className="card space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium">{c.name}</span>
                <StatusBadge center={c} />
              </div>
              <OccupancyBar center={c} />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Relief goods distributed</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Item</th>
                <th className="px-3 py-2">Quantity</th>
                <th className="px-3 py-2">Households</th>
              </tr>
            </thead>
            <tbody>
              {data.by_item.map((r) => (
                <tr key={r.item} className="border-t border-slate-100">
                  <td className="px-3 py-2">{r.item}</td>
                  <td className="px-3 py-2">{r.quantity}</td>
                  <td className="px-3 py-2">{r.households}</td>
                </tr>
              ))}
              {data.by_item.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-4 text-slate-500">
                    Nothing distributed yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Export CSV for LGU reports</h2>
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map(([kind, label]) => (
            <button key={kind} className="btn-secondary" onClick={() => downloadCsv(kind).catch((e) => setErr(e.message))}>
              {label}
            </button>
          ))}
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
      </section>
    </div>
  );
}
