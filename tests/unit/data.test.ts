import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { monogram, tile } from '../../src/artwork'
import { fold, fromDirectory, nameWords, rowsFrom, search, unpack, type Packed } from '../../src/catalog'
import { parse } from '../../src/library'
import { clean, titleFrom } from '../../src/metadata'

const rows = rowsFrom({
  pageSize: 100,
  places: ['', 'Andalucía', 'Marbella', 'Madrid'],
  languages: ['', 'spanish', 'english,german'],
  countries: {
    ES: [['Cadena SER', 0, 0, 1, 'news', 1, 900], ['LOS40', 3, 3, 1, 'pop hits', 4, 800], ['Radio Marbella', 1, 2, 1, 'news', 1, 5]],
    DE: [['Rock Antenne', 0, 0, 2, 'rock', 8, 700], ['Radio Ser', 0, 0, 2, '', 0, 950]],
  },
})
const names = (query: Parameters<typeof search>[1], preferred = 'ES') => search(rows, query, preferred).map((row) => row.name.trim())

describe('search', () => {
  it('ignores accents and capitals', () => {
    expect(fold('  Radio  MÁLAGA—Ñ ')).toBe('radio malaga n')
    expect(names({ text: 'andalucia' })).toHaveLength(1)
  })
  it('finds names written together or apart', () => {
    expect(names({ text: 'los 40' })).toHaveLength(1)
    expect(names({ text: 'los40' })).toHaveLength(1)
    expect(nameWords('Rock FM')).toContain(' rockfm')
  })
  it('finds by city, country, language and genre, in Spanish too', () => {
    expect(names({ text: 'marbella' })[0]).toContain('radio marbella')
    expect(names({ text: 'alemania' })).toHaveLength(2)
    expect(names({ text: 'aleman rock' })).toHaveLength(1)
    expect(names({ text: 'pop madrid' })).toHaveLength(1)
  })
  it('puts the preferred country first', () => {
    expect(names({ text: 'ser' })[0]).toContain('cadena ser')
    expect(names({ text: 'ser' }, 'DE')[0]).toContain('radio ser')
  })
  it('combines the filters', () => {
    expect(names({ country: 'ES', category: 0 })).toHaveLength(2)
    expect(names({ language: 'german' })).toHaveLength(2)
    expect(names({ country: 'ES', region: 'Andalucía' })).toHaveLength(1)
    expect(names({ text: 'zzz' })).toHaveLength(0)
  })
})

describe('directory', () => {
  const record = { stationuuid: '1', name: ' A  B ', url_resolved: 'https://a.example/x', homepage: 'javascript:alert(1)', favicon: 'https://graph.facebook.com/x.png', countrycode: 'ES', language: '', tags: 'pop,,rock', codec: 'MP3', bitrate: 128 }
  it('cleans the records and refuses insecure addresses', () => {
    expect(fromDirectory(record)).toMatchObject({ name: 'A B', logo: '', home: '', tags: ['pop', 'rock'] })
    expect(fromDirectory({ ...record, url_resolved: 'http://a.example/x' })).toBeUndefined()
  })
})

describe('saved data', () => {
  it('survives damaged or old content', () => {
    for (const text of [null, '', '{', 'null', '[]', '{"favourites":[{"id":1}],"country":"xx"}']) expect(parse(text)).toMatchObject({ favourites: [], country: 'ES' })
  })
  it('keeps valid stations', () => {
    const station = unpack('ES', ['1', 'A', 'https://a.example', '', '', '', '', '', '', 0, 'MP3', 128])
    expect(parse(JSON.stringify({ favourites: [station], recents: [station], last: station })).favourites).toEqual([station])
  })
})

describe('titles and pictures', () => {
  it('discards placeholders', () => {
    for (const text of ['-', ' - ', 'Unknown', 'unknown - unknown', '']) expect(clean(text)).toBe('')
    expect(clean('Mecano -  Hijo de la Luna')).toBe('Mecano - Hijo de la Luna')
  })
  it('reads the right mount', () => {
    const status = { icestats: { source: [{ listenurl: 'http://h:8000/other', title: 'no' }, { listenurl: 'http://h:8000/live', title: 'yes' }] } }
    expect(titleFrom(status, '/live')).toBe('yes')
    expect(titleFrom({ icestats: {} }, '/live')).toBeUndefined()
  })
  it('makes initials and stable colours', () => {
    expect([monogram('Cadena SER'), monogram('LOS40'), monogram('Radio Marbella'), monogram('')]).toEqual(['CS', 'L40', 'MA', '♪'])
    expect(tile('abc')).toEqual(tile('abc'))
  })
})

const data = new URL('../../public/data/', import.meta.url)
describe.runIf(existsSync(data))('published catalogue', () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(name, data), 'utf8'))
  it('has a full record for each row of the index, and all are secure', () => {
    const index = read('index.json')
    let count = 0
    const ids = new Set<string>()
    for (const [country, list] of Object.entries<[string][]>(index.countries)) {
      const pages = Array.from({ length: Math.ceil(list.length / index.pageSize) }, (_, page) => read(`c/${country}-${page}.json`) as Packed[]).flat()
      expect(pages.map((one) => one[1])).toEqual(list.map((one) => one[0]))
      for (const one of pages) {
        expect(one[0].length > 0 && !ids.has(one[0])).toBe(true)
        ids.add(one[0])
        expect(one.every((field) => typeof field === 'string' || typeof field === 'number')).toBe(true)
        expect(one[2]).toMatch(/^https:\/\//)
        expect(one[3]).toMatch(/^(https:\/\/|$)/)
        expect(one[4]).toMatch(/^(https?:\/\/|$)/)
      }
      count += pages.length
    }
    expect(count).toBe(read('home.json').count)
    expect(readdirSync(new URL('c/', data)).length).toBeGreaterThan(50)
  })
})
