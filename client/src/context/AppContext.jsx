import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, message } from '../services/api';
const Context = createContext(null);
const USER_CACHE_KEY = 'ssp-session-user';
export const cartLineKey = item => String(item._id) + ':' + (item.variantId || '');
function loadCachedUser() {
  try {
    const saved = JSON.parse(localStorage.getItem(USER_CACHE_KEY) || 'null');
    return saved && typeof saved.id === 'string' && ['customer', 'admin'].includes(saved.role) ? saved : null;
  } catch { return null; }
}
function loadCart(key) {
  try { const data = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(data) ? data : []; }
  catch { return []; }
}
export function AppProvider({ children }) {
  const [user, setUserState] = useState(loadCachedUser), [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null), [settingsError, setSettingsError] = useState('');
  const [toast, setToast] = useState('');
  const setUser = useCallback(next => {
    setUserState(current => {
      const value = typeof next === 'function' ? next(current) : next;
      try {
        if (value) localStorage.setItem(USER_CACHE_KEY, JSON.stringify({ id: value.id, name: value.name,
          phone: value.phone, role: value.role, mustChangePassword: Boolean(value.mustChangePassword) }));
        else localStorage.removeItem(USER_CACHE_KEY);
      } catch { /* storage unavailable */ }
      return value;
    });
  }, []);
  const [cartState, setCartState] = useState({ key: 'sgkpp-cart-guest', items: loadCart('sgkpp-cart-guest') });
  const notify = useCallback(s => setToast(s), []);
  const refreshSettings = useCallback(async () => {
    try { setSettings((await api.get('/settings')).data); setSettingsError(''); }
    catch (e) { setSettingsError(message(e)); }
  }, []);
  useEffect(() => {
    let mounted = true;
    api.get('/auth/me').then(r => { if (mounted) setUser(r.data); }).catch(error => {
      if (mounted && error?.response?.status === 401) setUser(null);
    }).finally(() => { if (mounted) setLoading(false); });
    refreshSettings();
    const invalid = () => setUser(null);
    window.addEventListener('sgkpp-session-invalid', invalid);
    return () => { mounted = false; window.removeEventListener('sgkpp-session-invalid', invalid); };
  }, [refreshSettings, setUser]);
  useEffect(() => {
    const timer = setInterval(refreshSettings, 30000);
    window.addEventListener('focus', refreshSettings);
    return () => { clearInterval(timer); window.removeEventListener('focus', refreshSettings); };
  }, [refreshSettings]);
  useEffect(() => {
    if (!user?.id || typeof EventSource === 'undefined') return;
    const stream = new EventSource(api.defaults.baseURL + '/live', { withCredentials: true });
    const invalidate = event => {
      try {
        const topic = JSON.parse(event.data).topic;
        if (topic === 'settings') refreshSettings();
        window.dispatchEvent(new CustomEvent('sgkpp-update', { detail: topic }));
      } catch { /* ignore malformed events */ }
    };
    const ready = () => {
      refreshSettings();
      window.dispatchEvent(new CustomEvent('sgkpp-update', { detail: 'all' }));
    };
    stream.addEventListener('invalidate', invalidate);
    stream.addEventListener('ready', ready);
    return () => stream.close();
  }, [user?.id, refreshSettings]);
  useEffect(() => {
    const key = 'sgkpp-cart-' + (user?.id || 'guest');
    setCartState(old => old.key === key ? old : { key, items: loadCart(key) });
  }, [user?.id]);
  useEffect(() => { try { localStorage.setItem(cartState.key, JSON.stringify(cartState.items)); } catch { /* storage unavailable */ } }, [cartState]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 4000); return () => clearTimeout(t); }, [toast]);
  const updateCart = fn => setCartState(old => ({ ...old, items: typeof fn === 'function' ? fn(old.items) : fn }));
  const acceptSession = nextUser => {
    const key = 'sgkpp-cart-' + nextUser.id;
    setCartState(old => {
      const saved = loadCart(key);
      if (old.key !== 'sgkpp-cart-guest') return { key, items: saved };
      const merged = [...saved];
      for (const item of old.items) {
        const i = merged.findIndex(p => cartLineKey(p) === cartLineKey(item));
        if (i < 0) merged.push(item);
        else merged[i] = { ...item, quantity: Math.min(item.stock, merged[i].quantity + item.quantity) };
      }
      try { localStorage.removeItem('sgkpp-cart-guest'); } catch { /* storage unavailable */ }
      return { key, items: merged };
    });
    setUser(nextUser);
  };
  const add = (p, quantity = p.moq, selectedVariant = null) => {
    const variant = selectedVariant ? p.variants?.find(option => String(option._id) === String(selectedVariant._id || selectedVariant)) : null;
    if (selectedVariant && !variant) { notify('That colour is no longer available. Refresh the product and try again.'); return false; }
    if (p.variants?.length && !variant) { notify('Choose a colour before adding this product.'); return false; }
    const line = { ...p, ...(variant ? { variantId: String(variant._id), variantName: variant.name,
      pricePaise: variant.pricePaise, stock: variant.stock, images: variant.image
        ? [variant.image, ...(p.images || []).filter(image => image.publicId !== variant.image.publicId)] : p.images } : {}) };
    const key = cartLineKey(line);
    const existing = cartState.items.find(i => cartLineKey(i) === key);
    const next = (existing?.quantity || 0) + quantity;
    if (!p.enabled || !Number.isInteger(quantity) || quantity < 1 || next < p.moq || next > line.stock) {
      notify('Quantity must meet the minimum and available stock.'); return false;
    }
    updateCart(items => [...items.filter(i => cartLineKey(i) !== key), { ...line, quantity: next }]);
    notify('Added to cart'); return true;
  };
  const signOut = async () => {
    try { await api.post('/auth/logout'); } catch { /* clear local session even if expired */ }
    setUser(null); notify('Signed out');
  };
  return <Context.Provider value={{ user, setUser, acceptSession, loading, settings, settingsError, refreshSettings, toast, notify,
    cart: cartState.items, updateCart, add, signOut }}>{children}</Context.Provider>;
}
export const useApp = () => useContext(Context);
