import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchDashboard, type DashboardData } from '@/lib/data'
import { supabase } from '@/lib/supabase'
import type { Run, Sighting } from '@/types/database'

type TableRow = Run | Sighting
type Column = { key: string; label: string }

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred while loading Supabase data.'
}

const runColumns: Column[] = [
  { key: 'id', label: 'Run ID' },
  { key: 'camera_id', label: 'Camera' },
  { key: 'source_type', label: 'Source' },
  { key: 'device', label: 'Device' },
  { key: 'started_at', label: 'Started' },
  { key: 'ended_at', label: 'Ended' },
]

const sightingColumns: Column[] = [
  { key: 'id', label: 'ID' },
  { key: 'first_seen', label: 'First seen' },
  { key: 'vehicle_type', label: 'Vehicle' },
  { key: 'plate_text', label: 'Plate' },
  { key: 'color', label: 'Color' },
  { key: 'track_id', label: 'Track' },
  { key: 'det_conf', label: 'Confidence' },
]

function matchesSearch(row: TableRow, search: string) {
  if (!search) return true
  return Object.values(row).some((value) =>
    String(value ?? '').toLocaleLowerCase().includes(search),
  )
}

function cellValue(row: TableRow, key: string) {
  return Object.entries(row).find(([field]) => field === key)?.[1]
}

function formatCell(value: unknown, key: string) {
  if (value == null || value === '') return '—'
  if (typeof value === 'string' && (key.endsWith('_at') || key.endsWith('_seen'))) {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
    }
  }
  if (key === 'det_conf' && typeof value === 'number') {
    return `${Math.round(value * 100)}%`
  }
  return String(value)
}

function DataTable({
  title,
  columns,
  rows,
  total,
  search,
}: {
  title: string
  columns: Column[]
  rows: TableRow[]
  total: number
  search: string
}) {
  const filteredRows = rows.filter((row) => matchesSearch(row, search))

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">{title} records</h2>
        <p className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
          {filteredRows.length.toLocaleString()} shown <span className="mx-1 text-slate-400">/</span> {total.toLocaleString()} total
        </p>
      </div>
      {filteredRows.length === 0 ? (
        <p className="px-5 py-14 text-center text-sm text-slate-500">
          {search ? 'No matching records.' : 'No records available.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className="whitespace-nowrap px-4 py-3">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row, index) => (
                <tr key={`${String(row.id)}-${index}`} className="transition-colors hover:bg-blue-50/40">
                  {columns.map((column) => (
                    <td key={column.key} className="max-w-64 truncate px-4 py-3 text-slate-700">
                      {formatCell(cellValue(row, column.key), column.key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
        Latest {rows.length.toLocaleString()} records · Search filters this list.
      </p>
    </section>
  )
}

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'runs' | 'sightings'>('runs')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live' | 'polling'>('connecting')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const requestInFlight = useRef(false)
  const pendingRefresh = useRef(false)
  const refreshRef = useRef<(showLoading?: boolean) => void>(() => {})

  const refresh = useCallback((showLoading = true) => {
    if (requestInFlight.current) {
      pendingRefresh.current = true
      return
    }

    requestInFlight.current = true
    if (showLoading) {
      setIsLoading(true)
      setError(null)
    }

    fetchDashboard()
      .then((result) => {
        setData(result)
        setError(null)
        setLastUpdated(new Date())
      })
      .catch((requestError: unknown) => setError(errorMessage(requestError)))
      .finally(() => {
        requestInFlight.current = false
        setIsLoading(false)
        if (pendingRefresh.current) {
          pendingRefresh.current = false
          window.setTimeout(() => refreshRef.current(false), 0)
        }
      })
  }, [])

  useEffect(() => {
    refreshRef.current = refresh
  }, [refresh])

  useEffect(() => {
    refreshRef.current(true)

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshRef.current(false)
    }, 1_000)

    const channel = supabase
      ?.channel('dashboard-table-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'runs' }, () => {
        refreshRef.current(false)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sightings' }, () => {
        refreshRef.current(false)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live')
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('polling')
        }
      })

    return () => {
      window.clearInterval(interval)
      if (channel) void supabase?.removeChannel(channel)
    }
  }, [refresh])

  const vehicleTypes = useMemo(
    () => [...new Set((data?.sightings ?? []).map(({ vehicle_type }) => vehicle_type).filter(Boolean))].sort(),
    [data?.sightings],
  )

  if (isLoading && !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-24 text-center text-sm text-slate-500">
        <span className="mb-4 inline-flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-blue-100 font-bold text-blue-700">CPK</span>
        <p>Loading dashboard data…</p>
      </main>
    )
  }

  if (error && !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12">
        <DashboardHeader
          isLoading={isLoading}
          onRefresh={() => refresh()}
          realtimeStatus={realtimeStatus}
          lastUpdated={lastUpdated}
        />
        <ErrorMessage message={error} onRetry={refresh} />
      </main>
    )
  }

  if (!data) return null

  const normalizedSearch = search.trim().toLocaleLowerCase()

  return (
    <main className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
      <DashboardHeader
        isLoading={isLoading}
        onRefresh={() => refresh()}
        realtimeStatus={realtimeStatus}
        lastUpdated={lastUpdated}
      />

      {error && <ErrorMessage message={error} onRetry={refresh} />}

      <section aria-label="Dashboard summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total runs" value={data.runCount.toLocaleString()} />
        <StatCard label="Total sightings" value={data.sightingCount.toLocaleString()} />
        <StatCard label="Recognized plates" value={data.recognizedPlateCount.toLocaleString()} />
        <StatCard
          label="Vehicle types"
          value={vehicleTypes.length.toLocaleString()}
          detail={vehicleTypes.join(', ') || 'No types in recent sightings'}
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex gap-1" role="tablist" aria-label="Dashboard data">
            <DataTab
              id="runs"
              label="Runs"
              count={data.runCount}
              selected={activeTab === 'runs'}
              onClick={() => setActiveTab('runs')}
            />
            <DataTab
              id="sightings"
              label="Sightings"
              count={data.sightingCount}
              selected={activeTab === 'sightings'}
              onClick={() => setActiveTab('sightings')}
            />
          </div>
          <label className="mb-4 block sm:w-[28rem] lg:w-[34rem]">
            <span className="sr-only">Search {activeTab}</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${activeTab}…`}
              className="h-12 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100"
            />
          </label>
        </div>
        <div id="active-data-panel" role="tabpanel" aria-labelledby={`${activeTab}-tab`} className="p-3 sm:p-4">
          {activeTab === 'runs' ? (
            <DataTable
              title="Run"
              columns={runColumns}
              rows={data.runs}
              total={data.runCount}
              search={normalizedSearch}
            />
          ) : (
            <DataTable
              title="Sighting"
              columns={sightingColumns}
              rows={data.sightings}
              total={data.sightingCount}
              search={normalizedSearch}
            />
          )}
        </div>
      </section>
    </main>
  )
}

function DashboardHeader({
  isLoading,
  onRefresh,
  realtimeStatus,
  lastUpdated,
}: {
  isLoading: boolean
  onRefresh: () => void
  realtimeStatus: 'connecting' | 'live' | 'polling'
  lastUpdated: Date | null
}) {
  return (
    <header className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200/80 bg-white px-5 py-5 shadow-card sm:flex-row sm:items-center sm:px-6">
      <div className="flex items-start gap-4">
        <div aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-sm font-bold tracking-wide text-white shadow-sm shadow-blue-900/20">
          CPK
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">CPK Live Monitoring · Vehicle Entries</h1>
          <p className="mt-1 text-sm text-slate-500">Runs and vehicle sightings</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
        <div className="mr-auto sm:mr-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span className={`h-2 w-2 rounded-full ${realtimeStatus === 'live' ? 'bg-emerald-500' : realtimeStatus === 'connecting' ? 'animate-pulse bg-amber-500' : 'bg-slate-400'}`} />
            {realtimeStatus === 'live' ? 'Live updates on' : realtimeStatus === 'connecting' ? 'Connecting to live updates' : 'Auto-updating every second'}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {lastUpdated ? `Last updated ${lastUpdated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}` : 'Waiting for first update'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? 'Refreshing…' : 'Refresh now'}
        </button>
      </div>
    </header>
  )
}

function StatCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
      <h2 className="text-sm font-medium text-slate-500">{label}</h2>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      {detail && <p className="mt-2 truncate text-xs text-slate-500" title={detail}>{detail}</p>}
    </section>
  )
}

function DataTab({
  id,
  label,
  count,
  selected,
  onClick,
}: {
  id: 'runs' | 'sightings'
  label: string
  count: number
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      id={`${id}-tab`}
      type="button"
      role="tab"
      aria-selected={selected}
      aria-controls="active-data-panel"
      onClick={onClick}
      className={`relative -mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
        selected
          ? 'border-blue-700 text-blue-700'
          : 'border-transparent text-slate-500 hover:text-slate-800'
      }`}
    >
      {label}
      <span className={`rounded-full px-2 py-0.5 text-xs ${selected ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>
        {count.toLocaleString()}
      </span>
    </button>
  )
}

function ErrorMessage({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4">
      <h2 className="font-semibold text-red-900">Could not load Supabase data</h2>
      <p className="mt-1 break-words text-sm text-red-800">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-900 hover:bg-red-100"
      >
        Retry
      </button>
    </section>
  )
}
