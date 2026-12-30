import type { Language } from './types'
import { ZONES } from './zones'

/** Languages of the app, with the name each one gives itself. */
export const LANGUAGES: Record<Language, string> = {
  es: 'Español', en: 'English', da: 'Dansk', de: 'Deutsch', fr: 'Français', it: 'Italiano', nl: 'Nederlands', nb: 'Norsk', pl: 'Polski', pt: 'Português', ro: 'Romana', sv: 'Svenska',
}
export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(LANGUAGES, value)

export interface Phone { country: string; language: Language }

/** The time zone says where the phone is, without permissions and without asking any server. */
export function phoneCountry(zone: string | undefined, locales: readonly string[]): string {
  const found = zone && Object.entries(ZONES).find(([, zones]) => zones.split(' ').includes(zone))
  if (found) return found[0]
  for (const locale of locales) {
    const region = /[-_]([A-Z]{2})\b/.exec(locale)?.[1]
    if (region) return region
  }
  return 'ES'
}

const SAME: Record<string, Language> = { no: 'nb', nn: 'nb', ca: 'es', eu: 'es', gl: 'es' }

/** The first language of the phone that the app has. English when it has none. */
export function phoneLanguage(locales: readonly string[]): Language {
  for (const locale of locales) {
    const code = locale.toLowerCase().split(/[-_]/)[0]!
    const language = SAME[code] ?? code
    if (isLanguage(language)) return language
  }
  return 'en'
}

export function readPhone(): Phone {
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language]
  return { country: phoneCountry(new Intl.DateTimeFormat().resolvedOptions().timeZone, locales), language: phoneLanguage(locales) }
}
