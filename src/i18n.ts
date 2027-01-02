import type { Language } from './types'

type Dictionary = typeof es & { categoryList: string[] }

const es = {
  home: 'Inicio', explore: 'Explorar', search: 'Buscar', favourites: 'Favoritas', recents: 'Recientes', settings: 'Ajustes',
  countries: 'Países', categories: 'Categorías', player: 'Reproductor', back: 'Atrás', close: 'Cerrar', seeAll: 'Ver todo',
  play: 'Reproducir', pause: 'Pausa', next: 'Emisora siguiente', previous: 'Emisora anterior', volume: 'Volumen', airplay: 'AirPlay',
  addFavourite: 'Añadir a favoritas', moveUp: 'Subir', moveDown: 'Bajar', edit: 'Ordenar', done: 'Hecho',
  idle: 'Elige una emisora', connecting: 'Conectando…', playing: 'En directo', reconnecting: 'Recuperando la señal…', offline: 'Sin conexión. Seguirá al volver la red.',
  paused: 'En pausa', blocked: 'Toca reproducir para continuar', failed: 'La emisora no responde. Prueba más tarde o elige otra.',
  liveFrom: 'En directo desde', lastSignal: 'Última señal', tuning: 'Buscando señal en', tagline: '{0} emisoras.\nUn planeta en directo.', exploreWorld: 'Explorar el mundo', onAir: 'En el aire', turnGlobe: 'Gira la Tierra o toca un lugar', listenHere: 'Ver emisoras',
  national: 'Grandes cadenas de España', popularIn: 'Más escuchadas: {0}', near: 'Cerca de ti: {0}', europe: 'Europa', world: 'Resto del mundo',
  chooseRegion: 'Elige tu comunidad', chooseRegionHint: 'Aquí verás tus emisoras locales.',
  searchHint: 'Emisora, ciudad, país, idioma o género', clear: 'Borrar', allCountries: 'Todos los países', allLanguages: 'Todos los idiomas', allGenres: 'Todos los géneros', allRegions: 'Todas las zonas',
  results: '{0} emisoras', oneResult: '1 emisora', noResults: 'No hay emisoras con esa búsqueda.', noResultsHint: 'Prueba con menos palabras o quita un filtro.',
  directory: 'Buscar «{0}» en el directorio completo', directoryTitle: 'Directorio completo', directoryHint: 'Estas emisoras no están comprobadas. Alguna puede no sonar.', directoryEmpty: 'El directorio no tiene más emisoras con ese nombre.',
  country: 'País', language: 'Idioma', genre: 'Género', region: 'Zona', filterCountries: 'Buscar un país',
  noFavourites: 'Todavía no tienes favoritas.', noFavouritesHint: 'Toca la estrella de una emisora y la verás aquí.', noRecents: 'Todavía no has escuchado nada.', noRecentsHint: 'Las emisoras que pongas aparecerán aquí.', clearRecents: 'Borrar recientes',
  loading: 'Cargando emisoras…', loadFailed: 'No se pudo cargar el catálogo.', retry: 'Reintentar', onlyIn: 'Solo {0}', everywhere: 'Todo el mundo',
  appearance: 'Aspecto', auto: 'Automático', light: 'Claro', dark: 'Oscuro', appLanguage: 'Idioma de la app', myCountry: 'Mi país', myRegion: 'Mi comunidad o región', none: 'Sin elegir',
  logos: 'Mostrar logotipos', logosHint: 'Se cargan desde la web de cada emisora. Sin ellos verás un mapa de su zona.', liveCounter: 'Contador en directo', liveHint: 'Cuenta las apps abiertas ahora. No envía quién eres ni qué escuchas.', liveOne: '1 persona usa RadioSat ahora', liveMany: '{0} personas usan RadioSat ahora',
  install: 'Instalar en el iPhone', installShort: 'Ponla en tu pantalla de inicio', installHint: 'Se abre como una app y no caduca.',
  install1: 'Abre esta página en Safari. Si el enlace se abrió dentro de WhatsApp u otra app, cópialo y pégalo en Safari.', install2: 'Toca el botón de menú ··· junto a la dirección y después «Compartir». Si ya ves el botón Compartir, tócalo.', install3: 'Toca «Ver más», el botón con la flecha hacia abajo. Después toca «Añadir a pantalla de inicio». Si no ves «Ver más», baja por la lista.', install4: 'Si aparece «Abrir como app web», actívalo. Toca «Añadir».', install5: 'Busca el icono de RadioSat en la pantalla de inicio; puede estar en la última página. Ábrelo y añade allí tus favoritas.',
  installNote: 'La app instalada guarda sus propias favoritas, aparte de las de Safari. No usa certificados, así que no caduca a los 7 días. Funciona mientras esta página siga publicada en GitHub Pages.',
  pauseNote: 'Si pausas desde la pantalla bloqueada y pasan unos segundos, iOS detiene la app. Ábrela para seguir escuchando.',
  diagnostics: 'Diagnóstico de audio', diagnosticsHint: 'Registro local de cortes y reconexiones. Solo sale de aquí si lo copias.', copy: 'Copiar informe', copied: 'Copiado', clearLog: 'Borrar registro',
  about: 'Acerca de', aboutText: 'Sin anuncios, sin cuenta, sin pagos y sin rastreo. La app no añade publicidad; la que emite cada emisora forma parte de su programa.',
  sources: 'Emisoras: Radio Browser, directorio comunitario de dominio público. Lugares: GeoNames, CC BY 4.0. Los nombres y logotipos son de sus emisoras.',
  privacy: 'Privacidad', code: 'Código fuente', website: 'Web de la emisora', checked: 'Catálogo comprobado el {0}', skip: 'Ir al contenido', live: 'Sonando',
  save: 'Guardar preferencias', saved: 'Preferencias guardadas', unsaved: 'Tienes cambios sin guardar.', autoPhone: 'Automático: {0}', autoHint: 'Automático sigue el idioma y la zona horaria del teléfono.',
  standby: 'Despertador puesto', ringing: 'Despertador', presetHint: 'Toca + para guardar. Mantén pulsado para cambiar.', sleep: 'Apagar en', alarm: 'Despertador', alarmOn: 'Activar', alarmOff: 'Quitar', alarmHint: 'Deja RadioSat abierta y con cargador. Pon también la alarma del reloj.', backupSave: 'Guardar copia de favoritas', backupLoad: 'Recuperar copia', backupFailed: 'Ese archivo no es una copia de RadioSat.',
  /** Letters of north, south, east and west. */
  compass: 'NSEO',
}

const en: typeof es = {
  home: 'Home', explore: 'Explore', search: 'Search', favourites: 'Favourites', recents: 'Recent', settings: 'Settings',
  countries: 'Countries', categories: 'Categories', player: 'Player', back: 'Back', close: 'Close', seeAll: 'See all',
  play: 'Play', pause: 'Pause', next: 'Next station', previous: 'Previous station', volume: 'Volume', airplay: 'AirPlay',
  addFavourite: 'Add to favourites', moveUp: 'Move up', moveDown: 'Move down', edit: 'Reorder', done: 'Done',
  idle: 'Choose a station', connecting: 'Connecting…', playing: 'Live', reconnecting: 'Recovering the signal…', offline: 'No connection. It resumes when the network returns.',
  paused: 'Paused', blocked: 'Tap play to continue', failed: 'The station does not answer. Try later or choose another.',
  liveFrom: 'Live from', lastSignal: 'Last signal', tuning: 'Finding the signal in', tagline: '{0} stations.\nOne planet, live.', exploreWorld: 'Explore the world', onAir: 'On air', turnGlobe: 'Turn the Earth or touch a place', listenHere: 'See stations',
  national: 'National networks of Spain', popularIn: 'Most played: {0}', near: 'Near you: {0}', europe: 'Europe', world: 'Rest of the world',
  chooseRegion: 'Choose your region', chooseRegionHint: 'Your local stations will appear here.',
  searchHint: 'Station, city, country, language or genre', clear: 'Clear', allCountries: 'All countries', allLanguages: 'All languages', allGenres: 'All genres', allRegions: 'All areas',
  results: '{0} stations', oneResult: '1 station', noResults: 'No stations match this search.', noResultsHint: 'Try fewer words or remove a filter.',
  directory: 'Search “{0}” in the full directory', directoryTitle: 'Full directory', directoryHint: 'These stations are not checked. Some may not play.', directoryEmpty: 'The directory has no more stations with that name.',
  country: 'Country', language: 'Language', genre: 'Genre', region: 'Area', filterCountries: 'Find a country',
  noFavourites: 'You have no favourites yet.', noFavouritesHint: 'Tap the star of a station to keep it here.', noRecents: 'You have not played anything yet.', noRecentsHint: 'The stations you play will appear here.', clearRecents: 'Clear recent stations',
  loading: 'Loading stations…', loadFailed: 'The catalogue could not load.', retry: 'Try again', onlyIn: 'Only {0}', everywhere: 'Worldwide',
  appearance: 'Appearance', auto: 'Automatic', light: 'Light', dark: 'Dark', appLanguage: 'App language', myCountry: 'My country', myRegion: 'My region', none: 'Not chosen',
  logos: 'Show logos', logosHint: 'They load from the website of each station. Without them you see a map of its area.', liveCounter: 'Live counter', liveHint: 'It counts the apps open now. It does not send who you are or what you hear.', liveOne: '1 person is using RadioSat now', liveMany: '{0} people are using RadioSat now',
  install: 'Install on iPhone', installShort: 'Put it on your Home Screen', installHint: 'It opens like an app and does not expire.',
  install1: 'Open this page in Safari. If the link opened inside WhatsApp or another app, copy it and paste it into Safari.', install2: 'Tap the ··· menu button next to the address, then “Share”. If you already see the Share button, tap it.', install3: 'Tap “View More”, the button with the down arrow. Then tap “Add to Home Screen”. If you do not see “View More”, scroll down the list.', install4: 'If you see “Open as Web App”, turn it on. Tap “Add”.', install5: 'Find the RadioSat icon on your Home Screen; it may be on the last page. Open it and add your favourites there.',
  installNote: 'The installed app keeps its own favourites, separate from Safari. It uses no certificates, so it does not expire after 7 days. It works while this page stays published on GitHub Pages.',
  pauseNote: 'If you pause from the Lock Screen, iOS stops the app after a few seconds. Open it to keep listening.',
  diagnostics: 'Audio diagnostics', diagnosticsHint: 'Local log of cuts and reconnections. It leaves this device only if you copy it.', copy: 'Copy report', copied: 'Copied', clearLog: 'Clear log',
  about: 'About', aboutText: 'No advertising, no account, no payments and no tracking. The app adds no adverts; those on air belong to each station.',
  sources: 'Stations: Radio Browser, a public domain community directory. Places: GeoNames, CC BY 4.0. Names and logos belong to their stations.',
  privacy: 'Privacy', code: 'Source code', website: 'Station website', checked: 'Catalogue checked on {0}', skip: 'Skip to content', live: 'Playing',
  save: 'Save preferences', saved: 'Preferences saved', unsaved: 'You have unsaved changes.', autoPhone: 'Automatic: {0}', autoHint: 'Automatic follows the language and time zone of the phone.',
  standby: 'Alarm set', ringing: 'Alarm', presetHint: 'Tap + to save. Hold to replace.', sleep: 'Stop in', alarm: 'Alarm', alarmOn: 'Set', alarmOff: 'Remove', alarmHint: 'Keep RadioSat open and on charge. Set the clock alarm too.', backupSave: 'Save a copy of favourites', backupLoad: 'Restore a copy', backupFailed: 'That file is not a RadioSat copy.',
  compass: 'NSEW',
}

/** Spanish and English travel with the app. The others load when they are needed. */
const ready: Partial<Record<Language, Dictionary>> = {
  es: { ...es, categoryList: ['Noticias y tertulia', 'Deportes', 'Pop y éxitos', 'Rock e indie', 'Electrónica', 'Latina', 'Flamenco y copla', 'Clásica', 'Jazz, blues y soul', 'Clásicos', 'Urbana', 'Relax', 'Cultura y mundo', 'Religión'] },
  en: { ...en, categoryList: ['News & talk', 'Sports', 'Pop & hits', 'Rock & indie', 'Electronic', 'Latin', 'Flamenco & copla', 'Classical', 'Jazz, blues & soul', 'Oldies', 'Urban', 'Chill', 'Culture & world', 'Religion'] },
}
const files = import.meta.glob<Dictionary>('./lang/*.json', { import: 'default' })

export type Text = keyof typeof es

/** Without the file, for example with no network, the app speaks English until it opens again. */
export async function loadLanguage(language: Language): Promise<void> {
  if (ready[language]) return
  try { ready[language] = await files[`./lang/${language}.json`]!() } catch { /* English */ }
}

const dictionary = (language: Language): Dictionary => ready[language] ?? ready.en!
export const categoryNames = (language: Language): string[] => dictionary(language).categoryList
export const translate = (language: Language, key: Text, value?: string | number): string =>
  dictionary(language)[key].replace('{0}', () => String(value ?? ''))
