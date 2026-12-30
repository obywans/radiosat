export interface Station {
  id: string
  name: string
  url: string
  logo: string
  home: string
  country: string
  region: string
  city: string
  language: string
  tags: string[]
  categories: number
  codec: string
  bitrate: number
}

export type Appearance = 'auto' | 'light' | 'dark'
export type Language = 'es' | 'en' | 'da' | 'de' | 'fr' | 'it' | 'nl' | 'nb' | 'pl' | 'pt' | 'ro' | 'sv'
