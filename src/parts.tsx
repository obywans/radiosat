import { useEffect, useRef, useState, type ReactNode } from 'react'
import { goBack, player, showPlayer, useLibrary, useLoad, usePlayer, useText, type Loaded } from './app'
import { brokenLogos } from './artwork'
import { countryName, details, flag, type Row } from './catalog'
import { useWorld } from './GlobeCanvas'
import { draftMap, locate } from './globe'
import { Icon, type IconName } from './icons'
import { toggleFavourite } from './library'
import { isActive } from './player'
import type { Station } from './types'

export function Artwork({ station, size }: { station: Station; size?: 'small' | 'large' }) {
  const { logos } = useLibrary()
  const [broken, setBroken] = useState('')
  const [shape, setShape] = useState('')
  const usable = logos && station.logo && station.logo !== broken && !brokenLogos.has(station.logo)
  // A favicon of 16 or 32 points looks worse than the map.
  const discard = () => { brokenLogos.add(station.logo); setBroken(station.logo) }
  return (
    <span className={`artwork ${size ?? ''}`} aria-hidden="true">
      {usable ? (
        <img src={station.logo} alt="" className={shape} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={discard}
          onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => {
            const vector = /\.svg/i.test(station.logo)
            if (width < 48 && !vector) return discard()
            // Square icons fill the picture. The rest keep a white margin.
            setShape(vector || Math.abs(width / height - 1) > 0.08 ? 'framed' : size === 'large' && width < 120 ? 'tiny' : '')
          }} />
      ) : <PlaceMap station={station} points={size === 'large' ? 160 : 56} />}
    </span>
  )
}

function PlaceMap({ station, points }: { station: Station; points: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useWorld()
  const { country, city } = station
  useEffect(() => {
    const context = canvas.current!.getContext('2d')!
    const side = points * Math.min(devicePixelRatio || 1, 3)
    canvas.current!.width = canvas.current!.height = side
    draftMap(context, side, world, world && locate({ country, city }, world))
  }, [world, country, city, points])
  return <canvas ref={canvas} />
}

export const Bars = () => <span className="bars" aria-hidden="true"><i /><i /><i /></span>

export function usePlace(): (station: Station) => string {
  const { language } = useLibrary()
  return (station) => {
    const place = [station.city, station.region].filter(Boolean)
    const near = place[0] === place[1] ? place.slice(0, 1) : place
    return [`${flag(station.country)} ${near.length ? near.join(', ') : countryName(station.country, language)}`, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' · ')
  }
}

export function Star({ station, heart = false }: { station: Station; heart?: boolean }) {
  const text = useText()
  const saved = useLibrary().favourites.some((one) => one.id === station.id)
  return (
    <button className={`icon-button star ${saved ? 'on' : ''}`} aria-pressed={saved} aria-label={`${text('addFavourite')}: ${station.name}`} onClick={() => toggleFavourite(station)}>
      <Icon name={heart ? (saved ? 'heart' : 'heartEmpty') : saved ? 'star' : 'starEmpty'} size={heart ? 30 : 24} />
    </button>
  )
}

export function StationRow({ station, queue, children }: { station: Station; queue: Station[]; children?: ReactNode }) {
  const text = useText()
  const place = usePlace()
  const { station: current, status } = usePlayer()
  const chosen = current?.id === station.id
  const active = chosen && isActive(status)
  return (
    <li className={`row ${chosen ? 'chosen' : ''}`}>
      <button className="row-main" onClick={() => { if (active) return player.pause(); player.play(station, queue); showPlayer() }} aria-label={`${active ? text('pause') : text('play')}: ${station.name} ${place(station)}`}>
        <Artwork station={station} />
        <span className="row-text"><strong>{station.name}</strong><small>{place(station)}</small></span>
        {active && <Bars />}
      </button>
      {children ?? <Star station={station} />}
    </li>
  )
}

export const StationList = ({ stations }: { stations: Station[] }) => (
  <ul className="rows">{stations.map((station) => <StationRow key={station.id} station={station} queue={stations} />)}</ul>
)

const PAGE = 40

/** Loads the full records of long lists little by little, as the listener scrolls. */
export function RowList({ rows }: { rows: Row[] }) {
  const [limit, setLimit] = useState(PAGE)
  const [shown, setShown] = useState<{ rows: Row[]; stations: Station[] }>()
  const [failure, setFailure] = useState<() => void>()
  const [attempt, setAttempt] = useState(0)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => setLimit(PAGE), [rows])
  useEffect(() => {
    let wanted = true
    details(rows.slice(0, limit)).then(
      (stations) => { if (wanted) { setShown({ rows, stations }); setFailure(undefined) } },
      () => wanted && setFailure(() => () => setAttempt((count) => count + 1)),
    )
    return () => { wanted = false }
  }, [rows, limit, attempt])
  useEffect(() => {
    const target = end.current
    if (!target || !shown || shown.rows !== rows || shown.stations.length >= rows.length) return
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) setLimit(shown.stations.length + PAGE) }, { rootMargin: '600px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [shown, rows])

  if (failure) return <Failure retry={failure} />
  if (!shown) return <Skeleton />
  return <><StationList stations={shown.stations} /><div ref={end} /></>
}

export function Shelf({ title, stations, more, wide }: { title: string; stations: Station[]; more?: string; wide?: boolean }) {
  const text = useText()
  const { station: current, status } = usePlayer()
  if (!stations.length) return null
  return (
    <section className={`shelf ${wide ? 'wide' : ''}`}>
      <header><h2>{title}</h2>{more && <a href={more} aria-label={`${text('seeAll')}: ${title}`}>{text('seeAll')}</a>}</header>
      <ul>
        {stations.map((station) => {
          const active = current?.id === station.id && isActive(status)
          return (
            <li key={station.id}>
              <button className={`poster ${active ? 'on' : ''}`} onClick={() => { if (active) return player.pause(); player.play(station, stations); showPlayer() }} aria-label={`${active ? text('pause') : text('play')}: ${station.name}`}>
                <Artwork station={station} size="large" />
                <span className="poster-name">{active && <Bars />}{station.name}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function Page({ title, back, action, children }: { title: string; back?: boolean; action?: ReactNode; children: ReactNode }) {
  const text = useText()
  useEffect(() => { document.title = title === 'RadioSat' ? title : `${title} · RadioSat` }, [title])
  return (
    <>
      <header className="page-header">
        {back && <button className="icon-button back" onClick={goBack} aria-label={text('back')}><Icon name="back" /></button>}
        <h1>{title}</h1>
        {action}
      </header>
      {children}
    </>
  )
}

export const Skeleton = () => {
  const text = useText()
  return <div className="skeleton" role="status" aria-label={text('loading')}>{Array.from({ length: 8 }, (_, index) => <span key={index} />)}</div>
}

export function Failure({ retry }: { retry: () => void }) {
  const text = useText()
  return <div className="empty" role="alert"><p>{text('loadFailed')}</p><button className="pill" onClick={retry}>{text('retry')}</button></div>
}

export const Empty = ({ icon, title, hint }: { icon: IconName; title: string; hint: string }) => (
  <div className="empty"><Icon name={icon} size={40} /><p>{title}</p><small>{hint}</small></div>
)

export function Ready<T>({ load, keys, children }: { load: () => Promise<T>; keys: unknown[]; children: (value: T) => ReactNode }) {
  const loaded: Loaded<T> = useLoad(load, keys)
  if (loaded.state === 'loading') return <Skeleton />
  if (loaded.state === 'failed') return <Failure retry={loaded.retry} />
  return children(loaded.value)
}

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [value: string, name: string][] }) {
  return (
    <label className={`select ${value ? 'on' : ''}`}>
      <span className="visually-hidden">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>
      <Icon name="down" size={12} />
    </label>
  )
}
