// A base map as `npm run maps` writes it to src/maps/<id>@<version>.json. The
// compiler projects routes with its projection; the app draws its paths. Paths
// are in frame units: the stage's design pixels for Costa Rica, a whole-world
// drawing for the world map (each trace shows its own view box of it).
export interface BaseMap {
  id: string
  version: number
  /** Width and height of the drawing. */
  frame: [number, number]
  /** Width and height on screen, in the stage's design pixels. */
  display: [number, number]
  projection: {
    type: 'transverse-mercator' | 'equal-earth'
    rotate: [number, number]
    scale: number
    translate: [number, number]
    /** Lines are clipped at the frame's edge (a regional map). */
    clip: boolean
  }
  /** Each trace shows only the part of the map around its stops. */
  crop: boolean
  /** The sea: the globe's outline, or the whole frame. */
  sea: string
  /** Every country but home. */
  land: string
  home: string
  /** Borders between countries, and coastlines. */
  lines: string
  graticule?: string
  labels: MapLabel[]
  /** How many frame units make `km` kilometres, at the centre. */
  scaleBar?: { km: number; units: number }
  north: boolean
}

export interface MapLabel {
  x: number
  y: number
  /** A country, named in the screen language from its ISO code. */
  country?: string
  sea?: { es: string; en: string }
}
