import type { Player } from './player'

/** A short sound written as a WAV file: silence to wait, or beeps if the station does not answer. */
function wave(beep: boolean): string {
  const rate = 8000, samples = rate * 2
  const view = new DataView(new ArrayBuffer(44 + samples))
  const text = (at: number, value: string) => [...value].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)))
  text(0, 'RIFF'); view.setUint32(4, 36 + samples, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true)
  text(36, 'data'); view.setUint32(40, samples, true)
  for (let index = 0; index < samples; index++) {
    const on = beep && index % rate < rate / 3
    view.setUint8(44 + index, on ? 128 + Math.round(110 * Math.sin((2 * Math.PI * 880 * index) / rate)) : 128)
  }
  return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }))
}

export interface Clock {
  /** When the radio stops, in milliseconds. */
  sleepAt: number
  /** When the radio starts. */
  alarmAt: number
}

/** The next time the clock shows "07:30". */
export function nextTime(hour: string, now = Date.now()): number {
  const [hours, minutes] = hour.split(':').map(Number)
  const date = new Date(now)
  date.setHours(hours!, minutes!, 0, 0)
  if (date.getTime() <= now) date.setDate(date.getDate() + 1)
  return date.getTime()
}

let state: Clock = { sleepAt: 0, alarmAt: 0 }
const listeners = new Set<() => void>()
export const getClock = (): Clock => state
export const subscribeClock = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const set = (change: Partial<Clock>) => {
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
}

let player: Player, audio: HTMLAudioElement, silence = '', beeps = ''

export function connectClock(onePlayer: Player, oneAudio: HTMLAudioElement): void {
  player = onePlayer
  audio = oneAudio
  // A locked iPhone stops the timers of a page, but not the events of a sound that plays.
  audio.addEventListener('timeupdate', tick)
  setInterval(tick, 1000)
}

export const setSleep = (minutes: number): void => set({ sleepAt: minutes ? Date.now() + minutes * 60_000 : 0 })

/** Must run inside a touch: iOS then lets the page sound later. */
export function setAlarm(hour: string): void {
  silence ||= wave(false)
  beeps ||= wave(true)
  set({ alarmAt: nextTime(hour) })
  const { status } = player.snapshot()
  player.standby(silence)
  if (status === 'playing' || status === 'connecting') player.resume()
}

export function clearAlarm(): void {
  set({ alarmAt: 0 })
  player.release()
}

function tick(): void {
  const now = Date.now()
  if (state.sleepAt && now >= state.sleepAt) {
    set({ sleepAt: 0 })
    player.pause()
  }
  if (state.alarmAt && now >= state.alarmAt) ring()
}

function ring(): void {
  set({ alarmAt: 0, sleepAt: 0 })
  const { station, queue } = player.snapshot()
  player.release()
  if (station) player.play(station, queue)
  // A station that does not answer must not mean that nobody wakes up.
  const check = () => {
    audio.removeEventListener('timeupdate', late)
    clearTimeout(timer)
    if (player.snapshot().status === 'playing' || player.snapshot().status === 'paused') return
    player.standby(beeps, true)
  }
  const started = Date.now()
  const late = () => { if (Date.now() - started > 25_000) check() }
  const timer = setTimeout(check, 25_000)
  audio.addEventListener('timeupdate', late)
}
