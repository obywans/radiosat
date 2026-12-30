// First delivery: proves on a real iPhone what iOS allows, with the final audio engine.
import { useState, useSyncExternalStore } from 'react'
import { clearLog, isStandalone, logLines, record, report, subscribeLog, watchBackground } from './diagnostics'
import { connectSystem } from './media'
import { Player } from './player'
import type { Station } from './types'

const make = (id: string, name: string, url: string): Station =>
  ({ id, name, url, logo: '', home: '', country: 'ES', region: '', city: '', language: 'spanish', tags: [], categories: 0, codec: '', bitrate: 0 })
const stations = [
  make('1', 'Radio Nacional', 'https://rtvelivestream.rtve.es/rtvesec/rne/rne_r1_main.m3u8'),
  make('2', 'Cadena SER', 'https://playerservices.streamtheworld.com/api/livestream-redirect/CADENASER.mp3'),
  make('3', 'COPE', 'https://net1-cope-rrcast.flumotion.com/cope/net1-low.mp3'),
  make('4', 'Onda Cero', 'https://atres-live.ondacero.es/live/ondacero/bitrate_1.m3u8'),
  make('5', 'LOS40', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40.mp3'),
]

const player = new Player(new Audio(), { log: record })
const icon = new URL(`${import.meta.env.BASE_URL}icons/icon-512.png`, location.href).href
connectSystem(player, () => [{ src: icon, sizes: '512x512', type: 'image/png' }])
watchBackground(() => player.secondsHeard(), () => player.snapshot().status)
record('start', isStandalone() ? 'installed' : 'browser')

const names: Record<string, string> = {
  idle: 'Elige una emisora', connecting: 'Conectando…', playing: 'En directo', reconnecting: 'Recuperando la señal…', offline: 'Sin conexión',
  paused: 'En pausa', blocked: 'Toca para continuar', failed: 'La emisora no responde',
}
const button = { font: '600 17px system-ui', padding: '14px 16px', border: 0, borderRadius: 14, textAlign: 'left', background: '#2a2420', color: '#fff' } as const

export function BackgroundTest() {
  const { station, status } = useSyncExternalStore(player.subscribe, player.snapshot)
  const lines = useSyncExternalStore(subscribeLog, logLines)
  const [copied, setCopied] = useState(false)
  return (
    <main style={{ font: '16px/1.45 system-ui', background: '#14110f', color: '#f6f3ee', minHeight: '100dvh', boxSizing: 'border-box', margin: -8, padding: 'calc(env(safe-area-inset-top) + 20px) 18px calc(env(safe-area-inset-bottom) + 24px)' }}>
      <h1 style={{ font: '700 26px system-ui', margin: '0 0 4px' }}>Ondavera · prueba de audio</h1>
      {!isStandalone() && <p style={{ background: '#7a2a1c', padding: 12, borderRadius: 12 }}>Primero instálala: Compartir → Añadir a pantalla de inicio → Añadir. Luego ábrela desde su icono.</p>}
      <p role="status" style={{ fontSize: 19 }}>{station ? `${station.name}: ` : ''}{names[status]}</p>
      <div style={{ display: 'grid', gap: 8 }}>
        {stations.map((one) => <button key={one.id} style={{ ...button, background: one.id === station?.id ? '#b3402a' : button.background }} onClick={() => player.play(one, stations)}>{one.name}</button>)}
        <button style={{ ...button, background: '#3d5a4a' }} disabled={!station} onClick={() => player.toggle()}>Pausa / Reproducir</button>
      </div>
      <h2 style={{ fontSize: 19 }}>Pruebas</h2>
      <ol style={{ paddingLeft: 22 }}>
        <li>Pon una emisora y bloquea el iPhone 2 minutos.</li>
        <li>En la pantalla bloqueada: pausa, espera 15 segundos y reproduce.</li>
        <li>En la pantalla bloqueada: pulsa «siguiente».</li>
        <li>Ve a la pantalla de inicio y usa otra app 1 minuto.</li>
        <li>Con la radio sonando, activa el modo avión 20 segundos y quítalo.</li>
        <li>Cierra la app del todo, ábrela otra vez y pon una emisora.</li>
      </ol>
      <div style={{ display: 'grid', gap: 8 }}>
        <button style={{ ...button, background: '#b3402a' }} onClick={() => void navigator.clipboard.writeText(report()).then(() => setCopied(true))}>{copied ? 'Copiado. Pégalo en el chat' : 'Copiar informe'}</button>
        <button style={button} onClick={() => { clearLog(); setCopied(false) }}>Borrar informe</button>
      </div>
      <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, opacity: 0.8 }}>{lines.slice(-40).map(([when, event, detail]) => `${new Date(when).toLocaleTimeString('es-ES')} ${event} ${detail}`).reverse().join('\n')}</pre>
    </main>
  )
}
