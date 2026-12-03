import type { Center } from '../lib/types';
import { fillState } from '../lib/util';

export function StatusBadge({ center }: { center: Center }) {
  const f = fillState(center);
  return <span className={`badge ${f.badge}`}>{f.label}</span>;
}

export default function OccupancyBar({ center }: { center: Center }) {
  const f = fillState(center);
  const pct = center.capacity > 0 ? Math.min(100, Math.round((center.occupancy / center.capacity) * 100)) : 100;
  return (
    <div>
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={center.occupancy}
        aria-valuemax={center.capacity}
        aria-label={`${center.name} occupancy`}
      >
        <div className={`h-full ${f.bar}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-600">
        <span>
          {center.occupancy} / {center.capacity} people
        </span>
        <span>{pct}%</span>
      </div>
    </div>
  );
}
