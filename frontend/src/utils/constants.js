export const CAR_STATUS = {
  draft: { label: 'Draft', tone: 'slate', message: 'Your listing is not submitted yet.' },
  pending: { label: 'Pending review', tone: 'amber', message: 'Your listing is awaiting admin review.' },
  active: { label: 'Active', tone: 'emerald', message: 'Your car is visible to buyers.' },
  inactive: { label: 'Inactive', tone: 'gray', message: 'Your listing is hidden from buyers.' },
  rejected: { label: 'Rejected', tone: 'rose', message: 'Changes are required.' },
  sold: { label: 'Sold', tone: 'blue', message: 'Marked as sold.' },
};

/** Statuses whose edits send the listing back to admin review (spec D9). */
export const REVIEWED_STATUSES = ['active', 'inactive', 'rejected'];

export const BUDGET_PRESETS = [
  { label: 'Under ₹3 L', max: 300000 },
  { label: '₹3 – 5 L', min: 300000, max: 500000 },
  { label: '₹5 – 10 L', min: 500000, max: 1000000 },
  { label: '₹10 – 20 L', min: 1000000, max: 2000000 },
  { label: 'Above ₹20 L', min: 2000000 },
];

export const MAX_IMAGES = 10;
export const MAX_IMAGE_MB = 5;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PAGE_SIZE = 12;
