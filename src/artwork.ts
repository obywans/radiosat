import { fold } from './catalog'
import type { Station } from './types'

/** Pairs for generated tiles. White text reaches a contrast of 4.5:1 on both colours. */
const TILES: [string, string][] = [
  ['#b83324', '#781a29'], ['#0d6b78', '#083d5c'], ['#995409', '#6b2e0f'], ['#3d54a6', '#242b6b'],
  ['#247047', '#0f4538'], ['#8c3373', '#521c54'], ['#545c6b', '#2e3342'], ['#70611a', '#453812'],
]

/** A station always keeps its colour. */
export function tile(id: string): [string, string] {
  let hash = 2166136261
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619)
  return TILES[(hash >>> 0) % TILES.length]!
}

const GENERIC = new Set(['fm', 'radio', 'la', 'el', 'de', 'del', 'the', 'los', 'las', 'y'])

/** One to three characters that identify the station: "Cadena SER" is "CS", "LOS40" is "L40". */
export function monogram(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const first = words[0]
  if (!first) return '♪'
  const numbered = /^(\p{L})\p{L}*(\d{1,3})$/u.exec(first)
  if (numbered) return (numbered[1]! + numbered[2]!).toUpperCase()
  const telling = words.filter((word) => !GENERIC.has(fold(word)))
  const source = telling.length ? telling : words
  if (source.length === 1) return source[0]!.slice(0, source[0]!.length <= 3 ? 3 : 2).toUpperCase()
  return (source[0]![0]! + source[1]![0]!).toUpperCase()
}

/** Logos that did not load in this session, so the Lock Screen does not ask for them either. */
export const brokenLogos = new Set<string>()

const tiles = new Map<string, string>()

/** Picture for the Lock Screen when there is no logo. */
export function tileImage(station: Station): string {
  let image = tiles.get(station.id)
  if (!image) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const context = canvas.getContext('2d')!
    const [from, to] = tile(station.id)
    const gradient = context.createRadialGradient(256, 0, 0, 256, 60, 560)
    gradient.addColorStop(0, from)
    gradient.addColorStop(0.55, to)
    gradient.addColorStop(1, '#070b14')
    context.fillStyle = gradient
    context.fillRect(0, 0, 512, 512)
    // The waves of the signal.
    context.lineWidth = 3
    for (let wave = 1; wave <= 4; wave++) {
      context.strokeStyle = `rgb(255 255 255 / ${0.34 - wave * 0.07})`
      context.beginPath(); context.arc(256, 512, wave * 78, Math.PI, 0); context.stroke()
    }
    context.fillStyle = '#fff'
    context.font = '850 200px Archivo, system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(monogram(station.name), 256, 230, 440)
    image = canvas.toDataURL('image/jpeg', 0.9)
    if (tiles.size > 20) tiles.clear()
    tiles.set(station.id, image)
  }
  return image
}

export const lockScreenImages = (station: Station, logos: boolean): MediaImage[] =>
  logos && station.logo && !brokenLogos.has(station.logo) ? [{ src: station.logo }] : [{ src: tileImage(station), sizes: '512x512', type: 'image/jpeg' }]
