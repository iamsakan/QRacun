import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Field, styles } from '../components';
import { login } from '../sync';

// Preveri vnos, preden kličemo strežnik (US-13). Vrne sporočilo o napaki ali ''.
// Pravili sta enaki kot na strežniku (server/src/validate.js in auth.js).
function validate(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Vpiši veljaven e-poštni naslov.';
  if (password.length < 8) return 'Geslo mora imeti vsaj 8 znakov.';
  return '';
}

// Prijava ali registracija za sinhronizacijo med napravami (US-13).
export default function LoginScreen({ navigation }) {
  const [isNewAccount, setIsNewAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    const invalid = validate(cleanEmail, password);
    setError(invalid);
    if (invalid) return;

    setBusy(true);
    try {
      await login(cleanEmail, password, isNewAccount);
      // Prijava lahko traja do minute. Če je uporabnik medtem sam zapustil zaslon,
      // ne smemo iti nazaj, ker bi zaprli drug zaslon.
      if (navigation.isFocused()) navigation.goBack();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.muted}>
        S prijavo se stranke, računi in podatki s.p. shranijo tudi na strežnik in so na voljo na vseh tvojih
        napravah. Brez prijave aplikacija deluje samo na tem telefonu.
      </Text>

      <View style={[styles.chips, local.chips]}>
        <Chip label="Prijava" selected={!isNewAccount} onPress={() => setIsNewAccount(false)} />
        <Chip label="Nov račun" selected={isNewAccount} onPress={() => setIsNewAccount(true)} />
      </View>

      <Field
        label="E-pošta"
        value={email}
        onChangeText={setEmail}
        placeholder="ime@primer.si"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        maxLength={200}
      />
      <Field
        label="Geslo"
        value={password}
        onChangeText={setPassword}
        placeholder="Vsaj 8 znakov"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNewAccount ? 'new-password' : 'current-password'}
        maxLength={200}
        onSubmitEditing={submit}
      />

      {error ? <Text style={[styles.error, local.message]}>{error}</Text> : null}
      <Button title={isNewAccount ? 'Ustvari račun' : 'Prijava'} onPress={submit} loading={busy} />
      {busy ? <Text style={styles.muted}>Povezujem se s strežnikom ...</Text> : null}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  chips: { marginVertical: 16 },
  message: { marginBottom: 12 },
});
