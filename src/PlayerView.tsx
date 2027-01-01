import { useEffect, useRef, useState } from 'react'
import { audio, href, player, showStations, usePlayer, useText } from './app'
import { Earbuds } from './Earbuds'
import { Icon } from './icons'
import { Artwork, Bars, Select, Star } from './parts'
import { isActive } from './player'
import type { Station } from './types'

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

/** A radio set: the name, the picture, the dial and the three keys. */
export function FullPlayer() {
  const text = useText()
  const { station, status, title, queue } = usePlayer()
  const airplay = useAirPlay()
  const [volume, setVolume] = useState(audio.volume)
  const dialog = useRef<HTMLDivElement>(null)
  // The focus goes to the screen: on a button it would draw a ring at every start.
  useEffect(() => dialog.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') showStations() }
    addEventListener('keydown', escape)
    return () => removeEventListener('keydown', escape)
  }, [])
  useEffect(() => { if (!station) location.replace('#/') }, [station])
  if (!station) return null
  const active = isActive(status)
  const label = (one: Station) => [one.name, one.bitrate ? `${one.bitrate} kbps` : ''].filter(Boolean).join(' - ')
  const keys = [['favourites', 'star'], ['recents', 'recents'], ['explore', 'explore'], ['settings', 'settings']] as const
  return (
    <div className="player" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={text('player')}>
      <header>
        <button className="icon-button" onClick={showStations} aria-label={text('listenHere')}><Icon name="down" /></button>
        <h1>{station.name}</h1>
        <Star station={station} heart />
        <a className="icon-button" href={href('search')} aria-label={text('search')}><Icon name="search" size={30} /></a>
      </header>
      <div className="player-body">
        <div className="player-art"><Earbuds playing={status === 'playing'} /></div>
        <p className="song" aria-live="polite">{title}</p>
        <p className={`status ${status}`} role="status">{status === 'playing' && <Bars />}{text(status)}</p>
        <div className="tuner">
          <Select label={text('listenHere')} value={station.id} options={queue.map((one): [string, string] => [one.id, label(one)])}
            onChange={(id) => { const one = queue.find((other) => other.id === id); if (one) player.play(one, queue) }} />
        </div>
        <nav className="player-keys">
          {airplay && <button onClick={() => (audio as AirPlayAudio).webkitShowPlaybackTargetPicker?.()} aria-label={text('airplay')}><Icon name="airplay" /></button>}
          {keys.map(([name, icon]) => <a key={name} href={href(name)} aria-label={text(name)}><Icon name={icon} /></a>)}
        </nav>
        <div className="controls">
          <button className="icon-button" disabled={queue.length < 2} onClick={() => player.skip(-1)} aria-label={text('previous')}><Icon name="previous" size={40} /></button>
          <button className="play" onClick={() => player.toggle()} aria-label={text(active ? 'pause' : 'play')}><Icon name={active ? 'pause' : 'play'} size={72} /></button>
          <button className="icon-button" disabled={queue.length < 2} onClick={() => player.skip(1)} aria-label={text('next')}><Icon name="next" size={40} /></button>
        </div>
        {hasVolume && (
          <label className="volume"><Icon name="volume" size={20} /><span className="visually-hidden">{text('volume')}</span>
            <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => { audio.volume = Number(event.target.value); setVolume(audio.volume) }} />
          </label>
        )}
      </div>
    </div>
  )
}
