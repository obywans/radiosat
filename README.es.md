# RadioSat

Radio en directo del mundo para el iPhone. Es una app web: se instala desde Safari, sin App Store y sin certificados.

**https://obywans.github.io/radiosat/**

Inglés: [README.md](README.md)

No tiene anuncios, cuenta, pagos ni rastreo. La publicidad que emite cada emisora forma parte de su programa y la app no la modifica.

## Instalar en el iPhone

1. Abre la dirección en Safari.
2. Toca Compartir. Si no lo ves, toca antes el botón de menú que está junto a la dirección.
3. Toca «Ver más» y después «Añadir a pantalla de inicio». Si no ves «Ver más», baja por la lista.
4. Deja activado «Abrir como app web» y toca «Añadir».
5. Abre RadioSat desde su icono y añade allí tus favoritas. La app instalada no comparte datos con Safari.

La app no caduca a los 7 días porque no lleva firma. Depende de que esta página siga publicada en GitHub Pages.

## Qué incluye

- 45.756 emisoras de 227 países o territorios, 1.958 de ellas en España. Europa, Asia y África se comprobaron de nuevo en WebKit, el motor de Safari, el 2 de enero de 2027. De una emisora con varios enlaces queda el de mayor calidad.
- Búsqueda por nombre, ciudad, país, idioma y género.
- Favoritas con orden propio, emisoras recientes y última emisora.
- Seis emisoras fijas en el reproductor y apagado automático.
- Copia de las favoritas en un archivo.
- Botón de chat cuando la emisora publica en su web un WhatsApp, un Telegram o un chat.
- Reconexión automática. Si la dirección de una emisora cambia, la app pide la nueva a Radio Browser.
- Controles en la pantalla bloqueada y AirPlay, donde iOS los permite.
- Aspecto claro y oscuro.
- En 12 idiomas: español, inglés, alemán, danés, francés, italiano, neerlandés, noruego, polaco, portugués, rumano y sueco. La app toma el idioma del teléfono y, si no lo tiene, usa el inglés.
- «Mi país» sale de la zona horaria del teléfono, sin pedir permisos. En Ajustes se puede elegir otro país y otro idioma.
- Apertura sin conexión. El audio necesita red y nunca se guarda.

## Qué está probado

| Prueba | Dónde | Resultado |
|---|---|---|
| Sonido con Safari abierto | iPhone 15 Pro Max, iOS 27.3.1 | Funciona |
| Instalación y apertura desde el icono | Simulador, iOS 27.3 | Funciona |
| Sonido con la app en segundo plano | Simulador, iOS 27.3 | 66 s fuera, 66 s de sonido |
| Pausa desde la pantalla bloqueada | Simulador, iOS 27.3 | Funciona |
| Reproducir desde la pantalla bloqueada, 15 s después de la pausa | Simulador, iOS 27.3 | No actúa hasta abrir la app |
| Cerrar la app, abrirla y reproducir | Simulador, iOS 27.3 | Funciona |
| Sonido con la app en segundo plano | iPhone 15 Pro Max, iOS 27.3.1 | 50 s fuera, 47 s de sonido, con dos cambios de emisora |
| Siguiente, anterior y pausa desde los controles del iPhone | iPhone 15 Pro Max, iOS 27.3.1 | Funcionan |
| Llamadas, Bluetooth, AirPlay y cortes de red | iPhone 15 Pro Max | Sin probar |

El fallo de la pausa coincide con el [aviso 243258 de WebKit](https://bugs.webkit.org/show_bug.cgi?id=243258), que sigue abierto.

## Límites

- Una página segura solo puede reproducir direcciones `https`. Las emisoras que solo emiten por `http` no están en el catálogo.
- Chrome 161 de escritorio tarda más de 30 segundos en empezar un MP3 en directo. Safari tarda unos 3.
- El volumen se cambia con los botones del iPhone. iOS no deja que una web lo controle.
- El título de la canción solo aparece con algunas emisoras, porque el navegador no puede leer el que va dentro del audio.

## Desarrollo

```sh
npm ci
npm run dev
npm test                 # motor de audio, búsqueda y catálogo
npx playwright install webkit chromium firefox
npm run e2e              # WebKit, Chromium y Firefox
npm run build
```

React y React DOM son las únicas dependencias de la app publicada. Cada cambio en `main` se publica con GitHub Actions.

El contador en directo está en `live/`: `room` cuenta las conexiones con un Durable Object de Cloudflare y `site` es su dirección pública. Se publican con `wrangler deploy` en `live/room` y después `wrangler pages deploy` en `live/site`. Sin él, la app funciona igual y no muestra la cifra.

El catálogo está en `public/data`. `tools/validate.sh` reproduce cada dirección en WebKit y `tools/export_catalog.py` escribe solo las que suenan. `tools/export_globe.py` dibuja la Tierra de noche con las ciudades de GeoNames. `tools/export_zones.py` escribe el país de cada zona horaria con la base de datos de IANA.

## Fuentes y derechos

- Emisoras: [Radio Browser](https://www.radio-browser.info), directorio comunitario de dominio público.
- Lugares y luces del globo: [GeoNames](https://www.geonames.org), CC BY 4.0.
- Letra: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1.
- Código: licencia MIT.

La app enlaza a los servidores de cada emisora. No copia ni retransmite su audio. Los nombres y logotipos pertenecen a sus titulares. Si representas a una emisora y quieres que salga del catálogo, abre un aviso en este repositorio.
