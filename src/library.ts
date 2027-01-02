import { loadLanguage } from './i18n'
import { isLanguage, readPhone, type Phone } from './phone'
import type { Appearance, Language, Station } from './types'

/** What the listener keeps. It lives only in this device. */
export interface Library {
  favourites: Station[]
  recents: Station[]
  last: Station | undefined
  /** Six fixed places of the player, like the keys of a car radio. */
  presets: (Station | null)[]
  /** Date of the catalogue the saved stations come from. */
  catalogue: string
  /** The list the last station was chosen from, for previous and next. */
  queue: Station[]
  country: string
  /** The listener chose the country. If not, it follows the phone. */
  ownCountry: boolean
  region: string
  language: Language
  ownLanguage: boolean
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
const QUEUE = 50

const initial = ({ country, language }: Phone): Library => ({
  favourites: [], recents: [], last: undefined, presets: six([]), catalogue: '', queue: [], country, ownCountry: false, region: '', language, ownLanguage: false, appearance: 'dark', logos: true, live: true, look: 2,
})

const isStation = (value: unknown): value is Station => {
  const station = value as Partial<Station> | null
  return typeof station?.id === 'string' && typeof station.name === 'string' && typeof station.url === 'string' && station.url.startsWith('https://') && Array.isArray(station.tags)
}

/** Six places; an empty one stays empty. */
function six(value: unknown): (Station | null)[] {
  const saved = Array.isArray(value) ? value : []
  return Array.from({ length: 6 }, (_, index) => (isStation(saved[index]) ? saved[index] : null))
}

/** Saved data can come from an older version, so each field is checked. */
export function parse(text: string | null, phone: Phone = readPhone()): Library {
  const base = initial(phone)
  let saved: Partial<Record<keyof Library, unknown>>
  try {
    saved = (JSON.parse(text ?? '{}') ?? {}) as typeof saved
  } catch {
    return base
  }
  // Until 2026-12-30 the app saved Spain, and Spanish or English, without asking. Only another value was a choice.
  const country = typeof saved.country === 'string' && /^[A-Z]{2}$/.test(saved.country) ? saved.country : ''
  const ownCountry = !!country && (typeof saved.ownCountry === 'boolean' ? saved.ownCountry : country !== 'ES')
  const language = isLanguage(saved.language) ? saved.language : undefined
  const ownLanguage = !!language && (typeof saved.ownLanguage === 'boolean' ? saved.ownLanguage : language !== (phone.language === 'es' ? 'es' : 'en'))
  const list = (value: unknown) => (Array.isArray(value) ? value.filter(isStation) : [])
  return {
    favourites: list(saved.favourites),
    recents: list(saved.recents).slice(0, RECENTS),
    last: isStation(saved.last) ? saved.last : undefined,
    presets: six(saved.presets),
    catalogue: typeof saved.catalogue === 'string' ? saved.catalogue : '',
    queue: list(saved.queue).slice(0, QUEUE),
    country: ownCountry ? country : phone.country,
    ownCountry,
    // A region belongs to its country.
    region: typeof saved.region === 'string' && (ownCountry || country === phone.country) ? saved.region : '',
    language: ownLanguage ? language! : phone.language,
    ownLanguage,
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

/** The phone can change of country or language while the app is open. */
export async function followPhone(): Promise<void> {
  const phone = readPhone()
  if (!library.ownLanguage) await loadLanguage(phone.language)
  const country = library.ownCountry ? library.country : phone.country
  const language = library.ownLanguage ? library.language : phone.language
  if (country === library.country && language === library.language) return
  update({ country, language, region: country === library.country ? library.region : '' })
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

/** Keeps a part of a long list, around the station that sounds. */
export function keepQueue(queue: Station[], id: string): void {
  const start = Math.max(0, queue.findIndex((one) => one.id === id) - QUEUE / 2)
  update({ queue: queue.slice(start, start + QUEUE) })
}

export const setPreset = (slot: number, station: Station): void =>
  update({ presets: library.presets.map((one, index) => (index === slot ? station : one?.id === station.id ? null : one)) })

/** What the listener would miss on another phone. */
export const backup = (): string => JSON.stringify({ app: 'radiosat', favourites: library.favourites, presets: library.presets })

/** Adds a saved copy to what is here. Nothing is removed. */
export function restoreBackup(text: string): boolean {
  let saved: { app?: unknown; favourites?: unknown; presets?: unknown }
  try { saved = JSON.parse(text) as typeof saved } catch { return false }
  if (saved?.app !== 'radiosat') return false
  const added = (Array.isArray(saved.favourites) ? saved.favourites.filter(isStation) : []).filter((one) => !isFavourite(one.id))
  const presets = six(saved.presets)
  update({ favourites: [...library.favourites, ...added], presets: library.presets.map((one, index) => one ?? presets[index]!) })
  return true
}

export const clearRecents = (): void => update({ recents: [] })

// Another window of the app changed the data.
if (typeof addEventListener === 'function') {
  addEventListener('storage', (event) => {
    if (event.key !== KEY) return
    library = parse(event.newValue)
    void loadLanguage(library.language).then(() => listeners.forEach((listener) => listener()))
  })
}
