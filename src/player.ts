import type { Station } from './types'

export type Status =
  | 'idle' | 'connecting' | 'playing' | 'reconnecting' | 'offline' | 'paused'
  /** iOS asks for a touch before it lets the page sound again. */
  | 'blocked'
  /** Silent, waiting for the hour of the alarm. */
  | 'standby'
  /** The beeps of an alarm whose station does not answer. */
  | 'ringing'
  | 'failed'

export interface Snapshot {
  station: Station | undefined
  queue: Station[]
  status: Status
  title: string
  /** When this station began to sound. Reconnections do not restart it. */
  since: number
}

export interface PlayerOptions {
  /** Waits in milliseconds before each attempt after the first, which is immediate. */
  delays?: number[]
  /** Attempts for a station that has not sounded yet. */
  firstAttempts?: number
  /** How long to insist with a station that was sounding. */
  outageLimit?: number
  /** Time without progress that counts as a cut. */
  stallLimit?: number
  /** Time without sound after opening an address. Longer than a cut: slow networks must fill the buffer. */
  connectLimit?: number
  tick?: number
  /** Finds the new address of a station that does not answer. */
  findAddress?: (id: string) => Promise<string | undefined>
  isOnline?: () => boolean
  log?: (event: string, detail?: string) => void
  /** Stations to move through when the chosen one came alone: without them iOS hides previous and next. */
  fallback?: () => Station[]
}

const active = new Set<Status>(['connecting', 'playing', 'reconnecting', 'offline'])
export const isActive = (status: Status): boolean => active.has(status)

/**
 * One audio element for the whole life of the app. iOS gives the permission to sound to an element,
 * so creating another one for each station would lose it in the background.
 */
export class Player {
  onStarted: ((station: Station) => void) | undefined
  private state: Snapshot = { station: undefined, queue: [], status: 'idle', title: '', since: 0 }
  private listeners = new Set<() => void>()
  private readonly delays: number[]
  private readonly firstAttempts: number
  private readonly outageLimit: number
  private readonly stallLimit: number
  private readonly connectLimit: number
  private readonly findAddress: ((id: string) => Promise<string | undefined>) | undefined
  private readonly isOnline: () => boolean
  private readonly log: (event: string, detail?: string) => void
  private readonly fallback: () => Station[]

  private attempt = 0
  private hasPlayed = false
  private outageStart = 0
  private lookup: 'none' | 'asking' | 'done' = 'none'
  /** There are no attempts left: only a new address can help. */
  private exhausted = false
  private replacement: string | undefined
  private retry: ReturnType<typeof setTimeout> | undefined
  private generation = 0
  /** This address already failed. The browser reports one failure twice: in play() and as an event. */
  private closed = false
  private lastPosition = 0
  private lastProgress = 0
  private heard = 0
  private wasInterrupted = false
  private cuts: number[] = []
  /** Address of a silent sound. While it is set, a pause keeps the page alive with it. */
  private silence = ''

  constructor(private readonly audio: HTMLAudioElement, options: PlayerOptions = {}) {
    this.delays = options.delays ?? [0, 1000, 2000, 4000, 8000, 15000]
    this.firstAttempts = options.firstAttempts ?? 3
    this.outageLimit = options.outageLimit ?? 300_000
    this.stallLimit = options.stallLimit ?? 12_000
    this.connectLimit = options.connectLimit ?? 20_000
    this.findAddress = options.findAddress
    this.isOnline = options.isOnline ?? (() => navigator.onLine)
    this.log = options.log ?? (() => undefined)
    this.fallback = options.fallback ?? (() => [])
    audio.addEventListener('playing', () => this.sounding())
    audio.addEventListener('timeupdate', () => this.progressed())
    audio.addEventListener('error', () => { if (!this.closed) this.recover(`error ${audio.error?.code ?? ''}`) })
    // A live broadcast has no end: the server closed the connection.
    audio.addEventListener('ended', () => { if (!this.closed) this.recover('ended') })
    audio.addEventListener('pause', () => this.pausedBySystem())
    audio.addEventListener('waiting', () => this.log('waiting'))
    // While paused iOS repeats it every five seconds.
    audio.addEventListener('stalled', () => { if (isActive(this.state.status)) this.log('stalled') })
    setInterval(() => this.check(), options.tick ?? 2000)
  }

  // ---- For the interface

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  snapshot = (): Snapshot => this.state

  /** Seconds of sound since the app opened, across reconnections. */
  secondsHeard(): number { return this.heard + this.audio.currentTime }

  /** Must run inside the touch of the listener: iOS checks it. */
  play(station: Station, queue: Station[] = []): void {
    this.audio.loop = false
    this.cuts = []
    this.attempt = 0
    this.hasPlayed = false
    this.lookup = 'none'
    this.exhausted = false
    this.replacement = undefined
    this.wasInterrupted = false
    this.set({ station, queue: this.around(station, queue), status: 'connecting', title: '', since: 0 })
    this.open()
  }

  /** Always returns to the live point. */
  resume(): void {
    if (this.state.station && !isActive(this.state.status)) this.play(this.state.station, this.state.queue)
  }

  pause(): void {
    this.wasInterrupted = false
    if (this.silence) this.standby(this.silence)
    else this.halt('paused')
  }

  /** Waits for the alarm. Must run inside a touch the first time. */
  standby(sound: string, ringing = false): void {
    // After the alarm has rung, a pause must stop it.
    this.silence = ringing ? '' : sound
    this.halt(ringing ? 'ringing' : 'standby')
    this.audio.loop = true
    this.audio.src = sound
    void this.audio.play().catch(() => this.log('standby blocked'))
  }

  /** The alarm is off. */
  release(): void {
    this.silence = ''
    if (this.state.status === 'standby') {
      this.audio.loop = false
      this.halt('paused')
    }
  }

  toggle(): void { isActive(this.state.status) || this.state.status === 'ringing' ? this.pause() : this.resume() }

  get canSkip(): boolean { return this.state.queue.length > 1 }

  skip(step: 1 | -1): void {
    const { queue, station } = this.state
    const index = queue.findIndex((one) => one.id === station?.id)
    if (!this.canSkip || index < 0) return
    this.play(queue[(index + step + queue.length) % queue.length]!, queue)
  }

  /** Shows a station as chosen without sounding, for the start of the app. */
  restore(station: Station, queue: Station[] = []): void {
    if (!this.state.station) this.set({ station, queue: this.around(station, queue), status: 'paused', title: '' })
  }

  /** The stations of the fallback arrived after the choice. */
  refill(): void {
    const { station, queue } = this.state
    if (station && queue.length < 2) this.set({ queue: this.around(station, []) })
  }

  setTitle(title: string): void {
    if (title !== this.state.title) this.set({ title })
  }

  // ---- For the surroundings

  /** The app is visible again, or the network is back. Waiting has no sense any more. */
  wake(reason: string): void {
    if (this.state.status === 'reconnecting' || this.state.status === 'offline') {
      this.log('wake', reason)
      this.attempt = 0
      this.open()
    } else if (this.state.status === 'playing') {
      // iOS sometimes keeps the page "playing" without sound. The next check decides in three seconds.
      this.lastProgress = Math.min(this.lastProgress, Date.now()) - Math.max(0, this.stallLimit - 3000)
    }
  }

  /** A call or an alarm took the audio. Not used for unplugged headphones, which must stay quiet. */
  interrupted(): void {
    if (this.state.status === 'playing' || this.state.status === 'reconnecting') this.wasInterrupted = true
    else if (this.state.status === 'paused' && Date.now() - this.pausedAt < 2000 && this.pausedByIOS) this.wasInterrupted = true
  }

  interruptionEnded(): void {
    if (!this.wasInterrupted) return
    this.wasInterrupted = false
    this.log('interruption ended')
    if (this.state.status === 'paused') this.resume()
  }

  // ---- Inside

  /** The list the listener chose from. If it holds no other station, the fallback, fixed at this moment. */
  private around(station: Station, queue: Station[]): Station[] {
    const has = (list: Station[]) => list.some((one) => one.id === station.id)
    if (queue.length > 1 && has(queue)) return queue
    const other = this.fallback()
    return has(other) ? other : [station, ...other]
  }

  private pausedAt = 0
  private pausedByIOS = false

  private open(): void {
    const { station } = this.state
    if (!station) return
    clearTimeout(this.retry)
    const generation = ++this.generation
    this.closed = false
    this.heard += this.audio.currentTime || 0
    this.lastPosition = 0
    this.lastProgress = Date.now()
    this.audio.src = this.replacement ?? station.url
    this.log('open', `${station.name} #${this.attempt}`)
    this.audio.play().catch((error: unknown) => {
      if (generation !== this.generation) return
      const name = error instanceof Error ? error.name : String(error)
      if (name === 'NotAllowedError') {
        this.log('blocked')
        this.halt('blocked')
      } else if (name !== 'AbortError') {
        this.recover(name)
      }
    })
  }

  private halt(status: Status): void {
    clearTimeout(this.retry)
    this.generation++
    this.pausedAt = Date.now()
    this.pausedByIOS = false
    this.set({ status, title: '' })
    // The address stays in the element: without it iOS removes the controls of the Lock Screen.
    this.audio.pause()
    this.log(status)
    // With an alarm set the page must not fall silent: iOS would stop it and nothing would ring.
    if (this.silence && (status === 'failed' || status === 'blocked')) this.standby(this.silence)
  }

  private sounding(): void {
    if (!isActive(this.state.status)) return
    this.attempt = 0
    this.outageStart = 0
    this.lastProgress = Date.now()
    this.log('playing')
    this.set({ status: 'playing', since: this.state.since || Date.now() })
    if (!this.hasPlayed) {
      this.hasPlayed = true
      this.onStarted?.(this.state.station!)
    }
  }

  private progressed(): void {
    if (this.audio.currentTime > this.lastPosition) {
      this.lastPosition = this.audio.currentTime
      this.lastProgress = Date.now()
    }
  }

  private pausedBySystem(): void {
    // A call or unplugged headphones stopped the waiting sound: start it again.
    if ((this.state.status === 'standby' || this.state.status === 'ringing') && this.audio.loop && this.audio.paused) {
      this.log('waiting sound paused')
      void this.audio.play().catch(() => this.log('standby blocked'))
      return
    }
    if (this.state.status !== 'playing' || this.audio.ended) return
    this.log('paused by iOS')
    clearTimeout(this.retry)
    this.generation++
    this.pausedAt = Date.now()
    this.pausedByIOS = true
    this.set({ status: 'paused' })
  }

  private check(): void {
    this.progressed()
    const { status } = this.state
    if (status !== 'playing' && status !== 'connecting' && !(status === 'reconnecting' && this.retry === undefined)) return
    if (Date.now() - this.lastProgress >= (status === 'playing' ? this.stallLimit : this.connectLimit)) this.recover('silence')
  }

  private recover(reason: string): void {
    if (!isActive(this.state.status)) return
    this.log('cut', reason)
    this.generation++
    this.closed = true
    clearTimeout(this.retry)
    this.lastProgress = Date.now()
    const now = Date.now()
    this.cuts = [...this.cuts.filter((when) => now - when < 300_000), now]
    this.outageStart ||= now
    if (!this.isOnline()) return this.silence ? this.standby(this.silence) : this.set({ status: 'offline', title: '' })

    this.attempt++
    const finished = this.hasPlayed ? now - this.outageStart >= this.outageLimit : this.attempt >= this.firstAttempts
    if (this.findAddress && this.lookup === 'none' && (finished || this.attempt === 2 || this.cuts.length >= 3)) {
      this.lookup = 'asking'
      void this.tryNewAddress()
    }
    if (finished && this.lookup !== 'asking') return this.halt('failed')
    this.exhausted = finished
    this.set({ status: this.hasPlayed ? 'reconnecting' : 'connecting', title: '' })
    if (finished) return
    const wait = this.delays[Math.min(this.attempt - 1, this.delays.length - 1)] ?? 0
    // The first attempt does not wait: iOS can stop the clocks of a silent page.
    if (wait === 0) this.open()
    else this.retry = setTimeout(() => { this.retry = undefined; this.open() }, wait)
  }

  private async tryNewAddress(): Promise<void> {
    const { station } = this.state
    const url = await this.findAddress!(station!.id).catch(() => undefined)
    // The listener may have paused or chosen another station while the directory answered.
    if (this.lookup !== 'asking' || station !== this.state.station) return
    this.lookup = 'done'
    if (!isActive(this.state.status) || this.state.status === 'playing') return
    if (url && url !== station!.url) {
      this.log('new address')
      this.replacement = url
      this.attempt = 0
      this.open()
    } else if (this.exhausted) {
      this.halt('failed')
    }
  }

  private set(change: Partial<Snapshot>): void {
    this.state = { ...this.state, ...change }
    this.listeners.forEach((listener) => listener())
  }
}
