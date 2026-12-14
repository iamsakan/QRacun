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

V `.env` vpiši naslov strežnika (`EXPO_PUBLIC_API_URL`). Kodo QR v terminalu skeniraj z Expo Go (Android) ali s kamero (iOS). Telefon in računalnik morata biti v istem omrežju; če nista, uporabi `npx expo start --tunnel`.

## Testi in preverjanje kode

```
npm test
npm run lint
```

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
