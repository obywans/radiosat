import { afterEach, expect, it, vi } from 'vitest'
import { currentAddress } from '../../src/catalog'
import { renewed } from '../../src/refresh'
import type { Station } from '../../src/types'

const station = (id: string, home: string, url = `https://example.org/${id}`): Station => ({
  id, name: 'Radio Uno', url, logo: '', home, country: 'ES', region: '', city: '', language: '', tags: [], categories: 0, codec: '', bitrate: 128,
})

afterEach(() => vi.unstubAllGlobals())

it('never gives a saved station the address of another one with the same name', () => {
  const saved = station('old', 'https://mine.example')
  expect(renewed(saved, [station('other', 'https://other.example')])).toEqual(saved)
  expect(renewed(station('old', ''), [station('other', '')]).url).toBe(saved.url)
  expect(renewed(saved, [station('new', 'https://www.mine.example')]).url).toBe('https://example.org/new')
})

it('finds a second link of the same station and website only', async () => {
  const failing = station('a', 'https://mine.example')
  vi.stubGlobal('fetch', async (address: string) => new Response(JSON.stringify(address.includes('byuuid')
    ? [{ url_resolved: failing.url }]
    : [{ url_resolved: 'https://other.example/x', homepage: 'https://other.example' }, { url_resolved: 'https://example.org/second', homepage: 'https://mine.example' }])))
  expect(await currentAddress('a', failing)).toBe('https://example.org/second')
})
