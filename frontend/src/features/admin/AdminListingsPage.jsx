import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi } from '../../api/endpoints';
import { CarImage } from '../../components/car/CarCard';
import ExportButton from '../../components/common/ExportButton';
import { Badge, StatusBadge } from '../../components/common/Badge';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader, Pagination, Tabs } from '../../components/common/Navigation';
import { useDebounce } from '../../hooks/useDebounce';
import { useFetch } from '../../hooks/useFetch';
import { CAR_STATUS } from '../../utils/constants';
import { formatDate, formatPrice } from '../../utils/format';

const TABS = ['pending', 'all', 'active', 'inactive', 'rejected', 'sold', 'draft', 'deleted'];

export default function AdminListingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('status') || 'pending';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState('');
  const query = useDebounce(search, 400);

  const apiParams = {
    page,
    ...(query && { search: query }),
    ...(tab === 'deleted' ? { deleted: 'true' } : tab !== 'all' && { status: tab }),
  };
  const { page: _page, ...exportParams } = apiParams; // export uses the same filters, all pages
  const { data, loading, error, refetch } = useFetch(() => adminApi.cars(apiParams), [tab, page, query]);
  const tabs = TABS.map((v) => ({
    value: v,
    label: v === 'all' ? 'All' : v === 'deleted' ? 'Deleted' : CAR_STATUS[v].label,
  }));

  return (
    <div>
      <PageHeader
        title="Listings"
        subtitle={tab === 'pending' ? 'Oldest submissions first.' : 'All seller listings.'}
        actions={<ExportButton resource="cars" params={exportParams} />}
      />
      <Tabs label="Listing status" tabs={tabs} value={tab} onChange={(v) => setParams({ status: v })} />
      <div className="my-4">
        <label htmlFor="admin-car-search" className="sr-only">
          Search listings
        </label>
        <input
          id="admin-car-search"
          type="search"
          placeholder="Search by car or seller email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>
      {loading && !data ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.count === 0 ? (
        <EmptyState title={tab === 'pending' ? 'No listings waiting for review.' : 'No listings found.'} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Car</th>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">{tab === 'pending' ? 'Submitted' : 'Updated'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((car) => (
                  <tr key={car.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/admin/listings/${car.id}`} className="flex items-center gap-3">
                        <span className="h-10 w-14 flex-none overflow-hidden rounded">
                          <CarImage src={car.primary_image} alt="" />
                        </span>
                        <span>
                          <span className="font-semibold hover:underline">{car.title}</span>
                          <span className="block text-xs text-slate-500">
                            {car.manufacture_year} · {car.city}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {car.seller_name}
                      <span className="block text-slate-500">{car.seller_email}</span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatPrice(car.price)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={car.status} />{' '}
                      {car.is_featured && <Badge tone="violet">Featured</Badge>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDate(tab === 'pending' ? car.submitted_at : car.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            count={data.count}
            pageSize={20}
            onChange={(p) => setParams({ status: tab, page: String(p) })}
          />
        </>
      )}
    </div>
  );
}
