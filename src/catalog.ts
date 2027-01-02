import type { Station } from './types'

/**
 * The catalogue is a set of static files made by tools/export_catalog.py:
 *  - data/home.json    networks and popular stations for the first screen
 *  - data/index.json   one light row per station, for searching and filtering
 *  - data/c/XX-n.json  full records, in pages of the size stated by the index
 */
export type Packed = [
  id: string, name: string, url: string, logo: string, home: string, region: string, city: string,
  language: string, tags: string, categories: number, codec: string, bitrate: number,
]

export interface HomeData {
  built: string
  count: number
  networks: Station[]
  europe: Station[]
  world: Station[]
}

interface IndexFile {
  pageSize: number
  places: string[]
  languages: string[]
  /** country → rows [name, region, city, language, tags, categories, popularity], most popular first */
  countries: Record<string, [string, number, number, number, string, number, number][]>
}

/** Light row with the texts ready for comparison. */
export interface Row {
  country: string
  position: number
  region: string
  city: string
  language: string
  categories: number
  popularity: number
  /** Words of the name, padded with spaces: " cadena ser " */
  name: string
  /** Name, place, language and tags. */
  text: string
}

export interface Query {
  text?: string
  country?: string
  region?: string
  language?: string
  category?: number
}

export const unpack = (country: string, packed: Packed): Station => ({
  id: packed[0], name: packed[1], url: packed[2], logo: packed[3], home: packed[4], country, region: packed[5], city: packed[6],
  language: packed[7], tags: packed[8] ? packed[8].split(',') : [], categories: packed[9], codec: packed[10], bitrate: packed[11],
})

/** Lower case, without accents, and only letters and digits separated by single spaces. */
export const fold = (text: string): string =>
  text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** "LOS40" also answers to "los 40", and "Rock FM" to "rockfm". */
export function nameWords(name: string): string {
  const plain = fold(name)
  const split = fold(name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{L})(\p{N})/gu, '$1 $2').replace(/(\p{N})(\p{L})/gu, '$1 $2'))
  const words = plain.split(' ')
  const pairs = words.slice(1).map((word, index) => words[index]! + word)
  return ` ${[...new Set([plain, split, ...pairs])].join(' ')} `
}

/** Directory languages are in English. These are the Spanish names listeners type. */
const LANGUAGE_ALIASES: Record<string, string> = {
  spanish: 'espanol castellano', catalan: 'catala', basque: 'euskera vasco', galician: 'gallego galego', english: 'ingles', french: 'frances',
  german: 'aleman', italian: 'italiano', portuguese: 'portugues', 'brazilian portuguese': 'portugues brasileno', dutch: 'holandes neerlandes',
  romanian: 'rumano', russian: 'ruso', ukrainian: 'ucraniano', polish: 'polaco', arabic: 'arabe', chinese: 'chino', mandarin: 'chino mandarin',
  japanese: 'japones', korean: 'coreano', greek: 'griego', turkish: 'turco', swedish: 'sueco', norwegian: 'noruego', danish: 'danes',
  finnish: 'fines finlandes', hungarian: 'hungaro', czech: 'checo', bulgarian: 'bulgaro', croatian: 'croata', serbian: 'serbio', hindi: 'hindi',
  swahili: 'suajili', hebrew: 'hebreo', persian: 'persa',
}

/** The Romanian of the app has no marks on its letters. */
const inStyle = (text: string, locale: string): string => (locale === 'ro' ? text.normalize('NFD').replace(/\p{Mn}/gu, '') : text)

export function countryName(code: string, locale: string): string {
  try {
    return inStyle(new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code, locale)
  } catch {
    return code
  }
}

const LANGUAGE_CODES: Record<string, string> = { spanish: 'es', catalan: 'ca', basque: 'eu', galician: 'gl', english: 'en', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', 'brazilian portuguese': 'pt-BR', dutch: 'nl', romanian: 'ro', russian: 'ru', ukrainian: 'uk', polish: 'pl', arabic: 'ar', chinese: 'zh', japanese: 'ja', korean: 'ko', greek: 'el', turkish: 'tr', swedish: 'sv', norwegian: 'no', danish: 'da', finnish: 'fi', hungarian: 'hu', czech: 'cs', slovak: 'sk', slovenian: 'sl', bulgarian: 'bg', croatian: 'hr', serbian: 'sr', hindi: 'hi', swahili: 'sw', hebrew: 'he', persian: 'fa', indonesian: 'id', thai: 'th', vietnamese: 'vi', estonian: 'et', latvian: 'lv', lithuanian: 'lt' }

export function languageName(name: string, locale: string): string {
  const code = LANGUAGE_CODES[name]
  const text = inStyle((code && new Intl.DisplayNames([locale], { type: 'language' }).of(code)) || name, locale)
  return text[0]!.toUpperCase() + text.slice(1)
}

export const flag = (code: string): string =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((letter) => 127397 + letter.charCodeAt(0))) : '🌐'

export function rowsFrom(file: IndexFile): Row[] {
  const rows: Row[] = []
  for (const [country, list] of Object.entries(file.countries)) {
    list.forEach(([name, region, city, language, tags, categories, popularity], position) => {
      const place = [file.places[region]!, file.places[city]!]
      const spoken = file.languages[language]!
      const aliases = spoken.split(',').map((one) => LANGUAGE_ALIASES[one] ?? '').join(' ')
      const words = nameWords(name)
      rows.push({
        country, position, region: place[0]!, city: place[1]!, language: spoken, categories, popularity,
        name: words, text: `${words}${fold([...place, spoken, aliases, tags].join(' '))} `,
      })
    })
  }
  return rows.sort((a, b) => b.popularity - a.popularity)
}

/**
 * Every typed word must begin a word of the name, place, language, genre or country.
 * Matches in the name go first, then the preferred country, then the most used.
 */
export function search(rows: Row[], query: Query, preferred: string, locale = 'es'): Row[] {
  const words = fold(query.text ?? '').split(' ').filter(Boolean).slice(0, 8)
  const known = new Map<string, string>()
  const remembered = (key: string, write: () => string): string => {
    let text = known.get(key)
    if (text === undefined) known.set(key, text = ` ${fold(write())} `)
    return text
  }
  const locales = [...new Set(['es', 'en', locale])]
  const countryText = (code: string) => remembered(code, () => locales.map((one) => countryName(code, one)).join(' '))
  // The rows already have the languages in Spanish and English.
  const languageText = (names: string) => (locales.length < 3 ? '' : remembered(names, () => names.split(',').filter(Boolean).map((one) => languageName(one, locale)).join(' ')))
  const ranked: [Row[], Row[], Row[], Row[]] = [[], [], [], []]
  for (const row of rows) {
    if (query.country && row.country !== query.country) continue
    if (query.region !== undefined && row.region !== query.region) continue
    if (query.category !== undefined && !(row.categories & (1 << query.category))) continue
    if (query.language && !row.language.split(',').includes(query.language)) continue
    if (!words.every((word) => row.text.includes(` ${word}`) || countryText(row.country).includes(` ${word}`) || languageText(row.language).includes(` ${word}`))) continue
    const inName = words.every((word) => row.name.includes(` ${word}`))
    ranked[(inName ? 0 : 2) + (row.country === preferred ? 0 : 1) as 0 | 1 | 2 | 3].push(row)
  }
  return ranked.flat()
}

// ---- Files

const root = import.meta.env.BASE_URL
const memory = new Map<string, Promise<unknown>>()

export function load<T>(path: string): Promise<T> {
  let file = memory.get(path) as Promise<T> | undefined
  if (!file) {
    file = fetch(`${root}data/${path}`).then((response) => {
      if (!response.ok) throw new Error(`${path}: ${response.status}`)
      return response.json() as Promise<T>
    })
    file.catch(() => memory.delete(path))
    memory.set(path, file)
  }
  return file
}

export const loadHome = (): Promise<HomeData> => load<HomeData>('home.json')

let index: Promise<{ rows: Row[]; pageSize: number }> | undefined
export function loadIndex(): Promise<{ rows: Row[]; pageSize: number }> {
  index ??= load<IndexFile>('index.json').then((file) => {
    memory.delete('index.json')
    return { rows: rowsFrom(file), pageSize: file.pageSize }
  })
  index.catch(() => (index = undefined))
  return index
}

/** Full records of some rows, in the same order. */
export async function details(rows: Row[]): Promise<Station[]> {
  const { pageSize } = await loadIndex()
  return Promise.all(rows.map(async (row) => {
    const page = await load<Packed[]>(`c/${row.country}-${Math.floor(row.position / pageSize)}.json`)
    return unpack(row.country, page[row.position % pageSize]!)
  }))
}

/** The WhatsApp, Telegram or web chat that a station shows on its website. */
export const chatOf = async (id: string): Promise<string | undefined> => {
  const chat = (await load<Record<string, string>>('chats.json'))[id]
  return chat?.startsWith('https://') ? chat : undefined
}

/** The most played stations of a country, without loading the whole index. */
export const loadPopular = async (country: string): Promise<Station[]> =>
  (await load<Packed[]>(`c/${country}-0.json`)).slice(0, 20).map((packed) => unpack(country, packed))

/**
 * Asks the public directory for the current address of a station that fails.
 * Sends the identifier of that station and, if that gives nothing new, its name and country.
 */
export async function currentAddress(id: string, failing?: Station): Promise<string | undefined> {
  if (id.startsWith('network-')) return undefined
  const secure = (address?: string) => address?.replace(/^http:/, 'https:')
  for (const host of ['de1', 'fi1']) {
    try {
      const response = await fetch(`https://${host}.api.radio-browser.info/json/stations/byuuid/${encodeURIComponent(id)}`, {
        signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', credentials: 'omit',
      })
      if (!response.ok) continue
      const [station] = (await response.json()) as { url_resolved?: string }[]
      const url = secure(station?.url_resolved)
      if (url?.startsWith('https://') && url !== failing?.url) return url
      return failing ? await otherLink(host, failing) : undefined
    } catch { /* try the other mirror */ }
  }
  return undefined
}

const site = (address: string): string => {
  try { return new URL(address).hostname.replace(/^www\./, '') } catch { return '' }
}

/** A second stream of the same station: same name, same country and same website. */
async function otherLink(host: string, station: Station): Promise<string | undefined> {
  const home = site(station.home)
  if (!home) return undefined
  const query = new URLSearchParams({ name: station.name.replace(/ · \d+ kbps$/, ''), nameExact: 'true', countrycode: station.country, is_https: 'true', hidebroken: 'true', order: 'bitrate', reverse: 'true', limit: '10' })
  const response = await fetch(`https://${host}.api.radio-browser.info/json/stations/search?${query}`, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', credentials: 'omit' })
  if (!response.ok) return undefined
  const found = (await response.json()) as { url_resolved: string; homepage: string }[]
  return found.find((one) => site(one.homepage) === home && one.url_resolved?.startsWith('https://') && one.url_resolved !== station.url)?.url_resolved
}

/** Hosts that insert their own adverts before the station or serve pictures that are not of the station. */
const FOREIGN_LOGOS = ['facebook.com', 'fbcdn.net', 'fbsbx.com', 'twimg.com', 'gstatic.com', 'google.com', 'googleusercontent.com', 'googleapis.com', 'ui-avatars.com', 'tunein.com', 'mytuner.mobi', 'onlineradiobox.com', 'mzstatic.com', 'yimg.com', 'bing.com', 'bing.net', 'duckduckgo.com', 'instagram.com', 'cdninstagram.com']

interface DirectoryRecord { stationuuid: string; name: string; url_resolved: string; homepage: string; favicon: string; countrycode: string; language: string; tags: string; codec: string; bitrate: number }

export function fromDirectory(record: DirectoryRecord): Station | undefined {
  const name = record.name.replace(/\s+/g, ' ').trim()
  // This site is secure, and a secure page can only play secure addresses.
  if (!name || !record.url_resolved?.startsWith('https://') || /OGG|FLV|H\.264/i.test(record.codec)) return undefined
  let logo = ''
  try {
    const url = new URL(record.favicon)
    if (url.protocol === 'https:' && !FOREIGN_LOGOS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) logo = url.href
  } catch { /* without logo */ }
  return {
    id: record.stationuuid, name: name.slice(0, 80), url: record.url_resolved, logo, home: /^https?:\/\//.test(record.homepage) ? record.homepage : '',
    country: /^[A-Z]{2}$/.test(record.countrycode) ? record.countrycode : '', region: '', city: '', language: record.language, tags: record.tags.split(',').filter(Boolean).slice(0, 4),
    categories: 0, codec: record.codec, bitrate: record.bitrate,
  }
}

/** Live search in the public directory, for stations that are not in the checked catalogue. Sends the words typed. */
export async function searchDirectory(text: string): Promise<Station[]> {
  const query = new URLSearchParams({ name: text, is_https: 'true', hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: '60' })
  for (const host of ['de1', 'fi1']) {
    try {
      const response = await fetch(`https://${host}.api.radio-browser.info/json/stations/search?${query}`, { signal: AbortSignal.timeout(10_000), referrerPolicy: 'no-referrer', credentials: 'omit' })
      if (response.ok) return ((await response.json()) as DirectoryRecord[]).flatMap((record) => fromDirectory(record) ?? [])
    } catch { /* try the other mirror */ }
  }
  throw new Error('directory')
}

export const EUROPE = new Set('AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK'.split(' '))
