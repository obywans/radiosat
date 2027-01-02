import { details, fold, loadHome, loadIndex } from './catalog'
import { getLibrary, update } from './library'
import type { Station } from './types'

/** Same name, country and website. Without a website, two stations with one name cannot be told apart. */
export function sameStation(one: Station): string {
  let host = ''
  try { host = new URL(one.home).hostname.replace(/^www\./, '') } catch { /* without website */ }
  return host && !one.id.startsWith('network-') ? `${one.country} ${host} ${plain(one.name)}` : ''
}

const plain = (name: string) => fold(name.replace(/ · \d+ kbps$/, ''))

/** The new record of a saved station, by identifier or else by name, country and website. */
export function renewed(saved: Station, found: Station[]): Station {
  const key = sameStation(saved)
  const fresh = found.find((one) => one.id === saved.id) ?? (key ? found.find((one) => sameStation(one) === key) : undefined)
  return fresh ? { ...saved, url: fresh.url, logo: fresh.logo || saved.logo } : saved
}

/** The saved stations are copies: after a new catalogue they take its address and logo. */
export async function refreshSaved(): Promise<void> {
  const { built } = await loadHome()
  if (getLibrary().catalogue === built) return
  const { favourites, recents, presets, queue, last } = getLibrary()
  const saved = [...favourites, ...recents, ...queue, ...presets, last].filter((one): one is Station => !!one)
  if (!saved.length) return update({ catalogue: built })
  const wanted = new Set(saved.map((one) => `${one.country} ${plain(one.name)}`))
  const found = await details((await loadIndex()).rows.filter((row) => wanted.has(`${row.country} ${plain(row.name)}`)))
  const renew = (one: Station) => renewed(one, found)
  const now = getLibrary()
  update({
    catalogue: built, favourites: now.favourites.map(renew), recents: now.recents.map(renew), queue: now.queue.map(renew),
    presets: now.presets.map((one) => one && renew(one)), last: now.last && renew(now.last),
  })
}
