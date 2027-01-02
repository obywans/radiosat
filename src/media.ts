import { record } from './diagnostics'
import type { Player } from './player'
import type { Station } from './types'

/** Not in the TypeScript library yet. Safari has it since 16.4. */
interface AudioSession extends EventTarget { type: string; state: 'inactive' | 'active' | 'interrupted' }

/** Connects the player with the Lock Screen, headphones, calls and the network. */
export function connectSystem(player: Player, artwork: (station: Station) => MediaImage[]): void {
  const session = (navigator as { audioSession?: AudioSession }).audioSession
  if (session) {
    // "playback" sounds with the silent switch on, like any music app.
    try { session.type = 'playback' } catch { /* older Safari */ }
    let interrupted = false
    session.addEventListener('statechange', () => {
      record('audio session', session.state ?? '')
      if (session.state === 'interrupted') {
        interrupted = true
        player.interrupted()
      } else if (interrupted) {
        interrupted = false
        player.interruptionEnded()
      }
    })
  }

  addEventListener('online', () => { record('online'); player.wake('online') })
  addEventListener('offline', () => record('offline'))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') player.wake('visible') })
  addEventListener('pageshow', (event) => { if (event.persisted) player.wake('pageshow') })

  if (!('mediaSession' in navigator)) return
  const media = navigator.mediaSession
  const handle = (action: MediaSessionAction, run: (() => void) | null) => {
    try { media.setActionHandler(action, run && (() => { record('control', action); run() })) } catch { /* action unknown to this browser */ }
  }
  handle('play', () => player.resume())
  handle('pause', () => player.pause())
  handle('stop', () => player.pause())

  let shown = ''
  let skippable: boolean | undefined
  let sounding = false
  const update = () => {
    const { station, status, title } = player.snapshot()
    if (!station) return
    if (status === 'idle') {
      media.metadata = null
      media.playbackState = 'none'
      shown = ''
      return
    }
    const key = `${station.id}|${title}`
    if (key !== shown) {
      shown = key
      const place = [station.city, station.region].filter(Boolean)[0] ?? ''
      media.metadata = new MediaMetadata({ title: title || station.name, artist: title ? station.name : place, album: 'RadioSat', artwork: artwork(station) })
    }
    media.playbackState = status === 'paused' || status === 'blocked' || status === 'failed' ? 'paused' : 'playing'
    // iOS drops the handlers set before the sound: its Lock Screen and CarPlay then show 10-second keys.
    const started = status === 'playing' && !sounding
    sounding = status === 'playing'
    if (started || skippable !== player.canSkip) {
      skippable = player.canSkip
      handle('previoustrack', skippable ? () => player.skip(-1) : null)
      handle('nexttrack', skippable ? () => player.skip(1) : null)
    }
  }
  player.subscribe(update)
  update()
}
