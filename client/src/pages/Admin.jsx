import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Boxes, ClipboardList, IndianRupee, Package, Plus, Search, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { api, dateTime, message, money, statusName, pickupDateLabel, pickupTimeLabel } from '../services/api';
import { Badge, CategorySearch, DebouncedSearchInput, Empty, ErrorBox, filterCategories, ImagePicker, Loading, Notice, StatusBadge } from '../components/Common';

function Heading({ title, description, children }) {
  return <div className="admin-heading"><div><span className="eyebrow">Shop workspace</span><h1>{title}</h1><p>{description}</p></div>{children}</div>;
}
function Pager({ page, pages, setPage }) {
  return pages > 1 && <div className="pagination"><button className="btn secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
    <span>Page {page} of {pages}</span><button className="btn secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>;
}
function SearchBox({ value, onChange, placeholder }) {
  return <div className="search-field"><Search size={18}/><DebouncedSearchInput aria-label={placeholder} placeholder={placeholder} value={value} onChange={onChange}/></div>;
}
export function Dashboard() {
  const { data: d, loading, error } = useResource('/admin/analytics');
  const pickups = useResource('/orders', { upcoming: 'true' });
  if (loading) return <Loading/>;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  const stats = [['Today’s orders', d.todayOrders, ClipboardList], ['Pending orders', d.pending, AlertTriangle],
    ['Completed orders', d.completed, Boxes], ['Paid revenue', money(d.revenuePaise), IndianRupee],
    ['Customers', d.customers, Users], ['Products', d.products, Package]];
  return <><Heading title="Overview" description="Live shop activity and inventory at a glance."/>
    <section className="panel mb"><div className="section-heading"><h2>Upcoming pickups</h2>
      <Link className="subtle-link" to="/admin/orders?upcoming=true">View all →</Link></div>
      <ErrorBox>{pickups.error}</ErrorBox>{pickups.loading ? <Loading/> : !pickups.data?.items?.length
        ? <p className="muted">No upcoming pickups.</p> : pickups.data.items.slice(0, 5).map(o =>
          <div className="summary-row" key={o._id}><Link to={'/admin/orders/' + o._id}>{o.token}</Link>
            <span>{pickupDateLabel(o.pickup?.date)} · {pickupTimeLabel(o.pickup)}</span><StatusBadge status={o.status}/></div>)}</section>
    <div className="stats-grid">{stats.map(([label, value, Icon]) => <div className="stat-card" key={label}>
      <div className="stat-icon"><Icon size={20}/></div><span>{label}</span><strong>{value}</strong></div>)}</div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="section-heading"><div><span className="eyebrow">Last 30 days</span><h2>Sales revenue</h2></div></div>
      <ResponsiveContainer width="100%" height={260}><AreaChart data={d.series} margin={{ left: 5, right: 15, top: 15 }}>
        <defs><linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-revenue-glow)" stopOpacity=".32"/><stop offset="100%" stopColor="var(--chart-revenue-glow)" stopOpacity=".02"/></linearGradient></defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dce4de"/><XAxis dataKey="date" tickFormatter={v => v.slice(5)} tick={{ fontSize: 11 }} minTickGap={25}/>
        <YAxis tickFormatter={v => '₹' + Math.round(v / 100)} width={65} tick={{ fontSize: 11 }}/>
        <Tooltip formatter={v => money(v)}/><Area type="monotone" dataKey="revenuePaise" name="Revenue" stroke="var(--chart-revenue)" fill="url(#revenue)"/></AreaChart></ResponsiveContainer>
      <h3>Daily orders</h3><ResponsiveContainer width="100%" height={160}><AreaChart data={d.series}><CartesianGrid vertical={false} stroke="#dce4de"/>
        <XAxis dataKey="date" tickFormatter={v => v.slice(5)} minTickGap={25}/><YAxis allowDecimals={false} width={35}/><Tooltip/>
        <Area dataKey="orders" stroke="var(--chart-orders)" fill="var(--chart-orders-fill)"/></AreaChart></ResponsiveContainer>
    </section><section className="panel"><h2>Order distribution</h2>{['pending','accepted','preparing','ready','completed','cancelled'].map(s =>
      <div className="summary-row" key={s}><StatusBadge status={s}/><b>{d.distribution.find(x => x._id === s)?.count || 0}</b></div>)}
      <Link className="subtle-link" to="/admin/orders">Manage orders →</Link></section></div>
    <section className="panel mt"><h2>Inventory alerts</h2>
      {!d.low.length && !d.out.length ? <p className="muted">No low-stock or out-of-stock products.</p> :
        [...d.out.map(p => [p, 'Out of stock']), ...d.low.map(p => [p, 'Low stock'])].map(([p, s]) =>
          <div className="summary-row" key={p._id + ':' + (p.variantId || '')}><Link to={'/admin/products/' + p._id + '/edit'}>{p.name}</Link><Badge tone={s === 'Low stock' ? 'amber' : 'red'}>{s} · {p.stock}</Badge></div>)}
      {d.pending > 0 && <p><Link className="subtle-link" to="/admin/orders?status=pending">{d.pending} pending orders need attention →</Link></p>}
    </section></>;
}
export function CategoriesAdmin() {
  const [revision, setRevision] = useState(0), { data, loading, error } = useResource('/categories', {}, revision);
  const blank = { name: '', description: '', image: null };
  const [form, setForm] = useState(blank), [editing, setEditing] = useState(''), [feedback, setFeedback] = useState(''), [err, setErr] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState(null), [deleteUsage, setDeleteUsage] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(''), [deleting, setDeleting] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const matchingCategories = filterCategories(data || [], categorySearch);
  async function save(e) {
    e.preventDefault(); if (uploading) return; setErr(''); setFeedback('');
    try { if (editing) await api.put('/categories/' + editing, form); else await api.post('/categories', form);
      setForm(blank); setEditing(''); setRevision(n => n + 1); setFeedback('Category saved.'); }
    catch (e) { setErr(message(e)); }
  }
  async function remove(category) {
    setErr(''); setFeedback('');
    try {
      const { data: usage } = await api.get('/categories/' + category._id + '/usage');
      if (usage.productCount) {
        setDeleteCandidate(category); setDeleteUsage(usage); setDeleteTarget(''); return;
      }
      if (!window.confirm(`Delete the empty category “${category.name}”?`)) return;
      await api.delete('/categories/' + category._id);
      finishDelete(category._id, 0);
    } catch (e) { setErr(message(e)); }
  }
  function finishDelete(id, moved) {
    setRevision(n => n + 1); setFeedback(moved ? `${moved} products moved and category deleted.` : 'Category deleted.');
    if (editing === id) { setEditing(''); setForm(blank); }
    setDeleteCandidate(null); setDeleteUsage(null); setDeleteTarget('');
  }
  async function moveAndDelete() {
    if (!deleteCandidate || !deleteTarget || deleting) return;
    const moved = deleteUsage.productCount;
    if (!window.confirm(`Move all ${moved} products, including hidden products, to the selected category and delete “${deleteCandidate.name}”?`)) return;
    setDeleting(true); setErr('');
    try {
      await api.delete('/categories/' + deleteCandidate._id, { data: { moveToCategory: deleteTarget } });
      finishDelete(deleteCandidate._id, moved);
    } catch (e) { setErr(message(e)); } finally { setDeleting(false); }
  }
  return <><Heading title="Categories" description="Organize the catalog and manage category images."/>
    <ErrorBox>{err || error}</ErrorBox>{feedback && <Notice>{feedback}</Notice>}
    <div className="two-col"><form className="panel form-stack" onSubmit={save}><h2>{editing ? 'Edit category' : 'New category'}</h2>
      <label>Name<input required maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label>
      <label>Description<textarea maxLength={500} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}/></label>
      <label>Category image</label><ImagePicker value={form.image ? [form.image] : []} onBusyChange={setUploading} onChange={v => setForm(f => ({ ...f, image: v[0] || null }))}/>
      <div className="actions"><button className="btn primary" disabled={uploading}>Save category</button>{editing && <button type="button" className="btn secondary" disabled={uploading} onClick={() => { setEditing(''); setForm(blank); }}>Cancel</button>}</div>
    </form><section className="panel"><h2>All categories</h2><CategorySearch value={categorySearch} onChange={setCategorySearch}/>{loading ? <Loading/> : !data?.length ? categorySearch.trim() ? <Empty title="No categories found">Try a different category name.</Empty> : <Empty title="No categories yet"/> : !matchingCategories.length ? <Empty title="No categories found">Try a different category name.</Empty> :
      matchingCategories.map(c => <div className="summary-row" key={c._id}><b>{c.name}</b><div className="actions">
        <button className="text-button" disabled={uploading} onClick={() => { setEditing(c._id); setForm({ name: c.name, description: c.description || '', image: c.image || null }); }}>Edit</button>
        <button className="text-button danger-text" disabled={deleting} onClick={() => remove(c)}>Delete</button></div></div>)}</section></div>
    {deleteCandidate && deleteUsage && <div className="category-delete-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !deleting) setDeleteCandidate(null); }}>
      <section className="category-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="category-delete-title">
        <h2 id="category-delete-title">Move products and delete category</h2>
        <p><strong>{deleteUsage.productCount}</strong> products use “{deleteCandidate.name}”: {deleteUsage.activeCount} active and {deleteUsage.archivedCount} hidden or previously deleted. All will be moved; product records and existing orders will be kept.</p>
        <label>Move products to<select required value={deleteTarget} onChange={event => setDeleteTarget(event.target.value)}>
          <option value="">Choose a destination category</option>{data?.filter(c => c._id !== deleteCandidate._id).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select></label>
        {!data?.some(c => c._id !== deleteCandidate._id) && <p className="danger-text">Create another category first, then move these products.</p>}
        <div className="actions"><button className="btn danger" disabled={!deleteTarget || deleting} onClick={moveAndDelete}>{deleting ? 'Moving…' : 'Move products and delete'}</button>
          <button className="btn secondary" disabled={deleting} onClick={() => setDeleteCandidate(null)}>Cancel</button></div>
      </section>
    </div>}</>;
}
function ProductRow({ p, onChange }) {
  const [price, setPrice] = useState(p.pricePaise / 100), [stock, setStock] = useState(p.stock), [enabled, setEnabled] = useState(p.enabled);
  const [dirty, setDirty] = useState(false), [version, setVersion] = useState(p.updatedAt);
  useEffect(() => {
    if (!dirty) {
      setPrice(p.pricePaise / 100); setStock(p.stock); setEnabled(p.enabled); setVersion(p.updatedAt);
    }
  }, [p.pricePaise, p.stock, p.enabled, p.updatedAt, dirty]);
  const { notify } = useApp(); const [error, setError] = useState('');
  async function save() {
    try { await api.patch('/products/' + p._id, { pricePaise: Math.round(Number(price) * 100), stock: Number(stock), enabled },
      { headers: { 'If-Match': version } }); setDirty(false); notify('Product updated'); onChange(); }
    catch (e) { setError(message(e)); }
  }
  async function remove() {
    if (!window.confirm('Remove this product from the catalog? Order history will be preserved.')) return;
    try { await api.delete('/products/' + p._id); notify('Product removed'); onChange(); }
    catch (e) { setError(message(e)); }
  }
  return <tr><td data-label="Product"><strong>{p.name}</strong><small>{p.category?.name || 'Category'}</small><ErrorBox>{error}</ErrorBox></td>
    <td data-label="Price (₹)">{p.variants?.length ? <div className="variant-table-list">{p.variants.map(variant => <small key={variant._id}>{variant.name}: {money(variant.pricePaise)}</small>)}</div> : <input aria-label={'Price for ' + p.name} className="table-input" type="number" min=".01" step=".01" value={price} onChange={e => { setDirty(true); setPrice(e.target.value); }}/>}</td>
    <td data-label="Stock">{p.variants?.length ? <div className="variant-table-list">{p.variants.map(variant => <small key={variant._id}>{variant.name}: {variant.stock} {p.unit}</small>)}</div> : <input aria-label={'Stock for ' + p.name} className="table-input" type="number" min="0" step="1" value={stock} onChange={e => { setDirty(true); setStock(e.target.value); }}/>}</td>
    <td data-label="Availability"><label className="radio"><input type="checkbox" checked={enabled} onChange={e => { setDirty(true); setEnabled(e.target.checked); }}/> Enabled</label>
      {p.stock === 0 && <Badge tone="red">Out of stock</Badge>}</td>
    <td data-label="Actions"><div className="actions">{!p.variants?.length && <button className="text-button" onClick={save}>Save</button>}
      {dirty && <button className="text-button" onClick={() => { setDirty(false); setError(''); }}>Reset</button>}
      <Link className="text-button" to={'/admin/products/' + p._id + '/edit'}>Edit</Link><button className="text-button danger-text" onClick={remove}>Remove</button></div></td></tr>;
}
export function ProductsAdmin() {
  const [search, setSearch] = useState(''), [category, setCategory] = useState(''), [availability, setAvailability] = useState('all'), [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const cats = useResource('/categories');
  const { data, loading, error } = useResource('/products', { manage: 'true', search, category: category || undefined, availability, sort, page }, revision);
  return <><Heading title="Products" description="Manage pricing, availability, and inventory."><Link className="btn primary" to="/admin/products/new"><Plus size={18}/> Add product</Link></Heading>
    <div className="filter-bar"><SearchBox value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search products"/>
      <select value={category} aria-label="Category" onChange={e => { setCategory(e.target.value); setPage(1); }}><option value="">All categories</option>{cats.data?.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
      <select value={availability} aria-label="Availability" onChange={e => { setAvailability(e.target.value); setPage(1); }}>
        {['all','available','out','low','disabled'].map(v => <option key={v} value={v}>{({ all: 'All stock', available: 'Available', out: 'Out of stock', low: 'Low stock', disabled: 'Disabled' })[v]}</option>)}</select>
      <select value={sort} aria-label="Sort" onChange={e => setSort(e.target.value)}>{['newest','name','price-asc','price-desc'].map(v => <option key={v} value={v}>{v}</option>)}</select>
    </div><ErrorBox>{error || cats.error}</ErrorBox>
    {loading ? <Loading/> : !data?.items.length ? <Empty title="No products found"/> :
      <><div className="table-wrap"><table><thead><tr><th>Product</th><th>Price (₹)</th><th>Stock</th><th>Availability</th><th>Actions</th></tr></thead>
        <tbody>{data.items.map(p => <ProductRow key={p._id} p={p} onChange={() => setRevision(n => n + 1)}/>)}</tbody></table></div>
        <Pager page={page} pages={data.pages} setPage={setPage}/></>}
  </>;
}
export function ProductForm() {
  const { id } = useParams(), navigate = useNavigate(), { notify } = useApp();
  const cats = useResource('/categories'), existing = useResource(id ? '/manage/products/' + id : null);
  const blank = { name: '', description: '', category: '', price: '', moq: 1, stock: 0, unit: 'piece', enabled: true, featured: false, images: [], variants: [] };
  const [draft, setDraft] = useState(blank), [loadedId, setLoadedId] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  if (id && existing.data?._id === id && loadedId !== id) {
    setLoadedId(id); setDraft({ ...existing.data, category: String(existing.data.category), price: existing.data.pricePaise / 100,
      variants: (existing.data.variants || []).map(variant => ({ ...variant, price: variant.pricePaise / 100 })) });
  }
  const field = (k, value) => setDraft(d => ({ ...d, [k]: value }));
  async function save(e, next = false) {
    e.preventDefault(); if (uploading) return; setBusy(true); setError('');
    const { name, description, category, price, moq, stock, unit, enabled, featured, images } = draft;
    const variants = (draft.variants || []).map(variant => ({ ...(variant._id ? { _id: variant._id } : {}), name: variant.name,
      pricePaise: Math.round(Number(variant.price) * 100), stock: Number(variant.stock), image: variant.image || null }));
    const payload = { name, description, category, pricePaise: variants.length ? Math.min(...variants.map(variant => variant.pricePaise)) : Math.round(Number(price) * 100),
      moq: Number(moq), stock: variants.length ? variants.reduce((sum, variant) => sum + variant.stock, 0) : Number(stock),
      unit, enabled, featured, images: images.map(({ url, publicId }) => ({ url, publicId })), variants };
    try {
      if (id) await api.put('/products/' + id, payload, { headers: { 'If-Match': existing.data.updatedAt } }); else await api.post('/products', payload);
      notify('Product saved');
      if (next && !id) setDraft({ ...blank, category }); else navigate('/admin/products');
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  function updateVariant(index, values) {
    setDraft(current => ({ ...current, variants: current.variants.map((variant, i) => i === index ? { ...variant, ...values } : variant) }));
  }
  function removeVariant(index) {
    setDraft(current => {
      const removed = current.variants[index];
      const variants = current.variants.filter((_, i) => i !== index);
      return { ...current, variants, ...(variants.length ? {} : { price: removed.price, stock: Number(removed.stock) }) };
    });
  }
  function addVariant() {
    setDraft(current => ({ ...current, variants: [...current.variants, {
      name: '', price: current.variants.at(-1)?.price || current.price || '', stock: current.variants.length ? 0 : Number(current.stock || 0), image: null
    }] }));
  }
  if (id && existing.loading) return <Loading/>;
  if (id && existing.error) return <ErrorBox>{existing.error}</ErrorBox>;
  return <><Heading title={id ? 'Edit product' : 'Add product'} description="Enter product details and up to five images."/>
    <ErrorBox>{error || cats.error}</ErrorBox>
    <form className="panel form-stack" onSubmit={save}>
      <div className="form-grid"><label>Product name<input required maxLength={150} value={draft.name} onChange={e => field('name', e.target.value)}/></label>
        <label>Category<select required value={draft.category} onChange={e => field('category', e.target.value)}><option value="">Select category</option>
          {cats.data?.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label></div>
      <label>Description<textarea required maxLength={3000} value={draft.description} onChange={e => field('description', e.target.value)}/></label>
      <div className="form-grid">{[...(!draft.variants.length ? [['price','Price (₹)', '.01']] : []), ['moq','Minimum order quantity','1'], ...(!draft.variants.length ? [['stock','Stock quantity','1']] : [])].map(([k,l,step]) =>
        <label key={k}>{l}<input required type="number" min={k === 'stock' ? 0 : step} step={step} value={draft[k]} onChange={e => field(k, e.target.value)}/></label>)}
        <label>Unit<input required value={draft.unit} maxLength={30} onChange={e => field('unit', e.target.value)}/></label></div>
      <section className="variant-editor"><div className="section-heading"><div><h2>Colour options</h2><p className="muted">Set a separate price, stock and optional photo for each colour.</p></div>
        <button type="button" className="btn secondary" onClick={addVariant}>Add colour</button></div>
        {!!draft.variants.length && <div className="variant-editor-list">{draft.variants.map((variant, index) => <div className="variant-editor-card" key={variant._id || 'new-' + index}>
          <div className="section-heading"><h3>Colour {index + 1}</h3><button type="button" className="text-button danger-text" onClick={() => removeVariant(index)}>Remove colour</button></div>
          <div className="form-grid"><label>Colour name<input required maxLength={50} value={variant.name} onChange={event => updateVariant(index, { name: event.target.value })}/></label>
            <label>Price (₹)<input required type="number" min=".01" step=".01" value={variant.price} onChange={event => updateVariant(index, { price: event.target.value })}/></label>
            <label>Stock<input required type="number" min="0" step="1" value={variant.stock} onChange={event => updateVariant(index, { stock: event.target.value })}/></label></div>
          <label>Colour photo (optional)</label><ImagePicker max={1} value={variant.image ? [variant.image] : []} onBusyChange={setUploading}
            onChange={photos => updateVariant(index, { image: photos[0] || null })}/>
        </div>)}</div>}
      </section>
      <div className="actions"><label className="radio"><input type="checkbox" checked={draft.enabled} onChange={e => field('enabled', e.target.checked)}/> Enabled</label>
        <label className="radio"><input type="checkbox" checked={draft.featured} onChange={e => field('featured', e.target.checked)}/> Featured on homepage</label></div>
      <label>Product images</label><ImagePicker max={5} value={draft.images} onBusyChange={setUploading} onChange={v => field('images', v)}/>
      <div className="actions"><button className="btn primary" disabled={busy || uploading}>Save product</button>
        {!id && <button className="btn secondary" type="button" disabled={busy || uploading} onClick={e => { if (e.currentTarget.form.reportValidity()) save(e, true); }}>Save &amp; add next</button>}
        <Link className="btn secondary" to="/admin/products">Cancel</Link></div>
    </form></>;
}
export function OrdersAdmin() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(''), [status, setStatus] = useState(params.get('status') || ''), [date, setDate] = useState(''), [page, setPage] = useState(1);
  const [pickupDate, setPickupDate] = useState(''), [upcoming, setUpcoming] = useState(params.get('upcoming') === 'true');
  const { data, loading, error } = useResource('/orders', { search, status: status || undefined, date: date || undefined,
    pickupDate: pickupDate || undefined, upcoming: upcoming ? 'true' : undefined, page });
  const groups = new Map();
  for (const order of data?.items || []) {
    const key = order.pickup?.startsAt || 'legacy';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(order);
  }
  return <><Heading title="Orders" description="Review pickup orders and update their progress."/>
    <div className="filter-bar"><SearchBox value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search token or customer"/>
      <select aria-label="Order status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>
        {['pending','accepted','preparing','ready','completed','cancelled'].map(s => <option key={s} value={s}>{statusName(s)}</option>)}</select>
      <label className="date-filter">Order date<input type="date" value={date} onChange={e => { setDate(e.target.value); setPage(1); }}/></label>
      <label className="date-filter">Pickup date<input type="date" value={pickupDate} onChange={e => { setPickupDate(e.target.value); setPage(1); }}/></label>
      <label className="radio"><input type="checkbox" checked={upcoming} onChange={e => { setUpcoming(e.target.checked); setPage(1); }}/> Upcoming only</label></div>
    <ErrorBox>{error}</ErrorBox>{loading ? <Loading/> : !data?.items.length ? <Empty title="No orders found"/> :
      <><div className="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Pickup</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
        <tbody>{Array.from(groups, ([key, orders]) => <Fragment key={key}>
          <tr className="table-group"><th colSpan="6">{pickupDateLabel(orders[0].pickup?.date)} · {pickupTimeLabel(orders[0].pickup) || 'Legacy orders'}</th></tr>
          {orders.map(o => <tr key={o._id}><td data-label="Order"><Link to={'/admin/orders/' + o._id}>{o.token}</Link><small>{o.items.length} products</small></td>
          <td data-label="Customer">{o.contact.name}<small>{o.contact.phone}</small></td><td data-label="Pickup">{pickupDateLabel(o.pickup?.date)}<small>{pickupTimeLabel(o.pickup)}</small></td><td data-label="Total">{money(o.totalPaise)}</td>
          <td data-label="Payment">{o.paymentMethod.toUpperCase()} · {o.paid ? 'Paid' : 'Unpaid'}</td><td data-label="Status"><StatusBadge status={o.status}/></td></tr>)}
        </Fragment>)}</tbody></table></div>
        <Pager page={page} pages={data.pages} setPage={setPage}/></>}
  </>;
}
export function CustomersAdmin() {
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [revision, setRevision] = useState(0), [err, setErr] = useState('');
  const { data, loading, error } = useResource('/admin/customers', { search, page }, revision);
  async function toggle(u) {
    if (!window.confirm((u.active ? 'Deactivate ' : 'Activate ') + u.name + '?')) return;
    try { await api.patch('/admin/customers/' + u.id, { active: !u.active }); setRevision(n => n + 1); setErr(''); }
    catch (e) { setErr(message(e)); }
  }
  return <><Heading title="Customers" description="View customer accounts and purchase history."/>
    <div className="filter-bar"><SearchBox value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search name, email or phone"/></div>
    <ErrorBox>{err || error}</ErrorBox>{loading ? <Loading/> : !data?.items.length ? <Empty title="No customers found"/> :
      <><div className="table-wrap"><table><thead><tr><th>Customer</th><th>Contact</th><th>Orders</th><th>Paid total</th><th>Account</th><th>Action</th></tr></thead>
        <tbody>{data.items.map(u => <tr key={u.id}><td data-label="Customer"><Link to={'/admin/customers/' + u.id}>{u.name}</Link></td><td data-label="Contact">{u.email || '—'}<small>{u.phone || '—'}</small></td>
          <td data-label="Orders">{u.orderCount}</td><td data-label="Paid total">{money(u.spentPaise)}</td><td data-label="Account"><Badge tone={u.active ? 'green' : 'red'}>{u.active ? 'Active' : 'Inactive'}</Badge></td>
          <td data-label="Action"><button className="text-button" onClick={() => toggle(u)}>{u.active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div>
        <Pager page={page} pages={data.pages} setPage={setPage}/></>}
  </>;
}
export function CustomerAdminDetail() {
  const { id } = useParams(), [page, setPage] = useState(1);
  const { data: u, loading, error } = useResource('/admin/customers/' + id, { page });
  const [temporaryPassword, setTemporaryPassword] = useState(''), [resetMessage, setResetMessage] = useState(''), [resetError, setResetError] = useState(''), [resetBusy, setResetBusy] = useState(false);
  if (loading) return <Loading/>;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!u) return null;
  async function resetPassword(e) {
    e.preventDefault(); setResetBusy(true); setResetError(''); setResetMessage('');
    try {
      await api.post('/admin/customers/' + id + '/password-reset', { temporaryPassword });
      setTemporaryPassword(''); setResetMessage('Temporary password set. Give it to the customer in person; they must change it at next login.');
    } catch (err) { setResetError(message(err)); } finally { setResetBusy(false); }
  }
  return <><Heading title={u.name} description={[u.email,u.phone].filter(Boolean).join(' · ')}/>
    <form className="panel form-stack mb" onSubmit={resetPassword}><h2>Set a temporary password</h2>
      <p className="muted">There is no email or SMS reset. Give this password to the customer in person. They will have to change it before using the account.</p>
      <ErrorBox>{resetError}</ErrorBox>{resetMessage && <Notice>{resetMessage}</Notice>}
      <label>Temporary password<input required type="password" minLength={10} maxLength={72} autoComplete="new-password" value={temporaryPassword} onChange={e => setTemporaryPassword(e.target.value)}/></label>
      <button className="btn primary" disabled={resetBusy}>{resetBusy ? 'Please wait…' : 'Set temporary password'}</button>
    </form>
    <section className="panel"><h2>Order history · {u.orderCount}</h2>{!u.orders.length ? <Empty title="No orders"/> : u.orders.map(o =>
      <div key={o._id} className="summary-row"><span><Link to={'/admin/orders/' + o._id}>{o.token}</Link>{o.items?.some(item => item.variantName) && <small>{o.items.filter(item => item.variantName).map(item => item.name + ': ' + item.variantName).join(' · ')}</small>}</span><StatusBadge status={o.status}/><b>{money(o.totalPaise)}</b></div>)}
      <Pager page={page} pages={u.pages} setPage={setPage}/></section></>;
}
export function SettingsAdmin() {
  const { data, loading, error } = useResource('/settings');
  if (loading) return <Loading/>;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  return data && <SettingsForm initial={data}/>;
}
function SettingsForm({ initial }) {
  const { refreshSettings, notify } = useApp();
  const [form, setForm] = useState({ shopName: initial.shopName, phone: initial.phone || '', email: initial.email || '',
    address: initial.address || '', minOrder: initial.minOrderPaise / 100, open: initial.open, logo: initial.logo || null, banner: initial.banner || null,
    pickupSchedule: initial.pickupSchedule || { days: [1,2,3,4,5,6,7], opensAt: '09:00', closesAt: '18:00', durationMinutes: 30, maxOrders: 10 } });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState({});
  const uploading = Object.values(uploads).some(Boolean);
  const field = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const scheduleField = (k, v) => field('pickupSchedule', { ...form.pickupSchedule, [k]: v });
  async function save(e) {
    e.preventDefault(); if (uploading) return; setBusy(true); setError('');
    const { minOrder, pickupSchedule, ...rest } = form;
    const clean = im => im ? { url: im.url, publicId: im.publicId } : null;
    try { const { days, opensAt, closesAt, durationMinutes, maxOrders } = pickupSchedule;
      await api.put('/admin/settings', { ...rest, minOrderPaise: Math.round(Number(minOrder) * 100), logo: clean(form.logo), banner: clean(form.banner),
        pickupSchedule: { days, opensAt, closesAt, durationMinutes: Number(durationMinutes), maxOrders: Number(maxOrders) } });
      await refreshSettings(); notify('Shop settings saved'); }
    catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return <><Heading title="Shop settings" description="Configure your storefront and checkout rules."/><ErrorBox>{error}</ErrorBox>
    <form className="panel form-stack" onSubmit={save}><div className="form-grid">
      {[['shopName','Shop name'],['phone','Contact phone'],['email','Email'],['address','Shop address']].map(([k,l]) =>
        <label key={k}>{l}<input required={k === 'shopName'} type={k === 'email' ? 'email' : 'text'} value={form[k]} onChange={e => field(k, e.target.value)}/></label>)}
      <label>Minimum order value (₹)<input required type="number" min="0" step=".01" value={form.minOrder} onChange={e => field('minOrder', e.target.value)}/></label></div>
      <label className="radio"><input type="checkbox" checked={form.open} onChange={e => field('open', e.target.checked)}/> Shop open for orders</label>
      <h2>Pickup scheduling</h2><p className="muted">Operating hours use {initial.timezone || 'the shop timezone'}. Hours and duration are locked while future pickups are reserved.</p>
      <fieldset><legend>Operating days</legend>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((day, i) =>
        <label className="radio" key={day}><input type="checkbox" checked={form.pickupSchedule.days.includes(i + 1)}
          onChange={e => scheduleField('days', e.target.checked ? [...form.pickupSchedule.days, i + 1] : form.pickupSchedule.days.filter(d => d !== i + 1))}/>{day}</label>)}</fieldset>
      <div className="form-grid">
        {[['opensAt','Opening time'],['closesAt','Closing time']].map(([k, label]) => <label key={k}>{label}
          <input required type="time" value={form.pickupSchedule[k]} onChange={e => scheduleField(k, e.target.value)}/></label>)}
        <label>Slot duration (minutes)<input required type="number" min="5" max="240" step="1" value={form.pickupSchedule.durationMinutes}
          onChange={e => scheduleField('durationMinutes', e.target.value)}/></label>
        <label>Maximum orders per slot<input required type="number" min="1" max="1000" step="1" value={form.pickupSchedule.maxOrders}
          onChange={e => scheduleField('maxOrders', e.target.value)}/></label>
      </div>
      {['logo','banner'].map(k => <div key={k}><label>{k === 'logo' ? 'Shop logo' : 'Shop banner'}</label>
        <ImagePicker value={form[k] ? [form[k]] : []} onBusyChange={v => setUploads(old => ({ ...old, [k]: v }))} onChange={v => field(k, v[0] || null)}/></div>)}
      <button className="btn primary" disabled={busy || uploading}>Save settings</button>
    </form></>;
}
