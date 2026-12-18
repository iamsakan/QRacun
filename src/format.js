// Oblikovanje datumov, zneskov in števil za prikaz (NFR-05) ter branje števil iz vnosnih polj.
// Datumi so v bazi shranjeni kot besedilo LLLL-MM-DD (ISO), na zaslonu pa kot DD.MM.LLLL.

function pad(n) {
  return String(n).padStart(2, '0');
}

// Date -> '2026-11-20'. Uporablja lokalni čas telefona; toISOString() bi vrnil čas UTC
// in bi bil po polnoči lahko še prejšnji dan.
export function toIsoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// '2026-11-20' -> Date ob polnoči po lokalnem času.
export function parseIsoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso() {
  return toIsoDate(new Date());
}

// Datum, premaknjen za n dni, npr. rok plačila = datum izdaje + 15.
export function addDays(iso, days) {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

// Število dni od prvega do drugega datuma, npr. dni zamude pri opominu.
// Računa v UTC, da premik ure (poletni čas) ne pokvari rezultata.
export function daysBetween(fromIso, toIso) {
  const utc = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(toIso) - utc(fromIso)) / 86400000);
}

// '2026-11-20' -> '20.11.2026'
export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

// Čas ISO (npr. zadnja sinhronizacija) -> '20.11.2026 ob 14:05' po lokalnem času.
export function formatDateTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ob ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Del imena izvožene datoteke: '20261120_1405' (LLLLMMDD_UUMM).
export function fileStamp(date = new Date()) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}

// 1234.5 -> '1.234,50' (pika za tisočice, decimalna vejica, vedno 2 decimalki).
export function formatAmount(amount) {
  const cents = Math.round(Math.abs(amount) * 100);
  const euros = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = amount < 0 && cents > 0 ? '-' : '';
  return `${sign}${euros},${pad(cents % 100)}`;
}

// 1234.5 -> '1.234,50 €'
export function formatMoney(amount) {
  return `${formatAmount(amount)} €`;
}

// Količina brez odvečnih ničel: 2 -> '2', 1.5 -> '1,5'.
export function formatNumber(n) {
  return String(Math.round(n * 1000) / 1000).replace('.', ',');
}

// Slovenska ednina, dvojina in množina: pluralSl(2, ['račun', 'računa', 'računi', 'računov']) -> '2 računa'.
// Oblika je odvisna od zadnjih dveh števk: 1, 101 -> 1. oblika; 2 -> 2.; 3, 4 -> 3.; ostalo -> 4.
export function pluralSl(n, [one, two, few, many]) {
  const last = n % 100;
  let word = many;
  if (last === 1) word = one;
  else if (last === 2) word = two;
  else if (last === 3 || last === 4) word = few;
  return `${n} ${word}`;
}

// Besedilo za iskanje: male črke brez strešic, da »cebelica« najde »Čebelica«.
// normalize('NFD') razstavi »č« v »c« + strešico, regularni izraz strešice odstrani.
export function searchKey(text) {
  return String(text ?? '')
    .toLocaleLowerCase('sl')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd'); // »đ« je samostojna črka, NFD je ne razstavi
}

// Besedilo iz vnosnega polja -> število; NaN, če ni veljavno število.
// Sprejme '25,50', '25.5' in '1.234,50'. Če je v besedilu vejica, so pike tisočice.
export function parseNumber(text) {
  let s = String(text ?? '').replace(/\s/g, '');
  if (s === '') return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Number(s);
}
