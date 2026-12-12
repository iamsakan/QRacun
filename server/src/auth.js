import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';

import { query } from './db.js';
import { isEmail } from './validate.js';

// Registracija, prijava in preverjanje zetona (JWT).

const TOKEN_DAYS = 30;

function secret() {
  if (!process.env.JWT_SECRET) throw new Error('Manjka spremenljivka JWT_SECRET.');
  return process.env.JWT_SECRET;
}

function createToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, secret(), { expiresIn: `${TOKEN_DAYS}d` });
}

// E-posto shranjujemo z malimi crkami, da "Ana@x.si" in "ana@x.si" nista dva racuna.
function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

// Vmesna funkcija: zahteva veljaven zeton v glavi "Authorization: Bearer <zeton>".
// Ce je zeton veljaven, je id uporabnika v req.userId.
export function requireAuth(req, res, next) {
  const header = req.get('Authorization') ?? '';
  const [type, token] = header.split(' ');
  if (type !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Manjka prijava.' });
  }
  try {
    const payload = jwt.verify(token, secret());
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Prijava je potekla. Prijavi se znova.' });
  }
}

export const authRouter = express.Router();

// Najvec 20 poskusov prijave ali registracije na 15 minut z istega naslova IP.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Preveč poskusov. Poskusi znova čez nekaj minut.' },
});

authRouter.post('/register', limiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!isEmail(email)) {
    return res.status(400).json({ error: 'Vpiši veljaven e-poštni naslov.' });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    return res.status(400).json({ error: 'Geslo mora imeti vsaj 8 znakov.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const result = await query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, passwordHash]
    );
    const user = result.rows[0];
    res.status(201).json({ token: createToken(user), user });
  } catch (error) {
    if (error.code === '23505') {
      // 23505 = krsitev pogoja UNIQUE: e-posta ze obstaja.
      return res.status(409).json({ error: 'Ta e-poštni naslov je že registriran.' });
    }
    throw error;
  }
});

authRouter.post('/login', limiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const result = await query('SELECT id, email, password_hash FROM users WHERE email = $1', [email]);
  const row = result.rows[0];

  // Isto sporocilo za napacno e-posto in napacno geslo, da ne razkrijemo, kateri racuni obstajajo.
  const ok = row && typeof password === 'string' && (await bcrypt.compare(password, row.password_hash));
  if (!ok) {
    return res.status(401).json({ error: 'Napačen e-poštni naslov ali geslo.' });
  }
  const user = { id: row.id, email: row.email };
  res.json({ token: createToken(user), user });
});

// Podatki o prijavljenem uporabniku.
authRouter.get('/me', requireAuth, async (req, res) => {
  const result = await query('SELECT id, email FROM users WHERE id = $1', [req.userId]);
  if (!result.rows[0]) return res.status(401).json({ error: 'Uporabnik ne obstaja več.' });
  res.json({ user: result.rows[0] });
});

// Izbrise uporabnika in vse njegove podatke na strezniku.
authRouter.delete('/me', requireAuth, async (req, res) => {
  await query('DELETE FROM users WHERE id = $1', [req.userId]);
  res.status(204).end();
});
