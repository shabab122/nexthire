import { useEffect, useState, useCallback } from 'react';
import { api } from './api';

export function useResource(path) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: '' });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: '' });
      return;
    }
    const controller = new AbortController();
    setState({ data: null, loading: true, error: '' });
    api(path, { signal: controller.signal })
      .then((data) => setState({ data, loading: false, error: '' }))
      .catch((error) => {
        if (error.name !== 'AbortError')
          setState({ data: null, loading: false, error: error.message });
      });
    return () => controller.abort();
  }, [path, version]);
  return { ...state, refresh };
}
export function usePageTitle(title) {
  useEffect(() => {
    document.title = `${title} | NextHire`;
  }, [title]);
}
export function useSafePage(pagination, setSearchParams) {
  useEffect(() => {
    if (pagination && pagination.page > Math.max(1, pagination.pages)) {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set('page', Math.max(1, pagination.pages));
          return next;
        },
        { replace: true },
      );
    }
  }, [pagination?.page, pagination?.pages, setSearchParams]);
}
