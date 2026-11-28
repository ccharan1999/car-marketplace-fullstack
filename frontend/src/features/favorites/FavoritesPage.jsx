import { useState } from 'react';
import { favoritesApi } from '../../api/endpoints';
import CarCard, { CarImage } from '../../components/car/CarCard';
import Button from '../../components/common/Button';
import { CardGridSkeleton, EmptyState, ErrorState } from '../../components/common/Feedback';
import { PageHeader, Pagination } from '../../components/common/Navigation';
import { useFavorites } from '../../context/FavoritesContext';
import { useToast } from '../../context/ToastContext';
import { useFetch } from '../../hooks/useFetch';
import { formatDate } from '../../utils/format';

function UnavailableCard({ favorite, onRemove }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white opacity-80">
      <div className="relative aspect-[16/9] grayscale">
        <CarImage src={favorite.car.primary_image} alt={favorite.car.title} />
        <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-1.5 text-center text-xs font-semibold text-white">
          No longer available
        </span>
      </div>
      <div className="flex flex-1 items-center justify-between p-4">
        <p className="font-bold">{favorite.car.title}</p>
        <Button size="sm" variant="secondary" onClick={() => onRemove(favorite.car.id)}>
          Remove
        </Button>
      </div>
    </article>
  );
}

export default function FavoritesPage() {
  const [page, setPage] = useState(1);
  const { toggle } = useFavorites();
  const toast = useToast();
  const { data, loading, error, refetch, setData } = useFetch(() => favoritesApi.list({ page }), [page]);

  const remove = async (carId) => {
    try {
      await toggle(carId);
      setData((d) => ({ ...d, count: d.count - 1, results: d.results.filter((f) => f.car.id !== carId) }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader title="Favourites" subtitle="Cars you’ve saved." />
      {loading && !data ? (
        <CardGridSkeleton count={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.count === 0 ? (
        <EmptyState
          title="No favourites yet."
          message="Tap the heart on any car to save it here."
          action={<Button to="/cars">Browse cars</Button>}
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.results.map((fav) =>
              fav.is_available ? (
                <div key={fav.id}>
                  <CarCard car={fav.car} />
                  <p className="mt-1 text-right text-[11px] text-slate-400">
                    Saved {formatDate(fav.created_at)}
                  </p>
                </div>
              ) : (
                <UnavailableCard key={fav.id} favorite={fav} onRemove={remove} />
              ),
            )}
          </div>
          <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
        </>
      )}
    </div>
  );
}
