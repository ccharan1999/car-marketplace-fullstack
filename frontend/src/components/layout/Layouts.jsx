import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import CompareBar from '../car/CompareBar';
import AppHeader from './AppHeader';

function AppFooter() {
  const year = new Date().getFullYear();
  const link = 'text-slate-400 hover:text-white';
  return (
    <footer className="mt-16 bg-ink text-sm text-slate-300">
      <div className="mx-auto grid max-w-content gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="text-base font-extrabold text-white">AUROBOTIX</p>
          <p className="mt-2 text-slate-400">Quality used cars across India. Buy and sell with confidence.</p>
        </div>
        <nav aria-label="Marketplace" className="flex flex-col gap-2">
          <Link className={link} to="/cars">
            Buy cars
          </Link>
          <Link className={link} to="/sell-car">
            Sell your car
          </Link>
          <Link className={link} to="/how-it-works">
            How it works
          </Link>
        </nav>
        <nav aria-label="Help" className="flex flex-col gap-2">
          <Link className={link} to="/help">
            Help &amp; contact
          </Link>
          <Link className={link} to="/terms">
            Terms
          </Link>
          <Link className={link} to="/privacy">
            Privacy
          </Link>
        </nav>
      </div>
      <p className="border-t border-white/10 py-4 text-center text-xs text-slate-500">
        © {year} Aurobotix Auto Marketplace
      </p>
    </footer>
  );
}

/** Tells the user when the session could not be refreshed and sends them to login. */
function SessionWatcher() {
  const { sessionExpired, clearSessionExpired } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  useEffect(() => {
    if (!sessionExpired) return;
    toast.info('Your session has expired. Please sign in again.');
    clearSessionExpired();
    navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [sessionExpired, clearSessionExpired, navigate, toast]);
  return null;
}

export function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <SessionWatcher />
      <AppHeader />
      <main id="main" className="mx-auto w-full max-w-content flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>
      <AppFooter />
      <CompareBar />
    </div>
  );
}

const ADMIN_LINKS = [
  ['/admin', 'Overview', true],
  ['/admin/listings', 'Listings'],
  ['/admin/analytics', 'Analytics'],
  ['/admin/users', 'Users'],
  ['/admin/reports', 'Reports'],
  ['/admin/enquiries', 'Enquiries'],
  ['/admin/master-data', 'Brands & models'],
  ['/admin/activity', 'Activity log'],
];

export function AdminLayout() {
  const item = ({ isActive }) =>
    `block whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold ${isActive ? 'bg-ink text-white' : 'text-slate-600 hover:bg-slate-100'}`;
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <aside>
        <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Admin console
        </p>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col">
          {ADMIN_LINKS.map(([to, label, end]) => (
            <NavLink key={to} to={to} end={end} className={item}>
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <section className="min-w-0">
        <Outlet />
      </section>
    </div>
  );
}
