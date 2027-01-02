import { player } from './app'
import { getClock } from './clock'
import { isActive } from './player'

/**
 * The app opens from its saved copy, so a new version waits for the next start. An installed app can
 * live for days: load the new one as soon as the radio is silent and the app is on screen.
 */
export function followVersions(url: string): void {
  const worker = navigator.serviceWorker
  const updating = worker.controller !== null
  let waiting = false
  const apply = () => {
    if (waiting && document.visibilityState === 'visible' && !isActive(player.snapshot().status) && player.snapshot().status !== 'standby' && !getClock().sleepAt && !getClock().alarmAt) location.reload()
  }
  worker.addEventListener('controllerchange', () => { waiting = updating; apply() })
  player.subscribe(apply)
  void worker.register(url).then((registration) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return
      apply()
      void registration.update().catch(() => undefined)
    })
  }).catch(() => undefined)
}
