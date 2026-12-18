import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';

import { Button, Field, FormScroll, styles } from '../components';
import { deleteCustomer, getCustomer, listCustomers, saveCustomer } from '../db';

const EMPTY_CUSTOMER = { name: '', address: '', city: '', taxNumber: '', email: '' };
const REQUIRED = ['name', 'address', 'city'];

// Preveri vnos in vrne napake po poljih; prazen objekt pomeni, da je vse v redu (US-02).
function validate(customer) {
  const errors = {};
  for (const key of REQUIRED) {
    if (!customer[key].trim()) errors[key] = 'Obvezen podatek';
  }
  return errors;
}

// Besedilo za primerjavo: brez presledkov na začetku in koncu, več presledkov kot en, male črke.
function sameText(a, b) {
  const clean = (text) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('sl');
  return clean(a) === clean(b);
}

// Ali na seznamu že obstaja druga stranka z enakim nazivom, ulico in krajem.
async function isDuplicate(customer, id) {
  const others = (await listCustomers()).filter((c) => c.id !== id);
  return others.some((c) => REQUIRED.every((key) => sameText(c[key], customer[key])));
}

// Obrazec za novo stranko (brez parametra id) ali za urejanje obstoječe (route.params.id).
// returnToInvoice: stranka se dodaja z obrazca računa, zato se po shranjevanju vrnemo tja.
export default function CustomerEditScreen({ navigation, route }) {
  const id = route.params?.id;
  const returnToInvoice = route.params?.returnToInvoice;
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [duplicate, setDuplicate] = useState(false);

  // Naslov zaslona in podatki obstoječe stranke.
  useEffect(() => {
    navigation.setOptions({ title: id ? 'Uredi stranko' : 'Nova stranka' });
    if (id) {
      getCustomer(id).then((saved) => {
        if (saved) setCustomer(saved);
      });
    }
  }, [id, navigation]);

  function change(key, value) {
    setCustomer((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setDuplicate(false);
  }

  async function save() {
    const found = validate(customer);
    setErrors(found);
    if (Object.keys(found).length > 0) return; // stranka se ne shrani

    setSaving(true);
    if (await isDuplicate(customer, id)) {
      setDuplicate(true);
      setSaving(false);
      return;
    }
    const savedId = await saveCustomer({ ...customer, id });
    if (returnToInvoice) {
      // popTo se vrne na obrazec računa in mu doda parameter z novo stranko;
      // merge ohrani ostale parametre obrazca (npr. račun, ki se ureja).
      navigation.popTo('UrediRacun', { newCustomerId: savedId }, { merge: true });
    } else {
      navigation.goBack();
    }
  }

  // Brisanje zahteva potrditev v sistemskem oknu (US-02).
  function confirmDelete() {
    Alert.alert('Izbriši stranko', `Stranka »${customer.name}« bo izbrisana.`, [
      { text: 'Prekliči', style: 'cancel' },
      { text: 'Izbriši', style: 'destructive', onPress: remove },
    ]);
  }

  async function remove() {
    try {
      await deleteCustomer(id);
      navigation.goBack();
    } catch (error) {
      // Stranke z računi ni mogoče izbrisati, ker bi računi ostali brez kupca.
      setDeleteError(error.message);
    }
  }

  const hasErrors = Object.values(errors).some(Boolean);

  return (
    <FormScroll>
      <Field
        label="Ime ali naziv"
        required
        error={errors.name}
        value={customer.name}
        onChangeText={(v) => change('name', v)}
        placeholder="Podjetje d.o.o. ali Janez Novak s.p."
        maxLength={200}
      />
      <Field
        label="Ulica in hišna številka"
        required
        error={errors.address}
        value={customer.address}
        onChangeText={(v) => change('address', v)}
        maxLength={200}
      />
      <Field
        label="Pošta in kraj"
        required
        error={errors.city}
        value={customer.city}
        onChangeText={(v) => change('city', v)}
        placeholder="npr. 1000 Ljubljana"
        maxLength={200}
      />
      <Field
        label="Davčna številka"
        value={customer.taxNumber}
        onChangeText={(v) => change('taxNumber', v)}
        keyboardType="number-pad"
        maxLength={20}
      />
      <Field
        label="E-pošta"
        value={customer.email}
        onChangeText={(v) => change('email', v)}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
      />

      <Button title="Shrani stranko" onPress={save} loading={saving} />
      {hasErrors && <Text style={[styles.error, { textAlign: 'center' }]}>Popravi označena polja.</Text>}
      {duplicate && (
        <Text style={[styles.error, { textAlign: 'center' }]}>
          Stranka s tem nazivom in naslovom že obstaja na seznamu.
        </Text>
      )}

      {id ? (
        <>
          <Button title="Izbriši stranko" variant="danger" onPress={confirmDelete} style={{ marginTop: 24 }} />
          {deleteError ? <Text style={[styles.error, { textAlign: 'center' }]}>{deleteError}</Text> : null}
        </>
      ) : null}
    </FormScroll>
  );
}
