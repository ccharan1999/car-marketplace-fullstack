import { useState } from 'react';
import { adminApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { Badge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { ErrorState, Skeleton } from '../../components/common/Feedback';
import { Input, Select } from '../../components/common/Field';
import { PageHeader } from '../../components/common/Navigation';
import { useToast } from '../../context/ToastContext';
import { useFetch } from '../../hooks/useFetch';
import { useMeta } from '../../hooks/useCatalog';

function AddForm({ placeholder, extra, onAdd }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 1) return setError('Enter a name.');
    setBusy(true);
    const message = await onAdd(name.trim());
    setBusy(false);
    if (message) setError(message);
    else {
      setName('');
      setError('');
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2 border-t border-slate-100 p-4">
      <Input
        aria-label={placeholder}
        placeholder={placeholder}
        value={name}
        error={error}
        onChange={(e) => setName(e.target.value)}
        className="flex-1"
      />
      {extra}
      <Button type="submit" loading={busy}>
        Add
      </Button>
    </form>
  );
}

function Row({ item, selected, onSelect, onToggle, onRename, subtitle }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  return (
    <li className={`flex items-center gap-2 px-4 py-2.5 text-sm ${selected ? 'bg-sky-50' : ''}`}>
      {editing ? (
        <form
          className="flex flex-1 gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onRename(item, name.trim())) setEditing(false);
          }}
        >
          <input
            aria-label="New name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded border border-slate-300 px-2 py-1"
            autoFocus
          />
          <Button size="sm" type="submit">
            Save
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditing(false);
              setName(item.name);
            }}
          >
            Cancel
          </Button>
        </form>
      ) : (
        <>
          <button type="button" className="flex-1 text-left" onClick={onSelect} disabled={!onSelect}>
            <span className={`font-semibold ${item.is_active ? '' : 'text-slate-400 line-through'}`}>
              {item.name}
            </span>
            {subtitle && <span className="ml-2 text-xs text-slate-500">{subtitle}</span>}
          </button>
          {!item.is_active && <Badge tone="gray">Inactive</Badge>}
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            Rename
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onToggle(item)}>
            {item.is_active ? 'Deactivate' : 'Activate'}
          </Button>
        </>
      )}
    </li>
  );
}

export default function AdminMasterDataPage() {
  const toast = useToast();
  const meta = useMeta();
  const brands = useFetch(adminApi.brands, []);
  const [brandId, setBrandId] = useState(null);
  const [bodyType, setBodyType] = useState('suv');
  const models = useFetch(() => adminApi.models(brandId), [brandId], { enabled: Boolean(brandId) });
  const brand = brands.data?.find((b) => b.id === brandId);

  const mutate = async (fn, reload, success) => {
    try {
      await fn();
      reload();
      toast.success(success);
      return null;
    } catch (err) {
      const parsed = parseApiError(err);
      const message = Object.values(parsed.fields)[0]?.[0] ?? parsed.message;
      toast.error(message);
      return message;
    }
  };

  if (brands.error) return <ErrorState error={brands.error} onRetry={brands.refetch} />;
  return (
    <div>
      <PageHeader
        title="Brands & models"
        subtitle="Inactive brands and models disappear from dropdowns; existing listings keep them."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-100 px-4 py-3 font-bold">Brands</h2>
          {brands.loading && !brands.data ? (
            <Skeleton className="m-4 h-40" />
          ) : (
            <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
              {brands.data.map((b) => (
                <Row
                  key={b.id}
                  item={b}
                  subtitle={`${b.model_count} models`}
                  selected={b.id === brandId}
                  onSelect={() => setBrandId(b.id)}
                  onToggle={(item) =>
                    mutate(
                      () => adminApi.updateBrand(item.id, { is_active: !item.is_active }),
                      brands.refetch,
                      'Brand updated.',
                    )
                  }
                  onRename={async (item, name) =>
                    !(await mutate(
                      () => adminApi.updateBrand(item.id, { name }),
                      brands.refetch,
                      'Brand renamed.',
                    ))
                  }
                />
              ))}
            </ul>
          )}
          <AddForm
            placeholder="New brand name"
            onAdd={(name) => mutate(() => adminApi.createBrand({ name }), brands.refetch, 'Brand added.')}
          />
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-100 px-4 py-3 font-bold">
            {brand ? `${brand.name} models` : 'Models'}
          </h2>
          {!brandId ? (
            <p className="p-4 text-sm text-slate-500">Select a brand to see its models.</p>
          ) : models.loading && !models.data ? (
            <Skeleton className="m-4 h-40" />
          ) : (
            <>
              <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
                {(models.data ?? []).map((m) => (
                  <Row
                    key={m.id}
                    item={m}
                    subtitle={m.body_type.toUpperCase()}
                    onToggle={(item) =>
                      mutate(
                        () => adminApi.updateModel(item.id, { is_active: !item.is_active }),
                        models.refetch,
                        'Model updated.',
                      )
                    }
                    onRename={async (item, name) =>
                      !(await mutate(
                        () => adminApi.updateModel(item.id, { name }),
                        models.refetch,
                        'Model renamed.',
                      ))
                    }
                  />
                ))}
              </ul>
              <AddForm
                placeholder="New model name"
                extra={
                  <Select
                    aria-label="Body type"
                    value={bodyType}
                    onChange={(e) => setBodyType(e.target.value)}
                    options={meta?.body_types ?? []}
                  />
                }
                onAdd={(name) =>
                  mutate(
                    () => adminApi.createModel({ brand: brandId, name, body_type: bodyType }),
                    () => {
                      models.refetch();
                      brands.refetch();
                    },
                    'Model added.',
                  )
                }
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
