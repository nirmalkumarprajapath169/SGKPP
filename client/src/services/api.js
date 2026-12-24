import axios from 'axios';
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', withCredentials: true, timeout: 20000 });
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
export async function upload(file) {
  const form = new FormData(); form.append('image', file);
  return (await api.post('/media', form)).data;
}
