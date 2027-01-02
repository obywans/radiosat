import { useEffect, useState, useSyncExternalStore } from 'react'
import { lockScreenImages } from './artwork'
import { connectClock } from './clock'
import { currentAddress, loadHome, loadPopular } from './catalog'
import { refreshSaved } from './refresh'
import { isStandalone, record, watchBackground } from './diagnostics'
import { translate, type Text } from './i18n'
import { followPhone, getLibrary, keepQueue, remember, subscribeLibrary } from './library'
import { LiveCount } from './live'
import { connectSystem } from './media'
import { watchTitles } from './metadata'
import { Player, isActive } from './player'
import type { Station } from './types'

/** National stations, for previous and next when there are no favourites or recent ones. */
let stations: Station[] = []

async function loadStations(): Promise<void> {
  const { country } = getLibrary()
  stations = country === 'ES' ? (await loadHome()).networks : await loadPopular(country)
  player.refill()
}

function neighbours(): Station[] {
  const { presets, favourites, recents } = getLibrary()
  return [presets.filter((one) => one !== null), favourites, recents].find((list) => list.length > 1) ?? stations
}

/** The audio element is not in the page: no screen change can stop it. */
export const audio = new Audio()
export const player = new Player(audio, {
  log: record,
  findAddress: (id) => currentAddress(id, player.snapshot().station),
  fallback: neighbours,
  // Chrome 161 fills more than 30 s of buffer before it starts a live MP3.
  connectLimit: /Chrome\//.test(navigator.userAgent) ? 50_000 : 20_000,
})

/** The address comes from vite.config.ts. The browser tests use another one. */
const live = new LiveCount(import.meta.env.VITE_LIVE_URL, () =>
  getLibrary().live && navigator.onLine && (document.visibilityState === 'visible' || isActive(player.snapshot().status)))

export function startServices(): void {
  const { last, queue } = getLibrary()
  if (last) player.restore(last, queue)
  void loadStations().catch(() => undefined)
  // The list is saved when the station sounds, also after previous or next.
  let kept: [string, Station[]] | undefined
  player.subscribe(() => {
    const { station, status, queue } = player.snapshot()
    if (!station || status !== 'playing' || (kept?.[0] === station.id && kept[1] === queue)) return
    kept = [station.id, queue]
    remember(station)
    keepQueue(queue, station.id)
  })
  connectSystem(player, (station) => lockScreenImages(station, getLibrary().logos))
  connectClock(player, audio)
  void refreshSaved().catch(() => undefined)
  watchTitles(player, audio)
  watchBackground(() => player.secondsHeard(), () => player.snapshot().status)
  record('start', `${isStandalone() ? 'installed' : 'browser'} ${__BUILD__}`)
  player.subscribe(live.sync)
  subscribeLibrary(live.sync)
  document.addEventListener('visibilitychange', live.hurry)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void followPhone() })
  addEventListener('online', live.hurry)
  addEventListener('offline', live.sync)
  live.sync()
}

export const usePlayer = () => useSyncExternalStore(player.subscribe, player.snapshot)
export const useLive = () => useSyncExternalStore(live.subscribe, live.snapshot)
export const useLibrary = () => useSyncExternalStore(subscribeLibrary, getLibrary)

export function useText(): (key: Text, value?: string | number) => string {
  const { language } = useLibrary()
  return (key, value) => translate(language, key, value)
}

// ---- Routes in the hash: GitHub Pages cannot answer other addresses

export type Route = [name: string, ...rest: string[]]

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#?\/?/, '').split('/').map((part) => {
    try { return decodeURIComponent(part) } catch { return part }
  })
  return [parts[0] || 'home', ...parts.slice(1)]
}

export const href = (...parts: string[]): string => `#/${parts.map(encodeURIComponent).join('/')}`

// The installed app is a radio: it opens on the player.
if (typeof location === 'object' && isStandalone() && getLibrary().last && /^(#\/?)?$/.test(location.hash)) history.replaceState(null, '', href('player'))

/** Goes to the player after a choice in a list, in the installed app. */
export function showPlayer(): void {
  if (isStandalone()) location.hash = href('player')
}

let route = parseRoute(location.hash)
let depth = 0
const readRoute = () => route
const watchRoute = (listener: () => void) => {
  const change = () => {
    route = parseRoute(location.hash)
    if (route[0] !== 'player') below = location.hash || '#/'
    depth++
    listener()
  }
  addEventListener('hashchange', change)
  return () => removeEventListener('hashchange', change)
}
export const useRoute = (): Route => useSyncExternalStore(watchRoute, readRoute)

/** The last screen below the player. */
let below = '#/'

/** Leaves the player. It does not use the history: a swipe back can leave nothing behind. */
export function showStations(): void { location.hash = below }

export function goBack(): void {
  if (depth > 0) history.back()
  else location.hash = '#/'
}

// ---- Loads

export type Loaded<T> = { state: 'loading' } | { state: 'failed'; retry: () => void } | { state: 'ready'; value: T }

export function useLoad<T>(load: () => Promise<T>, keys: unknown[]): Loaded<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Loaded<T>>({ state: 'loading' })
  useEffect(() => {
    let wanted = true
    load().then(
      (value) => wanted && setResult({ state: 'ready', value }),
      () => wanted && setResult({ state: 'failed', retry: () => { setResult({ state: 'loading' }); setAttempt((count) => count + 1) } }),
    )
    return () => { wanted = false }
  }, [...keys, attempt])
  return result
}
