import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import Button from '../common/Button';
import NotificationBell from './NotificationBell';

export function Logo() {
  return (
    <Link to="/" className="flex items-baseline gap-1.5 whitespace-nowrap" aria-label="Aurobotix home">
      <span className="text-lg font-extrabold tracking-tight">AUROBOTIX</span>
      <span className="hidden text-[10px] font-semibold uppercase sm:inline">Auto Marketplace</span>
    </Link>
  );
}

function HeaderSearch({ className = '', onDone }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const [q, setQ] = useState(pathname === '/cars' ? (params.get('q') ?? '') : '');

  const submit = (e) => {
    e.preventDefault();
    const next = q.trim();
    navigate(next ? `/cars?q=${encodeURIComponent(next)}` : '/cars');
    onDone?.();
  };

  return (
    <form role="search" onSubmit={submit} className={className}>
      <label htmlFor="header-search" className="sr-only">
        Search cars
      </label>
      <input
        id="header-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search cars…"
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
      />
    </form>
  );
}

const navClass = ({ isActive }) =>
  `whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold ${isActive ? 'text-ink' : 'text-slate-600 hover:text-ink'}`;

function ProfileMenu() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const items = isAdmin
    ? [
        ['/admin', 'Admin console'],
        ['/profile', 'Profile'],
      ]
    : [
        ['/dashboard', 'Dashboard'],
        ['/my-listings', 'My listings'],
        ['/my-enquiries', 'My enquiries'],
        ['/favorites', 'Favourites'],
        ['/profile', 'Profile'],
      ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-md bg-ink px-3 py-2 text-xs font-semibold text-white"
      >
        <span className="grid h-5 w-5 place-items-center rounded-full bg-white/20 text-[10px]">
          {user.full_name?.[0]?.toUpperCase()}
        </span>
        {user.full_name?.split(' ')[0]}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {items.map(([to, label]) => (
            <Link
              key={to}
              role="menuitem"
              to={to}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm hover:bg-slate-50"
            >
              {label}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            className="block w-full border-t border-slate-100 px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate('/');
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppHeader() {
  const { isAuthenticated, isAdmin } = useAuth();
  const { items: compareItems } = useCompare();
  const { pathname } = useLocation();
  const [openFor, setOpenFor] = useState(null); // pathname the mobile menu was opened on
  const mobileOpen = openFor === pathname;

  return (
    <header className="sticky top-0 z-40 border-b border-sky-200/60 bg-header">
      <div className="mx-auto flex max-w-content items-center gap-4 px-4 py-3">
        <Logo />
        <nav aria-label="Main" className="hidden flex-none items-center lg:flex">
          <NavLink to="/cars" className={navClass}>
            Buy Cars
          </NavLink>
          {!isAdmin && (
            <NavLink to="/sell-car" className={navClass}>
              Sell Your Car
            </NavLink>
          )}
          <NavLink to="/compare" className={navClass}>
            Compare{compareItems.length ? ` (${compareItems.length})` : ''}
          </NavLink>
          {isAuthenticated && !isAdmin && (
            <NavLink to="/favorites" className={navClass}>
              Favourites
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={navClass}>
              Admin
            </NavLink>
          )}
        </nav>
        <HeaderSearch className="mx-auto hidden w-full min-w-0 max-w-sm md:block" />
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {isAuthenticated && !isAdmin && <NotificationBell />}
          {isAuthenticated ? (
            <ProfileMenu />
          ) : (
            <Button to="/login" size="sm">
              Login / Register
            </Button>
          )}
        </div>
        <button
          type="button"
          className="ml-auto rounded-md p-2 md:hidden"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          onClick={() => setOpenFor(mobileOpen ? null : pathname)}
        >
          <span className="block h-0.5 w-5 bg-ink" />
          <span className="mt-1 block h-0.5 w-5 bg-ink" />
          <span className="mt-1 block h-0.5 w-5 bg-ink" />
        </button>
      </div>
      {mobileOpen && <MobileMenu />}
    </header>
  );
}

function MobileMenu() {
  const { isAuthenticated, isAdmin, logout } = useAuth();
  const link = 'block rounded-md px-3 py-2 text-sm font-semibold hover:bg-white/60';
  return (
    <div className="border-t border-sky-200 px-4 pb-4 md:hidden">
      <HeaderSearch className="py-3" />
      <nav aria-label="Mobile" className="space-y-1">
        <Link to="/cars" className={link}>
          Buy Cars
        </Link>
        {!isAdmin && (
          <Link to="/sell-car" className={link}>
            Sell Your Car
          </Link>
        )}
        <Link to="/compare" className={link}>
          Compare
        </Link>
        {isAuthenticated && !isAdmin && (
          <>
            <Link to="/dashboard" className={link}>
              Dashboard
            </Link>
            <Link to="/notifications" className={link}>
              Notifications
            </Link>
            <Link to="/my-listings" className={link}>
              My listings
            </Link>
            <Link to="/my-enquiries" className={link}>
              My enquiries
            </Link>
            <Link to="/favorites" className={link}>
              Favourites
            </Link>
          </>
        )}
        {isAdmin && (
          <Link to="/admin" className={link}>
            Admin console
          </Link>
        )}
        {isAuthenticated ? (
          <>
            <Link to="/profile" className={link}>
              Profile
            </Link>
            <button type="button" className={`${link} w-full text-left text-rose-600`} onClick={logout}>
              Log out
            </button>
          </>
        ) : (
          <Button to="/login" block className="mt-2">
            Login / Register
          </Button>
        )}
      </nav>
    </div>
  );
}
