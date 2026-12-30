/**
 * Local log of what the audio does. It never leaves the device unless the listener copies it.
 * It exists because background playback on iOS can only be proved on a real iPhone.
 */
const KEY = 'ondavera.log'
const LIMIT = 400

type Line = [time: number, event: string, detail: string]

let lines: Line[] = read()
const listeners = new Set<() => void>()

function read(): Line[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? (saved as Line[]) : []
  } catch {
    return []
  }
}

export function record(event: string, detail = ''): void {
  lines = [...lines.slice(1 - LIMIT), [Date.now(), event, detail]]
  try { localStorage.setItem(KEY, JSON.stringify(lines)) } catch { /* no space or private mode: the log stays in memory */ }
  listeners.forEach((listener) => listener())
}

export function clearLog(): void {
  lines = []
  try { localStorage.removeItem(KEY) } catch { /* nothing to remove */ }
  listeners.forEach((listener) => listener())
}

export const logLines = (): Line[] => lines
export const subscribeLog = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const isStandalone = (): boolean =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function report(): string {
  const time = (value: number) => new Date(value).toLocaleTimeString('es-ES', { hour12: false })
  return [
    `Ondavera · ${new Date().toLocaleString('es-ES')}`,
    `${isStandalone() ? 'instalada' : 'en Safari'} · ${navigator.userAgent}`,
    ...lines.map(([when, event, detail]) => `${time(when)} ${event}${detail ? ` · ${detail}` : ''}`),
  ].join('\n')
}

/**
 * Compares the clock with the seconds of sound between leaving the app and returning.
 * Equal figures mean that the radio kept sounding. It needs no timers, which iOS may stop.
 */
export function watchBackground(secondsHeard: () => number, status: () => string): void {
  let left: { at: number; heard: number } | undefined
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      left = { at: Date.now(), heard: secondsHeard() }
      record('hidden', status())
    } else if (left) {
      const away = (Date.now() - left.at) / 1000
      record('visible', `${status()}; away ${away.toFixed(0)} s, sound ${(secondsHeard() - left.heard).toFixed(0)} s`)
      left = undefined
    }
  })
}
