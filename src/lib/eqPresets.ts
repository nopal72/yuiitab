export type EqPresetId =
  | 'flat'
  | 'bass-mid'
  | 'rock'
  | 'pop'
  | 'jazz'
  | 'classical'
  | 'vocal'
  | 'custom'

export interface EqBandDef {
  freq: number
  type: BiquadFilterType
  q: number
}

export const EQ_BANDS: EqBandDef[] = [
  { freq: 120, type: 'lowshelf', q: 0.7 },
  { freq: 300, type: 'peaking', q: 1.0 },
  { freq: 1000, type: 'peaking', q: 1.0 },
  { freq: 3500, type: 'peaking', q: 1.0 },
  { freq: 10000, type: 'highshelf', q: 0.7 },
]

export interface EqPreset {
  id: EqPresetId
  name: string
  gains: number[]
}

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0] },
  { id: 'bass-mid', name: 'Bass & Mid', gains: [5, 3, 1.5, 0, -2] },
  { id: 'rock', name: 'Rock', gains: [5, -1, -2, 4, 6] },
  { id: 'pop', name: 'Pop', gains: [-2, 1, 4, 3, 2] },
  { id: 'jazz', name: 'Jazz', gains: [3, 1, -1, 2, 3] },
  { id: 'classical', name: 'Classical', gains: [2, 0, -1, 2, 4] },
  { id: 'vocal', name: 'Vocal', gains: [-3, 2, 5, 4, -1] },
]

export const FLAT_GAINS = [0, 0, 0, 0, 0]
