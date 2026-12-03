import { useEffect, useState } from 'react';
import { get, set } from 'idb-keyval';
import { BASE } from './api';
import type { Center } from './types';

export type LiveMode = 'live' | 'polling' | 'offline';

const wsUrl = () =>
  BASE
    ? BASE.replace(/^http/, 'ws') + '/ws'
    : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/**
 * Public center data: WebSocket push when possible, 15s polling when not,
 * and the last known data (from IndexedDB) when there is no connection at all.
 */
export function useCenters() {
  const [centers, setCenters] = useState<Center[]>([]);
  const [mode, setMode] = useState<LiveMode>('offline');
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    let ws: WebSocket | null = null;
    let retry: number | undefined;

    const apply = (data: Center[]) => {
      if (!alive) return;
      const at = Date.now();
      setCenters(data);
      setUpdatedAt(at);
      set('centers', { data, at });
    };

    get('centers').then((c) => {
      if (alive && c) {
        setCenters(c.data);
        setUpdatedAt(c.at);
      }
    });

    const fetchOnce = async () => {
      try {
        const r = await fetch(BASE + '/api/public/centers');
        if (!r.ok) throw new Error();
        apply(await r.json());
        return true;
      } catch {
        if (alive) setMode('offline');
        return false;
      }
    };

    const connect = () => {
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        return;
      }
      ws.onopen = () => alive && setMode('live');
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'centers') apply(m.data);
      };
      ws.onclose = () => {
        if (!alive) return;
        setMode(navigator.onLine ? 'polling' : 'offline');
        retry = window.setTimeout(connect, 5000);
      };
      ws.onerror = () => ws?.close();
    };

    fetchOnce().then((ok) => ok && alive && setMode((m) => (m === 'live' ? 'live' : 'polling')));
    connect();
    const poll = window.setInterval(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        fetchOnce().then((ok) => ok && alive && setMode('polling'));
      }
    }, 15000);

    return () => {
      alive = false;
      window.clearInterval(poll);
      window.clearTimeout(retry);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, []);

  return { centers, mode, updatedAt };
}
