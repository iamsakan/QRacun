// Koda UPN QR za plačilo računa (7.2, 8.6.1) in preverjanje IBAN (8.6.4).
// Zaenkrat samo IBAN; sestavljanje in izris kode prideta v koraku F6.

// Odstrani presledke in pretvori v velike črke: 'si56 1910 ...' -> 'SI561910...'.
export function normalizeIban(iban) {
  return String(iban ?? '').replace(/\s/g, '').toUpperCase();
}

// Za prikaz v skupinah po 4 znake: 'SI56 1910 0000 0123 438'.
export function formatIban(iban) {
  return normalizeIban(iban).replace(/(.{4})(?=.)/g, '$1 ');
}

// Del IBAN za vnosno polje, v katerem je »SI56« že izpisan pred poljem.
// Iz vpisanega ali prilepljenega besedila odstrani SI56 na začetku in vse, kar ni števka,
// obdrži največ 15 števk in jih razdeli v skupine po 4: 'SI56 1910 0000 0123 438' -> '1910 0000 0123 438'.
export function slovenianIbanDigits(input) {
  let s = normalizeIban(input);
  if (s.startsWith('SI56')) s = s.slice(4);
  const digits = s.replace(/\D/g, '').slice(0, 15);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

// Slovenski IBAN: 'SI56' + 15 števk in kontrolna vsota po mod 97 (ISO 13616).
export function isValidSlovenianIban(iban) {
  const s = normalizeIban(iban);
  if (!/^SI56\d{15}$/.test(s)) return false;

  // Prve 4 znake prestavi na konec, črke zamenjaj s števili (A = 10 ... Z = 35).
  const moved = s.slice(4) + s.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));

  // Število ima 23 števk in je preveliko za navaden Number, zato ostanek
  // računamo števko za števko, tako kot pri pisnem deljenju.
  let rest = 0;
  for (const d of digits) {
    rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}
