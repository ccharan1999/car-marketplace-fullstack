import { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { Spinner } from '../components/common/Feedback';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { safeNext } from '../utils/navigation';

/** Logged-in users only; others go to /login?next=<where they were going> (spec §10.1). */
export function ProtectedRoute() {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <Spinner />;
  if (!isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

/** Login/register pages: logged-in users go to ?next= (or home / the admin console). */
export function GuestOnlyRoute() {
  const { isAuthenticated, isAdmin, initializing } = useAuth();
  const [params] = useSearchParams();
  if (initializing) return <Spinner />;
  if (!isAuthenticated) return <Outlet />;
  return <Navigate to={safeNext(params.get('next'), isAdmin ? '/admin' : '/')} replace />;
}

/** Admin console: non-admins are sent home with a message. */
export function AdminRoute() {
  const { isAuthenticated, isAdmin, initializing } = useAuth();
  const toast = useToast();
  const warned = useRef(false);
  const denied = !initializing && isAuthenticated && !isAdmin;

  useEffect(() => {
    if (denied && !warned.current) {
      warned.current = true;
      toast.error('You do not have permission to access this page.');
    }
  }, [denied, toast]);

  if (initializing) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/login?next=%2Fadmin" replace />;
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

/** Buyer/seller-only pages (admins cannot sell or enquire, spec D7). */
export function MemberRoute() {
  const { isAdmin } = useAuth();
  if (isAdmin) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="font-bold">Not available to admin accounts</p>
        <p className="mt-1 text-sm text-slate-500">
          Admins moderate listings; use a regular account to buy or sell.
        </p>
      </div>
    );
  }
  return <Outlet />;
}
