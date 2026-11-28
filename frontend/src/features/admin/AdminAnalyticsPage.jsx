import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { adminApi } from '../../api/endpoints';
import Button from '../../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader } from '../../components/common/Navigation';
import { useFetch } from '../../hooks/useFetch';
import { CAR_STATUS } from '../../utils/constants';
import { mergeDaily, rangeFor, shortDate } from './analyticsData';

// Validated categorical slots 1–3 (dataviz reference palette, light mode). Orange and aqua are under
// 3:1 contrast, so every chart also ships a legend and a table view (relief rule).
const SERIES = [
  { key: 'new_listings', label: 'New listings', color: '#257de0' },
  { key: 'new_users', label: 'New users', color: '#f47230' },
  { key: 'enquiries', label: 'Enquiries', color: '#00b894' },
];
const BAR_COLOR = '#257de0';
const AXIS = { fontSize: 11, fill: '#64748b' };
const GRID = '#e2e8f0';
const PRESETS = [7, 30, 90];

function ChartCard({ title, subtitle, table, children, fixedHeight = false }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="text-xs font-semibold text-blue-700 hover:underline"
          aria-pressed={showTable}
          onClick={() => setShowTable((v) => !v)}
        >
          {showTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {showTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500">
              <tr>
                {table.columns.map((c) => (
                  <th key={c} className="px-2 py-1.5">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, i) => (
                    <td key={i} className="px-2 py-1.5">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={fixedHeight ? 'h-64' : ''}>{children}</div>
      )}
    </section>
  );
}

function HorizontalBars({ data, nameKey, label }) {
  if (!data.length) return <EmptyState title="No data in this range." />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 28 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey={nameKey}
          width={96}
          interval={0}
          tick={AXIS}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [v, label]} />
        <Bar dataKey="count" name={label} fill={BAR_COLOR} radius={[0, 4, 4, 0]} barSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Admin analytics (spec ADM-02): trends over a date range + where the active stock is. */
export default function AdminAnalyticsPage() {
  const [range, setRange] = useState(() => rangeFor(30));
  const { data, loading, error, refetch } = useFetch(
    () => adminApi.analytics({ from: range.from, to: range.to }),
    [range.from, range.to],
  );
  const daily = data
    ? mergeDaily(
        data,
        SERIES.map((s) => s.key),
      )
    : [];
  const statusRows = (data?.by_status ?? []).map((r) => ({
    ...r,
    label: CAR_STATUS[r.status]?.label ?? r.status,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Listings, users and enquiries over time."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            {PRESETS.map((days) => (
              <Button
                key={days}
                size="sm"
                variant={range.preset === days ? 'primary' : 'secondary'}
                onClick={() => setRange(rangeFor(days))}
              >
                {days} days
              </Button>
            ))}
            <label className="text-xs font-semibold text-slate-600">
              From
              <input
                type="date"
                value={range.from}
                max={range.to}
                className="ml-1 rounded-md border border-slate-300 px-2 py-1 text-sm"
                onChange={(e) =>
                  e.target.value && setRange((r) => ({ ...r, from: e.target.value, preset: null }))
                }
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              To
              <input
                type="date"
                value={range.to}
                min={range.from}
                className="ml-1 rounded-md border border-slate-300 px-2 py-1 text-sm"
                onChange={(e) =>
                  e.target.value && setRange((r) => ({ ...r, to: e.target.value, preset: null }))
                }
              />
            </label>
          </div>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {SERIES.map((s) => (
              <div key={s.key} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} aria-hidden />
                  {s.label}
                </p>
                <p className="mt-1 text-3xl font-extrabold">
                  {data[s.key].reduce((sum, d) => sum + d.count, 0)}
                </p>
              </div>
            ))}
          </div>

          <ChartCard
            fixedHeight
            title="Daily activity"
            subtitle={`${data.from} to ${data.to}`}
            table={{
              columns: ['Date', ...SERIES.map((s) => s.label)],
              rows: daily.map((d) => [d.date, ...SERIES.map((s) => d[s.key])]),
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={daily} margin={{ top: 8, right: 16, left: -12 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis
                  dataKey="date"
                  tickFormatter={shortDate}
                  tick={AXIS}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                <Tooltip labelFormatter={shortDate} />
                <Legend
                  iconType="plainline"
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span style={{ color: '#334155' }}>{value}</span>}
                />
                {SERIES.map((s) => (
                  <Line
                    key={s.key}
                    type="linear"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <div className="grid gap-6 xl:grid-cols-2">
            <ChartCard
              title="Active listings by city"
              table={{
                columns: ['City', 'Active listings'],
                rows: data.active_by_city.map((r) => [r.city, r.count]),
              }}
            >
              <HorizontalBars data={data.active_by_city} nameKey="city" label="Active listings" />
            </ChartCard>
            <ChartCard
              title="Active listings by brand"
              subtitle="Top 10"
              table={{
                columns: ['Brand', 'Active listings'],
                rows: data.active_by_brand.map((r) => [r.brand, r.count]),
              }}
            >
              <HorizontalBars data={data.active_by_brand} nameKey="brand" label="Active listings" />
            </ChartCard>
          </div>

          <ChartCard
            title="All listings by status"
            table={{ columns: ['Status', 'Listings'], rows: statusRows.map((r) => [r.label, r.count]) }}
          >
            <HorizontalBars data={statusRows} nameKey="label" label="Listings" />
          </ChartCard>
        </>
      )}
    </div>
  );
}
