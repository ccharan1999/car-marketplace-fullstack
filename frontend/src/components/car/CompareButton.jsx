import { MAX_COMPARE, useCompare } from '../../context/CompareContext';
import { useToast } from '../../context/ToastContext';

/** Add/remove a car from the compare list (max 3). */
export default function CompareButton({ car, className = '', variant = 'chip' }) {
  const { has, toggle } = useCompare();
  const toast = useToast();
  const active = has(car.id);

  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const result = toggle(car);
    if (result === 'full') toast.info(`You can compare up to ${MAX_COMPARE} cars. Remove one first.`);
  };

  const styles =
    variant === 'chip'
      ? `rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${active ? 'bg-ink text-white' : 'bg-white/90 text-ink hover:bg-white'}`
      : `rounded-md border px-4 py-2 text-sm font-semibold ${active ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white hover:bg-slate-50'}`;

  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`${styles} ${className}`}>
      {active ? '✓ Comparing' : '+ Compare'}
    </button>
  );
}
