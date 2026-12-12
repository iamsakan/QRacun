// Preverjanje podatkov, ki jih posilja aplikacija.

export function isText(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength;
}

export function isEmail(value) {
  return typeof value === 'string' && value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
