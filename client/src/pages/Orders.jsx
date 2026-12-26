import { useState } from 'react';
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom';
import { Bell, Check, ChevronRight, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { api, dateTime, message, money, statusName, pickupDateLabel, pickupTimeLabel } from '../services/api';
import { Empty, ErrorBox, Loading, Notice, StatusBadge } from '../components/Common';

export function Orders() {
  const [page, setPage] = useState(1);
  const { data, loading, error } = useResource('/orders', { page });
  return <><div className="page-heading"><span className="eyebrow">Your account</span><h1>My orders</h1><p>Track pickup orders and review previous purchases.</p></div>
    {loading ? <Loading/> : error ? <ErrorBox>{error}</ErrorBox> : !data?.items?.length ? <Empty title="No orders yet"><Link to="/catalog">Explore the catalog</Link></Empty> :
      <><div className="order-list">{data.items.map(o => <Link className="panel order-row" to={'/orders/' + o._id} key={o._id}>
        <div><strong>{o.token}</strong><small>{pickupDateLabel(o.pickup?.date)} · {pickupTimeLabel(o.pickup) || 'Legacy order'} · {o.items.length} products</small>
          {o.items.some(item => item.variantName) && <small>{o.items.filter(item => item.variantName).map(item => item.name + ': ' + item.variantName).join(' · ')}</small>}</div>
        <StatusBadge status={o.status}/><b>{money(o.totalPaise)}</b><ChevronRight size={18}/></Link>)}</div>
        <div className="pagination"><button className="btn secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {data.pages}</span><button className="btn secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button></div></>}
  </>;
}
export function OrderDetail({ admin = false }) {
  const { id } = useParams(), location = useLocation(), navigate = useNavigate();
  const { add, notify } = useApp();
  const [revision, setRevision] = useState(0), [actionError, setActionError] = useState(''), [busy, setBusy] = useState(false);
  const { data: order, loading, error } = useResource('/orders/' + id, {}, revision);
  async function cancel() {
    if (!window.confirm('Cancel this order and restore its reserved stock?')) return;
    setBusy(true); setActionError('');
    try { await api.post('/orders/' + id + '/cancel'); setRevision(n => n + 1); notify('Order cancelled'); }
    catch (e) { setActionError(message(e)); } finally { setBusy(false); }
  }
  async function reorder() {
    setBusy(true); setActionError('');
    try {
      const results = await Promise.all(order.items.map(async item => {
        try {
          const product = (await api.get('/products/' + item.product)).data;
          const variant = item.variantId ? product.variants?.find(option => String(option._id) === String(item.variantId)) : null;
          return { item, product: item.variantId && !variant ? null : product, variant };
        }
        catch { return { item, product: null }; }
      }));
      let added = 0;
      for (const { item, product, variant } of results) if (product && add(product, item.quantity, variant)) added++;
      if (added === results.length) navigate('/cart');
      else setActionError(added + ' of ' + results.length + ' products added. Review availability and quantities in your cart.');
    } finally { setBusy(false); }
  }
  async function changeStatus(status) {
    if (status === 'completed' && !window.confirm('Confirm the customer collected the order and paid at the shop?')) return;
    setBusy(true); setActionError('');
    try { await api.patch('/orders/' + id + '/status', { status }); setRevision(n => n + 1); notify('Order updated'); }
    catch (e) { setActionError(message(e)); } finally { setBusy(false); }
  }
  if (loading) return <Loading/>;
  if (error || !order) return <ErrorBox>{error || 'Order not found.'}</ErrorBox>;
  const stages = ['pending','accepted','preparing','ready','completed'];
  return <><div className="page-heading"><span className="eyebrow">Order details</span><h1>{order.token}</h1>
    <p>{dateTime(order.createdAt)} · <StatusBadge status={order.status}/></p></div>
    {location.state?.placed && <Notice>Your order was placed. Keep this token for pickup.</Notice>}
    <section className="panel pickup-highlight"><span className="eyebrow">In-store pickup</span>
      <strong>{pickupDateLabel(order.pickup?.date)} {order.pickup?.startsAt && ' · ' + pickupTimeLabel(order.pickup)}</strong>
      {order.pickup?.timezone && <small>{order.pickup.timezone}</small>}
      {!order.pickup?.startsAt && <small>Legacy order without a pickup slot</small>}</section>
    <ErrorBox>{actionError}</ErrorBox>
    <div className="two-col"><section className="panel"><h2>Order items</h2>
      {order.items.map(i => <div className="summary-row" key={i.product + ':' + (i.variantId || '')}><span>{i.name}{i.variantName ? ' · ' + i.variantName : ''} × {i.quantity} {i.unit}</span><b>{money(i.subtotalPaise)}</b></div>)}
      <div className="summary-total"><span>Total payable</span><strong>{money(order.totalPaise)}</strong></div>
      <p className="muted">{order.paymentMethod === 'cash' ? 'Cash' : 'UPI'} at pickup · {order.paid ? 'Paid' : 'Unpaid'}</p>
      <h3>Pickup contact</h3><p>{order.contact.name} · {order.contact.phone}</p>
      <div className="actions">{['pending','accepted'].includes(order.status) && <button className="btn danger" disabled={busy} onClick={cancel}>Cancel order</button>}
        {!admin && order.status === 'completed' && <button className="btn primary" disabled={busy} onClick={reorder}><RotateCcw size={17}/> Reorder</button>}</div>
      {admin && ({ pending: 'accepted', accepted: 'preparing', preparing: 'ready', ready: 'completed' }[order.status]) &&
        <button className="btn primary mt" disabled={busy} onClick={() => changeStatus({ pending: 'accepted', accepted: 'preparing', preparing: 'ready', ready: 'completed' }[order.status])}>
          {order.status === 'ready' ? 'Confirm collected & paid' : 'Mark ' + statusName({ pending: 'accepted', accepted: 'preparing', preparing: 'ready', ready: 'completed' }[order.status])}</button>}
    </section><section className="panel"><h2>Order timeline</h2><div className="timeline">
      {(order.status === 'cancelled' ? order.history.map(h => h.status) : stages).map(s => {
        const event = order.history.find(h => h.status === s);
        return <div key={s} className={'timeline-item ' + (event ? 'done' : '')}><i>{event && <Check size={13}/>}</i>
          <div><b>{statusName(s)}</b><small>{event ? dateTime(event.at) : 'Awaiting update'}</small></div></div>;
      })}</div></section></div></>;
}
export function Notifications() {
  const { user } = useApp();
  const [revision, setRevision] = useState(0), [actionError, setActionError] = useState('');
  const { data, loading, error } = useResource('/notifications', {}, revision);
  async function read(id) {
    try { await api.patch('/notifications/' + (id ? id + '/read' : 'read-all')); setRevision(n => n + 1); window.dispatchEvent(new CustomEvent('sgkpp-update', { detail: 'notifications' })); }
    catch (e) { setActionError(message(e)); }
  }
  async function remove(id) {
    try { await api.delete(id ? '/notifications/' + id : '/notifications'); setRevision(n => n + 1); setActionError(''); window.dispatchEvent(new CustomEvent('sgkpp-update', { detail: 'notifications' })); }
    catch (e) { setActionError(message(e)); }
  }
  return <><div className="page-heading"><span className="eyebrow">Updates</span><h1>Notifications</h1></div>
    <ErrorBox>{actionError || error}</ErrorBox>
    {loading ? <Loading/> : !data?.items.length ? <Empty title="All caught up">Your order and inventory updates will appear here.</Empty> :
      <><div className="actions notification-toolbar"><button className="btn secondary mb" disabled={!data.unread} onClick={() => read()}>Mark all as read</button>
        <button className="btn danger compact mb" onClick={() => { if (window.confirm('Delete all notifications from your account?')) remove(); }}>Delete all</button></div>
        <div className="order-list">{data.items.map(n => <div key={n._id} className={'panel notification ' + (!n.read ? 'unread' : '')}>
          <Bell size={19}/><div><strong>{n.message}</strong><small>{dateTime(n.createdAt)}</small>
            {n.order && <Link to={(user?.role === 'admin' ? '/admin/orders/' : '/orders/') + n.order}>View order</Link>}</div>
          {!n.read && <button className="text-button" onClick={() => read(n._id)}>Mark read</button>}
          <button type="button" className="icon-button notification-delete" aria-label={'Delete notification: ' + n.message} title="Delete notification" onClick={() => remove(n._id)}><Trash2 size={17}/></button></div>)}</div></>}
  </>;
}
