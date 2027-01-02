import { useState } from 'react'
import { createPortal } from 'react-dom'
import { player, usePlayer, useText } from './app'
import { setSleep } from './clock'

/** "Exit" of the opening screen: silence, and a screen that says how to close the app. */
export function Exit() {
  const text = useText()
  const { station, status } = usePlayer()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="pill exit" onClick={() => { setSleep(0); if (station) player.off(); setOpen(true) }}>{text('exit')}</button>
      {open && createPortal(
        <div className="player off" role="dialog" aria-modal="true" aria-label={text('offTitle')}>
          <h1>{text('offTitle')}</h1>
          <p>{text('offHint')}</p>
          <button className="pill strong" onClick={() => { setOpen(false); if (status === 'idle') player.resume() }}>{text('offBack')}</button>
        </div>, document.body)}
    </>
  )
}
