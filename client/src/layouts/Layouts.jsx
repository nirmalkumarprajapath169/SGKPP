import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, ClipboardList, Home, LayoutDashboard, Menu, MoreHorizontal, PackageSearch, Search, ShoppingCart, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from '../components/Brand';
import { api } from '../services/api';
import { useEffect } from 'react';
import { InstallApp } from '../components/InstallApp';
import { CosmicBackdrop } from '../components/CosmicBackdrop';
import { ThemeToggle } from '../components/ThemeToggle';
import { DebouncedSearchInput } from '../components/Common';
function HeaderSearch({ mobile = false, onNavigate }) {
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const go = event => { event.preventDefault(); navigate('/catalog?search=' + encodeURIComponent(search.trim())); onNavigate?.(); };
  return <form className={mobile ? 'mobile-search' : 'header-search'} onSubmit={go}>
    <Search size={mobile ? 18 : 19}/><DebouncedSearchInput aria-label={mobile ? 'Search products on mobile' : 'Search products'} placeholder="Search products…" value={search} onChange={setSearch}/>
    <button aria-label={mobile ? 'Go to product search' : 'Submit search'}>{mobile ? 'Go' : <span>Search</span>}</button>
  </form>;
}
export function Brand() {
  const { settings } = useApp();
  return <Link to="/" className="brand">
    {settings?.logo?.url ? <img className="brand-logo" src={settings.logo.url} alt=""/> : <BrandMark/>}
    <span><strong>{settings?.shopName || 'Shree Sundha Plast'}</strong><small>Wholesale portal</small></span>
  </Link>;
}
export function ShopLayout() {
  const { user, cart, toast, settings } = useApp();
  const [menu, setMenu] = useState(false), [unread, setUnread] = useState(0);
  const cartQuantity = cart.reduce((total, item) => total + item.quantity, 0);
  useEffect(() => {
    if (!user) { setUnread(0); return; }
    const refresh = () => api.get('/notifications').then(r => setUnread(r.data.unread)).catch(() => {});
    const update = e => { if (['all', 'notifications'].includes(e.detail)) refresh(); };
    refresh(); const timer = setInterval(refresh, 30000); window.addEventListener('focus', refresh);
    window.addEventListener('sgkpp-update', update);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('sgkpp-update', update); };
  }, [user]);
  return <div className="shop-shell cosmic-shop">
    <CosmicBackdrop/>
    <header className="shop-header"><div className="header-inner">
      <Brand/>
      {user && <HeaderSearch/>}
      <div className="header-actions">
        <InstallApp/>
        <ThemeToggle/>
        {user && <Link className="icon-link" to="/cart" aria-label={'Cart, ' + cartQuantity + ' items'}><ShoppingCart size={22}/>{cartQuantity > 0 && <b className="count">{cartQuantity > 99 ? '99+' : cartQuantity}</b>}</Link>}
        {user && <Link className="icon-link notification-link" to="/notifications" aria-label="Notifications"><Bell size={21}/>{unread > 0 && <b className="count">{unread > 99 ? '99+' : unread}</b>}</Link>}
        {user && <Link className="account-link" aria-label="Account profile" to="/profile"><UserRound size={19}/><span>{user.name.split(' ')[0]}</span></Link>}
        {user && <button className="mobile-menu icon-button" aria-label="Toggle navigation" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>}
      </div>
    </div>
    {user && <nav className={'shop-nav ' + (menu ? 'is-open' : '')}><div className="nav-inner" onClick={() => setMenu(false)}>
      <NavLink to="/" end>Home</NavLink><NavLink to="/catalog">Product catalog</NavLink>
      {user?.role === 'customer' && <NavLink to="/orders">My orders</NavLink>}
      {user?.role === 'admin' && <NavLink to="/admin">Admin dashboard</NavLink>}
      <HeaderSearch mobile onNavigate={() => setMenu(false)}/>
    </div></nav>}</header>
    <main className="shop-main"><Outlet/></main>
    <footer className="shop-footer"><span>{'© ' + new Date().getFullYear() + ' ' + (settings?.shopName || 'Shree Sundha Plast')}</span><span>Wholesale ordering portal</span></footer>
    {user && <nav className="mobile-app-nav" aria-label="Main navigation">
      <NavLink to="/" end><Home/><span>Home</span></NavLink>
      <NavLink to="/catalog"><PackageSearch/><span>Catalog</span></NavLink>
      {user.role === 'customer' ? <>
      <NavLink to="/cart"><ShoppingCart/><span>Cart</span>{cartQuantity > 0 && <b className="mobile-nav-count">{cartQuantity > 99 ? '99+' : cartQuantity}</b>}</NavLink>
        <NavLink to="/orders"><ClipboardList/><span>Orders</span></NavLink>
      </> : <>
        <NavLink to="/admin"><LayoutDashboard/><span>Admin</span></NavLink>
        <NavLink to="/notifications"><Bell/><span>Updates</span>{unread > 0 && <b className="mobile-nav-count">{unread > 99 ? '99+' : unread}</b>}</NavLink>
      </>}
      <NavLink to="/profile"><UserRound/><span>Account</span></NavLink>
    </nav>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
const adminLinks = [
  ['/admin', 'Overview'], ['/admin/products', 'Products'],
  ['/admin/categories', 'Categories'], ['/admin/orders', 'Orders'],
  ['/admin/customers', 'Customers'], ['/admin/settings', 'Shop settings'],
  ['/notifications', 'Notifications']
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
      <nav>{adminLinks.map(([path, label]) => <NavLink key={path} to={path} end={path === '/admin'} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav>
      <Link className="back-shop" to="/">View storefront</Link>
    </aside>
    <div className="admin-body"><header className="admin-top"><button className="icon-button admin-menu" aria-label="Toggle sidebar" onClick={() => setOpen(!open)}><Menu/></button>
      <div className="admin-top-title">Shop workspace</div><div className="admin-person"><InstallApp/><ThemeToggle/>{user?.name}<button className="text-button" onClick={signOut}>Sign out</button></div></header>
      <main className="admin-main"><Outlet/></main>
      <nav className="mobile-admin-nav" aria-label="Admin navigation">
        <NavLink to="/admin" end><LayoutDashboard/><span>Overview</span></NavLink>
        <NavLink to="/admin/products"><PackageSearch/><span>Products</span></NavLink>
        <NavLink to="/admin/orders"><ClipboardList/><span>Orders</span></NavLink>
        <button type="button" onClick={() => setOpen(true)}><MoreHorizontal/><span>More</span></button>
      </nav>
    </div>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
