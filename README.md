# RadioSat

Live radio from the world, made for the iPhone. It is a web app: you install it from Safari, without the App Store and without certificates.

**https://obywans.github.io/radiosat/**

Spanish: [README.es.md](README.es.md)

It has no ads, no account, no payments and no tracking. The advertising that a station broadcasts is part of its programme, and the app does not change it.

## Install it on the iPhone

1. Open the address in Safari.
2. Tap Share. If you do not see it, first tap the menu button next to the address.
3. Tap "View More", then "Add to Home Screen". If you do not see "View More", scroll down the list.
4. Leave "Open as Web App" on and tap "Add".
5. Open RadioSat from its icon and add your favourites there. The installed app does not share data with Safari.

The app does not expire after 7 days, because it has no signature. It depends on this page: GitHub Pages must continue to publish it.

## What it includes

- 45,756 stations from 227 countries or territories, 1,958 of them in Spain. Europe, Asia and Africa were checked again in WebKit, the engine of Safari, on 2 January 2027. Of a station with several streams, the one with the highest quality stays.
- Search by name, city, country, language and genre.
- Favourites in your own order, recent stations and the last station.
- Six fixed stations on the player and a sleep timer.
- A copy of your favourites in a file.
- A chat button when the station shows a WhatsApp, Telegram or web chat on its website.
- Automatic reconnection. If the address of a station changes, the app asks Radio Browser for the new one.
- Controls on the lock screen and AirPlay, where iOS allows them.
- Light and dark appearance.
- 12 languages: Spanish, English, German, Danish, French, Italian, Dutch, Norwegian, Polish, Portuguese, Romanian and Swedish. The app uses the language of the phone. If it does not have that language, it uses English.
- "My country" comes from the time zone of the phone, without a permission. In Settings you can choose another country and another language.
- It opens without a connection. The audio needs the network and is never saved.

## What is tested

| Test | Where | Result |
|---|---|---|
| Sound with Safari open | iPhone 15 Pro Max, iOS 27.3.1 | Works |
| Install and open from the icon | Simulator, iOS 27.3 | Works |
| Sound with the app in the background | Simulator, iOS 27.3 | 66 s away, 66 s of sound |
| Pause from the lock screen | Simulator, iOS 27.3 | Works |
| Play from the lock screen, 15 s after the pause | Simulator, iOS 27.3 | Does nothing until you open the app |
| Close the app, open it and play | Simulator, iOS 27.3 | Works |
| Sound with the app in the background | iPhone 15 Pro Max, iOS 27.3.1 | 50 s away, 47 s of sound, with two station changes |
| Next, previous and pause from the iPhone controls | iPhone 15 Pro Max, iOS 27.3.1 | Work |
| Calls, Bluetooth, AirPlay and network cuts | iPhone 15 Pro Max | Not tested |

The pause fault matches [WebKit bug 243258](https://bugs.webkit.org/show_bug.cgi?id=243258), which is still open.

## Limits

- A secure page can play only `https` addresses. Stations that broadcast only on `http` are not in the catalogue.
- Chrome 161 on a computer takes more than 30 seconds to start a live MP3. Safari takes about 3.
- You change the volume with the buttons of the iPhone. iOS does not let a web page control it.
- The song title appears only with some stations, because the browser cannot read the title inside the audio.

## Development

```sh
npm ci
npm run dev
npm test                 # audio engine, search and catalogue
npx playwright install webkit chromium firefox
npm run e2e              # WebKit, Chromium and Firefox
npm run build
```

React and React DOM are the only dependencies of the published app. GitHub Actions publishes each change on `main`.

The live counter is in `live/`: `room` counts the connections with a Cloudflare Durable Object, and `site` is its public address. Publish them with `wrangler deploy` in `live/room` and then `wrangler pages deploy` in `live/site`. To use another counter, set `VITE_LIVE_URL` when you build. If the counter does not answer, the app works the same and does not show the number.

The catalogue is in `public/data`. `tools/validate.sh` plays each address in WebKit, and `tools/export_catalog.py` writes only the ones that play. `tools/export_globe.py` draws the Earth at night with the cities of GeoNames. `tools/export_zones.py` writes the country of each time zone from the IANA database.

## Sources and rights

- Stations: [Radio Browser](https://www.radio-browser.info), a community directory in the public domain.
- Places and lights of the globe: [GeoNames](https://www.geonames.org), CC BY 4.0.
- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1.
- Code: MIT licence.

The app links to the servers of each station. It does not copy or retransmit their audio. The names and logos belong to their owners. If you represent a station and want it out of the catalogue, open an issue in this repository.
