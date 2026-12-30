import { load } from './catalog'
import type { Station } from './types'

export type Point = [latitude: number, longitude: number]
export type Signal = 'none' | 'seeking' | 'live'

interface GlobeFile { lights: number[]; countries: Record<string, Point>; cities: Record<string, Point> }
export interface World { lights: Float32Array; levels: Uint8Array; countries: Record<string, Point>; cities: Record<string, Point> }

const RAD = Math.PI / 180
/** It is always night in the picture, also with the light appearance. */
const LIGHT = '#ffd9a8', AIR = '#4f8dff', GROUND = '#070c17', SIGNAL = '#ff7a4d'

let world: Promise<World> | undefined
export function loadWorld(): Promise<World> {
  world ??= load<GlobeFile>('globe.json').then(({ lights, countries, cities }) => {
    const count = lights.length / 3
    const points = new Float32Array(count * 3)
    const levels = new Uint8Array(count)
    for (let index = 0; index < count; index++) {
      points.set(vector([lights[index * 3]! / 10, lights[index * 3 + 1]! / 10]), index * 3)
      levels[index] = lights[index * 3 + 2]!
    }
    return { lights: points, levels, countries, cities }
  })
  world.catch(() => (world = undefined))
  return world
}

export const vector = ([latitude, longitude]: Point): [number, number, number] => {
  const flat = Math.cos(latitude * RAD)
  return [flat * Math.sin(longitude * RAD), Math.sin(latitude * RAD), flat * Math.cos(longitude * RAD)]
}

/** The city of the station, or the centre of its country. */
export const locate = (station: Pick<Station, 'country' | 'city'>, from: World): Point | undefined =>
  from.cities[`${station.country}|${station.city}`] ?? from.countries[station.country]

/** The compass has the letters of north, south, east and west. */
export function coordinates([latitude, longitude]: Point, locale: string, compass: string): string {
  const part = (value: number, positive: string, negative: string) => `${Math.abs(value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}° ${value < 0 ? negative : positive}`
  return `${part(latitude, compass[0]!, compass[1]!)}  ${part(longitude, compass[2]!, compass[3]!)}`
}

export function nearestCountry(target: Point, from: World): string {
  const [x, y, z] = vector(target)
  let best = '', closest = -2
  for (const [code, point] of Object.entries(from.countries)) {
    const [a, b, c] = vector(point)
    const nearness = a * x + b * y + c * z
    if (nearness > closest) { closest = nearness; best = code }
  }
  return best
}

/** A still map of the lights around a place, for the stations without a logo. */
export function draftMap(context: CanvasRenderingContext2D, size: number, from: World | undefined, target: Point | undefined): void {
  const sky = context.createRadialGradient(size / 2, size * 0.42, 0, size / 2, size * 0.42, size * 0.8)
  sky.addColorStop(0, '#1b3468')
  sky.addColorStop(1, '#080d18')
  context.fillStyle = sky
  context.fillRect(0, 0, size, size)
  if (!from || !target) return
  const [tx, ty, tz] = vector(target)
  const flat = Math.hypot(tx, tz) || 1
  const radius = size * 2.1, cx = size / 2, cy = size * 0.42
  context.fillStyle = LIGHT
  for (let index = 0; index < from.levels.length; index++) {
    const x = from.lights[index * 3]!, y = from.lights[index * 3 + 1]!, z = from.lights[index * 3 + 2]!
    if (x * tx + y * ty + z * tz < 0.9) continue
    const right = (x * tz - z * tx) / flat, up = y * flat - ((x * tx + z * tz) * ty) / flat
    const level = from.levels[index]!, dot = (size / 130) * (0.8 + level * 0.5)
    context.globalAlpha = 0.4 + level * 0.2
    context.beginPath(); context.arc(cx + right * radius, cy - up * radius, dot, 0, 7); context.fill()
  }
  context.strokeStyle = context.fillStyle = SIGNAL
  context.lineWidth = Math.max(1, size / 90)
  for (const [ring, alpha] of [[0.13, 0.9], [0.23, 0.45]] as const) {
    context.globalAlpha = alpha
    context.beginPath(); context.arc(cx, cy, size * ring, 0, 7); context.stroke()
  }
  context.globalAlpha = 1
  context.beginPath(); context.arc(cx, cy, size * 0.05, 0, 7); context.fill()
}

export interface Shot {
  /** Radius as part of the width, or of the height on wide screens. Centre as parts of the width and the height. */
  radius: number
  x: number
  y: number
  /** Degrees that the place rises above the centre of the globe. */
  pitch: number
}

/** Draws the Earth at night. It works only while it is visible: a hidden globe spends no battery. */
export class GlobeView {
  private readonly context: CanvasRenderingContext2D
  private width = 0
  private height = 0
  private radius = 0
  private longitude: number
  private latitude: number
  private target: Point | undefined
  private aimed: Point | undefined
  private signal: Signal = 'none'
  private frame = 0
  private last = 0
  private visible = true
  private held = false
  private speed = 0
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly cleanup: (() => void)[] = []

  constructor(private readonly canvas: HTMLCanvasElement, private readonly world: World, private readonly shot: Shot, start: Point, private readonly onRest?: (centre: Point) => void) {
    this.context = canvas.getContext('2d')!
    this.latitude = start[0] - shot.pitch
    this.longitude = start[1] - (this.still.matches ? 0 : 25)
    const size = new ResizeObserver(() => this.resize())
    size.observe(canvas)
    const sight = new IntersectionObserver(([entry]) => { this.visible = !!entry?.isIntersecting; this.wake() })
    sight.observe(canvas)
    const wake = () => this.wake()
    document.addEventListener('visibilitychange', wake)
    this.still.addEventListener('change', wake)
    this.cleanup.push(() => size.disconnect(), () => sight.disconnect(), () => document.removeEventListener('visibilitychange', wake), () => this.still.removeEventListener('change', wake))
    this.resize()
  }

  aim(target: Point | undefined, signal: Signal): void {
    this.target = this.aimed = target
    this.signal = signal
    this.speed = 0
    this.wake()
  }

  /** The finger turns the Earth. */
  hold(): void { this.held = true; this.target = undefined; this.speed = 0; this.wake() }
  turn(pixels: number): void {
    this.speed = -pixels / this.radius / RAD
    this.longitude += this.speed
    if (this.still.matches) this.wake()
  }
  release(): void { this.held = false; if (this.still.matches || Math.abs(this.speed) < 0.3) this.rest() }

  /** Place under a point of the canvas. */
  pick(px: number, py: number): Point | undefined {
    const radius = this.radius
    const x = (px - this.shot.x * this.width) / radius, y = (this.shot.y * this.height - py) / radius
    const flat = 1 - x * x - y * y
    if (flat < 0) return undefined
    const z = Math.sqrt(flat), sin = Math.sin(this.latitude * RAD), cos = Math.cos(this.latitude * RAD)
    return [Math.asin(y * cos + z * sin) / RAD, this.longitude + Math.atan2(x, z * cos - y * sin) / RAD]
  }

  destroy(): void {
    cancelAnimationFrame(this.frame)
    this.cleanup.forEach((run) => run())
  }

  private rest(): void {
    this.speed = 0
    this.onRest?.([this.latitude + this.shot.pitch, this.longitude])
    // The same place again: return to it.
    this.target ??= this.aimed
    this.wake()
  }

  private resize(): void {
    const scale = Math.min(devicePixelRatio || 1, 2)
    this.width = this.canvas.clientWidth
    this.height = this.canvas.clientHeight
    this.radius = this.shot.radius * Math.min(this.width, this.height * 0.8)
    this.canvas.width = Math.round(this.width * scale)
    this.canvas.height = Math.round(this.height * scale)
    this.context.setTransform(scale, 0, 0, scale, 0, 0)
    this.wake()
  }

  private wake(): void {
    cancelAnimationFrame(this.frame)
    if (!this.visible || document.hidden || !this.width) return
    if (this.still.matches) {
      if (this.target) [this.latitude, this.longitude] = [this.target[0] - this.shot.pitch, this.target[1]]
      this.draw(0)
    } else {
      this.frame = requestAnimationFrame(this.step)
    }
  }

  private step = (now: number): void => {
    this.frame = requestAnimationFrame(this.step)
    const elapsed = now - this.last
    if (elapsed < 30) return // 30 images per second are enough for a slow turn
    this.last = now
    const beat = Math.min(elapsed, 100) / 33
    if (this.target) {
      const ease = 1 - Math.pow(0.955, beat)
      const sway = Math.sin(now / 9000) * 5
      this.longitude += (((this.target[1] + sway - this.longitude + 540) % 360 + 360) % 360 - 180) * ease
      this.latitude += (this.target[0] - this.shot.pitch - this.latitude) * ease
    } else if (!this.held) {
      if (this.speed) {
        this.longitude += this.speed * beat
        this.speed *= Math.pow(0.93, beat)
        if (Math.abs(this.speed) < 0.05) this.rest()
      } else if (!this.onRest) {
        this.longitude += 0.09 * beat
      }
    }
    this.draw(now)
  }

  private draw(now: number): void {
    const { context, width, height, world: { lights, levels } } = this
    const radius = this.radius, cx = this.shot.x * width, cy = this.shot.y * height
    const sinLon = Math.sin(this.longitude * RAD), cosLon = Math.cos(this.longitude * RAD)
    const sinLat = Math.sin(this.latitude * RAD), cosLat = Math.cos(this.latitude * RAD)
    context.clearRect(0, 0, width, height)

    // Air seen from the side.
    const air = context.createRadialGradient(cx, cy, radius * 0.96, cx, cy, radius * 1.16)
    air.addColorStop(0, `${AIR}b0`)
    air.addColorStop(0.25, `${AIR}48`)
    air.addColorStop(1, `${AIR}00`)
    context.fillStyle = air
    context.beginPath(); context.arc(cx, cy, radius * 1.16, 0, 7); context.fill()
    const body = context.createRadialGradient(cx, cy - radius * 0.2, radius * 0.2, cx, cy, radius)
    body.addColorStop(0, GROUND)
    body.addColorStop(0.82, GROUND)
    body.addColorStop(1, '#1c3a78')
    context.fillStyle = body
    context.beginPath(); context.arc(cx, cy, radius, 0, 7); context.fill()

    context.fillStyle = LIGHT
    const grain = Math.max(0.8, radius / 260)
    for (let pass = 1; pass <= 4; pass++) {
      context.globalAlpha = [0, 0.22, 0.42, 0.7, 1][pass]!
      for (let index = 0; index < levels.length; index++) {
        const level = levels[index]!
        const x = lights[index * 3]!, y = lights[index * 3 + 1]!, z = lights[index * 3 + 2]!
        const deep = z * cosLon + x * sinLon
        const front = y * sinLat + deep * cosLat
        if (front < 0.04 || Math.min(4, Math.ceil((0.35 + front * 0.65) * (level + 1))) !== pass) continue
        const size = grain * (0.7 + level * 0.42)
        context.fillRect(cx + (x * cosLon - z * sinLon) * radius - size / 2, cy - (y * cosLat - deep * sinLat) * radius - size / 2, size, size)
      }
    }
    context.globalAlpha = 1
    if (this.target) this.drawSignal(now, radius, cx, cy, sinLon, cosLon, sinLat, cosLat)
  }

  /** Waves that travel over the surface from the station. They mark the state, not the sound itself. */
  private drawSignal(now: number, radius: number, cx: number, cy: number, sinLon: number, cosLon: number, sinLat: number, cosLat: number): void {
    const { context } = this
    const project = (x: number, y: number, z: number): [number, number, number] => {
      const deep = z * cosLon + x * sinLon
      return [cx + (x * cosLon - z * sinLon) * radius, cy - (y * cosLat - deep * sinLat) * radius, y * sinLat + deep * cosLat]
    }
    const [x, y, z] = vector(this.target!)
    const [px, py, front] = project(x, y, z)
    if (front < 0) return
    context.strokeStyle = context.fillStyle = SIGNAL
    if (this.signal !== 'none') {
      const flat = Math.hypot(x, z) || 1
      const east = [z / flat, 0, -x / flat] as const
      const north = [-y * x / flat, flat, -y * z / flat] as const
      const [waves, reach, time] = this.signal === 'live' ? [4, 0.62, 5200] : [1, 0.2, 1100]
      for (let wave = 0; wave < waves; wave++) {
        const age = now ? (now / time + wave / waves) % 1 : (wave + 1) / (waves + 1)
        const angle = age * reach, near = Math.cos(angle), far = Math.sin(angle)
        context.globalAlpha = (1 - age) ** 1.6 * 0.9
        context.lineWidth = 1 + (1 - age) * 1.2
        context.beginPath()
        let pen = false
        for (let step = 0; step <= 60; step++) {
          const turn = (step / 60) * Math.PI * 2, a = Math.cos(turn) * far, b = Math.sin(turn) * far
          const [sx, sy, sz] = project(x * near + east[0] * a + north[0] * b, y * near + north[1] * b, z * near + east[2] * a + north[2] * b)
          if (sz < 0) pen = false
          else if (pen) context.lineTo(sx, sy)
          else { context.moveTo(sx, sy); pen = true }
        }
        context.stroke()
      }
    }
    context.globalAlpha = 0.28
    context.beginPath(); context.arc(px, py, 11, 0, 7); context.fill()
    context.globalAlpha = 1
    context.beginPath(); context.arc(px, py, 4.5, 0, 7); context.fill()
  }
}
