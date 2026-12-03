import { useEffect, useState } from 'react';
import { useCached } from '../lib/hooks';
import type { ResidentRow } from '../lib/types';
import { Flags } from './Households';

export default function Vulnerable() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, stale, loading } = useCached<ResidentRow[]>(`/api/residents?vulnerable=1&q=${encodeURIComponent(debounced)}`);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Vulnerable residents</h1>
      <p className="text-sm text-slate-600">Seniors, PWDs, pregnant women and infants, with their current location so teams can prioritize rescue and relief.</p>
      <input className="input" placeholder="Search name or household head" value={q} onChange={(e) => setQ(e.target.value)} />
      {stale && <p className="text-sm text-amber-800">Offline — showing the last saved list.</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Flags</th>
              <th className="px-3 py-2">Household / barangay</th>
              <th className="px-3 py-2">Currently at</th>
              <th className="px-3 py-2">Notes</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-2 font-medium">{r.full_name}</td>
                <td className="px-3 py-2">
                  <Flags m={r} />
                </td>
                <td className="px-3 py-2">
                  {r.head_name} · {r.barangay}
                </td>
                <td className="px-3 py-2">{r.center_name ?? <span className="text-amber-700">Not checked in</span>}</td>
                <td className="px-3 py-2 text-slate-600">{r.notes}</td>
              </tr>
            ))}
            {!loading && data?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-slate-500">
                  No vulnerable residents registered.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
