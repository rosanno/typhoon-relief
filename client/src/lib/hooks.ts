import { useCallback, useEffect, useState } from 'react';
import { cachedGet } from './api';
import { clearIssues, flush, getIssues, getQueue, subscribe, type SyncIssue } from './queue';

/** Fetch with offline fallback; reloads whenever the offline queue changes. */
export function useCached<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; stale: boolean; loading: boolean; error: string | null }>({
    data: null,
    stale: false,
    loading: true,
    error: null,
  });
  const [n, setN] = useState(0);

  useEffect(() => subscribe(() => setN((x) => x + 1)), []);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    cachedGet<T>(path)
      .then((r) => alive && setState({ data: r.data, stale: r.stale, loading: false, error: null }))
      .catch((e: Error) => alive && setState((s) => ({ ...s, loading: false, error: e.message })));
    return () => {
      alive = false;
    };
  }, [path, n]);

  return { ...state, reload: () => setN((x) => x + 1) };
}

/** Online status + pending offline actions + sync problems. Also drives automatic syncing. */
export function useSync() {
  const [pending, setPending] = useState(0);
  const [issues, setIssues] = useState<SyncIssue[]>([]);
  const [online, setOnline] = useState(navigator.onLine);

  const refresh = useCallback(async () => {
    setPending((await getQueue()).length);
    setIssues(await getIssues());
  }, []);

  useEffect(() => {
    refresh();
    const unsub = subscribe(refresh);
    const goOnline = () => {
      setOnline(true);
      flush();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    const timer = window.setInterval(() => navigator.onLine && flush(), 20000);
    flush();
    return () => {
      unsub();
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.clearInterval(timer);
    };
  }, [refresh]);

  return { pending, issues, online, dismissIssues: clearIssues, syncNow: flush };
}
