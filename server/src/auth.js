import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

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

authRouter.post('/register', async (req, res) => {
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
