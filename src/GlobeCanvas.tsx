import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { GlobeView, loadWorld, locate, type Point, type Shot, type Signal, type World } from './globe'
import { isActive, type Status } from './player'
import type { Station } from './types'

export function useWorld(): World | undefined {
  const [world, setWorld] = useState<World>()
  // Without it the app works the same, only without the picture.
  useEffect(() => { loadWorld().then(setWorld, () => undefined) }, [])
  return world
}

export const signalOf = (status: Status): Signal => (status === 'playing' ? 'live' : isActive(status) ? 'seeking' : 'none')

export const HORIZON: Shot = { radius: 0.98, x: 0.5, y: 0.98, pitch: 46 }
export const ORBIT: Shot = { radius: 0.66, x: 0.5, y: 0.36, pitch: 8 }
export const WHOLE: Shot = { radius: 0.51, x: 0.5, y: 0.5, pitch: 0 }

interface Props {
  world: World | undefined
  shot: Shot
  station?: Station | undefined
  focus?: Point | undefined
  signal: Signal
  /** With it the finger can turn the Earth and touch a place. */
  onPlace?: (point: Point) => void
}

export function Globe({ world, shot, station, focus, signal, onPlace }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<GlobeView>(undefined)
  const place = useRef(onPlace)
  place.current = onPlace
  const target = focus ?? (world && station && locate(station, world))
  const [latitude, longitude] = target ?? []

  useEffect(() => {
    if (!world || !canvas.current) return
    const globe = new GlobeView(canvas.current, world, shot, target ?? [38, 10], place.current && ((centre) => place.current?.(centre)))
    view.current = globe
    globe.aim(target, signal)
    return () => { globe.destroy(); view.current = undefined }
  }, [world, shot])
  useEffect(() => {
    view.current?.aim(latitude === undefined ? undefined : [latitude, longitude!], signal)
  }, [latitude, longitude, signal])

  const grip = useRef<{ x: number; moved: number }>(undefined)
  const touch = onPlace && {
    onPointerDown: (event: PointerEvent) => { grip.current = { x: event.clientX, moved: 0 }; event.currentTarget.setPointerCapture(event.pointerId) },
    onPointerMove: (event: PointerEvent) => {
      if (!grip.current) return
      const step = event.clientX - grip.current.x
      if (!grip.current.moved && Math.abs(step) < 6) return
      if (!grip.current.moved) view.current?.hold()
      grip.current = { x: event.clientX, moved: grip.current.moved + Math.abs(step) }
      view.current?.turn(step)
    },
    onPointerUp: (event: PointerEvent) => {
      if (grip.current?.moved) view.current?.release()
      else if (grip.current) {
        const box = event.currentTarget.getBoundingClientRect()
        const point = view.current?.pick(event.clientX - box.left, event.clientY - box.top)
        if (point) place.current?.(point)
      }
      grip.current = undefined
    },
    onPointerCancel: () => { if (grip.current?.moved) view.current?.release(); grip.current = undefined },
  }
  return <canvas ref={canvas} className={`globe ${world ? 'lit' : ''} ${onPlace ? 'live' : ''}`} aria-hidden="true" {...touch} />
}
