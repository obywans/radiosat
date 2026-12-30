import type { Appearance, Language, Station } from './types'

/** What the listener keeps. It lives only in this device. */
export interface Library {
  favourites: Station[]
  recents: Station[]
  last: Station | undefined
  country: string
  region: string
  language: Language
  appearance: Appearance
  logos: boolean
  /** Takes part in the live counter. */
  live: boolean
  /** Version of the design. The second one was made for the dark appearance. */
  look: 2
}

// github.io is shared with other projects of the same owner: the prefix keeps them apart.
const KEY = 'radiosat.library'
const RECENTS = 50

const browserLanguage = (): Language => (navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en')

const initial = (): Library => ({
  favourites: [], recents: [], last: undefined, country: 'ES', region: '', language: browserLanguage(), appearance: 'dark', logos: true, live: true, look: 2,
})

const isStation = (value: unknown): value is Station => {
  const station = value as Partial<Station> | null
  return typeof station?.id === 'string' && typeof station.name === 'string' && typeof station.url === 'string' && station.url.startsWith('https://') && Array.isArray(station.tags)
}

/** Saved data can come from an older version, so each field is checked. */
export function parse(text: string | null): Library {
  const base = initial()
  let saved: Partial<Record<keyof Library, unknown>>
  try {
    saved = (JSON.parse(text ?? '{}') ?? {}) as typeof saved
  } catch {
    return base
  }
  const list = (value: unknown) => (Array.isArray(value) ? value.filter(isStation) : [])
  return {
    favourites: list(saved.favourites),
    recents: list(saved.recents).slice(0, RECENTS),
    last: isStation(saved.last) ? saved.last : undefined,
    country: typeof saved.country === 'string' && /^[A-Z]{2}$/.test(saved.country) ? saved.country : base.country,
    region: typeof saved.region === 'string' ? saved.region : '',
    language: saved.language === 'es' || saved.language === 'en' ? saved.language : base.language,
    appearance: saved.look === 2 && (saved.appearance === 'light' || saved.appearance === 'auto') ? saved.appearance : 'dark',
    logos: saved.logos !== false,
    live: saved.live !== false,
    look: 2,
  }
}

let library: Library = parse(read())
const listeners = new Set<() => void>()

function read(): string | null {
  // The app had another name until 2026-12-30.
  try { return localStorage.getItem(KEY) ?? localStorage.getItem('ondavera.library') } catch { return null }
}

export const getLibrary = (): Library => library
export const subscribeLibrary = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function update(change: Partial<Library>): void {
  library = { ...library, ...change }
  try { localStorage.setItem(KEY, JSON.stringify(library)) } catch { /* private mode: kept until the app closes */ }
  listeners.forEach((listener) => listener())
}

export const isFavourite = (id: string): boolean => library.favourites.some((one) => one.id === id)

export function toggleFavourite(station: Station): void {
  const { favourites } = library
  update({ favourites: isFavourite(station.id) ? favourites.filter((one) => one.id !== station.id) : [station, ...favourites] })
  // Asks the browser not to clear the data when the device needs space.
  void navigator.storage?.persist?.().catch(() => false)
}

export function moveFavourite(id: string, step: 1 | -1): void {
  const favourites = [...library.favourites]
  const from = favourites.findIndex((one) => one.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= favourites.length) return
  ;[favourites[from], favourites[to]] = [favourites[to]!, favourites[from]!]
  update({ favourites })
}

export const remember = (station: Station): void =>
  update({ last: station, recents: [station, ...library.recents.filter((one) => one.id !== station.id)].slice(0, RECENTS) })

export const clearRecents = (): void => update({ recents: [] })

// Another window of the app changed the data.
if (typeof addEventListener === 'function') {
  addEventListener('storage', (event) => {
    if (event.key !== KEY) return
    library = parse(event.newValue)
    listeners.forEach((listener) => listener())
  })
}
