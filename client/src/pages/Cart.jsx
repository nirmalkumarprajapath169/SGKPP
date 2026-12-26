import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { cartLineKey, useApp } from '../context/AppContext';
import { api, message, money, orderRequestKey, pickupDateLabel, pickupTimeLabel } from '../services/api';
import { useResource } from '../hooks/useResource';
import { Empty, ErrorBox, Loading, ProductImage, Quantity } from '../components/Common';

function useReview() {
  const { cart, updateCart } = useApp();
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  const ids = [...new Set(cart.map(p => p._id))].sort().join(',');
  useEffect(() => {
    let live = true;
    if (!ids) { setBusy(false); return; }
    setBusy(true); setError('');
    Promise.all(ids.split(',').map(id => api.get('/products/' + id).then(r => [id, r.data])
      .catch(e => { if (e.response?.status === 404) return [id, null]; throw e; })))
      .then(pairs => {
        if (!live) return;
        const fresh = new Map(pairs);
        updateCart(old => old.map(p => {
          const product = fresh.get(p._id);
          if (!product) return { ...p, enabled: false };
          if (!p.variantId) return product.variants?.length
            ? { ...p, ...product, enabled: false, requiresVariant: true, quantity: p.quantity }
            : { ...product, quantity: p.quantity };
          const variant = product.variants?.find(option => String(option._id) === String(p.variantId));
          if (!variant) return { ...p, ...product, enabled: false, stock: 0, quantity: p.quantity };
          return { ...product, variantId: String(variant._id), variantName: variant.name, pricePaise: variant.pricePaise,
            stock: variant.stock, images: variant.image ? [variant.image, ...(product.images || []).filter(image => image.publicId !== variant.image.publicId)] : product.images,
            quantity: p.quantity };
        }));
      }).catch(e => { if (live) setError(message(e)); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [ids, revision]);
  const invalid = cart.some(p => !p.enabled || !Number.isInteger(p.quantity) || p.quantity < p.moq || p.quantity > p.stock);
  const total = cart.reduce((sum, p) => sum + p.pricePaise * p.quantity, 0);
  return { cart, updateCart, busy, error, invalid, total, refresh: () => setRevision(n => n + 1) };
}
function Summary({ total, settings, children }) {
  return <aside className="panel summary"><h2>Order summary</h2><div className="summary-row"><span>Subtotal</span><b>{money(total)}</b></div>
    <div className="summary-row"><span>Payment</span><span>At pickup</span></div>
    <div className="summary-total"><span>Total payable</span><strong>{money(total)}</strong></div>
    {settings?.minOrderPaise > 0 && <p className="muted">Minimum order value {money(settings.minOrderPaise)}</p>}
    {settings && !settings.open && <ErrorBox>Ordering is paused. Your cart is saved. Please try again when the shop opens.</ErrorBox>}
    {settings?.open && total < settings.minOrderPaise && <ErrorBox>Order must meet the minimum value.</ErrorBox>}
    {children}</aside>;
}
export function Cart() {
  const { settings, settingsError } = useApp(), review = useReview();
  const { cart, updateCart, busy, error, invalid, total } = review;
  return <><div className="page-heading"><span className="eyebrow">Shopping</span><h1>Your cart</h1><p>Review quantities and current prices before checkout.</p></div>
    <ErrorBox>{error || settingsError}</ErrorBox>
    {!cart.length ? <Empty title="Your cart is empty"><Link to="/catalog">Browse the catalog</Link></Empty> :
      <div className="cart-layout"><div className="panel cart-list">
        {cart.map(p => <div className="cart-item" key={cartLineKey(p)}><ProductImage product={p}/>
          <div className="cart-item-info"><Link to={'/products/' + p._id}><b>{p.name}</b></Link>{p.variantName && <span>Colour: {p.variantName}</span>}<span>{money(p.pricePaise)} / {p.unit}</span>
            <small>Minimum {p.moq} · Stock {p.stock}</small>
            {p.requiresVariant ? <span className="danger-text">Choose a colour again from the product page.</span>
              : (!p.enabled || p.quantity < p.moq || p.quantity > p.stock) && <span className="danger-text">Unavailable or quantity no longer valid.</span>}
            <Quantity value={p.quantity} min={p.moq} max={p.stock} onChange={q => updateCart(old => old.map(i => cartLineKey(i) === cartLineKey(p) ? { ...i, quantity: q } : i))}/>
          </div><div className="cart-item-end"><b>{money(p.pricePaise * p.quantity)}</b>
            <button className="icon-button danger-text" aria-label={'Remove ' + p.name + (p.variantName ? ' ' + p.variantName : '')} onClick={() => updateCart(old => old.filter(i => cartLineKey(i) !== cartLineKey(p)))}><Trash2 size={18}/></button></div>
        </div>)}
        <Link className="subtle-link" to="/catalog"><ArrowLeft size={16}/> Continue shopping</Link>
      </div><Summary total={total} settings={settings}>
        {busy ? <Loading/> : invalid ? <ErrorBox>Remove unavailable items or adjust quantities.</ErrorBox> :
          settings?.open && total >= settings.minOrderPaise && !error ? <Link className="btn primary full" to="/checkout">Proceed to checkout</Link> : null}
      </Summary></div>}</>;
}
export function Checkout() {
  const { user, settings, settingsError, updateCart } = useApp(), { cart, busy, error, invalid, total } = useReview();
  const navigate = useNavigate();
  const [contact, setContact] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [pickupDate, setPickupDate] = useState(''), [pickupStart, setPickupStart] = useState(''), [slotRevision, setSlotRevision] = useState(0);
  const { data: slotData, loading: slotsLoading, error: slotsError } = useResource('/orders/pickup-slots', {}, slotRevision);
  const slots = slotData?.slots || [];
  const dates = [...new Set(slots.map(s => s.date))];
  const selectedSlot = slots.find(s => s.startsAt === pickupStart && s.date === pickupDate);
  useEffect(() => {
    const timer = setInterval(() => setSlotRevision(n => n + 1), 30000);
    return () => clearInterval(timer);
  }, []);
  const [paymentMethod, setPayment] = useState('cash'), [submitError, setSubmitError] = useState(''), [saving, setSaving] = useState(false);
  const [requestKey] = useState(() => { try { return orderRequestKey(); } catch { return null; } });
  async function submit(e) {
    e.preventDefault();
    if (!requestKey || !selectedSlot || !settings?.open || busy || invalid || saving || error || slotsError) return;
    const phone = contact.phone.replace(/[\s()-]/g, '');
    if (!/^\+?[1-9]\d{9,14}$/.test(phone)) {
      setSubmitError('Enter a valid phone number with country code if applicable.'); return;
    }
    setSaving(true); setSubmitError('');
    try {
      const r = await api.post('/orders', { requestKey, expectedTotalPaise: total, contact: { ...contact, name: contact.name.trim(), phone }, paymentMethod, pickupStart,
        items: cart.map(p => ({ product: p._id, ...(p.variantId ? { variantId: p.variantId } : {}), quantity: p.quantity })) });
      updateCart([]); navigate('/orders/' + r.data._id, { state: { placed: true } });
    } catch (err) { setSubmitError(message(err)); setSlotRevision(n => n + 1); } finally { setSaving(false); }
  }
  if (!cart.length) return <Empty title="Your cart is empty"><Link to="/catalog">Browse products</Link></Empty>;
  return <><div className="page-heading"><span className="eyebrow">Pickup order</span><h1>Checkout</h1><p>Payment is collected at the shop.</p></div>
    <div className="cart-layout"><form id="checkout" className="panel form-stack" onSubmit={submit}><h2>Contact details</h2>
      {['name','phone'].map(k => <label key={k}>{k[0].toUpperCase() + k.slice(1)}
        <input required type={k === 'phone' ? 'tel' : 'text'} autoComplete={k === 'phone' ? 'tel' : 'name'} value={contact[k]} onChange={e => setContact({ ...contact, [k]: e.target.value })}/></label>)}
      <h2>In-store pickup</h2>
      <p className="muted">Visit the shop to collect and pay for your order. Times are shown in {slotData?.timezone || 'the shop timezone'}.</p>
      {slotsLoading && !slotData && <Loading/>}<ErrorBox>{slotsError}</ErrorBox>
      {!slotsLoading && !slotsError && !dates.length && <ErrorBox>No future pickup slots are available. Please try again later.</ErrorBox>}
      <label>Pickup date<select required value={pickupDate} onChange={e => { setPickupDate(e.target.value); setPickupStart(''); }}>
        <option value="">Select a date</option>{dates.map(d => <option key={d} value={d}>{pickupDateLabel(d)}</option>)}</select></label>
      <label>Pickup time slot<select required disabled={!pickupDate} value={selectedSlot ? pickupStart : ''} onChange={e => setPickupStart(e.target.value)}>
        <option value="">Select a time slot</option>{slots.filter(s => s.date === pickupDate).map(s =>
          <option key={s.startsAt} value={s.startsAt}>{pickupTimeLabel(s)}</option>)}</select></label>
      <fieldset><legend>Payment at pickup</legend>
        {['cash','upi'].map(v => <label className="radio" key={v}><input type="radio" checked={paymentMethod === v} onChange={() => setPayment(v)}/>{v === 'cash' ? 'Cash at pickup' : 'UPI at pickup'}</label>)}</fieldset>
      <ErrorBox>{submitError || error || settingsError || (!requestKey ? 'Secure checkout is unavailable in this browser. Please use an updated browser.' : '')}</ErrorBox>
      {invalid && <ErrorBox>Cart items changed. Return to your cart to review them.</ErrorBox>}
      <Link to="/cart" className="subtle-link">Return to cart</Link>
    </form><Summary total={total} settings={settings}>
      <div className="summary-row"><span>Pickup schedule</span><b>{selectedSlot ? pickupDateLabel(selectedSlot.date) + ' · ' + pickupTimeLabel(selectedSlot) : 'Select a slot'}</b></div>
      {cart.map(p => <div className="summary-row" key={cartLineKey(p)}><span>{p.name}{p.variantName ? ' · ' + p.variantName : ''} × {p.quantity}</span><b>{money(p.pricePaise * p.quantity)}</b></div>)}
      <button form="checkout" className="btn primary full" disabled={!requestKey || busy || saving || invalid || !!error || !!slotsError || !selectedSlot || !settings?.open || total < settings?.minOrderPaise}>
        {saving ? 'Placing order…' : 'Confirm order'}</button>
    </Summary></div></>;
}
