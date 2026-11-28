import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useToast } from '../../context/ToastContext';

/** Heart toggle. Guests are sent to login (spec FAV-01); admins don't see it. */
export default function FavoriteButton({ carId, className = '' }) {
  const { isAuthenticated, isAdmin } = useAuth();
  const { isFavorite, toggle } = useFavorites();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  if (isAdmin) return null;

  const active = isFavorite(carId);
  const onClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    try {
      const added = await toggle(carId);
      toast.success(added ? 'Saved to favourites.' : 'Removed from favourites.');
    } catch (err) {
      toast.error(err.message || 'Could not update favourites.');
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={active ? 'Remove from favourites' : 'Save to favourites'}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow-sm transition hover:scale-105 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`h-5 w-5 ${active ? 'fill-rose-500 text-rose-500' : 'fill-none text-slate-600'}`}
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.1 4.5 6.9 4.5c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.8 0 6 3.8 4.5 7.2C19.5 16.4 12 21 12 21z" />
      </svg>
    </button>
  );
}
