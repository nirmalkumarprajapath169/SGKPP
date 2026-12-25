import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, message } from '../services/api';
import { ErrorBox, Notice } from '../components/Common';

export function AuthPage({ register = false }) {
  const { user, acceptSession, notify } = useApp();
  const [form, setForm] = useState({ name: '', phone: '', email: '', identifier: '', password: '' }), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate(), location = useLocation();
  const destination = location.state?.from || '/';
  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : user.role === 'admin' ? '/admin' : destination} replace/>;
  const field = key => ({ value: form[key], onChange: e => setForm({ ...form, [key]: e.target.value }) });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const payload = register ? { name: form.name, phone: form.phone, ...(form.email.trim() ? { email: form.email.trim() } : {}), password: form.password }
        : { identifier: form.identifier.trim(), password: form.password };
      const { data } = await api.post('/auth/' + (register ? 'register' : 'login'), payload);
      acceptSession(data); notify(register ? 'Account created' : 'Signed in');
      navigate(data.mustChangePassword ? '/change-password' : data.role === 'admin' ? '/admin' : destination, { replace: true });
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  return <div className="auth-wrap"><form className="panel auth-panel" onSubmit={submit}>
    <div className="auth-icon">{register ? <UserRound/> : <LockKeyhole/>}</div>
    <span className="eyebrow">Wholesale account</span><h1>{register ? 'Create an account' : 'Welcome back'}</h1>
    <p className="muted">{register ? 'Register to place and track your orders.' : 'Sign in to manage your wholesale orders.'}</p>
    <ErrorBox>{error}</ErrorBox>
    {register && <label>Full name<input required maxLength={100} autoComplete="name" {...field('name')}/></label>}
    {register ? <>
      <label>10-digit Indian mobile number<input required type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" {...field('phone')}/></label>
      <label>Email <span className="muted">(optional)</span><input type="email" autoComplete="email" {...field('email')}/></label>
    </> : <label>Mobile number or existing account email<input required autoComplete="username" {...field('identifier')}/></label>}
    <div className="password-field"><label htmlFor="auth-password">Password</label>
      <div className="password-input"><input id="auth-password" required type={showPassword ? 'text' : 'password'} minLength={register ? 10 : 1} maxLength={72} autoComplete={register ? 'new-password' : 'current-password'} {...field('password')}/>
        <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
      </div></div>
    {register && <small className="muted">Use at least 10 characters.</small>}
    <button className="btn primary full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    <p className="auth-switch">{register ? 'Already registered?' : 'New to the shop?'} {' '}
      <Link to={register ? '/login' : '/register'} state={{ from: destination }}>{register ? 'Sign in' : 'Create an account'}</Link></p>
  </form></div>;
}
export function RequiredPasswordChange() {
  const { user, setUser, notify } = useApp();
  const navigate = useNavigate();
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (!user?.mustChangePassword) return <Navigate to="/" replace/>;
  async function submit(e) {
    e.preventDefault(); setError('');
    if (next !== confirm) { setError('New passwords do not match.'); return; }
    setBusy(true);
    try {
      await api.post('/auth/password', { current, password: next });
      setUser(null); notify('Password changed. Sign in with your new password.'); navigate('/login', { replace: true });
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  return <div className="auth-wrap"><form className="panel auth-panel" onSubmit={submit}>
    <div className="auth-icon"><LockKeyhole/></div><span className="eyebrow">Account security</span>
    <h1>Set a new password</h1><p className="muted">Your administrator gave you a temporary password. Change it before continuing.</p>
    <ErrorBox>{error}</ErrorBox>
    <label>Temporary password<input required type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)}/></label>
    <label>New password<input required type="password" minLength={10} maxLength={72} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)}/></label>
    <label>Confirm new password<input required type="password" minLength={10} maxLength={72} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)}/></label>
    <small className="muted">Use at least 10 characters.</small>
    <button className="btn primary full" disabled={busy}>{busy ? 'Please wait…' : 'Change password'}</button>
  </form></div>;
}
export function Profile() {
  const { user, setUser, signOut, notify } = useApp();
  const [name, setName] = useState(user.name), [phone, setPhone] = useState(user.phone || '');
  const [current, setCurrent] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [ok, setOk] = useState('');
  async function save(e) {
    e.preventDefault(); setError(''); setOk('');
    try { const r = await api.patch('/auth/profile', { name, phone }); setUser(r.data); setOk('Profile updated.'); }
    catch (err) { setError(message(err)); }
  }
  async function change(e) {
    e.preventDefault(); setError(''); setOk('');
    try { await api.post('/auth/password', { current, password }); notify('Password changed. Please sign in again.'); setUser(null); }
    catch (err) { setError(message(err)); }
  }
  return <><div className="page-heading"><span className="eyebrow">Account</span><h1>Your profile</h1></div>
    <ErrorBox>{error}</ErrorBox>{ok && <Notice>{ok}</Notice>}
    <div className="two-col"><form className="panel form-stack" onSubmit={save}><h2>Personal details</h2>
      <label>Name<input required value={name} onChange={e => setName(e.target.value)}/></label>
      <label>Email<input value={user.email || 'Not set'} disabled/></label>
      <label>{user.role === 'customer' ? '10-digit Indian mobile number' : 'Phone'}<input required={user.role === 'customer'} type="tel" value={phone} onChange={e => setPhone(e.target.value)}/></label>
      <button className="btn primary">Save profile</button></form>
      <form className="panel form-stack" onSubmit={change}><h2>Change password</h2>
        <label>Current password<input type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)}/></label>
        <label>New password<input type="password" required minLength={10} maxLength={72} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)}/></label>
        <button className="btn primary">Change password</button></form></div>
    <button className="btn secondary mt" onClick={signOut}>Sign out</button></>;
}
