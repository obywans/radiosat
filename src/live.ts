/**
 * How many people have the app open now. It sends nothing about the listener: the open connection is the count.
 * It stays connected while the app is on screen or sounding, and leaves when neither is true.
 */
export class LiveCount {
  private socket: WebSocket | undefined
  private retry: ReturnType<typeof setTimeout> | undefined
  private failures = 0
  private count: number | undefined
  private readonly listeners = new Set<() => void>()

  constructor(private readonly url: string, private readonly wanted: () => boolean) {
    // Also discovers a connection that died in silence.
    setInterval(() => { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send('ping') }, 50_000)
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Undefined while it is not known: the app never shows an old or invented figure. */
  snapshot = (): number | undefined => this.count

  /** Call it when something that decides `wanted` changes. */
  sync = (): void => {
    if (!this.wanted()) this.leave()
    else if (!this.socket && this.retry === undefined) this.join()
  }

  /** The network or the screen is back: do not wait for the next attempt. */
  hurry = (): void => {
    clearTimeout(this.retry)
    this.retry = undefined
    this.failures = 0
    this.sync()
  }

  private join(): void {
    let socket: WebSocket
    try { socket = new WebSocket(this.url) } catch { return }
    this.socket = socket
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket || !/^\d{1,6}$/.test(String(data))) return
      this.failures = 0
      this.show(Number(data))
    }
    socket.onclose = () => {
      if (socket !== this.socket) return
      this.socket = undefined
      this.show(undefined)
      const wait = Math.min(300_000, 4000 * 2 ** this.failures++) * (0.75 + Math.random() / 2)
      this.retry = setTimeout(() => { this.retry = undefined; this.sync() }, wait)
    }
  }

  private leave(): void {
    clearTimeout(this.retry)
    this.retry = undefined
    const { socket } = this
    this.socket = undefined
    socket?.close()
    this.show(undefined)
  }

  private show(count: number | undefined): void {
    if (count === this.count) return
    this.count = count
    this.listeners.forEach((listener) => listener())
  }
}
