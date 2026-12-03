import { useEffect, useRef, useState, type FormEvent } from 'react';
import OccupancyBar, { StatusBadge } from '../components/OccupancyBar';
import QrScanner from '../components/QrScanner';
import { ApiError } from '../lib/api';
import { useCached } from '../lib/hooks';
import { mutate, uuid } from '../lib/queue';
import type { Center, Occupant } from '../lib/types';
import { Flags } from './Households';

type Feedback = { kind: 'ok' | 'warn' | 'error'; text: string; retry?: () => void };

export default function CheckIn() {
  const { data: centers, reload: reloadCenters } = useCached<Center[]>('/api/centers');
  const [centerId, setCenterId] = useState<number | null>(() => Number(localStorage.getItem('centerId')) || null);
  const { data: occupants, reload: reloadOcc } = useCached<Occupant[]>(centerId ? `/api/checkins/center/${centerId}` : null);

  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [fb, setFb] = useState<Feedback | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!centerId && centers?.length) setCenterId(centers.find((c) => c.status === 'open')?.id ?? centers[0].id);
  }, [centers, centerId]);

  const center = centers?.find((c) => c.id === centerId);

  function refresh() {
    reloadCenters();
    reloadOcc();
    input.current?.focus();
  }

  async function checkIn(raw: string, override = false) {
    const resident_code = raw.trim().toUpperCase();
    if (!resident_code || !centerId) return;
    try {
      const r = await mutate<{ resident: { full_name: string; is_vulnerable: boolean } }>(
        `Check-in ${resident_code}`,
        'POST',
        '/api/checkins',
        { client_id: uuid(), resident_code, center_id: centerId, override_capacity: override },
      );
      if (r.queued) setFb({ kind: 'warn', text: `${resident_code}: saved offline — will check in when connection returns (capacity is verified then).` });
      else
        setFb({
          kind: r.data.resident.is_vulnerable ? 'warn' : 'ok',
          text: `Checked in: ${r.data.resident.full_name}${r.data.resident.is_vulnerable ? ' — flagged vulnerable, prioritize care' : ''}`,
        });
      setCode('');
      refresh();
    } catch (e) {
      const full = e instanceof ApiError && e.body?.code === 'FULL';
      setFb({ kind: 'error', text: (e as Error).message, retry: full ? () => checkIn(raw, true) : undefined });
    }
  }

  async function checkOut(raw: string) {
    const resident_code = raw.trim().toUpperCase();
    if (!resident_code) return;
    try {
      const r = await mutate<{ checked_out: boolean; resident: { full_name: string } }>(
        `Check-out ${resident_code}`,
        'POST',
        '/api/checkins/checkout',
        { resident_code },
      );
      if (r.queued) setFb({ kind: 'warn', text: `${resident_code}: check-out saved offline.` });
      else
        setFb({
          kind: r.data.checked_out ? 'ok' : 'warn',
          text: r.data.checked_out ? `Checked out: ${r.data.resident.full_name}` : `${r.data.resident.full_name} was not checked in.`,
        });
      setCode('');
      refresh();
    } catch (e) {
      setFb({ kind: 'error', text: (e as Error).message });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    checkIn(code);
  }

  const tone = { ok: 'bg-emerald-50 text-emerald-900', warn: 'bg-amber-50 text-amber-900', error: 'bg-red-50 text-red-900' };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Check-in / check-out</h1>

      <div className="card space-y-3">
        <div>
          <label className="label">Evacuation center</label>
          <select
            className="input"
            value={centerId ?? ''}
            onChange={(e) => {
              setCenterId(Number(e.target.value));
              localStorage.setItem('centerId', e.target.value);
            }}
          >
            {centers?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.status === 'closed' ? ' (closed)' : ''}
              </option>
            ))}
          </select>
        </div>
        {center && (
          <div className="space-y-1">
            <StatusBadge center={center} />
            <OccupancyBar center={center} />
          </div>
        )}
      </div>

      {scanning ? (
        <QrScanner
          onScan={(text) => {
            setScanning(false);
            checkIn(text);
          }}
          onClose={() => setScanning(false)}
        />
      ) : (
        <form onSubmit={onSubmit} className="card space-y-3">
          <label className="label" htmlFor="code">
            Resident code (scan the QR card or type it)
          </label>
          <input
            id="code"
            ref={input}
            className="input font-mono"
            placeholder="R-XXXXXXXX"
            autoFocus
            autoCapitalize="characters"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={!code || !centerId}>
              Check in
            </button>
            <button type="button" className="btn-secondary" disabled={!code} onClick={() => checkOut(code)}>
              Check out
            </button>
            <button type="button" className="btn-secondary" onClick={() => setScanning(true)}>
              Scan QR
            </button>
          </div>
        </form>
      )}

      {fb && (
        <div className={`rounded-lg p-3 text-sm ${tone[fb.kind]}`}>
          {fb.text}
          {fb.retry && (
            <button className="ml-3 font-semibold underline" onClick={fb.retry}>
              Admit anyway
            </button>
          )}
        </div>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Currently inside ({occupants?.length ?? 0})</h2>
        <div className="card divide-y divide-slate-100 p-0">
          {occupants?.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <div>
                <span className="font-medium">{o.full_name}</span>{' '}
                <span className="font-mono text-xs text-slate-500">{o.code}</span>
                <div className="text-xs text-slate-500">Household of {o.head_name}</div>
              </div>
              <div className="flex items-center gap-2">
                <Flags m={o} />
                <button className="text-xs text-red-700 underline" onClick={() => checkOut(o.code)}>
                  Check out
                </button>
              </div>
            </div>
          ))}
          {occupants?.length === 0 && <p className="px-3 py-4 text-sm text-slate-500">Nobody checked in yet.</p>}
        </div>
      </section>
    </div>
  );
}
