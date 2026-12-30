import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { href, parseRoute, startServices, useLibrary, useRoute, useText, type Route } from './app'
import { Icon, type IconName } from './icons'
import { loadLanguage, type Text } from './i18n'
import { getLibrary } from './library'
import { Categories, Category, Countries, Country, Diagnostics, Explore, Favourites, Home, Install, Recents, Search, Settings } from './pages'
import { FullPlayer, MiniPlayer } from './PlayerView'
import './style.css'

const TABS: [route: string, icon: IconName, also: string[]][] = [
  ['home', 'home', ['settings', 'install', 'diagnostics']],
  ['explore', 'explore', ['countries', 'country', 'categories', 'category']],
  ['search', 'search', []],
  ['favourites', 'star', ['recents']],
]

function screen([name, first = '', second = '']: Route): ReactNode {
  switch (name) {
    case 'explore': return <Explore />
    case 'search': return <Search />
    case 'countries': return <Countries />
    case 'country': return <Country key={first} code={first} region={second} />
    case 'categories': return <Categories />
    case 'category': return <Category key={first} index={Number(first)} />
    case 'favourites': return <Favourites />
    case 'recents': return <Recents />
    case 'settings': return <Settings />
    case 'install': return <Install />
    case 'diagnostics': return <Diagnostics />
    default: return <Home />
  }
}

const positions = new Map<string, number>()

function App() {
  const route = useRoute()
  const text = useText()
  const { appearance, language } = useLibrary()
  const under = useRef<Route>(parseRoute(''))
  const playing = route[0] === 'player'
  if (!playing) under.current = route
  const page = under.current
  const key = page.join('/')

  useEffect(() => { document.documentElement.lang = language }, [language])
  useLayoutEffect(() => {
    if (appearance === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = appearance
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
      const dark = appearance === 'auto' ? meta.media.includes('dark') : appearance === 'dark'
      meta.content = dark ? '#04060a' : '#e6ebed'
    })
  }, [appearance])
  // Each screen returns to where it was.
  useLayoutEffect(() => {
    scrollTo(0, positions.get(key) ?? 0)
    const save = () => positions.set(key, scrollY)
    addEventListener('scroll', save, { passive: true })
    return () => removeEventListener('scroll', save)
  }, [key])

  return (
    <>
      <div className="app" inert={playing}>
        <a className="skip" href="#content" onClick={(event) => { event.preventDefault(); document.getElementById('content')?.focus() }}>{text('skip')}</a>
        <main id="content" tabIndex={-1} key={page[0] === 'country' ? `country/${page[1]}` : key}>{screen(page)}</main>
        <div className="dock">
          <MiniPlayer />
          <nav aria-label="RadioSat">
            {TABS.map(([name, icon, also]) => (
              <a key={name} href={href(name)} aria-current={page[0] === name ? 'page' : also.includes(page[0]) ? 'true' : undefined}><Icon name={icon} /><span>{text(name as Text)}</span></a>
            ))}
          </nav>
        </div>
      </div>
      {playing && <FullPlayer />}
    </>
  )
}

void loadLanguage(getLibrary().language).then(() => {
  startServices()
  createRoot(document.getElementById('root')!).render(<App />)
})
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
