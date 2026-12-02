export type Run = {
  id: string
  camera_id: string
  source_type: string
  source_ref: string
  started_at: string
  ended_at: string | null
  end_reason: string | null
  device: string
  settings: unknown
}

export type Sighting = {
  id: number
  run_id: string
  track_id: number
  vehicle_type: string
  det_conf: number
  plate_text: string | null
  plate_norm: string | null
  plate_fuzzy: string | null
  plate_conf: number | null
  color: string | null
  color_conf: number | null
  shape: string | null
  crop_path: string | null
  first_seen: string
  last_seen: string
}

export type TableName = 'runs' | 'sightings'
