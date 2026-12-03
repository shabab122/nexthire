import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

// Keep the last successful view on background refresh; cancel reads when navigating.
export function useLiveResource(path, interval = 15000) {
  const [state, setState] = useState({ path, data: null, loading: Boolean(path), error: '' });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    if (!path) {
      setState({ path, data: null, loading: false, error: '' });
      return;
    }
    let stopped = false,
      pending = false;
    const controller = new AbortController();
    setState((previous) => ({
      path,
      data: previous.path === path ? previous.data : null,
      loading: previous.path !== path || !previous.data,
      error: '',
    }));
    async function load() {
      if (pending || stopped) return;
      pending = true;
      try {
        const data = await api(path, { signal: controller.signal });
        if (!stopped) setState({ path, data, loading: false, error: '' });
      } catch (error) {
        if (!stopped && error.name !== 'AbortError')
          setState((previous) => ({ ...previous, loading: false, error: error.message }));
      } finally {
        pending = false;
      }
    }
    load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') load();
    }, interval);
    const visible = () => {
      if (document.visibilityState !== 'hidden') load();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      stopped = true;
      clearInterval(timer);
      controller.abort();
      document.removeEventListener('visibilitychange', visible);
    };
  }, [path, interval, version]);
  return { ...state, refresh };
}
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export function localDateInput(value) {
  if (!value) return '';
  const date = new Date(value),
    pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    '-' +
    pad(date.getMonth() + 1) +
    '-' +
    pad(date.getDate()) +
    'T' +
    pad(date.getHours()) +
    ':' +
    pad(date.getMinutes())
  );
}
export function interviewTime(value, zone = deviceZone()) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone: zone,
  }).format(new Date(value));
}
