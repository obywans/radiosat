const APP = 'https://obywans.github.io'

export default {
  fetch(request, env) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('RadioSat: live counter', { headers: { 'Content-Type': 'text/plain' } })
    const origin = request.headers.get('Origin')
    if (origin !== APP && origin !== env.TEST_ORIGIN) return new Response('Forbidden', { status: 403 })
    // Nothing of the visitor goes on: neither address nor browser.
    return env.ROOM.get(env.ROOM.idFromName('all')).fetch('https://room/', { headers: { Upgrade: 'websocket' } })
  },
}
