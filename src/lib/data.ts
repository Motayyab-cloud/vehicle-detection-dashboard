import type { Run, Sighting } from '@/types/database'
import { requireSupabase } from './supabase'

export type DashboardData = {
  runs: Run[]
  sightings: Sighting[]
  runCount: number
  sightingCount: number
  recognizedPlateCount: number
}

function throwIfError(error: { message: string; details?: string | null; hint?: string | null } | null) {
  if (!error) return
  const detail = error.details ? ` ${error.details}` : ''
  const hint = error.hint ? ` ${error.hint}` : ''
  throw new Error(`${error.message}${detail}${hint}`)
}

export async function fetchDashboard(): Promise<DashboardData> {
  const client = requireSupabase()

  const [runs, sightings, recognizedPlates] = await Promise.all([
    client
      .from('runs')
      .select('*', { count: 'exact' })
      .order('started_at', { ascending: false })
      .limit(100),
    client
      .from('sightings')
      .select('*', { count: 'exact' })
      .order('first_seen', { ascending: false })
      .limit(100),
    client
      .from('sightings')
      .select('id', { count: 'exact', head: true })
      .or('plate_text.not.is.null,plate_norm.not.is.null'),
  ])

  throwIfError(runs.error)
  throwIfError(sightings.error)
  throwIfError(recognizedPlates.error)

  return {
    runs: (runs.data ?? []) as Run[],
    sightings: (sightings.data ?? []) as Sighting[],
    runCount: runs.count ?? runs.data?.length ?? 0,
    sightingCount: sightings.count ?? sightings.data?.length ?? 0,
    recognizedPlateCount: recognizedPlates.count ?? 0,
  }
}
