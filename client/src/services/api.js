import axios from 'axios';
import { preparePhoto } from './image';
export const api = axios.create({ baseURL: import.meta.env.PROD ? '/api' : (import.meta.env.VITE_API_URL || '/api'), withCredentials: true, timeout: 20000 });
api.interceptors.response.use(response => response, error => {
  const status = error?.response?.status;
  const url = error?.config?.url || '';
  if (status === 401 && !/^\/?auth\/(login|register)(?:\?|$)/.test(url)) {
    window.dispatchEvent(new CustomEvent('sgkpp-session-invalid'));
  }
  return Promise.reject(error);
});
export const message = err => err?.response?.data?.error || (err?.code === 'ERR_NETWORK' ? 'Cannot reach the shop. Please try again.' : err?.message) || 'Something went wrong.';
export const money = paise => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format((paise || 0) / 100);
export const dateTime = value => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const pickupDateLabel = date => date ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Not scheduled';
export const pickupTimeLabel = slot => {
  if (!slot?.startsAt || !slot.timezone) return '';
  const format = value => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: slot.timezone }).format(new Date(value));
  return format(slot.startsAt) + ' – ' + format(slot.endsAt);
};
export const statusName = s => ({ pending: 'Pending', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready for pickup', completed: 'Completed', cancelled: 'Cancelled' }[s] || s);
export const productId = p => p?._id;
// randomUUID is unavailable in some older mobile browsers even over HTTPS.
export function orderRequestKey(cryptoSource = globalThis.crypto) {
  if (cryptoSource?.randomUUID) return cryptoSource.randomUUID();
  if (!cryptoSource?.getRandomValues) throw new Error('Secure checkout is unavailable in this browser. Please use an updated browser.');
  const bytes = cryptoSource.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export async function upload(file) {
  const photo = await preparePhoto(file);
  const form = new FormData(); form.append('image', photo);
  try { return (await api.post('/media', form, { timeout: 55000 })).data; }
  catch (err) {
    if (err.response?.status === 413) throw new Error('The server rejected the photo size. Try again or choose another photo.');
    if (err.response?.data?.error) throw new Error(err.response.data.error);
    throw new Error('Image upload failed. Check your connection and try again.');
  }
}
