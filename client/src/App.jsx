import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { useApp } from './context/AppContext';
import { AdminLayout, ShopLayout } from './layouts/Layouts';
import { Loading } from './components/Common';
import { Home, Catalog, ProductDetails } from './pages/Store';
import { AuthPage, Profile, RequiredPasswordChange } from './pages/Account';
import { Cart, Checkout } from './pages/Cart';
import { Orders, OrderDetail, Notifications } from './pages/Orders';
const adminPage = name => lazy(() => import('./pages/Admin').then(module => ({ default: module[name] })));
const Dashboard = adminPage('Dashboard'), ProductsAdmin = adminPage('ProductsAdmin'), ProductForm = adminPage('ProductForm');
const CategoriesAdmin = adminPage('CategoriesAdmin'), OrdersAdmin = adminPage('OrdersAdmin'), CustomersAdmin = adminPage('CustomersAdmin');
const CustomerAdminDetail = adminPage('CustomerAdminDetail'), SettingsAdmin = adminPage('SettingsAdmin');

function Protected({ children, role }) {
  const { user, loading } = useApp(), location = useLocation();
  if (loading) return <Loading/>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace/>;
  if (user.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace/>;
  if (!user.mustChangePassword && location.pathname === '/change-password') return <Navigate to="/" replace/>;
  if (role && user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace/>;
  return children;
}
const customer = child => <Protected role="customer">{child}</Protected>;
export default function App() {
  const { loading } = useApp();
  if (loading) return <Loading splash/>;
  return <Suspense fallback={<Loading/>}><Routes>
    <Route element={<ShopLayout/>}>
      <Route index element={<Protected><Home/></Protected>}/>
      <Route path="catalog" element={<Protected><Catalog/></Protected>}/>
      <Route path="products/:id" element={<Protected><ProductDetails/></Protected>}/>
      <Route path="login" element={<AuthPage/>}/>
      <Route path="register" element={<AuthPage register/>}/>
      <Route path="change-password" element={<Protected><RequiredPasswordChange/></Protected>}/>
      <Route path="profile" element={<Protected><Profile/></Protected>}/>
      <Route path="cart" element={<Protected><Cart/></Protected>}/>
      <Route path="checkout" element={customer(<Checkout/>)}/>
      <Route path="orders" element={customer(<Orders/>)}/>
      <Route path="orders/:id" element={customer(<OrderDetail/>)}/>
      <Route path="notifications" element={<Protected><Notifications/></Protected>}/>
    </Route>
    <Route path="admin" element={<Protected role="admin"><AdminLayout/></Protected>}>
      <Route index element={<Dashboard/>}/>
      <Route path="products" element={<ProductsAdmin/>}/>
      <Route path="products/new" element={<ProductForm/>}/>
      <Route path="products/:id/edit" element={<ProductForm/>}/>
      <Route path="categories" element={<CategoriesAdmin/>}/>
      <Route path="orders" element={<OrdersAdmin/>}/>
      <Route path="orders/:id" element={<OrderDetail admin/>}/>
      <Route path="customers" element={<CustomersAdmin/>}/>
      <Route path="customers/:id" element={<CustomerAdminDetail/>}/>
      <Route path="settings" element={<SettingsAdmin/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></Suspense>;
}
