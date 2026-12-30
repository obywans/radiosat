import { DurableObject } from 'cloudflare:workers'

const LIMIT = 2000        // open apps at the same time
const SILENCE = 150_000   // an app that says nothing for this long is gone
const ROUND = 120_000

/**
 * Counts the open apps and tells the figure to all of them. A connection is the only thing it knows:
 * it receives no identifier and it writes no address, station or history.
 */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    // Answers without waking the object, so that an idle room costs nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch() {
    if (this.ctx.getWebSockets().length >= LIMIT) return new Response('Full', { status: 503 })
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment(Date.now())
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + ROUND)
    this.tell()
    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(socket) { socket.close(1008, 'Only ping') }
  webSocketClose(socket) { this.tell(socket) }
  webSocketError(socket) { this.tell(socket) }

  /** A phone that loses the network does not say goodbye. */
  async alarm() {
    const now = Date.now()
    for (const socket of this.ctx.getWebSockets()) {
      const last = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? socket.deserializeAttachment()
      if (now - last > SILENCE) socket.close(1001, 'Silent')
    }
    const open = this.tell()
    if (open) await this.ctx.storage.setAlarm(now + ROUND)
  }

  tell(leaving) {
    const open = this.ctx.getWebSockets().filter((socket) => socket !== leaving && socket.readyState === WebSocket.OPEN)
    for (const socket of open) {
      try { socket.send(String(open.length)) } catch { /* it is closing */ }
    }
    return open.length
  }
}

export default { fetch: () => new Response('Not found', { status: 404 }) }
