import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchDashboard, type DashboardData } from '@/lib/data'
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
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">
          {filteredRows.length} shown · {total.toLocaleString()} total
        </p>
      </div>
      {filteredRows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          {search ? 'No matching records.' : 'No records available.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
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
                <tr key={`${String(row.id)}-${index}`} className="hover:bg-slate-50">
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
        Showing the latest {rows.length.toLocaleString()} records. Search filters these rows.
      </p>
    </section>
  )
}

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestInFlight = useRef(false)
  const pendingRefresh = useRef(false)
  const refreshRef = useRef<() => void>(() => {})

  const refresh = useCallback(() => {
    if (requestInFlight.current) {
      pendingRefresh.current = true
      return
    }

    requestInFlight.current = true
    fetchDashboard()
      .then((result) => {
        setData(result)
        setError(null)
      })
      .catch((requestError: unknown) => setError(errorMessage(requestError)))
      .finally(() => {
        requestInFlight.current = false
        setIsLoading(false)
        if (pendingRefresh.current) {
          pendingRefresh.current = false
          window.setTimeout(() => refreshRef.current(), 0)
        }
      })
  }, [])

  useEffect(() => {
    refreshRef.current = refresh
  }, [refresh])

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, 1_000)
    return () => window.clearInterval(interval)
  }, [refresh])

  useEffect(() => {
    let active = true
    requestInFlight.current = true
    fetchDashboard()
      .then((result) => {
        if (active) {
          setData(result)
          setError(null)
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorMessage(requestError))
      })
      .finally(() => {
        requestInFlight.current = false
        if (active) {
          setIsLoading(false)
          if (pendingRefresh.current) {
            pendingRefresh.current = false
            window.setTimeout(() => refreshRef.current(), 0)
          }
        }
      })
    return () => {
      active = false
    }
  }, [])

  const vehicleTypes = useMemo(
    () => [...new Set((data?.sightings ?? []).map(({ vehicle_type }) => vehicle_type).filter(Boolean))].sort(),
    [data?.sightings],
  )

  if (isLoading && !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500">
        Loading Supabase data…
      </main>
    )
  }

  if (error && !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12">
        <DashboardHeader />
        <ErrorMessage message={error} />
      </main>
    )
  }

  if (!data) return null

  const normalizedSearch = search.trim().toLocaleLowerCase()

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <DashboardHeader />

      {error && <ErrorMessage message={error} />}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total runs" value={data.runCount.toLocaleString()} />
        <StatCard label="Total sightings" value={data.sightingCount.toLocaleString()} />
        <StatCard label="Recognized plates" value={data.recognizedPlateCount.toLocaleString()} />
        <StatCard
          label="Vehicle types"
          value={vehicleTypes.length.toLocaleString()}
          detail={vehicleTypes.join(', ') || 'No types in recent sightings'}
        />
      </section>

      <label className="block">
        <span className="sr-only">Search runs and sightings</span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search runs and sightings…"
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </label>

      <div className="space-y-6">
        <DataTable
          title="Runs"
          columns={runColumns}
          rows={data.runs}
          total={data.runCount}
          search={normalizedSearch}
        />
        <DataTable
          title="Sightings"
          columns={sightingColumns}
          rows={data.sightings}
          total={data.sightingCount}
          search={normalizedSearch}
        />
      </div>
    </main>
  )
}

function DashboardHeader() {
  return (
    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Roadwatch dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Read-only data · Auto-refreshes every second
        </p>
      </div>
    </header>
  )
}

function StatCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-medium text-slate-500">{label}</h2>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      {detail && <p className="mt-2 truncate text-xs text-slate-500" title={detail}>{detail}</p>}
    </section>
  )
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <section role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h2 className="font-semibold text-red-900">Could not load Supabase data</h2>
      <p className="mt-1 break-words text-sm text-red-800">{message}</p>
      <p className="mt-2 text-xs text-red-700">Retrying automatically every second.</p>
    </section>
  )
}
