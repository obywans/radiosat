import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { rowsFrom, search } from '../../src/catalog'
import { categoryNames, loadLanguage, translate, type Text } from '../../src/i18n'
import { parse } from '../../src/library'
import { LANGUAGES, phoneCountry, phoneLanguage } from '../../src/phone'
import type { Language } from '../../src/types'

describe('the phone', () => {
  it('knows the country from the time zone, not from the language', () => {
    expect(phoneCountry('Europe/Stockholm', ['es-ES'])).toBe('SE')
    expect(phoneCountry('Europe/Madrid', ['ro-RO'])).toBe('ES')
    expect(phoneCountry('Atlantic/Canary', [])).toBe('ES')
    expect(phoneCountry('Africa/Dar_es_Salaam', ['en-GB'])).toBe('TZ')
    expect(phoneCountry('Asia/Calcutta', [])).toBe('IN')
  })
  it('uses the region of the language when the zone has no country', () => {
    expect(phoneCountry('UTC', ['sv', 'sv-SE'])).toBe('SE')
    expect(phoneCountry(undefined, ['en'])).toBe('ES')
  })
  it('takes the first language that the app has', () => {
    expect(phoneLanguage(['sv-SE', 'en'])).toBe('sv')
    expect(phoneLanguage(['fi-FI', 'de-DE'])).toBe('de')
    expect(phoneLanguage(['nn-NO'])).toBe('nb')
    expect(phoneLanguage(['ca-ES'])).toBe('es')
    expect(phoneLanguage(['ja-JP'])).toBe('en')
  })
})

describe('saved settings', () => {
  const sweden = { country: 'SE', language: 'sv' } as const
  const read = (saved: object, phone: Parameters<typeof parse>[1] = sweden) => parse(JSON.stringify(saved), phone)
  it('follow the phone until the listener chooses', () => {
    expect(read({ country: 'ES', region: 'Andalucía', language: 'es', ownCountry: false, ownLanguage: false })).toMatchObject({ country: 'SE', region: '', language: 'sv' })
    expect(read({ country: 'ES', region: 'Andalucía', language: 'es', ownCountry: true, ownLanguage: true })).toMatchObject({ country: 'ES', region: 'Andalucía', language: 'es' })
  })
  it('keep what older versions had', () => {
    expect(read({ country: 'ES', region: 'Andalucía', language: 'es' }, { country: 'ES', language: 'es' })).toMatchObject({ country: 'ES', region: 'Andalucía', language: 'es', ownCountry: false, ownLanguage: false })
    expect(read({ country: 'RO', language: 'es' })).toMatchObject({ country: 'RO', language: 'es', ownCountry: true, ownLanguage: true })
    expect(read({ country: 'ES', language: 'en' })).toMatchObject({ country: 'SE', language: 'sv' })
  })
})

describe('languages', () => {
  const folder = new URL('../../src/lang/', import.meta.url)
  const spanish = Object.keys(JSON.parse(readFileSync(new URL('sv.json', folder), 'utf8')) as object)
  it('has a file for each one', () => {
    expect(readdirSync(folder).map((name) => name.slice(0, 2)).sort()).toEqual(Object.keys(LANGUAGES).filter((code) => code !== 'es' && code !== 'en').sort())
  })
  it.each(Object.keys(LANGUAGES) as Language[])('%s has every text, with its values', async (language) => {
    await loadLanguage(language)
    expect(categoryNames(language)).toHaveLength(14)
    for (const key of spanish.filter((one) => one !== 'categoryList') as Text[]) {
      const written = translate(language, key, '¤')
      expect(written, key).toBeTruthy()
      expect(written.includes('¤'), `${language} ${key}`).toBe(translate('es', key, '¤').includes('¤'))
      if (language !== 'en' && key === 'save') expect(written).not.toBe(translate('en', key))
    }
    expect(translate(language, 'compass')).toHaveLength(4)
  })
  it('writes Romanian without marks', async () => {
    const file = readFileSync(new URL('ro.json', folder), 'utf8')
    expect(file.normalize('NFD')).not.toMatch(/\p{Mn}/u)
  })
  it('searches in the language of the app', () => {
    const rows = rowsFrom({ pageSize: 100, places: ['', 'Berlin'], languages: ['', 'german'], countries: { DE: [['Eins', 0, 1, 1, '', 0, 1]], ES: [['Uno', 0, 0, 0, '', 0, 1]] } })
    const names = (text: string) => search(rows, { text }, 'SE', 'sv').map((row) => row.name.trim())
    expect(names('tyskland')).toEqual(['eins'])
    expect(names('tyska')).toEqual(['eins'])
    expect(names('alemania')).toEqual(['eins'])
  })
})
