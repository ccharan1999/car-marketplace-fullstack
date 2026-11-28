const inr = new Intl.NumberFormat('en-IN');

/** 850000 → "₹8,50,000" */
export function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '—';
  return `₹${inr.format(Number(value))}`;
}

/** 850000 → "₹8.5 L", 12000000 → "₹1.2 Cr" */
export function formatPriceShort(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (n >= 1_00_00_000) return `₹${trim(n / 1_00_00_000)} Cr`;
  if (n >= 1_00_000) return `₹${trim(n / 1_00_000)} L`;
  return formatPrice(n);
}

function trim(x) {
  return Number(x.toFixed(2)).toString();
}

/** 45000 → "45,000 km" */
export function formatKm(value) {
  if (value === null || value === undefined || value === '') return '—';
  return `${inr.format(Number(value))} km`;
}

/** ISO → "27 Nov 2026" */
export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** ISO → "5 min ago" / "3 h ago" / "2 days ago" / date */
export function timeAgo(iso, now = Date.now()) {
  if (!iso) return '';
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return formatDate(iso);
}

const FUEL_LABELS = {
  petrol: 'Petrol',
  diesel: 'Diesel',
  cng: 'CNG',
  lpg: 'LPG',
  electric: 'Electric',
  hybrid: 'Hybrid',
};
export const fuelLabel = (value) => FUEL_LABELS[value] ?? capitalize(value);

const OWNER_LABELS = { 1: '1st owner', 2: '2nd owner', 3: '3rd owner', 4: '4th owner', 5: '5+ owners' };
export const ownerLabel = (n) => OWNER_LABELS[n] ?? '—';

export const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/** Map an option value to its label from a [{value,label}] list. */
export const labelOf = (options, value) =>
  options?.find((o) => o.value === value)?.label ?? capitalize(value);
