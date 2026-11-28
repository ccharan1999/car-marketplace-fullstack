import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { notificationsApi } from '../../api/endpoints';
import { usePolling } from '../../hooks/usePolling';
import { timeAgo } from '../../utils/format';

const POLL_MS = 30000; // spec D15

/** Bell with unread count (polled every 30 s and on navigation) and a dropdown of the latest 5. */
export default function NotificationBell() {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const ref = useRef(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const refreshCount = useCallback(() => {
    notificationsApi
      .unreadCount()
      .then((d) => setCount(d.count))
      .catch(() => {});
  }, []);

  useEffect(refreshCount, [pathname, refreshCount]);
  usePolling(refreshCount, POLL_MS);

  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      notificationsApi
        .list({ page_size: 5 })
        .then((d) => setItems(d.results))
        .catch(() => setItems([]));
    }
  };

  const openItem = async (n) => {
    setOpen(false);
    if (!n.is_read) {
      setCount((c) => Math.max(0, c - 1));
      notificationsApi.markRead(n.id).catch(() => {});
    }
    if (n.link) navigate(n.link);
  };

  const markAll = async () => {
    await notificationsApi.markAllRead().catch(() => {});
    setCount(0);
    setItems((list) => list?.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        className="relative grid h-9 w-9 place-items-center rounded-full hover:bg-white/70"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-4 text-white"
            data-testid="unread-count"
          >
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <p className="text-sm font-bold">Notifications</p>
            {count > 0 && (
              <button
                type="button"
                className="text-xs font-semibold text-blue-700 hover:underline"
                onClick={markAll}
              >
                Mark all read
              </button>
            )}
          </div>
          {items === null ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">You’re all caught up.</p>
          ) : (
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openItem(n)}
                    className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${n.is_read ? '' : 'bg-sky-50/70'}`}
                  >
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      {!n.is_read && (
                        <span className="h-2 w-2 flex-none rounded-full bg-blue-600" aria-label="Unread" />
                      )}
                      {n.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.body}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{timeAgo(n.updated_at)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-semibold text-blue-700 hover:bg-slate-50"
          >
            View all
          </Link>
        </div>
      )}
    </div>
  );
}
