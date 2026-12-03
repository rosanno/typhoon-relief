import { useEffect, useState, type FormEvent } from 'react';
import QrScanner from '../components/QrScanner';
import { ApiError, cachedGet } from '../lib/api';
import { useCached } from '../lib/hooks';
import { mutate, uuid } from '../lib/queue';
import type { Center, Distribution, Household } from '../lib/types';
import { defaultRound } from '../lib/util';

const ITEMS = ['Food pack', 'Drinking water', 'Hygiene kit', 'Blanket', 'Sleeping mat', 'Infant formula', 'Medicine kit'];

export default function Relief() {
  const [round, setRound] = useState(defaultRound());
  const { data: log, reload } = useCached<Distribution[]>(`/api/distributions?round=${encodeURIComponent(round)}`);
  const { data: centers } = useCached<Center[]>('/api/centers');

  const [code, setCode] = useState('');
  const [item, setItem] = useState(ITEMS[0]);
  const [qty, setQty] = useState(1);
  const [centerId, setCenterId] = useState<number | ''>(() => Number(localStorage.getItem('centerId')) || '');
  const [scanning, setScanning] = useState(false);
  const [who, setWho] = useState<string | null>(null);
  const [fb, setFb] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  // Show who the household code belongs to, so staff confirm before handing goods over.
  useEffect(() => {
    setWho(null);
    const c = code.trim().toUpperCase();
    if (c.length < 4) return;
    const t = setTimeout(() => {
      cachedGet<Household>(`/api/households/${encodeURIComponent(c)}`)
        .then((r) => setWho(`${r.data.head_name} — ${r.data.size} member${r.data.size === 1 ? '' : 's'}, ${r.data.barangay}`))
        .catch(() => setWho(null));
    }, 300);
    return () => clearTimeout(t);
  }, [code]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const household_code = code.trim().toUpperCase();
    try {
      const r = await mutate(`Relief ${item} → ${household_code}`, 'POST', '/api/distributions', {
        client_id: uuid(),
        household_code,
        item,
        quantity: qty,
        round,
        center_id: centerId || null,
      });
      setFb(
        r.queued
          ? { kind: 'warn', text: `${household_code}: saved offline. Duplicate claims are checked when it syncs, so confirm manually if unsure.` }
          : { kind: 'ok', text: `Recorded: ${qty} × ${item} for ${who ?? household_code} (${round}).` },
      );
      setCode('');
      reload();
    } catch (e) {
      const dup = e instanceof ApiError && e.body?.code === 'DUPLICATE';
      setFb({ kind: dup ? 'error' : 'error', text: dup ? `DO NOT GIVE — ${(e as Error).message}` : (e as Error).message });
    }
  }

  const tone = { ok: 'bg-emerald-50 text-emerald-900', warn: 'bg-amber-50 text-amber-900', error: 'bg-red-50 text-red-900 font-semibold' };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Relief distribution</h1>

      {scanning ? (
        <QrScanner
          onScan={(t) => {
            setCode(t);
            setScanning(false);
          }}
          onClose={() => setScanning(false)}
        />
      ) : (
        <form onSubmit={submit} className="card grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">Household code</label>
            <div className="flex gap-2">
              <input className="input font-mono" placeholder="H-XXXXXXXX" required autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} />
              <button type="button" className="btn-secondary" onClick={() => setScanning(true)}>
                Scan
              </button>
            </div>
            {who && <p className="mt-1 text-sm text-slate-700">{who}</p>}
          </div>
          <div>
            <label className="label">Item</label>
            <input className="input" list="items" required value={item} onChange={(e) => setItem(e.target.value)} />
            <datalist id="items">
              {ITEMS.map((i) => (
                <option key={i} value={i} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label">Quantity</label>
            <input className="input" type="number" min={1} required value={qty} onChange={(e) => setQty(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Distribution round</label>
            <input className="input" required value={round} onChange={(e) => setRound(e.target.value)} />
            <p className="mt-1 text-xs text-slate-500">A household can claim each item once per round.</p>
          </div>
          <div>
            <label className="label">Center (optional)</label>
            <select className="input" value={centerId} onChange={(e) => setCenterId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">—</option>
              {centers?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button className="btn">Record distribution</button>
          </div>
        </form>
      )}

      {fb && <div className={`rounded-lg p-3 text-sm ${tone[fb.kind]}`}>{fb.text}</div>}

      <section className="space-y-2">
        <h2 className="font-semibold">Claims in “{round}”</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Household</th>
                <th className="px-3 py-2">Item</th>
                <th className="px-3 py-2">Qty</th>
              </tr>
            </thead>
            <tbody>
              {log?.map((d) => (
                <tr key={d.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">{new Date(d.distributed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="px-3 py-2">
                    {d.head_name} <span className="font-mono text-xs text-slate-500">{d.household_code}</span>
                  </td>
                  <td className="px-3 py-2">{d.item}</td>
                  <td className="px-3 py-2">{d.quantity}</td>
                </tr>
              ))}
              {log?.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-slate-500">
                    No claims recorded for this round.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
