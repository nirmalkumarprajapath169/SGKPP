import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, Box, ClipboardList, LayoutDashboard, Menu, Package, Search, Settings, ShoppingBag, ShoppingCart, Tags, Users, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from '../components/Brand';
import { api } from '../services/api';
import { useEffect } from 'react';
import { InstallApp } from '../components/InstallApp';
import { CosmicBackdrop } from '../components/CosmicBackdrop';
export function Brand() {
  const { settings } = useApp();
  return <Link to="/" className="brand">
    {settings?.logo?.url ? <img className="brand-logo" src={settings.logo.url} alt=""/> : <BrandMark/>}
    <span><strong>{settings?.shopName || 'SGKPP Wholesale'}</strong><small>Wholesale portal</small></span>
  </Link>;
}
export function ShopLayout() {
  const { user, cart, toast, settings } = useApp();
  const [search, setSearch] = useState(''), [menu, setMenu] = useState(false), [unread, setUnread] = useState(0);
  const navigate = useNavigate();
  useEffect(() => {
    if (!user) { setUnread(0); return; }
    const refresh = () => api.get('/notifications').then(r => setUnread(r.data.unread)).catch(() => {});
    const update = e => { if (['all', 'notifications'].includes(e.detail)) refresh(); };
    refresh(); const timer = setInterval(refresh, 30000); window.addEventListener('focus', refresh);
    window.addEventListener('sgkpp-update', update);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('sgkpp-update', update); };
  }, [user]);
  const go = e => { e.preventDefault(); navigate('/catalog?search=' + encodeURIComponent(search.trim())); setMenu(false); };
  return <div className="shop-shell cosmic-shop">
    <CosmicBackdrop/>
    <header className="shop-header"><div className="header-inner">
      <Brand/>
      {user && <form className="header-search" onSubmit={go}><Search size={19}/><input aria-label="Search products" placeholder="Search products…" value={search} onChange={e => setSearch(e.target.value)}/>
        <button aria-label="Submit search"><span>Search</span></button></form>}
      <div className="header-actions">
        {user && <InstallApp/>}
        {user && <Link className="icon-link" to="/cart" aria-label={'Cart, ' + cart.length + ' products'}><ShoppingCart size={22}/>{cart.length > 0 && <b className="count">{cart.length}</b>}</Link>}
        {user && <Link className="icon-link notification-link" to="/notifications" aria-label="Notifications"><Bell size={21}/>{unread > 0 && <b className="count">{unread > 99 ? '99+' : unread}</b>}</Link>}
        {user && <Link className="account-link" aria-label="Account profile" to="/profile"><UserRound size={19}/><span>{user.name.split(' ')[0]}</span></Link>}
        {user && <button className="mobile-menu icon-button" aria-label="Toggle navigation" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>}
      </div>
    </div>
    {user && <nav className={'shop-nav ' + (menu ? 'is-open' : '')}><div className="nav-inner" onClick={() => setMenu(false)}>
      <NavLink to="/" end>Home</NavLink><NavLink to="/catalog">Product catalog</NavLink>
      {user?.role === 'customer' && <NavLink to="/orders">My orders</NavLink>}
      {user?.role === 'admin' && <NavLink to="/admin">Admin dashboard</NavLink>}
      <form className="mobile-search" onSubmit={go}><Search size={18}/><input aria-label="Search products on mobile" placeholder="Search products…" value={search} onChange={e => setSearch(e.target.value)}/><button>Go</button></form>
    </div></nav>}</header>
    <main className="shop-main"><Outlet/></main>
    <footer className="shop-footer"><span>{'© ' + new Date().getFullYear() + ' ' + (settings?.shopName || 'SGKPP Wholesale')}</span><span>Wholesale ordering portal</span></footer>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
const adminLinks = [
  ['/admin', 'Overview', LayoutDashboard], ['/admin/products', 'Products', Package],
  ['/admin/categories', 'Categories', Tags], ['/admin/orders', 'Orders', ClipboardList],
  ['/admin/customers', 'Customers', Users], ['/admin/settings', 'Shop settings', Settings],
  ['/notifications', 'Notifications', Bell]
];
export function AdminLayout() {
  const { user, signOut, toast } = useApp();
  const [open, setOpen] = useState(false);
  return <div className="admin-shell cosmic-admin">
    <CosmicBackdrop/>
    {open && <button className="sidebar-backdrop" aria-label="Close sidebar" onClick={() => setOpen(false)}/>}
    <aside className={'admin-sidebar ' + (open ? 'show' : '')}>
      <button className="sidebar-close icon-button" aria-label="Close sidebar" onClick={() => setOpen(false)}><X/></button>
      <Brand/><div className="sidebar-label">Workspace</div>
      <nav>{adminLinks.map(([path, label, Icon]) => <NavLink key={path} to={path} end={path === '/admin'} onClick={() => setOpen(false)}><Icon size={19}/>{label}</NavLink>)}</nav>
      <Link className="back-shop" to="/"><ShoppingBag size={18}/> View storefront</Link>
    </aside>
    <div className="admin-body"><header className="admin-top"><button className="icon-button admin-menu" aria-label="Toggle sidebar" onClick={() => setOpen(!open)}><Menu/></button>
      <div className="admin-top-title"><Box size={19}/> Shop workspace</div><div className="admin-person"><InstallApp/><UserRound size={17}/>{user?.name}<button className="text-button" onClick={signOut}>Sign out</button></div></header>
      <main className="admin-main"><Outlet/></main></div>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
