import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { Button, Field, styles } from '../components';
import { getCustomer, saveCustomer } from '../db';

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

// Obrazec za novo stranko (brez parametra id) ali za urejanje obstoječe (route.params.id).
export default function CustomerEditScreen({ navigation, route }) {
  const id = route.params?.id;
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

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
  }

  async function save() {
    const found = validate(customer);
    setErrors(found);
    if (Object.keys(found).length > 0) return; // stranka se ne shrani

    setSaving(true);
    await saveCustomer({ ...customer, id });
    navigation.goBack();
  }

  const hasErrors = Object.values(errors).some(Boolean);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Field
        label="Ime ali naziv"
        required
        error={errors.name}
        value={customer.name}
        onChangeText={(v) => change('name', v)}
        placeholder="npr. Pekarna Klas d.o.o."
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
    </ScrollView>
  );
}
