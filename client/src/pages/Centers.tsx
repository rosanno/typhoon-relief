import { useState, type FormEvent } from 'react';
import OccupancyBar, { StatusBadge } from '../components/OccupancyBar';
import { request } from '../lib/api';
import { useCached } from '../lib/hooks';
import type { Center } from '../lib/types';

type Form = {
  id?: number;
  name: string;
  barangay: string;
  address: string;
  contact: string;
  lat: string;
  lng: string;
  capacity: string;
  status: 'open' | 'closed';
};

const blank: Form = { name: '', barangay: '', address: '', contact: '', lat: '', lng: '', capacity: '', status: 'open' };

export default function Centers() {
  const { data, stale, reload } = useCached<Center[]>('/api/centers');
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const set = (k: keyof Form, v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setErr(null);
    const body = {
      name: form.name,
      barangay: form.barangay,
      address: form.address || null,
      contact: form.contact || null,
      lat: Number(form.lat),
      lng: Number(form.lng),
      capacity: Number(form.capacity),
      status: form.status,
    };
    try {
      if (form.id) await request('PUT', `/api/centers/${form.id}`, body);
      else await request('POST', '/api/centers', body);
      setForm(null);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function toggle(c: Center) {
    try {
      await request('PUT', `/api/centers/${c.id}`, { ...c, status: c.status === 'open' ? 'closed' : 'open' });
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function remove(c: Center) {
    if (!confirm(`Delete ${c.name}?`)) return;
    try {
      await request('DELETE', `/api/centers/${c.id}`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Evacuation centers</h1>
        <button className="btn" onClick={() => setForm(blank)}>
          Add center
        </button>
      </div>
      {stale && <p className="text-sm text-amber-800">Offline — center changes need a connection.</p>}
      {err && <p className="text-sm text-red-700">{err}</p>}

      {form && (
        <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">Name</label>
            <input className="input" required value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div>
            <label className="label">Barangay</label>
            <input className="input" required value={form.barangay} onChange={(e) => set('barangay', e.target.value)} />
          </div>
          <div>
            <label className="label">Contact</label>
            <input className="input" value={form.contact} onChange={(e) => set('contact', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div>
            <label className="label">Latitude</label>
            <input className="input" required type="number" step="any" value={form.lat} onChange={(e) => set('lat', e.target.value)} />
          </div>
          <div>
            <label className="label">Longitude</label>
            <input className="input" required type="number" step="any" value={form.lng} onChange={(e) => set('lng', e.target.value)} />
          </div>
          <div>
            <label className="label">Capacity (people)</label>
            <input className="input" required type="number" min={0} value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn">{form.id ? 'Save changes' : 'Create center'}</button>
            <button type="button" className="btn-secondary" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2">
            Tip: right-click a spot in Google Maps or OpenStreetMap to copy its latitude and longitude.
          </p>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {data?.map((c) => (
          <div key={c.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{c.name}</div>
                <div className="text-sm text-slate-600">{c.address ?? c.barangay}</div>
              </div>
              <StatusBadge center={c} />
            </div>
            <OccupancyBar center={c} />
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                className="btn-secondary"
                onClick={() =>
                  setForm({
                    id: c.id,
                    name: c.name,
                    barangay: c.barangay,
                    address: c.address ?? '',
                    contact: c.contact ?? '',
                    lat: String(c.lat),
                    lng: String(c.lng),
                    capacity: String(c.capacity),
                    status: c.status,
                  })
                }
              >
                Edit
              </button>
              <button className="btn-secondary" onClick={() => toggle(c)}>
                {c.status === 'open' ? 'Close center' : 'Reopen'}
              </button>
              <button className="btn-secondary text-red-700" onClick={() => remove(c)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
