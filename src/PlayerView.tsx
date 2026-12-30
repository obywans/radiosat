import { useEffect, useRef, useState } from 'react'
import { audio, goBack, href, player, useLibrary, usePlayer, useText } from './app'
import { countryName } from './catalog'
import { Globe, ORBIT, signalOf, useWorld } from './GlobeCanvas'
import { coordinates, locate } from './globe'
import { Icon } from './icons'
import { titleSize } from './pages'
import { Artwork, Bars, Star } from './parts'
import { isActive } from './player'

interface AirPlayAudio extends HTMLAudioElement { webkitShowPlaybackTargetPicker?: () => void }

/** iOS ignores the volume of a page: there it belongs to the buttons of the iPhone. */
const hasVolume = (() => {
  const probe = new Audio()
  probe.volume = 0.5
  return probe.volume === 0.5 && !/iPhone|iPad|iPod/.test(navigator.userAgent)
})()

function useAirPlay(): boolean {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    if (!(audio as AirPlayAudio).webkitShowPlaybackTargetPicker) return
    const change = (event: Event) => setAvailable((event as Event & { availability?: string }).availability === 'available')
    audio.addEventListener('webkitplaybacktargetavailabilitychanged', change)
    return () => audio.removeEventListener('webkitplaybacktargetavailabilitychanged', change)
  }, [])
  return available
}

export function MiniPlayer() {
  const text = useText()
  const { station, status, title } = usePlayer()
  if (!station) return null
  const active = isActive(status)
  return (
    <div className="mini">
      <a href={href('player')} aria-label={`${text('player')}: ${station.name}`}>
        <Artwork station={station} size="small" />
        <span className="row-text"><strong>{station.name}</strong><small>{title || text(status)}</small></span>
      </a>
      <button className="icon-button" onClick={() => player.toggle()} aria-label={text(active ? 'pause' : 'play')}><Icon name={active ? 'pause' : 'play'} size={28} /></button>
    </div>
  )
}

/** Time since the station began to sound: 00:12:34 */
function Clock({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setNow(Date.now()) }, 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return <>{[seconds / 3600, (seconds / 60) % 60, seconds % 60].map((part) => String(Math.floor(part)).padStart(2, '0')).join(':')}</>
}

export function FullPlayer() {
  const text = useText()
  const { language } = useLibrary()
  const { station, status, title, queue, since } = usePlayer()
  const world = useWorld()
  const airplay = useAirPlay()
  const [volume, setVolume] = useState(audio.volume)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => close.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') goBack() }
    addEventListener('keydown', escape)
    return () => removeEventListener('keydown', escape)
  }, [])
  useEffect(() => { if (!station) location.replace('#/') }, [station])
  if (!station) return null
  const active = isActive(status)
  const point = world && locate(station, world)
  const quality = [station.codec, station.bitrate ? `${station.bitrate} kbps` : ''].filter(Boolean).join(' ')
  const place = [station.city, station.region === station.city ? '' : station.region, countryName(station.country, language)].filter(Boolean).join(', ')
  return (
    <div className="player" role="dialog" aria-modal="true" aria-label={text('player')}>
      <Globe world={world} shot={ORBIT} station={station} signal={signalOf(status)} />
      <header>
        <button ref={close} className="icon-button glass" onClick={goBack} aria-label={text('close')}><Icon name="down" /></button>
        <Star station={station} />
      </header>
      <div className="player-body">
        <div className="player-text">
          <div className="player-id"><Artwork station={station} /><p>{place}</p></div>
          <h1 key={station.id} style={titleSize(station.name)}>{station.name}</h1>
          <p className="song" aria-live="polite">{title}</p>
          <p className={`status ${status}`} role="status">{status === 'playing' && <Bars />}{text(status)}</p>
        </div>
        <dl className="telemetry">
          {since > 0 && active && <div><dt>{text('onAir')}</dt><dd><Clock since={since} /></dd></div>}
          {point && <div><dt className="visually-hidden">GPS</dt><dd>{coordinates(point, language, text('compass'))}</dd></div>}
          {quality && <div><dt className="visually-hidden">Audio</dt><dd>{quality}</dd></div>}
        </dl>
        <div className="controls">
          <button className="icon-button" disabled={queue.length < 2} onClick={() => player.skip(-1)} aria-label={text('previous')}><Icon name="previous" size={36} /></button>
          <button className="play" onClick={() => player.toggle()} aria-label={text(active ? 'pause' : 'play')}><Icon name={active ? 'pause' : 'play'} size={44} /></button>
          <button className="icon-button" disabled={queue.length < 2} onClick={() => player.skip(1)} aria-label={text('next')}><Icon name="next" size={36} /></button>
        </div>
        {hasVolume && (
          <label className="volume"><Icon name="volume" size={20} /><span className="visually-hidden">{text('volume')}</span>
            <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => { audio.volume = Number(event.target.value); setVolume(audio.volume) }} />
          </label>
        )}
        <footer>
          {airplay && <button className="pill glass" onClick={() => (audio as AirPlayAudio).webkitShowPlaybackTargetPicker?.()}><Icon name="airplay" size={18} />{text('airplay')}</button>}
          {station.home && <a className="pill glass" href={station.home} target="_blank" rel="noreferrer">{text('website')}</a>}
        </footer>
      </div>
      <span className="bar top" aria-hidden="true" /><span className="bar bottom" aria-hidden="true" />
    </div>
  )
}
