import { useEffect, useState, type FormEvent } from 'react';
import PrintSheet from '../components/PrintSheet';
import { useCached } from '../lib/hooks';
import { mutate, uuid } from '../lib/queue';
import type { Household, Member } from '../lib/types';

export function Flags({ m }: { m: Pick<Member, 'is_senior' | 'is_infant' | 'is_pwd' | 'is_pregnant'> }) {
  const tags: [boolean, string, string][] = [
    [m.is_senior, 'Senior', 'bg-indigo-100 text-indigo-800'],
    [m.is_infant, 'Infant', 'bg-sky-100 text-sky-800'],
    [m.is_pwd, 'PWD', 'bg-purple-100 text-purple-800'],
    [m.is_pregnant, 'Pregnant', 'bg-pink-100 text-pink-800'],
  ];
  return (
    <span className="flex flex-wrap gap-1">
      {tags.filter(([on]) => on).map(([, label, cls]) => (
        <span key={label} className={`badge ${cls}`}>
          {label}
        </span>
      ))}
    </span>
  );
}

type MemberForm = { full_name: string; birthdate: string; sex: '' | 'F' | 'M'; is_pwd: boolean; is_pregnant: boolean; notes: string };
const blankMember = (): MemberForm => ({ full_name: '', birthdate: '', sex: '', is_pwd: false, is_pregnant: false, notes: '' });

export default function Households() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, stale, reload } = useCached<Household[]>(`/api/households?q=${encodeURIComponent(debounced)}`);
  const [showForm, setShowForm] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [printing, setPrinting] = useState<Household | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [head, setHead] = useState({ head_name: '', barangay: '', address: '', contact: '' });
  const [members, setMembers] = useState<MemberForm[]>([blankMember()]);

  const setM = (i: number, patch: Partial<MemberForm>) =>
    setMembers((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    const body = {
      client_id: uuid(),
      head_name: head.head_name,
      barangay: head.barangay,
      address: head.address || null,
      contact: head.contact || null,
      members: members
        .filter((m) => m.full_name.trim())
        .map((m) => ({ ...m, birthdate: m.birthdate || null, sex: m.sex || null, notes: m.notes || null })),
    };
    try {
      const r = await mutate<Household>(`Register household ${head.head_name}`, 'POST', '/api/households', body);
      setShowForm(false);
      setHead({ head_name: '', barangay: '', address: '', contact: '' });
      setMembers([blankMember()]);
      if (r.queued) {
        setNotice('Saved on this device. It will upload when you are back online; QR codes are assigned after syncing.');
      } else {
        setNotice(`Registered ${r.data.head_name} (${r.data.code}).`);
        setPrinting(r.data);
        reload();
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      {printing && <PrintSheet household={printing} onClose={() => setPrinting(null)} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Household registry</h1>
        <button className="btn" onClick={() => setShowForm((s) => !s)}>
          {showForm ? 'Close form' : 'Register household'}
        </button>
      </div>
      {notice && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}
      {err && <p className="text-sm text-red-700">{err}</p>}

      {showForm && (
        <form onSubmit={submit} className="card space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Head of household</label>
              <input className="input" required value={head.head_name} onChange={(e) => setHead({ ...head, head_name: e.target.value })} />
            </div>
            <div>
              <label className="label">Barangay</label>
              <input className="input" required value={head.barangay} onChange={(e) => setHead({ ...head, barangay: e.target.value })} />
            </div>
            <div>
              <label className="label">Address / purok</label>
              <input className="input" value={head.address} onChange={(e) => setHead({ ...head, address: e.target.value })} />
            </div>
            <div>
              <label className="label">Contact number</label>
              <input className="input" value={head.contact} onChange={(e) => setHead({ ...head, contact: e.target.value })} />
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Members</h2>
            {members.map((m, i) => (
              <div key={i} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-6">
                <div className="sm:col-span-2">
                  <label className="label">Full name</label>
                  <input className="input" value={m.full_name} onChange={(e) => setM(i, { full_name: e.target.value })} />
                </div>
                <div>
                  <label className="label">Birthdate</label>
                  <input type="date" className="input" value={m.birthdate} onChange={(e) => setM(i, { birthdate: e.target.value })} />
                </div>
                <div>
                  <label className="label">Sex</label>
                  <select className="input" value={m.sex} onChange={(e) => setM(i, { sex: e.target.value as MemberForm['sex'] })}>
                    <option value="">—</option>
                    <option value="F">Female</option>
                    <option value="M">Male</option>
                  </select>
                </div>
                <div className="flex items-end gap-3 text-sm sm:col-span-2">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={m.is_pwd} onChange={(e) => setM(i, { is_pwd: e.target.checked })} /> PWD
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={m.is_pregnant} onChange={(e) => setM(i, { is_pregnant: e.target.checked })} /> Pregnant
                  </label>
                  {members.length > 1 && (
                    <button type="button" className="ml-auto text-red-700 underline" onClick={() => setMembers((ms) => ms.filter((_, j) => j !== i))}>
                      Remove
                    </button>
                  )}
                </div>
                <div className="sm:col-span-6">
                  <label className="label">Needs / notes (medication, mobility…)</label>
                  <input className="input" value={m.notes} onChange={(e) => setM(i, { notes: e.target.value })} />
                </div>
              </div>
            ))}
            <button type="button" className="btn-secondary" onClick={() => setMembers((ms) => [...ms, blankMember()])}>
              + Add member
            </button>
            <p className="text-xs text-slate-500">Seniors (60+) and infants (under 2) are flagged automatically from the birthdate.</p>
          </div>
          <button className="btn">Save household</button>
        </form>
      )}

      <input className="input" placeholder="Search by name, household code (H-…), resident code (R-…) or barangay" value={q} onChange={(e) => setQ(e.target.value)} />
      {stale && <p className="text-sm text-amber-800">Offline — showing the last saved list.</p>}

      <div className="space-y-2">
        {data?.map((h) => (
          <div key={h.id} className="card">
            <button className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen(open === h.id ? null : h.id)}>
              <div>
                <div className="font-semibold">{h.head_name}</div>
                <div className="text-sm text-slate-600">
                  {h.barangay} · {h.size} member{h.size === 1 ? '' : 's'} · <span className="font-mono">{h.code}</span>
                </div>
              </div>
              {h.vulnerable_count > 0 && <span className="badge bg-amber-100 text-amber-900">{h.vulnerable_count} vulnerable</span>}
            </button>
            {open === h.id && (
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                {h.members.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-medium">{m.full_name}</span> <span className="font-mono text-xs text-slate-500">{m.code}</span>
                      {m.notes && <div className="text-xs text-slate-500">{m.notes}</div>}
                    </div>
                    <Flags m={m} />
                  </div>
                ))}
                <button className="btn-secondary" onClick={() => setPrinting(h)}>
                  Print QR cards
                </button>
              </div>
            )}
          </div>
        ))}
        {data?.length === 0 && <p className="text-sm text-slate-500">No households found.</p>}
      </div>
    </div>
  );
}
