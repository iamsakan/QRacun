// Prijava, odjava in sinhronizacija s strežnikom (8.3, 8.4, 8.6.5).
// Žeton (JWT) je v varni shrambi naprave (Keychain na iOS, Keystore na Androidu), ne v bazi (NFR-06).

import * as SecureStore from 'expo-secure-store';

import { apiRequest } from './api';
import { applyServerChanges, clearAllData, getDirtyChanges, getMeta, now, setMeta } from './db';

const TOKEN_KEY = 'qracun_token';

// ---------- Stanje za prikaz v Nastavitvah ----------

let state = { syncing: false, lastSync: null, error: '' };
const listeners = new Set();

export function getSyncState() {
  return state;
}

// Zaslon se prijavi na spremembe stanja; vrne funkcijo, s katero se odjavi.
export function subscribeSync(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setState(changes) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener(state));
}

// Ob zagonu aplikacije prebere čas zadnje sinhronizacije.
export async function loadSyncState() {
  // iOS žeton v Keychainu obdrži tudi po odstranitvi aplikacije, baza pa se izbriše.
  // Če v bazi ni e-pošte, je žeton ostal od prejšnje namestitve, zato ga izbrišemo.
  if (!(await getUserEmail())) await SecureStore.deleteItemAsync(TOKEN_KEY);
  setState({ lastSync: await getMeta('_lastSync') });
}

// ---------- Prijava in odjava ----------

export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getUserEmail() {
  return getMeta('_email');
}

// Prijava ali registracija (isNewAccount). Ob napaki vrže ApiError s sporočilom za uporabnika.
export async function login(email, password, isNewAccount) {
  const path = isNewAccount ? '/api/auth/register' : '/api/auth/login';
  const result = await apiRequest('POST', path, { email, password });

  // Prijava v drug račun: podatki prejšnjega računa ne smejo priti v novega.
  // Če prijave še ni bilo, podatki ostanejo in se pošljejo v ta račun (US-13).
  const previousEmail = await getUserEmail();
  if (previousEmail && previousEmail !== result.user.email) {
    await clearAllData();
    setState({ lastSync: null });
  }

  await setMeta('_email', result.user.email);
  await SecureStore.setItemAsync(TOKEN_KEY, result.token);
  await syncNow();
}

// Odjava izbriše žeton in vse podatke na napravi; na strežniku ostanejo.
export async function logout() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await clearAllData();
  setState({ lastSync: null, error: '' });
}

// Ali so na napravi spremembe, ki še niso na strežniku (opozorilo pred odjavo, US-14).
export async function hasUnsyncedChanges() {
  const { profile, customers, invoices } = await getDirtyChanges();
  return profile !== null || customers.length > 0 || invoices.length > 0;
}

// ---------- Sinhronizacija ----------

// Pošlje lokalne spremembe, prejme spremembe s strežnika in jih zapiše v bazo.
async function exchangeChanges(token) {
  const changes = await getDirtyChanges();
  const since = Number((await getMeta('_cursor')) ?? 0);
  const result = await apiRequest('POST', '/api/sync', { since, changes }, token);

  // Če se je uporabnik med čakanjem odjavil, njegovih podatkov ne zapišemo več na napravo.
  if ((await getToken()) !== token) return;

  // Cursor shranimo zadnji: če zapis v bazo ne uspe, naslednjič dobimo iste spremembe še enkrat.
  await applyServerChanges(result.changes, changes);
  await setMeta('_cursor', result.cursor);
  const lastSync = now();
  await setMeta('_lastSync', lastSync);
  setState({ lastSync });
}

// Ena sinhronizacija. Brez prijave ali če sinhronizacija že teče, ne naredi nič.
// Napake ne vrže, ampak jo shrani v stanje, da jo pokažejo Nastavitve.
export async function syncNow() {
  const token = await getToken();
  if (!token || state.syncing) return;

  setState({ syncing: true, error: '' });
  let error = null;
  try {
    await exchangeChanges(token);
  } catch (e) {
    error = e;
  }

  // Uporabnik se je med čakanjem odjavil ali prijavil v drug račun: napaka se ga ne tiče več,
  // za novo prijavo pa sinhronizacijo zaženemo znova.
  if ((await getToken()) !== token) {
    setState({ syncing: false });
    await syncNow();
    return;
  }

  // 401: žeton je potekel. Izbrišemo samo žeton; podatki in neposlane spremembe ostanejo.
  if (error?.status === 401) await SecureStore.deleteItemAsync(TOKEN_KEY);
  setState({ syncing: false, error: error ? error.message : '' });
}

// Sinhronizacija 2 s po zadnji spremembi, da strežnika ne kličemo ob vsaki posebej.
let timer = null;

export function requestSync() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    // Če sinhronizacija še teče, nove spremembe ne vsebuje, zato poskusimo pozneje.
    if (state.syncing) requestSync();
    else syncNow();
  }, 2000);
}
