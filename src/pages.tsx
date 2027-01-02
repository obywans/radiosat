import { Globe, HORIZON, WHOLE, signalOf, useWorld } from './GlobeCanvas'
import { coordinates, locate, nearestCountry } from './globe'
import { useCallback, useDeferredValue, useMemo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { href, player, useLibrary, useLive, useLoad, usePlayer, useText } from './app'
import { EUROPE, countryName, details, flag, fold, languageName, loadHome, loadIndex, search, searchDirectory, type Row } from './catalog'
import { Exit } from './Exit'
import { clearLog, isStandalone, logLines, report, subscribeLog } from './diagnostics'
import { categoryNames, loadLanguage } from './i18n'
import { Icon } from './icons'
import { backup, clearRecents, getLibrary, moveFavourite, restoreBackup, update } from './library'
import { LANGUAGES, readPhone } from './phone'
import { isActive } from './player'
import { Empty, Page, Ready, RowList, Select, Shelf, StationList, Star, StationRow } from './parts'
import type { Appearance, Language } from './types'

const rowsOf = async (): Promise<Row[]> => (await loadIndex()).rows
const sorted = (codes: string[], language: Language) => codes.map((code): [string, string] => [code, countryName(code, language)]).sort((a, b) => a[1].localeCompare(b[1], language))
const isIPhone = /iPhone|iPad|iPod/.test(navigator.userAgent)

// ---- Home

export function Home() {
  const text = useText()
  const { favourites, recents, country, region, language } = useLibrary()
  const [query, setQuery] = useState(NO_SEARCH)
  const searching = fold(query.words).trim() !== ''
  // The best results are at the top. Chrome returns a promise from scrollTo, and React would take it as a cleanup.
  useLayoutEffect(() => { scrollTo(0, 0) }, [query.words])
  // An empty field also removes the filters, because they are no longer on screen.
  const field = <SearchField value={query.words} onChange={(words) => setQuery(words ? { ...query, words } : NO_SEARCH)} label={text('searchHint')} />
  if (searching) return (
    <>
      <Stage field={field} searching />
      <Ready load={rowsOf} keys={[]}>{(rows) => <SearchResults rows={rows} query={query} change={(part) => setQuery({ ...query, ...part })} />}</Ready>
    </>
  )
  return (
    <>
      <Stage field={field} />
      {isIPhone && !isStandalone() && (
        <a className="notice" href={href('install')}><Icon name="share" size={28} /><span><strong>{text('installShort')}</strong><small>{text('installHint')}</small></span><Icon name="forward" size={16} /></a>
      )}
      <Shelf title={text('favourites')} stations={favourites.slice(0, 20)} more={href('favourites')} wide />
      <Ready load={loadHome} keys={[]}>
        {(home) => (
          <>
            {country === 'ES' && <Shelf title={text('national')} stations={home.networks} more={href('country', 'ES')} />}
            {country !== 'ES' && <Popular country={country} />}
            {region ? <Popular country={country} region={region} /> : <RegionNotice country={country} />}
            <Shelf title={text('recents')} stations={recents.slice(0, 20)} more={href('recents')} />
            <section className="block"><header><h2>{text('categories')}</h2><a href={href('categories')}>{text('seeAll')}</a></header><CategoryGrid limit={6} /></section>
            <Shelf title={text('europe')} stations={home.europe} more={href('countries')} />
            <Shelf title={text('world')} stations={home.world} more={href('countries')} />
            <p className="footnote">{text('checked', new Date(home.built).toLocaleDateString(language, { dateStyle: 'long' }))}</p>
          </>
        )}
      </Ready>
    </>
  )
}

/** The size of a title depends on its longest word, so that it fills the screen without breaking. */
export function titleSize(name: string): { fontSize: string } {
  const longest = Math.max(7, ...name.split(/\s+/).map((word) => word.length))
  return { fontSize: `min(${(100 / longest).toFixed(1)}vw, ${name.length > 28 ? 2 : name.length > 16 ? 2.7 : 3.5}rem)` }
}

/** Red light and the number of apps open now. Without a connection it is not shown. */
function LiveBadge() {
  const text = useText()
  const { language } = useLibrary()
  const count = useLive()
  if (!count) return null
  const figure = count.toLocaleString(language)
  return (
    <p className="live" role="img" aria-label={count === 1 ? text('liveOne') : text('liveMany', figure)}>
      <i />LIVE <b>{figure}</b>
    </p>
  )
}

/** Opening shot: the night side of the Earth, over the place of the station. During a search only its bar stays. */
function Stage({ field, searching = false }: { field: ReactNode; searching?: boolean }) {
  const text = useText()
  const { language } = useLibrary()
  const { station, status } = usePlayer()
  const world = useWorld()
  const home = useLoad(loadHome, [])
  const stage = useRef<HTMLElement>(null)
  // Its controls replace the small player while they are on screen.
  useEffect(() => {
    if (compact) return
    const root = document.documentElement
    const observer = new IntersectionObserver(([entry]) => root.toggleAttribute('data-stage', !!entry?.isIntersecting), { rootMargin: '-45% 0px 0px' })
    observer.observe(stage.current!)
    return () => { observer.disconnect(); root.removeAttribute('data-stage') }
  }, [])
  useEffect(() => { document.title = 'RadioSat' }, [])
  const compact = searching
  const point = world && station && locate(station, world)
  const active = isActive(status)
  const place = station && [station.city || station.region, countryName(station.country, language)].filter(Boolean).join(', ')
  return (
    <section className={`stage ${compact ? 'searching' : ''}`} ref={stage}>
      {!compact && <Globe world={world} shot={HORIZON} station={station} signal={signalOf(status)} />}
      <header className="stage-bar">
        <h1>RadioSat</h1>
        <LiveBadge />
        <a className="icon-button glass" href={href('settings')} aria-label={text('settings')}><Icon name="settings" /></a>
        <Exit />
      </header>
      {field}
      {!compact && <div className="stage-title">
        {station ? (
          <>
            <p className={`eyebrow ${status === 'playing' ? 'on' : ''}`}>{text(status === 'playing' ? 'liveFrom' : active ? 'tuning' : 'lastSignal')} {place}</p>
            <h2 style={titleSize(station.name)}>{station.name}</h2>
            {point && <p className="telemetry">{coordinates(point, language, text('compass'))}</p>}
            <div className="stage-actions">
              <button className="play" onClick={() => player.toggle()} aria-label={text(active ? 'pause' : 'play')}><Icon name={active ? 'pause' : 'play'} size={32} /></button>
              <a className="pill glass" href={href('player')}>{text('player')}</a>
              <Star station={station} />
            </div>
          </>
        ) : (
          <>
            {home.state === 'ready' && <h2 className="tagline">{text('tagline', home.value.count.toLocaleString(language))}</h2>}
            <div className="stage-actions"><a className="pill strong" href={href('explore')}>{text('exploreWorld')}</a></div>
          </>
        )}
      </div>}
    </section>
  )
}

function RegionNotice({ country }: { country: string }) {
  const text = useText()
  const rows = useLoad(rowsOf, [])
  if (rows.state !== 'ready' || !rows.value.some((row) => row.country === country && row.region)) return null
  return <a className="notice" href={href('settings')}><Icon name="pin" size={28} /><span><strong>{text('chooseRegion')}</strong><small>{text('chooseRegionHint')}</small></span><Icon name="forward" size={16} /></a>
}

function Popular({ country, region }: { country: string; region?: string }) {
  const text = useText()
  const { language } = useLibrary()
  const load = async () => details(search(await rowsOf(), { country, ...(region ? { region } : {}) }, country).slice(0, 20))
  return (
    <Ready load={load} keys={[country, region]}>
      {(stations) => <Shelf title={region ? text('near', region) : text('popularIn', countryName(country, language))} stations={stations} more={href('country', country, ...(region ? [region] : []))} />}
    </Ready>
  )
}

function CategoryGrid({ limit }: { limit?: number }) {
  const { language } = useLibrary()
  return (
    <ul className="categories">
      {categoryNames(language).slice(0, limit).map((name, index) => {
        return <li key={name}><a href={href('category', String(index))}>{name}</a></li>
      })}
    </ul>
  )
}

// ---- Explore

export function Explore() {
  const text = useText()
  const { language, country } = useLibrary()
  return (
    <Page title={text('explore')}>
      <Ready load={rowsOf} keys={[]}>{(rows) => <Atlas rows={rows} />}</Ready>
      <section className="block"><header><h2>{text('countries')}</h2><a href={href('countries')}>{text('seeAll')}</a></header>
        <Ready load={rowsOf} keys={[]}>{(rows) => <CountryLinks codes={[...new Set([country, 'ES', ...topCountries(rows)])].slice(0, 8)} rows={rows} language={language} />}</Ready>
      </section>
      <section className="block"><header><h2>{text('categories')}</h2></header><CategoryGrid /></section>
    </Page>
  )
}

/** A globe that turns with the finger. Touching a place chooses its country. */
function Atlas({ rows }: { rows: Row[] }) {
  const text = useText()
  const { language, country } = useLibrary()
  const world = useWorld()
  const [code, setCode] = useState(country)
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of rows) map.set(row.country, (map.get(row.country) ?? 0) + 1)
    return map
  }, [rows])
  const choose = useCallback((point: [number, number]) => { if (world) setCode(nearestCountry(point, world)) }, [world])
  return (
    <section className="atlas">
      <Globe world={world} shot={WHOLE} focus={world?.countries[code]} signal="live" onPlace={choose} />
      <a href={href('country', code)}>
        <span role="status"><strong>{countryName(code, language)}</strong><small>{text('results', (counts.get(code) ?? 0).toLocaleString(language))}</small></span>
        <span className="pill strong">{text('listenHere')}</span>
      </a>
      <p className="footnote">{text('turnGlobe')}</p>
    </section>
  )
}

function topCountries(rows: Row[]): string[] {
  const seen = new Set<string>()
  for (const row of rows) if (EUROPE.has(row.country)) seen.add(row.country)
  return [...seen]
}

function CountryLinks({ codes, rows, language }: { codes: string[]; rows: Row[]; language: Language }) {
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of rows) map.set(row.country, (map.get(row.country) ?? 0) + 1)
    return map
  }, [rows])
  return (
    <ul className="links">
      {codes.filter((code) => counts.has(code)).map((code) => (
        <li key={code}><a href={href('country', code)}><span aria-hidden="true">{flag(code)}</span><strong>{countryName(code, language)}</strong><small>{counts.get(code)!.toLocaleString(language)}</small><Icon name="forward" size={14} /></a></li>
      ))}
    </ul>
  )
}

export function Countries() {
  const text = useText()
  const { language } = useLibrary()
  const [filter, setFilter] = useState('')
  return (
    <Page title={text('countries')} back>
      <SearchField value={filter} onChange={setFilter} label={text('filterCountries')} />
      <Ready load={rowsOf} keys={[]}>
        {(rows) => {
          const all = sorted([...new Set(rows.map((row) => row.country))].filter(Boolean), language).filter(([, name]) => fold(name).includes(fold(filter)))
          const groups = [[text('europe'), all.filter(([code]) => EUROPE.has(code))], [text('world'), all.filter(([code]) => !EUROPE.has(code))]] as const
          return groups.map(([title, list]) => list.length > 0 && (
            <section className="block" key={title}><header><h2>{title}</h2></header><CountryLinks codes={list.map(([code]) => code)} rows={rows} language={language} /></section>
          ))
        }}
      </Ready>
    </Page>
  )
}

export function Country({ code, region }: { code: string; region: string }) {
  const { language } = useLibrary()
  return <Page title={`${flag(code)} ${countryName(code, language)}`} back><Ready load={rowsOf} keys={[]}>{(rows) => <CountryStations rows={rows} code={code} region={region} />}</Ready></Page>
}

function CountryStations({ rows, code, region }: { rows: Row[]; code: string; region: string }) {
  const text = useText()
  const { language } = useLibrary()
  const [category, setCategory] = useState('')
  const all = useMemo(() => search(rows, { country: code }, code), [rows, code])
  const regions = useMemo(() => [...new Set(all.map((row) => row.region))].filter(Boolean).sort((a, b) => a.localeCompare(b, language)), [all, language])
  const list = useMemo(() => all.filter((row) => (!region || row.region === region) && (!category || row.categories & (1 << Number(category)))), [all, region, category])
  return (
    <>
      <div className="filters">
        {regions.length > 1 && <Select label={text('region')} value={region} onChange={(value) => location.replace(href('country', code, ...(value ? [value] : [])))} options={[['', text('allRegions')], ...regions.map((one): [string, string] => [one, one])]} />}
        <Select label={text('genre')} value={category} onChange={setCategory} options={[['', text('allGenres')], ...categoryNames(language).map((name, index): [string, string] => [String(index), name])]} />
      </div>
      <Results rows={list} />
    </>
  )
}

export const Categories = () => <Page title={useText()('categories')} back><CategoryGrid /></Page>

export function Category({ index }: { index: number }) {
  const text = useText()
  const { language, country } = useLibrary()
  const [everywhere, setEverywhere] = useState(false)
  return (
    <Page title={categoryNames(language)[index] ?? text('categories')} back>
      <div className="segments" role="group" aria-label={text('country')}>
        <button aria-pressed={!everywhere} onClick={() => setEverywhere(false)}>{text('onlyIn', countryName(country, language))}</button>
        <button aria-pressed={everywhere} onClick={() => setEverywhere(true)}>{text('everywhere')}</button>
      </div>
      <Ready load={rowsOf} keys={[]}>{(rows) => <Filtered rows={rows} category={index} country={everywhere ? '' : country} />}</Ready>
    </Page>
  )
}

function Filtered({ rows, category, country }: { rows: Row[]; category: number; country: string }) {
  return <Results rows={useMemo(() => search(rows, { category, ...(country ? { country } : {}) }, country), [rows, category, country])} />
}

function Results({ rows }: { rows: Row[] }) {
  const text = useText()
  const { language } = useLibrary()
  if (!rows.length) return <Empty icon="search" title={text('noResults')} hint={text('noResultsHint')} />
  return <><p className="count" role="status">{rows.length === 1 ? text('oneResult') : text('results', rows.length.toLocaleString(language))}</p><RowList rows={rows} /></>
}

// ---- Search

function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const text = useText()
  return (
    <form className="search-field" role="search" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
      <Icon name="search" size={20} />
      <input type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={label} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
      {value && <button type="button" aria-label={text('clear')} onClick={() => onChange('')}><Icon name="clear" size={20} /></button>}
    </form>
  )
}

const NO_SEARCH = { words: '', country: '', spoken: '', category: '' }
/** Survives a visit to another screen. */
let lastSearch = NO_SEARCH

export function Search() {
  const text = useText()
  const [query, setQuery] = useState(lastSearch)
  const change = (part: Partial<typeof lastSearch>) => setQuery((lastSearch = { ...query, ...part }))
  return (
    <Page title={text('search')}>
      <SearchField value={query.words} onChange={(words) => change({ words })} label={text('searchHint')} />
      <Ready load={rowsOf} keys={[]}>{(rows) => <SearchResults rows={rows} query={query} change={change} />}</Ready>
    </Page>
  )
}

function SearchResults({ rows, query, change }: { rows: Row[]; query: typeof lastSearch; change: (part: Partial<typeof lastSearch>) => void }) {
  const text = useText()
  const { language, country } = useLibrary()
  const words = useDeferredValue(query.words)
  const { country: chosen, spoken, category } = query
  const countries = useMemo(() => sorted([...new Set(rows.map((row) => row.country))].filter(Boolean), language), [rows, language])
  const languages = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows) for (const one of row.language.split(',')) if (one) counts.set(one, (counts.get(one) ?? 0) + 1)
    return [...counts].filter(([, count]) => count >= 3).map(([name]) => name).sort()
  }, [rows])
  const found = useMemo(
    () => search(rows, { text: words, ...(chosen && { country: chosen }), ...(spoken && { language: spoken }), ...(category && { category: Number(category) }) }, country, language),
    [rows, words, chosen, spoken, category, country, language],
  )
  return (
    <>
      <div className="filters">
        <Select label={text('country')} value={chosen} onChange={(value) => change({ country: value })} options={[['', text('allCountries')], ...countries]} />
        <Select label={text('language')} value={spoken} onChange={(value) => change({ spoken: value })} options={[['', text('allLanguages')], ...languages.map((one): [string, string] => [one, languageName(one, language)])]} />
        <Select label={text('genre')} value={category} onChange={(value) => change({ category: value })} options={[['', text('allGenres')], ...categoryNames(language).map((name, index): [string, string] => [String(index), name])]} />
      </div>
      <Results rows={found} />
      {fold(words).length > 2 && <Directory key={words} words={words.trim()} known={rows} />}
    </>
  )
}



function Directory({ words, known }: { words: string; known: Row[] }) {
  const text = useText()
  const [asked, setAsked] = useState(false)
  const load = async () => {
    const [found, names] = [await searchDirectory(words), new Set(known.map((row) => `${row.country}${row.name}`))]
    return found.filter((station) => !names.has(`${station.country} ${fold(station.name)} `))
  }
  if (!asked) return <button className="pill wide" onClick={() => setAsked(true)}>{text('directory', words)}</button>
  return (
    <section className="block"><header><h2>{text('directoryTitle')}</h2></header><p className="footnote">{text('directoryHint')}</p>
      <Ready load={load} keys={[words]}>{(stations) => (stations.length ? <StationList stations={stations} /> : <Empty icon="search" title={text('directoryEmpty')} hint="" />)}</Ready>
    </section>
  )
}

// ---- Library

export function Favourites() {
  const text = useText()
  const { favourites } = useLibrary()
  const [sorting, setSorting] = useState(false)
  return (
    <Page title={text('favourites')} action={<a className="pill" href={href('recents')}><Icon name="recents" size={18} />{text('recents')}</a>}>
      {!favourites.length && <Empty icon="star" title={text('noFavourites')} hint={text('noFavouritesHint')} />}
      {favourites.length > 1 && <button className="pill" onClick={() => setSorting(!sorting)}>{text(sorting ? 'done' : 'edit')}</button>}
      {sorting ? (
        <ul className="rows">
          {favourites.map((station, index) => (
            <StationRow key={station.id} station={station} queue={favourites}>
              <button className="icon-button" disabled={index === 0} aria-label={`${text('moveUp')}: ${station.name}`} onClick={() => moveFavourite(station.id, -1)}><Icon name="up" size={20} /></button>
              <button className="icon-button" disabled={index === favourites.length - 1} aria-label={`${text('moveDown')}: ${station.name}`} onClick={() => moveFavourite(station.id, 1)}><Icon name="down" size={20} /></button>
            </StationRow>
          ))}
        </ul>
      ) : <StationList stations={favourites} />}
    </Page>
  )
}

export function Recents() {
  const text = useText()
  const { recents } = useLibrary()
  return (
    <Page title={text('recents')} back>
      {recents.length ? <><StationList stations={recents} /><button className="pill wide" onClick={clearRecents}>{text('clearRecents')}</button></> : <Empty icon="recents" title={text('noRecents')} hint={text('noRecentsHint')} />}
    </Page>
  )
}

// ---- Settings

/** An empty country or language follows the phone. */
interface Draft { country: string; region: string; language: Language | ''; appearance: Appearance; logos: boolean; live: boolean }

const savedSettings = (): Draft => {
  const { country, ownCountry, region, language, ownLanguage, appearance, logos, live } = getLibrary()
  return { country: ownCountry ? country : '', region, language: ownLanguage ? language : '', appearance, logos, live }
}

/** Changes wait here for the save button, also when the listener visits another screen. */
let draft: Partial<Draft> = {}

export function Settings() {
  const text = useText()
  const { language } = useLibrary()
  const [, redraw] = useState({})
  const [done, setDone] = useState(false)
  const phone = readPhone()
  const saved = savedSettings()
  const form: Draft = { ...saved, ...draft }
  const changed = (Object.keys(saved) as (keyof Draft)[]).some((key) => form[key] !== saved[key])
  const change = (part: Partial<Draft>) => { draft = { ...draft, ...part }; setDone(false); redraw({}) }
  const country = form.country || phone.country

  const save = async () => {
    const chosen = form.language || phone.language
    await loadLanguage(chosen)
    update({ country, ownCountry: !!form.country, region: form.region, language: chosen, ownLanguage: !!form.language, appearance: form.appearance, logos: form.logos, live: form.live })
    draft = {}
    setDone(true)
  }

  return (
    <Page title={text('settings')} back>
      <section className="settings">
        <Ready load={rowsOf} keys={[]}>
          {(rows) => {
            const regions = [...new Set(rows.filter((row) => row.country === country).map((row) => row.region))].filter(Boolean).sort((a, b) => a.localeCompare(b, language))
            return (
              <>
                <Line label={text('myCountry')} value={form.country} onChange={(value) => change({ country: value, region: (value || phone.country) === country ? form.region : '' })} options={[['', text('autoPhone', countryName(phone.country, language))], ...sorted([...new Set(rows.map((row) => row.country))].filter(Boolean), language)]} />
                {regions.length > 0 && <Line label={text('myRegion')} value={form.region} onChange={(value) => change({ region: value })} options={[['', text('none')], ...regions.map((one): [string, string] => [one, one])]} />}
              </>
            )
          }}
        </Ready>
        <Line label={text('appLanguage')} value={form.language} onChange={(value) => change({ language: value as Draft['language'] })} options={[['', text('autoPhone', LANGUAGES[phone.language])], ...Object.entries(LANGUAGES)]} />
        <p className="line hint">{text('autoHint')}</p>
        <Line label={text('appearance')} value={form.appearance} onChange={(value) => change({ appearance: value as Appearance })} options={[['auto', text('auto')], ['light', text('light')], ['dark', text('dark')]]} />
        <label className="line"><span>{text('logos')}<small>{text('logosHint')}</small></span><input type="checkbox" className="switch" checked={form.logos} onChange={(event) => change({ logos: event.target.checked })} /></label>
        <label className="line"><span>{text('liveCounter')}<small>{text('liveHint')}</small></span><input type="checkbox" className="switch" checked={form.live} onChange={(event) => change({ live: event.target.checked })} /></label>
      </section>
      <div className="save">
        <p role="status">{changed ? text('unsaved') : done ? text('saved') : ''}</p>
        <button onClick={() => void save()}>{text('save')}</button>
      </div>
      <Copy />
      <section className="settings">
        <a className="line" href={href('install')}><span>{text('install')}</span><Icon name="forward" size={14} /></a>
        <a className="line" href={href('diagnostics')}><span>{text('diagnostics')}</span><Icon name="forward" size={14} /></a>
        <a className="line" href="https://github.com/obywans/radiosat/blob/main/PRIVACY.md" target="_blank" rel="noreferrer"><span>{text('privacy')}</span><Icon name="forward" size={14} /></a>
        <a className="line" href="https://github.com/obywans/radiosat" target="_blank" rel="noreferrer"><span>{text('code')}</span><Icon name="forward" size={14} /></a>
      </section>
      <section className="prose"><h2>{text('about')}</h2><p>{text('aboutText')}</p><p>{text('sources')}</p><p className="footnote">RadioSat · {__BUILD__}</p></section>
    </Page>
  )
}

/** Saves the favourites in a file, and reads it again on another phone. */
function Copy() {
  const text = useText()
  const [done, setDone] = useState('')
  const save = async () => {
    const file = new File([backup()], 'radiosat.json', { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => undefined)
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name })
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }
  return (
    <section className="settings">
      <button className="line" onClick={() => void save()}><span>{text('backupSave')}</span></button>
      <label className="line file"><span>{text('backupLoad')}<small role="status">{done}</small></span>
        <input type="file" accept="application/json,.json" onChange={(event) => void event.target.files?.[0]?.text().then((content) => setDone(restoreBackup(content) ? text('done') : text('backupFailed')))} />
      </label>
    </section>
  )
}

const Line = ({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) => (
  <label className="line"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
)

export function Install() {
  const text = useText()
  return (
    <Page title={text('install')} back>
      <ol className="steps">{(['install1', 'install2', 'install3', 'install4', 'install5'] as const).map((key) => <li key={key}>{text(key)}</li>)}</ol>
      <p className="footnote">{text('installNote')}</p>
      <p className="footnote">{text('pauseNote')}</p>
    </Page>
  )
}

export function Diagnostics() {
  const text = useText()
  const { language } = useLibrary()
  const lines = useSyncExternalStore(subscribeLog, logLines)
  const [copied, setCopied] = useState(false)
  return (
    <Page title={text('diagnostics')} back>
      <p className="footnote">{text('diagnosticsHint')}</p>
      <div className="filters">
        <button className="pill strong" onClick={() => void navigator.clipboard.writeText(report()).then(() => setCopied(true))}>{text(copied ? 'copied' : 'copy')}</button>
        <button className="pill" onClick={() => { clearLog(); setCopied(false) }}>{text('clearLog')}</button>
      </div>
      <pre className="log">{lines.slice(-150).reverse().map(([when, event, detail]) => `${new Date(when).toLocaleTimeString(language)}  ${event}  ${detail}`).join('\n')}</pre>
    </Page>
  )
}
