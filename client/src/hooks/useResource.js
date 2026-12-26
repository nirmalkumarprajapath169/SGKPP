import { useEffect, useRef, useState } from 'react';
import { api, message } from '../services/api';
export function useResource(path, params, revision = 0) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const lastPath = useRef(null);
  const key = JSON.stringify(params || {});
  useEffect(() => {
    if (!path) { setLoading(false); return; }
    const pathChanged = lastPath.current !== path;
    lastPath.current = path;
    if (pathChanged) { setData(null); setLoading(true); }
    const controller = new AbortController();
    let pending = false, debounce;
    async function load(initial = false) {
      if (pending || controller.signal.aborted) return;
      pending = true;
      if (initial) { if (pathChanged || data === null) setLoading(true); setError(''); }
      try {
        const response = await api.get(path, { params: JSON.parse(key), signal: controller.signal });
        if (!controller.signal.aborted) { setData(response.data); setError(''); }
      } catch (e) {
        if (!controller.signal.aborted && initial) setError(message(e));
      } finally {
        pending = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load(true);
    const topic = path.startsWith('/orders') ? 'orders' : path.startsWith('/notifications') ? 'notifications' :
      path.startsWith('/admin/customers') ? 'customers' : path.startsWith('/admin/analytics') ? 'orders' :
      /^\/(products|categories)(\/|$)/.test(path) ? 'catalog' : null;
    // Form-only resources remain stable while the admin edits them.
    if (!topic) return () => controller.abort();
    const refresh = () => { if (!document.hidden) load(); };
    const update = e => {
      if (e.detail === 'all' || e.detail === topic || (topic === 'orders' && e.detail === 'catalog')) {
        clearTimeout(debounce); debounce = setTimeout(refresh, 150);
      }
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener('sgkpp-update', update);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort(); clearInterval(timer); clearTimeout(debounce);
      window.removeEventListener('sgkpp-update', update);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [path, key, revision]);
  return { data, error, loading };
}
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const t = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return debounced;
}
