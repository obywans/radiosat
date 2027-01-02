import type { Player } from './player'

/** The sleep timer: the moment when the radio stops, or 0. */
let sleepAt = 0
const listeners = new Set<() => void>()
export const getSleep = (): number => sleepAt
export const subscribeSleep = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

let player: Player

export function connectClock(onePlayer: Player, audio: HTMLAudioElement): void {
  player = onePlayer
  // A locked iPhone stops the timers of a page, but not the events of a sound that plays.
  audio.addEventListener('timeupdate', tick)
  setInterval(tick, 1000)
}

export function setSleep(minutes: number): void {
  sleepAt = minutes ? Date.now() + minutes * 60_000 : 0
  listeners.forEach((listener) => listener())
}

function tick(): void {
  if (!sleepAt || Date.now() < sleepAt) return
  setSleep(0)
  player.pause()
}
