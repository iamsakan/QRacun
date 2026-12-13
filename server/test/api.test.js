// Testi API-ja. Potrebujejo testno bazo PostgreSQL v spremenljivki DATABASE_URL
// (glej .env.test.example). Testi pred vsakim testom izbrisejo vse podatke v tej bazi.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import { createApp } from '../src/app.js';
import { closePool, migrate, query } from '../src/db.js';

// Varovalo: testi brisejo podatke, zato tecejo samo na bazi, ki ima v imenu "test".
const dbName = new URL(process.env.DATABASE_URL ?? 'postgresql://x/').pathname.slice(1);
if (!dbName.includes('test')) {
  throw new Error(`Testi tečejo samo na testni bazi (ime z "test"), ne na "${dbName}". Preveri .env.test.`);
}

process.env.JWT_SECRET ??= 'testna-skrivnost-za-jwt-vsaj-32-znakov';
const app = createApp();

before(async () => {
  await migrate();
});

beforeEach(async () => {
  await query('TRUNCATE users CASCADE');
});

after(async () => {
  await closePool();
});

async function register(email = 'ana@primer.si', password = 'geslo1234') {
  const res = await request(app).post('/api/auth/register').send({ email, password });
  return res.body.token;
}

function customer(extra) {
  return {
    id: 'c-1',
    name: 'Pekarna Klas d.o.o.',
    address: 'Celovška cesta 12',
    city: '1000 Ljubljana',
    taxNumber: '',
    email: '',
    deleted: false,
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...extra,
  };
}

function sync(token, body) {
  return request(app).post('/api/sync').set('Authorization', `Bearer ${token}`).send(body);
}

describe('prijava', () => {
  test('registracija vrne žeton', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'Ana@Primer.si', password: 'geslo1234' });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'ana@primer.si');
  });

  test('ista e-pošta dvakrat vrne 409', async () => {
    await register();
    const res = await request(app).post('/api/auth/register').send({ email: 'ana@primer.si', password: 'drugo-geslo' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'Ta e-poštni naslov je že registriran.');
  });

  test('prekratko geslo in neveljavna e-pošta vrneta 400', async () => {
    const a = await request(app).post('/api/auth/register').send({ email: 'ana@primer.si', password: 'kratko' });
    assert.equal(a.status, 400);
    assert.equal(a.body.error, 'Geslo mora imeti vsaj 8 znakov.');
    const b = await request(app).post('/api/auth/register').send({ email: 'to-ni-eposta', password: 'geslo1234' });
    assert.equal(b.status, 400);
  });

  test('geslo je shranjeno kot zgoščena vrednost', async () => {
    await register();
    const row = (await query('SELECT password_hash FROM users')).rows[0];
    assert.notEqual(row.password_hash, 'geslo1234');
    assert.match(row.password_hash, /^\$2[aby]\$/);
  });

  test('prijava z napačnim geslom vrne 401, s pravim žeton', async () => {
    await register();
    const bad = await request(app).post('/api/auth/login').send({ email: 'ana@primer.si', password: 'napacno-geslo' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error, 'Napačen e-poštni naslov ali geslo.');
    const ok = await request(app).post('/api/auth/login').send({ email: 'ANA@primer.si', password: 'geslo1234' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
  });

  test('brez žetona ali z neveljavnim žetonom vrne 401', async () => {
    assert.equal((await request(app).post('/api/sync').send({ since: 0, changes: {} })).status, 401);
    assert.equal((await sync('neveljaven', { since: 0, changes: {} })).status, 401);
  });

  test('/me vrne prijavljenega uporabnika, DELETE /me izbriše vse', async () => {
    const token = await register();
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(me.body.user.email, 'ana@primer.si');
    await sync(token, { since: 0, changes: { customers: [customer()] } });
    const del = await request(app).delete('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(del.status, 204);
    assert.equal((await query('SELECT COUNT(*)::int AS n FROM customers')).rows[0].n, 0);
  });
});

test('health', async () => {
  const res = await request(app).get('/api/health');
  assert.deepEqual(res.body, { ok: true });
});
