import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SCREENS = ['', 'explore', 'search', 'countries', 'country/ES', 'country/ES/Andaluc%C3%ADa', 'categories', 'category/0', 'favourites', 'recents', 'settings', 'install', 'diagnostics']

const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Guardar preferencias' }).click()
  await expect(page.getByText('Preferencias guardadas')).toBeVisible()
}

test('starts with the national networks and loads code only from its own site', async ({ page, baseURL }) => {
  const foreign: string[] = []
  page.on('request', (request) => {
    if (!request.url().startsWith(new URL(baseURL!).origin) && !/^(data|blob):/.test(request.url()) && request.resourceType() !== 'image') foreign.push(request.url())
  })
  await page.goto('')
  await expect(page.getByRole('heading', { name: 'Grandes cadenas de España' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reproducir: Cadena SER' }).first()).toBeVisible()
  await page.waitForTimeout(1500)
  expect(foreign).toEqual([])
  expect((await page.context().cookies()).length).toBe(0)
})

test('uses the wide letter in every title', async ({ page }) => {
  for (const screen of ['', 'explore', 'search']) {
    await page.goto(`#/${screen}`)
    await expect(page.getByRole('heading', { level: 2 }).or(page.getByRole('heading', { level: 1 })).first()).toBeVisible()
    const titles = await page.locator('h1, h2, .categories a').evaluateAll((all) => all.map((one) => `${getComputedStyle(one).fontFamily.split(',')[0]} ${parseFloat(getComputedStyle(one).fontStretch) > 100}`))
    expect(new Set(titles)).toEqual(new Set(['Archivo true']))
  }
})

test('shows how many people are here, and nothing without a connection', async ({ page }) => {
  let server: { send(text: string): void; close(): Promise<void> } | undefined
  await page.routeWebSocket('ws://localhost:4999', (socket) => { server = socket; socket.send('1284') })
  await page.goto('')
  await expect(page.getByRole('img', { name: '1284 personas usan RadioSat ahora' })).toHaveText('LIVE 1284')
  server!.send('1')
  await expect(page.getByRole('img', { name: '1 persona usa RadioSat ahora' })).toBeVisible()
  await page.goto('#/settings')
  await page.getByLabel('Contador en directo').uncheck()
  await save(page)
  await page.goto('#/home')
  await expect(page.locator('.tagline')).toBeVisible()
  await expect(page.locator('.live')).toHaveCount(0)
})

test('searches by name, city, language and genre', async ({ page }) => {
  await page.goto('#/search')
  const field = page.getByRole('searchbox')
  await field.fill('los 40')
  await expect(page.locator('.row-main').first()).toContainText(/LOS ?40/i)
  await field.fill('marbella')
  await expect(page.locator('.row-main').first()).toContainText(/marbella/i)
  await field.fill('')
  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('catalan')
  await expect(page.locator('.count')).toContainText('emisoras')
  await page.getByRole('combobox', { name: 'Género' }).selectOption('0')
  await expect(page.locator('.row').first()).toBeVisible()
  await field.fill('xqzxqz')
  await expect(page.getByText('No hay emisoras con esa búsqueda.')).toBeVisible()
})

test('searches from the home screen without losing the keyboard', async ({ page }) => {
  await page.goto('')
  const field = page.getByRole('searchbox')
  await expect(field).toBeInViewport()
  await field.click()
  await page.evaluate(() => scrollTo(0, 60))
  await page.keyboard.type('marbella', { delay: 40 })
  await expect(field).toHaveValue('marbella')
  await expect(field).toBeFocused()
  await expect(page.locator('.row-main').first()).toContainText(/marbella/i)
  await expect(page.locator('.row-main').first()).toBeInViewport()
  await expect(page.locator('.shelf')).toHaveCount(0)
  await page.getByRole('button', { name: 'Borrar' }).click()
  await expect(page.getByRole('heading', { name: 'Grandes cadenas de España' })).toBeVisible()
  await expect(page.locator('.row')).toHaveCount(0)
})

test('keeps the favourites and the settings after closing', async ({ page }) => {
  await page.goto('#/country/ES')
  const star = page.locator('.row .star').first()
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  const name = await page.locator('.row strong').first().textContent()
  await page.goto('#/settings')
  await page.getByLabel('Mi comunidad o región').selectOption('Andalucía')
  await page.getByLabel('Aspecto').selectOption('light')
  await expect(page.getByText('Tienes cambios sin guardar.')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await save(page)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.goto('#/favourites')
  await expect(page.locator('.row strong').first()).toHaveText(name!)
  await page.goto('#/home')
  await expect(page.getByRole('heading', { name: 'Cerca de ti: Andalucía' })).toBeVisible()
})

test.describe('on a phone in Sweden', () => {
  test.use({ locale: 'sv-SE', timezoneId: 'Europe/Stockholm' })
  test('speaks Swedish and starts with Sweden, until the listener saves another choice', async ({ page }) => {
    await page.goto('')
    await expect(page.locator('html')).toHaveAttribute('lang', 'sv')
    await expect(page.getByRole('heading', { name: 'Mest spelade: Sverige' })).toBeVisible()
    await page.goto('#/settings')
    const country = page.getByLabel('Mitt land'), language = page.getByLabel('Appens språk')
    await expect(country.locator('option:checked')).toHaveText('Automatiskt: Sverige')
    await expect(language.locator('option:checked')).toHaveText('Automatiskt: Svenska')
    await country.selectOption('RO')
    await language.selectOption('es')
    await expect(page.locator('html')).toHaveAttribute('lang', 'sv')
    await page.getByRole('button', { name: 'Spara inställningar' }).click()
    await expect(page.getByText('Preferencias guardadas')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Mi país').locator('option:checked')).toHaveText('Rumanía')
    await page.goto('#/home')
    await expect(page.getByRole('heading', { name: 'Más escuchadas: Rumanía' })).toBeVisible()
  })
})

for (const locale of ['de-DE', 'fr-FR', 'pl-PL', 'ro-RO', 'nl-NL', 'pt-PT']) {
  test.describe(locale, () => {
    test.use({ locale })
    test('fits on a small phone', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 })
      for (const screen of ['', 'explore', 'search', 'settings', 'install', 'diagnostics']) {
        await page.goto(`#/${screen}`)
        await expect(page.locator('html')).toHaveAttribute('lang', locale.slice(0, 2))
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), screen).toBeLessThanOrEqual(0)
      }
    })
  })
}

test('fits in every width without moving sideways', async ({ page }) => {
  test.setTimeout(120_000)
  for (const width of [320, 430, 820, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    for (const screen of SCREENS) {
      await page.goto(`#/${screen}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${screen} at ${width}`).toBeLessThanOrEqual(0)
    }
  }
})

for (const scheme of ['light', 'dark'] as const) {
  test(`has no accessibility faults in ${scheme}`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.goto('#/settings')
    await page.getByLabel('Aspecto').selectOption(scheme)
    await save(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
    for (const screen of SCREENS) {
      await page.goto(`#/${screen}`)
      await expect(page.locator('.skeleton')).toHaveCount(0)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
      expect(violations.map((one) => `${screen}: ${one.id} ${one.nodes[0]?.html.slice(0, 160)}`)).toEqual([])
    }
  })
}

test('plays a real station, shows it and remembers it', async ({ page }) => {
  test.setTimeout(90_000) // Chrome 161 needs more than 30 s to start a live MP3
  await page.goto('#/search')
  await page.getByRole('searchbox').fill('cadena ser')
  await page.getByRole('button', { name: /^Reproducir: Cadena SER 🇪🇸/u }).first().click()
  await page.getByRole('link', { name: /^Reproductor/ }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('En directo', { timeout: 50_000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Pausa' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('En pausa')
  await page.getByRole('button', { name: 'Ver emisoras' }).click()
  await page.goto('#/recents')
  await expect(page.locator('.row strong').first()).toHaveText('Cadena SER')
})

test('the installed app opens on the home screen, with exit', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true })
    const station = { id: 'x', name: 'Radio Prueba de nombre muy largo para la pantalla', url: 'https://example.invalid/live', logo: '', home: '', country: 'ES', region: '', city: '', language: '', tags: [], categories: 0, codec: '', bitrate: 0 }
    localStorage.setItem('radiosat.library', JSON.stringify({ last: station, favourites: [], look: 2 }))
    // What the Lock Screen receives.
    const handlers: Record<string, boolean> = ((window as unknown as { handlers: Record<string, boolean> }).handlers = {})
    // On the prototype: WebKit can drop a property set on the object itself.
    if (typeof MediaSession === 'undefined') return
    const set = MediaSession.prototype.setActionHandler
    MediaSession.prototype.setActionHandler = function (action, run) { handlers[action] = !!run; set.call(this, action, run) }
  })
  await page.goto('')
  await expect(page.locator('.stage-title')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('heading', { name: 'Radio apagada' })).toBeVisible()
  await page.goto('#/player')
  await page.reload()
  const player = page.getByRole('dialog')
  await expect(player.getByRole('heading', { name: /^Radio Prueba/ })).toBeVisible()
  await expect(player.getByRole('button', { name: 'Emisora siguiente' }).or(player.getByRole('button', { name: /iguiente/ }))).toBeEnabled()
  await expect.poll(() => page.evaluate(() => (window as unknown as { handlers: Record<string, boolean> }).handlers)).toMatchObject({ previoustrack: true, nexttrack: true })
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(player.getByRole('button', { name: /^(Reproducir|Pausa)$/ })).toBeInViewport({ ratio: 1 })
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((one) => `${one.id} ${one.nodes[0]?.html.slice(0, 160)}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await player.getByRole('button', { name: 'Ver emisoras' }).click()
  await page.goBack()
  await player.getByRole('button', { name: 'Ver emisoras' }).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.locator('.stage-title')).toBeVisible()
  await page.getByRole('button', { name: /^Reproducir: / }).first().click()
  await expect(player).toBeVisible()
})

test('keeps a station in one of the six keys and opens the sleep timer', async ({ page }) => {
  await page.goto('#/country/ES')
  await page.locator('.row-main').first().click()
  await page.getByRole('link', { name: /^Reproductor/ }).click()
  const keys = page.locator('.presets button')
  await expect(keys).toHaveCount(6)
  await keys.nth(2).click()
  await expect(keys.nth(2)).toHaveClass('on')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('heading', { name: 'Radio apagada' })).toBeVisible()
  await page.getByRole('button', { name: 'Encender' }).click()
  await expect(keys.nth(2)).toHaveClass('on')
  await page.reload()
  await expect(page.locator('.stage-title')).toBeVisible()
  await page.goto('#/country/ES')
  await page.locator('.row-main').first().click()
  await page.getByRole('link', { name: /^Reproductor/ }).click()
  await expect(keys.nth(2)).toHaveClass('on')
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(page.getByRole('dialog').getByRole('button', { name: /^(Reproducir|Pausa)$/ })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Apagar en' }).click()
  await page.getByRole('button', { name: '15 min' }).click()
  await expect(page.getByRole('button', { name: 'Borrar' })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((one) => `${one.id} ${one.nodes[0]?.html.slice(0, 160)}`)).toEqual([])
})

test('opens without network after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright only controls the network of service workers in Chromium')
  await page.goto('')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.goto('#/search')
  await expect(page.locator('.row').first()).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('#/home')
  await expect(page.getByRole('heading', { name: 'Grandes cadenas de España' })).toBeVisible()
  const audioCached = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).map((one) => one.url)))).flat().filter((url) => !url.startsWith(location.origin)))
  expect(audioCached).toEqual([])
})

test('has a manifest that can be installed', async ({ request }) => {
  const manifest = await (await request.get('manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ id: '/radiosat/', display: 'standalone', start_url: './', scope: './' })
  for (const icon of manifest.icons) {
    const body = await (await request.get(icon.src)).body()
    expect(`${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`).toBe(icon.sizes)
  }
})
