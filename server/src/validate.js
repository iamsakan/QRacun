// Preverjanje podatkov, ki jih posilja aplikacija.
// isText in isEmail vrneta true ali false. Funkcije check... vrnejo null,
// ce je vse v redu, sicer besedilo napake.

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isText(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength;
}

// Datum "2026-11-20". Ce datum ne obstaja (npr. "2026-02-30"), ga Date premakne
// na drug dan ali vrne neveljaven datum, zato se niz ne ujema vec.
function isDate(value) {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTimestamp(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function isEmail(value) {
  return typeof value === 'string' && value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function checkCustomer(c) {
  if (!c || typeof c !== 'object') return 'Stranka ni objekt.';
  if (!isText(c.id, 64) || c.id === '') return 'Neveljaven id stranke.';
  if (typeof c.deleted !== 'boolean') return 'Polje deleted mora biti true ali false.';
  if (!isTimestamp(c.updatedAt)) return 'Neveljaven updatedAt stranke.';
  for (const field of ['name', 'address', 'city', 'taxNumber', 'email']) {
    if (!isText(c[field], 200)) return `Neveljavno polje ${field} pri stranki.`;
  }
  return null;
}

function checkItem(item) {
  if (!item || typeof item !== 'object') return 'Postavka ni objekt.';
  if (!isText(item.description, 500)) return 'Neveljaven opis postavke.';
  if (!isText(item.unit, 20)) return 'Neveljavna enota postavke.';
  if (typeof item.quantity !== 'number' || !(item.quantity > 0)) return 'Neveljavna količina postavke.';
  if (typeof item.price !== 'number' || !(item.price > 0)) return 'Neveljavna cena postavke.';
  return null;
}

export function checkInvoice(inv) {
  if (!inv || typeof inv !== 'object') return 'Račun ni objekt.';
  if (!isText(inv.id, 64) || inv.id === '') return 'Neveljaven id računa.';
  if (!isText(inv.number, 20) || inv.number === '') return 'Neveljavna številka računa.';
  if (!isText(inv.customerId, 64) || inv.customerId === '') return 'Neveljavna stranka računa.';
  for (const field of ['issueDate', 'serviceDate', 'dueDate']) {
    if (!isDate(inv[field])) return `Neveljaven datum ${field}.`;
  }
  if (inv.paidDate !== null && !isDate(inv.paidDate)) return 'Neveljaven datum plačila.';
  if (typeof inv.vatRate !== 'number' || inv.vatRate < 0 || inv.vatRate > 100) return 'Neveljavna stopnja DDV.';
  if (!isText(inv.note, 1000)) return 'Neveljavna opomba.';
  if (!Array.isArray(inv.items) || inv.items.length > 200) return 'Neveljaven seznam postavk.';
  for (const item of inv.items) {
    const error = checkItem(item);
    if (error) return error;
  }
  if (typeof inv.deleted !== 'boolean') return 'Polje deleted mora biti true ali false.';
  if (!isTimestamp(inv.updatedAt)) return 'Neveljaven updatedAt računa.';
  return null;
}

export function checkProfile(p) {
  if (!p || typeof p !== 'object') return 'Podatki s.p. niso objekt.';
  if (!isTimestamp(p.updatedAt)) return 'Neveljaven updatedAt podatkov s.p.';
  if (!p.data || typeof p.data !== 'object' || Array.isArray(p.data)) return 'Manjkajo podatki s.p.';
  if (JSON.stringify(p.data).length > 5000) return 'Podatki s.p. so predolgi.';
  return null;
}
