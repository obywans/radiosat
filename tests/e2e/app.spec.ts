import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const SCREENS = ['', 'explore', 'search', 'countries', 'country/ES', 'country/ES/Andaluc%C3%ADa', 'categories', 'category/0', 'favourites', 'recents', 'settings', 'install', 'diagnostics']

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

test('keeps the favourites and the settings after closing', async ({ page }) => {
  await page.goto('#/country/ES')
  const star = page.locator('.row .star').first()
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  const name = await page.locator('.row strong').first().textContent()
  await page.goto('#/settings')
  await page.getByLabel('Mi comunidad o región').selectOption('Andalucía')
  await page.getByLabel('Aspecto').selectOption('dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.goto('#/favourites')
  await expect(page.locator('.row strong').first()).toHaveText(name!)
  await page.goto('#/home')
  await expect(page.getByRole('heading', { name: 'Cerca de ti: Andalucía' })).toBeVisible()
})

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
  await page.getByRole('button', { name: 'Reproducir: Cadena SER', exact: true }).click()
  await page.getByRole('link', { name: /^Reproductor/ }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('En directo', { timeout: 50_000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Pausa' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('En pausa')
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await page.goto('#/recents')
  await expect(page.locator('.row strong').first()).toHaveText('Cadena SER')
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
