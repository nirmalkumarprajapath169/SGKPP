import { forwardRef, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, ImagePlus, LoaderCircle, Package, Search, X } from 'lucide-react';
import { upload, money } from '../services/api';
import { validatePhoto } from '../services/image';
export function ErrorBox({ children }) {
  return children ? <div className="alert error" role="alert"><AlertCircle size={18}/><span>{children}</span></div> : null;
}
export function Loading({ splash = false }) {
  if (splash) return <div className="launch-splash" role="status" aria-label="Loading Shree Sundha Plast">
    <img src="/icons/app-logo-transparent.png?v=shree-sundha-plast-v2" alt=""/>
    <strong>Shree Sundha Plast</strong>
    <span><LoaderCircle size={20} className="spin"/> Loading…</span>
  </div>;
  return <div className="loading" role="status"><LoaderCircle size={22} className="spin"/> Loading…</div>;
}
export function Empty({ title, children }) {
  return <div className="empty"><div className="empty-icon"><Package size={25}/></div><h3>{title}</h3><p>{children}</p></div>;
}
export function ProductImage({ product, className = '' }) {
  return product?.images?.[0]?.url
    ? <img className={'product-image ' + className} src={product.images[0].url} alt={product.name} loading="lazy"/>
    : <div className={'image-placeholder ' + className} aria-label="No product image"><Package size={34} strokeWidth={1.3}/></div>;
}
export function Badge({ children, tone = 'neutral' }) { return <span className={'badge ' + tone}>{children}</span>; }
export function StatusBadge({ status }) {
  const labels = { pending: 'Pending', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready for pickup', completed: 'Completed', cancelled: 'Cancelled' };
  const tones = { pending: 'amber', accepted: 'blue', preparing: 'blue', ready: 'green', completed: 'green', cancelled: 'red' };
  return <Badge tone={tones[status]}>{labels[status] || status}</Badge>;
}
export function Quantity({ value, min = 1, max, onChange }) {
  return <div className="quantity">
    <button type="button" aria-label="Decrease quantity" disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
    <span>{value}</span>
    <button type="button" aria-label="Increase quantity" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
  </div>;
}
export function ImagePicker({ value = [], onChange, onBusyChange, max = 1 }) {
  const [progress, setProgress] = useState(null), [error, setError] = useState('');
  const busy = !!progress;
  async function select(e) {
    const files = Array.from(e.target.files || []); e.target.value = '';
    if (files.length + value.length > max) { setError('Remove an image before adding more.'); return; }
    if (!files.length) return;
    const result = [], failures = [];
    setError(''); onBusyChange?.(true);
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ current: index + 1, total: files.length });
        try { validatePhoto(file); result.push(await upload(file)); }
        catch (err) { failures.push(`${file.name}: ${err.message || 'Upload failed. Try again.'}`); }
      }
      if (result.length) onChange([...value, ...result]);
      if (failures.length) setError(failures.join(' '));
    } finally { setProgress(null); onBusyChange?.(false); }
  }
  return <div><div className="image-picker">
    {value.map((im, i) => <div className="thumb" key={im.publicId}><img src={im.url} alt={'Image ' + (i + 1)}/>
      <button type="button" aria-label="Remove image" disabled={busy} onClick={() => onChange(value.filter((_, n) => n !== i))}><X size={14}/></button></div>)}
    {value.length < max && <>
      <label className="upload-tile"><Camera size={21}/>{busy ? `Uploading ${progress.current}/${progress.total}…` : 'Take photo'}
        <input type="file" accept="image/*" capture="environment" disabled={busy} onChange={select}/></label>
      <label className="upload-tile"><ImagePlus size={21}/>{busy ? `Uploading ${progress.current}/${progress.total}…` : 'Choose from gallery'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif" multiple={max > 1} disabled={busy} onChange={select}/></label>
    </>}
  </div><small className="muted">Photos up to 10 MB are resized before upload.</small><ErrorBox>{error}</ErrorBox></div>;
}
export function Notice({ children }) { return <div className="alert success" role="status"><Check size={18}/>{children}</div>; }
export function Total({ value }) { return <strong>{money(value)}</strong>; }
export const filterCategories = (categories = [], query = '') => {
  const normalized = query.trim().toLocaleLowerCase();
  return normalized ? categories.filter(category => category.name.toLocaleLowerCase().includes(normalized)) : categories;
};
export const DebouncedSearchInput = forwardRef(function DebouncedSearchInput({ value, onChange, delay = 300, ...props }, ref) {
  const [draft, setDraft] = useState(value || '');
  const onChangeRef = useRef(onChange), lastEmitted = useRef(value || '');
  onChangeRef.current = onChange;
  useEffect(() => {
    if ((value || '') !== draft) { setDraft(value || ''); lastEmitted.current = value || ''; }
  }, [value]);
  useEffect(() => {
    if (draft === lastEmitted.current) return;
    const timer = setTimeout(() => { lastEmitted.current = draft; onChangeRef.current(draft); }, delay);
    return () => clearTimeout(timer);
  }, [draft, delay]);
  return <input {...props} ref={ref} value={draft} onChange={event => setDraft(event.target.value)}/>;
});
export function CategorySearch({ value, onChange }) {
  const inputRef = useRef(null), [draft, setDraft] = useState(value || ''), lastEmitted = useRef(value || '');
  useEffect(() => { if ((value || '') !== lastEmitted.current) { setDraft(value || ''); lastEmitted.current = value || ''; } }, [value]);
  useEffect(() => {
    if (draft === lastEmitted.current) return;
    const timer = setTimeout(() => { lastEmitted.current = draft; onChange(draft); }, 300);
    return () => clearTimeout(timer);
  }, [draft, onChange]);
  const clear = () => { setDraft(''); if (lastEmitted.current) { lastEmitted.current = ''; onChange(''); } inputRef.current?.focus(); };
  return <div className="search-field category-search"><Search size={18}/>
    <input ref={inputRef} aria-label="Search categories" placeholder="Search categories..." value={draft} onChange={event => setDraft(event.target.value)}/>
    {draft && <button type="button" aria-label="Clear category search" onClick={clear}><X size={18}/></button>}
  </div>;
}
