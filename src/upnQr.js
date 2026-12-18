// Koda UPN QR za plačilo računa (7.2, 8.6.1) in preverjanje IBAN (8.6.4).

import qrcodeGenerator from 'qrcode-generator';

import { formatDate } from './format';
import { invoiceTotal } from './invoice';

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

// ---------- Kodiranje ISO 8859-2 ----------

// Standard UPN QR zahteva znake v kodiranju ISO 8859-2 (Latin-2), kjer je vsak znak en bajt.
// Bajti 0-127 so enaki ASCII. LATIN2 so znaki za bajte 160-255 po vrsti:
// prvi znak (nedeljivi presledek) je bajt 160, »Š« je bajt 169, »č« bajt 232 ...
// \u00A0 je nedeljivi presledek, \u00AD pa mehki vezaj; oba sta nevidna, zato sta zapisana s kodo.
export const LATIN2 =
  '\u00A0Ą˘Ł¤ĽŚ§¨ŠŞŤŹ\u00ADŽŻ°ą˛ł´ľśˇ¸šşťź˝žż' +
  'ŔÁÂĂÄĹĆÇČÉĘËĚÍÎĎĐŃŇÓÔŐÖ×ŘŮÚŰÜÝŢß' +
  'ŕáâăäĺćçčéęëěíîďđńňóôőö÷řůúűüýţ˙';

// Ali je znak mogoče zapisati v ISO 8859-2: navaden ASCII (brez kontrolnih znakov) ali v tabeli LATIN2.
function isLatin2(ch) {
  const code = ch.charCodeAt(0);
  return (code >= 32 && code < 127) || LATIN2.includes(ch);
}

// Pripravi besedilo za eno polje kode: nove vrstice, tabulatorje in več presledkov zamenja
// z enim presledkom (LF loči polja),
// znake zunaj ISO 8859-2 (npr. emoji, ruske črke) zamenja z »?« in skrajša na največ max znakov.
export function cleanField(text, max) {
  const oneLine = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  // Array.from razdeli besedilo po pravih znakih, da je emoji en »?« in ne dva.
  const chars = Array.from(oneLine).map((ch) => (isLatin2(ch) ? ch : '?'));
  return chars.slice(0, max).join('');
}

// Besedilo -> bajti ISO 8859-2. Znak, ki ga ni v kodiranju, postane »?« (bajt 63).
export function latin2Bytes(text) {
  return Array.from(String(text), (ch) => {
    const code = ch.charCodeAt(0);
    if (code < 128) return code;
    const index = LATIN2.indexOf(ch);
    return index >= 0 ? 160 + index : 63;
  });
}

// ---------- Vsebina kode UPN QR ----------

// Sestavi besedilo kode UPN QR za račun (8.6.1): 19 polj in kontrolna vsota, vsako v svoji vrstici.
// invoice: { number, dueDate, items, vatRate }, customer: plačnik, profile: prejemnik (podatki s.p.).
// Vrne null, če IBAN ni veljaven ali naziv s.p. ni vpisan; takrat se koda ne izdela (US-04).
export function buildUpnQr(invoice, customer, profile) {
  if (!isValidSlovenianIban(profile.iban) || !String(profile.name ?? '').trim()) return null;

  // Znesek v centih, dopolnjen z ničlami na 11 mest: 291,00 € -> '00000029100'.
  const cents = Math.round(invoiceTotal(invoice) * 100);

  const fields = [
    'UPNQR', // 1: oznaka vrste kode
    '', // 2: IBAN plačnika (ni ga treba vpisati)
    '', // 3: polog
    '', // 4: dvig
    '', // 5: referenca plačnika
    cleanField(customer.name, 33), // 6-8: plačnik
    cleanField(customer.address, 33),
    cleanField(customer.city, 33),
    String(cents).padStart(11, '0'), // 9: znesek
    '', // 10: datum plačila (izbere ga plačnik)
    '', // 11: nujno
    'OTHR', // 12: koda namena (drugo)
    cleanField(`Plačilo računa ${invoice.number}`, 42), // 13: namen
    formatDate(invoice.dueDate), // 14: rok plačila DD.MM.LLLL
    normalizeIban(profile.iban), // 15: IBAN prejemnika
    cleanField(`SI00${invoice.number}`, 26), // 16: sklic brez presledka
    cleanField(profile.name, 33), // 17-19: prejemnik
    cleanField(profile.address, 33),
    cleanField(profile.city, 33),
  ];

  // Kontrolna vsota: dolžine vseh 19 polj + 19 znakov LF, zapisano na 3 mesta.
  const length = fields.reduce((sum, field) => sum + field.length, 0);
  const checksum = String(length + 19).padStart(3, '0');

  return [...fields, checksum].map((field) => `${field}\n`).join('');
}

// ---------- Izris kode QR ----------

// Iz besedila kode naredi kodo QR verzije 15 s stopnjo popravljanja napak M (7.2).
// Knjižnica v načinu 'Byte' vzame vsak znak niza kot en bajt (charCode & 0xff),
// zato ji podamo niz, v katerem je vsak znak že bajt ISO 8859-2.
export function makeUpnQr(text) {
  const qr = qrcodeGenerator(15, 'M');
  qr.addData(String.fromCharCode(...latin2Bytes(text)), 'Byte');
  qr.make();
  return qr;
}

// Koda QR kot slika SVG (besedilo) za zaslon (SvgXml) in PDF (HTML).
// Ena enota = en modul kode; okoli je 4 module širok bel rob, ki ga bralnik potrebuje.
// size je velikost slike v točkah; brez nje se slika raztegne čez ves prostor.
export function upnQrSvg(text, size) {
  const qr = makeUpnQr(text);
  const count = qr.getModuleCount(); // 77 modulov pri verziji 15
  const margin = 4;
  const total = count + margin * 2;

  // Zaporedni temni moduli v vrstici so en pravokotnik: manj točk in brez svetlih črt med moduli.
  let path = '';
  for (let row = 0; row < count; row++) {
    let col = 0;
    while (col < count) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < count && qr.isDark(row, col)) col++;
      path += `M${start + margin} ${row + margin}h${col - start}v1h-${col - start}z`;
    }
  }

  const dimensions = size ? ` width="${size}" height="${size}"` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}"${dimensions} shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#FFFFFF"/>` +
    `<path d="${path}" fill="#000000"/>` +
    '</svg>'
  );
}
