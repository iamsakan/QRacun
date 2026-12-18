// Testi zaslonov (NFR-04): zaslon se izriše s pravimi podatki iz baze, uporabnik tapka in tipka
// kot na telefonu, test pa preveri, kaj je na zaslonu in kam aplikacija preide. Zaženeš jih z: npm test
//
// Zasloni uporabljajo pravo kodo (db.js, invoice.js, pdf.js, backup.js ...). Nadomestimo samo to,
// kar deluje le na telefonu: bazo SQLite, generator UUID, robove zaslona, PDF, datoteke, deljenje
// in izbirnik datotek. Sinhronizacijo (sync.js) zamenja preprost nadomestek, ker jo s pravim
// strežnikom testira sync.integration.test.js.

import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Alert, Share, Text } from 'react-native';

import {
  CUSTOMER_HAS_INVOICES,
  EMPTY_PROFILE,
  clearAllData,
  getInvoice,
  getProfile,
  listCustomers,
  listInvoices,
  saveCustomer,
  saveInvoice,
  saveProfile,
  setInvoicePaid,
} from '../src/db';
import { ApiError } from '../src/api';
import { addDays, formatDateTime, todayIso } from '../src/format';
import { VAT_EXEMPT_NOTE } from '../src/invoice';
import CustomerEditScreen from '../src/screens/CustomerEditScreen';
import CustomersScreen from '../src/screens/CustomersScreen';
import InvoiceDetailScreen from '../src/screens/InvoiceDetailScreen';
import InvoiceEditScreen from '../src/screens/InvoiceEditScreen';
import InvoicesScreen from '../src/screens/InvoicesScreen';
import LoginScreen from '../src/screens/LoginScreen';
import SettingsScreen from '../src/screens/SettingsScreen';
import StatsScreen from '../src/screens/StatsScreen';
import { login, logout, syncNow } from '../src/sync';

// ---------- Nadomestki (mock) ----------

// expo-sqlite deluje samo na telefonu. Nadomestek uporablja SQLite, vgrajen v Node.js (node:sqlite),
// zato db.js izvaja prave poizvedbe SQL. Ima samo funkcije, ki jih uporablja db.js.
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

// expo-crypto: UUID iz Node.js.
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));

// Robovi zaslona (zareza, spodnja vrstica): knjižnica ima pripravljen nadomestek za teste.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// PDF in tiskanje: namesto PDF-ja vrne kratko besedilo base64.
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(async () => ({ uri: 'file:///print/x.pdf', base64: 'JVBERi0=' })),
  printAsync: jest.fn(async () => {}),
}));

// Datoteke: vsebina se hrani v objektu mockFiles (naslov datoteke -> besedilo).
const mockFiles = {};
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    constructor(dir, name) {
      this.uri = name ? `${dir}/${name}` : dir;
    }
    create() {}
    async write(content) {
      mockFiles[this.uri] = content;
    }
    async text() {
      return mockFiles[this.uri];
    }
  },
}));

// Okno za deljenje in izbirnik datotek: test preveri, s čim sta bila poklicana.
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

// Sinhronizacija: namesto klicev strežnika stanje v objektu mockSync. Privzeto uporabnik ni prijavljen
// in sinhronizacije ni bilo; testi za prijavo in sinhronizacijo ga spremenijo.
// login, logout in syncNow so jest.fn, da test preveri, ali in s čim so bili poklicani.
const mockSync = {
  user: null, // e-pošta prijavljenega uporabnika
  state: { syncing: false, lastSync: null, error: '' },
  unsynced: false, // ali so na napravi neposlane spremembe
  listeners: new Set(),
};
jest.mock('../src/sync', () => ({
  getSyncState: () => mockSync.state,
  getToken: async () => (mockSync.user ? 'zeton' : null),
  getUserEmail: async () => mockSync.user,
  hasUnsyncedChanges: async () => mockSync.unsynced,
  login: jest.fn(),
  logout: jest.fn(),
  subscribeSync: (listener) => {
    mockSync.listeners.add(listener);
    return () => mockSync.listeners.delete(listener);
  },
  syncNow: jest.fn(),
}));

// ---------- Pomožne funkcije ----------

const Stack = createNativeStackNavigator();

// Namesto zaslonov, na katere preskoči testirani zaslon, pokažemo napis z imenom in parametri,
// npr. »Zaslon Racun {"id":"..."}«. Tako test preveri, kam je aplikacija preskočila.
function Destination({ route }) {
  return <Text>{`Zaslon ${route.name} ${JSON.stringify(route.params ?? {})}`}</Text>;
}

const DESTINATIONS = ['Racuni', 'Stranke', 'UrediRacun', 'Racun', 'UrediStranko', 'Prijava'];

// Izriše prave zaslone v navigaciji, enako kot v App.js, npr. renderScreens({ Racun: InvoiceDetailScreen }, { id }).
// Prvi zaslon se odpre z danimi parametri. Ostali zasloni iz DESTINATIONS so napisi (Destination).
async function renderScreens(screens, params) {
  const first = Object.keys(screens)[0];
  await render(
    <NavigationContainer>
      <Stack.Navigator>
        {Object.entries(screens).map(([name, component]) => (
          <Stack.Screen key={name} name={name} component={component} initialParams={name === first ? params : undefined} />
        ))}
        {DESTINATIONS.filter((d) => !screens[d]).map((d) => (
          <Stack.Screen key={d} name={d} component={Destination} />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// Datum, oddaljen od danes za days dni. Stanje računa je odvisno od današnjega dne,
// zato datume v testih računamo od danes.
const day = (days) => addDays(todayIso(), days);

// Shrani račun z eno postavko; vrne id.
function addInvoice(customerId, { issue = day(-10), due = day(5), price = 100 } = {}) {
  return saveInvoice({
    customerId,
    issueDate: issue,
    serviceDate: issue,
    dueDate: due,
    vatRate: 0,
    note: '',
    items: [{ description: 'Storitev', quantity: 1, unit: 'kos', price }],
  });
}

// Podatki s.p. z veljavnim IBAN-om, da se prikaže koda UPN QR.
const PROFILE = {
  ...EMPTY_PROFILE,
  name: 'Janez Novak s.p.',
  address: 'Dunajska cesta 1',
  city: '1000 Ljubljana',
  taxNumber: '12345678',
  iban: 'SI56191000000123438',
};

const YEAR = Number(todayIso().slice(0, 4));

// Stranka z danim nazivom; vrne id.
function addCustomer(name, address = 'Cesta 1', city = '1000 Ljubljana') {
  return saveCustomer({ name, address, city });
}

// Pokliče gumb iz sistemskega okna Alert (npr. »Izbriši«), kot bi ga uporabnik tapnil.
async function pressAlertButton(alert, text) {
  const buttons = alert.mock.calls.at(-1)[2];
  await act(async () => {
    await buttons.find((b) => b.text === text).onPress();
  });
}

// Vsak test začne s prazno bazo in brez zapisov o klicih nadomestkov.
beforeEach(async () => {
  await clearAllData();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ---------- Računi (US-06, US-07) ----------

describe('zaslon Računi', () => {
  // Trije računi: odprt (150 €), zapadel (80 €) in plačan (40 €).
  async function addThreeInvoices() {
    const klas = await saveCustomer({ name: 'Pekarna Klas d.o.o.', address: 'Cesta 1', city: '1000 Ljubljana' });
    const cevlji = await saveCustomer({ name: 'Čevljarstvo Žiga', address: 'Trg 2', city: '3000 Celje' });
    const lipa = await saveCustomer({ name: 'Studio Lipa d.o.o.', address: 'Ulica 3', city: '2000 Maribor' });
    await addInvoice(klas, { price: 150 });
    await addInvoice(cevlji, { issue: day(-30), due: day(-15), price: 80 });
    const paid = await addInvoice(lipa, { price: 40 });
    await setInvoicePaid(paid, day(-1));
  }

  test('brez računov pokaže prazno stanje', async () => {
    await renderScreens({ Racuni: InvoicesScreen });
    expect(await screen.findByText('Še nimaš računov')).toBeOnTheScreen();
  });

  test('povzetek in seznam s stanji', async () => {
    await addThreeInvoices();
    await renderScreens({ Racuni: InvoicesScreen });

    // Še pričakujem = odprto + zapadlo, plačani račun se ne šteje.
    expect(await screen.findByText('230,00 €')).toBeOnTheScreen();
    expect(screen.getByText('Pekarna Klas d.o.o.')).toBeOnTheScreen();
    expect(screen.getByText('Čevljarstvo Žiga')).toBeOnTheScreen();
    expect(screen.getByText('Studio Lipa d.o.o.')).toBeOnTheScreen();
    // Stanje je izpisano z besedo, ne samo z barvo (NFR-12).
    expect(screen.getByText('Odprt')).toBeOnTheScreen();
    expect(screen.getByText('Zapadel')).toBeOnTheScreen();
    expect(screen.getByText('Plačan')).toBeOnTheScreen();
  });

  test('filter po stanju in tap na Zapadlo (US-07)', async () => {
    await addThreeInvoices();
    await renderScreens({ Racuni: InvoicesScreen });
    await screen.findByText('Pekarna Klas d.o.o.');

    await fireEvent.press(screen.getByText('Plačani'));
    expect(screen.getByText('Studio Lipa d.o.o.')).toBeOnTheScreen();
    expect(screen.queryByText('Pekarna Klas d.o.o.')).not.toBeOnTheScreen();

    // Tap na rdeči del kartice vklopi filter Zapadli.
    await fireEvent.press(screen.getByLabelText('Zapadlo 80,00 €, prikaži zapadle račune'));
    expect(screen.getByText('Čevljarstvo Žiga')).toBeOnTheScreen();
    expect(screen.queryByText('Studio Lipa d.o.o.')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Vsi'));
    expect(screen.getByText('Pekarna Klas d.o.o.')).toBeOnTheScreen();
    expect(screen.getByText('Studio Lipa d.o.o.')).toBeOnTheScreen();
  });

  test('iskanje po stranki brez šumnikov in po številki (US-07)', async () => {
    await addThreeInvoices();
    await renderScreens({ Racuni: InvoicesScreen });
    await screen.findByText('Pekarna Klas d.o.o.');
    const search = screen.getByLabelText('Išči po stranki ali številki');

    await fireEvent.changeText(search, 'cevljar');
    expect(screen.getByText('Čevljarstvo Žiga')).toBeOnTheScreen();
    expect(screen.queryByText('Pekarna Klas d.o.o.')).not.toBeOnTheScreen();

    // Številke dobijo računi po vrsti shranjevanja: -001, -002, -003.
    await fireEvent.changeText(search, '-001');
    expect(screen.getByText('Pekarna Klas d.o.o.')).toBeOnTheScreen();
    expect(screen.queryByText('Čevljarstvo Žiga')).not.toBeOnTheScreen();

    await fireEvent.changeText(search, 'ni takšne stranke');
    expect(screen.getByText('Ni računov za ta prikaz.')).toBeOnTheScreen();
  });

  test('tap na račun odpre podrobnosti, gumb odpre nov račun', async () => {
    const id = await saveCustomer({ name: 'Pekarna Klas d.o.o.', address: 'Cesta 1', city: '1000 Ljubljana' });
    const invoiceId = await addInvoice(id);
    await renderScreens({ Racuni: InvoicesScreen });

    await fireEvent.press(await screen.findByText('Pekarna Klas d.o.o.'));
    expect(await screen.findByText(`Zaslon Racun {"id":"${invoiceId}"}`)).toBeOnTheScreen();
  });

  test('gumb »+ Nov račun« odpre obrazec', async () => {
    await renderScreens({ Racuni: InvoicesScreen });
    await fireEvent.press(await screen.findByText('+ Nov račun'));
    expect(await screen.findByText('Zaslon UrediRacun {}')).toBeOnTheScreen();
  });
});

// ---------- Nov račun (US-03) ----------

describe('zaslon Nov račun', () => {
  test('prazen obrazec pokaže napake in račun ne nastane', async () => {
    await renderScreens({ UrediRacun: InvoiceEditScreen });
    await fireEvent.press(await screen.findByText('Ustvari račun'));

    // »Izberi stranko.« je pod poljem in nad gumbom.
    expect(screen.getAllByText('Izberi stranko.')).toHaveLength(2);
    expect(screen.getByText('Vsaka postavka potrebuje opis.')).toBeOnTheScreen();
    expect(screen.getByText('Količina in cena morata biti večji od 0.')).toBeOnTheScreen();
    expect(screen.getByText('Obvezen podatek')).toBeOnTheScreen();
    expect(await listInvoices()).toHaveLength(0);
  });

  test('izbira stranke, postavka in DDV iz nastavitev, nato podrobnosti', async () => {
    await saveProfile({ ...PROFILE, vatPayer: true, vatRate: 22 });
    await addCustomer('Pekarna Klas d.o.o.');
    await renderScreens({ UrediRacun: InvoiceEditScreen });
    expect(await screen.findByText(`številka ${YEAR}-001`)).toBeOnTheScreen();

    // Okno za izbiro stranke z iskanjem.
    await fireEvent.press(screen.getByLabelText('Izberi stranko'));
    await fireEvent.changeText(screen.getByLabelText('Išči stranko'), 'klas');
    await fireEvent.press(screen.getByText('Pekarna Klas d.o.o.'));
    expect(screen.getByLabelText('Stranka: Pekarna Klas d.o.o.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Postavka 1'), 'Peka kruha');
    await fireEvent.changeText(screen.getByLabelText('Količina'), '2');
    await fireEvent.changeText(screen.getByLabelText('Cena €'), '25,50');
    // 2 × 25,50 = 51,00 + 22 % DDV = 62,22 (v vsoti nad gumbom in v kartici z DDV).
    expect(screen.getAllByText('51,00 €').length).toBeGreaterThan(0);
    expect(screen.getByText('z DDV 22 %')).toBeOnTheScreen();
    expect(screen.getAllByText('62,22 €').length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByText('Ustvari račun'));
    const [saved] = await listInvoices();
    expect(saved).toMatchObject({ number: `${YEAR}-001`, vatRate: 22, customerName: 'Pekarna Klas d.o.o.' });
    expect(saved.items).toEqual([{ description: 'Peka kruha', quantity: 2, unit: 'kos', price: 25.5 }]);
    // replace: obrazec zamenjajo podrobnosti novega računa.
    expect(await screen.findByText(`Zaslon Racun {"id":"${saved.id}"}`)).toBeOnTheScreen();
  });

  test('dodajanje in odstranjevanje postavk', async () => {
    await renderScreens({ UrediRacun: InvoiceEditScreen });
    await fireEvent.press(await screen.findByText('+ Dodaj postavko'));
    expect(screen.getByLabelText('Postavka 2')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Odstrani postavko 2'));
    expect(screen.queryByLabelText('Postavka 2')).not.toBeOnTheScreen();
    // Zadnje postavke ni mogoče odstraniti.
    expect(screen.queryByLabelText('Odstrani postavko 1')).not.toBeOnTheScreen();
  });

  test('nova stranka iz okna za izbiro se vrne v obrazec in je izbrana', async () => {
    await renderScreens({ UrediRacun: InvoiceEditScreen, UrediStranko: CustomerEditScreen });
    await fireEvent.press(await screen.findByLabelText('Izberi stranko'));
    await fireEvent.press(screen.getByText('Nova stranka'));

    await fireEvent.changeText(await screen.findByLabelText('Ime ali naziv'), 'Studio Lipa d.o.o.');
    await fireEvent.changeText(screen.getByLabelText('Ulica in hišna številka'), 'Glavni trg 3');
    await fireEvent.changeText(screen.getByLabelText('Pošta in kraj'), '3000 Celje');
    await fireEvent.press(screen.getByText('Shrani stranko'));

    expect(await screen.findByLabelText('Stranka: Studio Lipa d.o.o.')).toBeOnTheScreen();
  });
});

// ---------- Podrobnosti računa (US-04, US-05, US-06, US-08, US-09) ----------

describe('zaslon Podrobnosti računa', () => {
  // Odprt račun za 120 € brez DDV in podatki s.p. z IBAN-om.
  async function setup({ due = day(5), profile = PROFILE } = {}) {
    await saveProfile(profile);
    const customerId = await addCustomer('Studio Lipa d.o.o.', 'Glavni trg 3', '3000 Celje');
    return addInvoice(customerId, { due, price: 120 });
  }

  test('podatki računa in koda UPN QR', async () => {
    const id = await setup();
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });

    expect(await screen.findByText('Studio Lipa d.o.o.')).toBeOnTheScreen();
    expect(screen.getByText('Glavni trg 3, 3000 Celje')).toBeOnTheScreen();
    expect(screen.getByText('Odprt')).toBeOnTheScreen();
    expect(screen.getByText('Storitev')).toBeOnTheScreen();
    expect(screen.getByText(VAT_EXEMPT_NOTE)).toBeOnTheScreen();
    expect(screen.getByLabelText('Koda UPN QR za plačilo računa')).toBeOnTheScreen();
    expect(screen.getByText('SI56 1910 0000 0123 438')).toBeOnTheScreen();
    expect(screen.getByText(`SI00 ${YEAR}-001`)).toBeOnTheScreen();
  });

  test('brez IBAN-a namesto kode opozorilo (US-04)', async () => {
    const id = await setup({ profile: { ...PROFILE, iban: '' } });
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });
    expect(
      await screen.findByText('UPN QR ni na voljo. V nastavitvah vpiši veljaven IBAN in podatke s.p.')
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Koda UPN QR za plačilo računa')).not.toBeOnTheScreen();
  });

  test('označi kot plačan in nazaj (US-06)', async () => {
    const id = await setup();
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });

    await fireEvent.press(await screen.findByText('Označi kot plačan'));
    expect(screen.getByText('Račun označen kot plačan.')).toBeOnTheScreen();
    expect(screen.getByText('Plačan')).toBeOnTheScreen();
    expect((await getInvoice(id)).paidDate).toBe(todayIso());

    await fireEvent.press(screen.getByText('Označi kot neplačan'));
    expect(screen.getByText('Račun je spet odprt.')).toBeOnTheScreen();
    expect((await getInvoice(id)).paidDate).toBeNull();
  });

  test('PDF z imenom računa in tiskanje (US-05)', async () => {
    const id = await setup();
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });

    await fireEvent.press(await screen.findByText('Pošlji PDF'));
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      `file:///cache/racun_${YEAR}-001.pdf`,
      expect.objectContaining({ mimeType: 'application/pdf' })
    );
    // V PDF gre HTML z nazivom s.p. in stranke.
    const { html } = Print.printToFileAsync.mock.calls[0][0];
    expect(html).toContain('Janez Novak s.p.');
    expect(html).toContain('Studio Lipa d.o.o.');

    await fireEvent.press(screen.getByText('Tiskanje'));
    expect(Print.printAsync).toHaveBeenCalledTimes(1);
  });

  test('zapadel račun: dnevi zamude in opomin (US-08)', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'dismissedAction' });
    const id = await setup({ due: day(-3) });
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });

    expect(await screen.findByText('3 dnevi zamude')).toBeOnTheScreen();
    expect(screen.getByText('Zapadel')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Pošlji opomin'));
    expect(share.mock.calls[0][0].message).toContain(`${YEAR}-001`);
    expect(share.mock.calls[0][0].message).toContain('120,00 €');
  });

  test('odprt račun nima gumba za opomin', async () => {
    const id = await setup();
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });
    await screen.findByText('Studio Lipa d.o.o.');
    expect(screen.queryByText('Pošlji opomin')).not.toBeOnTheScreen();
  });

  test('urejanje: sprememba se vidi na podrobnostih (US-09)', async () => {
    const id = await setup();
    await renderScreens({ Racun: InvoiceDetailScreen, UrediRacun: InvoiceEditScreen }, { id });

    await fireEvent.press(await screen.findByText('Uredi'));
    const description = await screen.findByDisplayValue('Storitev');
    await fireEvent.changeText(description, 'Fotografiranje');
    await fireEvent.press(screen.getByText('Shrani spremembe'));

    expect(await screen.findByText('Fotografiranje')).toBeOnTheScreen();
    expect((await getInvoice(id)).number).toBe(`${YEAR}-001`);
  });

  test('podvoji odpre obrazec s podatki računa (US-09)', async () => {
    const id = await setup();
    await renderScreens({ Racun: InvoiceDetailScreen }, { id });
    await fireEvent.press(await screen.findByText('Podvoji'));
    expect(await screen.findByText(`Zaslon UrediRacun {"duplicateOf":"${id}"}`)).toBeOnTheScreen();
  });

  test('brisanje s potrditvijo vrne na seznam (US-09)', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await setup();
    await renderScreens({ Racuni: InvoicesScreen, Racun: InvoiceDetailScreen });
    await fireEvent.press(await screen.findByText('Studio Lipa d.o.o.'));
    await fireEvent.press(await screen.findByText('Izbriši račun'));

    expect(alert.mock.calls[0][1]).toBe(`Račun ${YEAR}-001 bo trajno izbrisan.`);
    await pressAlertButton(alert, 'Izbriši');
    expect(await screen.findByText('Še nimaš računov')).toBeOnTheScreen();
    expect(await listInvoices()).toHaveLength(0);
  });
});

// ---------- Stranke (US-02) ----------

describe('zasloni Stranke', () => {
  test('seznam z iskanjem in številom računov', async () => {
    const klas = await addCustomer('Pekarna Klas d.o.o.');
    await addCustomer('Čevljarstvo Žiga');
    await addInvoice(klas);
    await renderScreens({ Stranke: CustomersScreen });

    expect(await screen.findByText('Pekarna Klas d.o.o.')).toBeOnTheScreen();
    expect(screen.getByText('1 račun')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Išči stranko'), 'cevlj');
    expect(screen.getByText('Čevljarstvo Žiga')).toBeOnTheScreen();
    expect(screen.queryByText('Pekarna Klas d.o.o.')).not.toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Išči stranko'), 'xyz');
    expect(screen.getByText('Ni strank za »xyz«')).toBeOnTheScreen();
  });

  test('prazen seznam in gumb za novo stranko', async () => {
    await renderScreens({ Stranke: CustomersScreen });
    expect(await screen.findByText('Še nimaš strank')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('+ Nova stranka'));
    expect(await screen.findByText('Zaslon UrediStranko {}')).toBeOnTheScreen();
  });

  test('obvezna polja in podvojena stranka', async () => {
    await addCustomer('Pekarna Klas d.o.o.', 'Cesta 1', '1000 Ljubljana');
    await renderScreens({ Stranke: CustomersScreen, UrediStranko: CustomerEditScreen });
    await fireEvent.press(await screen.findByText('+ Nova stranka'));

    await fireEvent.press(await screen.findByText('Shrani stranko'));
    expect(screen.getAllByText('Obvezen podatek')).toHaveLength(3);
    expect(screen.getByText('Popravi označena polja.')).toBeOnTheScreen();

    // Enak naziv, naslov in kraj kot obstoječa stranka (velike črke in presledki niso pomembni).
    await fireEvent.changeText(screen.getByLabelText('Ime ali naziv'), 'pekarna  klas d.o.o.');
    await fireEvent.changeText(screen.getByLabelText('Ulica in hišna številka'), 'Cesta 1');
    await fireEvent.changeText(screen.getByLabelText('Pošta in kraj'), '1000 Ljubljana ');
    await fireEvent.press(screen.getByText('Shrani stranko'));
    expect(await screen.findByText('Stranka s tem nazivom in naslovom že obstaja na seznamu.')).toBeOnTheScreen();
    expect(await listCustomers()).toHaveLength(1);
  });

  test('urejanje stranke se vidi na seznamu', async () => {
    await addCustomer('Pekarna Klas d.o.o.');
    await renderScreens({ Stranke: CustomersScreen, UrediStranko: CustomerEditScreen });
    await fireEvent.press(await screen.findByText('Pekarna Klas d.o.o.'));

    await fireEvent.changeText(await screen.findByDisplayValue('Pekarna Klas d.o.o.'), 'Pekarna Klas in sin d.o.o.');
    await fireEvent.press(screen.getByText('Shrani stranko'));
    expect(await screen.findByText('Pekarna Klas in sin d.o.o.')).toBeOnTheScreen();
  });

  test('stranke z računi ni mogoče izbrisati', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const id = await addCustomer('Pekarna Klas d.o.o.');
    await addInvoice(id);
    await renderScreens({ UrediStranko: CustomerEditScreen }, { id });

    await fireEvent.press(await screen.findByText('Izbriši stranko'));
    expect(alert.mock.calls[0][1]).toBe('Stranka »Pekarna Klas d.o.o.« bo izbrisana.');
    await pressAlertButton(alert, 'Izbriši');
    expect(screen.getByText(CUSTOMER_HAS_INVOICES)).toBeOnTheScreen();
    expect(await listCustomers()).toHaveLength(1);
  });

  test('brisanje stranke brez računov vrne na seznam', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await addCustomer('Pekarna Klas d.o.o.');
    await renderScreens({ Stranke: CustomersScreen, UrediStranko: CustomerEditScreen });
    await fireEvent.press(await screen.findByText('Pekarna Klas d.o.o.'));
    await fireEvent.press(await screen.findByText('Izbriši stranko'));
    await pressAlertButton(alert, 'Izbriši');
    expect(await screen.findByText('Še nimaš strank')).toBeOnTheScreen();
  });
});

// ---------- Nastavitve (US-01, US-10, US-12), brez razdelka za sinhronizacijo ----------

describe('zaslon Nastavitve', () => {
  test('obvezna polja in neveljaven IBAN se ne shranijo (US-01)', async () => {
    await renderScreens({ Nastavitve: SettingsScreen });
    await fireEvent.press(await screen.findByText('Shrani nastavitve'));
    expect(screen.getAllByText('Obvezen podatek')).toHaveLength(5);
    expect(screen.getByText('Popravi označena polja.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('IBAN'), '1910 0000 0123 439');
    await fireEvent.press(screen.getByText('Shrani nastavitve'));
    expect(screen.getByText('IBAN ni veljaven slovenski IBAN.')).toBeOnTheScreen();
    expect((await getProfile()).name).toBe('');
  });

  test('shranjevanje podatkov s.p. in DDV (US-01)', async () => {
    await renderScreens({ Nastavitve: SettingsScreen });
    await fireEvent.changeText(await screen.findByLabelText('Naziv'), 'Janez Novak s.p.');
    await fireEvent.changeText(screen.getByLabelText('Ulica in hišna številka'), 'Dunajska cesta 1');
    await fireEvent.changeText(screen.getByLabelText('Pošta in kraj'), '1000 Ljubljana');
    await fireEvent.changeText(screen.getByLabelText('Davčna številka'), '12345678');
    await fireEvent.changeText(screen.getByLabelText('IBAN'), '1910 0000 0123 438');

    // Brez DDV je izpisano opozorilo; z DDV se pokažejo stopnje.
    expect(screen.getByText('Na računu bo izpisano:', { exact: false })).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Zavezanec za DDV'));
    await fireEvent.press(screen.getByText('9,5 %'));
    await fireEvent.press(screen.getByText('30 dni'));

    await fireEvent.press(screen.getByText('Shrani nastavitve'));
    expect(await screen.findByText('Nastavitve shranjene.')).toBeOnTheScreen();
    expect(await getProfile()).toMatchObject({
      name: 'Janez Novak s.p.',
      iban: 'SI56191000000123438',
      vatPayer: true,
      vatRate: 9.5,
      defaultDueDays: 30,
    });
  });

  test('izvoz varnostne kopije in CSV (US-10, US-12)', async () => {
    await saveProfile(PROFILE);
    await addInvoice(await addCustomer('Pekarna Klas d.o.o.'));
    await renderScreens({ Nastavitve: SettingsScreen });

    await fireEvent.press(await screen.findByText('Izvozi varnostno kopijo (JSON)'));
    const jsonUri = Sharing.shareAsync.mock.calls[0][0];
    expect(jsonUri).toMatch(/^file:\/\/\/cache\/racuni_kopija_\d{8}_\d{4}\.json$/);
    expect(JSON.parse(mockFiles[jsonUri]).invoices).toHaveLength(1);

    await fireEvent.press(screen.getByText('Izvozi seznam računov (CSV)'));
    const csvUri = Sharing.shareAsync.mock.calls[1][0];
    expect(csvUri).toMatch(/^file:\/\/\/cache\/racuni_\d{8}_\d{4}\.csv$/);
    expect(mockFiles[csvUri]).toContain('Pekarna Klas d.o.o.');
  });

  test('uvoz: preklic, neveljavna in veljavna kopija (US-10)', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await saveProfile(PROFILE);
    await renderScreens({ Nastavitve: SettingsScreen });
    await screen.findByDisplayValue('Janez Novak s.p.');

    // Izvozimo kopijo, da jo lahko spremenimo in uvozimo.
    await fireEvent.press(screen.getByText('Izvozi varnostno kopijo (JSON)'));
    const backup = JSON.parse(mockFiles[Sharing.shareAsync.mock.calls[0][0]]);

    // Preklic izbire: okno »Uvozi podatke« se ne odpre.
    DocumentPicker.getDocumentAsync.mockResolvedValue({ canceled: true, assets: null });
    await fireEvent.press(screen.getByText('Uvozi varnostno kopijo'));
    expect(alert).not.toHaveBeenCalled();

    // Datoteka, ki ni kopija: napaka, podatki ostanejo.
    DocumentPicker.getDocumentAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'content://kopija' }] });
    mockFiles['content://kopija'] = 'to ni kopija';
    await fireEvent.press(screen.getByText('Uvozi varnostno kopijo'));
    expect(alert.mock.calls[0][0]).toBe('Uvozi podatke');
    await pressAlertButton(alert, 'Uvozi');
    expect(screen.getByText('Uvoz ni uspel. Datoteka ni veljavna varnostna kopija.')).toBeOnTheScreen();
    expect((await getProfile()).name).toBe('Janez Novak s.p.');

    // Veljavna kopija z drugim nazivom in eno stranko.
    backup.profile.name = 'Marko Kovač s.p.';
    backup.customers = [{ id: 'c1', name: 'Studio Lipa d.o.o.', address: 'Trg 3', city: '3000 Celje', taxNumber: '', email: '' }];
    mockFiles['content://kopija'] = JSON.stringify(backup);
    await fireEvent.press(screen.getByText('Uvozi varnostno kopijo'));
    await pressAlertButton(alert, 'Uvozi');
    expect(await screen.findByText('Podatki uvoženi.')).toBeOnTheScreen();
    expect(await screen.findByDisplayValue('Marko Kovač s.p.')).toBeOnTheScreen();
    expect((await listCustomers()).map((c) => c.name)).toEqual(['Studio Lipa d.o.o.']);
  });
});

// ---------- Prijava in sinhronizacija (US-13, US-14) ----------

describe('Prijava in razdelek »Račun in sinhronizacija«', () => {
  beforeEach(() => {
    mockSync.user = null;
    mockSync.state = { syncing: false, lastSync: null, error: '' };
    mockSync.unsynced = false;
    mockSync.listeners.clear();
  });

  test('registracija: preverjanje vnosa, napaka strežnika in uspešna prijava (US-13)', async () => {
    await renderScreens({ Nastavitve: SettingsScreen, Prijava: LoginScreen });
    await fireEvent.press(await screen.findByText('Prijava ali nov račun'));
    await fireEvent.press(await screen.findByText('Nov račun'));

    // Polji iščemo po namigu, ker ima polje »E-pošta« tudi obrazec v Nastavitvah.
    const email = screen.getByPlaceholderText('ime@primer.si');
    const password = screen.getByPlaceholderText('Vsaj 8 znakov');

    // Napačen vnos: sporočilo se izpiše, zahteva na strežnik ni poslana.
    await fireEvent.changeText(email, 'ana@primer');
    await fireEvent.changeText(password, 'geslo1234');
    await fireEvent.press(screen.getByText('Ustvari račun'));
    expect(screen.getByText('Vpiši veljaven e-poštni naslov.')).toBeOnTheScreen();

    await fireEvent.changeText(email, ' Ana@Primer.si ');
    await fireEvent.changeText(password, 'geslo1');
    await fireEvent.press(screen.getByText('Ustvari račun'));
    expect(screen.getByText('Geslo mora imeti vsaj 8 znakov.')).toBeOnTheScreen();
    expect(login).not.toHaveBeenCalled();

    // Strežnik vrne napako: izpiše se pod obrazcem, zaslon ostane odprt.
    login.mockRejectedValueOnce(new ApiError('Ta e-poštni naslov je že registriran.', 409));
    await fireEvent.changeText(password, 'geslo1234');
    await fireEvent.press(screen.getByText('Ustvari račun'));
    expect(await screen.findByText('Ta e-poštni naslov je že registriran.')).toBeOnTheScreen();
    expect(screen.getByText('Ustvari račun')).toBeOnTheScreen();

    // Uspešna registracija: e-pošta brez presledkov in z malimi črkami, nato nazaj v Nastavitve.
    login.mockImplementationOnce(async (address) => {
      mockSync.user = address;
    });
    await fireEvent.press(screen.getByText('Ustvari račun'));
    expect(login).toHaveBeenLastCalledWith('ana@primer.si', 'geslo1234', true);
    expect(await screen.findByText('Prijavljen kot ana@primer.si')).toBeOnTheScreen();
    expect(screen.queryByText('Ustvari račun')).not.toBeOnTheScreen();
  });

  test('prijavljen uporabnik: stanje, sinhronizacija in odjava z opozorilom (US-14)', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await saveProfile(PROFILE);
    mockSync.user = 'ana@primer.si';
    mockSync.state = { syncing: false, lastSync: '2026-12-18T09:30:00.000Z', error: 'Ni povezave s strežnikom. Poskusi znova.' };
    // Odjava kot prava: izbriše podatke na napravi in obvesti zaslon, da se je stanje spremenilo.
    logout.mockImplementation(async () => {
      await clearAllData();
      mockSync.user = null;
      mockSync.state = { syncing: false, lastSync: null, error: '' };
      mockSync.listeners.forEach((listener) => listener(mockSync.state));
    });
    await renderScreens({ Nastavitve: SettingsScreen });

    expect(await screen.findByText('Prijavljen kot ana@primer.si')).toBeOnTheScreen();
    expect(screen.getByText(`Zadnja sinhronizacija: ${formatDateTime('2026-12-18T09:30:00.000Z')}`)).toBeOnTheScreen();
    expect(screen.getByText('Ni povezave s strežnikom. Poskusi znova.')).toBeOnTheScreen();
    expect(await screen.findByDisplayValue('Janez Novak s.p.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Sinhroniziraj zdaj'));
    expect(syncNow).toHaveBeenCalledTimes(1);

    // Brez neposlanih sprememb okno samo pove, da podatki ostanejo na strežniku.
    await fireEvent.press(screen.getByText('Odjava'));
    expect(alert.mock.calls[0][1]).toBe('Podatki na tej napravi bodo izbrisani, na strežniku ostanejo.');
    expect(logout).not.toHaveBeenCalled();

    // Z neposlanimi spremembami okno opozori, da bodo izgubljene; po potrditvi je obrazec prazen.
    mockSync.unsynced = true;
    await fireEvent.press(screen.getByText('Odjava'));
    expect(alert.mock.calls[1][1]).toBe(
      'Nekatere spremembe še niso na strežniku in bodo izgubljene. Podatki na tej napravi bodo izbrisani.'
    );
    await pressAlertButton(alert, 'Odjava');
    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Prijava ali nov račun')).toBeOnTheScreen();
    expect(screen.queryByText('Prijavljen kot ana@primer.si')).not.toBeOnTheScreen();
    expect(screen.queryByDisplayValue('Janez Novak s.p.')).not.toBeOnTheScreen();
  });
});

// ---------- Statistika (US-11) ----------

describe('zaslon Statistika', () => {
  test('leto brez računov', async () => {
    await renderScreens({ Statistika: StatsScreen });
    expect(await screen.findByText('V tem letu še ni računov.')).toBeOnTheScreen();
  });

  test('zneski leta, meseci, največje stranke in izbira leta', async () => {
    const klas = await addCustomer('Pekarna Klas d.o.o.');
    const lipa = await addCustomer('Studio Lipa d.o.o.');
    // Letos: januar 100 € (plačan), marec 250 €; lani: junij 40 €.
    const paid = await addInvoice(klas, { issue: `${YEAR}-01-15`, due: `${YEAR}-01-30`, price: 100 });
    await setInvoicePaid(paid, `${YEAR}-01-20`);
    await addInvoice(lipa, { issue: `${YEAR}-03-10`, due: `${YEAR}-03-25`, price: 250 });
    await addInvoice(klas, { issue: `${YEAR - 1}-06-01`, due: `${YEAR - 1}-06-15`, price: 40 });
    await renderScreens({ Statistika: StatsScreen });

    expect(await screen.findByText(`Izdano v letu ${YEAR}`)).toBeOnTheScreen();
    expect(screen.getByText('350,00 €')).toBeOnTheScreen();
    expect(screen.getByText('2 računa')).toBeOnTheScreen();
    expect(screen.getByText('Največje stranke')).toBeOnTheScreen();
    expect(screen.getByText('Pekarna Klas d.o.o.')).toBeOnTheScreen();
    expect(screen.getByText('Studio Lipa d.o.o.')).toBeOnTheScreen();

    // Brez izbire je izbran zadnji mesec z zneskom (marec); tap na stolpec izbere januar.
    expect(screen.getByText('marec')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('januar: 100,00 €'));
    expect(screen.getByText('januar')).toBeOnTheScreen();

    // Lansko leto.
    await fireEvent.press(screen.getByText(String(YEAR - 1)));
    expect(screen.getByText(`Izdano v letu ${YEAR - 1}`)).toBeOnTheScreen();
    expect(screen.getByText('1 račun')).toBeOnTheScreen();
    expect(screen.queryByText('Studio Lipa d.o.o.')).not.toBeOnTheScreen();
  });
});
