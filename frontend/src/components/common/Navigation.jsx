import { pageWindow } from '../../utils/pagination';

/** Pagination and Tabs — small navigation building blocks. */

export function Pagination({ page, count, pageSize, onChange }) {
  const pages = Math.max(1, Math.ceil((count || 0) / pageSize));
  if (pages <= 1) return null;
  const go = (p) => onChange(Math.min(pages, Math.max(1, p)));
  const numbers = pageWindow(page, pages);
  const base = 'min-w-9 rounded-md px-3 py-1.5 text-sm font-semibold';
  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-1">
      <button
        type="button"
        className={`${base} text-slate-700 hover:bg-slate-100 disabled:opacity-40`}
        disabled={page === 1}
        onClick={() => go(page - 1)}
      >
        ← Prev
      </button>
      {numbers.map((n, i) =>
        n === '…' ? (
          <span key={`gap-${i}`} className="px-2 text-slate-400">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-current={n === page ? 'page' : undefined}
            className={`${base} ${n === page ? 'bg-ink text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            onClick={() => go(n)}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        className={`${base} text-slate-700 hover:bg-slate-100 disabled:opacity-40`}
        disabled={page === pages}
        onClick={() => go(page + 1)}
      >
        Next →
      </button>
    </nav>
  );
}

export function Tabs({ tabs, value, onChange, label = 'Tabs' }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${
              active ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'
            }`}
            onClick={() => onChange(tab.value)}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span
                className={`ml-1.5 rounded-full px-1.5 text-[11px] ${active ? 'bg-ink text-white' : 'bg-slate-100'}`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
