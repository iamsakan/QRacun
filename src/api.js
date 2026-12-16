// Klici na streznik QRacun.
// Naslov streznika je v spremenljivki EXPO_PUBLIC_API_URL (datoteka .env).

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');

// Brezplacni streznik na Renderju po neaktivnosti potrebuje do ene minute, da se zbudi.
const TIMEOUT_MS = 70 * 1000;

// Napaka pri klicu streznika. status je 0, ce povezave ni bilo.
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest(method, path, body, token) {
  if (!API_URL) {
    throw new ApiError('Naslov strežnika ni nastavljen (EXPO_PUBLIC_API_URL).', 0);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError('Ni povezave s strežnikom. Poskusi znova.', 0);
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return null;
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    // Brez našega sporočila odgovori npr. Render, kadar strežnik ni na voljo (502, 503).
    throw new ApiError(data?.error ?? 'Napaka na strežniku.', response.status);
  }
  return data;
}
