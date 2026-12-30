import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LiveCount } from '../../src/live'

class FakeSocket {
  static OPEN = 1
  static all: FakeSocket[] = []
  readyState = 1
  sent: string[] = []
  closed = false
  onmessage?: (event: { data: string }) => void
  onclose?: () => void
  constructor(readonly url: string) { FakeSocket.all.push(this) }
  send(text: string) { this.sent.push(text) }
  close() { this.closed = true; this.readyState = 3; this.onclose?.() }
}

let wanted = true
const make = () => { const live = new LiveCount('wss://x', () => wanted); live.sync(); return live }

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeSocket); FakeSocket.all = []; wanted = true })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('shows the figure of the server and nothing before it', () => {
  const live = make()
  expect(live.snapshot()).toBeUndefined()
  FakeSocket.all[0]!.onmessage!({ data: '12' })
  expect(live.snapshot()).toBe(12)
  FakeSocket.all[0]!.onmessage!({ data: '<b>' })
  expect(live.snapshot()).toBe(12)
})

it('sends only a pulse', () => {
  make()
  vi.advanceTimersByTime(120_000)
  expect(new Set(FakeSocket.all[0]!.sent)).toEqual(new Set(['ping']))
})

it('hides an old figure and returns with longer and longer waits', () => {
  const live = make()
  FakeSocket.all[0]!.onmessage!({ data: '3' })
  FakeSocket.all[0]!.close()
  expect(live.snapshot()).toBeUndefined()
  vi.advanceTimersByTime(5001)
  expect(FakeSocket.all).toHaveLength(2)
  FakeSocket.all[1]!.close()
  vi.advanceTimersByTime(5900)
  expect(FakeSocket.all).toHaveLength(2)
  live.hurry()
  expect(FakeSocket.all).toHaveLength(3)
})

it('leaves when the app is neither on screen nor sounding, and does not return alone', () => {
  const live = make()
  wanted = false
  live.sync()
  expect(FakeSocket.all[0]!.closed).toBe(true)
  vi.advanceTimersByTime(900_000)
  expect(FakeSocket.all).toHaveLength(1)
})
