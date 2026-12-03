import { Link } from 'react-router-dom';
import CenterMap from '../components/CenterMap';
import OccupancyBar, { StatusBadge } from '../components/OccupancyBar';
import { useCenters, type LiveMode } from '../lib/useCenters';
import { fillState, timeAgo } from '../lib/util';

const MODE: Record<LiveMode, { text: string; cls: string }> = {
  live: { text: 'Live', cls: 'bg-emerald-100 text-emerald-800' },
  polling: { text: 'Updating every 15 s', cls: 'bg-sky-100 text-sky-800' },
  offline: { text: 'Offline — showing last saved data', cls: 'bg-amber-100 text-amber-900' },
};

export default function PublicStatus() {
  const { centers, mode, updatedAt } = useCenters();
  const open = centers.filter((c) => c.status === 'open');
  const sorted = [...centers].sort((a, b) => {
    const rank = (c: typeof a) => ({ open: 0, almost: 1, full: 2, closed: 3 })[fillState(c).key];
    return rank(a) - rank(b) || a.name.localeCompare(b.name);
  });

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Evacuation Centers</h1>
          <p className="text-sm text-slate-600">
            {open.length} of {centers.length} centers open · updated {timeAgo(updatedAt)}
          </p>
        </div>
        <span className={`badge ${MODE[mode].cls}`}>{MODE[mode].text}</span>
      </header>

      <CenterMap centers={centers} />

      <div className="grid gap-3 sm:grid-cols-2">
        {sorted.map((c) => (
          <article key={c.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{c.name}</h2>
                <p className="text-sm text-slate-600">{c.address ?? c.barangay}</p>
              </div>
              <StatusBadge center={c} />
            </div>
            <OccupancyBar center={c} />
            {c.status === 'open' && (
              <p className="text-sm font-medium text-slate-700">
                {Math.max(0, c.capacity - c.occupancy)} spaces left
              </p>
            )}
            {c.contact && <p className="text-sm text-slate-600">Contact: {c.contact}</p>}
          </article>
        ))}
        {centers.length === 0 && (
          <p className="text-sm text-slate-600">No center data yet. Connect to the internet once to load it.</p>
        )}
      </div>

      <footer className="pt-2 text-center text-xs text-slate-500">
        <Link to="/staff" className="underline">
          Staff login
        </Link>
      </footer>
    </div>
  );
}
