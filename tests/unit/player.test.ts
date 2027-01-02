import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Player, type PlayerOptions } from '../../src/player'
import type { Station } from '../../src/types'

const station = (id: string): Station => ({ id, name: id, url: `https://${id}.example/live`, logo: '', home: '', country: 'ES', region: '', city: '', language: '', tags: [], categories: 0, codec: '', bitrate: 0 })

/** Behaves like the audio element for what the player uses. */
class FakeAudio extends EventTarget {
  src = ''
  currentTime = 0
  ended = false
  loop = false
  error: { code: number } | null = null
  opened: string[] = []
  answer: () => Promise<void> = () => Promise.resolve()
  play() { this.opened.push(this.src); this.currentTime = 0; return this.answer() }
  pause() { this.emit('pause') }
  emit(name: string) { this.dispatchEvent(new Event(name)) }
  sound(seconds = 1) { this.emit('playing'); this.currentTime += seconds; this.emit('timeupdate') }
}

let audio: FakeAudio
let online: boolean
const make = (options: PlayerOptions = {}) => new Player(audio as unknown as HTMLAudioElement, { isOnline: () => online, ...options })
const status = (player: Player) => player.snapshot().status

beforeEach(() => { vi.useFakeTimers(); audio = new FakeAudio(); online = true })
afterEach(() => vi.useRealTimers())

describe('player', () => {
  it('opens the station inside the touch and remembers it only when it sounds', () => {
    const player = make()
    const started = vi.fn()
    player.onStarted = started
    player.play(station('a'))
    expect(audio.opened).toEqual(['https://a.example/live'])
    expect(status(player)).toBe('connecting')
    expect(started).not.toHaveBeenCalled()
    audio.sound()
    expect(status(player)).toBe('playing')
    expect(started).toHaveBeenCalledOnce()
  })

  it('reconnects at once after a cut, without waiting for a timer', () => {
    const player = make()
    player.play(station('a')); audio.sound()
    audio.emit('ended')
    expect(audio.opened).toHaveLength(2)
    expect(status(player)).toBe('reconnecting')
    audio.sound()
    expect(status(player)).toBe('playing')
  })

  it('spaces the following attempts', () => {
    const player = make({ delays: [0, 1000, 2000] })
    player.play(station('a')); audio.sound()
    audio.emit('error'); audio.emit('error')
    expect(audio.opened).toHaveLength(2)
    vi.advanceTimersByTime(999)
    expect(audio.opened).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(audio.opened).toHaveLength(3)
    expect(status(player)).toBe('reconnecting')
  })

  it('detects a stream that stays open without sound', () => {
    const player = make({ stallLimit: 12_000 })
    player.play(station('a')); audio.sound()
    vi.advanceTimersByTime(10_000)
    expect(audio.opened).toHaveLength(1)
    vi.advanceTimersByTime(4000)
    expect(audio.opened).toHaveLength(2)
    expect(status(player)).toBe('reconnecting')
  })

  it('counts a failure once although the browser reports it twice', async () => {
    audio.answer = () => Promise.reject(Object.assign(new Error(), { name: 'NotSupportedError' }))
    const player = make({ firstAttempts: 3, delays: [0, 1000, 2000] })
    player.play(station('a'))
    await vi.advanceTimersByTimeAsync(0)
    audio.emit('error')
    expect(audio.opened).toHaveLength(2)
    expect(status(player)).toBe('connecting')
    await vi.advanceTimersByTimeAsync(1000)
    expect(audio.opened).toHaveLength(3)
    audio.emit('error')
    expect(status(player)).toBe('failed')
  })

  it('gives more time to connect than to a cut', () => {
    const player = make({ stallLimit: 12_000, connectLimit: 20_000 })
    player.play(station('a'))
    vi.advanceTimersByTime(18_000)
    expect(audio.opened).toHaveLength(1)
    vi.advanceTimersByTime(4000)
    expect(audio.opened).toHaveLength(2)
  })

  it('gives up with a station that never sounds', () => {
    const player = make({ firstAttempts: 3, delays: [0] })
    player.play(station('a'))
    for (let count = 0; count < 3; count++) audio.emit('error')
    expect(status(player)).toBe('failed')
    vi.advanceTimersByTime(60_000)
    expect(audio.opened).toHaveLength(3)
  })

  it('insists for minutes with a station that was sounding, and then stops', () => {
    const player = make({ delays: [0, 10_000], outageLimit: 60_000, stallLimit: 5000 })
    player.play(station('a')); audio.sound()
    audio.emit('error')
    vi.advanceTimersByTime(50_000)
    expect(status(player)).toBe('reconnecting')
    vi.advanceTimersByTime(60_000)
    expect(status(player)).toBe('failed')
  })

  it('asks the directory for a new address and uses it', async () => {
    const findAddress = vi.fn(async () => 'https://new.example/live')
    const player = make({ findAddress, firstAttempts: 3, delays: [0] })
    player.play(station('a'))
    audio.emit('error'); audio.emit('error')
    await vi.advanceTimersByTimeAsync(0)
    expect(findAddress).toHaveBeenCalledOnce()
    expect(audio.src).toBe('https://new.example/live')
    audio.sound()
    expect(status(player)).toBe('playing')
  })

  it('waits for a slow directory before giving up, and gives up without a new address', async () => {
    let answer: (url?: string) => void = () => undefined
    const player = make({ findAddress: () => new Promise((resolve) => { answer = resolve }), firstAttempts: 3, delays: [0] })
    player.play(station('a'))
    for (let count = 0; count < 3; count++) audio.emit('error')
    expect(status(player)).toBe('connecting')
    answer(undefined)
    await vi.advanceTimersByTimeAsync(0)
    expect(status(player)).toBe('failed')
  })

  it('waits for the network and returns with it', () => {
    const player = make()
    player.play(station('a')); audio.sound()
    online = false
    audio.emit('error')
    expect(status(player)).toBe('offline')
    vi.advanceTimersByTime(120_000)
    expect(audio.opened).toHaveLength(1)
    online = true
    player.wake('online')
    expect(audio.opened).toHaveLength(2)
    audio.sound()
    expect(status(player)).toBe('playing')
  })

  it('asks for a touch when iOS does not allow sound', async () => {
    audio.answer = () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' }))
    const player = make()
    player.play(station('a'))
    await vi.advanceTimersByTimeAsync(0)
    expect(status(player)).toBe('blocked')
    audio.answer = () => Promise.resolve()
    player.resume(); audio.sound()
    expect(status(player)).toBe('playing')
  })

  it('does not come back after the listener pauses', () => {
    const player = make()
    player.play(station('a')); audio.sound()
    player.pause()
    audio.emit('ended'); audio.emit('error')
    player.wake('online'); player.interruptionEnded()
    vi.advanceTimersByTime(600_000)
    expect(status(player)).toBe('paused')
    expect(audio.opened).toHaveLength(1)
  })

  it('returns to the live point when it resumes', () => {
    const player = make()
    player.play(station('a')); audio.sound()
    player.pause(); player.toggle()
    expect(audio.opened).toHaveLength(2)
  })

  it('returns after a call, whatever the order of the events', () => {
    for (const pauseFirst of [true, false]) {
      audio = new FakeAudio()
      const player = make()
      player.play(station('a')); audio.sound()
      if (pauseFirst) { audio.emit('pause'); player.interrupted() } else { player.interrupted(); audio.emit('pause') }
      expect(status(player)).toBe('paused')
      player.interruptionEnded()
      expect(audio.opened).toHaveLength(2)
    }
  })

  it('stays quiet when the headphones are unplugged', () => {
    const player = make()
    player.play(station('a')); audio.sound()
    audio.emit('pause')
    vi.advanceTimersByTime(60_000)
    player.interruptionEnded(); player.wake('visible')
    expect(status(player)).toBe('paused')
    expect(audio.opened).toHaveLength(1)
  })

  it('moves along the list in a circle', () => {
    const player = make()
    const list = ['a', 'b', 'c'].map(station)
    player.play(list[0]!, list)
    player.skip(-1)
    expect(player.snapshot().station?.id).toBe('c')
    player.skip(1)
    expect(player.snapshot().station?.id).toBe('a')
    player.play(station('z'))
    expect(player.canSkip).toBe(false)
  })

  it('ignores the late refusal of a station that was replaced', async () => {
    let refuse: (error: Error) => void = () => undefined
    audio.answer = () => new Promise((_, reject) => { refuse = reject })
    const player = make()
    player.play(station('a'))
    const old = refuse
    audio.answer = () => Promise.resolve()
    player.play(station('b')); audio.sound()
    old(Object.assign(new Error(), { name: 'NotSupportedError' }))
    await vi.advanceTimersByTimeAsync(0)
    expect(status(player)).toBe('playing')
    expect(audio.opened).toHaveLength(2)
  })

  it('counts the seconds of sound across reconnections', () => {
    const player = make()
    player.play(station('a')); audio.sound(30)
    audio.emit('ended'); audio.sound(12)
    expect(player.secondsHeard()).toBe(42)
  })

  it('gives neighbours to a station that came alone, so the Lock Screen has previous and next', () => {
    const favourites = [station('a'), station('b'), station('c')]
    const player = make({ fallback: () => favourites })
    player.restore(station('a'))
    expect(player.canSkip).toBe(true)
    player.play(station('x'))
    player.skip(1); expect(player.snapshot().station?.id).toBe('a')
    player.skip(1); expect(player.snapshot().station?.id).toBe('b')
    player.skip(-1); player.skip(-1); expect(player.snapshot().station?.id).toBe('x')
  })

  it('keeps the saved list, and fills a lonely one when the stations arrive', () => {
    let stations: Station[] = []
    const player = make({ fallback: () => stations })
    player.restore(station('a'), [station('z'), station('a')])
    expect(player.snapshot().queue.map((one) => one.id)).toEqual(['z', 'a'])
    const late = make({ fallback: () => stations })
    late.restore(station('a'))
    expect(late.canSkip).toBe(false)
    stations = [station('b')]
    late.refill()
    expect(late.snapshot().queue.map((one) => one.id)).toEqual(['a', 'b'])
  })

  it('waits in silence for the alarm, and a pause goes back to waiting', () => {
    const player = make()
    player.play(station('a')); audio.sound()
    player.standby('blob:silence')
    expect(status(player)).toBe('standby')
    expect(audio.src).toBe('blob:silence')
    expect(audio.loop).toBe(true)
    player.resume(); audio.sound()
    expect(audio.loop).toBe(false)
    player.pause()
    expect(status(player)).toBe('standby')
    player.release()
    expect(status(player)).toBe('paused')
  })

  it('goes on waiting for the alarm when the station dies', async () => {
    const player = make()
    player.restore(station('a'))
    player.standby('blob:silence')
    player.resume()
    for (let cut = 0; cut < 30 && status(player) !== 'standby'; cut++) { audio.emit('error'); await vi.advanceTimersByTimeAsync(20_000) }
    expect(status(player)).toBe('standby')
  })

  it('stops the beeps of the alarm with one touch', () => {
    const player = make()
    player.restore(station('a'))
    player.standby('blob:beeps', true)
    player.toggle()
    expect(status(player)).toBe('paused')
  })

  it('stops the beeps of the alarm with a pause', () => {
    const player = make()
    player.restore(station('a'))
    player.standby('blob:beeps', true)
    player.pause()
    expect(status(player)).toBe('paused')
  })
})
