# QRačun

Mobilna aplikacija za samostojne podjetnike: račun sestaviš na telefonu in ga stranki pošlješ kot PDF s kodo UPN QR, ki jo stranka skenira v mobilni banki. Po neobvezni prijavi se podatki prek strežnika sinhronizirajo med napravami.

- [Funkcionalna specifikacija](docs/SPECIFIKACIJA.md)
- [Načrt dela](docs/NACRT_DELA.md)
- [Opis API-ja (OpenAPI)](docs/openapi.yaml)
- [Strežnik](server/README.md)

## Tehnologije

React Native (Expo SDK 58), JavaScript, React Navigation, lokalna baza SQLite (`expo-sqlite`). Strežnik: Node.js, Express, PostgreSQL.

## Zagon aplikacije

Potrebuješ Node.js 22 ali novejši in aplikacijo Expo Go na telefonu.

```
npm install
cp .env.example .env
npx expo start
```

V `.env` je naslov objavljenega strežnika (`EXPO_PUBLIC_API_URL`), zato strežnika za uporabo aplikacije ni treba zaganjati. Kodo QR v terminalu skeniraj z Expo Go (Android) ali s kamero (iOS). Telefon in računalnik morata biti v istem omrežju; če nista, uporabi `npx expo start --tunnel`.

## Strežnik

Objavljeni strežnik teče na https://qracun-api.onrender.com. Po 15 minutah brez zahtev zaspi, zato lahko prva prijava ali sinhronizacija traja do ene minute.

Lokalni zagon strežnika (prej pripravi bazo in datoteko `server/.env`):

```
cd server
npm ci
npm run dev
```

Priprava baze, testi strežnika in objava na Render in Neon so opisani v [server/README.md](server/README.md).

## Testi in preverjanje kode

```
npm test
npm run lint
```

### Integracijski test sinhronizacije

`__tests__/sync.integration.test.js` preveri sinhronizacijo med dvema napravama s pravim strežnikom. Pri `npm test` se preskoči, ker potrebuje strežnik na `http://localhost:3000` in Node.js 22.13 ali novejši.

1. V prvem oknu zaženi strežnik, kot je opisano zgoraj.
2. V drugem oknu (PowerShell), v korenu projekta:

   ```
   $env:RUN_SYNC_TEST = "1"
   npx jest sync.integration --verbose
   Remove-Item Env:RUN_SYNC_TEST
   ```

   Na macOS ali Linuxu: `RUN_SYNC_TEST=1 npx jest sync.integration --verbose`.

Test ustvari svojega uporabnika in ga na koncu izbriše, drugih podatkov v bazi ne spreminja. Če po več zagonih javi »Preveč poskusov.«, znova zaženi strežnik: dovoljenih je 20 prijav v 15 minutah.

## Struktura

| Mapa ali datoteka | Vsebina |
|---|---|
| `App.js` | Navigacija: štirje zavihki in sklad zaslonov |
| `src/screens/` | Zasloni |
| `src/components.js` | Skupni gradniki (gumb, vnosno polje, kartica ...) |
| `src/db.js` | Lokalna baza SQLite |
| `src/format.js`, `src/invoice.js` | Oblikovanje ter izračun zneskov, stanja in številke računa |
| `src/upnQr.js`, `src/pdf.js` | Koda UPN QR in PDF računa |
| `src/backup.js` | Varnostna kopija (JSON) in izvoz CSV |
| `src/api.js`, `src/sync.js` | Prijava in sinhronizacija s strežnikom |
| `__tests__/` | Testi (Jest) |
| `server/` | Strežnik |
