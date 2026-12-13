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

function invoice(extra) {
  return {
    id: 'i-1',
    number: '2026-001',
    customerId: 'c-1',
    issueDate: '2026-11-20',
    serviceDate: '2026-11-20',
    dueDate: '2026-12-05',
    paidDate: null,
    vatRate: 0,
    note: '',
    items: [{ description: 'Izdelava logotipa', quantity: 1, unit: 'kos', price: 240 }],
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

describe('sinhronizacija', () => {
  test('prva sinhronizacija shrani podatke in vrne cursor', async () => {
    const token = await register();
    const res = await sync(token, {
      since: 0,
      changes: {
        profile: { data: { name: 'Janez Novak s.p.' }, updatedAt: '2026-11-20T10:00:00.000Z' },
        customers: [customer()],
        invoices: [invoice()],
      },
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.cursor > 0);
    assert.equal(res.body.changes.customers.length, 1);
    assert.deepEqual(res.body.changes.invoices[0], invoice());
    assert.equal(res.body.changes.profile.data.name, 'Janez Novak s.p.');
  });

  test('druga naprava dobi podatke prve, nato samo novosti', async () => {
    const token = await register();
    await sync(token, { since: 0, changes: { customers: [customer()], invoices: [invoice()] } });

    const device2 = await sync(token, { since: 0, changes: {} });
    assert.equal(device2.body.changes.customers.length, 1);
    assert.equal(device2.body.changes.invoices.length, 1);

    const again = await sync(token, { since: device2.body.cursor, changes: {} });
    assert.equal(again.body.changes.customers.length, 0);
    assert.equal(again.body.changes.invoices.length, 0);
    assert.equal(again.body.changes.profile, null);
    assert.equal(again.body.cursor, device2.body.cursor);
  });

  test('novejša sprememba zmaga, starejša se zavrne', async () => {
    const token = await register();
    await sync(token, {
      since: 0,
      changes: {
        customers: [customer({ name: 'Novo ime', updatedAt: '2026-11-21T10:00:00.000Z' })],
        profile: { data: { name: 'Novo s.p.' }, updatedAt: '2026-11-21T10:00:00.000Z' },
      },
    });

    // Druga naprava poslje starejso spremembo iste stranke in podatkov s.p.
    const res = await sync(token, {
      since: 0,
      changes: {
        customers: [customer({ name: 'Staro ime', updatedAt: '2026-11-20T09:00:00.000Z' })],
        profile: { data: { name: 'Staro s.p.' }, updatedAt: '2026-11-20T09:00:00.000Z' },
      },
    });
    assert.equal(res.body.changes.customers[0].name, 'Novo ime');
    assert.equal(res.body.changes.profile.data.name, 'Novo s.p.');
    const stored = (await query('SELECT name FROM customers')).rows[0];
    assert.equal(stored.name, 'Novo ime');
    const storedProfile = (await query('SELECT data FROM profiles')).rows[0];
    assert.equal(storedProfile.data.name, 'Novo s.p.');
  });

  test('zavrnjena sprememba vrne trenutni zapis, tudi če je starejši od since', async () => {
    const token = await register();
    const first = await sync(token, {
      since: 0,
      changes: { invoices: [invoice({ paidDate: '2026-11-25', updatedAt: '2026-11-25T10:00:00.000Z' })] },
    });
    const res = await sync(token, {
      since: first.body.cursor,
      changes: { invoices: [invoice({ updatedAt: '2026-11-22T10:00:00.000Z' })] },
    });
    assert.equal(res.body.changes.invoices.length, 1);
    assert.equal(res.body.changes.invoices[0].paidDate, '2026-11-25');
  });

  test('izbris se prenese kot oznaka deleted', async () => {
    const token = await register();
    await sync(token, { since: 0, changes: { invoices: [invoice()] } });
    const res = await sync(token, {
      since: 0,
      changes: { invoices: [invoice({ deleted: true, updatedAt: '2026-11-22T10:00:00.000Z' })] },
    });
    assert.equal(res.body.changes.invoices[0].deleted, true);
  });

  test('uporabnik ne vidi in ne more spremeniti podatkov drugega uporabnika', async () => {
    const ana = await register('ana@primer.si');
    const bor = await register('bor@primer.si');
    await sync(ana, { since: 0, changes: { customers: [customer()] } });

    // Bor poslje zapis z istim id, kot ga ima Ana.
    await sync(bor, { since: 0, changes: { customers: [customer({ name: 'Borova stranka', updatedAt: '2026-12-01T00:00:00.000Z' })] } });

    const anaData = await sync(ana, { since: 0, changes: {} });
    assert.equal(anaData.body.changes.customers.length, 1);
    assert.equal(anaData.body.changes.customers[0].name, 'Pekarna Klas d.o.o.');
    const borData = await sync(bor, { since: 0, changes: {} });
    assert.equal(borData.body.changes.customers[0].name, 'Borova stranka');
  });

  test('neveljavni podatki vrnejo 400 in nič se ne shrani', async () => {
    const token = await register();
    const res = await sync(token, {
      since: 0,
      changes: { customers: [customer()], invoices: [invoice({ items: [{ description: 'x', quantity: -1, unit: 'kos', price: 5 }] })] },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Neveljavna količina postavke.');

    // Datum ima pravo obliko, a ne obstaja.
    const date = await sync(token, { since: 0, changes: { customers: [customer()], invoices: [invoice({ dueDate: '2026-02-30' })] } });
    assert.equal(date.status, 400);
    assert.equal(date.body.error, 'Neveljaven datum dueDate.');
    assert.equal((await query('SELECT COUNT(*)::int AS n FROM customers')).rows[0].n, 0);
  });

  test('napačen JSON vrne 400', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{ to ni json');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Telo zahteve ni veljaven JSON.');
  });
});

test('health', async () => {
  const res = await request(app).get('/api/health');
  assert.deepEqual(res.body, { ok: true });
});
