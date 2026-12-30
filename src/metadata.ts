import type { Player } from './player'
import type { Station } from './types'

/**
 * Song titles. A browser cannot read the titles inside an MP3 or AAC stream, so there are two sources:
 *  - HLS streams, which deliver them to the page as cues;
 *  - Icecast servers that publish status-json.xsl and let other sites read it.
 * With any other station the app shows only the station.
 */
export function watchTitles(player: Player, audio: HTMLAudioElement): void {
  const parts = { title: '', artist: '' }
  const show = () => player.setTitle(clean([parts.artist, parts.title].filter(Boolean).join(' – ')))

  audio.textTracks?.addEventListener('addtrack', ({ track }) => {
    if (!track || track.kind !== 'metadata') return
    track.mode = 'hidden'
    track.addEventListener('cuechange', () => {
      for (const cue of Array.from(track.activeCues ?? [])) {
        const { value } = cue as unknown as { value?: { key?: string; data?: unknown } }
        if (typeof value?.data !== 'string') continue
        if (value.key === 'TIT2') parts.title = value.data
        else if (value.key === 'TPE1') parts.artist = value.data
      }
      show()
    })
  })

  let current: Station | undefined
  let mute = new Set<string>()
  let next: ReturnType<typeof setTimeout> | undefined
  const ask = async () => {
    clearTimeout(next)
    const { station, status } = player.snapshot()
    if (!station || status !== 'playing' || document.visibilityState !== 'visible' || mute.has(station.id)) return
    const title = await icecastTitle(station.url)
    if (player.snapshot().station?.id !== station.id) return
    if (title === undefined) { mute = new Set([...mute].slice(-200)).add(station.id); return }
    player.setTitle(clean(title))
    next = setTimeout(() => void ask(), 20_000)
  }
  let sounding = false
  player.subscribe(() => {
    const { station, status } = player.snapshot()
    if (station?.id !== current?.id) { current = station; parts.title = parts.artist = ''; sounding = false }
    const now = status === 'playing'
    if (now && !sounding && !/\.m3u8|livestream-redirect/.test(station!.url)) void ask()
    sounding = now
  })
  document.addEventListener('visibilitychange', () => void ask())
}

/** Undefined when this server does not offer the data. */
async function icecastTitle(stream: string): Promise<string | undefined> {
  try {
    const { origin, pathname } = new URL(stream)
    const response = await fetch(`${origin}/status-json.xsl`, { signal: AbortSignal.timeout(6000), referrerPolicy: 'no-referrer', credentials: 'omit' })
    if (!response.ok) return undefined
    return titleFrom(await response.json(), pathname)
  } catch {
    return undefined
  }
}

export function titleFrom(status: unknown, path: string): string | undefined {
  const source = (status as { icestats?: { source?: unknown } }).icestats?.source
  const mounts = (Array.isArray(source) ? source : [source]) as ({ listenurl?: string; title?: string; artist?: string } | undefined)[]
  const mount = mounts.find((one) => one?.listenurl?.endsWith(path))
  return mount && [mount.artist, mount.title].filter(Boolean).join(' – ')
}

/** Servers send placeholders such as "-" or "Unknown" between songs. */
export function clean(title: string): string {
  const text = title.replace(/\s+/g, ' ').trim()
  return /^(unknown|untitled|n\/a|[\s\-–]*)( [-–] (unknown|untitled|n\/a)?)?$/i.test(text) ? '' : text.slice(0, 160)
}
