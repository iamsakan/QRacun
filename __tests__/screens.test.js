// Testi zaslonov (NFR-04): zaslon se izriše s pravimi podatki iz baze, uporabnik tapka in tipka
// kot na telefonu, test pa preveri, kaj je na zaslonu in kam aplikacija preide. Zaženeš jih z: npm test
//
// Zasloni uporabljajo pravo kodo (db.js, invoice.js ...). Nadomestimo samo to, kar deluje
// le na telefonu: bazo SQLite, generator UUID in robove zaslona.

import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { clearAllData, saveCustomer, saveInvoice, setInvoicePaid } from '../src/db';
import { addDays, todayIso } from '../src/format';
import InvoicesScreen from '../src/screens/InvoicesScreen';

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

// ---------- Pomožne funkcije ----------

const Stack = createNativeStackNavigator();

// Namesto zaslonov, na katere preskoči testirani zaslon, pokažemo napis z imenom in parametri,
// npr. »Zaslon Racun {"id":"..."}«. Tako test preveri, kam je aplikacija preskočila.
function Destination({ route }) {
  return <Text>{`Zaslon ${route.name} ${JSON.stringify(route.params ?? {})}`}</Text>;
}

const DESTINATIONS = ['UrediRacun', 'Racun', 'UrediStranko', 'Prijava'];

// Izriše en zaslon v navigaciji, enako kot v App.js, in počaka, da se prikaže.
async function renderScreen(component, name = 'Test') {
  await render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name={name} component={component} />
        {DESTINATIONS.filter((d) => d !== name).map((d) => (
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

// Vsak test začne s prazno bazo.
beforeEach(async () => {
  await clearAllData();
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
    await renderScreen(InvoicesScreen, 'Racuni');
    expect(await screen.findByText('Še nimaš računov')).toBeOnTheScreen();
  });

  test('povzetek in seznam s stanji', async () => {
    await addThreeInvoices();
    await renderScreen(InvoicesScreen, 'Racuni');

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
    await renderScreen(InvoicesScreen, 'Racuni');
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
    await renderScreen(InvoicesScreen, 'Racuni');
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
    await renderScreen(InvoicesScreen, 'Racuni');

    await fireEvent.press(await screen.findByText('Pekarna Klas d.o.o.'));
    expect(await screen.findByText(`Zaslon Racun {"id":"${invoiceId}"}`)).toBeOnTheScreen();
  });

  test('gumb »+ Nov račun« odpre obrazec', async () => {
    await renderScreen(InvoicesScreen, 'Racuni');
    await fireEvent.press(await screen.findByText('+ Nov račun'));
    expect(await screen.findByText('Zaslon UrediRacun {}')).toBeOnTheScreen();
  });
});
