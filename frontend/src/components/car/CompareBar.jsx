import { useLocation } from 'react-router-dom';
import { MAX_COMPARE, useCompare } from '../../context/CompareContext';
import Button from '../common/Button';
import { CarImage } from './CarCard';

/** Floating bar listing the cars picked for comparison (spec CMP-01). Hidden on /compare itself. */
export default function CompareBar() {
  const { items, remove, clear } = useCompare();
  const { pathname } = useLocation();
  if (!items.length || pathname === '/compare' || pathname.startsWith('/admin')) return null;

  return (
    <aside
      aria-label="Compare list"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-content items-center gap-3 px-4 py-3">
        <p className="hidden text-sm font-bold sm:block">
          Compare ({items.length}/{MAX_COMPARE})
        </p>
        <ul className="flex flex-1 gap-2 overflow-x-auto">
          {items.map((car) => (
            <li
              key={car.id}
              className="flex flex-none items-center gap-2 rounded-lg border border-slate-200 py-1 pl-1 pr-2"
            >
              <span className="h-8 w-12 overflow-hidden rounded">
                <CarImage src={car.primary_image} alt="" />
              </span>
              <span className="max-w-[9rem] truncate text-xs font-semibold">{car.title}</span>
              <button
                type="button"
                aria-label={`Remove ${car.title} from compare`}
                className="text-slate-400 hover:text-rose-600"
                onClick={() => remove(car.id)}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="hidden text-xs font-semibold text-slate-500 hover:text-ink sm:block"
          onClick={clear}
        >
          Clear
        </button>
        <Button to="/compare" size="sm">
          Compare now
        </Button>
      </div>
    </aside>
  );
}
