// Integracijski test sinhronizacije (US-13, US-14): dve »napravi« in pravi strežnik.
// Obe uporabljata pravo kodo aplikacije (db.js, sync.js, api.js); baza SQLite teče v Node.js.
//
// Potrebuje strežnik na http://localhost:3000 in se zažene samo z RUN_SYNC_TEST=1,
// pri navadnem »npm test« se preskoči. Navodila so v README.md.

// expo-sqlite in expo-secure-store delujeta samo na telefonu, zato ju tu nadomestimo.
// Nadomestek ima samo funkcije, ki jih uporablja db.js.
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => {
    const { DatabaseSync } = require('node:sqlite');
    const sqlite = new DatabaseSync(':memory:');
    return {
      execAsync: async (sql) => sqlite.exec(sql),
      // Parametri so lahko našteti ali v enem seznamu; flat() poenoti oboje.
      runAsync: async (sql, ...params) => sqlite.prepare(sql).run(...params.flat()),
      getAllAsync: async (sql, ...params) => sqlite.prepare(sql).all(...params.flat()),
      getFirstAsync: async (sql, ...params) => sqlite.prepare(sql).get(...params.flat()) ?? null,
      withTransactionAsync: async (work) => {
        sqlite.exec('BEGIN');
        try {
          await work();
          sqlite.exec('COMMIT');
        } catch (error) {
          sqlite.exec('ROLLBACK');
          throw error;
        }
      },
    };
  },
}));

jest.mock('expo-secure-store', () => {
  const values = {};
  return {
    getItemAsync: async (key) => values[key] ?? null,
    setItemAsync: async (key, value) => {
      values[key] = value;
    },
    deleteItemAsync: async (key) => {
      delete values[key];
    },
  };
});

jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));

// Vedno lokalni strežnik, tudi če je v .env naslov objavljenega.
process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';

// Testno okolje React Native nima pravega fetch, zato zahtevo pošljemo z modulom http iz Node.js.
let offline = false;

global.fetch = (url, { method, headers, body }) =>
  new Promise((resolve, reject) => {
    if (offline) {
      reject(new Error('Ni povezave.'));
      return;
    }
    const request = require('node:http').request(url, { method, headers }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (part) => {
        text += part;
      });
      response.on('end', () => {
        const status = response.statusCode;
        resolve({ status, ok: status >= 200 && status < 300, json: async () => JSON.parse(text) });
      });
    });
    request.on('error', reject);
    request.end(body);
  });

// Vsaka naprava dobi svojo kopijo modulov, torej svojo bazo in svoj žeton.
function newDevice() {
  let device;
  jest.isolateModules(() => {
    device = { ...require('../src/db'), ...require('../src/sync'), ...require('../src/api') };
  });
  return device;
}

// Kratek premor, da imata zaporedni spremembi različen updatedAt.
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

const customer = {
  name: 'Pekarna Klas d.o.o.',
  address: 'Celovška cesta 12',
  city: '1000 Ljubljana',
  taxNumber: '',
  email: '',
};

function newInvoice(customerId) {
  return {
    customerId,
    issueDate: '2026-11-20',
    serviceDate: '2026-11-20',
    dueDate: '2026-12-05',
    vatRate: 22,
    note: 'Hvala za zaupanje.',
    items: [{ description: 'Izdelava logotipa', quantity: 1.5, unit: 'ura', price: 240 }],
  };
}

async function invoiceNumbers(device) {
  return (await device.listInvoices()).map((invoice) => invoice.number);
}

const describeSync = process.env.RUN_SYNC_TEST === '1' ? describe : describe.skip;

// Testi so povezani: vsak nadaljuje s podatki prejšnjega.
describeSync('sinhronizacija dveh naprav', () => {
  jest.setTimeout(30000);

  const email = `test-${Date.now()}@primer.si`;
  const password = 'geslo1234';
  const A = newDevice();
  const B = newDevice();

  // Testnega uporabnika na koncu izbrišemo s strežnika.
  afterAll(async () => {
    offline = false;
    const token = await A.getToken();
    if (token) await A.apiRequest('DELETE', '/api/auth/me', undefined, token);
  });

  test('podatki, vpisani pred registracijo na A, so po prijavi na B', async () => {
    await A.saveProfile({ ...A.EMPTY_PROFILE, name: 'Janez Novak s.p.', vatPayer: true });
    const customerId = await A.saveCustomer(customer);
    await A.saveInvoice(newInvoice(customerId));

    await A.login(email, password, true);
    expect(A.getSyncState().error).toBe('');
    expect(await A.hasUnsyncedChanges()).toBe(false);

    await B.login(email, password, false);
    expect(await B.listCustomers()).toEqual(await A.listCustomers());
    expect(await B.listInvoices()).toEqual(await A.listInvoices());
    expect(await B.getProfile()).toEqual(await A.getProfile());
    expect(await invoiceNumbers(B)).toEqual(['2026-001']);
  });

  test('plačilo, označeno brez povezave, se pošlje pozneje', async () => {
    const [invoice] = await A.listInvoices();
    offline = true;
    await A.setInvoicePaid(invoice.id, '2026-11-25');
    await A.syncNow();
    expect(A.getSyncState().error).toBe('Ni povezave s strežnikom. Poskusi znova.');
    expect(await A.hasUnsyncedChanges()).toBe(true);

    offline = false;
    await A.syncNow();
    await B.syncNow();
    expect((await B.getInvoice(invoice.id)).paidDate).toBe('2026-11-25');
  });

  test('nov račun na B dobi naslednjo številko in pride na A', async () => {
    const [{ id }] = await B.listCustomers();
    await B.saveInvoice(newInvoice(id));
    await B.syncNow();
    await A.syncNow();
    expect(await invoiceNumbers(A)).toEqual(['2026-002', '2026-001']);
  });

  test('ista stranka, spremenjena na obeh: zmaga kasnejša sprememba', async () => {
    const [{ id }] = await A.listCustomers();
    await A.saveCustomer({ ...customer, id, name: 'Ime z naprave A' });
    await pause();
    await B.saveCustomer({ ...customer, id, name: 'Ime z naprave B' });

    // A pošlje zadnja, a je njena sprememba starejša, zato dobi nazaj ime z naprave B.
    await B.syncNow();
    await A.syncNow();
    expect((await A.getCustomer(id)).name).toBe('Ime z naprave B');
    expect((await B.getCustomer(id)).name).toBe('Ime z naprave B');
  });

  test('račun, izbrisan na A, izgine tudi na B', async () => {
    const invoice = (await A.listInvoices()).find(({ number }) => number === '2026-001');
    await A.deleteInvoice(invoice.id);
    await A.syncNow();
    await B.syncNow();
    expect(await invoiceNumbers(B)).toEqual(['2026-002']);
  });

  test('odjava izbriše podatke na napravi, ponovna prijava jih vrne', async () => {
    await B.logout();
    expect(await B.listInvoices()).toEqual([]);
    expect(await B.listCustomers()).toEqual([]);
    expect(await B.getToken()).toBeNull();

    await B.login(email, password, false);
    expect(await invoiceNumbers(B)).toEqual(['2026-002']);
  });

  test('napačno geslo vrne sporočilo strežnika in ne prijavi', async () => {
    const C = newDevice();
    await expect(C.login(email, 'napacno-geslo', false)).rejects.toThrow('Napačen e-poštni naslov ali geslo.');
    expect(await C.getToken()).toBeNull();
  });
});
