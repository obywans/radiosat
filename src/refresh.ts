import { details, fold, loadHome, loadIndex } from './catalog'
import { getLibrary, update } from './library'
import type { Station } from './types'

const plain = (name: string) => fold(name.replace(/ · \d+ kbps$/, ''))

/** The saved stations are copies: after a new catalogue they take its address and logo. */
export async function refreshSaved(): Promise<void> {
  const { built } = await loadHome()
  if (getLibrary().catalogue === built) return
  const { favourites, recents, presets, queue, last } = getLibrary()
  const saved = [...favourites, ...recents, ...queue, ...presets, last].filter((one): one is Station => !!one)
  if (!saved.length) return update({ catalogue: built })
  const wanted = new Set(saved.map((one) => `${one.country} ${plain(one.name)}`))
  const found = await details((await loadIndex()).rows.filter((row) => wanted.has(`${row.country} ${plain(row.name)}`)))
  const byId = new Map(found.map((one) => [one.id, one]))
  const byName = new Map(found.map((one) => [`${one.country} ${plain(one.name)}`, one]))
  const renew = (one: Station): Station => {
    const fresh = byId.get(one.id) ?? byName.get(`${one.country} ${plain(one.name)}`)
    return fresh ? { ...one, url: fresh.url, logo: fresh.logo || one.logo } : one
  }
  const now = getLibrary()
  update({
    catalogue: built, favourites: now.favourites.map(renew), recents: now.recents.map(renew), queue: now.queue.map(renew),
    presets: now.presets.map((one) => one && renew(one)), last: now.last && renew(now.last),
  })
}
