import type { Center } from './types';

export interface Fill {
  key: 'open' | 'almost' | 'full' | 'closed';
  label: string;
  color: string;
  badge: string;
  bar: string;
}

export function fillState(c: Center): Fill {
  if (c.status === 'closed')
    return { key: 'closed', label: 'Closed', color: '#6b7280', badge: 'bg-slate-200 text-slate-700', bar: 'bg-slate-400' };
  const pct = c.capacity > 0 ? c.occupancy / c.capacity : 1;
  if (pct >= 1)
    return { key: 'full', label: 'Full', color: '#dc2626', badge: 'bg-red-100 text-red-800', bar: 'bg-red-500' };
  if (pct >= 0.8)
    return { key: 'almost', label: 'Almost full', color: '#d97706', badge: 'bg-amber-100 text-amber-800', bar: 'bg-amber-500' };
  return { key: 'open', label: 'Open', color: '#16a34a', badge: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500' };
}

export function defaultRound(): string {
  const d = new Date();
  return `${d.toLocaleDateString('en-CA')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

export function timeAgo(ts: number | null): string {
  if (!ts) return 'never';
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
