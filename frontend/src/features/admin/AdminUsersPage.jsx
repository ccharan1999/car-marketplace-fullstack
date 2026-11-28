import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { Badge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import ExportButton from '../../components/common/ExportButton';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { ConfirmDialog, ReasonDialog } from '../../components/common/Modal';
import { PageHeader, Pagination } from '../../components/common/Navigation';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useFetch } from '../../hooks/useFetch';
import { formatDate } from '../../utils/format';

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const query = useDebounce(search, 400);
  const role = params.get('role') ?? '';
  const blocked = params.get('blocked') ?? '';
  const page = Number(params.get('page')) || 1;
  const [dialog, setDialog] = useState(null); // { type: 'block'|'unblock'|'role', user }
  const [busy, setBusy] = useState(false);

  const { data, loading, error, refetch, setData } = useFetch(
    () =>
      adminApi.users({
        page,
        ...(query && { search: query }),
        ...(role && { role }),
        ...(blocked && { blocked }),
      }),
    [page, query, role, blocked],
  );

  const setFilter = (key, value) => {
    const next = Object.fromEntries(params);
    if (value) next[key] = value;
    else delete next[key];
    delete next.page;
    setParams(next);
  };

  const act = async (fn, message) => {
    setBusy(true);
    try {
      const updated = await fn();
      setData((d) => ({ ...d, results: d.results.map((u) => (u.id === updated.id ? updated : u)) }));
      toast.success(message);
      setDialog(null);
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const target = dialog?.user;
  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Search, block or change roles."
        actions={
          <ExportButton
            resource="users"
            params={{ ...(query && { search: query }), ...(role && { role }), ...(blocked && { blocked }) }}
          />
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <label htmlFor="user-search" className="sr-only">
          Search users
        </label>
        <input
          id="user-search"
          type="search"
          placeholder="Search name, email or phone…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <select
          aria-label="Role"
          value={role}
          onChange={(e) => setFilter('role', e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All roles</option>
          <option value="user">Users</option>
          <option value="admin">Admins</option>
        </select>
        <select
          aria-label="Account status"
          value={blocked}
          onChange={(e) => setFilter('blocked', e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Any status</option>
          <option value="false">Active</option>
          <option value="true">Blocked</option>
        </select>
      </div>

      {loading && !data ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.count === 0 ? (
        <EmptyState title="No users match." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Listings</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{u.full_name}</span>{' '}
                      {u.role === 'admin' && <Badge tone="violet">Admin</Badge>}
                      <span className="block text-xs text-slate-500">
                        {u.email} · {u.phone}
                      </span>
                    </td>
                    <td className="px-4 py-3">{u.city}</td>
                    <td className="px-4 py-3">{u.listing_count}</td>
                    <td className="px-4 py-3">
                      {u.is_blocked ? (
                        <Badge tone="rose">Blocked</Badge>
                      ) : u.is_verified ? (
                        <Badge tone="emerald">Active</Badge>
                      ) : (
                        <Badge tone="amber">Unverified</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(u.date_joined)}</td>
                    <td className="px-4 py-3 text-right">
                      {u.id !== me.id && (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDialog({ type: 'role', user: u })}
                          >
                            {u.role === 'admin' ? 'Make user' : 'Make admin'}
                          </Button>
                          {u.is_blocked ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setDialog({ type: 'unblock', user: u })}
                            >
                              Unblock
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setDialog({ type: 'block', user: u })}
                            >
                              Block
                            </Button>
                          )}
                        </div>
                      )}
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
            onChange={(p) => setParams({ ...Object.fromEntries(params), page: String(p) })}
          />
        </>
      )}

      <ReasonDialog
        open={dialog?.type === 'block'}
        title={`Block ${target?.full_name}?`}
        message="They will be signed out, cannot log in, and their listings are hidden from buyers."
        confirmLabel="Block user"
        loading={busy}
        onConfirm={(reason) => act(() => adminApi.block(target.id, reason), 'User blocked.')}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog?.type === 'unblock'}
        title={`Unblock ${target?.full_name}?`}
        message="They can log in again and their listings become visible."
        confirmLabel="Unblock"
        loading={busy}
        onConfirm={() => act(() => adminApi.unblock(target.id), 'User unblocked.')}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog?.type === 'role'}
        title="Change role?"
        message={
          target?.role === 'admin'
            ? `${target?.full_name} will lose admin access.`
            : `${target?.full_name} will get full admin access.`
        }
        confirmLabel="Change role"
        loading={busy}
        onConfirm={() =>
          act(() => adminApi.setRole(target.id, target.role === 'admin' ? 'user' : 'admin'), 'Role updated.')
        }
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
