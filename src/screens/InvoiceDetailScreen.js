import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, spacing } from '../theme';

// Prazen zaslon; vsebina pride v naslednjih korakih.
export default function InvoiceDetailScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Podrobnosti računa</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing, backgroundColor: colors.background },
  text: { fontFamily: fonts.medium, fontSize: 16, color: colors.muted },
});
