import { draftMap, loadWorld, locate } from './globe'
import type { Station } from './types'

/** Logos that did not load in this session, so the Lock Screen does not ask for them either. */
export const brokenLogos = new Set<string>()

const pictures = new Map<string, string>()

/** Splits a name in lines that fit in the width. */
function wrap(context: CanvasRenderingContext2D, name: string, width: number): string[] {
  const lines: string[] = []
  for (const word of name.split(/\s+/)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && context.measureText(joined).width <= width) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return lines.slice(0, 3)
}

/** Picture for the Lock Screen when there is no logo: the place of the station at night, and its name. */
function nameImage(station: Station): string {
  let image = pictures.get(station.id)
  if (!image) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const context = canvas.getContext('2d')!
    draftMap(context, 512, world, world && locate(station, world))
    const shade = context.createLinearGradient(0, 200, 0, 512)
    shade.addColorStop(0, '#04060a00')
    shade.addColorStop(1, '#04060a')
    context.fillStyle = shade
    context.fillRect(0, 0, 512, 512)
    context.fillStyle = '#fff'
    context.font = '850 64px Archivo, system-ui, sans-serif'
    const lines = wrap(context, station.name, 448)
    lines.forEach((line, index) => context.fillText(line, 32, 470 - (lines.length - 1 - index) * 66, 448))
    image = canvas.toDataURL('image/jpeg', 0.9)
    if (pictures.size > 20) pictures.clear()
    if (world) pictures.set(station.id, image)
  }
  return image
}

let world: Awaited<ReturnType<typeof loadWorld>> | undefined
loadWorld().then((loaded) => { world = loaded }, () => undefined)

export const lockScreenImages = (station: Station, logos: boolean): MediaImage[] =>
  logos && station.logo && !brokenLogos.has(station.logo) ? [{ src: station.logo }] : [{ src: nameImage(station), sizes: '512x512', type: 'image/jpeg' }]
